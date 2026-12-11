// CSV export. Pure functions, no DOM or storage.
import { hasFairway, vsPar } from '../domain/rules.js';

/**
 * Quote one CSV field. Text a spreadsheet would run as a formula (starting with
 * = + - @ tab or CR) gets an apostrophe prefix; plain integers like -1 are left alone.
 */
export function csvField(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+$/.test(s)) s = "'" + s;
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

export const CSV_HEADER = [
  'date',
  'round',
  'hole',
  'par',
  'fairway',
  'scoring_zone',
  'convert',
  'shanks',
  'putts',
  'score',
  'vs_par',
  'beers',
  'soju'
];

/**
 * One row per hole per round, in the order given. CRLF line endings, trailing newline.
 * Fairway is left blank on par 3s, where it doesn't count.
 */
export function toCsv(rounds) {
  const lines = [CSV_HEADER.join(',')];
  for (const r of rounds) {
    r.holes.forEach((h, i) => {
      const fairway = h.par !== null && !hasFairway(h.par) ? null : h.fairway;
      lines.push(
        [
          r.date,
          r.name,
          i + 1,
          h.par,
          fairway,
          h.scoringZone,
          h.convert,
          h.shanks,
          h.putts,
          h.score,
          vsPar(h),
          h.beers,
          h.soju
        ]
          .map(csvField)
          .join(',')
      );
    });
  }
  return lines.join('\r\n') + '\r\n';
}
