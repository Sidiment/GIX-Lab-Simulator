// Runs the simulation without a browser and checks the main rules. Run: node tools/smoke_test.mjs
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createWorld, attachLayout } from '../src/sim/glue/world.js';
import { applyCommand } from '../src/sim/glue/commands.js';
import { search } from '../src/sim/systems/search.js';
import { serialize, deserialize, publicSnapshot } from '../src/sim/systems/persistence.js';
import { visibleTo } from '../src/sim/systems/messages.js';
import { publicView } from '../src/sim/systems/players.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const data = { layout: read('data/sim/layout.json'), inventory: read('data/sim/inventory.json'), game: read('data/sim/game.json'), config: read('data/sim/config.json'), requests: read('data/sim/requests.json'), labInfo: read('data/sim/lab-info.json') };
const world = createWorld(data);
let t = Date.parse('2026-12-04T12:00:00Z');
const now = (mins = 1) => new Date((t += mins * 60000)).toISOString();
const run = (cmd, mins) => applyCommand(world, data, cmd, now(mins));

const amy = { player: 'amy-000001', key: 'key-amy-123' };
const sam = { player: 'sam-000002', key: 'key-sam-123' };
assert.equal(run({ type: 'join', ...amy, name: 'Amy', avatar: 'sun', role: 'student' }).ok, true);
assert.equal(run({ type: 'join', ...sam, name: 'Sam', avatar: 'sky', role: 'student-staff', code: 'wrong' }).error, 'wrong-staff-code');
assert.equal(run({ type: 'join', ...sam, name: 'Sam', avatar: 'sky', role: 'student-staff', code: data.config.staffCodes['student-staff'] }).ok, true);
assert.equal(run({ type: 'join', player: 'kim-000003', key: 'key-kim-123', name: 'Kim', avatar: 'leaf', role: 'staff', code: data.config.staffCodes['student-staff'] }).error, 'wrong-staff-code', 'student staff code does not open lab staff');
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

// v3: anyone submits a new item; only reviewers approve; approval adds it and awards points.
const kim = { player: 'kim-000003', key: 'key-kim-123' };
assert.ok(run({ type: 'join', ...kim, name: 'Kim', avatar: 'leaf', role: 'staff', code: data.config.staffCodes.staff }).ok);
const slot = world.inventory.slots[0].id;
r = run({ type: 'submitItem', ...amy, slotId: slot, name: 'Kapton tape', category: 'consumables', qty: 3, unit: 'rolls' });
assert.ok(r.ok);
const sub = world.submissions[0];
assert.equal(sub.state, 'pending');
assert.equal(run({ type: 'approveSubmission', ...amy, id: sub.id }).error, 'not-allowed');
const before = world.progress.players[amy.player].points;
r = run({ type: 'approveSubmission', ...sam, id: sub.id, edits: { qty: 4 } });
assert.ok(r.ok, r.error);
assert.equal(world.progress.players[amy.player].points, before + data.game.points.submitItem);
const added = world.inventory.items.find((i) => i.name === 'Kapton tape');
assert.ok(added && world.inventory.stock.some((s) => s.item === added.id && s.qty === 4 && s.slot === slot));
assert.equal(run({ type: 'approveSubmission', ...sam, id: sub.id }).error, 'submission-closed');
assert.ok(run({ type: 'submitItem', ...amy, slotId: slot, name: 'Junk', qty: 1 }).ok);
assert.ok(run({ type: 'rejectSubmission', ...kim, id: world.submissions[0].id, reason: 'duplicate' }).ok);

// Messages: public for all, private only for the two people.
assert.ok(run({ type: 'sendMessage', ...amy, text: 'Hi lab!' }).ok);
r = run({ type: 'sendMessage', ...amy, to: sam.player, text: 'Secret: PLA is in my locker' });
assert.ok(r.ok && r.events[0].onlyFor.includes(sam.player));
const forKim = publicSnapshot(world, publicView, kim.player, visibleTo).messages;
const forSam = publicSnapshot(world, publicView, sam.player, visibleTo).messages;
assert.ok(forKim.some((m) => m.text === 'Hi lab!') && !forKim.some((m) => m.to));
assert.ok(forSam.some((m) => m.text.startsWith('Secret')));
assert.equal(publicSnapshot(world, publicView, null, visibleTo).messages.filter((m) => m.to).length, 0);
assert.equal(run({ type: 'deleteMessage', ...sam, id: world.messages[0].id }).error, 'not-author');
assert.ok(run({ type: 'deleteMessage', ...kim, id: world.messages[0].id }).ok, 'lab staff moderate public chat');

