// Layout edit system: place, move and remove furniture, and define furniture types (prefabs).
// A type holds everything shared: size, label, whether it blocks walking, what it opens,
// its shelves (slots) and its picture. Changing a type changes every object of that type.
// Reusable: knows nothing about items, players or drawing. The glue keeps slots in step.

const clean = (s, n) => String(s == null ? '' : s).trim().slice(0, n);
const OPENS = ['shelf', 'requests', 'lostfound', 'none'];
const MAX_IMAGE = 400000; // characters of a data URL (~300 KB picture)

function footprintFree(layout, type, x, y, ignoreId) {
  const { w, h } = layout.world;
  if (x < 0 || y < 0 || x + type.w > w || y + type.h > h) return 'out-of-map';
  for (const f of layout.furniture) {
    if (f.id === ignoreId) continue;
    const t = layout.types[f.type];
    if (!t) continue;
    if (x < f.x + t.w && x + type.w > f.x && y < f.y + t.h && y + type.h > f.y) return 'overlaps';
  }
  return null;
}

function roomFor(layout, type, x, y) {
  const cx = x + type.w / 2, cy = y + type.h / 2;
  let found = null;
  for (const r of layout.rooms) if (cx >= r.x && cy >= r.y && cx < r.x + r.w && cy < r.y + r.h) found = r.id;
  if (!found) for (const r of layout.halls) if (cx >= r.x && cy >= r.y && cx < r.x + r.w && cy < r.y + r.h) found = r.id;
  return found || 'outside';
}

export function place(layout, { id, typeId, x, y, label }) {
  const type = layout.types[typeId];
  if (!type) throw new Error('unknown-type');
  x = Math.round(Number(x)); y = Math.round(Number(y));
  const bad = footprintFree(layout, type, x, y, null);
  if (bad) throw new Error(bad);
  const f = { id, room: roomFor(layout, type, x, y), type: typeId, x, y };
  if (clean(label, 40)) f.label = clean(label, 40);
  layout.furniture.push(f);
  return f;
}

export function move(layout, id, x, y) {
  const f = layout.furniture.find((o) => o.id === id);
  if (!f) throw new Error('unknown-furniture');
  const type = layout.types[f.type];
  x = Math.round(Number(x)); y = Math.round(Number(y));
  const bad = footprintFree(layout, type, x, y, id);
  if (bad) throw new Error(bad);
  const before = { x: f.x, y: f.y, room: f.room };
  f.x = x; f.y = y; f.room = roomFor(layout, type, x, y);
  return { f, before };
}

export function rename(layout, id, label) {
  const f = layout.furniture.find((o) => o.id === id);
  if (!f) throw new Error('unknown-furniture');
  if (clean(label, 40)) f.label = clean(label, 40); else delete f.label;
  return f;
}

export function remove(layout, id) {
  const i = layout.furniture.findIndex((o) => o.id === id);
  if (i < 0) throw new Error('unknown-furniture');
  return layout.furniture.splice(i, 1)[0];
}

// Create or update a type. Size changes are checked against every object of the type.
export function upsertType(layout, typeId, def) {
  const id = clean(typeId, 40).toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  if (!id) throw new Error('bad-type');
  const prev = layout.types[id];
  const w = Math.max(1, Math.min(12, Math.round(Number(def.w ?? prev?.w ?? 1))));
  const h = Math.max(1, Math.min(12, Math.round(Number(def.h ?? prev?.h ?? 1))));
  const opens = OPENS.includes(def.opens) ? def.opens : (prev ? (prev.opens || (prev.decor ? 'none' : 'shelf')) : 'shelf');
  const slots = Array.isArray(def.slots) ? def.slots.map((s) => clean(s, 30)).filter(Boolean).slice(0, 8) : (prev?.slots || []);
  const next = {
    ...(prev || {}),
    w, h,
    label: clean(def.label ?? prev?.label, 40) || 'Object',
    block: def.block === undefined ? (prev ? prev.block !== false : true) : !!def.block,
    slots: opens === 'shelf' ? (slots.length ? slots : ['Shelf']) : [],
    description: clean(def.description ?? prev?.description, 400),
  };
  if (opens === 'none') next.decor = true; else delete next.decor;
  if (opens === 'requests' || opens === 'lostfound') next.opens = opens; else delete next.opens;
  if (next.block) delete next.block; else next.block = false; // stored only when false, as in the seed data
  if (prev && (prev.w !== w || prev.h !== h)) {
    const old = layout.types[id];
    layout.types[id] = next;
    for (const f of layout.furniture.filter((o) => o.type === id)) {
      const bad = footprintFree(layout, next, f.x, f.y, f.id);
      if (bad) { layout.types[id] = old; throw new Error('resize-' + bad); }
    }
  }
  layout.types[id] = next;
  return { id, type: next, created: !prev };
}

export function setImage(layout, typeId, dataUrl) {
  const t = layout.types[typeId];
  if (!t) throw new Error('unknown-type');
  if (!dataUrl) { delete t.image; return t; }
  const s = String(dataUrl);
  if (!/^data:image\/(png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(s)) throw new Error('bad-image');
  if (s.length > MAX_IMAGE) throw new Error('image-too-big');
  t.image = s;
  return t;
}

export function removeType(layout, typeId) {
  if (!layout.types[typeId]) throw new Error('unknown-type');
  if (layout.furniture.some((f) => f.type === typeId)) throw new Error('type-in-use');
  delete layout.types[typeId];
}
