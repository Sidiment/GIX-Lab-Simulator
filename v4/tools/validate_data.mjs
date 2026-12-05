// Checks the database for broken references and overlaps. Run: node tools/validate_data.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGrid, isWalkable, approachTiles } from '../src/sim/systems/layout.js';
import { findPath } from '../src/sim/systems/movement.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const layout = read('data/sim/layout.json');
const inv = read('data/sim/inventory.json');
const game = read('data/sim/game.json');
const tutorials = read('data/sim/tutorials.json').tutorials;
const sprites = read('data/view/sprites.json').sprites;
const errors = [];
const err = (m) => errors.push(m);

const areaIds = new Set([...layout.rooms.map((r) => r.id), ...layout.halls.map((h) => h.id)]);
const furnIds = new Set();
const occupied = new Map();
for (const f of layout.furniture) {
  if (furnIds.has(f.id)) err(`duplicate furniture id ${f.id}`);
  furnIds.add(f.id);
  if (!areaIds.has(f.room)) err(`${f.id}: unknown room ${f.room}`);
  const t = layout.types[f.type];
  if (!t) { err(`${f.id}: unknown type ${f.type}`); continue; }
  if (!sprites[f.type]) err(`${f.id}: no sprite for type ${f.type}`);
  if (t.block === false) continue;
  for (let y = f.y; y < f.y + t.h; y++) for (let x = f.x; x < f.x + t.w; x++) {
    const k = `${x},${y}`;
    if (occupied.has(k)) err(`${f.id} overlaps ${occupied.get(k)} at ${k}`);
    occupied.set(k, f.id);
  }
}
const grid = buildGrid(layout);
// Furniture inside a room must not sit on its walls.
for (const f of layout.furniture) {
  const r = layout.rooms.find((x) => x.id === f.room);
  const t = layout.types[f.type];
  if (!r || !t) continue;
  if (f.x <= r.x || f.y <= r.y || f.x + t.w >= r.x + r.w || f.y + t.h >= r.y + r.h) err(`${f.id} touches the walls of ${r.id}`);
}
// Every furniture piece that holds items must be reachable from the spawn point.
const spawn = { x: Math.floor(layout.spawn.x), y: Math.floor(layout.spawn.y) };
if (!isWalkable(grid, spawn.x, spawn.y)) err('spawn point is not walkable');
for (const f of layout.furniture) {
  const t = layout.types[f.type];
  if (t.decor) continue;
  const goals = approachTiles(layout, grid, f, spawn);
  const p = findPath((x, y) => isWalkable(grid, x, y), grid.w, grid.h, spawn, goals);
  if (!p) err(`${f.id} cannot be reached from the spawn point`);
}
const slotIds = new Set();
for (const s of inv.slots) {
  if (slotIds.has(s.id)) err(`duplicate slot ${s.id}`);
  slotIds.add(s.id);
  if (!furnIds.has(s.furniture)) err(`slot ${s.id}: unknown furniture ${s.furniture}`);
}
const itemIds = new Set(inv.items.map((i) => i.id));
for (const i of inv.items) if (i.tutorial && !tutorials[i.tutorial]) err(`item ${i.id}: unknown tutorial ${i.tutorial}`);
const stockIds = new Set();
for (const st of inv.stock) {
  if (stockIds.has(st.id)) err(`duplicate stock ${st.id}`);
  stockIds.add(st.id);
  if (!itemIds.has(st.item)) err(`stock ${st.id}: unknown item ${st.item}`);
  if (!slotIds.has(st.slot)) err(`stock ${st.id}: unknown slot ${st.slot}`);
  if (!inv.statuses.includes(st.status)) err(`stock ${st.id}: unknown status ${st.status}`);
}
for (const [action, roles] of Object.entries(game.permissions))
  for (const r of roles) if (!game.roles.some((x) => x.id === r)) err(`permission ${action}: unknown role ${r}`);

if (errors.length) { console.error(errors.join('\n')); console.error(`\n${errors.length} problem(s) found.`); process.exit(1); }
console.log(`Data OK: ${layout.rooms.length} rooms, ${layout.furniture.length} furniture, ${inv.slots.length} slots, ${inv.items.length} items, ${inv.stock.length} stock entries.`);
