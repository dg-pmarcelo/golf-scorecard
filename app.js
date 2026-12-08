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
    return { id: String(Date.now()), name: '', date: new Date().toISOString().slice(0, 10), holes: holes };
  }

  function load() {
    try {
      var s = JSON.parse(localStorage.getItem(KEY));
      if (s && s.rounds && s.rounds.length) return s;
    } catch (e) { /* fall through to fresh state */ }
    var r = emptyRound();
    return { rounds: [r], currentId: r.id };
  }

  var state = load();
  function save() { localStorage.setItem(KEY, JSON.stringify(state)); }
  function current() {
    return state.rounds.filter(function (r) { return r.id === state.currentId; })[0] || state.rounds[0];
  }

  function num(v) { var n = parseInt(v, 10); return isNaN(n) ? 0 : n; }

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

  // Shots allowed to reach the 100-yard mark: par 5 -> 3, par 4 -> 2, par 3 -> 1.
  function g1Target(par) { var p = num(par); return p >= 3 ? p - 2 : ''; }

  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) { e[k] = attrs[k]; });
    (children || []).forEach(function (c) { e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return e;
  }

  function buildNine(round, from, title) {
    var wrap = el('div', { className: 'wrap' });
    var table = el('table');
    var head = el('tr', {}, [el('th', { className: 'label' })]);
    for (var i = from; i < from + 9; i++) head.appendChild(el('th', { textContent: String(i + 1) }));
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
    var box = document.getElementById('totals');
    box.innerHTML = '';
    var fwHoles = round.holes.filter(function (h) { return num(h.par) > 3; }).length;
    var rows = [
      ['Par', total(round, ROWS[0], 0, 18)],
      ['Score', total(round, ROWS[5], 0, 18)],
      ['Fairways', total(round, ROWS[1], 0, 18) + (fwHoles ? ' / ' + fwHoles : '')],
      ['Putts', total(round, ROWS[4], 0, 18)],
      ['100-yd game', total(round, ROWS[2], 0, 18) + ' / 18'],
      ['3-shot game', total(round, ROWS[3], 0, 18) + ' / 18']
    ];
    rows.forEach(function (r) {
      box.appendChild(el('div', {}, [r[0], el('b', { textContent: String(r[1]) })]));
    });
  }

  function renderHistory() {
    var ul = document.getElementById('history');
    ul.innerHTML = '';
    state.rounds.slice().reverse().forEach(function (r) {
      var score = total(r, ROWS[5], 0, 18);
      var li = el('li', {}, [
        el('span', { textContent: r.date + ' \u2013 ' + (r.name || 'Untitled') + (score ? ' (' + score + ')' : '') + (r.id === state.currentId ? ' \u2022 open' : '') })
      ]);
      if (r.id !== state.currentId) {
        li.appendChild(el('button', { className: 'tool', textContent: 'Open', onclick: function () { state.currentId = r.id; save(); render(); } }));
      }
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

  function render() {
    var round = current();
    var nameInput = document.getElementById('roundName');
    nameInput.value = round.name;
    var card = document.getElementById('card');
    card.innerHTML = '';
    card.appendChild(el('h2', { textContent: 'Front 9' }));
    card.appendChild(buildNine(round, 0, 'Out'));
    card.appendChild(el('h2', { textContent: 'Back 9' }));
    card.appendChild(buildNine(round, 9, 'In'));
    renderTotals();
    renderHistory();
  }

  document.getElementById('roundName').addEventListener('input', function (e) {
    current().name = e.target.value;
    save();
    renderHistory();
  });

  document.getElementById('newRound').addEventListener('click', function () {
    var r = emptyRound();
    state.rounds.push(r);
    state.currentId = r.id;
    save(); render();
  });

  document.getElementById('export').addEventListener('click', function () {
    var blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    var a = el('a', { href: URL.createObjectURL(blob), download: 'golf-scorecard-' + new Date().toISOString().slice(0, 10) + '.json' });
    document.body.appendChild(a); a.click(); a.remove();
  });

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
        if (!data.rounds || !data.rounds.length) throw new Error('no rounds');
        if (!confirm('Replace all current data with the imported file?')) return;
        state = data;
        if (!state.currentId) state.currentId = state.rounds[0].id;
        save(); render();
      } catch (err) {
        alert('That file is not a valid scorecard export.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  render();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(function () { /* offline support is optional */ });
  }
})();
