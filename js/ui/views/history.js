// History view: stats across completed rounds, the round list, and New round / Export / Import.
import { HOLES, fmtVs } from '../../domain/rules.js';
import { summary, completedStats } from '../../domain/stats.js';
import { toCsv } from '../../data/export.js';
import { toBackup, fromBackup } from '../../data/schema.js';
import { state, actions } from '../../state.js';
import { el, svgEl, button, clear, byId } from '../dom.js';
import { go } from '../router.js';
import { saveFile, fileDate } from '../share.js';
import { backupReminder } from '../../domain/backup.js';

const round1 = (n) => String(Math.round(n * 10) / 10);
const pct = (rate) => (rate === null ? '\u2013' : Math.round(100 * rate) + '%');

function trendChart(scores) {
  const n = scores.length;
  const lo = Math.min(...scores);
  const hi = Math.max(...scores);
  const span = hi - lo || 1;
  const pts = scores.map((v, i) => [10 + i * (280 / (n - 1)), 10 + (hi - v) * (50 / span)]);
  const svg = svgEl('svg', {
    viewBox: '0 0 300 70',
    role: 'img',
    'aria-label': 'Score per completed round, oldest to newest'
  });
  svg.appendChild(
    svgEl('polyline', {
      points: pts.map((p) => p.join(',')).join(' '),
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2'
    })
  );
  for (const [cx, cy] of pts) svg.appendChild(svgEl('circle', { cx, cy, r: '3', fill: 'currentColor' }));
  return [
    svg,
    el('div', { className: 'note', textContent: 'Score per completed round (best ' + lo + ', worst ' + hi + ').' })
  ];
}

function renderStats() {
  const box = byId('historyStats');
  clear(box);
  const st = completedStats(state.data.rounds);
  if (!st) {
    box.appendChild(el('div', { className: 'note', textContent: 'Stats appear once a round has all 18 scores.' }));
    return;
  }
  const cells = [
    ['Rounds', st.rounds],
    ['Avg score', round1(st.avgScore) + (st.avgVs === null ? '' : ' (' + fmtVs(Math.round(st.avgVs * 10) / 10) + ')')],
    ['Avg putts', round1(st.avgPutts)],
    ['Avg shanks', round1(st.avgShanks)],
    ['Fairways', pct(st.fairwayRate)],
    ['Scoring Zone', pct(st.scoringZoneRate)],
    ['Convert', pct(st.convertRate)]
  ];
  box.appendChild(
    el(
      'div',
      { className: 'grid' },
      cells.map(([label, value]) => el('div', {}, [label, el('b', { textContent: String(value) })]))
    )
  );
  if (st.rounds >= 2) box.append(...trendChart(st.scores));
}

function roundDetail(s) {
  if (!s.played) return 'No scores yet';
  return [
    ...(s.played < HOLES ? ['Through ' + s.played] : []),
    'Score ' + s.score + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : ''),
    'Putts ' + s.putts,
    'FW ' + s.fairways + '/' + s.fairwayChances,
    'Zone ' + s.scoringZone,
    'Convert ' + s.convert,
    'Shanks ' + s.shanks
  ].join(' \u00b7 ');
}

function roundItem(r) {
  const isOpen = r.id === state.data.currentRoundId;
  const open = () => {
    actions.openRound(r.id, { render: false });
    go('hole');
  };
  return el('li', {}, [
    el('div', { className: 'info' }, [
      r.date + ' \u2013 ' + (r.name || 'Untitled') + (isOpen ? ' \u2022 open' : ''),
      el('small', { textContent: roundDetail(summary(r)) })
    ]),
    button(isOpen ? 'Resume' : 'Open', open, { className: 'tool' }),
    button('Delete', () => confirm('Delete this round?') && actions.deleteRound(r.id), { className: 'tool' })
  ]);
}

export function renderHistory() {
  renderReminder();
  renderStats();
  byId('historyList').replaceChildren(...state.data.rounds.slice().reverse().map(roundItem));
}

// ---------- actions in the History header ----------
const backupName = (ext) => `golf-scorecard-${fileDate()}.${ext}`;

/** Save a JSON backup (share sheet on iPhone). Returns true unless the golfer cancelled. */
async function backUp() {
  const result = await saveFile(JSON.stringify(toBackup(state), null, 2), backupName('json'), 'application/json');
  if (result === 'cancelled') return false;
  actions.markBackedUp();
  return true;
}

function renderReminder() {
  const box = byId('backupReminder');
  const due = backupReminder(state.data, state.settings.lastBackup);
  box.hidden = !due;
  if (!due) return box.replaceChildren();
  const when = due.never
    ? "You haven't backed up yet."
    : `Last backup was ${due.days} days ago, and you've played since.`;
  box.replaceChildren(
    el('span', { textContent: when + ' Your rounds are only on this phone.' }),
    button('Back up now', () => backUp(), { className: 'tool primary' })
  );
}

function importBackup(text) {
  let backup;
  try {
    backup = fromBackup(text);
  } catch {
    alert('That file is not a valid scorecard backup.');
    return;
  }
  if (!confirm('Replace all current data with the imported file?')) return;
  actions.replaceAll(backup.data, backup.settings, backup.courses);
}

/** Wire up the static buttons in the History header (call once at startup). */
export function bindHistoryActions() {
  const $ = byId;
  const menu = $('exportMenu');

  $('newRound').addEventListener('click', () => {
    actions.startNewRound({ render: false });
    go('hole');
  });

  $('export').addEventListener('click', () => (menu.hidden = !menu.hidden));
  $('exportCancel').addEventListener('click', () => (menu.hidden = true));
  $('exportCsv').addEventListener('click', async () => {
    menu.hidden = true;
    // BOM so Excel reads the file as UTF-8.
    await saveFile('\ufeff' + toCsv(state.data.rounds), backupName('csv'), 'text/csv;charset=utf-8');
  });
  $('exportJson').addEventListener('click', async () => {
    menu.hidden = true;
    await backUp();
  });

  const file = byId('importFile', HTMLInputElement);
  $('import').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    if (!f) return;
    f.text().then(importBackup);
    file.value = '';
  });
}
