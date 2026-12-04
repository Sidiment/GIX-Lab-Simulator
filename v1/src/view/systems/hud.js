// HUD view system: top bar with player, points, lab goal and panel buttons; bottom status line.
import { h, clear } from '../dom.js';

export function createHud(root, t, on) {
  const left = h('div', { class: 'hud-left' });
  const searchSlot = h('div', { class: 'search-slot' });
  const right = h('div', { class: 'hud-right' });
  const bar = h('div', { class: 'hud-top' }, left, searchSlot, right);
  on.mountSearch(searchSlot);
  const status = h('div', { class: 'hud-status' });
  root.append(bar, status);
  let shownPoints = null;
  let lastKey = '';

  function button(key, label, count, shortcut, extra = '') {
    return h('button', { class: `hud-btn ${extra}`, title: `${label} (${shortcut})`, onclick: () => on.open(key) },
      label, count ? h('span', { class: 'count pop' }, count) : null);
  }

  return {
    render(vm) {
      const key = JSON.stringify([vm.me && vm.me.name, vm.myPoints, vm.myBadges, vm.lab, vm.openRequests, vm.openLost, vm.missionCount, vm.muted, vm.mode, vm.online, vm.connection]);
      if (key === lastKey) return;
      lastKey = key;
      clear(left); clear(right);
      bar.classList.toggle('hidden', !vm.me);
      if (!vm.me) return;
      const pct = Math.min(100, Math.round((vm.lab.count / vm.lab.target) * 100));
      const pointsEl = h('b', { class: 'points' }, String(vm.myPoints));
      if (shownPoints != null && vm.myPoints > shownPoints) { pointsEl.classList.add('bump'); }
      shownPoints = vm.myPoints;
      left.append(
        h('div', { class: 'me' },
          h('span', { class: 'swatch', style: { background: vm.myColour } }),
          h('span', { class: 'name' }, vm.me.name),
          h('span', { class: 'role' }, t('role.' + vm.me.role)),
          h('span', { class: 'pts' }, pointsEl, ' ', t('hud.points')),
          h('span', { class: 'badges', title: t('hud.badges') }, '🏅 ', vm.myBadges)));
      right.append(
        h('div', { class: 'goal', title: t('hud.goalTitle') },
          h('span', null, vm.lab.label),
          h('div', { class: 'goal-bar' }, h('div', { class: 'goal-fill', style: { width: pct + '%' } })),
          h('span', { class: 'goal-num' }, `${vm.lab.count}/${vm.lab.target}`)),
        h('div', { class: 'buttons' },
          button('requests', t('hud.requests'), vm.openRequests, 'R'),
          button('missions', t('hud.missions'), vm.missionCount, 'M'),
          button('lost', t('hud.lost'), vm.openLost, 'L'),
          button('leaders', t('hud.leaders'), 0, 'B'),
          h('button', { class: 'hud-btn icon', title: t('hud.undo'), onclick: () => on.undo() }, '↶'),
          h('button', { class: 'hud-btn icon', title: t('hud.sound'), onclick: () => on.toggleMute() }, vm.muted ? '🔇' : '🔊'),
          h('button', { class: 'hud-btn icon', title: t('hud.help'), onclick: () => on.open('help') }, '?')));
      clear(status).append(
        h('span', { class: `dot ${vm.mode === 'remote' && vm.connection === 'online' ? 'on' : vm.mode === 'remote' ? 'warn' : 'off'}` }),
        vm.mode === 'remote' ? t(vm.connection === 'online' ? 'hud.online' : 'hud.reconnecting', { n: vm.online }) : t('hud.offline'),
        h('span', { class: 'hint' }, t('hud.controls')));
    },
  };
}
