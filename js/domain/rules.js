// Golf rules and small formatting helpers. Pure functions, no DOM or storage.

export const HOLES = 18;

// Rows in display order. type: 'num' = number entry, 'mark' = tap to cycle a mark.
// sum: 'sum' adds the numbers, 'count' counts passing marks.
export const ROWS = [
  { id: 'par', label: 'Par', type: 'num', sum: 'sum' },
  { id: 'fw', label: 'Fairway hit', type: 'mark', sum: 'count' },
  { id: 'g1', label: 'Scoring Zone', type: 'mark', sum: 'count' },
  { id: 'g2', label: 'Convert', type: 'mark', sum: 'count' },
  { id: 'putts', label: 'Putts', type: 'num', sum: 'sum' },
  { id: 'score', label: 'Score', type: 'num', sum: 'sum' }
];

export const rowById = (id) => ROWS.find((r) => r.id === id);

/** Parse a stored value as an integer; blank or invalid counts as 0. */
export function num(v) {
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? 0 : n;
}

/** Format a score relative to par: 0 -> "E", 2 -> "+2", -1 -> "-1". */
export function fmtVs(n) {
  if (n === 0) return 'E';
  return n > 0 ? '+' + n : String(n);
}

/** Fairways only count on holes with par above 3. */
export function hasFairway(par) {
  return num(par) > 3;
}

/**
 * Scoring Zone target: shots allowed to reach the 100-yard mark (par minus 2).
 * Par 5 -> 3, par 4 -> 2, par 3 -> 1. Returns null when par isn't set.
 */
export function scoringZoneTarget(par) {
  const p = num(par);
  return p >= 3 ? p - 2 : null;
}
