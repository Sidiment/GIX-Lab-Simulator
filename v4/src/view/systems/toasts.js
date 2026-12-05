// Toast view system: short pop-up messages for points, badges and errors.
import { h } from '../dom.js';

export function createToasts(root) {
  const box = h('div', { class: 'toasts' });
  root.append(box);
  return {
    show(text, kind = 'info', ms = 3200) {
      const el = h('div', { class: `toast ${kind}` }, text);
      box.append(el);
      setTimeout(() => el.classList.add('out'), ms);
      setTimeout(() => el.remove(), ms + 400);
      while (box.children.length > 5) box.firstChild.remove();
    },
  };
}
