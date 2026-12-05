// Lab Inventory server: runs the ONE shared simulation and serves the page.
// Start it with:  node server/server.js      (optional: PORT=8080)
// Then everyone on the same network opens http://<this computer's address>:8080
//
// The update loop here is the "time spaghetti" from the video, threaded in one fixed order:
//   every tick: 1. apply queued commands in arrival order  2. save if changed
//               3. broadcast snapshot + events  4. broadcast presence

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { createWorld, attachLayout } from '../src/sim/glue/world.js';
import { applyCommand } from '../src/sim/glue/commands.js';
import { serialize, deserialize, publicSnapshot } from '../src/sim/systems/persistence.js';
import { publicView, online, verify } from '../src/sim/systems/players.js';
import { visibleTo } from '../src/sim/systems/messages.js';
import { createSync } from '../src/net/sync-server.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT || 8080);
const TICK_MS = 100;

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const data = {
  layout: readJson('data/sim/layout.json'),
  inventory: readJson('data/sim/inventory.json'),
  game: readJson('data/sim/game.json'),
  config: readJson('data/sim/config.json'),
  requests: readJson('data/sim/requests.json'),
  labInfo: readJson('data/sim/lab-info.json'),
};
// Each browser gets its own private messages, and the (large) layout only when it changed.
const snapshotFor = (viewer, client = null) => {
  const needLayout = !client || client.layoutRev !== world.layoutRev;
  if (client) client.layoutRev = world.layoutRev;
  return publicSnapshot(world, publicView, viewer, visibleTo, needLayout);
};
const SAVE_PATH = path.join(ROOT, data.config.saveFile);

let world = createWorld(data);
if (fs.existsSync(SAVE_PATH)) {
  try { deserialize(world, fs.readFileSync(SAVE_PATH, 'utf8')); attachLayout(world, data); console.log('Loaded', SAVE_PATH); }
  catch (e) { console.error('Could not read save file, starting fresh:', e.message); }
}

const sync = createSync();
const queue = [];
let dirty = false;
let lastSave = 0;
let needsSave = false;

function save() {
  fs.mkdirSync(path.dirname(SAVE_PATH), { recursive: true });
  const tmp = SAVE_PATH + '.tmp';
  fs.writeFileSync(tmp, serialize(world));
  fs.renameSync(tmp, SAVE_PATH);
}

function tick() {
  const now = new Date().toISOString();
  const events = [];
  while (queue.length) {
    const { cmd, done } = queue.shift();
    const res = applyCommand(world, data, cmd, now);
    if (res.changed) dirty = true;
    events.push(...res.events);
    done(res);
  }
  if (dirty) {
    dirty = false;
    sync.broadcastEach('snapshot', snapshotFor);
    needsSave = true;
  }
  if (needsSave && Date.now() - lastSave > 1000) { save(); lastSave = Date.now(); needsSave = false; }
  if (events.length) sync.broadcastEvents(events);
  const presence = {};
  for (const p of online(world.players, now, data.config.onlineTimeoutSeconds)) presence[p.id] = { x: p.x, y: p.y, dir: p.dir, lastSeen: p.lastSeen };
  sync.broadcast('presence', presence);
}
setInterval(tick, TICK_MS);

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.md': 'text/markdown; charset=utf-8', '.svg': 'image/svg+xml' };
const PUBLIC_DIRS = ['src', 'data'];

function serveStatic(req, res) {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
  if (rel === '') rel = 'index.html';
  const top = rel.split('/')[0];
  const ok = rel === 'index.html' || rel === 'style.css' || PUBLIC_DIRS.includes(top);
  const file = path.resolve(ROOT, rel);
  if (!ok || !file.startsWith(ROOT + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    res.writeHead(404); return res.end('Not found');
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/api/hello') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    return res.end(JSON.stringify({ app: 'lab-inventory', version: 4 }));
  }
  if (url.pathname === '/api/stream') {
    // The page passes its saved identity so it can receive its own private messages.
    const id = url.searchParams.get('player'), key = url.searchParams.get('key');
    const viewer = id && key && verify(world.players, id, key) ? id : null;
    return sync.add(res, viewer, snapshotFor(viewer));
  }
  if (url.pathname === '/api/cmd' && req.method === 'POST') {
    let body = '';
    // Pictures for furniture types can be a few hundred KB.
    req.on('data', (c) => { body += c; if (body.length > 600000) req.destroy(); });
    req.on('end', () => {
      let cmd;
      try { cmd = JSON.parse(body); } catch { res.writeHead(400); return res.end('{"ok":false,"error":"bad-json"}'); }
      queue.push({ cmd, done: (r) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ok: r.ok, error: r.error })); } });
    });
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Lab Inventory is running.`);
  console.log(`  On this computer:  http://localhost:${PORT}`);
  for (const list of Object.values(os.networkInterfaces()))
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) console.log(`  On the network:    http://${a.address}:${PORT}`);
});

process.on('SIGINT', () => { save(); process.exit(0); });
