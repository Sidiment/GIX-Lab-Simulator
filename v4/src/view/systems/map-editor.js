// Map editor view system (lab staff): draw a box on the map to make a new object, click to select,
// drag to move. Furniture types work like prefabs: edit a type and every object of it changes.
// Each type can have a picture (paste or upload) and gives a ready-made description for AI image
// tools with the exact pixel size and the game's palette, so new art matches the old.
// This system only draws and reports intents through `on`; the glue sends the commands.
import { h, clear } from '../dom.js';

const OPENS = ['shelf', 'requests', 'lostfound', 'none'];

export function createMapEditor(root, t, on) {
  const panel = h('aside', { class: 'panel board editor hidden' });
  root.append(panel);
  let active = false;
  let selected = null;     // furniture id
  let stamp = null;        // type id to place on click
  let draft = null;        // { x, y, w, h } box drawn on empty floor
  let drag = null;         // { mode: 'draw'|'move', startX, startY, id?, offX?, offY?, x, y }
  let editingType = null;  // { id, isNew, def }
  let lastKey = '';
  let layout = null;
  const T = 16;

  const kbd = (k) => h('kbd', null, k);
  // True when every tile of the box is open floor (no wall, no object).
  const areaFree = (x, y, w, h_) => { for (let j = y; j < y + h_; j++) for (let i = x; i < x + w; i++) if (!on.isFloor(i, j)) return false; return true; };
  const sizeText = (w, h_) => t('ed.size', { w, h: h_, pw: w * T, ph: h_ * T });
  const opensOf = (ty) => (ty.opens ? ty.opens : ty.decor ? 'none' : 'shelf');

  function typeOptions(filterW, filterH) {
    return Object.entries(layout.types).filter(([, ty]) => filterW == null || (ty.w === filterW && ty.h === filterH));
  }

  function aiPrompt(id, def) {
    const w = def.w * T, hh = def.h * T;
    const opens = { shelf: t('ed.aiShelf'), requests: t('ed.aiBoard'), lostfound: t('ed.aiBox'), none: t('ed.aiDecor') }[def.opens] || '';
    return t('ed.aiPrompt', { label: def.label || id, desc: def.description || t('ed.aiNoDesc'), w, h: hh, tw: def.w, th: def.h, x4w: w * 4, x4h: hh * 4, opens, palette: on.palette().join(', ') });
  }

  function fitPicture(file, def, done) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        // Keep pictures small: at most 4x the object's pixel size, saved as PNG.
        const maxW = def.w * T * 4, maxH = def.h * T * 4;
        const k = Math.min(1, maxW / img.width, maxH / img.height);
        const c = document.createElement('canvas');
        c.width = Math.max(1, Math.round(img.width * k)); c.height = Math.max(1, Math.round(img.height * k));
        const g = c.getContext('2d'); g.imageSmoothingEnabled = k < 1; g.drawImage(img, 0, 0, c.width, c.height);
        done(c.toDataURL('image/png'));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function typeForm(vm) {
    const ed = editingType;
    const def = ed.def;
    const label = h('input', { type: 'text', value: def.label || '', maxlength: '40', placeholder: t('ed.labelPh') });
    const w = h('input', { type: 'number', min: '1', max: '12', value: String(def.w), class: 'qty-in' });
    const hh = h('input', { type: 'number', min: '1', max: '12', value: String(def.h), class: 'qty-in' });
    const opens = h('select', null, OPENS.map((o) => h('option', { value: o, selected: o === def.opens ? 'selected' : null }, t('ed.opens.' + o))));
    const block = h('input', { type: 'checkbox' }); block.checked = def.block !== false;
    const slots = h('input', { type: 'text', value: (def.slots || []).join(', '), placeholder: t('ed.slotsPh') });
    const desc = h('textarea', { rows: '2', maxlength: '400', placeholder: t('ed.descPh') }); desc.value = def.description || '';
    const prompt = h('textarea', { rows: '7', readonly: 'readonly', class: 'mono small' });
    const px = h('span', { class: 'muted small' });
    const read = () => ({ label: label.value, w: Number(w.value) || 1, h: Number(hh.value) || 1, opens: opens.value, block: block.checked, slots: slots.value.split(',').map((s) => s.trim()).filter(Boolean), description: desc.value });
    const refresh = () => { const d = read(); prompt.value = aiPrompt(ed.id, d); px.textContent = sizeText(d.w, d.h); slotsRow.classList.toggle('hidden', d.opens !== 'shelf'); };
    const slotsRow = h('label', { class: 'field' }, t('ed.slots'), slots);
    [label, w, hh, slots, desc].forEach((i) => { i.addEventListener('input', refresh); i.addEventListener('keydown', (e) => e.stopPropagation()); });
    [opens, block].forEach((i) => i.addEventListener('change', refresh));

    const preview = h('div', { class: 'pic-preview' }, def.image ? h('img', { src: def.image, alt: '' }) : h('span', { class: 'muted small' }, t('ed.noPic')));
    const file = h('input', { type: 'file', accept: 'image/png,image/jpeg,image/webp,image/gif', class: 'hidden' });
    const setPic = (dataUrl) => { def.image = dataUrl; clear(preview).append(h('img', { src: dataUrl, alt: '' })); if (!ed.isNew) on.setImage(ed.id, dataUrl); };
    file.addEventListener('change', () => { if (file.files[0]) fitPicture(file.files[0], read(), setPic); });
    const paste = h('div', { class: 'paste-zone', tabindex: '0' }, t('ed.paste'));
    paste.addEventListener('paste', (e) => {
      const it = [...(e.clipboardData || {}).items || []].find((x) => x.type.startsWith('image/'));
      if (it) { e.preventDefault(); fitPicture(it.getAsFile(), read(), setPic); }
    });
    paste.addEventListener('keydown', (e) => { if (!(e.metaKey || e.ctrlKey)) e.stopPropagation(); });
    refresh();

    const save = () => { const d = read(); on.saveType(ed.id, d, ed.isNew ? def.image : null, ed.placeAt || null); if (ed.placeAt) draft = null; editingType = null; lastKey = ''; };
    const count = layout.furniture.filter((f) => f.type === ed.id).length;
    return h('section', { class: 'type-form' },
      h('h3', null, ed.isNew ? t('ed.newType') : t('ed.editType', { name: def.label || ed.id })),
      !ed.isNew && count > 1 ? h('p', { class: 'muted small' }, t('ed.prefabNote', { n: count })) : null,
      h('label', { class: 'field' }, t('ed.label'), label),
      h('div', { class: 'field row' }, h('span', null, t('ed.sizeTiles')), w, '×', hh, px),
      h('label', { class: 'field' }, t('ed.opens'), opens),
      h('label', { class: 'field row' }, block, ' ', t('ed.blocks')),
      slotsRow,
      h('label', { class: 'field' }, t('ed.desc'), desc),
      h('div', { class: 'field' }, h('div', null, t('ed.picture')), h('div', { class: 'pic-row' }, preview,
        h('div', { class: 'pic-actions' }, paste,
          h('button', { class: 'btn small ghost', onclick: () => file.click() }, '⬆ ', t('ed.upload')), file,
          def.image ? h('button', { class: 'btn small ghost', onclick: () => { def.image = null; clear(preview).append(h('span', { class: 'muted small' }, t('ed.noPic'))); if (!ed.isNew) on.setImage(ed.id, null); } }, t('ed.removePic')) : null))),
      h('div', { class: 'field' }, h('div', { class: 'row' }, h('span', null, t('ed.ai')), h('button', { class: 'btn small ghost', onclick: () => { navigator.clipboard && navigator.clipboard.writeText(prompt.value); on.toast(t('ed.copied')); } }, '📋 ', t('ed.copy'))), prompt),
      h('div', { class: 'row' }, h('button', { class: 'btn', onclick: save }, ed.isNew ? t('ed.createType') : t('ed.saveType')),
        h('button', { class: 'btn ghost', onclick: () => { editingType = null; lastKey = ''; } }, t('add.cancel')),
        !ed.isNew && count === 0 ? h('button', { class: 'btn small ghost', onclick: () => { on.removeType(ed.id); editingType = null; lastKey = ''; } }, t('ed.deleteType')) : null));
  }

  function openTypeEditor(id, extra = {}) {
    const ty = layout.types[id];
    editingType = { id, isNew: false, def: { label: ty.label, w: ty.w, h: ty.h, opens: opensOf(ty), block: ty.block !== false, slots: ty.slots || [], description: ty.description || '', image: ty.image || null }, ...extra };
    lastKey = '';
  }

  function newTypeEditor(w, hh, placeAt) {
    const base = 'object-' + Math.random().toString(36).slice(2, 6);
    editingType = { id: base, isNew: true, placeAt, def: { label: '', w, h: hh, opens: 'shelf', block: true, slots: ['Shelf'], description: '', image: null } };
    lastKey = '';
  }

  function draw(vm) {
    clear(panel);
    panel.append(h('header', null, h('h2', null, '🗺 ', t('ed.title'), ' ', kbd('B')),
      h('button', { class: 'close', title: t('ed.exit'), onclick: () => on.exit() }, '×', h('span', { class: 'esc' }, 'Esc'))));
    panel.append(h('p', { class: 'muted small' }, t('ed.help')));
    if (editingType) { panel.append(typeForm(vm)); return; }

    if (draft) {
      const fits = typeOptions(draft.w, draft.h);
      panel.append(h('section', { class: 'ed-box' },
        h('h3', null, t('ed.newObject'), ' · ', sizeText(draft.w, draft.h)),
        !draft.clear ? h('p', { class: 'muted small danger' }, t('ed.notClear')) : fits.length ? h('div', { class: 'type-list' }, fits.map(([id, ty]) => h('button', { class: 'type-row', onclick: () => { on.place(id, draft.x, draft.y); draft = null; lastKey = ''; } }, on.thumb(id), h('span', null, ty.label)))) : h('p', { class: 'muted small' }, t('ed.noFit')),
        h('div', { class: 'row' }, draft.clear ? h('button', { class: 'btn small', onclick: () => newTypeEditor(draft.w, draft.h, { x: draft.x, y: draft.y }) }, '+ ', t('ed.makeType')) : null,
          h('button', { class: 'btn small ghost', onclick: () => { draft = null; lastKey = ''; } }, t('add.cancel')))));
    }

    const f = selected && layout.furniture.find((o) => o.id === selected);
    if (f) {
      const ty = layout.types[f.type];
      const name = h('input', { type: 'text', value: f.label || '', placeholder: ty.label, maxlength: '40' });
      name.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') on.rename(f.id, name.value); });
      panel.append(h('section', { class: 'ed-box' },
        h('h3', null, t('ed.selected')),
        h('div', { class: 'row' }, on.thumb(f.type), h('div', null, h('b', null, f.label || ty.label), h('div', { class: 'muted small' }, ty.label, ' · ', sizeText(ty.w, ty.h), ' · x ', f.x, ', y ', f.y))),
        h('label', { class: 'field' }, t('ed.name'), h('div', { class: 'row' }, name, h('button', { class: 'btn small ghost', onclick: () => on.rename(f.id, name.value) }, t('ed.saveName')))),
        h('div', { class: 'actions' },
          h('button', { class: 'btn small ghost', onclick: () => openTypeEditor(f.type) }, '✎ ', t('ed.editThisType')),
          h('button', { class: 'btn small ghost', onclick: () => { stamp = f.type; lastKey = ''; } }, '⧉ ', t('ed.copyObj'), ' ', kbd('D')),
          h('button', { class: 'btn small ghost danger', onclick: () => on.remove(f.id) }, '🗑 ', t('req.delete'), ' ', kbd('Del')))));
    }

    if (stamp && layout.types[stamp]) panel.append(h('div', { class: 'stamp-note' }, t('ed.stamp', { name: layout.types[stamp].label }), ' ', h('button', { class: 'link', onclick: () => { stamp = null; lastKey = ''; } }, t('add.cancel'))));

    const counts = {};
    for (const o of layout.furniture) counts[o.type] = (counts[o.type] || 0) + 1;
    panel.append(h('h3', null, t('ed.types')), h('p', { class: 'muted small' }, t('ed.typesHelp')),
      h('div', { class: 'type-list' }, Object.entries(layout.types).map(([id, ty]) => h('div', { class: `type-row ${stamp === id ? 'on' : ''}` },
        on.thumb(id),
        h('div', { class: 'tr-main' }, h('b', null, ty.label), h('div', { class: 'muted small' }, sizeText(ty.w, ty.h), ' · ', t('ed.opens.' + opensOf(ty)), ' · ×', counts[id] || 0)),
        h('button', { class: 'btn small ghost', title: t('ed.placeTitle'), onclick: () => { stamp = stamp === id ? null : id; lastKey = ''; } }, t('ed.place')),
        h('button', { class: 'btn small ghost', onclick: () => openTypeEditor(id) }, '✎')))),
      h('button', { class: 'btn small', onclick: () => newTypeEditor(1, 1, null) }, '+ ', t('ed.newType')));
  }

  return {
    get active() { return active; },
    get selected() { return selected; },
    toggle(on_) { active = on_ ?? !active; selected = null; stamp = null; draft = null; drag = null; editingType = null; lastKey = ''; panel.classList.toggle('hidden', !active); },
    select(id) { selected = id; lastKey = ''; },
    copySelected() { const f = selected && layout.furniture.find((o) => o.id === selected); if (f) { stamp = f.type; lastKey = ''; } },
    clearStamp() { if (stamp || draft || editingType) { stamp = null; draft = null; editingType = null; lastKey = ''; return true; } return false; },

    // Pointer on the map, in tile coordinates (fractional).
    pointer(kind, wx, wy) {
      const tx = Math.floor(wx), ty = Math.floor(wy);
      if (kind === 'down') {
        if (stamp) { const ty_ = layout.types[stamp]; on.place(stamp, tx - Math.floor((ty_.w - 1) / 2), ty - Math.floor((ty_.h - 1) / 2)); return; }
        const f = on.objectAt(tx, ty);
        if (f) { selected = f.id; draft = null; drag = { mode: 'move', id: f.id, offX: tx - f.x, offY: ty - f.y, x: f.x, y: f.y, moved: false }; }
        else { selected = null; drag = { mode: 'draw', startX: tx, startY: ty, x: tx, y: ty }; draft = null; }
        lastKey = '';
      } else if (kind === 'move' && drag) {
        if (drag.mode === 'move') { const nx = tx - drag.offX, ny = ty - drag.offY; if (nx !== drag.x || ny !== drag.y) { drag.x = nx; drag.y = ny; drag.moved = true; } }
        else { drag.x = tx; drag.y = ty; }
      } else if (kind === 'up' && drag) {
        if (drag.mode === 'move' && drag.moved) on.move(drag.id, drag.x, drag.y);
        if (drag.mode === 'draw') {
          const x = Math.min(drag.startX, drag.x), y = Math.min(drag.startY, drag.y);
          const w = Math.abs(drag.x - drag.startX) + 1, hh = Math.abs(drag.y - drag.startY) + 1;
          draft = { x, y, w: Math.min(12, w), h: Math.min(12, hh) };
          draft.clear = areaFree(draft.x, draft.y, draft.w, draft.h);
        }
        drag = null; lastKey = '';
      }
    },

    // Grid, selection, the box being drawn and the object being moved, over the map.
    renderOverlay(ctx, cam) {
      if (!active || !layout) return;
      const s = cam.scale, px = (v) => v * T * s;
      const sx = (x) => (x * T - cam.x) * s, sy = (y) => (y * T - cam.y) * s;
      ctx.save();
      ctx.strokeStyle = 'rgba(43,45,58,0.18)'; ctx.lineWidth = 1;
      const x0 = Math.floor(cam.x / T), y0 = Math.floor(cam.y / T), x1 = Math.ceil((cam.x + cam.w / s) / T), y1 = Math.ceil((cam.y + cam.h / s) / T);
      ctx.beginPath();
      for (let x = x0; x <= x1; x++) { ctx.moveTo(Math.round(sx(x)) + 0.5, 0); ctx.lineTo(Math.round(sx(x)) + 0.5, cam.h); }
      for (let y = y0; y <= y1; y++) { ctx.moveTo(0, Math.round(sy(y)) + 0.5); ctx.lineTo(cam.w, Math.round(sy(y)) + 0.5); }
      ctx.stroke();
      const box = (x, y, w, hh, colour, text, dashed) => {
        ctx.setLineDash(dashed ? [6, 4] : []); ctx.strokeStyle = colour; ctx.lineWidth = 3;
        ctx.strokeRect(sx(x), sy(y), px(w), px(hh));
        ctx.fillStyle = colour.replace(')', ',0.15)').replace('rgb', 'rgba'); ctx.fillRect(sx(x), sy(y), px(w), px(hh));
        if (text) {
          ctx.setLineDash([]); ctx.font = 'bold 12px ui-monospace, monospace';
          const tw = ctx.measureText(text).width + 10;
          ctx.fillStyle = '#2b2d3a'; ctx.fillRect(sx(x), sy(y) - 20, tw, 18);
          ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, sx(x) + 5, sy(y) - 11);
        }
      };
      const f = selected && layout.furniture.find((o) => o.id === selected);
      if (f) { const ty = layout.types[f.type]; box(f.x, f.y, ty.w, ty.h, 'rgb(0,170,255)', `${f.label || ty.label} · ${ty.w * T}×${ty.h * T}px`); }
      if (drag && drag.mode === 'move' && drag.moved) { const o = layout.furniture.find((q) => q.id === drag.id); const ty = o && layout.types[o.type]; if (ty) box(drag.x, drag.y, ty.w, ty.h, 'rgb(255,79,139)', `x ${drag.x}, y ${drag.y}`, true); }
      if (drag && drag.mode === 'draw') {
        const x = Math.min(drag.startX, drag.x), y = Math.min(drag.startY, drag.y), w = Math.abs(drag.x - drag.startX) + 1, hh = Math.abs(drag.y - drag.startY) + 1;
        box(x, y, w, hh, 'rgb(255,159,28)', `${w}×${hh} · ${w * T}×${hh * T}px`, true);
      }
      if (draft) box(draft.x, draft.y, draft.w, draft.h, draft.clear === false ? 'rgb(217,83,79)' : 'rgb(255,159,28)', `${draft.w}×${draft.h} · ${draft.w * T}×${draft.h * T}px`, true);
      ctx.restore();
    },

    render(vm) {
      layout = vm.layout;
      if (!active) return;
      const key = JSON.stringify([vm.layoutRev, selected, stamp, draft, !!editingType, editingType && editingType.id]);
      if (key === lastKey) return;
      const focused = document.activeElement && panel.contains(document.activeElement) && /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName);
      if (focused && editingType) return;
      lastKey = key;
      draw(vm);
    },
    get dragging() { return !!drag; },
    openType(id) { openTypeEditor(id); },
  };
}
