// When to remind the golfer to back up. Pure functions, no DOM or storage.
import { summary } from './stats.js';

export const REMIND_AFTER_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

/** A short, stable fingerprint of the rounds data, to tell whether it changed since a backup. */
export function fingerprint(data) {
  const s = JSON.stringify(data.rounds);
  // FNV-1a, 32-bit. Not for security; just change detection.
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0') + ':' + s.length.toString(16);
}

/**
 * Whether to show a backup reminder: some round has at least 9 scored holes, the rounds changed
 * since the last backup, and that backup is at least REMIND_AFTER_DAYS old (or never happened).
 * @param {{ rounds: object[] }} data
 * @param {{ at: string, fingerprint: string } | null} lastBackup
 * @param {number} [now]
 * @returns {{ never: boolean, days: number } | null}
 */
export function backupReminder(data, lastBackup, now = Date.now()) {
  const worthKeeping = data.rounds.some((r) => summary(/** @type {any} */ (r)).played >= 9);
  if (!worthKeeping) return null;
  if (!lastBackup) return { never: true, days: 0 };
  if (lastBackup.fingerprint === fingerprint(data)) return null;
  const days = Math.floor((now - Date.parse(lastBackup.at)) / DAY_MS);
  return days >= REMIND_AFTER_DAYS ? { never: false, days } : null;
}
