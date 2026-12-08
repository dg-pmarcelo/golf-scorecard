import { HOLES, ROWS, rowById, nextMark, fmtVs, showsFairwayRow, scoringZoneTarget, vsPar } from './js/domain/rules.js';
import { total, summary, fairwayHoles, completedStats } from './js/domain/stats.js';
import { toCsv } from './js/data/export.js';
import { newRound, toBackup, fromBackup } from './js/data/schema.js';
import { createStore, requestPersistence } from './js/data/store.js';

// ---------- state ----------
const store = createStore();
let data = store.loadData();
let settings = store.loadSettings();
requestPersistence();

let view = 'hole';
let autoTimer = null;

const save = () => store.saveData(data);
const saveSettings = () => store.saveSettings(settings);
const current = () => data.rounds.find((r) => r.id === data.currentRoundId) || data.rounds[0];

// How each mark shows. Fairway misses are arrows for the side missed (short = down).
const SYMBOL = { hit: '\u2713', pass: '\u2713', fail: '\u2717', left: '\u2190', right: '\u2192', short: '\u2193' };
const BAD = new Set(['fail', 'left', 'right', 'short']);

// ---------- theme ----------
// 'system' follows the OS; 'light'/'dark' force it. Also tints the browser/status bar.
const THEME_COLORS = { light: '#14532d', dark: '#0b1210' };
function applyTheme() {
  const t = settings.theme;
  if (t === 'system') document.documentElement.removeAttribute('data-theme');
  else document.documentElement.setAttribute('data-theme', t);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const scheme = /dark/.test(m.getAttribute('media') || '') ? 'dark' : 'light';
    m.setAttribute('content', THEME_COLORS[t === 'system' ? scheme : t]);
  });
}
applyTheme();

// ---------- DOM helper ----------
function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('aria-') || k.startsWith('data-')) e.setAttribute(k, v);
    else e[k] = v;
  }
  for (const c of children) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
}

// ---------- feedback: haptics and screen wake lock ----------
const buzz = () => navigator.vibrate?.(10);

let wakeLock = null;
let wakePending = false;
function wake() {
  if (!navigator.wakeLock || wakeLock || wakePending) return;
  wakePending = true;
  navigator.wakeLock
    .request('screen')
    .then((l) => {
      wakeLock = l;
      l.addEventListener('release', () => (wakeLock = null));
    })
    .catch(() => {})
    .finally(() => (wakePending = false));
}
document.addEventListener('pointerdown', wake);
document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && wake());

// ---------- navigation ----------
const VIEWS = ['hole', 'card', 'history', 'settings'];
function go(v) {
  clearTimeout(autoTimer);
  if (location.hash === '#' + v) route();
  else location.hash = '#' + v;
}
function route() {
  const h = location.hash.replace('#', '');
  view = VIEWS.includes(h) ? h : 'hole';
  render();
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', route);
document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => go(b.getAttribute('data-go'))));

function setHole(i) {
  clearTimeout(autoTimer);
  current().currentHole = Math.min(HOLES - 1, Math.max(0, i));
  save();
  render();
  window.scrollTo(0, 0);
}

// ---------- celebrations ----------
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

function fx(className, text, ms) {
  const n = el('div', { className: 'fx ' + className, textContent: text, 'aria-hidden': 'true' });
  document.body.appendChild(n);
  setTimeout(() => n.remove(), ms);
  return n;
}

function banner(text) {
  const n = el('div', { className: 'fx-banner', textContent: text, role: 'status' });
  document.body.appendChild(n);
  setTimeout(() => n.remove(), 1800);
}

function confetti(count) {
  const colors = ['#22c55e', '#fbbf24', '#3b82f6', '#ef4444', '#a855f7', '#f97316'];
  for (let i = 0; i < count; i++) {
    const p = fx('confetti', '', 1800);
    const angle = Math.random() * Math.PI * 2;
    const dist = 120 + Math.random() * 220;
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
    p.style.setProperty('--dy', Math.round(Math.sin(angle) * dist - 80) + 'px');
    p.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
    p.style.animationDelay = Math.round(Math.random() * 120) + 'ms';
  }
}

