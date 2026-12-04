// Search system: ranks items against a text query and lists where each one is.
// Reusable: takes plain data in, returns plain results.

function norm(s) {
  return String(s || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9 ]/g, ' ').trim();
}

export function search(query, { items, stock, slots, furniture }, limit = 8) {
  const q = norm(query);
  if (!q) return [];
  const words = q.split(/\s+/);
  const slotMap = new Map(slots.map((s) => [s.id, s]));
  const furnMap = new Map(furniture.map((f) => [f.id, f]));
  const results = [];
  for (const item of items) {
    const name = norm(item.name);
    const tags = item.tags.map(norm);
    const cat = norm(item.category);
    let score = 0;
    if (name === q) score += 10;
    if (name.startsWith(q)) score += 6;
    if (name.includes(q)) score += 4;
    for (const w of words) {
      if (name.split(' ').some((p) => p.startsWith(w))) score += 2;
      if (tags.some((t) => t === w || t.startsWith(w))) score += 2;
      if (cat.startsWith(w)) score += 1;
    }
    if (score <= 0) continue;
    const locations = stock
      .filter((s) => s.item === item.id)
      .map((s) => {
        const slot = slotMap.get(s.slot);
        const f = slot && furnMap.get(slot.furniture);
        return { stockId: s.id, slotId: s.slot, slotLabel: slot ? slot.label : '?', furnitureId: f ? f.id : null, roomId: f ? f.room : null, qty: s.qty, status: s.status };
      })
      .sort((a, b) => (a.status === 'available' ? -1 : 1) - (b.status === 'available' ? -1 : 1));
    results.push({ item, score, locations });
  }
  results.sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name));
  return results.slice(0, limit);
}
