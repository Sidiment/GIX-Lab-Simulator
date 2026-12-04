// Join screen view system: pick a name, an avatar and a role. Identity stays on this device.
import { h, clear } from '../dom.js';

export function createJoinScreen(root, t, on) {
  const el = h('div', { class: 'join hidden' });
  root.append(el);
  let avatar = null;
  let role = 'student';

  return {
    show(vm, prefill = {}) {
      avatar = prefill.avatar || vm.avatarOptions[0].id;
      role = prefill.role || 'student';
      clear(el);
      el.classList.remove('hidden');
      const name = h('input', { type: 'text', maxlength: '20', placeholder: t('join.namePh'), value: prefill.name || '' });
      const code = h('input', { type: 'password', placeholder: t('join.codePh'), class: 'code hidden' });
      const err = h('div', { class: 'error' });
      const picks = h('div', { class: 'avatars' }, vm.avatarOptions.map((a) => {
        const c = h('canvas', { width: '48', height: '60', class: a.id === avatar ? 'picked' : '' });
        on.drawAvatar(c, a.id);
        c.addEventListener('click', () => { avatar = a.id; picks.querySelectorAll('canvas').forEach((x) => x.classList.remove('picked')); c.classList.add('picked'); });
        return c;
      }));
      const roles = h('div', { class: 'roles' }, vm.roles.map((r) => {
        const b = h('button', { class: `role-btn ${r.id === role ? 'on' : ''}`, type: 'button' }, t('role.' + r.id));
        b.addEventListener('click', () => { role = r.id; roles.querySelectorAll('button').forEach((x) => x.classList.remove('on')); b.classList.add('on'); code.classList.toggle('hidden', !r.needsCode); });
        return b;
      }));
      code.classList.toggle('hidden', !vm.roles.find((r) => r.id === role).needsCode);
      const go = h('button', { class: 'btn big' }, t('join.go'));
      const submit = () => {
        if (!name.value.trim()) { err.textContent = t('join.needName'); return; }
        on.join({ name: name.value.trim(), avatar, role, code: code.value }, (msg) => { err.textContent = msg; });
      };
      go.addEventListener('click', submit);
      [name, code].forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); }));
      el.append(h('div', { class: 'join-card' },
        h('h1', null, t('join.title')), h('p', { class: 'muted' }, t('join.intro')),
        h('label', null, t('join.name')), name,
        h('label', null, t('join.avatar')), picks,
        h('label', null, t('join.role')), roles, code,
        err, go,
        h('p', { class: 'muted small' }, vm.mode === 'remote' ? t('join.remote') : t('join.local'))));
      setTimeout(() => name.focus(), 50);
    },
    hide() { el.classList.add('hidden'); },
  };
}
