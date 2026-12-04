// Item panel view system: shows what a furniture piece holds, slot by slot,
// with each item's stock, status, tutorial and data sheet, and the actions a player may take.
import { h, clear, timeAgo, statusClass } from '../dom.js';

export function createItemPanel(root, t, on) {
  const panel = h('aside', { class: 'panel item-panel hidden' });
  root.append(panel);
  let lastKey = '';
  const flashed = new Map(); // stockId -> time it last changed

  return {
    flash(stockIds) { const now = Date.now(); for (const id of stockIds) flashed.set(id, now); lastKey = ''; },
    render(vm) {
      const sel = vm.selected;
      if (!sel) { panel.classList.add('hidden'); lastKey = ''; return; }
      const key = JSON.stringify([sel.furniture.id, vm.rev, vm.me && vm.me.role, vm.canRestock]);
      if (key === lastKey) return;
      lastKey = key;
      panel.classList.remove('hidden');
      clear(panel);
      const f = sel.furniture;
      panel.append(
        h('header', null,
          h('div', null, h('h2', null, sel.label), h('div', { class: 'sub' }, sel.roomTitle)),
          h('button', { class: 'close', title: t('ui.close'), onclick: () => on.close() }, '×')));

      if (sel.decor) { panel.append(h('p', { class: 'muted' }, t('panel.decor'))); return; }

      const body = h('div', { class: 'panel-body' });
      panel.append(body);
      for (const slot of sel.slots) {
        const group = h('section', { class: 'slot' }, h('h3', null, slot.label));
        if (!slot.entries.length) group.append(h('div', { class: 'empty' }, t('panel.emptySlot')));
        for (const { stock, item } of slot.entries) {
          const recent = flashed.has(stock.id) && Date.now() - flashed.get(stock.id) < 4000;
          const statusSel = h('select', { class: 'status-select', title: t('panel.statusTitle'), onchange: (e) => on.setStatus(stock.id, e.target.value) },
            vm.statuses.map((s) => h('option', { value: s, selected: s === stock.status ? 'selected' : null }, t('status.' + s))));
          const moveSel = h('select', { class: 'move-select', title: t('panel.moveTitle'), onchange: (e) => { if (e.target.value) on.moveStock(stock.id, e.target.value); } },
            h('option', { value: '' }, t('panel.moveTo')),
            sel.moveTargets.map((g) => h('optgroup', { label: g.label }, g.slots.filter((s) => s.id !== slot.id).map((s) => h('option', { value: s.id }, s.label)))));
          const qtyIn = h('input', { type: 'number', min: '1', max: '999', value: '1', class: 'qty-in', title: t('panel.restockQty') });
          const card = h('div', { class: `item-card ${recent ? 'flash' : ''}` },
            h('div', { class: 'item-top' },
              h('div', { class: 'item-name' }, item ? item.name : stock.item),
              h('div', { class: 'qty' }, h('b', null, stock.qty), ' ', item ? item.unit : ''),
              h('span', { class: `chip ${statusClass(stock.status)}` }, t('status.' + stock.status))),
            h('div', { class: 'meta' }, t('panel.updated', { when: timeAgo(stock.updated, t), who: on.playerName(stock.by) })),
            h('div', { class: 'actions' },
              statusSel, moveSel,
              vm.canRestock ? h('span', { class: 'restock' }, qtyIn, h('button', { class: 'btn small', onclick: () => on.restock(stock.id, qtyIn.value) }, t('panel.restock'))) : null,
              item && item.tutorial ? h('button', { class: 'btn small ghost', onclick: () => on.tutorial(item.tutorial) }, '📘 ', t('panel.tutorial')) : null,
              item && item.datasheet ? h('a', { class: 'btn small ghost', href: item.datasheet, target: '_blank', rel: 'noopener' }, '📄 ', t('panel.datasheet')) : null,
              h('button', { class: 'btn small ghost', onclick: () => on.askHelp(item, f) }, '🙋 ', t('panel.ask'))));
          group.append(card);
        }
        body.append(group);
      }
      if (sel.requests.length) {
        const rq = h('section', { class: 'slot requests-here' }, h('h3', null, t('panel.requestsHere')));
        for (const r of sel.requests) rq.append(h('div', { class: 'mini-req', onclick: () => on.openRequests() }, '❗ ', r.text));
        body.append(rq);
      }
      if (!vm.canRestock) body.append(h('p', { class: 'muted small' }, t('panel.restockNote')));
    },
  };
}
