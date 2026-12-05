// App: loads the database, picks a host (server or this browser), and runs the update loop.
// v2 view priorities: 1. find an item  2. ask for something  3. restock list. Clicking a shelf
// or picking a search result opens it right away; walking is optional.
//
// The loop runs in one fixed order every frame (the video's "control time" rule):
//   1. input   2. local movement   3. send commands   4. host tick (local mode applies commands here)
//   5. camera   6. draw map, effects, avatars, labels   7. update the panels
// State only changes inside the simulation (src/sim). Everything under src/view only reads it.

import { buildGrid, isWalkable, roomAt, furnitureAt, furnitureById, furnitureLabel, approachTiles, distanceToFurniture } from './sim/systems/layout.js';
import { step, findPath } from './sim/systems/movement.js';
import { search } from './sim/systems/search.js';
import { stockForFurniture, slotsForFurniture, needsRestock, itemById } from './sim/systems/inventory.js';
import { leaderboard, getPlayer, monthlyBoard } from './sim/systems/progress.js';
import { sorted as sortedNotices } from './sim/systems/board.js';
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
import { createGuide } from './view/systems/guide.js';
import { createMapEditor } from './view/systems/map-editor.js';
import { createInput } from './view/glue/input.js';

const FILES = {
  layout: 'data/sim/layout.json', inventory: 'data/sim/inventory.json', game: 'data/sim/game.json', config: 'data/sim/config.json',
  requests: 'data/sim/requests.json', labInfo: 'data/sim/lab-info.json', tutorials: 'data/sim/tutorials.json', strings: 'data/sim/strings.json',
  theme: 'data/view/theme.json', sprites: 'data/view/sprites.json',
};
const SPEED = 6; // tiles per second
const ID_KEY = 'lab-identity';
const GUIDE_KEY = 'lab-guide-v3';
const READ_KEY = 'lab-read-v3';   // last time each conversation was read
const NEWS_KEY = 'lab-news-seen-v3';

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
  let layout = data.layout;   // v4: replaced when lab staff edit the map
  let grid = buildGrid(layout);
  let layoutRev = 0;
  const T = layout.tileSize;

  const host = (await probeServer()) ? createRemoteHost() : createLocalHost(data);

  // ---- view systems
  const canvas = document.getElementById('map');
  const ctx = canvas.getContext('2d');
  const ui = document.getElementById('ui');
  const sprites = createSprites(data.sprites);
  const mapR = createMapRenderer(layout, data.theme, sprites);
  // The game's palette, most used colours first (for AI image descriptions).
  const palette = (() => {
    const n = new Map();
    for (const r of Object.values(data.sprites.sprites)) for (const op of r.ops) if (/^#[0-9a-f]{6}$/i.test(op[4])) n.set(op[4].toLowerCase(), (n.get(op[4].toLowerCase()) || 0) + op[2] * op[3]);
    return [...n.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24).map(([c]) => c);
  })();
  const roleInfo = (id) => { const r = data.game.roles.find((x) => x.id === id) || data.game.roles[0]; return { tag: r.tag || '', colour: r.colour || '#2b2d3a', textColour: r.textColour || '#fff' }; };
  const can = (role, action) => (data.game.permissions[action] || []).includes(role);
  const avatars = createAvatarRenderer(sprites.avatarOptions, T, roleInfo);
  const effects = createEffects(layout, data.theme, sprites);
  const toasts = createToasts(ui);
  const input = createInput(canvas, { '/': () => { if (joined && !guide.visible) searchBar.focus(); } });
  const tooltip = document.createElement('div'); tooltip.className = 'tooltip hidden'; ui.append(tooltip);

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
  let camTarget = null; // world point the camera eases to while a shelf is shown; null = follow me
  const camPos = { x: null, y: null };
  let pendingMsg = null; // confirmation to show when my own change comes back
  const readAt = JSON.parse(localStorage.getItem(READ_KEY) || '{}');
  if (!readAt.public) readAt.public = new Date().toISOString();
  let readTick = 0;
  const markRead = (conv) => { readAt[conv || 'public'] = new Date().toISOString(); localStorage.setItem(READ_KEY, JSON.stringify(readAt)); readTick++; };
  let newsSeen = localStorage.getItem(NEWS_KEY) || '';
  let lastMoveSent = 0;
  let lastSentPos = '';
  const shown = new Map(); // other players' displayed positions
  const bubbles = new Map();

  const playerName = (id) => (id === 'seed' || id === 'sample-bot') ? t('player.sample') : (snapshot && snapshot.players[id] ? snapshot.players[id].name : t('player.unknown'));
  const roomTitle = (id) => { const r = layout.rooms.find((x) => x.id === id) || layout.halls.find((x) => x.id === id); return r ? (r.title || t('place.hall')) : ''; };
  const placeOf = (fid) => { const f = furnitureById(layout, fid); return f ? `${roomTitle(f.room)} · ${furnitureLabel(layout, f)}` : ''; };
  const slotFurniture = (slotId) => { const s = snapshot && snapshot.inventory.slots.find((x) => x.id === slotId); return s ? s.furniture : null; };
  const send = (cmd) => { if (!identity) return Promise.resolve(); return host.send({ ...cmd, player: identity.id, key: identity.key }); };
  const blocked = (x, y) => !isWalkable(grid, x, y);

  // ---- panels (view systems) and the glue that wires them to commands
  const searchBar = createSearchBar(t, {
    query: (q) => snapshot ? search(q, { items: snapshot.inventory.items, stock: snapshot.inventory.stock, slots: snapshot.inventory.slots, furniture: layout.furniture }) : [],
    placeName: (loc) => placeOf(loc.furnitureId),
    pick: (item, loc) => openFurniture(loc.furnitureId, item.id),
    ask: (q) => openBoard('requests', { text: q, focus: true }),
  });
  const hud = createHud(ui, t, {
    open: (name) => openBoard(name),
    editMap: () => toggleEditor(),
    guide: () => guide.show(),
    switchUser: () => { join.show(vmBase(), identity || {}); joined = false; },
    undo: () => { pendingMsg = t('toast.undone'); send({ type: 'undo' }); },
    toggleMute: () => { effects.toggleMute(); },
    mountSearch: (slot) => searchBar.mount(slot),
  });
  const itemPanel = createItemPanel(ui, t, {
    close: () => closeFurniture(),
    setStatus,
    moveStock: (stockId, toSlot) => { pendingMsg = t('toast.youMoved'); send({ type: 'moveStock', stockId, toSlot }); effects.sound('click'); },
    restock,
    tutorial: (id) => openBoard('tutorial', id),
    walk: (fid) => { camTarget = null; walkTo(fid, false); },
    confirm: (stockId) => { pendingMsg = t('toast.youConfirmed'); send({ type: 'confirmStock', stockId }); },
    submitItem: (f) => { pendingMsg = t('add.sent'); send({ type: 'submitItem', ...f }); },
    approve: (id, edits) => approve(id, edits),
    reject: (id) => send({ type: 'rejectSubmission', id }),
    withdraw: (id) => send({ type: 'withdrawSubmission', id }),
    askHelp: (item, f) => openBoard('requests', { itemId: item ? item.id : null, itemName: item ? item.name : furnitureLabel(layout, f), furnitureId: f.id, focus: true }),
    openRequests: () => openBoard('requests'),
    playerName,
  });
  const boards = createBoards(ui, t, {
    close: () => boards.hide(),
    postRequest: (text, about) => { pendingMsg = t('toast.youPosted'); send({ type: 'postRequest', text, itemId: about && about.itemId, furnitureId: about && about.furnitureId }); },
    helpRequest: (id) => send({ type: 'helpRequest', requestId: id }),
    resolveRequest: (id, helperId) => send({ type: 'resolveRequest', requestId: id, helperId: helperId || null }),
    removeRequest: (id) => send({ type: 'removeRequest', requestId: id }),
    restock,
    reportLost: (description) => { pendingMsg = t('toast.youFound'); const r = roomAt(layout, Math.floor(me.x), Math.floor(me.y)); const near = nearestFurniture(2.5); send({ type: 'reportLost', description, roomId: r ? r.id : null, furnitureId: near ? near.id : null }); },
    returnLost: (id) => send({ type: 'returnLost', id }),
    locate: (fid, itemId) => { boards.hide(); openFurniture(fid, itemId); },
    approve: (id, edits) => approve(id, edits),
    reject: (id) => send({ type: 'rejectSubmission', id }),
    sendMessage: (text, to) => send({ type: 'sendMessage', text, to: to || null }),
    deleteMessage: (id) => send({ type: 'deleteMessage', id }),
    readChat: (conv) => { if (Date.now() - (Date.parse(readAt[conv || 'public'] || 0)) > 500) markRead(conv); },
    announce: (title, text, pinned) => send({ type: 'announce', title, text, pinned }),
    pin: (id, pinned) => send({ type: 'pinAnnouncement', id, pinned }),
    removeAnnouncement: (id) => send({ type: 'removeAnnouncement', id }),
    setHours: (rows) => { send({ type: 'setHours', rows }); toasts.show(t('toast.saved'), 'ok'); },
    setSchedule: (schedule) => { send({ type: 'setSchedule', schedule }); toasts.show(t('toast.saved'), 'ok'); },
    playerName, placeOf, roomTitle,
  });
  const guide = createGuide(ui, t, {
    find: () => searchBar.focus(),
    ask: () => openBoard('requests', { focus: true }),
    restock: () => openBoard('restock'),
    done: () => localStorage.setItem(GUIDE_KEY, '1'),
  });
  const thumbCache = new Map();
  const editor = createMapEditor(ui, t, {
    exit: () => toggleEditor(false),
    palette: () => palette,
    toast: (msg) => toasts.show(msg, 'ok'),
    objectAt: (tx, ty) => furnitureAt(layout, tx, ty),
    isFloor: (tx, ty) => isWalkable(grid, tx, ty),
    place: (typeId, x, y) => send({ type: 'placeFurniture', typeId, x, y }),
    move: (id, x, y) => send({ type: 'moveFurniture', id, x, y }),
    rename: (id, label) => send({ type: 'renameFurniture', id, label }),
    remove: (id) => { send({ type: 'removeFurniture', id }); editor.select(null); },
    setImage: (typeId, image) => send({ type: 'setTypeImage', typeId, image }),
    removeType: (typeId) => send({ type: 'removeType', typeId }),
    // Create or update a type; then its picture; then place it where the box was drawn. In order.
    saveType: async (typeId, def, image, placeAt) => {
      await send({ type: 'saveType', typeId, def });
      if (image) await send({ type: 'setTypeImage', typeId, image });
      if (placeAt) await send({ type: 'placeFurniture', typeId, x: placeAt.x, y: placeAt.y });
    },
    // Small picture of a type for the lists.
    thumb: (typeId) => {
      const ty = layout.types[typeId];
      const c = document.createElement('canvas'); c.className = 'thumb'; c.width = 32; c.height = 32;
      if (!ty) return c;
      const g = c.getContext('2d'); g.imageSmoothingEnabled = false;
      const k = Math.min(32 / (ty.w * T), 32 / (ty.h * T));
      const w = ty.w * T * k, hh = ty.h * T * k, x = (32 - w) / 2, y = (32 - hh) / 2;
      if (ty.image) { let im = thumbCache.get(ty.image); if (!im) { im = new Image(); im.src = ty.image; thumbCache.set(ty.image, im); } if (im.complete) g.drawImage(im, x, y, w, hh); else im.addEventListener('load', () => g.drawImage(im, x, y, w, hh)); }
      else { const sp = sprites.get(typeId); if (sp) g.drawImage(sp, x, y, w, hh); else { g.fillStyle = '#2b2d3a'; g.fillRect(x, y, w, hh); g.fillStyle = '#c9b48a'; g.fillRect(x + 1, y + 1, w - 2, hh - 2); } }
      return c;
    },
  });
  function toggleEditor(on_) {
    const meP = snapshot && identity && snapshot.players[identity.id];
    if (on_ !== false && !(meP && can(meP.role, 'placeFurniture'))) return;
    editor.toggle(on_);
    if (editor.active) { closeFurniture(); boards.hide(); }
    effects.setHover(null);
  }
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

  // A new layout from the host (someone edited the map): rebuild everything that reads it.
  function applyLayout(next, rev) {
    layout = next; layoutRev = rev; grid = buildGrid(layout);
    mapR.setLayout(layout); effects.setLayout(layout);
    if (selectedId && !furnitureById(layout, selectedId)) closeFurniture();
    vmCache.key = '';
  }

  function openBoard(name, arg) {
    boards.show(name, arg); effects.sound('pop');
    if (name === 'news') { newsSeen = new Date().toISOString(); localStorage.setItem(NEWS_KEY, newsSeen); readTick++; }
  }
  function approve(id, edits) { pendingMsg = t('toast.youApproved'); send({ type: 'approveSubmission', id, edits: edits || null }); }

  function setStatus(stockId, status) {
    pendingMsg = status === 'running low' ? t('toast.youLow') : t('toast.youStatus');
    send({ type: 'setStatus', stockId, status }); effects.sound('click');
  }
  function restock(stockId, qty) { pendingMsg = t('toast.youRestocked'); send({ type: 'restock', stockId, qty: Number(qty) }); }

  // Open a shelf from anywhere: no walking needed. The camera glides to it and it pulses.
  function openFurniture(furnitureId, itemId = null) {
    const f = furnitureById(layout, furnitureId);
    if (!f) return;
    selectedId = f.id;
    itemPanel.focus(itemId);
    effects.setHighlight(f.id);
    const type = layout.types[f.type];
    camTarget = { x: (f.x + type.w / 2) * T, y: (f.y + type.h / 2) * T };
    effects.sound('pop');
  }
  function closeFurniture() { selectedId = null; camTarget = null; effects.setHighlight(null); }

  function walkTo(furnitureId, open) {
    const f = furnitureById(layout, furnitureId);
    if (!f) return;
    const from = { x: Math.floor(me.x), y: Math.floor(me.y) };
    const p = findPath((x, y) => isWalkable(grid, x, y), grid.w, grid.h, from, approachTiles(layout, grid, f, from));
    if (p) { path = p; openOnArrive = open ? f.id : null; }
  }

  // Another player under the pointer (their body is about 1 tile wide and 1.4 tiles tall above the feet).
  function personAt(wx, wy) {
    for (const [id, pos] of shown) {
      if (identity && id === identity.id) continue;
      if (!presence[id] || !snapshot || !snapshot.players[id]) continue;
      if (Math.abs(wx - pos.x) < 0.6 && wy < pos.y + 0.2 && wy > pos.y - 1.5) return id;
    }
    return null;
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
    openFurniture(f.id);
  }

  // ---- host events
  host.connect({
    snapshot: (s) => {
      snapshot = s;
      if (s.layout && s.layoutRev !== layoutRev) applyLayout(s.layout, s.layoutRev);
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
          if (host.setViewer) host.setViewer(identity);
          if (!localStorage.getItem(GUIDE_KEY)) guide.show();
          continue;
        }
        if (e.kind === 'error' && pendingJoin && e.command === 'join') {
          const fail = pendingJoin.fail; pendingJoin = null; fail(t('error.' + e.error)); continue;
        }
        // v2: no point or badge pop-ups. Points still count quietly on the thank-you board.
        if (mine && pendingMsg && ['stock-changed', 'request-posted', 'lost-reported', 'submitted', 'approved'].includes(e.kind)) { toasts.show(pendingMsg, 'ok'); pendingMsg = null; }
        if (e.kind === 'message' && !mine) {
          const viewing = boards.open === 'messages';
          if (e.to && !viewing) { toasts.show(t('toast.dm', { name: playerName(e.player) }), 'dm'); effects.sound('pop'); }
          else if (!e.to && !viewing) toasts.show(t('toast.message', { name: playerName(e.player), text: e.text.slice(0, 80) }));
          bubbles.set(e.player, { text: '💬', until: performance.now() + 3000 });
        }
        if (e.kind === 'announced' && !mine) { toasts.show(t('toast.announced', { title: e.title }), 'dm', 5000); effects.sound('pop'); }
        if (e.kind === 'approved' && identity && e.author === identity.id && !mine) { toasts.show(t('toast.approvedMine', { name: e.name }), 'ok', 5000); effects.sound('quest'); }
        if (e.kind === 'rejected' && identity && e.author === identity.id && !mine) toasts.show(t('toast.rejectedMine', { name: e.name }), 'error', 5000);
        if (e.kind === 'submitted' && !mine && identity && snapshot && snapshot.players[identity.id] && can(snapshot.players[identity.id].role, 'approveSubmission')) toasts.show(t('toast.submittedOther', { name: playerName(e.player) }));
        if (e.kind === 'mvp') toasts.show(t('toast.mvp', { name: playerName(e.player), month: e.month }), 'badge', 6000);
        if (e.kind === 'stock-changed') {
          itemPanel.flash(e.stockIds);
          const fids = new Set(e.stockIds.map((id) => { const st = snapshot && snapshot.inventory.stock.find((s) => s.id === id); return st ? slotFurniture(st.slot) : null; }).filter(Boolean));
          if (e.action === 'move' && e.fromSlot) { const a = slotFurniture(e.fromSlot), b = slotFurniture(e.toSlot); if (a && b) { effects.flyItem(a, b); effects.bounce(a); } }
          for (const fid of fids) { effects.bounce(fid); effects.sparkle(fid, e.action === 'restock' ? '#8fffa8' : '#fff4a3'); }
          if (!mine && e.action === 'restock') {
            const st = snapshot && snapshot.inventory.stock.find((s) => s.id === e.stockIds[0]);
            const it = st && itemById(snapshot.inventory, st.item);
            toasts.show(t('toast.restocked', { name: playerName(e.player), what: it ? it.name : '' }));
          }
        }
        if (e.kind === 'request-posted') { bubbles.set(e.player, { text: '❗', until: performance.now() + 4000 }); if (!mine) { toasts.show(t('toast.request', { name: playerName(e.player), text: e.text })); effects.sound('pop'); } }
        if (e.kind === 'request-help' && identity && e.author === identity.id) { toasts.show(t('toast.helpOffered', { name: playerName(e.player) }), 'quest'); effects.sound('quest'); }
        if (e.kind === 'lost-reported' && !mine) toasts.show(t('toast.lost', { name: playerName(e.player) }));
        if (e.kind === 'error' && mine && e.command !== 'move') { pendingMsg = null; toasts.show(t('error.' + e.error), 'error'); effects.sound('error'); }
      }
    },
  });

  // ---- view model: what the panels draw
  function vmBase() {
    return { mode: host.mode, avatarOptions: sprites.avatarOptions, roles: data.game.roles, roleInfo };
  }
  let vmCache = { key: '', vm: null };
  function viewModel() {
    const myRoom = roomAt(layout, Math.floor(me.x), Math.floor(me.y));
    const key = JSON.stringify([snapshot && snapshot.rev, selectedId, myRoom && myRoom.id, effects.muted, connection, Object.keys(presence).length, identity && identity.id, joined, readTick, layoutRev]);
    if (key === vmCache.key) return vmCache.vm;
    const inv = snapshot.inventory;
    const meP = identity && snapshot.players[identity.id];
    const prog = identity ? getPlayer(snapshot.progress, identity.id) : { points: 0, badges: [] };
    const month = new Date().toISOString().slice(0, 7);
    const labCount = snapshot.progress.lab.month === month ? snapshot.progress.lab.count : 0;
    const canRestock = !!meP && can(meP.role, 'restock');
    const canManage = !!meP && can(meP.role, 'manageAnyRequest');
    const entryFor = (st) => { const item = itemById(inv, st.item); const fid = slotFurniture(st.slot); return { stockId: st.id, itemName: item ? item.name : st.item, itemId: st.item, unit: item ? item.unit : '', status: st.status === 'available' && item && item.min != null && st.qty < item.min ? 'running low' : st.status, qty: st.qty, furnitureId: fid, place: placeOf(fid) }; };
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
        slots: slotsForFurniture(inv, f.id).map((s) => ({ ...s, entries: entries.filter((e) => e.slot.id === s.id), pending: (snapshot.submissions || []).filter((x) => x.state === 'pending' && x.slotId === s.id) })),
        moveTargets: [...roomSlots, ...otherRooms],
        requests: snapshot.requests.filter((r) => r.state === 'open' && r.furnitureId === f.id),
      };
    }
    const vm = {
      ...vmBase(), rev: snapshot.rev, connection, online: Object.keys(presence).length,
      me: meP ? { ...meP } : null, myRole: roleInfo(meP && meP.role), canManage, players: snapshot.players, muted: effects.muted,
      lab: { label: data.game.labGoal.label, target: data.game.labGoal.target, count: labCount },
      openRequests: snapshot.requests.filter((r) => r.state === 'open').length,
      openLost: snapshot.lostFound.filter((e) => e.state === 'open').length,
      requests: snapshot.requests, lostFound: snapshot.lostFound,
      statuses: inv.statuses, canRestock, selected, tutorials: data.tutorials.tutorials,
      myRoomTitle: myRoom && myRoom.kind !== 'unmapped' ? myRoom.title : null,
      restockList: needsRestock(inv).map(entryFor),
      attentionList: inv.stock.filter((s) => s.status === 'missing' || s.status === 'broken').map(entryFor),
      leaderboard: leaderboard(snapshot.progress).filter((r) => snapshot.players[r.id]),
      badges: data.game.badges.map((b) => ({ ...b, earned: prog.badges.includes(b.id) })),
    };
    vm.restockCount = vm.restockList.length;
    // v3: approvals, messages, notice board, monthly board
    const myId = identity && identity.id;
    vm.categories = data.game.categories || [];
    vm.canReview = !!meP && can(meP.role, 'approveSubmission');
    vm.canAnnounce = !!meP && can(meP.role, 'announce');
    vm.canModerate = !!meP && can(meP.role, 'moderateChat');
    vm.submissions = (snapshot.submissions || []).map((x) => { const fid = slotFurniture(x.slotId); return { ...x, furnitureId: fid, place: placeOf(fid) }; });
    vm.pendingCount = vm.submissions.filter((x) => x.state === 'pending').length;
    vm.messages = snapshot.messages || [];
    const unreadIn = (conv, list) => list.filter((m) => m.from !== myId && m.at > (readAt[conv] || '')).length;
    const convIds = [...new Set(vm.messages.filter((m) => m.to).map((m) => (m.from === myId ? m.to : m.from)))];
    vm.conversations = convIds.map((id) => ({ id, unread: unreadIn(id, vm.messages.filter((m) => m.to && (m.from === id || m.to === id))) }));
    vm.unread = { public: unreadIn('public', vm.messages.filter((m) => !m.to)) };
    vm.unreadTotal = vm.conversations.reduce((n, c) => n + c.unread, 0) + Math.min(vm.unread.public, 9);
    const info = snapshot.labInfo || { announcements: [], hours: [], schedule: { columns: [], rows: [] } };
    vm.announcements = sortedNotices(info);
    vm.newsCount = info.announcements.filter((a) => a.at > newsSeen && a.author !== myId).length;
    vm.hours = info.hours; vm.schedule = info.schedule;
    vm.monthBoard = monthlyBoard(snapshot.progress, new Date().toISOString()).filter((r) => snapshot.players[r.id]);
    vm.mvps = snapshot.progress.mvps || [];
    vm.layout = layout; vm.layoutRev = layoutRev;
    vm.canEditMap = !!meP && can(meP.role, 'placeFurniture');
    vm.checkupDays = data.game.checkupDays || 30;
    const cutoff = new Date(Date.now() - vm.checkupDays * 86400000).toISOString();
    vm.checkupList = inv.stock.filter((st) => st.updated < cutoff && st.status !== 'missing').sort((a, b) => (a.updated < b.updated ? -1 : 1)).map(entryFor);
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
    if (dir.dx || dir.dy) camTarget = null;
    for (const k of input.takePressed()) {
      if (!joined) continue;
      if (guide.visible) { if (k === 'escape' || k === 'enter') guide.hide(); continue; }
      if (editor.active) {
        if (k === 'escape') { if (!editor.clearStamp()) { if (editor.selected) editor.select(null); else toggleEditor(false); } }
        else if (k === 'b') toggleEditor(false);
        else if (k === 'd') editor.copySelected();
        else if ((k === 'delete' || k === 'backspace') && editor.selected) { send({ type: 'removeFurniture', id: editor.selected }); editor.select(null); }
        continue;
      }
      if (k === 'b') { toggleEditor(true); continue; }
      const boardKeys = { a: 'requests', r: 'restock', m: 'messages', n: 'news', p: 'approvals', l: 'lost', t: 'leaders', '?': 'keys' };
      if (k === 'escape') { if (boards.open) boards.hide(); else closeFurniture(); }
      else if (k === 'e' || k === 'enter') { const f = nearestFurniture(1.6); if (f) interact(f); }
      else if (boardKeys[k]) { if (boards.open === boardKeys[k]) boards.hide(); else openBoard(boardKeys[k]); }
      else if (k === 'g') guide.show();
      else if (k === 'u') { pendingMsg = t('toast.undone'); send({ type: 'undo' }); }
    }
    const cam = camera();
    const toWorld = (p) => ({ wx: (p.x / cam.scale + cam.x) / T, wy: (p.y / cam.scale + cam.y) / T });
    const pointerEvents = input.takePointer();
    if (editor.active) {
      for (const p of pointerEvents) { const { wx, wy } = toWorld(p); editor.pointer(p.kind, wx, wy); }
      input.takeClicks();
    }
    for (const c of editor.active ? [] : input.takeClicks()) {
      if (!joined) continue;
      const wx = (c.x / cam.scale + cam.x) / T, wy = (c.y / cam.scale + cam.y) / T;
      const tx = Math.floor(wx), ty = Math.floor(wy);
      const person = personAt(wx, wy);
      const f = furnitureAt(layout, tx, ty);
      if (person) openBoard('messages', { with: person, focus: true });
      else if (f && !layout.types[f.type].decor) interact(f);
      else if (isWalkable(grid, tx, ty)) { const p = findPath((x, y) => isWalkable(grid, x, y), grid.w, grid.h, { x: Math.floor(me.x), y: Math.floor(me.y) }, [{ x: tx, y: ty }]); if (p) path = p; }
    }

    // Hover: outline what is clickable and say what clicking does.
    const m = joined && !guide.visible && !editor.active ? input.mouse : null;
    let hov = null, hovPerson = null;
    if (m) hovPerson = personAt((m.x / cam.scale + cam.x) / T, (m.y / cam.scale + cam.y) / T);
    if (m && !hovPerson) { const hf = furnitureAt(layout, Math.floor((m.x / cam.scale + cam.x) / T), Math.floor((m.y / cam.scale + cam.y) / T)); if (hf && !layout.types[hf.type].decor) hov = hf; }
    effects.setHover(hov && hov.id);
    canvas.style.cursor = hov || hovPerson ? 'pointer' : 'default';
    if (hovPerson) {
      tooltip.textContent = '';
      const b = document.createElement('b'); b.textContent = playerName(hovPerson);
      tooltip.append(b, document.createElement('br'), t('tip.person'));
      tooltip.style.left = (m.cx + 14) + 'px'; tooltip.style.top = (m.cy + 14) + 'px';
      tooltip.classList.remove('hidden');
    } else if (hov) {
      const op = layout.types[hov.type].opens;
      tooltip.textContent = '';
      const b = document.createElement('b'); b.textContent = furnitureLabel(layout, hov);
      tooltip.append(b, document.createElement('br'), t(op === 'requests' ? 'tip.board' : op === 'lostfound' ? 'tip.lost' : 'tip.open'));
      tooltip.style.left = (m.cx + 14) + 'px'; tooltip.style.top = (m.cy + 14) + 'px';
      tooltip.classList.remove('hidden');
    } else tooltip.classList.add('hidden');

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
    const cam2 = camera(true);
    ctx.fillStyle = '#7fbf5f'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    mapR.setHidden(effects.animatingFurniture());
    mapR.render(ctx, cam2);
    if (snapshot) {
      const markers = [];
      for (const r of snapshot.requests) if (r.state === 'open' && r.furnitureId) markers.push({ kind: 'request', furnitureId: r.furnitureId });
      for (const e of snapshot.lostFound) if (e.state === 'open' && e.furnitureId) markers.push({ kind: 'lost', furnitureId: e.furnitureId });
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
    editor.renderOverlay(ctx, cam2);

    // 7. panels
    if (snapshot && joined) {
      const vm = viewModel();
      hud.render(vm); itemPanel.render(vm); boards.render(vm); editor.render(vm);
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
  function camera(ease = false) {
    const dpr = window.devicePixelRatio || 1;
    const base = Math.max(data.theme.minScale, Math.min(data.theme.maxScale, Math.round(window.innerWidth / (data.theme.tilesAcross * T))));
    const scale = base * dpr;
    const w = canvas.width, h = canvas.height;
    const viewW = w / scale, viewH = h / scale;
    // Follow me, or glide to the shelf being shown (shifted left so the side panel does not cover it).
    const panelShift = selectedId && camTarget ? Math.min(215, window.innerWidth / 4) * dpr / scale : 0;
    const tx = camTarget ? camTarget.x + panelShift : me.x * T, ty = camTarget ? camTarget.y : me.y * T;
    if (camPos.x == null || ease) { if (camPos.x == null) { camPos.x = tx; camPos.y = ty; } camPos.x += (tx - camPos.x) * 0.12; camPos.y += (ty - camPos.y) * 0.12; }
    let x = camPos.x - viewW / 2, y = camPos.y - viewH / 2;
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
