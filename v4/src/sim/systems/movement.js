// Movement system: avatar steps with collision, and grid path finding.
// Reusable: takes a "blocked" test function, knows nothing about the lab.

const RADIUS = 0.3;

function boxFree(x, y, blocked) {
  const x0 = Math.floor(x - RADIUS), x1 = Math.floor(x + RADIUS);
  const y0 = Math.floor(y - RADIUS * 0.5), y1 = Math.floor(y + RADIUS * 0.6);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (blocked(tx, ty)) return false;
  return true;
}

// pos: {x, y} in tiles (centre of feet). dir: {dx, dy} in -1..1. Returns a new position.
export function step(pos, dir, dt, speed, blocked) {
  let { dx, dy } = dir;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x: pos.x, y: pos.y, moved: false };
  dx /= len; dy /= len;
  let { x, y } = pos;
  const nx = x + dx * speed * dt;
  if (boxFree(nx, y, blocked)) x = nx;
  const ny = y + dy * speed * dt;
  if (boxFree(x, ny, blocked)) y = ny;
  return { x, y, moved: x !== pos.x || y !== pos.y };
}

// Breadth-first path on the tile grid. goals: array of {x, y}. Returns tiles excluding the start.
export function findPath(isFree, w, h, from, goals, maxNodes = 20000) {
  const key = (x, y) => y * w + x;
  const goalSet = new Set(goals.map((g) => key(g.x, g.y)));
  if (goalSet.size === 0) return null;
  const start = key(from.x, from.y);
  if (goalSet.has(start)) return [];
  const prev = new Map([[start, -1]]);
  const queue = [start];
  let head = 0;
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (head < queue.length && prev.size < maxNodes) {
    const cur = queue[head++];
    const cx = cur % w, cy = (cur - cx) / w;
    for (const [ox, oy] of dirs) {
      const nx = cx + ox, ny = cy + oy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const k = key(nx, ny);
      if (prev.has(k) || !isFree(nx, ny)) continue;
      prev.set(k, cur);
      if (goalSet.has(k)) {
        const path = [];
        for (let p = k; p !== start; p = prev.get(p)) path.push({ x: p % w, y: Math.floor(p / w) });
        return path.reverse();
      }
      queue.push(k);
    }
  }
  return null;
}
