// Item panel view system: what one shelf, rack or bench holds.
// v2: each item shows name, how many, and its status in plain words. The common actions are
// one tap ("Running low", "Can't find it", "Broken", "It's fine now"); restock appears only for
// roles that may restock; moving and asking are folded under one "Moved it, or need help?" line.
import { h, clear, timeAgo, statusClass } from '../dom.js';

export function createItemPanel(root, t, on) {
  const panel = h('aside', { class: 'panel item-panel hidden' });
  root.append(panel);
  let lastKey = '';
  let lastFurniture = null;
  let focusItem = null; // item id to point at when the panel opens from a search
  const flashed = new Map(); // stockId -> time it last changed

  function reportButtons(stock) {
    const opts = [['running low', '📉', t('panel.low')], ['missing', '❓', t('panel.missing')], ['broken', '⚠', t('panel.broken')]];
    const row = h('div', { class: 'report' }, h('span', { class: 'muted small' }, t('panel.report')));
    for (const [status, icon, label] of opts) {
      const on_ = stock.status === status;
      row.append(h('button', { class: `pill ${on_ ? 'on ' + statusClass(status) : ''}`, disabled: on_ ? 'disabled' : null, onclick: () => on.setStatus(stock.id, status) }, icon, ' ', label));
    }
    if (stock.status !== 'available' && stock.status !== 'in use')
      row.append(h('button', { class: 'pill ok', onclick: () => on.setStatus(stock.id, 'available') }, '✓ ', t('panel.fine')));
    else row.append(h('button', { class: 'pill ok', title: t('rs.checkupNote', { days: 30 }), onclick: () => on.confirm(stock.id) }, '✓ ', t('panel.stillHere')));
    return row;
  }

  let addingSlot = null; // slot id whose "Add an item" form is open

  function addForm(vm, slot) {
    const name = h('input', { type: 'text', maxlength: '60', placeholder: t('add.namePh') });
    const qty = h('input', { type: 'number', min: '0', max: '1000', value: '1', class: 'qty-in' });
    const unit = h('input', { type: 'text', maxlength: '20', placeholder: t('add.unitPh'), class: 'unit-in' });
    const cat = h('select', null, vm.categories.map((c) => h('option', { value: c }, c)));
    const note = h('input', { type: 'text', maxlength: '200', placeholder: t('add.notePh') });
    const submit = () => { if (!name.value.trim()) { name.focus(); return; } on.submitItem({ slotId: slot.id, name: name.value, qty: qty.value, unit: unit.value, category: cat.value, note: note.value }); addingSlot = null; lastKey = ''; };
    [name, qty, unit, note].forEach((i) => i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') submit(); if (e.key === 'Escape') { addingSlot = null; lastKey = ''; i.blur(); } }));
    setTimeout(() => name.focus(), 30);
    return h('div', { class: 'add-form' },
      h('div', { class: 'edit-grid' }, name, qty, unit, cat), note,
      h('div', { class: 'row' }, h('button', { class: 'btn small', onclick: submit }, t('add.submit')),
        h('button', { class: 'btn small ghost', onclick: () => { addingSlot = null; lastKey = ''; } }, t('add.cancel')),
        h('span', { class: 'muted small' }, vm.canReview ? t('add.noteReviewer') : t('add.noteStudent'))));
  }

  return {
    flash(stockIds) { const now = Date.now(); for (const id of stockIds) flashed.set(id, now); lastKey = ''; },
    focus(itemId) { focusItem = itemId; lastKey = ''; },
    render(vm) {
      const sel = vm.selected;
      if (!sel) { panel.classList.add('hidden'); lastKey = ''; focusItem = null; addingSlot = null; return; }
      const key = JSON.stringify([sel.furniture.id, vm.rev, vm.me && vm.me.role, vm.canRestock, focusItem, addingSlot]);
      if (key === lastKey) return;
      const typing = document.activeElement && panel.contains(document.activeElement) && /INPUT|SELECT/.test(document.activeElement.tagName);
      if (typing && lastFurniture === sel.furniture.id) return; // do not redraw under someone typing
      lastFurniture = sel.furniture.id;
      lastKey = key;
      panel.classList.remove('hidden');
      clear(panel);
      const f = sel.furniture;
      panel.append(
        h('header', null,
          h('div', null, h('h2', null, sel.label), h('div', { class: 'sub' }, sel.roomTitle)),
          h('button', { class: 'close', title: t('ui.close') + ' (Esc)', onclick: () => on.close() }, '×', h('span', { class: 'esc' }, 'Esc'))));

      if (sel.decor) { panel.append(h('p', { class: 'muted' }, t('panel.decor'))); return; }

      const body = h('div', { class: 'panel-body' });
      panel.append(body);
      let focusEl = null;
      for (const slot of sel.slots) {
        const group = h('section', { class: 'slot' }, h('h3', null, slot.label));
        if (!slot.entries.length && !slot.pending.length) group.append(h('div', { class: 'empty' }, t('panel.emptySlot')));
        for (const { stock, item } of slot.entries) {
          const recent = flashed.has(stock.id) && Date.now() - flashed.get(stock.id) < 4000;
          const isFocus = focusItem && stock.item === focusItem;
          const qtyIn = h('input', { type: 'number', min: '1', max: '999', value: '5', class: 'qty-in', title: t('panel.restock') });
          const moveSel = h('select', { class: 'move-select', onchange: (e) => { if (e.target.value) on.moveStock(stock.id, e.target.value); } },
            h('option', { value: '' }, t('panel.moveTo')),
            sel.moveTargets.map((g) => h('optgroup', { label: g.label }, g.slots.filter((s) => s.id !== slot.id).map((s) => h('option', { value: s.id }, s.label)))));
          const card = h('div', { class: `item-card ${statusClass(stock.status)} ${recent ? 'flash' : ''} ${isFocus ? 'focus' : ''}` },
            h('div', { class: 'item-top' },
              h('div', { class: 'item-name' }, item ? item.name : stock.item),
              h('div', { class: 'qty' }, h('b', null, stock.qty), ' ', item ? item.unit : ''),
              h('span', { class: `chip ${statusClass(stock.status)}` }, t('status.' + stock.status))),
            h('div', { class: 'meta' }, t('panel.checked', { when: timeAgo(stock.updated, t), who: on.playerName(stock.by) }),
              (Date.now() - Date.parse(stock.updated)) / 86400000 > vm.checkupDays ? h('span', { class: 'chip stale' }, '⏰ ', t('panel.stale', { days: Math.floor((Date.now() - Date.parse(stock.updated)) / 86400000) })) : null,
              item && item.tutorial ? h('button', { class: 'link', onclick: () => on.tutorial(item.tutorial) }, '📘 ', t('panel.tutorial')) : null,
              item && item.datasheet ? h('a', { class: 'link', href: item.datasheet, target: '_blank', rel: 'noopener' }, '📄 ', t('panel.datasheet')) : null),
            reportButtons(stock),
            vm.canRestock ? h('div', { class: 'restock-row' },
              h('span', { class: 'role-tag', style: { background: vm.myRole.colour, color: vm.myRole.textColour } }, vm.myRole.tag), ' ',
              h('b', null, t('panel.restock')), qtyIn,
              h('button', { class: 'btn small', onclick: () => on.restock(stock.id, qtyIn.value) }, '+ ', t('panel.restockAdd'))) : null,
            h('details', { class: 'more' },
              h('summary', null, t('panel.more')),
              h('div', { class: 'actions' }, moveSel,
                h('button', { class: 'btn small ghost', onclick: () => on.askHelp(item, f) }, '🙋 ', t('panel.ask')))));
          if (isFocus && !focusEl) focusEl = card;
          group.append(card);
        }
        for (const sub of slot.pending) {
          const mine = vm.me && sub.author === vm.me.id;
          group.append(h('div', { class: 'item-card pending' },
            h('div', { class: 'item-top' }, h('div', { class: 'item-name' }, sub.name), h('div', { class: 'qty' }, h('b', null, sub.qty), ' ', sub.unit), h('span', { class: 'chip st-pending' }, t('add.pending'))),
            h('div', { class: 'meta' }, t('add.by', { name: on.playerName(sub.author) })),
            h('div', { class: 'actions' },
              vm.canReview ? h('button', { class: 'btn small', onclick: () => on.approve(sub.id) }, '✓ ', t('ap.approve')) : null,
              vm.canReview ? h('button', { class: 'btn small ghost', onclick: () => on.reject(sub.id) }, '✕ ', t('ap.reject')) : null,
              mine && !vm.canReview ? h('button', { class: 'btn small ghost', onclick: () => on.withdraw(sub.id) }, t('add.withdraw')) : null)));
        }
        group.append(addingSlot === slot.id ? addForm(vm, slot) : h('button', { class: 'add-btn', onclick: () => { addingSlot = slot.id; lastKey = ''; } }, '+ ', t('add.button')));
        body.append(group);
      }
      if (sel.requests.length) {
        const rq = h('section', { class: 'slot requests-here' }, h('h3', null, t('panel.requestsHere')));
        for (const r of sel.requests) rq.append(h('div', { class: 'mini-req', onclick: () => on.openRequests() }, '🙋 ', r.text));
        body.append(rq);
      }
      body.append(h('div', { class: 'panel-foot' },
        h('button', { class: 'btn small ghost', onclick: () => on.walk(f.id) }, '🚶 ', t('panel.walk')),
        !vm.canRestock ? h('p', { class: 'muted small' }, t('panel.studentNote')) : null));
      if (focusEl) requestAnimationFrame(() => focusEl.scrollIntoView({ block: 'center', behavior: 'smooth' }));
    },
  };
}