// Announcements and hours: lab staff only.
assert.equal(run({ type: 'announce', ...sam, title: 'x', text: 'y' }).error, 'not-allowed');
assert.ok(run({ type: 'announce', ...kim, title: 'Laser cutter down', text: 'Back Monday', pinned: true }).ok);
assert.ok(run({ type: 'setHours', ...kim, rows: [{ label: 'Mon', value: '9-5' }] }).ok);
assert.equal(world.labInfo.hours.length, 1);
assert.ok(run({ type: 'setSchedule', ...kim, schedule: { columns: ['Mon'], rows: [{ label: '9-12', cells: ['Sam'] }] } }).ok);

// Monthly MVP: the first action in a new month crowns last month's top player.
const anns = world.labInfo.announcements.length;
t = Date.parse('2027-01-02T12:00:00Z');
r = run({ type: 'setStatus', ...kim, stockId: glue.id, status: 'in use' });
assert.ok(r.events.some((e) => e.kind === 'mvp'));
assert.equal(world.labInfo.announcements.length, anns + 1);
assert.equal(world.progress.mvps[0].month, '2026-12');

// v4: lab staff edit the map; types work like prefabs; shelves follow the type.
assert.equal(run({ type: 'placeFurniture', ...sam, typeId: 'cabinet', x: 40, y: 10 }).error, 'not-allowed');
assert.equal(run({ type: 'placeFurniture', ...kim, typeId: 'cabinet', x: 32, y: 2 }).error, 'overlaps');
r = run({ type: 'saveType', ...kim, typeId: 'parts-bin', def: { label: 'Parts bin', w: 2, h: 1, opens: 'shelf', slots: ['Left', 'Right'], description: 'small grey bins' } });
assert.ok(r.ok, r.error);
r = run({ type: 'placeFurniture', ...kim, typeId: 'parts-bin', x: 44, y: 12 });
assert.ok(r.ok, r.error);
const bin = world.layout.furniture[world.layout.furniture.length - 1];
assert.equal(world.inventory.slots.filter((x) => x.furniture === bin.id).length, 2);
assert.ok(run({ type: 'saveType', ...kim, typeId: 'parts-bin', def: { slots: ['Left', 'Middle', 'Right'] } }).ok);
assert.equal(world.inventory.slots.filter((x) => x.furniture === bin.id).length, 3);
assert.ok(run({ type: 'submitItem', ...amy, slotId: `${bin.id}#3`, name: 'Zip ties', qty: 50 }).ok);
assert.ok(run({ type: 'approveSubmission', ...kim, id: world.submissions[0].id }).ok);
assert.equal(run({ type: 'saveType', ...kim, typeId: 'parts-bin', def: { slots: ['Left'] } }).error, 'shelf-not-empty');
assert.equal(world.layout.types['parts-bin'].slots.length, 3, 'failed type change is rolled back');
assert.equal(run({ type: 'removeFurniture', ...kim, id: bin.id }).error, 'shelf-not-empty');
assert.ok(run({ type: 'moveFurniture', ...kim, id: bin.id, x: 44, y: 14 }).ok);
assert.equal(bin.y, 14);
assert.equal(run({ type: 'setTypeImage', ...kim, typeId: 'parts-bin', image: 'javascript:alert(1)' }).error, 'bad-image');
assert.ok(run({ type: 'setTypeImage', ...kim, typeId: 'parts-bin', image: 'data:image/png;base64,iVBORw0KGgo=' }).ok);
const rev0 = world.layoutRev;
assert.ok(run({ type: 'confirmStock', ...amy, stockId: glue.id }).ok);
assert.equal(world.layoutRev, rev0);

// Save and load round trip.
const copy = createWorld(data);
deserialize(copy, serialize(world)); attachLayout(copy, data);
assert.equal(copy.inventory.stock.length, world.inventory.stock.length);
assert.ok(copy.layout.types['parts-bin'] && copy.layout.furniture.some((f) => f.id === bin.id), 'edited layout is saved');
assert.equal(copy.progress.players[amy.player].points, world.progress.players[amy.player].points);
assert.ok(world.progress.lab.count > 0);

console.log('All simulation checks passed.', JSON.stringify({ amy: world.progress.players[amy.player].points, sam: world.progress.players[sam.player].points, lab: world.progress.lab }));
