// Tiny DOM helpers. Text always goes in as text nodes, never as HTML.

/**
 * Create an element. `attrs` keys starting with aria- or data- (and `role`) become attributes;
 * everything else is set as a property (className, textContent, onclick, disabled...).
 */
export function el(tag, attrs = {}, children = []) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith('aria-') || k.startsWith('data-') || k === 'role') e.setAttribute(k, v);
    else e[k] = v;
  }
  for (const c of children) e.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  return e;
}

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Create an SVG element with attributes. */
export function svgEl(tag, attrs = {}) {
  const e = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
}

/** A button that runs `onClick`. */
export function button(text, onClick, attrs = {}) {
  const b = el('button', { type: 'button', textContent: text, ...attrs });
  b.addEventListener('click', onClick);
  return b;
}

/** Empty a container. */
export const clear = (node) => node.replaceChildren();
