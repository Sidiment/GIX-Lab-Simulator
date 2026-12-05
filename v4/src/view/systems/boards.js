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

  const kbd = (k) => h('kbd', null, k);
  function header(title, key) {
    return h('header', null, h('h2', null, title, key ? [' ', kbd(key)] : null),
      h('button', { class: 'close', title: t('ui.close') + ' (Esc)', onclick: () => on.close() }, '×', h('span', { class: 'esc' }, 'Esc')));
  }
  let chatWith = null; // null = lab chat, else a player id
  let chatList = null; // the message list element, refreshed even while typing
  let tabsEl = null;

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
    return [header('🙋 ' + t('req.title'), 'A'), h('p', { class: 'muted small' }, t('req.intro')), form, list];
  }

  function restock(vm) {
    const list = h('div', { class: 'list' });
    const groups = [{ title: t('rs.low'), items: vm.restockList, restock: vm.canRestock }, { title: t('rs.attention'), items: vm.attentionList }, { title: '⏰ ' + t('rs.checkup'), items: vm.checkupList, note: t('rs.checkupNote', { days: vm.checkupDays }) }];
    for (const g of groups) {
      list.append(h('h3', null, g.title, ' ', g.items.length ? h('span', { class: 'count' }, g.items.length) : null));
      if (g.note) list.append(h('p', { class: 'muted small' }, g.note));
      if (!g.items.length) list.append(h('div', { class: 'empty' }, t('rs.none')));
      for (const m of g.items.slice(0, 40)) {
        const qtyIn = h('input', { type: 'number', min: '1', max: '999', value: '5', class: 'qty-in' });
        list.append(h('div', { class: `req-card mission ${statusClass(m.status)}` },
          h('div', { class: 'req-head' }, h('b', null, m.itemName), h('span', { class: `chip ${statusClass(m.status)}` }, t('status.' + m.status))),
          h('div', { class: 'muted small' }, m.place, ' · ', m.qty, ' ', m.unit, ' ', t('panel.left')),
          h('div', { class: 'actions' },
            h('button', { class: 'btn small ghost', onclick: () => on.locate(m.furnitureId, m.itemId) }, '📍 ', t('rs.show')),
            g.restock ? h('span', { class: 'restock' }, qtyIn, h('button', { class: 'btn small', onclick: () => on.restock(m.stockId, qtyIn.value) }, '✓ ', t('rs.restocked'))) : null)));
      }
    }
    return [header('📦 ' + t('rs.title'), 'R'), h('p', { class: 'muted small' }, vm.canRestock ? t('rs.introStaff') : t('rs.introStudent')), list];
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
    return [header(t('lost.title'), 'L'), h('p', { class: 'muted small' }, t('lost.intro')), form, list];
  }

  function leaders(vm) {
    const pct = Math.min(100, Math.round((vm.lab.count / vm.lab.target) * 100));
    const rows = vm.monthBoard.map((r, i) => h('div', { class: `lb-row ${vm.me && r.id === vm.me.id ? 'me' : ''}` },
      h('span', null, i === 0 ? '👑 ' : `${i + 1}. `, who(vm, r.id)), h('span', { class: 'muted small' }, r.points, ' ', t('lb.points'))));
    const mvps = vm.mvps.slice(0, 6).map((m) => h('div', { class: 'lb-row' }, h('span', null, '🏆 ', m.month, ' · ', on.playerName(m.playerId)), h('span', { class: 'muted small' }, m.points, ' ', t('lb.points'))));
    const badges = vm.badges.filter((b) => b.earned).map((b) => h('span', { class: 'badge earned', title: b.desc }, '★ ', b.name));
    return [header(t('lb.title'), 'T'),
      h('p', { class: 'muted small' }, t('lb.intro')),
      h('div', { class: 'goal big' }, h('span', null, t('lb.goalNote')), h('div', { class: 'goal-bar' }, h('div', { class: 'goal-fill', style: { width: pct + '%' } })), h('span', { class: 'goal-num' }, `${vm.lab.count}/${vm.lab.target}`)),
      h('h3', null, t('lb.month')), h('p', { class: 'muted small' }, t('lb.mvpNote')), rows.length ? rows : h('div', { class: 'empty' }, t('lb.none')),
      mvps.length ? [h('h3', null, t('lb.mvps')), mvps] : null,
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

  function approvals(vm) {
    const list = h('div', { class: 'list' });
    const pend = vm.submissions.filter((x) => x.state === 'pending');
    if (!pend.length) list.append(h('div', { class: 'empty' }, t('ap.none')));
    for (const sub of pend) {
      const name = h('input', { type: 'text', value: sub.name, maxlength: '60' });
      const qty = h('input', { type: 'number', value: String(sub.qty), min: '0', max: '1000', class: 'qty-in' });
      const unit = h('input', { type: 'text', value: sub.unit, maxlength: '20', class: 'unit-in' });
      const cat = h('select', null, vm.categories.map((c) => h('option', { value: c, selected: c === sub.category ? 'selected' : null }, c)));
      [name, qty, unit].forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
      list.append(h('div', { class: 'req-card pending-card' },
        h('div', { class: 'req-head' }, who(vm, sub.author), h('span', { class: 'muted' }, timeAgo(sub.created, t))),
        h('button', { class: 'link', onclick: () => on.locate(sub.furnitureId) }, '📍 ', sub.place),
        sub.note ? h('div', { class: 'muted small' }, '“', sub.note, '”') : null,
        h('div', { class: 'edit-grid' }, name, qty, unit, cat),
        vm.canReview ? h('div', { class: 'actions' },
          h('button', { class: 'btn small', onclick: () => on.approve(sub.id, { name: name.value, qty: qty.value, unit: unit.value, category: cat.value }) }, '✓ ', t('ap.approve')),
          h('button', { class: 'btn small ghost', onclick: () => on.reject(sub.id) }, '✕ ', t('ap.reject'))) : h('div', { class: 'muted small' }, t('ap.waiting'))));
    }
    const done = vm.submissions.filter((x) => x.state !== 'pending').slice(0, 6);
    if (done.length) {
      list.append(h('h3', null, t('ap.recent')));
      for (const sub of done) list.append(h('div', { class: `req-card done` }, h('b', null, sub.name), ' · ', sub.state === 'approved' ? t('ap.approvedBy', { name: on.playerName(sub.reviewer) }) : t('ap.rejectedBy', { name: on.playerName(sub.reviewer) })));
    }
    return [header('✅ ' + t('ap.title'), 'P'), h('p', { class: 'muted small' }, vm.canReview ? t('ap.introReviewer') : t('ap.introStudent')), list];
  }

  function convoTitle(id) { return id ? on.playerName(id) : t('msg.public'); }

  function drawChatList(vm) {
    if (!chatList) return;
    clear(chatList);
    const msgs = vm.messages.filter((m) => (chatWith ? m.to && (m.to === chatWith || m.from === chatWith) : !m.to));
    if (!msgs.length) chatList.append(h('div', { class: 'empty' }, chatWith ? t('msg.noneDm') : t('msg.none')));
    for (const m of msgs.slice(-80)) {
      const mine = vm.me && m.from === vm.me.id;
      chatList.append(h('div', { class: `msg ${mine ? 'mine' : ''}` },
        h('div', { class: 'msg-head' }, who(vm, m.from), h('span', { class: 'muted' }, timeAgo(m.at, t)),
          (mine || (vm.canModerate && !m.to)) ? h('button', { class: 'link del', title: t('msg.delete'), onclick: () => on.deleteMessage(m.id) }, '✕') : null),
        h('div', { class: 'msg-text' }, m.text)));
    }
    requestAnimationFrame(() => { chatList.scrollTop = chatList.scrollHeight; });
    on.readChat(chatWith);
  }

  function messages(vm) {
    if (chatWith && !vm.players[chatWith]) chatWith = null;
    tabsEl = h('div', { class: 'tabs' });
    drawTabs(vm);
    const people = h('select', { class: 'dm-pick', onchange: (e) => { if (e.target.value) { chatWith = e.target.value; on.readChat(chatWith); lastKey = ''; } } },
      h('option', { value: '' }, t('msg.newDm')),
      Object.values(vm.players).filter((p) => !vm.me || p.id !== vm.me.id).map((p) => h('option', { value: p.id }, p.name)));
    return messagesBody(vm, people);
  }

  function drawTabs(vm) {
    if (!tabsEl) return;
    clear(tabsEl).append(
      h('button', { class: `tab ${!chatWith ? 'on' : ''}`, onclick: () => { chatWith = null; on.readChat(null); lastKey = ''; } }, '# ', t('msg.public'), vm.unread.public && chatWith ? h('span', { class: 'count' }, vm.unread.public) : null),
      ...[...vm.conversations, ...(chatWith && !vm.conversations.some((c) => c.id === chatWith) ? [{ id: chatWith, unread: 0 }] : [])].map((c) => h('button', { class: `tab ${chatWith === c.id ? 'on' : ''}`, onclick: () => { chatWith = c.id; on.readChat(c.id); lastKey = ''; } }, '✉ ', on.playerName(c.id), c.unread && chatWith !== c.id ? h('span', { class: 'count' }, c.unread) : null)));
  }

  function messagesBody(vm, people) {
    chatList = h('div', { class: 'chat-list' });
    drawChatList(vm);
    const ta = h('textarea', { rows: '2', maxlength: '500', placeholder: chatWith ? t('msg.phDm', { name: on.playerName(chatWith) }) : t('msg.ph') });
    const sendIt = () => { if (ta.value.trim()) { on.sendMessage(ta.value, chatWith); ta.value = ''; } };
    ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendIt(); } if (e.key === 'Escape') ta.blur(); });
    on.readChat(chatWith);
    return [header('💬 ' + t('msg.title'), 'M'),
      h('div', { class: 'chat-top' }, tabsEl, people),
      h('p', { class: 'muted small' }, chatWith ? t('msg.privateNote') : t('msg.publicNote')),
      chatList,
      h('div', { class: 'form chat-form' }, ta, h('div', { class: 'row' }, h('button', { class: 'btn', onclick: sendIt }, t('msg.send')), h('span', { class: 'muted small' }, t('msg.enter'))))];
  }

  function news(vm) {
    const list = h('div', { class: 'list' });
    if (vm.canAnnounce) {
      const title = h('input', { type: 'text', maxlength: '80', placeholder: t('news.titlePh') });
      const body = h('textarea', { rows: '3', maxlength: '1000', placeholder: t('news.textPh') });
      const pin = h('input', { type: 'checkbox' });
      [title, body].forEach((i) => i.addEventListener('keydown', (e) => e.stopPropagation()));
      list.append(h('div', { class: 'form' }, title, body,
        h('div', { class: 'row' }, h('button', { class: 'btn', onclick: () => { if (title.value.trim() || body.value.trim()) { on.announce(title.value, body.value, pin.checked); title.value = ''; body.value = ''; title.blur(); body.blur(); } } }, t('news.post')),
          h('label', { class: 'small' }, pin, ' ', t('news.pin')))));
    }
    if (!vm.announcements.length) list.append(h('div', { class: 'empty' }, t('news.none')));
    for (const a of vm.announcements)
      list.append(h('div', { class: `req-card news-card ${a.pinned ? 'pinned' : ''} ${a.auto ? 'auto' : ''}` },
        h('div', { class: 'req-head' }, h('b', null, a.pinned ? '📌 ' : (a.auto ? '🏆 ' : '📣 '), a.title || ''), h('span', { class: 'muted' }, timeAgo(a.at, t))),
        a.text ? h('div', { class: 'req-text' }, a.text) : null,
        h('div', { class: 'muted small' }, a.auto || a.author === 'seed' ? t('news.fromLab') : t('news.by', { name: on.playerName(a.author) })),
        vm.canAnnounce ? h('div', { class: 'actions' },
          h('button', { class: 'btn small ghost', onclick: () => on.pin(a.id, !a.pinned) }, a.pinned ? t('news.unpin') : t('news.pinIt')),
          h('button', { class: 'btn small ghost', onclick: () => on.removeAnnouncement(a.id) }, t('req.delete'))) : null));

    // Opening hours
    const hoursTable = h('table', { class: 'info-table' }, vm.hours.map((r) => h('tr', null, h('th', null, r.label), h('td', null, r.value))));
    const hoursBox = h('div', { class: 'info-box' }, hoursTable);
    if (vm.canAnnounce) {
      const ta = h('textarea', { rows: String(Math.max(4, vm.hours.length + 1)), class: 'mono' });
      ta.value = vm.hours.map((r) => `${r.label} = ${r.value}`).join('\n');
      ta.addEventListener('keydown', (e) => e.stopPropagation());
      hoursBox.append(h('details', { class: 'more' }, h('summary', null, t('news.editHours')),
        h('p', { class: 'muted small' }, t('news.hoursHelp')), ta,
        h('button', { class: 'btn small', onclick: () => on.setHours(ta.value.split('\n').map((l) => { const [a, ...b] = l.split('='); return { label: a.trim(), value: b.join('=').trim() }; }).filter((r) => r.label)) }, t('news.save'))));
    }

    // Staff schedule
    const sc = vm.schedule;
    const grid = h('table', { class: 'info-table schedule' },
      h('tr', null, h('th', null, ''), sc.columns.map((c) => h('th', null, c))),
      sc.rows.map((r, ri) => h('tr', null, h('th', null, r.label), sc.columns.map((_, ci) => {
        const v = r.cells[ci] || '';
        if (!vm.canAnnounce) return h('td', { class: v ? 'filled' : '' }, v || '·');
        const inp = h('input', { type: 'text', value: v, maxlength: '40', 'data-r': String(ri), 'data-c': String(ci) });
        inp.addEventListener('keydown', (e) => e.stopPropagation());
        return h('td', null, inp);
      }))));
    const schedBox = h('div', { class: 'info-box' }, grid);
    if (vm.canAnnounce) schedBox.append(h('button', { class: 'btn small', onclick: () => {
      const rows = sc.rows.map((r, ri) => ({ label: r.label, cells: sc.columns.map((_, ci) => { const i = grid.querySelector(`input[data-r="${ri}"][data-c="${ci}"]`); return i ? i.value : ''; }) }));
      on.setSchedule({ columns: sc.columns, rows });
    } }, t('news.saveSchedule')));

    return [header('📣 ' + t('news.title'), 'N'), h('h3', null, t('news.announcements')), list,
      h('h3', null, t('news.hours')), hoursBox,
      h('h3', null, t('news.schedule')), schedBox];
  }

  function keys(vm) {
    const rows = [
      ['/', t('hud.searchShort')], ['A', t('hud.ask')], ['R', t('hud.restock')], ['M', t('msg.title')], ['N', t('news.title')],
      ['P', t('ap.title')], ['L', t('hud.lost')], ['T', t('hud.thanks')], ['G', t('hud.guide')], ['U', t('hud.undo')],
      ...(vm.canEditMap ? [['B', t('keys.edit')]] : []), ['E', t('keys.open')], ['← ↑ → ↓', t('keys.walk')], ['Esc', t('keys.close')], ['?', t('keys.this')],
    ];
    return [header('⌨ ' + t('keys.title'), '?'), h('table', { class: 'info-table keys' }, rows.map(([k, label]) => h('tr', null, h('td', null, kbd(k)), h('td', null, label))))];
  }

  const views = { requests, restock, lost, leaders, tutorial, approvals, messages, news, keys };

  return {
    get open() { return open; },
    show(name, a = null) { open = name; arg = a; lastKey = ''; if (name === 'messages') { if (a && a.with !== undefined) chatWith = a.with; arg = { ...(a || {}), focus: true }; } },
    hide() { open = null; arg = null; panel.classList.add('hidden'); },
    render(vm) {
      if (!open) { panel.classList.add('hidden'); return; }
      const key = JSON.stringify([open, arg, vm.rev, vm.me && vm.me.id, vm.myRoomTitle, vm.canRestock, chatWith]);
      if (key === lastKey) return;
      const focused = document.activeElement && panel.contains(document.activeElement) && /TEXTAREA|INPUT|SELECT/.test(document.activeElement.tagName);
      if (focused) { if (open === 'messages') { drawTabs(vm); drawChatList(vm); lastKey = key; } return; } // do not redraw under someone typing
      lastKey = key;
      clear(panel);
      panel.classList.remove('hidden');
      panel.dataset.view = open;
      panel.append(...[views[open](vm)].flat(Infinity).filter(Boolean));
      if ((open === 'requests' || open === 'messages') && arg && arg.focus) { const ta = panel.querySelector('textarea'); if (ta) { ta.focus(); arg.focus = false; } }
    },
  };
}
