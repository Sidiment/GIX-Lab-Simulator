// Effects system: the "juice". Pulsing highlights, bouncing furniture, flying items,
// floating points, sparkles, map markers and short sounds. Visual only: it never changes state,
// so it is fine for it to run on events (the video allows events for visuals).

export function createEffects(initialLayout, theme, sprites) {
  let layout = initialLayout;
  const T = layout.tileSize;
  const fx = [];
  let highlight = null; // { furnitureId, since }
  let hover = null; // furniture id under the mouse
  let muted = localStorage.getItem('lab-muted') === '1';
  let audio = null;

  const furn = (id) => layout.furniture.find((f) => f.id === id);
  const centre = (f) => { const t = layout.types[f.type]; return { x: (f.x + t.w / 2) * T, y: (f.y + t.h / 2) * T, top: f.y * T, w: t.w * T, h: t.h * T }; };

  function beep(notes) {
    if (muted) return;
    try {
      audio = audio || new (window.AudioContext || window.webkitAudioContext)();
      let t = audio.currentTime;
      for (const [freq, dur] of notes) {
        const o = audio.createOscillator(), g = audio.createGain();
        o.type = 'square'; o.frequency.value = freq;
        g.gain.setValueAtTime(0.06, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g).connect(audio.destination); o.start(t); o.stop(t + dur);
        t += dur * 0.8;
      }
    } catch { /* audio not available */ }
  }

  const api = {
    get muted() { return muted; },
    toggleMute() { muted = !muted; localStorage.setItem('lab-muted', muted ? '1' : '0'); return muted; },
    sound(kind) {
      const s = { points: [[660, 0.08], [990, 0.12]], badge: [[523, 0.1], [659, 0.1], [784, 0.1], [1047, 0.2]], click: [[440, 0.04]], quest: [[392, 0.08], [523, 0.08], [659, 0.14]], error: [[220, 0.12], [180, 0.16]], pop: [[880, 0.05]] };
      beep(s[kind] || s.click);
    },
    setHighlight(furnitureId) { highlight = furnitureId ? { furnitureId, since: performance.now() } : null; },
    get highlight() { return highlight && highlight.furnitureId; },
    setHover(furnitureId) { hover = furnitureId || null; },
    setLayout(next) { layout = next; },
    bounce(furnitureId) { const f = furn(furnitureId); if (f) fx.push({ kind: 'bounce', f, start: performance.now(), dur: 520 }); },
    sparkle(furnitureId, colour = '#fff4a3') {
      const f = furn(furnitureId); if (!f) return;
      const c = centre(f);
      for (let i = 0; i < 14; i++) fx.push({ kind: 'spark', x: c.x, y: c.y - 4, vx: (Math.random() - 0.5) * 70, vy: -30 - Math.random() * 60, colour, start: performance.now(), dur: 700 + Math.random() * 300 });
    },
    flyItem(fromFurnitureId, toFurnitureId, colour = '#4a7bd0') {
      const a = furn(fromFurnitureId), b = furn(toFurnitureId); if (!a || !b) return;
      fx.push({ kind: 'fly', from: centre(a), to: centre(b), colour, start: performance.now(), dur: 900 });
    },
    floatText(worldX, worldY, text, colour = '#f2c94c') { fx.push({ kind: 'text', x: worldX, y: worldY, text, colour, start: performance.now(), dur: 1300 }); },
    // Furniture ids drawn by effects this frame (the map hides them).
    animatingFurniture() { const now = performance.now(); return fx.filter((e) => e.kind === 'bounce' && now - e.start < e.dur).map((e) => e.f.id); },

    render(ctx, cam, markers, time) {
      const s = cam.scale;
      const toScreen = (x, y) => [(x - cam.x) * s, (y - cam.y) * s];
      const now = performance.now();

      // Markers: requests (!) and lost-and-found (?) bob above furniture.
      for (const m of markers) {
        const f = furn(m.furnitureId); if (!f) continue;
        const c = centre(f);
        const [sx, sy] = toScreen(c.x, c.top);
        const bobY = Math.sin(time / 300 + c.x) * 2 * s;
        ctx.fillStyle = m.kind === 'lost' ? theme.lostMarker : theme.requestMarker;
        ctx.strokeStyle = '#2b2d3a'; ctx.lineWidth = 2;
        const r = 5 * s;
        ctx.beginPath(); ctx.arc(sx, sy - 6 * s + bobY, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; ctx.font = `bold ${7 * s}px ui-monospace, monospace`; ctx.textAlign = 'center';
        ctx.fillText(m.kind === 'lost' ? '?' : '!', sx, sy - 6 * s + bobY + 2.5 * s);
      }

      // Hover: a soft outline so people can see what is clickable.
      if (hover && (!highlight || highlight.furnitureId !== hover)) {
        const f = furn(hover);
        if (f) {
          const c = centre(f);
          const [x0, y0] = toScreen(f.x * T, f.y * T);
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(x0, y0, c.w * s, c.h * s);
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.strokeRect(x0 - 2, y0 - 2, c.w * s + 4, c.h * s + 4);
        }
      }

      // Search highlight: pulsing outline and a bouncing arrow.
      if (highlight) {
        const f = furn(highlight.furnitureId);
        if (f) {
          const c = centre(f);
          const [x0, y0] = toScreen(f.x * T, f.y * T);
          const pulse = (Math.sin((now - highlight.since) / 160) + 1) / 2;
          ctx.strokeStyle = theme.highlight; ctx.lineWidth = 2 + pulse * 3;
          ctx.globalAlpha = 0.6 + pulse * 0.4;
          ctx.strokeRect(x0 - 3 - pulse * 4, y0 - 3 - pulse * 4, c.w * s + 6 + pulse * 8, c.h * s + 6 + pulse * 8);
          ctx.globalAlpha = 1;
          const [ax, ay] = toScreen(c.x, c.top);
          const by = ay - 14 * s - Math.abs(Math.sin(now / 200)) * 6 * s;
          ctx.fillStyle = theme.highlight; ctx.strokeStyle = '#2b2d3a'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(ax - 5 * s, by); ctx.lineTo(ax + 5 * s, by); ctx.lineTo(ax, by + 6 * s); ctx.closePath(); ctx.fill(); ctx.stroke();
          // Off-screen: arrow at the screen edge pointing to it.
          if (ax < 0 || ay < 0 || ax > cam.w || ay > cam.h) {
            const cx = cam.w / 2, cy = cam.h / 2;
            const ang = Math.atan2(ay - cy, ax - cx);
            const ex = cx + Math.cos(ang) * (Math.min(cam.w, cam.h) / 2 - 40), ey = cy + Math.sin(ang) * (Math.min(cam.w, cam.h) / 2 - 40);
            ctx.save(); ctx.translate(ex, ey); ctx.rotate(ang);
            ctx.fillStyle = theme.highlight; ctx.beginPath(); ctx.moveTo(18, 0); ctx.lineTo(-10, -12); ctx.lineTo(-4, 0); ctx.lineTo(-10, 12); ctx.closePath(); ctx.fill(); ctx.stroke();
            ctx.restore();
          }
        }
      }

      for (let i = fx.length - 1; i >= 0; i--) {
        const e = fx[i];
        const k = (now - e.start) / e.dur;
        if (k >= 1) { fx.splice(i, 1); continue; }
        if (e.kind === 'bounce') {
          const spr = sprites.get(e.f.type); if (!spr) continue;
          const sq = 1 + Math.sin(k * Math.PI * 3) * 0.12 * (1 - k);
          const w = spr.width * s * (2 - sq), h = spr.height * s * sq;
          const [bx, by] = toScreen(e.f.x * T, e.f.y * T);
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(spr, bx + (spr.width * s - w) / 2, by + (spr.height * s - h), w, h);
        } else if (e.kind === 'spark') {
          const t = (now - e.start) / 1000;
          const [px, py] = toScreen(e.x + e.vx * t, e.y + e.vy * t + 80 * t * t);
          ctx.globalAlpha = 1 - k; ctx.fillStyle = e.colour;
          ctx.fillRect(px, py, 2 * s, 2 * s); ctx.globalAlpha = 1;
        } else if (e.kind === 'fly') {
          const ease = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
          const x = e.from.x + (e.to.x - e.from.x) * ease;
          const y = e.from.y + (e.to.y - e.from.y) * ease - Math.sin(k * Math.PI) * 40;
          const [px, py] = toScreen(x, y);
          ctx.fillStyle = '#2b2d3a'; ctx.fillRect(px - 4 * s, py - 4 * s, 8 * s, 8 * s);
          ctx.fillStyle = e.colour; ctx.fillRect(px - 3 * s, py - 3 * s, 6 * s, 6 * s);
          ctx.fillStyle = 'rgba(255,255,255,0.7)'; ctx.fillRect(px - 3 * s, py - 3 * s, 6 * s, 1.5 * s);
        } else if (e.kind === 'text') {
          const [px, py] = toScreen(e.x, e.y - k * 30);
          ctx.globalAlpha = k > 0.7 ? (1 - k) / 0.3 : 1;
          ctx.font = `bold ${6 * s}px ui-monospace, Menlo, monospace`; ctx.textAlign = 'center';
          ctx.lineWidth = 4; ctx.strokeStyle = '#2b2d3a'; ctx.strokeText(e.text, px, py);
          ctx.fillStyle = e.colour; ctx.fillText(e.text, px, py);
          ctx.globalAlpha = 1;
        }
      }
    },
  };
  return api;
}
