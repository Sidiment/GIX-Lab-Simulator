// Board view systems: the request board, lost and found, missions, leaderboard,
// tutorial and help. Each is a modal-style panel that only draws what it is given
// and reports clicks through the `on` callbacks.
import { h, clear, timeAgo } from '../dom.js';

export function createBoards(root, t, on) {
  const panel = h('aside', { class: 'panel board hidden' });
  root.append(panel);
  let open = null;
  let arg = null;
  let lastKey = '';
  const drafts = { request: '', lost: '' };

  function header(title) {
    return h('header', null, h('h2', null, title), h('button', { class: 'close', title: t('ui.close'), onclick: () => on.close() }, '×'));
  }

  function requests(vm) {
    const ta = h('textarea', { rows: '2', maxlength: '200', placeholder: t('req.placeholder') });
    ta.value = drafts.request;
    ta.addEventListener('input', () => { drafts.request = ta.value; });
    ta.addEventListener('keydown', (e) => e.stopPropagation());
    const form = h('div', { class: 'form' }, ta,
      h('button', { class: 'btn', onclick: () => { if (ta.value.trim()) { on.postRequest(ta.value, arg); drafts.request = ''; arg = null; } } }, t('req.post')),
      arg && arg.itemName ? h('div', { class: 'muted small' }, t('req.about', { what: arg.itemName })) : null);
    const list = h('div', { class: 'list' });
    const openOnes = vm.requests.filter((r) => r.state === 'open');
    const done = vm.requests.filter((r) => r.state !== 'open').slice(0, 8);
    if (!openOnes.length) list.append(h('div', { class: 'empty' }, t('req.none')));
    for (const r of openOnes) {
      const mine = vm.me && r.author === vm.me.id;
      const helping = vm.me && r.helpers.includes(vm.me.id);
      const helperSel = h('select', null, h('option', { value: '' }, t('req.nobody')), r.helpers.map((id) => h('option', { value: id }, on.playerName(id))));
      list.append(h('div', { class: `req-card ${mine ? 'mine' : ''}` },
        h('div', { class: 'req-head' }, h('b', null, on.playerName(r.author)), h('span', { class: 'muted' }, timeAgo(r.created, t))),
        h('div', { class: 'req-text' }, r.text),
        r.furnitureId ? h('button', { class: 'link', onclick: () => on.locate(r.furnitureId, r.itemId) }, '📍 ', on.placeOf(r.furnitureId)) : null,
        r.helpers.length ? h('div', { class: 'muted small' }, t('req.helpers', { names: r.helpers.map(on.playerName).join(', ') })) : null,
        h('div', { class: 'actions' },
          !mine ? h('button', { class: 'btn small', disabled: helping ? 'disabled' : null, onclick: () => on.helpRequest(r.id) }, helping ? t('req.helping') : t('req.help')) : null,
          mine ? h('span', { class: 'resolve' }, helperSel, h('button', { class: 'btn small', onclick: () => on.resolveRequest(r.id, helperSel.value) }, t('req.resolve'))) : null,
          mine ? h('button', { class: 'btn small ghost', onclick: () => on.removeRequest(r.id) }, t('req.delete')) : null)));
    }
    if (done.length) {
      list.append(h('h3', null, t('req.done')));
      for (const r of done) list.append(h('div', { class: 'req-card done' }, h('div', { class: 'req-text' }, r.text), r.thanked ? h('div', { class: 'muted small' }, t('req.thanked', { name: on.playerName(r.thanked) })) : null));
    }
    return [header(t('req.title')), h('p', { class: 'muted small' }, t('req.intro')), form, list];
  }

  function lost(vm) {
    const inp = h('input', { type: 'text', maxlength: '160', placeholder: t('lost.placeholder') });
    inp.value = drafts.lost;
    inp.addEventListener('input', () => { drafts.lost = inp.value; });
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    const form = h('div', { class: 'form' }, inp,
      h('button', { class: 'btn', onclick: () => { if (inp.value.trim()) { on.reportLost(inp.value); drafts.lost = ''; } } }, t('lost.report')),
      h('div', { class: 'muted small' }, t('lost.where', { room: vm.myRoomTitle || t('lost.hall') })));
    const list = h('div', { class: 'list' });
    const openOnes = vm.lostFound.filter((e) => e.state === 'open');
    if (!openOnes.length) list.append(h('div', { class: 'empty' }, t('lost.none')));
    for (const e of openOnes)
      list.append(h('div', { class: 'req-card' },
        h('div', { class: 'req-head' }, h('b', null, e.description), h('span', { class: 'muted' }, timeAgo(e.created, t))),
        h('div', { class: 'muted small' }, t('lost.foundBy', { name: on.playerName(e.reporter), place: e.furnitureId ? on.placeOf(e.furnitureId) : (on.roomTitle(e.roomId) || t('lost.hall')) })),
        h('div', { class: 'actions' },
          e.furnitureId ? h('button', { class: 'btn small ghost', onclick: () => on.locate(e.furnitureId) }, '📍 ', t('lost.show')) : null,
          h('button', { class: 'btn small', onclick: () => on.returnLost(e.id) }, t('lost.returned')))));
    return [header(t('lost.title')), h('p', { class: 'muted small' }, t('lost.intro')), form, list];
  }

  function missions(vm) {
    const list = h('div', { class: 'list' });
    const groups = [
      { title: t('mis.restock'), items: vm.missions.restock, note: vm.canRestock ? null : t('mis.restockNote') },
      { title: t('mis.find'), items: vm.missions.find },
    ];
    for (const g of groups) {
      list.append(h('h3', null, g.title, ' ', h('span', { class: 'count' }, g.items.length)));
      if (g.note) list.append(h('p', { class: 'muted small' }, g.note));
      if (!g.items.length) list.append(h('div', { class: 'empty' }, t('mis.none')));
      for (const m of g.items)
        list.append(h('div', { class: 'req-card mission' },
          h('div', { class: 'req-head' }, h('b', null, m.itemName), h('span', { class: `chip st-${m.status.replace(/\s+/g, '-')}` }, t('status.' + m.status))),
          h('div', { class: 'muted small' }, m.place, ' · ', m.qty, ' ', m.unit),
          h('div', { class: 'actions' }, h('button', { class: 'btn small', onclick: () => on.goTo(m.furnitureId, m.itemId) }, '🧭 ', t('mis.go')))));
    }
    return [header(t('mis.title')), h('p', { class: 'muted small' }, t('mis.intro')), list];
  }

  function leaders(vm) {
    const pct = Math.min(100, Math.round((vm.lab.count / vm.lab.target) * 100));
    const rows = vm.leaderboard.map((r, i) => h('div', { class: `lb-row ${vm.me && r.id === vm.me.id ? 'me' : ''}` },
      h('span', { class: 'rank' }, i < 3 ? ['🥇', '🥈', '🥉'][i] : `#${i + 1}`), h('span', { class: 'lb-name' }, on.playerName(r.id)), h('span', null, '🏅 ', r.badges), h('b', null, r.points)));
    const badges = vm.badges.map((b) => h('div', { class: `badge ${b.earned ? 'earned' : 'locked'}`, title: b.desc }, h('div', { class: 'b-icon' }, b.earned ? '★' : '·'), h('div', { class: 'b-name' }, b.name), h('div', { class: 'b-desc' }, b.desc)));
    return [header(t('lb.title')),
      h('div', { class: 'goal big' }, h('span', null, vm.lab.label), h('div', { class: 'goal-bar' }, h('div', { class: 'goal-fill', style: { width: pct + '%' } })), h('span', { class: 'goal-num' }, `${vm.lab.count}/${vm.lab.target}`)),
      h('p', { class: 'muted small' }, t('lb.goalNote')),
      h('h3', null, t('lb.top')), rows.length ? rows : h('div', { class: 'empty' }, t('lb.none')),
      h('h3', null, t('lb.badges')), h('div', { class: 'badge-grid' }, badges)];
  }

  function tutorial(vm) {
    const tut = vm.tutorials[arg];
    if (!tut) return [header(t('tut.missing'))];
    return [header(tut.title),
      tut.training ? h('div', { class: 'warn' }, '⚠ ', t('tut.training')) : null,
      h('ol', { class: 'steps' }, tut.steps.map((s) => h('li', null, s))),
      h('p', { class: 'muted small' }, t('tut.sample'))];
  }

  function help() {
    return [header(t('help.title')),
      h('ul', { class: 'help' }, ['move', 'click', 'interact', 'search', 'panels', 'points', 'staff'].map((k) => h('li', null, t('help.' + k))))];
  }

  const views = { requests, lost, missions, leaders, tutorial, help };

  return {
    get open() { return open; },
    show(name, a = null) { open = name; arg = a; lastKey = ''; },
    hide() { open = null; arg = null; panel.classList.add('hidden'); },
    render(vm) {
      if (!open) { panel.classList.add('hidden'); return; }
      const key = JSON.stringify([open, arg, vm.rev, vm.me && vm.me.id, vm.myRoomTitle, vm.canRestock]);
      if (key === lastKey) return;
      const focused = document.activeElement && panel.contains(document.activeElement) && /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName);
      if (focused) return; // do not redraw under someone typing
      lastKey = key;
      clear(panel);
      panel.classList.remove('hidden');
      panel.dataset.view = open;
      panel.append(...views[open](vm).flat().filter(Boolean));
    },
  };
}
