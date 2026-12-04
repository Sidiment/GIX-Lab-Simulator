// Commands glue: the ONE place where user actions change the world.
// Every command runs through the same fixed order:
//   1. identity  2. permission  3. the owning system  4. history  5. rewards  6. revision bump
// Project-specific, not meant for reuse.

import * as players from '../systems/players.js';
import * as inventory from '../systems/inventory.js';
import * as requests from '../systems/requests.js';
import * as lostfound from '../systems/lostfound.js';
import * as quests from '../systems/quests.js';
import * as submissions from '../systems/submissions.js';
import * as messages from '../systems/messages.js';
import * as board from '../systems/board.js';
import * as history from '../systems/history.js';
import * as layoutSys from '../systems/layout.js';
import { reward } from './rewards.js';
import { nextId } from './world.js';

function allowed(data, role, action) {
  const rule = data.game.permissions[action];
  return !rule || rule.includes(role);
}

function logChange(world, who, type, result, now, extra = {}) {
  history.record(world.log, { id: nextId(world, 'chg'), t: now, who, type, target: result.target, before: result.before, after: result.after, undoable: true, undone: false, ...extra });
}

// Returns { ok, error?, events, changed } and never throws.
export function applyCommand(world, data, cmd, now = new Date().toISOString()) {
  const events = [];
  try {
    const changed = run(world, data, cmd, now, events);
    if (changed) world.rev += 1;
    return { ok: true, events, changed };
  } catch (e) {
    return { ok: false, error: e.message || String(e), events: [] };
  }
}

