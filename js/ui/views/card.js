// Card view: the full 18-hole scorecard as Front 9 / Back 9 tables plus a totals box.
import { HOLES, ROWS, rowById, nextMark, fmtVs, scoringZoneTarget } from '../../domain/rules.js';
import { total, summary, fairwayHoles } from '../../domain/stats.js';
import { save, currentRound, setCurrentHole } from '../../state.js';
import { el, button, clear } from '../dom.js';
import { go } from '../router.js';

// How each mark shows. Fairway misses are arrows for the side missed (short = down).
const SYMBOL = { hit: '\u2713', pass: '\u2713', fail: '\u2717', left: '\u2190', right: '\u2192', short: '\u2193' };

const sumId = (row, from) => `sum-${row.id}-${from}`;

function paintMark(btn, row, hole) {
  const v = hole[row.id];
  btn.className = 'mark' + (v ? ' ' + v : '');
  btn.textContent = v ? SYMBOL[v] : '';
  if (!v && row.id === 'scoringZone') {
    const t = scoringZoneTarget(hole.par);
    if (t !== null) btn.appendChild(el('span', { className: 'hint', textContent: String(t) }));
  }
}

/** Parse a typed cell. Blank is null; a 0 score is treated as blank (putts may be 0). */
function parseCell(row, text) {
  const n = parseInt(text, 10);
  if (Number.isNaN(n)) return null;
  return n === 0 && row.id !== 'putts' ? null : n;
}

function numberCell(row, hole, label) {
  const input = el('input', { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 2, value: hole[row.id] ?? '', 'aria-label': label });
  input.addEventListener('input', () => {
    input.value = input.value.replace(/\D/g, '');
    hole[row.id] = parseCell(row, input.value);
    save();
    refreshDerived();
  });
  return el('td', {}, [input]);
}

function markCell(row, hole, h, label) {
  const btn = button(
    '',
    () => {
      hole[row.id] = nextMark(row, hole[row.id]);
      save();
      paintMark(btn, row, hole);
      refreshDerived();
    },
    { 'aria-label': label, 'data-row': row.id, 'data-hole': String(h) }
  );
  paintMark(btn, row, hole);
  return el('td', {}, [btn]);
}

function buildNine(round, from, title) {
  const holeNumbers = [];
  for (let n = from; n < from + 9; n++) {
    const th = el('th', { className: 'hn', textContent: String(n + 1) });
    th.addEventListener('click', () => {
      setCurrentHole(n);
      go('hole');
    });
    holeNumbers.push(th);
  }
  const head = el('tr', {}, [el('th', { className: 'label' }), ...holeNumbers, el('th', { textContent: title })]);

  const rows = ROWS.map((row) => {
    const cells = [];
    for (let h = from; h < from + 9; h++) {
      const label = row.label + ' hole ' + (h + 1);
      cells.push(row.type === 'num' ? numberCell(row, round.holes[h], label) : markCell(row, round.holes[h], h, label));
    }
    return el('tr', {}, [
      el('th', { className: 'label', textContent: row.label }),
      ...cells,
      el('td', { className: 'sum', id: sumId(row, from), textContent: String(total(round, row, from, from + 9)) })
    ]);
  });

  return el('div', { className: 'wrap' }, [el('table', {}, [el('thead', {}, [head]), el('tbody', {}, rows)])]);
}

/** Update subtotals, Scoring Zone hints and totals in place, so typing keeps focus. */
function refreshDerived() {
  const round = currentRound();
  for (const row of ROWS) {
    for (const from of [0, 9]) document.getElementById(sumId(row, from)).textContent = String(total(round, row, from, from + 9));
  }
  const sz = rowById('scoringZone');
  for (const btn of document.querySelectorAll('button.mark[data-row="scoringZone"]')) paintMark(btn, sz, round.holes[Number(btn.dataset.hole)]);
  renderTotals(round);
}

function renderTotals(round) {
  const s = summary(round);
  const fw = fairwayHoles(round);
  const t = (id) => total(round, rowById(id));
  const rows = [
    ['Par', t('par')],
    ['Score', t('score') + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '')],
    ['Fairways', t('fairway') + (fw ? ' / ' + fw : '')],
    ['Putts', t('putts')],
    ['Scoring Zone', t('scoringZone') + ' / ' + HOLES],
    ['Convert', t('convert') + ' / ' + HOLES]
  ];
  const box = document.getElementById('totals');
  box.replaceChildren(...rows.map(([label, value]) => el('div', {}, [label, el('b', { textContent: String(value) })])));
}

export function renderCard() {
  const round = currentRound();
  const name = document.querySelector('#view-card input.name');
  name.value = round.name;
  name.oninput = () => {
    currentRound().name = name.value;
    save();
  };
  const card = document.getElementById('cardBody');
  clear(card);
  card.append(
    el('h2', { textContent: 'Front 9' }),
    buildNine(round, 0, 'Out'),
    el('h2', { textContent: 'Back 9' }),
    buildNine(round, 9, 'In')
  );
  renderTotals(round);
}
