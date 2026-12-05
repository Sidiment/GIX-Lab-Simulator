// Map renderer: draws floors, walls, furniture and trees once into a 1x canvas,
// then copies the visible part to the screen each frame. Reads layout data only.

export function createMapRenderer(initialLayout, theme, sprites) {
  let layout = initialLayout;
  const images = new Map(); // data URL -> Image, for pictures pasted in map edit mode
  const T = layout.tileSize;
  const W = layout.world.w * T, H = layout.world.h * T;
  const base = document.createElement('canvas');
  base.width = W; base.height = H;
  const g = base.getContext('2d');
  const hidden = new Set();

  function noise(x, y) { return ((x * 73856093) ^ (y * 19349663)) >>> 0; }

  function grass() {
    for (let y = 0; y < layout.world.h; y++)
      for (let x = 0; x < layout.world.w; x++) {
        g.fillStyle = theme.grass[noise(x, y) % theme.grass.length];
        g.fillRect(x * T, y * T, T, T);
        if (noise(x, y) % 7 === 0) { g.fillStyle = 'rgba(255,255,255,0.18)'; g.fillRect(x * T + 4, y * T + 6, 2, 2); }
      }
  }

  function tiles(r, pal) {
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        g.fillStyle = (x + y) % 2 ? pal.a : pal.b;
        g.fillRect(x * T, y * T, T, T);
        g.fillStyle = pal.line;
        g.fillRect(x * T, y * T, T, 1); g.fillRect(x * T, y * T, 1, T);
      }
  }

  function walls(r) {
    const isDoor = (x, y) => r.doors.some(([dx, dy]) => dx === x && dy === y);
    for (let y = r.y; y < r.y + r.h; y++)
      for (let x = r.x; x < r.x + r.w; x++) {
        const border = x === r.x || y === r.y || x === r.x + r.w - 1 || y === r.y + r.h - 1;
        if (!border || isDoor(x, y)) continue;
        const px = x * T, py = y * T;
        g.fillStyle = theme.wall.edge; g.fillRect(px, py, T, T);
        g.fillStyle = theme.wall.top; g.fillRect(px + 1, py + 1, T - 2, T - 6);
        g.fillStyle = theme.wall.face; g.fillRect(px + 1, py + T - 5, T - 2, 4);
        if (y === r.y && r.kind !== 'unmapped' && x % 4 === 1) { g.fillStyle = '#8fc7ef'; g.fillRect(px + 3, py + 3, T - 6, 4); }
      }
    for (const [x, y] of r.doors) {
      g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(x * T, y * T, T, T);
    }
  }

  function draw() {
    g.clearRect(0, 0, W, H);
    grass();
    for (const h of layout.halls) tiles(h, h.kind === 'patio' ? theme.patio : theme.hall);
    for (const r of layout.rooms) tiles(r, theme.floors[r.kind] || theme.floors.shop);
    for (const r of layout.rooms) walls(r);
    for (const [x, y] of layout.trees) { const s = sprites.get('tree'); if (s) g.drawImage(s, x * T, y * T); }
    const sorted = [...layout.furniture].sort((a, b) => a.y - b.y);
    for (const f of sorted) {
      if (hidden.has(f.id)) continue;
      const t = layout.types[f.type];
      if (!t) continue;
      const img = t.image ? picture(t.image) : null;
      if (img && img.complete && img.naturalWidth) { g.imageSmoothingEnabled = false; g.drawImage(img, f.x * T, f.y * T, t.w * T, t.h * T); continue; }
      const s = sprites.get(f.type);
      if (s) g.drawImage(s, f.x * T, f.y * T);
      else placeholder(f, t);
    }
  }

  // Picture for a type; redraw the map once it has loaded.
  function picture(src) {
    if (!images.has(src)) { const im = new Image(); im.onload = () => draw(); im.src = src; images.set(src, im); }
    return images.get(src);
  }

  // A type with no sprite or picture yet: a plain box with its first letter.
  function placeholder(f, t) {
    const x = f.x * T, y = f.y * T, w = t.w * T, h = t.h * T;
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(x + 1, y + h - 2, w - 1, 2);
    g.fillStyle = '#2b2d3a'; g.fillRect(x, y, w, h - 2);
    g.fillStyle = t.decor ? '#d8c7a3' : '#c9b48a'; g.fillRect(x + 1, y + 1, w - 2, h - 4);
    g.fillStyle = '#f4ead2'; g.fillRect(x + 1, y + 1, w - 2, 1);
    g.fillStyle = '#2b2d3a'; g.font = 'bold 9px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText((t.label || '?')[0].toUpperCase(), x + w / 2, y + h / 2 - 1);
  }
  draw();

  return {
    width: W, height: H, tile: T,
    setLayout(next) { layout = next; draw(); },
    // Furniture currently animating is drawn by the effects system instead.
    setHidden(ids) { const key = [...ids].sort().join(','); if (key !== [...hidden].sort().join(',')) { hidden.clear(); ids.forEach((i) => hidden.add(i)); draw(); } },
    render(ctx, cam) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(base, cam.x, cam.y, cam.w / cam.scale, cam.h / cam.scale, 0, 0, cam.w, cam.h);
    },
    renderLabels(ctx, cam, strings) {
      ctx.save();
      ctx.font = `bold ${Math.max(11, cam.scale * 4)}px ui-monospace, Menlo, monospace`;
      ctx.textAlign = 'center';
      for (const r of layout.rooms) {
        if (r.kind === 'unmapped') continue;
        const sx = (r.labelX ?? (r.x + r.w / 2)) * T * cam.scale - cam.x * cam.scale;
        const sy = (r.y + 1) * T * cam.scale - cam.y * cam.scale + cam.scale * 2;
        if (sx < -200 || sy < -40 || sx > cam.w + 200 || sy > cam.h + 40) continue;
        const text = r.title;
        const w = ctx.measureText(text).width + 14;
        ctx.fillStyle = 'rgba(43,45,58,0.82)';
        ctx.fillRect(sx - w / 2, sy - 2, w, cam.scale * 4 + 10);
        ctx.fillStyle = '#fff6d8';
        ctx.fillText(text, sx, sy + cam.scale * 4 + 2);
      }
      ctx.restore();
    },
  };
}
