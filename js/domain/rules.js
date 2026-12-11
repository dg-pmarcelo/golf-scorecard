// Golf rules and small formatting helpers. Pure functions, no DOM or storage.

export const HOLES = 18;

// Rows in display order. Hole fields use the same ids (see js/data/schema.js).
// type: 'num' = number entry, 'mark' = tap to cycle through `cycle`.
// sum: 'sum' adds the numbers; 'count' counts holes whose mark equals `pass`.
// zeroOk: 0 is a real entry (otherwise a typed 0 counts as blank).
// drink: hidden when the Drinks setting is off.
export const ROWS = [
  { id: 'par', label: 'Par', type: 'num', sum: 'sum' },
  {
    id: 'fairway',
    label: 'Fairway hit',
    type: 'mark',
    sum: 'count',
    pass: 'hit',
    cycle: [null, 'hit', 'left', 'right', 'short']
  },
  { id: 'scoringZone', label: 'Scoring Zone', type: 'mark', sum: 'count', pass: 'pass', cycle: [null, 'pass', 'fail'] },
  { id: 'convert', label: 'Convert', type: 'mark', sum: 'count', pass: 'pass', cycle: [null, 'pass', 'fail'] },
  { id: 'shanks', label: 'Shanks', type: 'num', sum: 'sum', zeroOk: true },
  { id: 'putts', label: 'Putts', type: 'num', sum: 'sum', zeroOk: true },
  { id: 'score', label: 'Score', type: 'num', sum: 'sum' },
  { id: 'beers', label: 'Beer', type: 'num', sum: 'sum', zeroOk: true, drink: true },
  { id: 'soju', label: 'Soju', type: 'num', sum: 'sum', zeroOk: true, drink: true }
];

export const rowById = (id) => ROWS.find((r) => r.id === id);

/** The mark after `value` when tapping a mark cell; wraps back to blank (null). */
export function nextMark(row, value) {
  const i = row.cycle.indexOf(value);
  return row.cycle[(i + 1) % row.cycle.length];
}

/** A stored number, or 0 when blank. */
export const num = (v) => (Number.isInteger(v) ? v : 0);

/** Format a score relative to par: 0 -> "E", 2 -> "+2", -1 -> "-1". */
export function fmtVs(n) {
  if (n === 0) return 'E';
  return n > 0 ? '+' + n : String(n);
}

/** Fairways only count on holes with par above 3. */
export const hasFairway = (par) => num(par) > 3;

/** The fairway row is hidden only on par 3s (it shows while par is unset). */
export const showsFairwayRow = (par) => par !== 3;

/**
 * Scoring Zone target: shots allowed to reach the 100-yard mark (par minus 2).
 * Par 5 -> 3, par 4 -> 2, par 3 -> 1. Returns null when par isn't set.
 */
export function scoringZoneTarget(par) {
  const p = num(par);
  return p >= 3 ? p - 2 : null;
}

/** Score relative to par, or null unless both are set. */
export const vsPar = (hole) => (hole.par && hole.score ? hole.score - hole.par : null);
