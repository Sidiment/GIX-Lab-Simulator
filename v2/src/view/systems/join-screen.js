// Join screen view system: name and role first; the look is optional (a random one is pre-picked).
// Identity stays on this device, so people only see this once.
import { h, clear } from '../dom.js';

export function createJoinScreen(root, t, on) {
  const el = h('div', { class: 'join hidden' });
  root.append(el);
  let avatar = null;
  let role = 'student';

  return {
    show(vm, prefill = {}) {
      avatar = prefill.avatar || vm.avatarOptions[Math.floor(Math.random() * vm.avatarOptions.length)].id;
      role = prefill.role || 'student';
      clear(el);
      el.classList.remove('hidden');
      const name = h('input', { type: 'text', maxlength: '20', placeholder: t('join.namePh'), value: prefill.name || '' });
      const code = h('input', { type: 'password', placeholder: t('join.codePh'), class: 'code' });
      const codeBox = h('div', { class: 'code-box' }, code, h('div', { class: 'muted small' }, t('join.codeNote')));
      const err = h('div', { class: 'error' });
      const roles = h('div', { class: 'role-cards' }, vm.roles.map((r) => {
        const info = vm.roleInfo(r.id);
        const b = h('button', { class: `role-card ${r.id === role ? 'on' : ''}`, type: 'button' },
          h('div', { class: 'rc-title' }, info.tag ? h('span', { class: 'role-tag', style: { background: info.colour, color: info.textColour } }, info.tag) : null, ' ', t('role.' + r.id)),
          h('div', { class: 'rc-desc' }, t('roleDesc.' + r.id)));
        b.addEventListener('click', () => { role = r.id; roles.querySelectorAll('.role-card').forEach((x) => x.classList.remove('on')); b.classList.add('on'); codeBox.classList.toggle('hidden', !r.needsCode); if (r.needsCode) code.focus(); });
        return b;
      }));
      codeBox.classList.toggle('hidden', !vm.roles.find((r) => r.id === role).needsCode);
      const picks = h('div', { class: 'avatars' }, vm.avatarOptions.map((a) => {
        const c = h('canvas', { width: '48', height: '60', class: a.id === avatar ? 'picked' : '' });
        on.drawAvatar(c, a.id);
        c.addEventListener('click', () => { avatar = a.id; picks.querySelectorAll('canvas').forEach((x) => x.classList.remove('picked')); c.classList.add('picked'); });
        return c;
      }));
      const go = h('button', { class: 'btn big' }, t('join.go'));
      const submit = () => {
        if (!name.value.trim()) { err.textContent = t('join.needName'); name.focus(); return; }
        on.join({ name: name.value.trim(), avatar, role, code: code.value }, (msg) => { err.textContent = msg; });
      };
      go.addEventListener('click', submit);
      [name, code].forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); }));
      el.append(h('div', { class: 'join-card' },
        h('h1', null, t('join.title')), h('p', { class: 'muted' }, t('join.intro')),
        h('label', null, t('join.name')), name,
        h('label', null, t('join.role')), roles, codeBox,
        h('details', { class: 'look' }, h('summary', null, t('join.look')), picks),
        err, go,
        h('p', { class: 'muted small' }, vm.mode === 'remote' ? t('join.remote') : t('join.local'))));
      setTimeout(() => name.focus(), 50);
    },
    hide() { el.classList.add('hidden'); },
  };
}
