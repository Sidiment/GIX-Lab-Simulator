// Search bar view system: type to search, results show where each item is.
// Picking a place opens that shelf and points the map at it. No match offers to ask instead.
import { h, clear, statusClass } from '../dom.js';

export function createSearchBar(t, on) {
  const input = h('input', { class: 'search', type: 'search', placeholder: t('hud.searchPh'), autocomplete: 'off', spellcheck: 'false' });
  const list = h('div', { class: 'search-results hidden' });
  const wrap = h('div', { class: 'search-wrap' }, input, h('kbd', { class: 'search-kbd' }, '/'), list);
  let results = [];
  let active = 0;

  function draw() {
    clear(list);
    if (!input.value.trim()) { list.classList.add('hidden'); return; }
    list.classList.remove('hidden');
    if (!results.length) {
      const q = input.value.trim();
      list.append(h('div', { class: 'empty' }, t('search.none')),
        h('button', { class: 'btn small ask-instead', onmousedown: (e) => { e.preventDefault(); input.value = ''; input.blur(); list.classList.add('hidden'); on.ask(q); } }, '🙋 ', t('search.askInstead', { q })));
      return;
    }
    results.forEach((r, i) => {
      const loc = r.locations[0];
      const row = h('div', { class: `result ${i === active ? 'active' : ''}`, style: { animationDelay: `${i * 35}ms` } },
        h('div', { class: 'r-name' }, r.item.name, h('span', { class: 'r-cat' }, r.item.category)),
        h('div', { class: 'r-locs' }, r.locations.slice(0, 3).map((l) =>
          h('button', { class: `loc ${statusClass(l.status)}`, onclick: (e) => { e.stopPropagation(); pick(r, l); } },
            `${on.placeName(l)} · ${l.qty} ${r.item.unit}`, h('span', { class: 'chip' }, t('status.' + l.status)))),
          r.locations.length > 3 ? h('span', { class: 'more' }, t('search.more', { n: r.locations.length - 3 })) : null,
          r.locations.length === 0 ? h('span', { class: 'more' }, t('search.nowhere')) : null));
      row.addEventListener('mousedown', (e) => { e.preventDefault(); if (loc) pick(r, loc); });
      list.append(row);
    });
  }

  function pick(r, loc) {
    on.pick(r.item, loc);
    input.blur();
    list.classList.add('hidden');
  }

  input.addEventListener('input', () => { results = on.query(input.value); active = 0; draw(); });
  input.addEventListener('focus', () => { if (input.value) { input.select(); results = on.query(input.value); draw(); } });
  input.addEventListener('blur', () => setTimeout(() => list.classList.add('hidden'), 150));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { active = Math.min(results.length - 1, active + 1); draw(); e.preventDefault(); }
    else if (e.key === 'ArrowUp') { active = Math.max(0, active - 1); draw(); e.preventDefault(); }
    else if (e.key === 'Enter' && results[active] && results[active].locations[0]) pick(results[active], results[active].locations[0]);
    else if (e.key === 'Escape') { input.value = ''; input.blur(); draw(); }
    e.stopPropagation();
  });

  return {
    mount(slot) { if (slot && wrap.parentNode !== slot) slot.append(wrap); },
    focus() { input.focus(); input.select(); },
    refresh() { if (document.activeElement === input && input.value) { results = on.query(input.value); draw(); } },
  };
}
