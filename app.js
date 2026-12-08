(function () {
  'use strict';

  var KEY = 'golf-scorecard-v1';

  // Rows in display order. type: 'num' = free number, 'mark' = tap to cycle blank/check/x
  var ROWS = [
    { id: 'par',   label: 'Par',          type: 'num',  sum: 'sum' },
    { id: 'fw',    label: 'Fairway hit',  type: 'mark', sum: 'count' },
    { id: 'g1',    label: '100-yd game',  type: 'mark', sum: 'count' },
    { id: 'g2',    label: '3-shot game',  type: 'mark', sum: 'count' },
    { id: 'putts', label: 'Putts',        type: 'num',  sum: 'sum' },
    { id: 'score', label: 'Score',        type: 'num',  sum: 'sum' }
  ];
  var NEXT = { '': 'ok', ok: 'no', no: '' };
  var SYMBOL = { ok: '\u2713', no: '\u2717', left: '\u2190', right: '\u2192', down: '\u2193', '': '' };
  // Fairway hit: check, or an arrow for the side missed (short = down). Old saved 'no' marks clear on next tap.
  var FW_NEXT = { '': 'ok', ok: 'left', left: 'right', right: 'down', down: '', no: '' };

  function emptyRound() {
    var holes = [];
    for (var i = 0; i < 18; i++) holes.push({ par: '', fw: '', g1: '', g2: '', putts: '', score: '' });
    return { id: String(Date.now()), name: '', date: new Date().toISOString().slice(0, 10), holes: holes, hole: 0 };
  }

  function valid(s) {
    return !!(s && Array.isArray(s.rounds) && s.rounds.length && s.rounds.every(function (r) {
      return r && Array.isArray(r.holes) && r.holes.length === 18 && r.holes.every(function (h) { return h && typeof h === 'object'; });
    }));
  }

  function normalize(s) {
    s.settings = s.settings || {};
    if (typeof s.settings.celebrations !== 'boolean') s.settings.celebrations = true;
    if (['system', 'light', 'dark'].indexOf(s.settings.theme) === -1) s.settings.theme = 'system';
    // Auto-advance defaults to on until the user changes it in Settings.
    if (s.settings.autoAdvanceChosen !== true) s.settings.autoAdvance = true;
    s.rounds.forEach(function (r) {
      r.id = String(r.id);
      r.name = r.name || '';
      r.hole = Math.min(17, Math.max(0, parseInt(r.hole, 10) || 0));
      r.holes.forEach(function (h) {
        ROWS.forEach(function (row) { if (h[row.id] == null) h[row.id] = ''; });
      });
    });
    if (!s.rounds.some(function (r) { return r.id === String(s.currentId); })) s.currentId = s.rounds[s.rounds.length - 1].id;
    s.currentId = String(s.currentId);
    return s;
  }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (valid(s)) return normalize(s);
    } catch (e) { /* fall through to fresh state */ }
    var r = emptyRound();
    return normalize({ rounds: [r], currentId: r.id });
  }

  var state = load();

  // Theme: 'system' follows the OS; 'light'/'dark' force it. Also tints the browser/status bar.
  var THEME_COLORS = { light: '#14532d', dark: '#0b1210' };
  function applyTheme() {
    var t = state.settings.theme;
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
    Array.prototype.forEach.call(document.querySelectorAll('meta[name="theme-color"]'), function (m) {
      var scheme = /dark/.test(m.getAttribute('media') || '') ? 'dark' : 'light';
      m.setAttribute('content', THEME_COLORS[t === 'system' ? scheme : t]);
    });
  }
  applyTheme();
  var view = 'hole';
  var autoTimer = null;

  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function current() {
    return state.rounds.filter(function (r) { return r.id === state.currentId; })[0] || state.rounds[0];
  }

  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }
  function fmtVs(n) { return n === 0 ? 'E' : (n > 0 ? '+' + n : String(n)); }

  function total(round, row, from, to) {
    var t = 0;
    for (var i = from; i < to; i++) {
      var hole = round.holes[i];
      var v = hole[row.id];
      // Fairways only count on holes with par above 3.
      if (row.id === 'fw' && num(hole.par) <= 3) continue;
      t += row.sum === 'count' ? (v === 'ok' ? 1 : 0) : num(v);
    }
    return t;
  }

  // Stats over holes that have a score entered.
  function summary(round) {
    var s = { played: 0, score: 0, putts: 0, vs: 0, vsHoles: 0, fw: 0, fwElig: 0, g1: 0, g2: 0 };
    round.holes.forEach(function (h) {
      var sc = num(h.score), par = num(h.par);
      s.putts += num(h.putts);
      if (h.g1 === 'ok') s.g1++;
      if (h.g2 === 'ok') s.g2++;
      if (par > 3 && h.fw === 'ok') s.fw++;
      if (sc > 0) {
        s.played++;
        s.score += sc;
        if (par > 0) { s.vs += sc - par; s.vsHoles++; }
        if (par > 3) s.fwElig++;
      }
    });
    return s;
  }

  // Shots allowed to reach the 100-yard mark: par 5 -> 3, par 4 -> 2, par 3 -> 1.
  function g1Target(par) { var p = num(par); return p >= 3 ? p - 2 : ''; }

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k.indexOf('aria-') === 0 || k.indexOf('data-') === 0) e.setAttribute(k, attrs[k]);
      else e[k] = attrs[k];
    });
    (children || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  // ---------- feedback: haptics and screen wake lock ----------
  function buzz() { if (navigator.vibrate) navigator.vibrate(10); }

  var wakeLock = null, wakePending = false;
  function wake() {
    if (!navigator.wakeLock || wakeLock || wakePending) return;
    wakePending = true;
    navigator.wakeLock.request('screen').then(function (l) {
      wakeLock = l;
      l.addEventListener('release', function () { wakeLock = null; });
    }).catch(function () { /* not allowed; ignore */ }).then(function () { wakePending = false; });
  }
  document.addEventListener('pointerdown', wake);
  document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'visible') wake(); });

  // ---------- navigation ----------
  function go(v) {
    clearTimeout(autoTimer);
    if (location.hash === '#' + v) route(); else location.hash = '#' + v;
  }
  function route() {
    var h = location.hash.replace('#', '');
    view = (h === 'card' || h === 'history' || h === 'settings') ? h : 'hole';
    render();
    window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);
  Array.prototype.forEach.call(document.querySelectorAll('[data-go]'), function (b) {
    b.addEventListener('click', function () { go(b.getAttribute('data-go')); });
  });

  function setHole(i) {
    clearTimeout(autoTimer);
    current().hole = Math.min(17, Math.max(0, i));
    save();
    render();
    window.scrollTo(0, 0);
  }

  // ---------- hole view ----------
  function choiceRow(hole, id, options, onChange) {
    var ctl = el('div', { className: 'ctl' });
    options.forEach(function (o) {
      var sel = hole[id] === o[0];
      var b = el('button', { type: 'button', className: 'opt' + (sel ? ' sel' : '') + (sel && o[2] ? ' bad' : ''), textContent: o[1] });
      b.setAttribute('aria-label', o[3]);
      b.setAttribute('aria-pressed', String(sel));
      b.addEventListener('click', function () {
        buzz();
        hole[id] = sel ? '' : o[0];
        save();
        if (onChange) onChange(); else renderHole();
      });
      ctl.appendChild(b);
    });
    return ctl;
  }

  // ---------- celebrations ----------
  var reduceMotion = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  function fx(className, text, ms) {
    var n = el('div', { className: 'fx ' + className, textContent: text });
    n.setAttribute('aria-hidden', 'true');
    document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, ms);
    return n;
  }

  function banner(text) {
    var n = el('div', { className: 'fx-banner', textContent: text });
    n.setAttribute('role', 'status');
    document.body.appendChild(n);
    setTimeout(function () { n.remove(); }, 1800);
  }

  function confetti(count) {
    var colors = ['#22c55e', '#fbbf24', '#3b82f6', '#ef4444', '#a855f7', '#f97316'];
    for (var i = 0; i < count; i++) {
      var p = fx('confetti', '', 1800);
      var angle = Math.random() * Math.PI * 2, dist = 120 + Math.random() * 220;
      p.style.background = colors[i % colors.length];
      p.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
      p.style.setProperty('--dy', Math.round(Math.sin(angle) * dist - 80) + 'px');
      p.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
      p.style.animationDelay = Math.round(Math.random() * 120) + 'ms';
    }
  }

  // Returns true when an effect played.
  function celebrate(hole) {
    var par = num(hole.par), sc = num(hole.score);
    if (!state.settings.celebrations || reduceMotion.matches || !par || !sc) return false;
    var vs = sc - par;
    if (sc === 1) { confetti(80); fx('pop', '\u26f3', 1800); banner('Hole in one!'); }
    else if (vs <= -2) { fx('pop', '\ud83e\udd85', 1800); banner(vs === -2 ? 'Eagle!' : 'Albatross!'); }
    else if (vs === -1) { fx('fly', '\ud83d\udc26', 1800); banner('Birdie!'); }
    else if (vs === 0) { confetti(40); banner('Par'); }
    else return false;
    return true;
  }

  function stepper(round, hole, id, min) {
    var shown = hole[id] === '' ? '\u2013' : hole[id];
    var par = num(hole.par);
    function bump(delta) {
      buzz();
      clearTimeout(autoTimer);
      if (hole[id] === '') {
        if (delta > 0) hole[id] = String(id === 'score' && par > 0 ? par : Math.max(1, min));
        else if (min === 0) hole[id] = '0';
        else return;
      } else {
        var n = num(hole[id]) + delta;
        hole[id] = n < min ? '' : String(n);
      }
      save();
      renderHole();
      if (id === 'score' && hole.score !== '') {
        // Wait until tapping stops, then celebrate (if any) and auto-advance.
        var at = round.hole;
        autoTimer = setTimeout(function () {
          if (view !== 'hole' || round.hole !== at) return;
          var played = celebrate(hole);
          if (state.settings.autoAdvance && at < 17) {
            autoTimer = setTimeout(function () { if (view === 'hole' && round.hole === at) setHole(at + 1); }, played ? 1900 : 600);
          }
        }, 1200);
      }
    }
    var minus = el('button', { type: 'button', className: 'opt step', textContent: '\u2212' });
    minus.setAttribute('aria-label', 'Decrease ' + id);
    minus.addEventListener('click', function () { bump(-1); });
    var plus = el('button', { type: 'button', className: 'opt step', textContent: '+' });
    plus.setAttribute('aria-label', 'Increase ' + id);
    plus.addEventListener('click', function () { bump(1); });
    var val = el('div', { className: 'val', textContent: shown });
    if (id === 'score' && par > 0 && hole.score !== '') val.appendChild(el('small', { textContent: fmtVs(num(hole.score) - par) }));
    return el('div', { className: 'ctl' }, [minus, val, plus]);
  }

  function panel(label, sub, ctl, dim) {
    var l = el('div', { className: 'plabel', textContent: label });
    if (sub) l.appendChild(el('span', { className: 'sub', textContent: sub }));
    return el('div', { className: 'panel' + (dim ? ' dim' : '') }, [l, ctl]);
  }

  function bindName(input) {
    input.value = current().name;
    input.oninput = function () { current().name = input.value; save(); };
  }

  function renderHole() {
    var round = current();
    var i = round.hole;
    var hole = round.holes[i];
    var root = document.getElementById('view-hole');
    root.innerHTML = '';

    var cardBtn = el('button', { type: 'button', className: 'tool', textContent: '\u2039 Card' });
    cardBtn.addEventListener('click', function () { go('card'); });
    var histBtn = el('button', { type: 'button', className: 'tool', textContent: 'History' });
    histBtn.addEventListener('click', function () { go('history'); });
    root.appendChild(el('div', { className: 'bar' }, [cardBtn, el('div', { className: 'title', textContent: 'Hole ' + (i + 1) }), histBtn]));

    var name = el('input', { type: 'text', className: 'name', placeholder: 'Course / round name' });
    name.setAttribute('aria-label', 'Round name');
    bindName(name);
    root.appendChild(name);

    var s = summary(round);
    var stripText = s.played
      ? 'Through ' + s.played + ': Score ' + s.score + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '') + ' \u00b7 Putts ' + s.putts
      : 'No scores yet';
    root.appendChild(el('div', { className: 'strip', textContent: stripText }));

    var parCtl = choiceRow(hole, 'par', [['3', '3', false, 'Par 3'], ['4', '4', false, 'Par 4'], ['5', '5', false, 'Par 5']]);
    root.appendChild(panel('Par', '', parCtl));

    // No fairway on par 3s, so the row is hidden entirely.
    if (num(hole.par) !== 3) {
      root.appendChild(panel('Fairway hit', 'arrow = missed that way',
        choiceRow(hole, 'fw', [['ok', '\u2713', false, 'Fairway hit'], ['left', '\u2190', true, 'Missed left'], ['right', '\u2192', true, 'Missed right'], ['down', '\u2193', true, 'Missed short']])));
    }

    var t = g1Target(hole.par);
    root.appendChild(panel('100-yd game', t === '' ? 'set par for target' : 'reach 100 in ' + t,
      choiceRow(hole, 'g1', [['ok', '\u2713', false, '100-yd game passed'], ['no', '\u2717', true, '100-yd game failed']])));

    root.appendChild(panel('3-shot game', 'hole out in 3 from 100',
      choiceRow(hole, 'g2', [['ok', '\u2713', false, '3-shot game passed'], ['no', '\u2717', true, '3-shot game failed']])));

    root.appendChild(panel('Putts', '', stepper(round, hole, 'putts', 0)));
    root.appendChild(panel('Score', '', stepper(round, hole, 'score', 1)));

    var prev = el('button', { type: 'button', textContent: '\u2190', disabled: i === 0 });
    prev.setAttribute('aria-label', 'Previous hole');
    prev.addEventListener('click', function () { buzz(); setHole(i - 1); });
    var next = el('button', { type: 'button', textContent: i === 17 ? 'Finish' : '\u2192' });
    next.setAttribute('aria-label', i === 17 ? 'Finish round' : 'Next hole');
    next.style.fontSize = i === 17 ? '20px' : '';
    next.addEventListener('click', function () { buzz(); if (i === 17) go('card'); else setHole(i + 1); });
    root.appendChild(el('div', { className: 'holenav' }, [prev, next]));
  }

  // ---------- card view ----------
  function buildNine(round, from, title) {
    var wrap = el('div', { className: 'wrap' });
    var table = el('table');
    var head = el('tr', {}, [el('th', { className: 'label' })]);
    for (var i = from; i < from + 9; i++) {
      (function (n) {
        var th = el('th', { className: 'hn', textContent: String(n + 1) });
        th.addEventListener('click', function () { current().hole = n; save(); go('hole'); });
        head.appendChild(th);
      })(i);
    }
    head.appendChild(el('th', { textContent: title }));
    table.appendChild(el('thead', {}, [head]));

    var body = el('tbody');
    ROWS.forEach(function (row) {
      var tr = el('tr', {}, [el('th', { className: 'label', textContent: row.label })]);
      for (var h = from; h < from + 9; h++) tr.appendChild(buildCell(round, row, h));
      tr.appendChild(el('td', { className: 'sum', id: 'sum-' + row.id + '-' + from, textContent: String(total(round, row, from, from + 9)) }));
      body.appendChild(tr);
    });
    table.appendChild(body);
    wrap.appendChild(table);
    return wrap;
  }

  function buildCell(round, row, h) {
    var hole = round.holes[h];
    var td = el('td');
    if (row.type === 'num') {
      var input = el('input', { type: 'text', inputMode: 'numeric', pattern: '[0-9]*', maxLength: 2, value: hole[row.id] });
      input.setAttribute('aria-label', row.label + ' hole ' + (h + 1));
      input.addEventListener('input', function () {
        input.value = input.value.replace(/\D/g, '');
        hole[row.id] = input.value;
        save();
        refreshDerived();
      });
      td.appendChild(input);
    } else {
      var btn = el('button', { type: 'button', className: 'mark' });
      btn.setAttribute('aria-label', row.label + ' hole ' + (h + 1));
      var paint = function () {
        var v = hole[row.id];
        btn.className = 'mark ' + v;
        btn.textContent = SYMBOL[v];
        if (!v && row.id === 'g1') {
          var t = g1Target(hole.par);
          if (t !== '') btn.appendChild(el('span', { className: 'hint', textContent: String(t) }));
        }
      };
      btn.addEventListener('click', function () {
        hole[row.id] = (row.id === 'fw' ? FW_NEXT : NEXT)[hole[row.id]];
        save();
        paint();
        refreshDerived();
      });
      btn.dataset.row = row.id;
      btn.dataset.hole = String(h);
      paint();
      td.appendChild(btn);
    }
    return td;
  }

  function refreshDerived() {
    var round = current();
    ROWS.forEach(function (row) {
      [0, 9].forEach(function (from) {
        document.getElementById('sum-' + row.id + '-' + from).textContent = String(total(round, row, from, from + 9));
      });
    });
    // Update the 100-yd target hints when par changes.
    Array.prototype.forEach.call(document.querySelectorAll('button.mark[data-row="g1"]'), function (btn) {
      var hole = round.holes[Number(btn.dataset.hole)];
      if (hole.g1) return;
      btn.textContent = '';
      var t = g1Target(hole.par);
      if (t !== '') btn.appendChild(el('span', { className: 'hint', textContent: String(t) }));
    });
    renderTotals();
  }

  function renderTotals() {
    var round = current();
    var s = summary(round);
    var box = document.getElementById('totals');
    box.innerHTML = '';
    var fwHoles = round.holes.filter(function (h) { return num(h.par) > 3; }).length;
    var rows = [
      ['Par', total(round, ROWS[0], 0, 18)],
      ['Score', total(round, ROWS[5], 0, 18) + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '')],
      ['Fairways', total(round, ROWS[1], 0, 18) + (fwHoles ? ' / ' + fwHoles : '')],
      ['Putts', total(round, ROWS[4], 0, 18)],
      ['100-yd game', total(round, ROWS[2], 0, 18) + ' / 18'],
      ['3-shot game', total(round, ROWS[3], 0, 18) + ' / 18']
    ];
    rows.forEach(function (r) {
      box.appendChild(el('div', {}, [r[0], el('b', { textContent: String(r[1]) })]));
    });
  }

  function renderCard() {
    var round = current();
    var section = document.getElementById('view-card');
    bindName(section.querySelector('input.name'));
    var card = document.getElementById('card');
    card.innerHTML = '';
    card.appendChild(el('h2', { textContent: 'Front 9' }));
    card.appendChild(buildNine(round, 0, 'Out'));
    card.appendChild(el('h2', { textContent: 'Back 9' }));
    card.appendChild(buildNine(round, 9, 'In'));
    renderTotals();
  }

  // ---------- history view ----------
  function round1(n) { return String(Math.round(n * 10) / 10); }
  function pct(a, b) { return b ? Math.round(100 * a / b) + '%' : '\u2013'; }

  function renderStats() {
    var box = document.getElementById('stats');
    box.innerHTML = '';
    var done = state.rounds.map(function (r) { return summary(r); }).filter(function (s) { return s.played === 18; });
    if (!done.length) {
      box.appendChild(el('div', { className: 'note', textContent: 'Stats appear once a round has all 18 scores.' }));
      return;
    }
    var n = done.length;
    var sum = function (k) { return done.reduce(function (a, s) { return a + s[k]; }, 0); };
    var vsRounds = done.filter(function (s) { return s.vsHoles === 18; });
    var cells = [
      ['Rounds', n],
      ['Avg score', round1(sum('score') / n) + (vsRounds.length ? ' (' + fmtVs(Math.round(vsRounds.reduce(function (a, s) { return a + s.vs; }, 0) / vsRounds.length * 10) / 10) + ')' : '')],
      ['Avg putts', round1(sum('putts') / n)],
      ['Fairways', pct(sum('fw'), sum('fwElig'))],
      ['100-yd game', pct(sum('g1'), 18 * n)],
      ['3-shot game', pct(sum('g2'), 18 * n)]
    ];
    var grid = el('div', { className: 'grid' });
    cells.forEach(function (c) { grid.appendChild(el('div', {}, [c[0], el('b', { textContent: String(c[1]) })])); });
    box.appendChild(grid);

    if (n >= 2) {
      var scores = done.map(function (s) { return s.score; });
      var lo = Math.min.apply(null, scores), hi = Math.max.apply(null, scores);
      var span = hi - lo || 1;
      var NS = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(NS, 'svg');
      svg.setAttribute('viewBox', '0 0 300 70');
      svg.setAttribute('role', 'img');
      svg.setAttribute('aria-label', 'Score per completed round, oldest to newest');
      var pts = scores.map(function (v, i) { return [10 + i * (280 / (n - 1)), 10 + (hi - v) * (50 / span)]; });
      var line = document.createElementNS(NS, 'polyline');
      line.setAttribute('points', pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' '));
      line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor'); line.setAttribute('stroke-width', '2');
      svg.appendChild(line);
      pts.forEach(function (p) {
        var c = document.createElementNS(NS, 'circle');
        c.setAttribute('cx', p[0]); c.setAttribute('cy', p[1]); c.setAttribute('r', '3'); c.setAttribute('fill', 'currentColor');
        svg.appendChild(c);
      });
      box.appendChild(svg);
      box.appendChild(el('div', { className: 'note', textContent: 'Score per completed round (best ' + lo + ', worst ' + hi + ').' }));
    }
  }

  function renderHistory() {
    renderStats();
    var ul = document.getElementById('history');
    ul.innerHTML = '';
    state.rounds.slice().reverse().forEach(function (r) {
      var s = summary(r);
      var detail = s.played
        ? (s.played < 18 ? 'Through ' + s.played + ' \u00b7 ' : '') + 'Score ' + s.score + (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '') +
          ' \u00b7 Putts ' + s.putts + ' \u00b7 FW ' + s.fw + '/' + s.fwElig + ' \u00b7 100-yd ' + s.g1 + ' \u00b7 3-shot ' + s.g2
        : 'No scores yet';
      var info = el('div', { className: 'info' }, [
        r.date + ' \u2013 ' + (r.name || 'Untitled') + (r.id === state.currentId ? ' \u2022 open' : ''),
        el('small', { textContent: detail })
      ]);
      var li = el('li', {}, [info]);
      li.appendChild(el('button', { className: 'tool', textContent: r.id === state.currentId ? 'Resume' : 'Open', onclick: function () { state.currentId = r.id; save(); go('hole'); } }));
      li.appendChild(el('button', {
        className: 'tool', textContent: 'Delete', onclick: function () {
          if (!confirm('Delete this round?')) return;
          state.rounds = state.rounds.filter(function (x) { return x.id !== r.id; });
          if (!state.rounds.length) state.rounds.push(emptyRound());
          if (r.id === state.currentId) state.currentId = state.rounds[state.rounds.length - 1].id;
          save(); render();
        }
      }));
      ul.appendChild(li);
    });
  }

  function renderSettings() {
    var box = document.getElementById('settingsBody');
    box.innerHTML = '';
    var auto = el('input', { type: 'checkbox', checked: !!state.settings.autoAdvance });
    auto.addEventListener('change', function () {
      state.settings.autoAdvance = auto.checked;
      state.settings.autoAdvanceChosen = true;
      save();
    });
    var pick = el('select', { className: 'pick' });
    [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']].forEach(function (o) {
      pick.appendChild(el('option', { value: o[0], textContent: o[1], selected: state.settings.theme === o[0] }));
    });
    pick.setAttribute('aria-label', 'Appearance');
    pick.addEventListener('change', function () { state.settings.theme = pick.value; save(); applyTheme(); });
    box.appendChild(el('label', { className: 'setting row' }, [el('span', { textContent: 'Appearance' }), pick]));

    var cel = el('input', { type: 'checkbox', checked: !!state.settings.celebrations });
    cel.addEventListener('change', function () { state.settings.celebrations = cel.checked; save(); });
    box.appendChild(el('label', { className: 'setting' }, [
      cel,
      el('span', {}, ['Celebrations', el('small', { textContent: 'Confetti on par, a bird on birdie, an eagle on eagle. Off when iOS Reduce Motion is on.' })])
    ]));

    box.appendChild(el('label', { className: 'setting' }, [
      auto,
      el('span', {}, ['Auto-advance after entering a score', el('small', { textContent: 'Moves to the next hole shortly after your last score tap.' })])
    ]));
  }

  function render() {
    ['hole', 'card', 'history', 'settings'].forEach(function (v) {
      document.getElementById('view-' + v).hidden = v !== view;
    });
    if (view === 'hole') renderHole();
    else if (view === 'card') renderCard();
    else if (view === 'settings') renderSettings();
    else renderHistory();
  }

  document.getElementById('newRound').addEventListener('click', function () {
    var r = emptyRound();
    state.rounds.push(r);
    state.currentId = r.id;
    save();
    go('hole');
  });

  function download(text, type, ext) {
    var blob = new Blob([text], { type: type });
    var url = URL.createObjectURL(blob);
    var a = el('a', { href: url, download: 'golf-scorecard-' + new Date().toISOString().slice(0, 10) + '.' + ext });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  // Quote a CSV field; prefix values a spreadsheet would treat as a formula.
  function csvField(v) {
    v = String(v == null ? '' : v);
    if (/^[=+\-@\t\r]/.test(v) && !/^-?\d+$/.test(v)) v = "'" + v;
    return /[",\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }

  var FW_CSV = { ok: 'hit', left: 'left', right: 'right', down: 'short', no: 'miss' };
  var GAME_CSV = { ok: 'pass', no: 'fail' };

  // One row per hole per round, oldest round first.
  function toCsv() {
    var lines = [['date', 'round', 'hole', 'par', 'fairway', '100yd_game', '3shot_game', 'putts', 'score', 'vs_par'].join(',')];
    state.rounds.forEach(function (r) {
      r.holes.forEach(function (h, i) {
        var par = num(h.par), sc = num(h.score);
        lines.push([
          r.date, r.name, i + 1, h.par,
          par === 3 ? '' : (FW_CSV[h.fw] || ''),
          GAME_CSV[h.g1] || '', GAME_CSV[h.g2] || '',
          h.putts, h.score,
          par && sc ? sc - par : ''
        ].map(csvField).join(','));
      });
    });
    return lines.join('\r\n') + '\r\n';
  }

  var exportMenu = document.getElementById('exportMenu');
  document.getElementById('export').addEventListener('click', function () { exportMenu.hidden = !exportMenu.hidden; });
  document.getElementById('exportCsv').addEventListener('click', function () {
    download('\ufeff' + toCsv(), 'text/csv;charset=utf-8', 'csv');
    exportMenu.hidden = true;
  });
  document.getElementById('exportJson').addEventListener('click', function () {
    download(JSON.stringify(state, null, 2), 'application/json', 'json');
    exportMenu.hidden = true;
  });
  document.getElementById('exportCancel').addEventListener('click', function () { exportMenu.hidden = true; });

  document.getElementById('import').addEventListener('click', function () {
    document.getElementById('importFile').click();
  });
  document.getElementById('importFile').addEventListener('change', function (e) {
    var file = e.target.files[0];
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var data = JSON.parse(reader.result);
        if (!valid(data)) throw new Error('bad shape');
        if (!confirm('Replace all current data with the imported file?')) return;
        state = normalize(data);
        applyTheme();
        save(); render();
      } catch (err) {
        alert('That file is not a valid scorecard export.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  route();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ });
  }
})();
