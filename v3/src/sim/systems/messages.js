// Messages system: a public lab channel and private messages between two people.
// Separate from requests. Reusable: knows nothing about roles or drawing.

const MAX_KEEP = 2000;

export function post(list, { id, from, to = null, text, now }) {
  const body = String(text || '').trim().slice(0, 500);
  if (!body) throw new Error('empty-message');
  if (to === from) throw new Error('message-self');
  const m = { id, from, to: to || null, text: body, at: now };
  list.push(m);
  if (list.length > MAX_KEEP) list.splice(0, list.length - MAX_KEEP);
  return m;
}

// Only the author, or someone allowed to moderate, removes a public message.
export function remove(list, id, playerId, canModerate = false) {
  const i = list.findIndex((m) => m.id === id);
  if (i < 0) throw new Error('unknown-message');
  const m = list[i];
  if (m.from !== playerId && !(canModerate && !m.to)) throw new Error('not-author');
  return list.splice(i, 1)[0];
}

// What one person may see: every public message (latest ones) and their own private ones.
export function visibleTo(list, viewerId, publicLimit = 200) {
  const pub = list.filter((m) => !m.to).slice(-publicLimit);
  const priv = viewerId ? list.filter((m) => m.to && (m.to === viewerId || m.from === viewerId)) : [];
  return [...pub, ...priv].sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
}
