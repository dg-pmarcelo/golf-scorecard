// Hole view: one hole at a time with big tap targets. The default screen.
import { HOLES, fmtVs, showsFairwayRow, scoringZoneTarget, vsPar } from '../../domain/rules.js';
import { summary } from '../../domain/stats.js';
import { state, actions, currentRound } from '../../state.js';
import { el, button, clear, byId } from '../dom.js';
import { buzz, celebrate } from '../effects.js';
import { go, currentView } from '../router.js';

const root = () => byId('view-hole');

// After the last score tap: wait, celebrate (if earned), then auto-advance.
const SETTLE_MS = 1200;
const ADVANCE_AFTER_EFFECT_MS = 1900;
const ADVANCE_MS = 600;
/** @type {ReturnType<typeof setTimeout> | undefined} */
let autoTimer;

export const cancelAutoAdvance = () => clearTimeout(autoTimer);

function moveTo(i) {
  cancelAutoAdvance();
  actions.setCurrentHole(i);
  window.scrollTo(0, 0);
}

function scheduleAfterScore(round, hole) {
  const at = round.currentHole;
  const stillHere = () => currentView() === 'hole' && round.currentHole === at;
  autoTimer = setTimeout(() => {
    if (!stillHere()) return;
    const played = celebrate(hole, state.settings.celebrations);
    if (state.settings.autoAdvance && at < HOLES - 1) {
      autoTimer = setTimeout(() => stillHere() && moveTo(at + 1), played ? ADVANCE_AFTER_EFFECT_MS : ADVANCE_MS);
    }
  }, SETTLE_MS);
}

/** Exclusive buttons; tapping the selected one clears it. options: [value, text, aria-label, bad?]. */
function choiceRow(index, hole, field, options) {
  return el(
    'div',
    { className: 'ctl' },
    options.map(([value, text, label, bad]) => {
      const sel = hole[field] === value;
      return button(
        text,
        () => {
          buzz();
          actions.setHoleField(index, field, sel ? null : value);
        },
        {
          className: 'opt' + (sel ? ' sel' : '') + (sel && bad ? ' bad' : ''),
          'aria-label': label,
          'aria-pressed': String(sel)
        }
      );
    })
  );
}

/** − value + control. Score starts at par on the first +; shanks and putts can go to 0; below min clears. */
/** The value after tapping − or + on a stepper, or undefined for no change. */
function stepped(hole, field, min, delta) {
  const v = hole[field];
  if (v === null) {
    if (delta > 0) return field === 'score' && hole.par ? hole.par : Math.max(1, min);
    return min === 0 ? 0 : undefined;
  }
  return v + delta < min ? null : v + delta;
}

function stepper(round, hole, field, min) {
  const bump = (delta) => {
    buzz();
    cancelAutoAdvance();
    const value = stepped(hole, field, min, delta);
    if (value === undefined) return;
    actions.setHoleField(round.currentHole, field, value);
    if (field === 'score' && value !== null) scheduleAfterScore(round, hole);
  };
  const val = el('div', { className: 'val', textContent: hole[field] === null ? '\u2013' : String(hole[field]) });
  const vs = field === 'score' ? vsPar(hole) : null;
  if (vs !== null) val.appendChild(el('small', { textContent: fmtVs(vs) }));
  return el('div', { className: 'ctl' }, [
    button('\u2212', () => bump(-1), { className: 'opt step', 'aria-label': 'Decrease ' + field }),
    val,
    button('+', () => bump(1), { className: 'opt step', 'aria-label': 'Increase ' + field })
  ]);
}

/** A small − n + counter for one drink type, logged on this hole. */
function drinkCounter(round, hole, field, emoji, name) {
  const bump = (delta) => {
    buzz();
    const value = stepped(hole, field, 0, delta);
    if (value !== undefined) actions.setHoleField(round.currentHole, field, value);
  };
  return el('div', { className: 'drink' }, [
    el('span', { className: 'emoji', textContent: emoji, 'aria-hidden': 'true' }),
    button('\u2212', () => bump(-1), { className: 'opt mini', 'aria-label': 'Decrease ' + name }),
    el('span', { className: 'dval', 'aria-label': name + ' this hole', textContent: String(hole[field] ?? 0) }),
    button('+', () => bump(1), { className: 'opt mini', 'aria-label': 'Increase ' + name })
  ]);
}

