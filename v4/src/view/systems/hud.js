// HUD view system. v2 keeps the screen to three priorities:
//   1. find an item (the big search box)  2. ask for something  3. the restock list
// Everything else sits in one "More" menu. Bottom line: who is online and the role legend.
import { h, clear } from '../dom.js';

export function createHud(root, t, on) {
  const left = h('div', { class: 'hud-left' });
  const searchSlot = h('div', { class: 'search-slot' });
  const right = h('div', { class: 'hud-right' });
  const bar = h('div', { class: 'hud-top' }, left, searchSlot, right);
  on.mountSearch(searchSlot);
  const status = h('div', { class: 'hud-status' });
  const menu = h('div', { class: 'menu hidden' });
  root.append(bar, status, menu);
  let lastKey = '';
  let menuOpen = false;

  document.addEventListener('mousedown', (e) => {
    if (menuOpen && !menu.contains(e.target) && !e.target.closest('.more-btn')) { menuOpen = false; menu.classList.add('hidden'); }
  });

  const kbd = (k) => h('kbd', null, k);
  function primary(key, icon, label, count, shortcut, cls = '') {
    return h('button', { class: `act-btn ${cls}`, title: `${label} (${shortcut})`, onclick: () => on.open(key) },
      h('span', { class: 'act-icon' }, icon), h('span', { class: 'act-label' }, label),
      count ? h('span', { class: 'count pop' }, count) : null, kbd(shortcut));
  }

  function menuItem(label, fn, shortcut, extra) {
    return h('button', { class: 'menu-item', onclick: () => { menuOpen = false; menu.classList.add('hidden'); fn(); } }, h('span', null, label, extra || null), shortcut ? kbd(shortcut) : null);
  }

  return {
    render(vm) {
      const key = JSON.stringify([vm.me && vm.me.name, vm.me && vm.me.role, vm.openRequests, vm.openLost, vm.restockCount, vm.muted, vm.mode, vm.online, vm.connection, vm.unreadTotal, vm.newsCount, vm.pendingCount, vm.canReview, vm.canEditMap]);
      if (key === lastKey) return;
      lastKey = key;
      clear(left); clear(right);
      bar.classList.toggle('hidden', !vm.me);
      status.classList.toggle('hidden', !vm.me);
      if (!vm.me) return;
      const role = vm.roleInfo(vm.me.role);
      left.append(
        h('div', { class: 'brand' }, t('brand')),
        h('div', { class: 'me', title: t('role.' + vm.me.role) },
          h('span', { class: 'name' }, vm.me.name),
          h('span', { class: 'role-tag', style: { background: role.colour, color: role.textColour } }, (role.tag ? role.tag + ' ' : '') + t('role.' + vm.me.role))));
      right.append(...[
        primary('requests', '🙋', t('hud.ask'), vm.openRequests, 'A'),
        primary('restock', '📦', t('hud.restock'), vm.restockCount, 'R', vm.canRestock && vm.restockCount ? 'attention' : ''),
        vm.canReview ? primary('approvals', '✅', t('hud.approve'), vm.pendingCount, 'P', vm.pendingCount ? 'attention' : '') : null,
        primary('messages', '💬', t('hud.messages'), vm.unreadTotal, 'M', vm.unreadTotal ? 'attention' : ''),
        primary('news', '📣', t('hud.news'), vm.newsCount, 'N'),
        h('button', { class: 'act-btn more-btn', onclick: () => { menuOpen = !menuOpen; menu.classList.toggle('hidden', !menuOpen); } }, h('span', { class: 'act-label' }, t('hud.more')), ' ▾')].filter(Boolean));
      clear(menu).append(...[
        menuItem(t('hud.lost'), () => on.open('lost'), 'L', vm.openLost ? h('span', { class: 'count' }, vm.openLost) : null),
        menuItem(t('hud.thanks'), () => on.open('leaders'), 'T'),
        menuItem(t('hud.guide'), () => on.guide(), 'G'),
        menuItem(t('keys.title'), () => on.open('keys'), '?'),
        vm.canEditMap ? menuItem('🗺 ' + t('hud.editMap'), () => on.editMap(), 'B') : null,
        h('hr'),
        menuItem(t('hud.undo'), () => on.undo(), 'U'),
        menuItem(vm.muted ? t('hud.soundOff') : t('hud.soundOn'), () => on.toggleMute()),
        menuItem(t('hud.switch'), () => on.switchUser())].filter(Boolean));
      const staff = vm.roleInfo('staff'), sstaff = vm.roleInfo('student-staff');
      clear(status).append(
        h('span', { class: `dot ${vm.mode === 'remote' && vm.connection === 'online' ? 'on' : vm.mode === 'remote' ? 'warn' : 'off'}` }),
        vm.mode === 'remote' ? t(vm.connection === 'online' ? 'hud.online' : 'hud.reconnecting', { n: vm.online }) : t('hud.offline'),
        h('span', { class: 'legend' },
          h('span', { class: 'role-tag', style: { background: staff.colour, color: staff.textColour } }, staff.tag + ' ' + t('hud.legendStaff')),
          h('span', { class: 'role-tag', style: { background: sstaff.colour, color: sstaff.textColour } }, sstaff.tag + ' ' + t('hud.legendSStaff'))),
        h('span', { class: 'hint' }, t('hud.hint')));
    },
  };
}
