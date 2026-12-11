// Card view: the full 18-hole scorecard as Front 9 / Back 9 tables plus a totals box.
import { HOLES, ROWS, rowById, nextMark, fmtVs, scoringZoneTarget } from '../../domain/rules.js';
import { total, summary, fairwayHoles } from '../../domain/stats.js';
import { state, actions, currentRound } from '../../state.js';
import { el, button, clear, byId } from '../dom.js';
import { go } from '../router.js';
import { renderCourseHints } from './course-search.js';

// How each mark shows. Fairway misses are arrows for the side missed (short = down).
const SYMBOL = { hit: '\u2713', pass: '\u2713', fail: '\u2717', left: '\u2190', right: '\u2192', short: '\u2193' };

const sumId = (row, from) => `sum-${row.id}-${from}`;

/** Rows to show: Beer and Soju only when the Drinks setting is on. */
const visibleRows = () => ROWS.filter((r) => !r.drink || state.settings.showDrinks);

function paintMark(btn, row, hole) {
  const v = hole[row.id];
  btn.className = 'mark' + (v ? ' ' + v : '');
  btn.textContent = v ? SYMBOL[v] : '';
  if (!v && row.id === 'scoringZone') {
    const t = scoringZoneTarget(hole.par);
    if (t !== null) btn.appendChild(el('span', { className: 'hint', textContent: String(t) }));
  }
}

/** Parse a typed cell. Blank is null; 0 counts as blank unless the row allows it (shanks, putts). */
function parseCell(row, text) {
  const n = parseInt(text, 10);
  if (Number.isNaN(n)) return null;
  return n === 0 && !row.zeroOk ? null : n;
}

function numberCell(row, h, hole, label) {
  const input = el('input', {
    type: 'text',
    inputMode: 'numeric',
    pattern: '[0-9]*',
    maxLength: 2,
    value: hole[row.id] ?? '',
    'aria-label': label
  });
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '');
    // Save without re-rendering so the field keeps focus (and the iPhone keyboard stays up).
    actions.setHoleField(h, row.id, parseCell(row, input.value), { render: false });
    refreshDerived();
  });
  return el('td', {}, [input]);
}

function markCell(row, hole, h, label) {
  const btn = button('', () => actions.setHoleField(h, row.id, nextMark(row, hole[row.id])), {
    'aria-label': label,
    'data-row': row.id,
    'data-hole': String(h)
  });
  paintMark(btn, row, hole);
  return el('td', {}, [btn]);
}

function buildNine(round, from, title) {
  const holeNumbers = [];
  for (let n = from; n < from + 9; n++) {
    const th = el('th', { className: 'hn', textContent: String(n + 1) });
    th.addEventListener('click', () => {
      actions.setCurrentHole(n, { render: false });
      go('hole');
    });
    holeNumbers.push(th);
  }
  const head = el('tr', {}, [el('th', { className: 'label' }), ...holeNumbers, el('th', { textContent: title })]);

  const rows = visibleRows().map((row) => {
    const cells = [];
    for (let h = from; h < from + 9; h++) {
      const label = row.label + ' hole ' + (h + 1);
      cells.push(
        row.type === 'num' ? numberCell(row, h, round.holes[h], label) : markCell(row, round.holes[h], h, label)
      );
    }
    return el('tr', {}, [
      el('th', { className: 'label', textContent: row.label }),
      ...cells,
      el('td', { className: 'sum', id: sumId(row, from), textContent: String(total(round, row, from, from + 9)) })
    ]);
  });

  return el('div', { className: 'wrap' }, [el('table', {}, [el('thead', {}, [head]), el('tbody', {}, rows)])]);
}

/** After typing in a number cell: update subtotals, Scoring Zone hints and totals in place. */
function refreshDerived() {
  const round = currentRound();
  for (const row of visibleRows()) {
    for (const from of [0, 9]) byId(sumId(row, from)).textContent = String(total(round, row, from, from + 9));
  }
  const sz = rowById('scoringZone');
  for (const btn of document.querySelectorAll('#cardBody button.mark[data-row="scoringZone"]')) {
    if (btn instanceof HTMLButtonElement) paintMark(btn, sz, round.holes[Number(btn.dataset.hole)]);
  }
  renderTotals(round);
  renderCourseHints();
}

function renderTotals(round) {
  const s = summary(round);
  const fw = fairwayHoles(round);
  const t = (id) => total(round, rowById(id));
  /** @type {Array<[string, string | number]>} */
  const rows = [
    ['Par', t('par')],
    ['Score', t('score') + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '')],
    ['Fairways', t('fairway') + (fw ? ' / ' + fw : '')],
    ['Shanks', t('shanks')],
    ['Putts', t('putts')],
    ['Scoring Zone', t('scoringZone') + ' / ' + HOLES],
    ['Convert', t('convert') + ' / ' + HOLES]
  ];
  if (state.settings.showDrinks) rows.push(['Beer', t('beers')], ['Soju', t('soju')]);
  const box = byId('totals');
  box.replaceChildren(...rows.map(([label, value]) => el('div', {}, [label, el('b', { textContent: String(value) })])));
}

export function renderCard() {
  const round = currentRound();
  const name = byId('roundName', HTMLInputElement);
  name.value = round.name;
  name.oninput = () => {
    actions.setRoundName(name.value);
    renderCourseHints(); // the "copy pars" offer depends on the name
  };
  const card = byId('cardBody');
  clear(card);
  card.append(
    el('h2', { textContent: 'Front 9' }),
    buildNine(round, 0, 'Out'),
    el('h2', { textContent: 'Back 9' }),
    buildNine(round, 9, 'In')
  );
  renderTotals(round);
  renderCourseHints();
}