function run(world, data, cmd, now, events) {
  // 1. identity
  if (cmd.type === 'join') {
    const roleDef = data.game.roles.find((r) => r.id === cmd.role);
    if (!roleDef) throw new Error('unknown-role');
    const existing = world.players[cmd.player];
    const keepsRole = existing && existing.key === cmd.key && existing.role === cmd.role;
    const code = (data.config.staffCodes || {})[cmd.role] ?? data.config.staffCode;
    if (roleDef.needsCode && !keepsRole && cmd.code !== code) throw new Error('wrong-staff-code');
    const p = players.join(world.players, { id: cmd.player, key: cmd.key, name: cmd.name, avatar: cmd.avatar, role: cmd.role, now });
    if (p.x == null) {
      // Spread newcomers along the hallway so they do not stand on top of each other.
      const h = [...p.id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
      p.x = data.layout.spawn.x + ((h % 9) - 4) * 0.8; p.y = data.layout.spawn.y + ((h >> 4) % 3 - 1) * 0.6;
    }
    events.push({ kind: 'joined', player: p.id, name: p.name });
    return true;
  }
  if (!players.verify(world.players, cmd.player, cmd.key)) throw new Error('not-signed-in');
  const me = world.players[cmd.player];
  players.touch(world.players, me.id, now);

  // 2. permission
  if (!allowed(data, me.role, cmd.type)) throw new Error('not-allowed');

  // 3-5. the owning system, then history, then rewards
  const inv = world.inventory;
  switch (cmd.type) {
    case 'move': {
      const x = Number(cmd.x), y = Number(cmd.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('bad-position');
      players.setPosition(world.players, me.id, x, y, cmd.dir, now);
      const done = quests.check(world.quests, me.id, (fid) => {
        const f = layoutSys.furnitureById(world.layout, fid);
        return f ? layoutSys.distanceToFurniture(world.layout, f, x, y) : Infinity;
      }, data.game.findRadiusTiles);
      if (done) {
        events.push({ kind: 'quest-done', player: me.id, furnitureId: done.furnitureId, itemId: done.itemId });
        reward(world, data, me.id, 'find', done.itemId || done.furnitureId, now, events, 'find');
        return true;
      }
      return false; // positions travel as presence, not as a new revision
    }
    case 'startQuest': {
      if (!layoutSys.furnitureById(world.layout, cmd.furnitureId)) throw new Error('unknown-furniture');
      quests.start(world.quests, me.id, { furnitureId: cmd.furnitureId, itemId: cmd.itemId || null, now });
      return true;
    }
    case 'cancelQuest':
      quests.cancel(world.quests, me.id);
      return true;
    case 'setStatus': {
      const r = inventory.setStatus(inv, cmd.stockId, cmd.status, now, me.id);
      logChange(world, me.id, 'setStatus', r, now, { status: cmd.status });
      events.push({ kind: 'stock-changed', player: me.id, stockIds: [cmd.stockId], action: 'status' });
      reward(world, data, me.id, 'updateStatus', cmd.stockId, now, events, 'status');
      return true;
    }
    case 'moveStock': {
      const r = inventory.moveStock(inv, cmd.stockId, cmd.toSlot, now, me.id);
      logChange(world, me.id, 'moveStock', r, now, { toSlot: cmd.toSlot });
      events.push({ kind: 'stock-changed', player: me.id, stockIds: r.after.map((s) => s.id), action: 'move', fromSlot: r.before[0].slot, toSlot: cmd.toSlot });
      reward(world, data, me.id, 'moveItem', cmd.stockId, now, events, 'move');
      return true;
    }
    case 'restock': {
      const r = inventory.restock(inv, cmd.stockId, cmd.qty, now, me.id);
      logChange(world, me.id, 'restock', r, now, { qty: Number(cmd.qty) });
      events.push({ kind: 'stock-changed', player: me.id, stockIds: [cmd.stockId], action: 'restock' });
      reward(world, data, me.id, 'restock', cmd.stockId, now, events, 'restock');
      return true;
    }
    case 'undo': {
      const e = history.lastUndoable(world.log, me.id);
      if (!e) throw new Error('nothing-to-undo');
      inventory.restore(inv, e.before, e.after);
      e.undone = true;
      events.push({ kind: 'stock-changed', player: me.id, stockIds: e.before.map((s) => s.id), action: 'undo' });
      return true;
    }
    case 'postRequest': {
      const req = requests.post(world.requests, { id: nextId(world, 'req'), author: me.id, text: cmd.text, itemId: cmd.itemId || null, furnitureId: cmd.furnitureId || null, now });
      events.push({ kind: 'request-posted', player: me.id, requestId: req.id, text: req.text });
      reward(world, data, me.id, 'postRequest', 'post', now, events, 'request');
      return true;
    }
    case 'helpRequest': {
      const req = requests.help(world.requests, cmd.requestId, me.id);
      events.push({ kind: 'request-help', player: me.id, requestId: req.id, author: req.author });
      return true;
    }
    case 'resolveRequest': {
      const req = requests.resolve(world.requests, cmd.requestId, me.id, cmd.helperId || null, now, allowed(data, me.role, 'manageAnyRequest'));
      events.push({ kind: 'request-resolved', player: me.id, requestId: req.id });
      if (req.thanked) reward(world, data, req.thanked, 'helpRequest', req.id, now, events, 'help');
      return true;
    }
    case 'removeRequest':
      requests.remove(world.requests, cmd.requestId, me.id, allowed(data, me.role, 'manageAnyRequest'));
      return true;
    case 'reportLost': {
      const e = lostfound.report(world.lostFound, { id: nextId(world, 'lf'), reporter: me.id, description: cmd.description, roomId: cmd.roomId || null, furnitureId: cmd.furnitureId || null, now });
      events.push({ kind: 'lost-reported', player: me.id, id: e.id });
      reward(world, data, me.id, 'reportLost', e.id, now, events, 'lost');
      return true;
    }
    case 'returnLost': {
      const e = lostfound.markReturned(world.lostFound, cmd.id, me.id, now);
      events.push({ kind: 'lost-returned', player: me.id, id: e.id });
      reward(world, data, me.id, 'returnLost', e.id, now, events, 'returned');
      return true;
    }
    case 'submitItem': {
      if (!inventory.slotById(inv, cmd.slotId)) throw new Error('unknown-slot');
      const sub = submissions.submit(world.submissions, { id: nextId(world, 'sub'), author: me.id, slotId: cmd.slotId, name: cmd.name, category: cmd.category, qty: cmd.qty, unit: cmd.unit, note: cmd.note, now });
      events.push({ kind: 'submitted', player: me.id, id: sub.id, slotId: sub.slotId, name: sub.name });
      return true;
    }
    case 'withdrawSubmission':
      submissions.withdraw(world.submissions, cmd.id, me.id);
      return true;
    case 'approveSubmission': {
      const sub = submissions.approve(world.submissions, cmd.id, me.id, cmd.edits || null, now);
      const r = inventory.addNewItem(inv, { name: sub.name, category: sub.category, unit: sub.unit, qty: sub.qty, slotId: sub.slotId, now, by: sub.author });
      sub.itemId = r.item.id;
      events.push({ kind: 'approved', player: me.id, author: sub.author, id: sub.id, name: sub.name, stockIds: [r.stock.id], onlyFor: null });
      events.push({ kind: 'stock-changed', player: me.id, stockIds: [r.stock.id], action: 'added' });
      reward(world, data, sub.author, 'submitItem', sub.id, now, events, 'submit');
      reward(world, data, me.id, 'reviewItem', sub.id, now, events, 'review');
      return true;
    }
    case 'rejectSubmission': {
      const sub = submissions.reject(world.submissions, cmd.id, me.id, cmd.reason, now);
      events.push({ kind: 'rejected', player: me.id, author: sub.author, id: sub.id, name: sub.name });
      return true;
    }
    case 'sendMessage': {
      if (cmd.to && !world.players[cmd.to]) throw new Error('unknown-player');
      const m = messages.post(world.messages, { id: nextId(world, 'msg'), from: me.id, to: cmd.to || null, text: cmd.text, now });
      // Private messages only reach the two people involved.
      events.push(m.to ? { kind: 'message', player: me.id, id: m.id, to: m.to, text: m.text, onlyFor: [m.from, m.to] } : { kind: 'message', player: me.id, id: m.id, to: null, text: m.text });
      return true;
    }
    case 'deleteMessage':
      messages.remove(world.messages, cmd.id, me.id, allowed(data, me.role, 'moderateChat'));
      return true;
    case 'announce': {
      const a = board.announce(world.labInfo, { id: nextId(world, 'ann'), author: me.id, title: cmd.title, text: cmd.text, pinned: cmd.pinned, now });
      events.push({ kind: 'announced', player: me.id, id: a.id, title: a.title || a.text.slice(0, 60) });
      return true;
    }
    case 'removeAnnouncement':
      board.removeAnnouncement(world.labInfo, cmd.id);
      return true;
    case 'pinAnnouncement':
      board.setPinned(world.labInfo, cmd.id, cmd.pinned);
      return true;
    case 'setHours':
      board.setHours(world.labInfo, cmd.rows, now, me.id);
      return true;
    case 'setSchedule':
      board.setSchedule(world.labInfo, cmd.schedule, now, me.id);
      return true;
    default:
      throw new Error('unknown-command');
  }
}
