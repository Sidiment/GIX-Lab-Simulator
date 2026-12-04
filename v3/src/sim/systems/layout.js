// Layout system: rooms, halls, furniture and the walkable grid.
// Reusable: knows nothing about items, players or drawing.

export function buildGrid(layout) {
  const { w, h } = layout.world;
  const walk = new Uint8Array(w * h); // 0 = blocked, 1 = floor
  const idx = (x, y) => y * w + x;
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;

  for (const hall of layout.halls) {
    for (let y = hall.y; y < hall.y + hall.h; y++)
      for (let x = hall.x; x < hall.x + hall.w; x++) if (inside(x, y)) walk[idx(x, y)] = 1;
  }
  for (const room of layout.rooms) {
    for (let y = room.y; y < room.y + room.h; y++)
      for (let x = room.x; x < room.x + room.w; x++) {
        if (!inside(x, y)) continue;
        const border = x === room.x || y === room.y || x === room.x + room.w - 1 || y === room.y + room.h - 1;
        walk[idx(x, y)] = border || room.kind === 'unmapped' ? 0 : 1;
      }
  }
  for (const room of layout.rooms) for (const [x, y] of room.doors) if (inside(x, y)) walk[idx(x, y)] = 1;
  for (const f of layout.furniture) {
    const t = layout.types[f.type];
    if (!t || t.block === false) continue;
    for (let y = f.y; y < f.y + t.h; y++) for (let x = f.x; x < f.x + t.w; x++) if (inside(x, y)) walk[idx(x, y)] = 0;
  }
  return { w, h, walk };
}

export function isWalkable(grid, tx, ty) {
  if (tx < 0 || ty < 0 || tx >= grid.w || ty >= grid.h) return false;
  return grid.walk[ty * grid.w + tx] === 1;
}

export function isDoor(layout, tx, ty) {
  return layout.rooms.some((r) => r.doors.some(([x, y]) => x === tx && y === ty));
}

export function roomAt(layout, tx, ty) {
  let found = null;
  for (const r of layout.rooms) if (tx >= r.x && ty >= r.y && tx < r.x + r.w && ty < r.y + r.h) found = r;
  return found;
}

export function furnitureById(layout, id) {
  return layout.furniture.find((f) => f.id === id) || null;
}

export function furnitureAt(layout, tx, ty) {
  let decor = null;
  for (const f of layout.furniture) {
    const t = layout.types[f.type];
    if (tx >= f.x && ty >= f.y && tx < f.x + t.w && ty < f.y + t.h) {
      if (!t.decor) return f;
      decor = decor || f;
    }
  }
  return decor;
}

export function furnitureCenter(layout, f) {
  const t = layout.types[f.type];
  return { x: f.x + t.w / 2, y: f.y + t.h / 2 };
}

export function furnitureLabel(layout, f) {
  return f.label || layout.types[f.type].label;
}

// Walkable tiles touching a furniture piece, nearest to `from` first.
export function approachTiles(layout, grid, f, from) {
  const t = layout.types[f.type];
  const out = [];
  for (let y = f.y - 1; y <= f.y + t.h; y++)
    for (let x = f.x - 1; x <= f.x + t.w; x++) {
      const onEdge = x === f.x - 1 || x === f.x + t.w || y === f.y - 1 || y === f.y + t.h;
      if (onEdge && isWalkable(grid, x, y)) out.push({ x, y });
    }
  if (from) out.sort((a, b) => Math.hypot(a.x - from.x, a.y - from.y) - Math.hypot(b.x - from.x, b.y - from.y));
  return out;
}

// Distance from a point (tiles) to a furniture footprint.
export function distanceToFurniture(layout, f, px, py) {
  const t = layout.types[f.type];
  const dx = Math.max(f.x - px, 0, px - (f.x + t.w));
  const dy = Math.max(f.y - py, 0, py - (f.y + t.h));
  return Math.hypot(dx, dy);
}
