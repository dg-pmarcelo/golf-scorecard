// Builders for test rounds in the app's stored format.

export const hole = (fields = {}) => ({ par: '', fw: '', g1: '', g2: '', putts: '', score: '', ...fields });

/** An 18-hole round; `first` fills holes from hole 1, the rest are blank. */
export function round(first = [], fields = {}) {
  const holes = Array.from({ length: 18 }, (_, i) => first[i] || hole());
  return { id: '1', name: '', date: '2026-01-01', hole: 0, holes, ...fields };
}
