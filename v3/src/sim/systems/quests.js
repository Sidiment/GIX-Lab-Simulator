// Quests system: one active find-it quest per player. Reusable: the caller
// supplies the distance test, so it knows nothing about the map.

export function start(quests, playerId, { furnitureId, itemId = null, now }) {
  quests[playerId] = { furnitureId, itemId, started: now };
  return quests[playerId];
}

export function cancel(quests, playerId) {
  delete quests[playerId];
}

// Returns the completed quest, or null. distanceTo(furnitureId) -> tiles.
export function check(quests, playerId, distanceTo, radius) {
  const q = quests[playerId];
  if (!q) return null;
  if (distanceTo(q.furnitureId) <= radius) {
    delete quests[playerId];
    return q;
  }
  return null;
}