/** Plays the effect for this hole's score. Returns true when one played. */
function celebrate(hole) {
  const vs = vsPar(hole);
  if (!settings.celebrations || reduceMotion.matches || vs === null) return false;
  if (hole.score === 1) {
    confetti(80);
    fx('pop', '\u26f3', 1800);
    banner('Hole in one!');
  } else if (vs <= -2) {
    fx('pop', '\ud83e\udd85', 1800);
    banner(vs === -2 ? 'Eagle!' : 'Albatross!');
  } else if (vs === -1) {
    fx('fly', '\ud83d\udc26', 1800);
    banner('Birdie!');
  } else if (vs === 0) {
    confetti(40);
    banner('Par');
  } else return false;
  return true;
}

// ---------- hole view ----------
/** A row of exclusive buttons; tapping the selected one clears it. options: [value, text, aria-label]. */
function choiceRow(hole, id, options) {
  const ctl = el('div', { className: 'ctl' });
  for (const [value, text, label] of options) {
    const sel = hole[id] === value;
    const b = el('button', {
      type: 'button',
      className: 'opt' + (sel ? ' sel' : '') + (sel && BAD.has(value) ? ' bad' : ''),
      textContent: text,
      'aria-label': label,
      'aria-pressed': String(sel)
    });
    b.addEventListener('click', () => {
      buzz();
      hole[id] = sel ? null : value;
      save();
      renderHole();
    });
    ctl.appendChild(b);
  }
  return ctl;
}

/** − value + control. Score starts at par on the first +; putts can go to 0. */
function stepper(round, hole, id, min) {
  function bump(delta) {
    buzz();
    clearTimeout(autoTimer);
    if (hole[id] === null) {
      if (delta > 0) hole[id] = id === 'score' && hole.par ? hole.par : Math.max(1, min);
      else if (min === 0) hole[id] = 0;
      else return;
    } else {
      const n = hole[id] + delta;
      hole[id] = n < min ? null : n;
    }
    save();
    renderHole();
    if (id === 'score' && hole.score !== null) {
      // Wait until tapping stops, then celebrate (if any) and auto-advance.
      const at = round.currentHole;
      autoTimer = setTimeout(() => {
        if (view !== 'hole' || round.currentHole !== at) return;
        const played = celebrate(hole);
        if (settings.autoAdvance && at < HOLES - 1) {
          autoTimer = setTimeout(() => {
            if (view === 'hole' && round.currentHole === at) setHole(at + 1);
          }, played ? 1900 : 600);
        }
      }, 1200);
    }
  }
  const minus = el('button', { type: 'button', className: 'opt step', textContent: '\u2212', 'aria-label': 'Decrease ' + id });
  minus.addEventListener('click', () => bump(-1));
  const plus = el('button', { type: 'button', className: 'opt step', textContent: '+', 'aria-label': 'Increase ' + id });
  plus.addEventListener('click', () => bump(1));
  const val = el('div', { className: 'val', textContent: hole[id] === null ? '\u2013' : String(hole[id]) });
  const vs = id === 'score' ? vsPar(hole) : null;
  if (vs !== null) val.appendChild(el('small', { textContent: fmtVs(vs) }));
  return el('div', { className: 'ctl' }, [minus, val, plus]);
}

function panel(label, sub, ctl) {
  const l = el('div', { className: 'plabel', textContent: label });
  if (sub) l.appendChild(el('span', { className: 'sub', textContent: sub }));
  return el('div', { className: 'panel' }, [l, ctl]);
}

