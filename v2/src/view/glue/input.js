// Input glue: turns keys and clicks into intents for the update loop.

export function createInput(canvas, immediate = {}) {
  const keys = new Set();
  const pressed = [];
  const clicks = [];
  let mouse = null; // last pointer position over the map, in canvas pixels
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
  const toCanvas = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height), cx: e.clientX, cy: e.clientY }; };
  canvas.addEventListener('click', (e) => clicks.push(toCanvas(e)));
  canvas.addEventListener('mousemove', (e) => { mouse = toCanvas(e); });
  canvas.addEventListener('mouseleave', () => { mouse = null; });

  return {
    direction() {
      if (typing()) return { dx: 0, dy: 0 };
      const dx = (keys.has('arrowright') || keys.has('d') ? 1 : 0) - (keys.has('arrowleft') || keys.has('a') ? 1 : 0);
      const dy = (keys.has('arrowdown') || keys.has('s') ? 1 : 0) - (keys.has('arrowup') || keys.has('w') ? 1 : 0);
      return { dx, dy };
    },
    takePressed() { return pressed.splice(0); },
    takeClicks() { return clicks.splice(0); },
    get mouse() { return mouse; },
  };
}
