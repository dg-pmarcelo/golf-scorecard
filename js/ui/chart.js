// A small SVG line chart for trends. Points with null values are skipped.
import { svgEl } from './dom.js';

/**
 * @param {Array<number | null>} values  oldest first
 * @param {string} label  accessible description
 * @param {{ lowerIsBetter?: boolean }} [opts]  draw lower values higher (e.g. score)
 * @returns {SVGSVGElement | null}  null with fewer than 2 points
 */
export function lineChart(values, label, { lowerIsBetter = false } = {}) {
  const pts = values.map((v, i) => [i, v]).filter(([, v]) => v !== null);
  if (pts.length < 2) return null;
  const vs = pts.map(([, v]) => /** @type {number} */ (v));
  const lo = Math.min(...vs);
  const hi = Math.max(...vs);
  const span = hi - lo || 1;
  const n = values.length;
  const x = (i) => 10 + i * (280 / Math.max(1, n - 1));
  // 10..60 vertically; higher values draw higher unless lower is better.
  const y = (v) => {
    if (hi === lo) return 35; // all equal: a flat line through the middle
    return lowerIsBetter ? 10 + ((v - lo) * 50) / span : 60 - ((v - lo) * 50) / span;
  };
  const svg = /** @type {SVGSVGElement} */ (svgEl('svg', { viewBox: '0 0 300 70', role: 'img', 'aria-label': label }));
  svg.appendChild(
    svgEl('polyline', {
      points: pts.map(([i, v]) => `${x(i)},${y(v)}`).join(' '),
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': '2'
    })
  );
  for (const [i, v] of pts) svg.appendChild(svgEl('circle', { cx: x(i), cy: y(v), r: '3', fill: 'currentColor' }));
  return svg;
}
