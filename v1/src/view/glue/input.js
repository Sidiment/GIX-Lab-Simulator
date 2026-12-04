// Input glue: turns keys and clicks into intents for the update loop.

export function createInput(canvas, immediate = {}) {
  const keys = new Set();
  const pressed = [];
  const clicks = [];
  const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };

  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    const k = e.key.toLowerCase();
    if (immediate[k]) { e.preventDefault(); immediate[k](); return; }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (!keys.has(k)) pressed.push(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  canvas.addEventListener('click', (e) => {
    const r = canvas.getBoundingClientRect();
    clicks.push({ x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) });
  });

  return {
    direction() {
      if (typing()) return { dx: 0, dy: 0 };
      const dx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const dy = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      return { dx, dy };
    },
    takePressed() { return pressed.splice(0); },
    takeClicks() { return clicks.splice(0); },
  };
}