function drinksPanel(round, hole) {
  const s = summary(round);
  const ctl = el('div', { className: 'ctl drinks' }, [
    drinkCounter(round, hole, 'beers', '\ud83c\udf7a', 'beer'),
    drinkCounter(round, hole, 'soju', '\ud83e\udd43', 'soju')
  ]);
  const p = panel('Drinks', `Round: ${s.beers}\ud83c\udf7a ${s.soju}\ud83e\udd43`, ctl);
  p.classList.add('drinks-panel');
  return p;
}

function panel(label, sub, ctl) {
  const l = el('div', { className: 'plabel', textContent: label });
  if (sub) l.appendChild(el('span', { className: 'sub', textContent: sub }));
  return el('div', { className: 'panel' }, [l, ctl]);
}

function stripText(round) {
  const s = summary(round);
  if (!s.played) return 'No scores yet';
  return (
    'Through ' +
    s.played +
    ': Score ' +
    s.score +
    (s.vsHoles ? ' (' + fmtVs(s.vs) + ')' : '') +
    ' \u00b7 Putts ' +
    s.putts
  );
}

export function renderHole() {
  const round = currentRound();
  const i = round.currentHole;
  const hole = round.holes[i];
  const last = i === HOLES - 1;
  const view = root();
  clear(view);

  // Spacer balances the back button so the title stays centered.
  view.appendChild(
    el('div', { className: 'bar' }, [
      button('\u2039 Card', () => go('card'), { className: 'tool' }),
      el('div', { className: 'title', textContent: 'Hole ' + (i + 1) }),
      el('div', { className: 'spacer' })
    ])
  );
  view.appendChild(el('div', { className: 'strip', textContent: stripText(round) }));

  view.appendChild(
    panel(
      'Par',
      '',
      choiceRow(
        i,
        hole,
        'par',
        [3, 4, 5].map((p) => [p, String(p), 'Par ' + p])
      )
    )
  );

  if (showsFairwayRow(hole.par)) {
    view.appendChild(
      panel(
        'Fairway hit',
        'arrow = missed that way',
        choiceRow(i, hole, 'fairway', [
          ['hit', '\u2713', 'Fairway hit'],
          ['left', '\u2190', 'Missed left', true],
          ['right', '\u2192', 'Missed right', true],
          ['short', '\u2193', 'Missed short', true]
        ])
      )
    );
  }

  const target = scoringZoneTarget(hole.par);
  view.appendChild(
    panel(
      'Scoring Zone',
      target === null ? 'set par for target' : 'reach 100 in ' + target,
      choiceRow(i, hole, 'scoringZone', [
        ['pass', '\u2713', 'Scoring Zone passed'],
        ['fail', '\u2717', 'Scoring Zone failed', true]
      ])
    )
  );
  view.appendChild(
    panel(
      'Convert',
      'hole out in 3 from 100',
      choiceRow(i, hole, 'convert', [
        ['pass', '\u2713', 'Convert passed'],
        ['fail', '\u2717', 'Convert failed', true]
      ])
    )
  );
  view.appendChild(panel('Shanks', '', stepper(round, hole, 'shanks', 0)));
  view.appendChild(panel('Putts', '', stepper(round, hole, 'putts', 0)));
  view.appendChild(panel('Score', '', stepper(round, hole, 'score', 1)));
  if (state.settings.showDrinks) view.appendChild(drinksPanel(round, hole));

  const prev = button(
    '\u2190',
    () => {
      buzz();
      moveTo(i - 1);
    },
    { disabled: i === 0, 'aria-label': 'Previous hole' }
  );
  const next = button(
    last ? 'Finish' : '\u2192',
    () => {
      buzz();
      if (last) go('card');
      else moveTo(i + 1);
    },
    { 'aria-label': last ? 'Finish round' : 'Next hole', className: last ? 'finish' : '' }
  );
  view.appendChild(el('div', { className: 'holenav' }, [prev, next]));
}
