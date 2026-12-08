// Builders for test rounds in the saved format (see js/data/schema.js).
import { newHole } from '../../js/data/schema.js';

export const hole = (fields = {}) => ({ ...newHole(), ...fields });

/** An 18-hole round; `first` fills holes from hole 1, the rest are blank. */
export function round(first = [], fields = {}) {
  const holes = Array.from({ length: 18 }, (_, i) => first[i] || hole());
  return { id: '1', name: '', date: '2026-01-01', currentHole: 0, holes, ...fields };
}

/** An in-memory stand-in for localStorage. */
export function memoryStorage(initial = {}) {
  const m = new Map(Object.entries(initial));
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
    map: m
  };
}