function renderHole() {
  const round = current();
  const i = round.currentHole;
  const hole = round.holes[i];
  const root = document.getElementById('view-hole');
  root.innerHTML = '';

  const cardBtn = el('button', { type: 'button', className: 'tool', textContent: '\u2039 Card' });
  cardBtn.addEventListener('click', () => go('card'));
  // Spacer keeps the hole title centered.
  root.appendChild(el('div', { className: 'bar' }, [cardBtn, el('div', { className: 'title', textContent: 'Hole ' + (i + 1) }), el('div', { className: 'spacer' })]));

  const s = summary(round);
  const stripText = s.played
    ? 'Through ' + s.played + ': Score ' + s.score + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '') + ' \u00b7 Putts ' + s.putts
    : 'No scores yet';
  root.appendChild(el('div', { className: 'strip', textContent: stripText }));

  root.appendChild(panel('Par', '', choiceRow(hole, 'par', [3, 4, 5].map((p) => [p, String(p), 'Par ' + p]))));

  // No fairway on par 3s, so the row is hidden entirely.
  if (showsFairwayRow(hole.par)) {
    root.appendChild(
      panel(
        'Fairway hit',
        'arrow = missed that way',
        choiceRow(hole, 'fairway', [
          ['hit', '\u2713', 'Fairway hit'],
          ['left', '\u2190', 'Missed left'],
          ['right', '\u2192', 'Missed right'],
          ['short', '\u2193', 'Missed short']
        ])
      )
    );
  }

  const t = scoringZoneTarget(hole.par);
  root.appendChild(
    panel(
      'Scoring Zone',
      t === null ? 'set par for target' : 'reach 100 in ' + t,
      choiceRow(hole, 'scoringZone', [
        ['pass', '\u2713', 'Scoring Zone passed'],
        ['fail', '\u2717', 'Scoring Zone failed']
      ])
    )
  );
  root.appendChild(
    panel(
      'Convert',
      'hole out in 3 from 100',
      choiceRow(hole, 'convert', [
        ['pass', '\u2713', 'Convert passed'],
        ['fail', '\u2717', 'Convert failed']
      ])
    )
  );

  root.appendChild(panel('Putts', '', stepper(round, hole, 'putts', 0)));
  root.appendChild(panel('Score', '', stepper(round, hole, 'score', 1)));

  const last = i === HOLES - 1;
  const prev = el('button', { type: 'button', textContent: '\u2190', disabled: i === 0, 'aria-label': 'Previous hole' });
  prev.addEventListener('click', () => {
    buzz();
    setHole(i - 1);
  });
  const next = el('button', { type: 'button', textContent: last ? 'Finish' : '\u2192', 'aria-label': last ? 'Finish round' : 'Next hole' });
  if (last) next.style.fontSize = '20px';
  next.addEventListener('click', () => {
    buzz();
    if (last) go('card');
    else setHole(i + 1);
  });
  root.appendChild(el('div', { className: 'holenav' }, [prev, next]));
}

// ---------- card view ----------
function bindName(input) {
  input.value = current().name;
  input.oninput = () => {
    current().name = input.value;
    save();
  };
}

function buildNine(round, from, title) {
  const table = el('table');
  const head = el('tr', {}, [el('th', { className: 'label' })]);
  for (let n = from; n < from + 9; n++) {
    const th = el('th', { className: 'hn', textContent: String(n + 1) });
    th.addEventListener('click', () => {
      current().currentHole = n;
      save();
      go('hole');
    });
    head.appendChild(th);
  }
  head.appendChild(el('th', { textContent: title }));
  table.appendChild(el('thead', {}, [head]));

  const body = el('tbody');
  for (const row of ROWS) {
    const tr = el('tr', {}, [el('th', { className: 'label', textContent: row.label })]);
    for (let h = from; h < from + 9; h++) tr.appendChild(buildCell(round, row, h));
    tr.appendChild(el('td', { className: 'sum', id: 'sum-' + row.id + '-' + from, textContent: String(total(round, row, from, from + 9)) }));
    body.appendChild(tr);
  }
  table.appendChild(body);
  return el('div', { className: 'wrap' }, [table]);
}

function paintMark(btn, row, hole) {
  const v = hole[row.id];
  btn.className = 'mark' + (v ? ' ' + v : '');
  btn.textContent = v ? SYMBOL[v] : '';
  if (!v && row.id === 'scoringZone') {
    const t = scoringZoneTarget(hole.par);
    if (t !== null) btn.appendChild(el('span', { className: 'hint', textContent: String(t) }));
  }
}

