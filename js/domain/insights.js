// Numbers for the Stats page. Pure functions over saved rounds (oldest first), no DOM.
import { HOLES, hasFairway, vsPar } from './rules.js';
import { summary } from './stats.js';

/** @typedef {import('../data/schema.js').Round} Round */

const rate = (n, d) => (d ? n / d : null);
const avg = (xs) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
const complete = (r) => summary(r).played === HOLES;

/**
 * One point per completed round (all 18 scored), oldest first.
 * vs is null unless every hole has par. Rates are 0..1 or null when there was no chance.
 * @param {Round[]} rounds
 */
export function roundSeries(rounds) {
  return rounds.filter(complete).map((r) => {
    const s = summary(r);
    return {
      id: r.id,
      date: r.date,
      name: r.name,
      score: s.score,
      vs: s.vsHoles === HOLES ? s.vs : null,
      putts: s.putts,
      shanks: s.shanks,
      fairwayRate: rate(s.fairways, s.fairwayChances),
      scoringZoneRate: s.scoringZone / HOLES,
      convertRate: s.convert / HOLES
    };
  });
}

/**
 * Average score relative to par for each par value, over every hole that has both par and score
 * (from any round, complete or not).
 * @param {Round[]} rounds
 * @returns {Array<{ par: number, holes: number, avgVs: number }>}  sorted by par
 */
export function scoringByPar(rounds) {
  const by = new Map();
  for (const r of rounds) {
    for (const h of r.holes) {
      const vs = vsPar(h);
      if (vs === null) continue;
      by.set(h.par, [...(by.get(h.par) || []), vs]);
    }
  }
  return [...by.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([par, v]) => ({ par, holes: v.length, avgVs: avg(v) ?? 0 }));
}

/**
 * Fairway results on par 4s and 5s where a fairway mark was recorded.
 * @param {Round[]} rounds
 */
export function fairwayResults(rounds) {
  const c = { hit: 0, left: 0, right: 0, short: 0 };
  for (const r of rounds) for (const h of r.holes) if (hasFairway(h.par) && h.fairway) c[h.fairway]++;
  const total = c.hit + c.left + c.right + c.short;
  const misses = total - c.hit;
  /** @type {'left' | 'right' | 'short' | null} */
  let mostMissed = null;
  for (const side of /** @type {const} */ (['left', 'right', 'short'])) {
    if (c[side] && (!mostMissed || c[side] > c[mostMissed])) mostMissed = side;
  }
  // A tie for most-missed side means there's no clear pattern.
  if (mostMissed && ['left', 'right', 'short'].filter((s) => c[s] === c[mostMissed]).length > 1) mostMissed = null;
  return {
    ...c,
    total,
    misses,
    hitRate: rate(c.hit, total),
    mostMissed,
    mostMissedShare: mostMissed ? c[mostMissed] / misses : null
  };
}

/**
 * Putting over every hole with putts entered.
 * @param {Round[]} rounds
 */
export function putting(rounds) {
  const putts = rounds.flatMap((r) => r.holes.map((h) => h.putts)).filter((p) => p !== null);
  const n = putts.length;
  return {
    holes: n,
    perHole: avg(putts),
    onePuttRate: rate(putts.filter((p) => p === 1).length, n),
    threePuttRate: rate(putts.filter((p) => p >= 3).length, n)
  };
}

/**
 * Best results: lowest completed round, lowest nine (all 9 holes scored), fewest putts in a
 * completed round. Earlier rounds win ties. Null when there's nothing to compare.
 * @param {Round[]} rounds
 */
export function bests(rounds) {
  /** @type {{ score: number, vs: number | null, date: string, name: string } | null} */
  let bestRound = null;
  /** @type {{ putts: number, date: string, name: string } | null} */
  let fewestPutts = null;
  /** @type {{ score: number, vs: number | null, side: 'Front' | 'Back', date: string, name: string } | null} */
  let bestNine = null;
  for (const r of rounds) {
    if (complete(r)) {
      const s = summary(r);
      const vs = s.vsHoles === HOLES ? s.vs : null;
      if (!bestRound || s.score < bestRound.score) bestRound = { score: s.score, vs, date: r.date, name: r.name };
      if (!fewestPutts || s.putts < fewestPutts.putts) fewestPutts = { putts: s.putts, date: r.date, name: r.name };
    }
    for (const [side, from] of /** @type {const} */ ([
      ['Front', 0],
      ['Back', 9]
    ])) {
      const nine = r.holes.slice(from, from + 9);
      if (!nine.every((h) => h.score)) continue;
      const score = nine.reduce((a, h) => a + (h.score || 0), 0);
      const vs = nine.every((h) => h.par) ? nine.reduce((a, h) => a + ((h.score || 0) - (h.par || 0)), 0) : null;
      if (!bestNine || score < bestNine.score) bestNine = { score, vs, side, date: r.date, name: r.name };
    }
  }
  return { bestRound, bestNine, fewestPutts };
}

/** Drinks logged on a hole. */
const drinksOn = (h) => (h.beers || 0) + (h.soju || 0);

export const DRINK_BUCKETS = [
  { label: '0 drinks', min: 0, max: 0 },
  { label: '1–2 drinks', min: 1, max: 2 },
  { label: '3+ drinks', min: 3, max: Infinity }
];

/**
 * Drinking vs scoring.
 * - perRound: beers and soju per completed round (oldest first).
 * - byDrinks: average strokes over par on holes played with 0, 1-2 or 3+ drinks so far that
 *   round (counting the hole's own drinks), over every hole with par and score.
 * - nines: per completed round with par on every hole, average drinks and strokes over par on the
 *   front and back nine. Null when there's no such round.
 * - any: whether any drink was logged at all.
 * @param {Round[]} rounds
 */
export function drinkInsights(rounds) {
  const perRound = rounds.filter(complete).map((r) => {
    const s = summary(r);
    return { id: r.id, date: r.date, beers: s.beers, soju: s.soju, total: s.beers + s.soju };
  });

  const buckets = DRINK_BUCKETS.map(() => /** @type {number[]} */ ([]));
  let any = false;
  for (const r of rounds) {
    let soFar = 0;
    for (const h of r.holes) {
      soFar += drinksOn(h);
      if (drinksOn(h)) any = true;
      const vs = vsPar(h);
      if (vs === null) continue;
      buckets[DRINK_BUCKETS.findIndex((b) => soFar >= b.min && soFar <= b.max)].push(vs);
    }
  }
  const byDrinks = DRINK_BUCKETS.map((b, i) => ({ label: b.label, holes: buckets[i].length, avgVs: avg(buckets[i]) }));

  const withPar = rounds.filter((r) => complete(r) && r.holes.every((h) => h.par));
  const nine = (from) => {
    const drinks = withPar.map((r) => r.holes.slice(from, from + 9).reduce((a, h) => a + drinksOn(h), 0));
    const vs = withPar.map((r) => r.holes.slice(from, from + 9).reduce((a, h) => a + (vsPar(h) ?? 0), 0));
    return { drinks: avg(drinks) ?? 0, vs: avg(vs) ?? 0 };
  };
  const nines = withPar.length ? { rounds: withPar.length, front: nine(0), back: nine(9) } : null;

  return { any, perRound, byDrinks, nines };
}
