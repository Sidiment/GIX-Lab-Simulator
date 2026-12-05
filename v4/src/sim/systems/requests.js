// Requests system: a shared board of asks. Everyone sees every request;
// the author manages their own; roles allowed to manage any request (lab staff) may close any. Reusable: no knowledge of points or drawing.

export function post(list, { id, author, text, itemId = null, furnitureId = null, now }) {
  const clean = String(text || '').trim().slice(0, 200);
  if (!clean) throw new Error('empty-request');
  const req = { id, author, text: clean, itemId, furnitureId, state: 'open', helpers: [], created: now, resolved: null, thanked: null };
  list.unshift(req);
  return req;
}

export function byId(list, id) {
  return list.find((r) => r.id === id) || null;
}

export function help(list, id, playerId) {
  const req = byId(list, id);
  if (!req || req.state !== 'open') throw new Error('request-closed');
  if (req.author === playerId) throw new Error('own-request');
  if (!req.helpers.includes(playerId)) req.helpers.push(playerId);
  return req;
}

export function resolve(list, id, playerId, helperId, now, canManageAny = false) {
  const req = byId(list, id);
  if (!req || req.state !== 'open') throw new Error('request-closed');
  if (req.author !== playerId && !canManageAny) throw new Error('not-author');
  if (helperId && !req.helpers.includes(helperId)) throw new Error('not-a-helper');
  req.state = 'resolved';
  req.resolved = now;
  req.thanked = helperId || null;
  return req;
}

export function remove(list, id, playerId, canManageAny = false) {
  const i = list.findIndex((r) => r.id === id);
  if (i < 0) throw new Error('unknown-request');
  if (list[i].author !== playerId && !canManageAny) throw new Error('not-author');
  return list.splice(i, 1)[0];
}

export function openRequests(list) {
  return list.filter((r) => r.state === 'open');
}
