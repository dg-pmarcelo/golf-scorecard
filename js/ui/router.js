// Hash routing between screens: #hole (default), #card, #history, #stats, #settings.
// Each screen is a <section id="view-NAME">. Element ids must not equal a view name,
// or the browser scrolls to that element when the hash changes.

export const VIEWS = ['hole', 'card', 'history', 'stats', 'settings'];

import { byId } from './dom.js';

let current = 'hole';
/** @type {(name: string) => void} */
let renderView = () => {};
/** @type {Array<() => void>} */
const leaveHandlers = [];

export const currentView = () => current;

/**
 * Run `fn` whenever the user navigates (used to cancel pending timers).
 * @param {() => void} fn
 */
export const onNavigate = (fn) => leaveHandlers.push(fn);

/**
 * Show `name`, re-rendering it even if it is already showing.
 * @param {string} name
 */
export function go(name) {
  leaveHandlers.forEach((fn) => fn());
  if (location.hash === '#' + name) route();
  else location.hash = '#' + name; // triggers route() via hashchange
}

/** Re-render the screen that is showing. */
export const refresh = () => renderView(current);

function route() {
  const h = location.hash.slice(1);
  current = VIEWS.includes(h) ? h : 'hole';
  for (const v of VIEWS) byId('view-' + v).hidden = v !== current;
  renderView(current);
  window.scrollTo(0, 0);
}

/**
 * Start routing. `render(name)` draws a screen.
 * @param {(name: string) => void} render
 */
export function startRouter(render) {
  renderView = render;
  window.addEventListener('hashchange', route);
  for (const b of document.querySelectorAll('[data-go]'))
    b.addEventListener('click', () => go(b.getAttribute('data-go') || 'hole'));
  route();
}
