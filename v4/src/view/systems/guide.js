// Guide view system: a first-time card that explains the three main actions in plain words.
// Shown once per device after joining; "More > How it works" shows it again.
import { h, clear } from '../dom.js';

export function createGuide(root, t, on) {
  const el = h('div', { class: 'guide hidden' });
  root.append(el);
  return {
    show() {
      const step = (n, icon, title, text, action, key) => h('button', { class: 'g-step', onclick: () => { this.hide(); action(); } },
        h('div', { class: 'g-num' }, n), h('div', { class: 'g-icon' }, icon),
        h('div', null, h('div', { class: 'g-title' }, title, ' ', h('kbd', null, key)), h('div', { class: 'g-text' }, text)));
      clear(el).append(h('div', { class: 'guide-card' },
        h('h2', null, t('guide.title')),
        h('div', { class: 'g-steps' },
          step(1, '🔍', t('guide.find'), t('guide.findText'), on.find, '/'),
          step(2, '🙋', t('guide.ask'), t('guide.askText'), on.ask, 'A'),
          step(3, '📦', t('guide.low'), t('guide.lowText'), on.restock, 'R')),
        h('p', { class: 'muted small' }, t('guide.extra')),
        h('p', { class: 'muted small' }, t('guide.roles')),
        h('p', { class: 'muted small' }, t('guide.keys')),
        h('button', { class: 'btn big', onclick: () => this.hide() }, t('guide.go'))));
      el.classList.remove('hidden');
    },
    hide() { el.classList.add('hidden'); on.done(); },
    get visible() { return !el.classList.contains('hidden'); },
  };
}
