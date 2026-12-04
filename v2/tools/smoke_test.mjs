// Runs the simulation without a browser and checks the main rules. Run: node tools/smoke_test.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createWorld } from '../src/sim/glue/world.js';
import { applyCommand } from '../src/sim/glue/commands.js';
import { search } from '../src/sim/systems/search.js';
import { serialize, deserialize } from '../src/sim/systems/persistence.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const data = { layout: read('data/sim/layout.json'), inventory: read('data/sim/inventory.json'), game: read('data/sim/game.json'), config: read('data/sim/config.json'), requests: read('data/sim/requests.json') };
const world = createWorld(data);
let t = Date.parse('2026-12-04T12:00:00Z');
const now = (mins = 1) => new Date((t += mins * 60000)).toISOString();
const run = (cmd, mins) => applyCommand(world, data, cmd, now(mins));

const amy = { player: 'amy-000001', key: 'key-amy-123' };
const sam = { player: 'sam-000002', key: 'key-sam-123' };
assert.equal(run({ type: 'join', ...amy, name: 'Amy', avatar: 'sun', role: 'student' }).ok, true);
assert.equal(run({ type: 'join', ...sam, name: 'Sam', avatar: 'sky', role: 'student-staff', code: 'wrong' }).error, 'wrong-staff-code');
assert.equal(run({ type: 'join', ...sam, name: 'Sam', avatar: 'sky', role: 'student-staff', code: data.config.staffCode }).ok, true);
assert.equal(run({ type: 'join', player: amy.player, key: 'stolen-key-1', name: 'X', avatar: 'sun', role: 'student' }).error, 'identity-taken');

// Search finds filament on the filament rack.
const hits = search('pla', { items: world.inventory.items, stock: world.inventory.stock, slots: world.inventory.slots, furniture: data.layout.furniture });
assert.ok(hits.length >= 2 && hits[0].locations[0].furnitureId === 'ms-filament');

// Anyone can change status; points awarded once per cooldown.
const glue = world.inventory.stock.find((s) => s.item === 'glue-gun');
let r = run({ type: 'setStatus', ...amy, stockId: glue.id, status: 'in use' });
assert.ok(r.ok && r.events.some((e) => e.kind === 'points' && e.points === data.game.points.updateStatus));
r = run({ type: 'setStatus', ...amy, stockId: glue.id, status: 'available' });
assert.ok(r.ok && !r.events.some((e) => e.kind === 'points'), 'cooldown blocks repeat points');

// Only student lab staff can restock.
const black = world.inventory.stock.find((s) => s.item === 'pla-black');
assert.equal(run({ type: 'restock', ...amy, stockId: black.id, qty: 4 }).error, 'not-allowed');
r = run({ type: 'restock', ...sam, stockId: black.id, qty: 4 });
assert.ok(r.ok && black.qty === 6 && black.status === 'available');

// Move, then undo.
const calipers = world.inventory.stock.find((s) => s.item === 'calipers' && s.slot === 'ms-shared-table#1');
r = run({ type: 'moveStock', ...amy, stockId: calipers.id, toSlot: 'ms-shelf-n5#1' });
assert.ok(r.ok);
assert.ok(!world.inventory.stock.some((s) => s.id === calipers.id), 'merged into the shelf stack');
const merged = world.inventory.stock.find((s) => s.item === 'calipers' && s.slot === 'ms-shelf-n5#1');
assert.equal(merged.qty, 4);
assert.ok(run({ type: 'undo', ...amy }).ok);
assert.equal(world.inventory.stock.find((s) => s.item === 'calipers' && s.slot === 'ms-shelf-n5#1').qty, 3);
assert.ok(world.inventory.stock.some((s) => s.id === calipers.id), 'undo restores the moved stack');

// Requests: everyone sees them; the author thanks a helper, who earns points.
r = run({ type: 'postRequest', ...amy, text: 'Need a 10k resistor' });
const req = world.requests[0];
assert.equal(run({ type: 'helpRequest', ...amy, requestId: req.id }).error, 'own-request');
assert.ok(run({ type: 'helpRequest', ...sam, requestId: req.id }).ok);
assert.equal(run({ type: 'resolveRequest', ...sam, requestId: req.id }).error, 'not-author');
r = run({ type: 'resolveRequest', ...amy, requestId: req.id, helperId: sam.player });
assert.ok(r.ok && r.events.some((e) => e.kind === 'points' && e.player === sam.player));

// Find-it quest completes when the avatar walks up to the furniture.
assert.ok(run({ type: 'startQuest', ...amy, furnitureId: 'ms-filament', itemId: 'pla-white' }).ok);
r = run({ type: 'move', ...amy, x: 20, y: 27.5 });
assert.ok(!r.events.some((e) => e.kind === 'quest-done'));
r = run({ type: 'move', ...amy, x: 57, y: 20.5 });
assert.ok(r.events.some((e) => e.kind === 'quest-done'), 'quest completes near the rack');
assert.ok(r.events.some((e) => e.kind === 'badge' && e.badge === 'first-find'));

// Lost and found.
r = run({ type: 'reportLost', ...amy, description: 'Black hoodie', roomId: 'maker-space' });
assert.ok(r.ok);
assert.ok(run({ type: 'returnLost', ...sam, id: world.lostFound[0].id }).ok);

// Save and load round trip.
const copy = createWorld(data);
deserialize(copy, serialize(world));
assert.equal(copy.inventory.stock.length, world.inventory.stock.length);
assert.equal(copy.progress.players[amy.player].points, world.progress.players[amy.player].points);
assert.ok(world.progress.lab.count > 0);

console.log('All simulation checks passed.', JSON.stringify({ amy: world.progress.players[amy.player].points, sam: world.progress.players[sam.player].points, lab: world.progress.lab }));
