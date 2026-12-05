// History system: the change log, and undo of a player's own last inventory change.
// Reusable: stores whatever before/after snapshots the caller gives it.

export function record(log, entry, cap = 1000) {
  log.push(entry);
  if (log.length > cap) log.splice(0, log.length - cap);
  return entry;
}

export function lastUndoable(log, playerId) {
  for (let i = log.length - 1; i >= 0; i--) {
    const e = log[i];
    if (e.who === playerId && e.undoable && !e.undone) return e;
  }
  return null;
}