function buildCell(round, row, h) {
  const hole = round.holes[h];
  const label = row.label + ' hole ' + (h + 1);
  if (row.type === 'num') {
    const input = el('input', { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 2, value: hole[row.id] ?? '', 'aria-label': label });
    input.addEventListener('input', () => {
      input.value = input.value.replace(/\D/g, '');
      const n = parseInt(input.value, 10);
      // Score can't be 0; treat it like blank.
      hole[row.id] = Number.isNaN(n) || (n === 0 && row.id !== 'putts') ? null : n;
      save();
      refreshDerived();
    });
    return el('td', {}, [input]);
  }
  const btn = el('button', { type: 'button', 'aria-label': label, 'data-row': row.id, 'data-hole': String(h) });
  btn.addEventListener('click', () => {
    hole[row.id] = nextMark(row, hole[row.id]);
    save();
    paintMark(btn, row, hole);
    refreshDerived();
  });
  paintMark(btn, row, hole);
  return el('td', {}, [btn]);
}

function refreshDerived() {
  const round = current();
  for (const row of ROWS) {
    for (const from of [0, 9]) {
      document.getElementById('sum-' + row.id + '-' + from).textContent = String(total(round, row, from, from + 9));
    }
  }
  // Par may have changed, which changes the Scoring Zone hints.
  const sz = rowById('scoringZone');
  document.querySelectorAll('button.mark[data-row="scoringZone"]').forEach((btn) => paintMark(btn, sz, round.holes[Number(btn.dataset.hole)]));
  renderTotals();
}

function renderTotals() {
  const round = current();
  const s = summary(round);
  const box = document.getElementById('totals');
  box.innerHTML = '';
  const fw = fairwayHoles(round);
  const rows = [
    ['Par', total(round, rowById('par'))],
    ['Score', total(round, rowById('score')) + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '')],
    ['Fairways', total(round, rowById('fairway')) + (fw ? ' / ' + fw : '')],
    ['Putts', total(round, rowById('putts'))],
    ['Scoring Zone', total(round, rowById('scoringZone')) + ' / ' + HOLES],
    ['Convert', total(round, rowById('convert')) + ' / ' + HOLES]
  ];
  for (const [label, value] of rows) box.appendChild(el('div', {}, [label, el('b', { textContent: String(value) })]));
}

function renderCard() {
  const round = current();
  bindName(document.querySelector('#view-card input.name'));
  const card = document.getElementById('cardBody');
  card.innerHTML = '';
  card.appendChild(el('h2', { textContent: 'Front 9' }));
  card.appendChild(buildNine(round, 0, 'Out'));
  card.appendChild(el('h2', { textContent: 'Back 9' }));
  card.appendChild(buildNine(round, 9, 'In'));
  renderTotals();
}

// ---------- history view ----------
const round1 = (n) => String(Math.round(n * 10) / 10);
const pct = (rate) => (rate === null ? '\u2013' : Math.round(100 * rate) + '%');

function trendChart(scores) {
  const n = scores.length;
  const lo = Math.min(...scores);
  const hi = Math.max(...scores);
  const span = hi - lo || 1;
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 300 70');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Score per completed round, oldest to newest');
  const pts = scores.map((v, i) => [10 + i * (280 / (n - 1)), 10 + (hi - v) * (50 / span)]);
  const line = document.createElementNS(NS, 'polyline');
  line.setAttribute('points', pts.map((p) => p.join(',')).join(' '));
  line.setAttribute('fill', 'none');
  line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', '2');
  svg.appendChild(line);
  for (const [x, y] of pts) {
    const c = document.createElementNS(NS, 'circle');
    c.setAttribute('cx', x);
    c.setAttribute('cy', y);
    c.setAttribute('r', '3');
    c.setAttribute('fill', 'currentColor');
    svg.appendChild(c);
  }
  return { svg, note: 'Score per completed round (best ' + lo + ', worst ' + hi + ').' };
}

