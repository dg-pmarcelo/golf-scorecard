// History view: stats across completed rounds, the round list, and New round / Export / Import.
import { HOLES, fmtVs } from '../../domain/rules.js';
import { summary, completedStats } from '../../domain/stats.js';
import { toCsv } from '../../data/export.js';
import { newRound, toBackup, fromBackup } from '../../data/schema.js';
import { state, save, replaceAll } from '../../state.js';
import { el, svgEl, button, clear } from '../dom.js';
import { applyTheme } from '../theme.js';
import { go, refresh } from '../router.js';

const round1 = (n) => String(Math.round(n * 10) / 10);
const pct = (rate) => (rate === null ? '\u2013' : Math.round(100 * rate) + '%');

function trendChart(scores) {
  const n = scores.length;
  const lo = Math.min(...scores);
  const hi = Math.max(...scores);
  const span = hi - lo || 1;
  const pts = scores.map((v, i) => [10 + i * (280 / (n - 1)), 10 + (hi - v) * (50 / span)]);
  const svg = svgEl('svg', { viewBox: '0 0 300 70', role: 'img', 'aria-label': 'Score per completed round, oldest to newest' });
  svg.appendChild(svgEl('polyline', { points: pts.map((p) => p.join(',')).join(' '), fill: 'none', stroke: 'currentColor', 'stroke-width': '2' }));
  for (const [cx, cy] of pts) svg.appendChild(svgEl('circle', { cx, cy, r: '3', fill: 'currentColor' }));
  return [svg, el('div', { className: 'note', textContent: 'Score per completed round (best ' + lo + ', worst ' + hi + ').' })];
}

function renderStats() {
  const box = document.getElementById('stats');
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
    ['Fairways', pct(st.fairwayRate)],
    ['Scoring Zone', pct(st.scoringZoneRate)],
    ['Convert', pct(st.convertRate)]
  ];
  box.appendChild(el('div', { className: 'grid' }, cells.map(([label, value]) => el('div', {}, [label, el('b', { textContent: String(value) })]))));
  if (st.rounds >= 2) box.append(...trendChart(st.scores));
}

function roundDetail(s) {
  if (!s.played) return 'No scores yet';
  return (
    (s.played < HOLES ? 'Through ' + s.played + ' \u00b7 ' : '') +
    'Score ' + s.score + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '') +
    ' \u00b7 Putts ' + s.putts +
    ' \u00b7 FW ' + s.fairways + '/' + s.fairwayChances +
    ' \u00b7 Zone ' + s.scoringZone +
    ' \u00b7 Convert ' + s.convert
  );
}

function deleteRound(r) {
  if (!confirm('Delete this round?')) return;
  const d = state.data;
  d.rounds = d.rounds.filter((x) => x.id !== r.id);
  if (!d.rounds.length) d.rounds.push(newRound());
  if (r.id === d.currentRoundId) d.currentRoundId = d.rounds[d.rounds.length - 1].id;
  save();
  refresh();
}

function roundItem(r) {
  const isOpen = r.id === state.data.currentRoundId;
  const open = () => {
    state.data.currentRoundId = r.id;
    save();
    go('hole');
  };
  return el('li', {}, [
    el('div', { className: 'info' }, [
      r.date + ' \u2013 ' + (r.name || 'Untitled') + (isOpen ? ' \u2022 open' : ''),
      el('small', { textContent: roundDetail(summary(r)) })
    ]),
    button(isOpen ? 'Resume' : 'Open', open, { className: 'tool' }),
    button('Delete', () => deleteRound(r), { className: 'tool' })
  ]);
}

export function renderHistory() {
  renderStats();
  document.getElementById('historyList').replaceChildren(...state.data.rounds.slice().reverse().map(roundItem));
}

// ---------- actions in the History header ----------
function download(text, type, ext) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: 'golf-scorecard-' + new Date().toISOString().slice(0, 10) + '.' + ext });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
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
  replaceAll(backup.data, backup.settings);
  applyTheme(state.settings.theme);
  refresh();
}

/** Wire up the static buttons in the History header (call once at startup). */
export function bindHistoryActions() {
  const $ = (id) => document.getElementById(id);
  const menu = $('exportMenu');

  $('newRound').addEventListener('click', () => {
    const r = newRound();
    state.data.rounds.push(r);
    state.data.currentRoundId = r.id;
    save();
    go('hole');
  });

  $('export').addEventListener('click', () => (menu.hidden = !menu.hidden));
  $('exportCancel').addEventListener('click', () => (menu.hidden = true));
  $('exportCsv').addEventListener('click', () => {
    // BOM so Excel reads the file as UTF-8.
    download('\ufeff' + toCsv(state.data.rounds), 'text/csv;charset=utf-8', 'csv');
    menu.hidden = true;
  });
  $('exportJson').addEventListener('click', () => {
    download(JSON.stringify(toBackup(state.data, state.settings), null, 2), 'application/json', 'json');
    menu.hidden = true;
  });

  const file = $('importFile');
  $('import').addEventListener('click', () => file.click());
  file.addEventListener('change', () => {
    const f = file.files[0];
    if (!f) return;
    f.text().then(importBackup);
    file.value = '';
  });
}
