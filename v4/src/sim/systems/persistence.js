// Persistence system: turns the changing part of the world into JSON and back.
// v4: the layout is saved too, because lab staff can edit it in the app.

const SAVED_KEYS = ['inventory', 'requests', 'lostFound', 'players', 'progress', 'quests', 'log', 'seq', 'submissions', 'messages', 'labInfo', 'layout', 'layoutRev'];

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

// The world as one person may see it: no player keys, and only their own private messages.
// visibleMessages(list, viewerId) comes from the messages system (passed in so systems stay apart).
export function publicSnapshot(world, publicPlayer, viewerId = null, visibleMessages = null, includeLayout = true) {
  const players = {};
  for (const [id, p] of Object.entries(world.players)) players[id] = publicPlayer(p);
  return {
    rev: world.rev, inventory: world.inventory, requests: world.requests, lostFound: world.lostFound, players,
    progress: world.progress, quests: world.quests, log: world.log.slice(-50),
    submissions: world.submissions.slice(0, 300), labInfo: world.labInfo,
    messages: visibleMessages ? visibleMessages(world.messages, viewerId) : [],
    layoutRev: world.layoutRev || 1,
    // The layout (with pictures) is large, so it is only sent when the caller asks.
    ...(includeLayout ? { layout: world.layout } : {}),
  };
}