function renderStats() {
  const box = document.getElementById('stats');
  box.innerHTML = '';
  const st = completedStats(data.rounds);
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
  const grid = el('div', { className: 'grid' });
  for (const [label, value] of cells) grid.appendChild(el('div', {}, [label, el('b', { textContent: String(value) })]));
  box.appendChild(grid);
  if (st.rounds >= 2) {
    const { svg, note } = trendChart(st.scores);
    box.appendChild(svg);
    box.appendChild(el('div', { className: 'note', textContent: note }));
  }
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

function renderHistory() {
  renderStats();
  const ul = document.getElementById('historyList');
  ul.innerHTML = '';
  for (const r of data.rounds.slice().reverse()) {
    const isOpen = r.id === data.currentRoundId;
    const info = el('div', { className: 'info' }, [
      r.date + ' \u2013 ' + (r.name || 'Untitled') + (isOpen ? ' \u2022 open' : ''),
      el('small', { textContent: roundDetail(summary(r)) })
    ]);
    const open = el('button', { className: 'tool', textContent: isOpen ? 'Resume' : 'Open' });
    open.addEventListener('click', () => {
      data.currentRoundId = r.id;
      save();
      go('hole');
    });
    const del = el('button', { className: 'tool', textContent: 'Delete' });
    del.addEventListener('click', () => {
      if (!confirm('Delete this round?')) return;
      data.rounds = data.rounds.filter((x) => x.id !== r.id);
      if (!data.rounds.length) data.rounds.push(newRound());
      if (isOpen) data.currentRoundId = data.rounds[data.rounds.length - 1].id;
      save();
      render();
    });
    ul.appendChild(el('li', {}, [info, open, del]));
  }
}

// ---------- settings view ----------
function checkboxSetting(key, title, help) {
  const box = el('input', { type: 'checkbox', checked: settings[key] });
  box.addEventListener('change', () => {
    settings[key] = box.checked;
    saveSettings();
  });
  return el('label', { className: 'setting' }, [box, el('span', {}, [title, el('small', { textContent: help })])]);
}

function renderSettings() {
  const box = document.getElementById('settingsBody');
  box.innerHTML = '';
  const pick = el('select', { className: 'pick', 'aria-label': 'Appearance' });
  for (const [value, text] of [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]) {
    pick.appendChild(el('option', { value, textContent: text, selected: settings.theme === value }));
  }
  pick.addEventListener('change', () => {
    settings.theme = pick.value;
    saveSettings();
    applyTheme();
  });
  box.appendChild(el('label', { className: 'setting row' }, [el('span', { textContent: 'Appearance' }), pick]));
  box.appendChild(checkboxSetting('celebrations', 'Celebrations', 'Confetti on par, a bird on birdie, an eagle on eagle. Off when iOS Reduce Motion is on.'));
  box.appendChild(checkboxSetting('autoAdvance', 'Auto-advance after entering a score', 'Moves to the next hole shortly after your last score tap.'));
}

function render() {
  for (const v of VIEWS) document.getElementById('view-' + v).hidden = v !== view;
  ({ hole: renderHole, card: renderCard, history: renderHistory, settings: renderSettings })[view]();
}

// ---------- history actions: new round, export, import ----------
document.getElementById('newRound').addEventListener('click', () => {
  const r = newRound();
  data.rounds.push(r);
  data.currentRoundId = r.id;
  save();
  go('hole');
});

function download(text, type, ext) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = el('a', { href: url, download: 'golf-scorecard-' + new Date().toISOString().slice(0, 10) + '.' + ext });
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const exportMenu = document.getElementById('exportMenu');
document.getElementById('export').addEventListener('click', () => (exportMenu.hidden = !exportMenu.hidden));
document.getElementById('exportCsv').addEventListener('click', () => {
  download('\ufeff' + toCsv(data.rounds), 'text/csv;charset=utf-8', 'csv');
  exportMenu.hidden = true;
});
document.getElementById('exportJson').addEventListener('click', () => {
  download(JSON.stringify(toBackup(data, settings), null, 2), 'application/json', 'json');
  exportMenu.hidden = true;
});
document.getElementById('exportCancel').addEventListener('click', () => (exportMenu.hidden = true));

document.getElementById('import').addEventListener('click', () => document.getElementById('importFile').click());
document.getElementById('importFile').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    let backup;
    try {
      backup = fromBackup(reader.result);
    } catch {
      alert('That file is not a valid scorecard backup.');
      return;
    }
    if (!confirm('Replace all current data with the imported file?')) return;
    data = backup.data;
    settings = backup.settings;
    save();
    saveSettings();
    applyTheme();
    render();
  };
  reader.readAsText(file);
  e.target.value = '';
});

route();

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
