// Persistence system: turns the changing part of the world into JSON and back.
// The layout is data (data/sim/layout.json) and is never saved here.

const SAVED_KEYS = ['inventory', 'requests', 'lostFound', 'players', 'progress', 'quests', 'log', 'seq'];

export function serialize(world) {
  const out = { format: 1, savedAt: new Date().toISOString() };
  for (const k of SAVED_KEYS) out[k] = world[k];
  return JSON.stringify(out);
}

export function deserialize(world, text) {
  const saved = JSON.parse(text);
  if (saved.format !== 1) throw new Error('unknown-save-format');
  for (const k of SAVED_KEYS) if (saved[k] !== undefined) world[k] = saved[k];
  return world;
}

// The world as other people may see it: no player keys.
export function publicSnapshot(world, publicPlayer) {
  const players = {};
  for (const [id, p] of Object.entries(world.players)) players[id] = publicPlayer(p);
  return { rev: world.rev, inventory: world.inventory, requests: world.requests, lostFound: world.lostFound, players, progress: world.progress, quests: world.quests, log: world.log.slice(-50) };
}
