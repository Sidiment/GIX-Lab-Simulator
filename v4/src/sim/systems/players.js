// Players system: identity, role, avatar and position.
// Identity is deliberately light: a random id plus a secret key saved on the device.

export function join(players, { id, key, name, avatar, role, now }) {
  const cleanName = String(name || '').trim().slice(0, 20);
  if (!cleanName) throw new Error('empty-name');
  if (!/^[a-z0-9-]{6,40}$/i.test(id) || !key || String(key).length < 8) throw new Error('bad-identity');
  const existing = players[id];
  if (existing && existing.key !== key) throw new Error('identity-taken');
  const p = existing || { id, key, joined: now, x: null, y: null, dir: 'down' };
  p.name = cleanName;
  p.avatar = avatar;
  p.role = role;
  p.lastSeen = now;
  players[id] = p;
  return p;
}

export function verify(players, id, key) {
  const p = players[id];
  return !!p && p.key === key;
}

export function setPosition(players, id, x, y, dir, now) {
  const p = players[id];
  if (!p) return null;
  p.x = x; p.y = y; p.dir = dir || p.dir; p.lastSeen = now;
  return p;
}

export function touch(players, id, now) {
  if (players[id]) players[id].lastSeen = now;
}

export function online(players, now, timeoutSeconds) {
  const cutoff = Date.parse(now) - timeoutSeconds * 1000;
  return Object.values(players).filter((p) => p.x != null && Date.parse(p.lastSeen) >= cutoff);
}

// What other clients may see about a player (never the key).
export function publicView(p) {
  return { id: p.id, name: p.name, avatar: p.avatar, role: p.role, x: p.x, y: p.y, dir: p.dir, lastSeen: p.lastSeen };
}
