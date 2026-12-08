// CSV export. Pure functions, no DOM or storage.
import { num } from '../domain/rules.js';

/**
 * Quote one CSV field. Text a spreadsheet would run as a formula (starting with
 * = + - @ tab or CR) gets an apostrophe prefix; plain integers like -1 are left alone.
 */
export function csvField(v) {
  let s = String(v == null ? '' : v);
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

const FAIRWAY = { ok: 'hit', left: 'left', right: 'right', down: 'short', no: 'miss' };
const GAME = { ok: 'pass', no: 'fail' };

export const CSV_HEADER = ['date', 'round', 'hole', 'par', 'fairway', 'scoring_zone', 'convert', 'putts', 'score', 'vs_par'];

/** One row per hole per round, in the order given. CRLF line endings, trailing newline. */
export function toCsv(rounds) {
  const lines = [CSV_HEADER.join(',')];
  for (const r of rounds) {
    r.holes.forEach((h, i) => {
      const par = num(h.par);
      const sc = num(h.score);
      lines.push(
        [
          r.date,
          r.name,
          i + 1,
          h.par,
          par === 3 ? '' : FAIRWAY[h.fw] || '',
          GAME[h.g1] || '',
          GAME[h.g2] || '',
          h.putts,
          h.score,
          par && sc ? sc - par : ''
        ]
          .map(csvField)
          .join(',')
      );
    });
  }
  return lines.join('\r\n') + '\r\n';
}
