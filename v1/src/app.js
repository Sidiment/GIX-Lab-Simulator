// App: loads the database, picks a host (server or this browser), and runs the update loop.
//
// The loop runs in one fixed order every frame (the video's "control time" rule):
//   1. input   2. local movement   3. send commands   4. host tick (local mode applies commands here)
//   5. camera   6. draw map, effects, avatars, labels   7. update the panels
// State only changes inside the simulation (src/sim). Everything under src/view only reads it.

import { buildGrid, isWalkable, roomAt, furnitureAt, furnitureById, furnitureLabel, approachTiles, distanceToFurniture } from './sim/systems/layout.js';
import { step, findPath } from './sim/systems/movement.js';
import { search } from './sim/systems/search.js';
import { stockForFurniture, slotsForFurniture, needsRestock, itemById } from './sim/systems/inventory.js';
import { leaderboard, getPlayer } from './sim/systems/progress.js';
import { createLocalHost } from './net/local-host.js';
import { createRemoteHost, probeServer } from './net/remote-host.js';
import { createSprites } from './view/systems/sprites.js';
import { createMapRenderer } from './view/systems/map-renderer.js';
import { createAvatarRenderer } from './view/systems/avatar-renderer.js';
import { createEffects } from './view/systems/effects.js';
import { createHud } from './view/systems/hud.js';
import { createSearchBar } from './view/systems/search-bar.js';
import { createItemPanel } from './view/systems/item-panel.js';
import { createBoards } from './view/systems/boards.js';
import { createJoinScreen } from './view/systems/join-screen.js';
import { createToasts } from './view/systems/toasts.js';
import { createQuestTracker } from './view/systems/quest-tracker.js';
import { createInput } from './view/glue/input.js';

const FILES = {
  layout: 'data/sim/layout.json', inventory: 'data/sim/inventory.json', game: 'data/sim/game.json', config: 'data/sim/config.json',
  requests: 'data/sim/requests.json', tutorials: 'data/sim/tutorials.json', strings: 'data/sim/strings.json',
  theme: 'data/view/theme.json', sprites: 'data/view/sprites.json',
};
const SPEED = 6; // tiles per second
const ID_KEY = 'lab-identity';

async function loadData() {
  const entries = await Promise.all(Object.entries(FILES).map(async ([k, url]) => {
    const r = await fetch(url, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`Could not load ${url}`);
    return [k, await r.json()];
  }));
  return Object.fromEntries(entries);
}

function makeT(strings) {
  return (key, vars = {}) => {
    const s = strings[key];
    if (s == null) return key;
    return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] != null ? vars[k] : ''));
  };
}

function randomId(n) {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  return Array.from(a, (b) => (b % 36).toString(36)).join('');
}

