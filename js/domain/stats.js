// Totals and statistics over rounds. Pure functions, no DOM or storage.
import { HOLES, num, hasFairway } from './rules.js';

/**
 * Total of one row across holes [from, to). Number rows add up; mark rows count passes.
 * Fairway marks only count on holes that have a fairway (par above 3).
 */
export function total(round, row, from = 0, to = HOLES) {
  let t = 0;
  for (let i = from; i < to; i++) {
    const hole = round.holes[i];
    if (row.id === 'fw' && !hasFairway(hole.par)) continue;
    const v = hole[row.id];
    t += row.sum === 'count' ? (v === 'ok' ? 1 : 0) : num(v);
  }
  return t;
}

/**
 * Running summary of a round.
 * played/score/vs/fwElig only consider holes with a score entered; vsHoles also needs par.
 */
export function summary(round) {
  const s = { played: 0, score: 0, putts: 0, vs: 0, vsHoles: 0, fw: 0, fwElig: 0, g1: 0, g2: 0 };
  for (const h of round.holes) {
    const sc = num(h.score);
    const par = num(h.par);
    s.putts += num(h.putts);
    if (h.g1 === 'ok') s.g1++;
    if (h.g2 === 'ok') s.g2++;
    if (hasFairway(par) && h.fw === 'ok') s.fw++;
    if (sc > 0) {
      s.played++;
      s.score += sc;
      if (par > 0) {
        s.vs += sc - par;
        s.vsHoles++;
      }
      if (hasFairway(par)) s.fwElig++;
    }
  }
  return s;
}

/** Number of holes in a round that have a fairway (par above 3). */
export function fairwayHoles(round) {
  return round.holes.filter((h) => hasFairway(h.par)).length;
}

const ratio = (a, b) => (b ? a / b : null);

/**
 * Stats across completed rounds (all 18 holes scored), oldest first.
 * Returns null when no round is complete. Rates are 0..1, or null when undefined.
 */
export function completedStats(rounds) {
  const done = rounds.map(summary).filter((s) => s.played === HOLES);
  if (!done.length) return null;
  const n = done.length;
  const sum = (k) => done.reduce((a, s) => a + s[k], 0);
  const withPar = done.filter((s) => s.vsHoles === HOLES);
  return {
    rounds: n,
    avgScore: sum('score') / n,
    avgVs: withPar.length ? withPar.reduce((a, s) => a + s.vs, 0) / withPar.length : null,
    avgPutts: sum('putts') / n,
    fairwayRate: ratio(sum('fw'), sum('fwElig')),
    scoringZoneRate: sum('g1') / (HOLES * n),
    convertRate: sum('g2') / (HOLES * n),
    scores: done.map((s) => s.score)
  };
}
