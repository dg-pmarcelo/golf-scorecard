// Loads saved OpenGolfAPI responses from tests/fixtures/opengolfapi/.
import fs from 'node:fs';
import path from 'node:path';

const dir = path.resolve(import.meta.dirname, '../fixtures/opengolfapi');

/** Parsed JSON of a fixture file. */
export const fixture = (name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));

/**
 * A fake fetch. `routes` maps a URL substring to a Response-like spec:
 * { status, body } or a function (url, init) returning one (may return a Promise).
 * Records calls in `.calls`.
 */
export function fakeFetch(routes) {
  const calls = [];
  const f = async (url, init = {}) => {
    calls.push(url);
    const key = Object.keys(routes).find((k) => url.includes(k));
    if (!key) throw new TypeError('no route for ' + url);
    const spec = typeof routes[key] === 'function' ? await routes[key](url, init) : routes[key];
    if (spec instanceof Error) throw spec;
    const { status = 200, body } = spec;
    return {
      status,
      ok: status >= 200 && status < 300,
      json: async () => (typeof body === 'string' ? JSON.parse(body) : body)
    };
  };
  f.calls = calls;
  return f;
}