async function main() {
  let data;
  try { data = await loadData(); }
  catch (e) {
    document.body.innerHTML = `<div class="fatal"><h1>Lab Inventory</h1><p>${e.message}.</p><p>Open this page through the server (<code>node server/server.js</code>) or any local web server, not by double-clicking the file.</p></div>`;
    return;
  }
  const t = makeT(data.strings.strings);
  const layout = data.layout;
  const grid = buildGrid(layout);
  const T = layout.tileSize;

  const host = (await probeServer()) ? createRemoteHost() : createLocalHost(data);

  // ---- view systems
  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  const ui = document.getElementById('ui');
  const sprites = createSprites(data.sprites);
  const mapR = createMapRenderer(layout, data.theme, sprites);
  const avatars = createAvatarRenderer(sprites.avatarOptions, T);
  const effects = createEffects(layout, data.theme, sprites);
  const toasts = createToasts(ui);
  const input = createInput(canvas, { '/': () => { if (joined) searchBar.focus(); } });

  // ---- client state (what this browser knows; the world itself lives in the host)
  let snapshot = null;
  let presence = {};
  let connection = 'online';
  let identity = JSON.parse(localStorage.getItem(ID_KEY) || 'null');
  let joined = false;
  let pendingJoin = null;
  const me = { x: layout.spawn.x, y: layout.spawn.y, dir: 'down', moving: false };
  let path = [];
  let openOnArrive = null;
  let selectedId = null;
  let lastMoveSent = 0;
  let lastSentPos = '';
  const shown = new Map(); // other players' displayed positions
  const bubbles = new Map();

  const playerName = (id) => (id === 'seed' || id === 'sample-bot') ? t('player.sample') : (snapshot && snapshot.players[id] ? snapshot.players[id].name : t('player.unknown'));
  const roomTitle = (id) => { const r = layout.rooms.find((x) => x.id === id) || layout.halls.find((x) => x.id === id); return r ? (r.title || t('place.hall')) : ''; };
  const placeOf = (fid) => { const f = furnitureById(layout, fid); return f ? `${roomTitle(f.room)} · ${furnitureLabel(layout, f)}` : ''; };
  const slotFurniture = (slotId) => { const s = snapshot && snapshot.inventory.slots.find((x) => x.id === slotId); return s ? s.furniture : null; };
  const send = (cmd) => { if (!identity) return; host.send({ ...cmd, player: identity.id, key: identity.key }); };
  const blocked = (x, y) => !isWalkable(grid, x, y);

  // ---- panels (view systems) and the glue that wires them to commands
  const searchBar = createSearchBar(t, {
    query: (q) => snapshot ? search(q, { items: snapshot.inventory.items, stock: snapshot.inventory.stock, slots: snapshot.inventory.slots, furniture: layout.furniture }) : [],
    placeName: (loc) => placeOf(loc.furnitureId),
    pick: (item, loc) => startQuest(loc.furnitureId, item.id, item.name),
  });
  const hud = createHud(ui, t, {
    open: (name) => openBoard(name),
    undo: () => send({ type: 'undo' }),
    toggleMute: () => { effects.toggleMute(); },
    mountSearch: (slot) => searchBar.mount(slot),
  });
  const itemPanel = createItemPanel(ui, t, {
    close: () => { selectedId = null; },
    setStatus: (stockId, status) => { send({ type: 'setStatus', stockId, status }); effects.sound('click'); },
    moveStock: (stockId, toSlot) => { send({ type: 'moveStock', stockId, toSlot }); effects.sound('click'); },
    restock: (stockId, qty) => send({ type: 'restock', stockId, qty: Number(qty) }),
    tutorial: (id) => openBoard('tutorial', id),
    askHelp: (item, f) => openBoard('requests', { itemId: item ? item.id : null, itemName: item ? item.name : furnitureLabel(layout, f), furnitureId: f.id }),
    openRequests: () => openBoard('requests'),
    playerName,
  });
  const boards = createBoards(ui, t, {
    close: () => boards.hide(),
    postRequest: (text, about) => { send({ type: 'postRequest', text, itemId: about && about.itemId, furnitureId: about && about.furnitureId }); },
    helpRequest: (id) => send({ type: 'helpRequest', requestId: id }),
    resolveRequest: (id, helperId) => send({ type: 'resolveRequest', requestId: id, helperId: helperId || null }),
    removeRequest: (id) => send({ type: 'removeRequest', requestId: id }),
    reportLost: (description) => { const r = roomAt(layout, Math.floor(me.x), Math.floor(me.y)); const near = nearestFurniture(2.5); send({ type: 'reportLost', description, roomId: r ? r.id : null, furnitureId: near ? near.id : null }); },
    returnLost: (id) => send({ type: 'returnLost', id }),
    locate: (fid, itemId) => { effects.setHighlight(fid); boards.hide(); if (itemId) startQuest(fid, itemId, (itemById(snapshot.inventory, itemId) || {}).name); },
    goTo: (fid, itemId) => { boards.hide(); startQuest(fid, itemId, (itemById(snapshot.inventory, itemId) || {}).name); walkTo(fid, false); },
    playerName, placeOf, roomTitle,
  });
  const quest = createQuestTracker(ui, t, {
    walk: () => { const q = myQuest(); if (q) walkTo(q.furnitureId, false); },
    cancel: () => { send({ type: 'cancelQuest' }); effects.setHighlight(null); },
  });
  const join = createJoinScreen(ui, t, {
    drawAvatar: (c, id) => {
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      avatars.render(g, { x: 0, y: 0, w: 48, h: 60, scale: 2.4 }, [{ id: 'x', name: '', avatar: id, x: 10 / T, y: 24 / T, dir: 'down' }], null, 0);
    },
    join: (form, fail) => {
      const prior = identity || { id: 'p-' + randomId(12), key: randomId(24) };
      pendingJoin = { identity: { ...prior, name: form.name, avatar: form.avatar, role: form.role }, fail };
      host.send({ type: 'join', player: prior.id, key: prior.key, name: form.name, avatar: form.avatar, role: form.role, code: form.code });
    },
  });

  function openBoard(name, arg) { boards.show(name, arg); effects.sound('pop'); }

  function myQuest() { return snapshot && identity ? snapshot.quests[identity.id] : null; }

  function startQuest(furnitureId, itemId, itemName) {
    if (!furnitureId) return;
    send({ type: 'startQuest', furnitureId, itemId });
    effects.setHighlight(furnitureId);
    toasts.show(t('quest.started', { what: itemName || placeOf(furnitureId), points: data.game.points.find }), 'quest');
    effects.sound('quest');
  }

  function walkTo(furnitureId, open) {
    const f = furnitureById(layout, furnitureId);
    if (!f) return;
    const from = { x: Math.floor(me.x), y: Math.floor(me.y) };
    const p = findPath((x, y) => isWalkable(grid, x, y), grid.w, grid.h, from, approachTiles(layout, grid, f, from));
    if (p) { path = p; openOnArrive = open ? f.id : null; }
  }

  function nearestFurniture(maxDist) {
    let best = null, bestD = maxDist;
    for (const f of layout.furniture) {
      if (layout.types[f.type].decor) continue;
      const d = distanceToFurniture(layout, f, me.x, me.y);
      if (d < bestD) { best = f; bestD = d; }
    }
    return best;
  }

  function interact(f) {
    const type = layout.types[f.type];
    if (type.opens === 'requests') return openBoard('requests');
    if (type.opens === 'lostfound') return openBoard('lost');
    selectedId = f.id;
    effects.sound('pop');
  }

  // ---- host events
  host.connect({
    snapshot: (s) => {
      snapshot = s;
      searchBar.refresh();
      if (identity && !joined && !pendingJoin) {
        // Re-join quietly with the identity saved on this device.
        pendingJoin = { identity, fail: () => { joined = false; join.show(vmBase(), identity); } };
        host.send({ type: 'join', player: identity.id, key: identity.key, name: identity.name, avatar: identity.avatar, role: identity.role });
      }
    },
    presence: (p) => { presence = p; },
    status: (s) => { connection = s; },
    events: (events) => {
      for (const e of events) {
        const mine = identity && e.player === identity.id;
        if (e.kind === 'joined' && pendingJoin && e.player === pendingJoin.identity.id) {
          identity = pendingJoin.identity; localStorage.setItem(ID_KEY, JSON.stringify(identity));
          pendingJoin = null; joined = true; join.hide();
          const p = snapshot && snapshot.players[identity.id];
          if (p && p.x != null) { me.x = p.x; me.y = p.y; }
          continue;
        }
        if (e.kind === 'error' && pendingJoin && e.command === 'join') {
          const fail = pendingJoin.fail; pendingJoin = null; fail(t('error.' + e.error)); continue;
        }
        if (e.kind === 'joined' && !mine) toasts.show(t('toast.joined', { name: e.name }));
        if (e.kind === 'points' && mine) { toasts.show(t('toast.points', { n: e.points, why: t('why.' + e.label) }), 'points'); effects.floatText(me.x * T, me.y * T - 20, `+${e.points}`); effects.sound('points'); }
        if (e.kind === 'points' && !mine && e.label === 'help' && identity) toasts.show(t('toast.thanked', { name: playerName(e.player) }));
        if (e.kind === 'badge' && mine) { toasts.show(t('toast.badge', { name: e.name }), 'badge', 5000); effects.sound('badge'); }
        if (e.kind === 'stock-changed') {
          itemPanel.flash(e.stockIds);
          const fids = new Set(e.stockIds.map((id) => { const st = snapshot && snapshot.inventory.stock.find((s) => s.id === id); return st ? slotFurniture(st.slot) : null; }).filter(Boolean));
          if (e.action === 'move' && e.fromSlot) { const a = slotFurniture(e.fromSlot), b = slotFurniture(e.toSlot); if (a && b) { effects.flyItem(a, b); effects.bounce(a); } }
          for (const fid of fids) { effects.bounce(fid); effects.sparkle(fid, e.action === 'restock' ? '#8fffa8' : '#fff4a3'); }
          if (!mine) toasts.show(t('toast.changed', { name: playerName(e.player), place: [...fids].map(placeOf).join(', ') }));
        }
        if (e.kind === 'quest-done' && mine) { toasts.show(t('toast.found', { what: placeOf(e.furnitureId) }), 'quest'); effects.sparkle(e.furnitureId, '#ff9fd0'); effects.setHighlight(null); }
        if (e.kind === 'request-posted') { bubbles.set(e.player, { text: '❗', until: performance.now() + 4000 }); if (!mine) { toasts.show(t('toast.request', { name: playerName(e.player), text: e.text })); effects.sound('pop'); } }
        if (e.kind === 'request-help' && identity && e.author === identity.id) { toasts.show(t('toast.helpOffered', { name: playerName(e.player) }), 'quest'); effects.sound('quest'); }
        if (e.kind === 'lost-reported' && !mine) toasts.show(t('toast.lost', { name: playerName(e.player) }));
        if (e.kind === 'error' && mine && e.command !== 'move') { toasts.show(t('error.' + e.error), 'error'); effects.sound('error'); }
      }
    },
  });

  // ---- view model: what the panels draw
  function vmBase() {
    return { mode: host.mode, avatarOptions: sprites.avatarOptions, roles: data.game.roles };
  }
  let vmCache = { key: '', vm: null };
  function viewModel() {
    const myRoom = roomAt(layout, Math.floor(me.x), Math.floor(me.y));
    const key = JSON.stringify([snapshot && snapshot.rev, selectedId, myRoom && myRoom.id, effects.muted, connection, Object.keys(presence).length, identity && identity.id, joined]);
    if (key === vmCache.key) return vmCache.vm;
    const inv = snapshot.inventory;
    const meP = identity && snapshot.players[identity.id];
    const prog = identity ? getPlayer(snapshot.progress, identity.id) : { points: 0, badges: [] };
    const month = new Date().toISOString().slice(0, 7);
    const labCount = snapshot.progress.lab.month === month ? snapshot.progress.lab.count : 0;
    const canRestock = !!meP && (data.game.permissions.restock || []).includes(meP.role);
    const look = sprites.avatarOptions.find((a) => meP && a.id === meP.avatar) || sprites.avatarOptions[0];
    const entryFor = (st) => { const item = itemById(inv, st.item); const fid = slotFurniture(st.slot); return { itemName: item ? item.name : st.item, itemId: st.item, unit: item ? item.unit : '', status: st.status, qty: st.qty, furnitureId: fid, place: placeOf(fid) }; };
    let selected = null;
    if (selectedId) {
      const f = furnitureById(layout, selectedId);
      const type = layout.types[f.type];
      const entries = stockForFurniture(inv, f.id);
      const roomSlots = [];
      for (const other of layout.furniture.filter((x) => x.room === f.room && !layout.types[x.type].decor)) {
        const sl = slotsForFurniture(inv, other.id);
        if (sl.length) roomSlots.push({ label: furnitureLabel(layout, other), slots: sl.map((s) => ({ id: s.id, label: `${furnitureLabel(layout, other)} · ${s.label}` })) });
      }
      const otherRooms = [];
      for (const r of layout.rooms.filter((x) => x.id !== f.room)) {
        const sl = layout.furniture.filter((x) => x.room === r.id && !layout.types[x.type].decor).flatMap((x) => slotsForFurniture(inv, x.id).map((s) => ({ id: s.id, label: `${furnitureLabel(layout, x)} · ${s.label}` })));
        if (sl.length) otherRooms.push({ label: r.title, slots: sl });
      }
      selected = {
        furniture: f, label: furnitureLabel(layout, f), roomTitle: roomTitle(f.room), decor: !!type.decor,
        slots: slotsForFurniture(inv, f.id).map((s) => ({ ...s, entries: entries.filter((e) => e.slot.id === s.id) })),
        moveTargets: [...roomSlots, ...otherRooms],
        requests: snapshot.requests.filter((r) => r.state === 'open' && r.furnitureId === f.id),
      };
    }
    const vm = {
      ...vmBase(), rev: snapshot.rev, connection, online: Object.keys(presence).length,
      me: meP ? { ...meP } : null, myPoints: prog.points, myBadges: prog.badges.length, myColour: look.shirt, muted: effects.muted,
      lab: { label: data.game.labGoal.label, target: data.game.labGoal.target, count: labCount },
      openRequests: snapshot.requests.filter((r) => r.state === 'open').length,
      openLost: snapshot.lostFound.filter((e) => e.state === 'open').length,
      requests: snapshot.requests, lostFound: snapshot.lostFound,
      statuses: inv.statuses, canRestock, selected, tutorials: data.tutorials.tutorials,
      myRoomTitle: myRoom && myRoom.kind !== 'unmapped' ? myRoom.title : null,
      missions: { restock: needsRestock(inv).map(entryFor), find: inv.stock.filter((s) => s.status === 'missing').map(entryFor) },
      leaderboard: leaderboard(snapshot.progress).filter((r) => snapshot.players[r.id]),
      badges: data.game.badges.map((b) => ({ ...b, earned: prog.badges.includes(b.id) })),
    };
    vm.missionCount = vm.missions.find.length + (canRestock ? vm.missions.restock.length : 0);
    vmCache = { key, vm };
    return vm;
  }

  // ---- the update loop
  let last = performance.now();
  let joinShown = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;

    if (snapshot && !joined && !pendingJoin && !joinShown && !identity) { join.show(vmBase()); joinShown = true; }

    // 1. input
    const dir = input.direction();
    for (const k of input.takePressed()) {
      if (!joined) continue;
      if (k === 'escape') { selectedId = null; boards.hide(); }
      else if (k === 'e' || k === 'enter') { const f = nearestFurniture(1.6); if (f) interact(f); }
      else if (k === 'r') openBoard('requests');
      else if (k === 'l') openBoard('lost');
      else if (k === 'm') openBoard('missions');
      else if (k === 'b') openBoard('leaders');
      else if (k === 'h' || k === '?') openBoard('help');
    }
    const cam = camera();
    for (const c of input.takeClicks()) {
      if (!joined) continue;
      const wx = (c.x / cam.scale + cam.x) / T, wy = (c.y / cam.scale + cam.y) / T;
      const tx = Math.floor(wx), ty = Math.floor(wy);
      const f = furnitureAt(layout, tx, ty);
      if (f && !layout.types[f.type].decor) { interact(f); walkTo(f.id, false); }
      else if (isWalkable(grid, tx, ty)) { const p = findPath((x, y) => isWalkable(grid, x, y), grid.w, grid.h, { x: Math.floor(me.x), y: Math.floor(me.y) }, [{ x: tx, y: ty }]); if (p) path = p; }
    }

    // 2. local movement (keys win over a clicked path)
    if (joined) {
      let d = dir;
      if (d.dx || d.dy) path = [];
      else if (path.length) {
        const n = path[0];
        const tx = n.x + 0.5 - me.x, ty = n.y + 0.5 - me.y;
        if (Math.hypot(tx, ty) < 0.15) { path.shift(); if (!path.length && openOnArrive) { const f = furnitureById(layout, openOnArrive); openOnArrive = null; if (f) interact(f); } }
        d = { dx: tx, dy: ty };
        if (Math.hypot(tx, ty) < 0.15) d = { dx: 0, dy: 0 };
      }
      const res = step(me, d, dt, SPEED, blocked);
      me.moving = res.moved;
      if (res.moved) {
        me.x = res.x; me.y = res.y;
        me.dir = Math.abs(d.dx) > Math.abs(d.dy) ? (d.dx > 0 ? 'right' : 'left') : (d.dy > 0 ? 'down' : 'up');
      }
      // 3. send commands (position at most ~8 times a second, plus a heartbeat)
      const pos = `${me.x.toFixed(2)},${me.y.toFixed(2)},${me.dir}`;
      if ((pos !== lastSentPos && now - lastMoveSent > 120) || now - lastMoveSent > 5000) {
        send({ type: 'move', x: +me.x.toFixed(2), y: +me.y.toFixed(2), dir: me.dir });
        lastMoveSent = now; lastSentPos = pos;
      }
    }

    // 4. host tick (local mode applies queued commands here, in order)
    host.tick();

    // 5-6. camera and drawing
    resize();
    const cam2 = camera();
    ctx.fillStyle = '#7fbf5f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    mapR.setHidden(effects.animatingFurniture());
    mapR.render(ctx, cam2);
    if (snapshot) {
      const markers = [];
      for (const r of snapshot.requests) if (r.state === 'open' && r.furnitureId) markers.push({ kind: 'request', furnitureId: r.furnitureId });
      for (const e of snapshot.lostFound) if (e.state === 'open' && e.furnitureId) markers.push({ kind: 'lost', furnitureId: e.furnitureId });
      const q = myQuest();
      if (q && effects.highlight !== q.furnitureId) effects.setHighlight(q.furnitureId);
      effects.render(ctx, cam2, markers, now);
      const people = [];
      for (const [id, pr] of Object.entries(presence)) {
        if (identity && id === identity.id) continue;
        const info = snapshot.players[id]; if (!info || pr.x == null) continue;
        const s = shown.get(id) || { x: pr.x, y: pr.y };
        const nx = s.x + (pr.x - s.x) * Math.min(1, dt * 10), ny = s.y + (pr.y - s.y) * Math.min(1, dt * 10);
        const moving = Math.hypot(pr.x - s.x, pr.y - s.y) > 0.05;
        shown.set(id, { x: nx, y: ny });
        people.push({ ...info, x: nx, y: ny, dir: pr.dir, moving, bubble: bubbles.get(id) });
      }
      if (joined && identity) {
        const info = snapshot.players[identity.id] || identity;
        people.push({ ...info, id: identity.id, x: me.x, y: me.y, dir: me.dir, moving: me.moving, bubble: bubbles.get(identity.id) });
      }
      avatars.render(ctx, cam2, people, identity && identity.id, now);
    }
    mapR.renderLabels(ctx, cam2);

    // 7. panels
    if (snapshot && joined) {
      const vm = viewModel();
      const q = myQuest();
      vm.quest = q ? (() => { const f = furnitureById(layout, q.furnitureId); const it = q.itemId && itemById(snapshot.inventory, q.itemId); return { ...q, itemName: it ? it.name : null, place: placeOf(q.furnitureId), distance: f ? distanceToFurniture(layout, f, me.x, me.y) : 0 }; })() : null;
      hud.render(vm); itemPanel.render(vm); boards.render(vm); quest.render(vm);
    } else {
      hud.render({ me: null });
    }
    requestAnimationFrame(frame);
  }

  function resize() {
    const dpr = window.devicePixelRatio || 1;
    const w = Math.floor(window.innerWidth * dpr), h = Math.floor(window.innerHeight * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  }
  function camera() {
    const dpr = window.devicePixelRatio || 1;
    const base = Math.max(data.theme.minScale, Math.min(data.theme.maxScale, Math.round(window.innerWidth / (data.theme.tilesAcross * T))));
    const scale = base * dpr;
    const w = canvas.width, h = canvas.height;
    const viewW = w / scale, viewH = h / scale;
    let x = me.x * T - viewW / 2, y = me.y * T - viewH / 2;
    x = Math.max(0, Math.min(mapR.width - viewW, x));
    y = Math.max(0, Math.min(mapR.height - viewH, y));
    if (viewW > mapR.width) x = (mapR.width - viewW) / 2;
    if (viewH > mapR.height) y = (mapR.height - viewH) / 2;
    return { x, y, w, h, scale };
  }

  resize();
  requestAnimationFrame(frame);
  window.__lab = { host, get snapshot() { return snapshot; }, me, get joined() { return joined; } };
}

main();
