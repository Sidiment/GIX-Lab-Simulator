// Board view systems: ask for something (requests), the restock list, lost and found,
// the thank-you board and tutorials. Each only draws what it is given and reports clicks
// through the `on` callbacks.
import { h, timeAgo, clear, statusClass } from '../dom.js';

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

  function who(vm, id) {
    const p = vm.players[id];
    const role = p ? vm.roleInfo(p.role) : null;
    return h('span', { class: 'who' }, h('b', null, on.playerName(id)),
      role && role.tag ? h('span', { class: 'role-tag', style: { background: role.colour, color: role.textColour } }, role.tag + ' ' + t('role.' + p.role)) : null);
  }

  function requests(vm) {
    const ta = h('textarea', { rows: '2', maxlength: '200', placeholder: t('req.placeholder') });
    ta.value = drafts.request || (arg && arg.text) || '';
    ta.addEventListener('input', () => { drafts.request = ta.value; });
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); post(); } });
    const post = () => { if (ta.value.trim()) { on.postRequest(ta.value, arg); drafts.request = ''; ta.value = ''; ta.blur(); arg = null; lastKey = ''; } };
    const form = h('div', { class: 'form' }, ta,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: post }, t('req.post')),
        arg && arg.itemName ? h('span', { class: 'muted small' }, t('req.about', { what: arg.itemName })) : null));
    const list = h('div', { class: 'list' });
    const openOnes = vm.requests.filter((r) => r.state === 'open');
    const done = vm.requests.filter((r) => r.state !== 'open').slice(0, 5);
    if (!openOnes.length) list.append(h('div', { class: 'empty' }, t('req.none')));
    for (const r of openOnes) {
      const mine = vm.me && r.author === vm.me.id;
      const helping = vm.me && r.helpers.includes(vm.me.id);
      const manage = mine || vm.canManage;
      const helperSel = h('select', null, h('option', { value: '' }, t('req.nobody')), r.helpers.map((id) => h('option', { value: id }, on.playerName(id))));
      list.append(h('div', { class: `req-card ${mine ? 'mine' : ''}` },
        h('div', { class: 'req-head' }, who(vm, r.author), h('span', { class: 'muted' }, timeAgo(r.created, t))),
        h('div', { class: 'req-text' }, r.text),
        r.furnitureId ? h('button', { class: 'link', onclick: () => on.locate(r.furnitureId, r.itemId) }, '📍 ', on.placeOf(r.furnitureId)) : null,
        r.helpers.length ? h('div', { class: 'muted small' }, t('req.helpers', { names: r.helpers.map(on.playerName).join(', ') })) : null,
        h('div', { class: 'actions' },
          !mine ? h('button', { class: 'btn small', disabled: helping ? 'disabled' : null, onclick: () => on.helpRequest(r.id) }, helping ? t('req.helping') : '🤝 ' + t('req.help')) : null,
          manage ? h('span', { class: 'resolve' }, r.helpers.length ? helperSel : null, h('button', { class: 'btn small ghost', onclick: () => on.resolveRequest(r.id, r.helpers.length ? helperSel.value : '') }, '✓ ', mine ? t('req.resolve') : t('req.close'))) : null,
          manage ? h('button', { class: 'btn small ghost', onclick: () => on.removeRequest(r.id) }, t('req.delete')) : null)));
    }
    if (done.length) {
      list.append(h('h3', null, t('req.done')));
      for (const r of done) list.append(h('div', { class: 'req-card done' }, h('div', { class: 'req-text' }, r.text), r.thanked ? h('div', { class: 'muted small' }, t('req.thanked', { name: on.playerName(r.thanked) })) : null));
    }
    return [header('🙋 ' + t('req.title')), h('p', { class: 'muted small' }, t('req.intro')), form, list];
  }

  function restock(vm) {
    const list = h('div', { class: 'list' });
    const groups = [{ title: t('rs.low'), items: vm.restockList, restock: vm.canRestock }, { title: t('rs.attention'), items: vm.attentionList }];
    for (const g of groups) {
      list.append(h('h3', null, g.title, ' ', g.items.length ? h('span', { class: 'count' }, g.items.length) : null));
      if (!g.items.length) list.append(h('div', { class: 'empty' }, t('rs.none')));
      for (const m of g.items) {
        const qtyIn = h('input', { type: 'number', min: '1', max: '999', value: '5', class: 'qty-in' });
        list.append(h('div', { class: `req-card mission ${statusClass(m.status)}` },
          h('div', { class: 'req-head' }, h('b', null, m.itemName), h('span', { class: `chip ${statusClass(m.status)}` }, t('status.' + m.status))),
          h('div', { class: 'muted small' }, m.place, ' · ', m.qty, ' ', m.unit, ' ', t('panel.left')),
          h('div', { class: 'actions' },
            h('button', { class: 'btn small ghost', onclick: () => on.locate(m.furnitureId, m.itemId) }, '📍 ', t('rs.show')),
            g.restock ? h('span', { class: 'restock' }, qtyIn, h('button', { class: 'btn small', onclick: () => on.restock(m.stockId, qtyIn.value) }, '✓ ', t('rs.restocked'))) : null)));
      }
    }
    return [header('📦 ' + t('rs.title')), h('p', { class: 'muted small' }, vm.canRestock ? t('rs.introStaff') : t('rs.introStudent')), list];
  }

  function lost(vm) {
    const inp = h('input', { type: 'text', maxlength: '160', placeholder: t('lost.placeholder') });
    inp.value = drafts.lost;
    inp.addEventListener('input', () => { drafts.lost = inp.value; });
    inp.addEventListener('keydown', (e) => e.stopPropagation());
    const form = h('div', { class: 'form' }, inp,
      h('div', { class: 'row' },
        h('button', { class: 'btn', onclick: () => { if (inp.value.trim()) { on.reportLost(inp.value); drafts.lost = ''; inp.value = ''; inp.blur(); lastKey = ''; } } }, t('lost.report')),
        h('span', { class: 'muted small' }, t('lost.where', { room: vm.myRoomTitle || t('lost.hall') }))));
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

  function leaders(vm) {
    const pct = Math.min(100, Math.round((vm.lab.count / vm.lab.target) * 100));
    const rows = vm.leaderboard.slice(0, 10).map((r) => h('div', { class: `lb-row ${vm.me && r.id === vm.me.id ? 'me' : ''}` },
      who(vm, r.id), h('span', { class: 'muted small' }, r.points, ' ', t('lb.points'))));
    const badges = vm.badges.filter((b) => b.earned).map((b) => h('span', { class: 'badge earned', title: b.desc }, '★ ', b.name));
    return [header(t('lb.title')),
      h('p', { class: 'muted small' }, t('lb.intro')),
      h('div', { class: 'goal big' }, h('span', null, t('lb.goalNote')), h('div', { class: 'goal-bar' }, h('div', { class: 'goal-fill', style: { width: pct + '%' } })), h('span', { class: 'goal-num' }, `${vm.lab.count}/${vm.lab.target}`)),
      h('h3', null, t('lb.top')), rows.length ? rows : h('div', { class: 'empty' }, t('lb.none')),
      badges.length ? [h('h3', null, t('lb.badges')), h('div', { class: 'badge-row' }, badges)] : null];
  }

  function tutorial(vm) {
    const tut = vm.tutorials[arg];
    if (!tut) return [header(t('tut.missing'))];
    return [header('📘 ' + tut.title),
      tut.training ? h('div', { class: 'warn' }, '⚠ ', t('tut.training')) : null,
      h('ol', { class: 'steps' }, tut.steps.map((s) => h('li', null, s))),
      h('p', { class: 'muted small' }, t('tut.sample'))];
  }

  const views = { requests, restock, lost, leaders, tutorial };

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
      panel.append(...[views[open](vm)].flat(Infinity).filter(Boolean));
      if (open === 'requests' && arg && arg.focus) { const ta = panel.querySelector('textarea'); if (ta) { ta.focus(); arg.focus = false; } }
    },
  };
}
