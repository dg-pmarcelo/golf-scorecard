// Feedback effects: haptics, keeping the screen awake, and score celebrations.
import { vsPar } from '../domain/rules.js';
import { el } from './dom.js';

/** Short vibration where supported (Android; iOS Safari has no vibration API). */
export const buzz = () => navigator.vibrate?.(10);

/** Keep the screen on during a round (re-requested after the app comes back to the front). */
export function keepScreenAwake() {
  /** @type {WakeLockSentinel | null} */
  let lock = null;
  let pending = false;
  const request = () => {
    if (!navigator.wakeLock || lock || pending) return;
    pending = true;
    navigator.wakeLock
      .request('screen')
      .then((l) => {
        lock = l;
        l.addEventListener('release', () => (lock = null));
      })
      .catch(() => {})
      .finally(() => (pending = false));
  };
  // Browsers only grant the lock after a user gesture.
  document.addEventListener('pointerdown', request);
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && request());
}

// ---------- celebrations ----------
const EFFECT_MS = 1800;
const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: false };

function overlay(className, text, attrs = {}) {
  const n = el('div', { className, textContent: text, ...attrs });
  document.body.appendChild(n);
  setTimeout(() => n.remove(), EFFECT_MS);
  return n;
}

const fx = (kind, text = '') => overlay('fx ' + kind, text, { 'aria-hidden': 'true' });
const banner = (text) => overlay('fx-banner', text, { role: 'status' });

function confetti(count) {
  const colors = ['#22c55e', '#fbbf24', '#3b82f6', '#ef4444', '#a855f7', '#f97316'];
  for (let i = 0; i < count; i++) {
    const p = fx('confetti');
    const angle = Math.random() * Math.PI * 2;
    const dist = 120 + Math.random() * 220;
    p.style.background = colors[i % colors.length];
    p.style.setProperty('--dx', Math.round(Math.cos(angle) * dist) + 'px');
    p.style.setProperty('--dy', Math.round(Math.sin(angle) * dist - 80) + 'px');
    p.style.setProperty('--rot', Math.round(Math.random() * 720 - 360) + 'deg');
    p.style.animationDelay = Math.round(Math.random() * 120) + 'ms';
  }
}

/** Plays the effect for a hole's score (par or better). Returns true when one played. */
export function celebrate(hole, enabled) {
  const vs = vsPar(hole);
  if (!enabled || reduceMotion.matches || vs === null) return false;
  if (hole.score === 1) {
    confetti(80);
    fx('pop', '\u26f3');
    banner('Hole in one!');
  } else if (vs <= -2) {
    fx('pop', '\ud83e\udd85');
    banner(vs === -2 ? 'Eagle!' : 'Albatross!');
  } else if (vs === -1) {
    fx('fly', '\ud83d\udc26');
    banner('Birdie!');
  } else if (vs === 0) {
    confetti(40);
    banner('Par');
  } else {
    return false;
  }
  return true;
}
