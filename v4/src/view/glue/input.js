// Input glue: turns keys and clicks into intents for the update loop.

export function createInput(canvas, immediate = {}) {
  const keys = new Set();
  const pressed = [];
  const clicks = [];
  let mouse = null; // last pointer position over the map, in canvas pixels
  const pointer = []; // down / move / up on the map, for map edit mode
  const typing = () => { const a = document.activeElement; return a && /INPUT|TEXTAREA|SELECT/.test(a.tagName); };

  window.addEventListener('keydown', (e) => {
    if (typing()) return;
    const k = e.key.toLowerCase();
    if (immediate[k]) { e.preventDefault(); immediate[k](); return; }
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (!keys.has(k)) pressed.push(k);
    keys.add(k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => keys.clear());
  const toCanvas = (e) => { const r = canvas.getBoundingClientRect(); return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height), cx: e.clientX, cy: e.clientY }; };
  canvas.addEventListener('click', (e) => clicks.push(toCanvas(e)));
  canvas.addEventListener('mousemove', (e) => { mouse = toCanvas(e); if (e.buttons & 1) pointer.push({ kind: 'move', ...mouse }); });
  canvas.addEventListener('mousedown', (e) => { if (e.button === 0) pointer.push({ kind: 'down', ...toCanvas(e) }); });
  window.addEventListener('mouseup', (e) => { if (e.button === 0) pointer.push({ kind: 'up', ...toCanvas(e) }); });
  canvas.addEventListener('mouseleave', () => { mouse = null; });

  return {
    direction() {
      if (typing()) return { dx: 0, dy: 0 };
      // v3: arrow keys only, so letters can be shortcuts.
      const dx = (keys.has('arrowright') ? 1 : 0) - (keys.has('arrowleft') ? 1 : 0);
      const dy = (keys.has('arrowdown') ? 1 : 0) - (keys.has('arrowup') ? 1 : 0);
      return { dx, dy };
    },
    takePressed() { return pressed.splice(0); },
    takeClicks() { return clicks.splice(0); },
    get mouse() { return mouse; },
    takePointer() { return pointer.splice(0); },
  };
}
