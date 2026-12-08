// Filling a round's pars from a course or an earlier round. Pure functions, no DOM or storage.
import { HOLES } from './rules.js';

/**
 * The pars to write, by hole index. 18-hole courses fill every hole. 9-hole courses fill
 * holes 1-9, or all 18 when `repeatNine` (playing the 9 twice). No scorecard: [].
 * @param {{ pars: number[] | null }} course
 * @returns {number[]}
 */
export function parsToApply(course, { repeatNine = false } = {}) {
  const p = course.pars;
  if (!p) return [];
  if (p.length === 9 && repeatNine) return [...p, ...p];
  return p.slice(0, HOLES);
}

/**
 * True if writing `pars` (array where null means "leave alone") would change a par the
 * golfer already entered.
 * @param {{ holes: { par: number | null }[] }} round
 * @param {Array<number | null>} pars
 */
export function wouldOverwritePars(round, pars) {
  return pars.some((p, i) => p !== null && round.holes[i].par !== null && round.holes[i].par !== p);
}

const sameName = (a, b) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * Pars from the most recent other round with the same name that has any pars entered.
 * @param {Array<{ id: string, name: string, holes: { par: number | null }[] }>} rounds  oldest first
 * @param {{ id: string, name: string }} round  the round being filled
 * @returns {{ roundId: string, date?: string, pars: Array<number | null> } | null}
 */
export function lastParsFor(rounds, round) {
  if (!round.name.trim()) return null;
  for (let i = rounds.length - 1; i >= 0; i--) {
    const r = rounds[i];
    if (r.id === round.id || !sameName(r.name, round.name)) continue;
    const pars = r.holes.map((h) => h.par);
    if (pars.some((p) => p !== null)) return { roundId: r.id, date: /** @type {any} */ (r).date, pars };
  }
  return null;
}

/** True if the round already has exactly these pars wherever `pars` sets one. */
export const hasPars = (round, pars) => pars.every((p, i) => p === null || round.holes[i].par === p);
