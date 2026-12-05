// Avatar renderer: draws every player as a small pixel person with a name tag.
// Reads player positions only; never changes them.

const INK = '#2b2d3a';

export function createAvatarRenderer(avatarOptions, tile, roleInfo = () => ({ tag: '', colour: 'rgba(43,45,58,0.8)', textColour: '#fff' })) {
  const byId = new Map(avatarOptions.map((a) => [a.id, a]));

  function drawPerson(ctx, sx, sy, s, look, dir, walkPhase, isMe) {
    // sx, sy: screen position of the feet centre. s: pixels per sprite pixel.
    const px = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(Math.round(sx + x * s), Math.round(sy + y * s), Math.ceil(w * s), Math.ceil(h * s)); };
    const bob = walkPhase ? (Math.sin(walkPhase) > 0 ? -1 : 0) : 0;
    const legA = walkPhase ? Math.round(Math.sin(walkPhase) * 1.5) : 0;
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(sx, sy, 5 * s, 2 * s, 0, 0, Math.PI * 2); ctx.fill();
    if (isMe) { ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = Math.max(1, s * 0.6); ctx.beginPath(); ctx.ellipse(sx, sy, 7 * s, 3 * s, 0, 0, Math.PI * 2); ctx.stroke(); }
    // legs
    px(-3, -4 + legA, 2, 4 - legA, INK); px(1, -4 - legA, 2, 4 + legA, INK);
    // body
    px(-5, -11 + bob, 10, 8, INK); px(-4, -10 + bob, 8, 6, look.shirt);
    px(-6, -9 + bob, 1, 4, look.skin); px(5, -9 + bob, 1, 4, look.skin);
    // head
    px(-5, -19 + bob, 10, 9, INK); px(-4, -18 + bob, 8, 7, look.skin);
    // hair and face by direction
    if (dir === 'up') { px(-4, -18 + bob, 8, 6, look.hair); }
    else {
      px(-4, -18 + bob, 8, 3, look.hair);
      if (dir === 'left') { px(-4, -15 + bob, 2, 2, look.hair); px(-3, -14 + bob, 1, 1, INK); }
      else if (dir === 'right') { px(2, -15 + bob, 2, 2, look.hair); px(2, -14 + bob, 1, 1, INK); }
      else { px(-2, -14 + bob, 1, 1, INK); px(1, -14 + bob, 1, 1, INK); }
    }
  }

  return {
    render(ctx, cam, people, meId, time) {
      const sorted = [...people].filter((p) => p.x != null).sort((a, b) => a.y - b.y);
      const s = cam.scale;
      for (const p of sorted) {
        const sx = (p.x * tile - cam.x) * s, sy = (p.y * tile - cam.y) * s;
        if (sx < -60 || sy < -80 || sx > cam.w + 60 || sy > cam.h + 60) continue;
        const look = byId.get(p.avatar) || avatarOptions[0];
        const phase = p.moving ? time / 90 : 0;
        drawPerson(ctx, sx, sy, s, look, p.dir || 'down', phase, p.id === meId);
        if (!p.name) continue;
        ctx.font = `bold ${Math.max(11, s * 3.6)}px ui-monospace, Menlo, monospace`;
        ctx.textAlign = 'center';
        // Name tag in the role's colour, with its mark (★ lab staff, ◆ student lab staff).
        const role = roleInfo(p.role);
        const label = (role.tag ? role.tag + ' ' : '') + p.name;
        const w = ctx.measureText(label).width + 10;
        const ty = sy - 22 * s;
        ctx.fillStyle = role.colour;
        ctx.fillRect(sx - w / 2, ty - s * 4, w, s * 4 + 6);
        if (p.id === meId) { ctx.strokeStyle = '#f2c94c'; ctx.lineWidth = 3; ctx.strokeRect(sx - w / 2 - 1, ty - s * 4 - 1, w + 2, s * 4 + 8); }
        ctx.fillStyle = role.textColour;
        ctx.fillText(label, sx, ty + 2);
        if (p.bubble && p.bubble.until > time) {
          ctx.font = `${Math.max(12, s * 4)}px system-ui, sans-serif`;
          const bw = ctx.measureText(p.bubble.text).width + 14;
          const by = ty - s * 12;
          ctx.fillStyle = '#ffffff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
          ctx.fillRect(sx - bw / 2, by - 16, bw, 24); ctx.strokeRect(sx - bw / 2, by - 16, bw, 24);
          ctx.fillStyle = INK; ctx.fillText(p.bubble.text, sx, by + 1);
        }
      }
    },
  };
}
