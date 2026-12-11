// Totals and statistics over rounds. Pure functions, no DOM or storage.
import { HOLES, num, hasFairway, vsPar } from './rules.js';

/**
 * Total of one row across holes [from, to). Number rows add up; mark rows count passes.
 * Fairway marks only count on holes that have a fairway (par above 3).
 */
export function total(round, row, from = 0, to = HOLES) {
  let t = 0;
  for (let i = from; i < to; i++) {
    const hole = round.holes[i];
    if (row.id === 'fairway' && !hasFairway(hole.par)) continue;
    const v = hole[row.id];
    t += row.sum === 'count' ? (v === row.pass ? 1 : 0) : num(v);
  }
  return t;
}

/**
 * Running summary of a round.
 * played/score/fairwayChances only consider holes with a score; vs/vsHoles also need par.
 */
export function summary(round) {
  const s = {
    played: 0,
    score: 0,
    shanks: 0,
    beers: 0,
    soju: 0,
    putts: 0,
    vs: 0,
    vsHoles: 0,
    fairways: 0,
    fairwayChances: 0,
    scoringZone: 0,
    convert: 0
  };
  for (const h of round.holes) {
    s.shanks += num(h.shanks);
    s.beers += num(h.beers);
    s.soju += num(h.soju);
    s.putts += num(h.putts);
    if (h.scoringZone === 'pass') s.scoringZone++;
    if (h.convert === 'pass') s.convert++;
    if (hasFairway(h.par) && h.fairway === 'hit') s.fairways++;
    if (h.score) {
      s.played++;
      s.score += h.score;
      const vs = vsPar(h);
      if (vs !== null) {
        s.vs += vs;
        s.vsHoles++;
      }
      if (hasFairway(h.par)) s.fairwayChances++;
    }
  }
  return s;
}

/** Number of holes in a round that have a fairway (par above 3). */
export const fairwayHoles = (round) => round.holes.filter((h) => hasFairway(h.par)).length;

const ratio = (a, b) => (b ? a / b : null);

/**
 * Stats across completed rounds (all 18 holes scored), in the order given.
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
    avgShanks: sum('shanks') / n,
    avgPutts: sum('putts') / n,
    fairwayRate: ratio(sum('fairways'), sum('fairwayChances')),
    scoringZoneRate: sum('scoringZone') / (HOLES * n),
    convertRate: sum('convert') / (HOLES * n),
    scores: done.map((s) => s.score)
  };
}
