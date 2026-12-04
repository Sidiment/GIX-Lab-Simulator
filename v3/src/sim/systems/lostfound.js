// Lost and found system. Reusable: plain list in, plain list out.

export function report(list, { id, reporter, description, roomId = null, furnitureId = null, now }) {
  const clean = String(description || '').trim().slice(0, 160);
  if (!clean) throw new Error('empty-description');
  const entry = { id, reporter, description: clean, roomId, furnitureId, created: now, state: 'open', returnedBy: null, returned: null };
  list.unshift(entry);
  return entry;
}

export function markReturned(list, id, playerId, now) {
  const e = list.find((x) => x.id === id);
  if (!e || e.state !== 'open') throw new Error('already-returned');
  e.state = 'returned';
  e.returnedBy = playerId;
  e.returned = now;
  return e;
}
