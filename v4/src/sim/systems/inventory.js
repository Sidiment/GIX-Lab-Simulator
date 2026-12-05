// Inventory system: items, slots and stock. These three always change together,
// so they are one system (the video's "merge what cannot be separated" rule).
// Reusable: knows nothing about players, points or drawing.

export const itemById = (inv, id) => inv.items.find((i) => i.id === id) || null;
export const slotById = (inv, id) => inv.slots.find((s) => s.id === id) || null;
export const stockById = (inv, id) => inv.stock.find((s) => s.id === id) || null;

export function slotsForFurniture(inv, furnitureId) {
  return inv.slots.filter((s) => s.furniture === furnitureId).sort((a, b) => a.order - b.order);
}

export function stockInSlot(inv, slotId) {
  return inv.stock.filter((s) => s.slot === slotId);
}

export function stockForFurniture(inv, furnitureId) {
  const out = [];
  for (const slot of slotsForFurniture(inv, furnitureId))
    for (const st of stockInSlot(inv, slot.id)) out.push({ stock: st, slot, item: itemById(inv, st.item) });
  return out;
}

export function totalQty(inv, itemId) {
  return inv.stock.filter((s) => s.item === itemId).reduce((n, s) => n + s.qty, 0);
}

const copy = (o) => (o ? JSON.parse(JSON.stringify(o)) : o);

function touch(st, now, by) {
  st.updated = now;
  st.by = by;
}

export function setStatus(inv, stockId, status, now, by) {
  if (!inv.statuses.includes(status)) throw new Error('unknown-status');
  const st = stockById(inv, stockId);
  if (!st) throw new Error('unknown-stock');
  if (st.status === status) throw new Error('no-change');
  const before = [copy(st)];
  st.status = status;
  touch(st, now, by);
  return { before, after: [copy(st)], target: st.item };
}

// Move a whole stack to another slot. Merges into a matching stack there.
export function moveStock(inv, stockId, toSlotId, now, by, newId) {
  const st = stockById(inv, stockId);
  if (!st) throw new Error('unknown-stock');
  if (!slotById(inv, toSlotId)) throw new Error('unknown-slot');
  if (st.slot === toSlotId) throw new Error('no-change');
  const merge = inv.stock.find((s) => s.slot === toSlotId && s.item === st.item && s.status === st.status);
  const before = [copy(st)].concat(merge ? [copy(merge)] : []);
  if (merge) {
    merge.qty += st.qty;
    touch(merge, now, by);
    inv.stock.splice(inv.stock.indexOf(st), 1);
    return { before, after: [copy(merge)], target: st.item };
  }
  st.slot = toSlotId;
  touch(st, now, by);
  return { before, after: [copy(st)], target: st.item };
}

export function restock(inv, stockId, addQty, now, by) {
  const st = stockById(inv, stockId);
  if (!st) throw new Error('unknown-stock');
  const n = Math.floor(Number(addQty));
  if (!(n > 0) || n > 1000) throw new Error('bad-quantity');
  const before = [copy(st)];
  st.qty += n;
  if (st.status === 'running low' || st.status === 'missing') st.status = 'available';
  touch(st, now, by);
  return { before, after: [copy(st)], target: st.item };
}

// Put stock entries back to a recorded state (used by undo).
export function restore(inv, before, after) {
  for (const a of after) {
    const i = inv.stock.findIndex((s) => s.id === a.id);
    if (i >= 0) inv.stock.splice(i, 1);
  }
  for (const b of before) inv.stock.push(copy(b));
}

// Stacks that need a restock: flagged running low, or below the item's minimum.
export function needsRestock(inv) {
  return inv.stock.filter((s) => {
    const item = itemById(inv, s.item);
    return s.status === 'running low' || (item && item.min != null && s.qty < item.min && s.status !== 'broken');
  });
}

// Add a brand-new item to a slot (used when a submission is approved).
export function addNewItem(inv, { name, category, unit, qty, slotId, now, by }) {
  if (!slotById(inv, slotId)) throw new Error('unknown-slot');
  const base = String(name).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'item';
  let id = base, n = 2;
  while (itemById(inv, id)) id = `${base}-${n++}`;
  const item = { id, name, category, unit, tags: [] };
  inv.items.push(item);
  let sid = `st-${inv.stock.length + 1}`; n = 1;
  while (stockById(inv, sid)) sid = `st-${inv.stock.length + 1}-${n++}`;
  const st = { id: sid, item: id, slot: slotId, qty, status: 'available', updated: now, by };
  inv.stock.push(st);
  return { item, stock: st };
}
