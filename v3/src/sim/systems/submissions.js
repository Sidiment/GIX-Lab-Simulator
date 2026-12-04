// Submissions system: anyone can propose a new item for a shelf. It waits as "pending"
// until a reviewer approves (optionally with edits) or rejects it.
// Reusable: knows nothing about roles, points or drawing.

const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);

export function submit(list, { id, author, slotId, name, category, qty, unit, note, now }) {
  const nm = clean(name, 60);
  if (!nm) throw new Error('empty-item-name');
  const q = Math.floor(Number(qty));
  if (!(q >= 0) || q > 1000) throw new Error('bad-quantity');
  const sub = { id, author, slotId, name: nm, category: clean(category, 30) || 'other', qty: q, unit: clean(unit, 20) || 'pcs', note: clean(note, 200), state: 'pending', created: now, reviewer: null, reviewed: null };
  list.unshift(sub);
  return sub;
}

export function byId(list, id) { return list.find((s) => s.id === id) || null; }

export function pending(list) { return list.filter((s) => s.state === 'pending'); }

// edits may change name, category, qty or unit before approving.
export function approve(list, id, reviewer, edits, now) {
  const sub = byId(list, id);
  if (!sub || sub.state !== 'pending') throw new Error('submission-closed');
  if (edits) {
    if (edits.name != null && clean(edits.name, 60)) sub.name = clean(edits.name, 60);
    if (edits.category != null && clean(edits.category, 30)) sub.category = clean(edits.category, 30);
    if (edits.unit != null && clean(edits.unit, 20)) sub.unit = clean(edits.unit, 20);
    if (edits.qty != null) { const q = Math.floor(Number(edits.qty)); if (q >= 0 && q <= 1000) sub.qty = q; }
  }
  sub.state = 'approved'; sub.reviewer = reviewer; sub.reviewed = now;
  return sub;
}

export function reject(list, id, reviewer, reason, now) {
  const sub = byId(list, id);
  if (!sub || sub.state !== 'pending') throw new Error('submission-closed');
  sub.state = 'rejected'; sub.reviewer = reviewer; sub.reviewed = now; sub.reason = clean(reason, 120);
  return sub;
}

// Authors may withdraw their own pending submission.
export function withdraw(list, id, playerId) {
  const i = list.findIndex((s) => s.id === id);
  if (i < 0 || list[i].state !== 'pending') throw new Error('submission-closed');
  if (list[i].author !== playerId) throw new Error('not-author');
  return list.splice(i, 1)[0];
}
