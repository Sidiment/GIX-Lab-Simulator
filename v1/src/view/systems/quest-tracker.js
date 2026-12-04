// Quest tracker view system: shows the active find-it quest at the bottom of the screen.
import { h, clear } from '../dom.js';

export function createQuestTracker(root, t, on) {
  const el = h('div', { class: 'quest hidden' });
  root.append(el);
  let lastKey = '';
  return {
    render(vm) {
      const q = vm.quest;
      const key = q ? JSON.stringify([q.furnitureId, q.itemId, Math.round(q.distance)]) : '';
      if (key === lastKey) return;
      lastKey = key;
      if (!q) { el.classList.add('hidden'); return; }
      clear(el).append(
        h('span', { class: 'q-icon' }, '🧭'),
        h('span', null, t('quest.find', { what: q.itemName || q.place })),
        h('span', { class: 'muted' }, ' · ', q.place, ' · ', t('quest.dist', { n: Math.max(0, Math.round(q.distance)) })),
        h('button', { class: 'btn small', onclick: () => on.walk() }, t('quest.walk')),
        h('button', { class: 'btn small ghost', onclick: () => on.cancel() }, t('quest.cancel')));
      el.classList.remove('hidden');
    },
  };
}
