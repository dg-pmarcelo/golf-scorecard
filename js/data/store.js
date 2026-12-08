// The only code that touches persistent storage. Swapping localStorage for IndexedDB or a
// server means replacing this module; the rest of the app only calls these methods.
import { newData, validateData, validateSettings, defaultSettings } from './schema.js';

export const KEYS = {
  data: 'golf-scorecard:data',
  settings: 'golf-scorecard:settings'
};

/**
 * @param {Storage} storage  a localStorage-compatible object (injectable for tests)
 * @param {() => number} now
 */
export function createStore(storage = globalThis.localStorage, now = Date.now) {
  function read(key) {
    const raw = storage.getItem(key);
    if (raw === null) return { found: false };
    try {
      return { found: true, raw, value: JSON.parse(raw) };
    } catch {
      return { found: true, raw, value: undefined };
    }
  }

  // Keep unreadable data under a side key instead of overwriting it on the next save.
  function quarantine(key, raw) {
    try {
      storage.setItem(`${key}:unreadable:${now()}`, raw);
    } catch {
      // Storage full; nothing more we can do.
    }
  }

  return {
    loadData() {
      const r = read(KEYS.data);
      if (!r.found) return newData(now());
      try {
        return validateData(r.value);
      } catch {
        quarantine(KEYS.data, r.raw);
        return newData(now());
      }
    },

    saveData(data) {
      storage.setItem(KEYS.data, JSON.stringify(data));
    },

    loadSettings() {
      const r = read(KEYS.settings);
      return r.found ? validateSettings(r.value) : defaultSettings();
    },

    saveSettings(settings) {
      storage.setItem(KEYS.settings, JSON.stringify(settings));
    }
  };
}

/**
 * Ask the browser not to evict this site's storage when space is low.
 * Best effort: browsers may decline, and older ones lack the API.
 */
export async function requestPersistence(nav = globalThis.navigator) {
  try {
    if (!nav?.storage?.persist) return false;
    if (await nav.storage.persisted()) return true;
    return await nav.storage.persist();
  } catch {
    return false;
  }
}
