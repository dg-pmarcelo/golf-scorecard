// Tiny DOM helpers. Text always goes in as text nodes, never as HTML.

/**
 * Create an element. `attrs` keys starting with aria- or data- (and `role`) become attributes;
 * everything else is set as a property (className, textContent, onclick, disabled...).
 * @template {keyof HTMLElementTagNameMap} K
 * @param {K} tag
 * @param {Record<string, any>} [attrs]
 * @param {Array<Node | string>} [children]
 * @returns {HTMLElementTagNameMap[K]}
 */
export function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role') e.setAttribute(k, v);
    else /** @type {any} */ (e)[k] = v;
  }
  for (const c of children) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
}

/**
 * The element with this id, which must exist in index.html.
 * @template {HTMLElement} [T=HTMLElement]
 * @param {string} id
 * @param {new () => T} [type]  expected element class, e.g. HTMLInputElement
 * @returns {T}
 */
export function byId(id, type) {
  const e = document.getElementById(id);
  if (!e || (type && !(e instanceof type))) throw new Error(`index.html is missing #${id}`);
  return /** @type {T} */ (e);
}

/**
 * The first element matching `selector`, which must exist.
 * @template {Element} [T=HTMLElement]
 * @param {string} selector
 * @param {new () => T} [type]
 * @returns {T}
 */
export function one(selector, type) {
  const e = document.querySelector(selector);
  if (!e || (type && !(e instanceof type))) throw new Error(`no element matches ${selector}`);
  return /** @type {T} */ (e);
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/**
 * Create an SVG element with attributes.
 * @param {string} tag
 * @param {Record<string, string | number>} [attrs]
 */
export function svgEl(tag, attrs = {}) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  return e;
}

/**
 * A button that runs `onClick`.
 * @param {string} text
 * @param {(e: MouseEvent) => void} onClick
 * @param {Record<string, any>} [attrs]
 */
export function button(text, onClick, attrs = {}) {
  const b = el('button', { type: 'button', textContent: text, ...attrs });
  b.addEventListener('click', onClick);
  return b;
}

/**
 * Empty a container.
 * @param {Element} node
 */
export const clear = (node) => node.replaceChildren();
