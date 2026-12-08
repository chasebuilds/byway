// localStorage wrapper plus streak maths. The storage object is injected so
// tests can use a plain Map-backed fake.
import { addDays } from "./seed.js";

const NS = "byway:v1:";

export function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => void m.set(k, String(v)), removeItem: (k) => void m.delete(k), keys: () => [...m.keys()] };
}

export function createStore(storage) {
  const safe = (fn, d) => { try { return fn(); } catch { return d; } };
  return {
    getResult: (pack, date) => safe(() => JSON.parse(storage.getItem(`${NS}res:${pack}:${date}`)), null),
    saveResult(pack, date, result) {
      safe(() => storage.setItem(`${NS}res:${pack}:${date}`, JSON.stringify(result)));
    },
    getProgress: (pack, date) => safe(() => JSON.parse(storage.getItem(`${NS}prog:${pack}:${date}`)), null),
    saveProgress: (pack, date, g) => safe(() => storage.setItem(`${NS}prog:${pack}:${date}`, JSON.stringify(g))),
    clearProgress: (pack, date) => safe(() => storage.removeItem(`${NS}prog:${pack}:${date}`)),
    getPref: (k, d = null) => safe(() => { const v = storage.getItem(NS + "pref:" + k); return v === null ? d : JSON.parse(v); }, d),
    setPref: (k, v) => safe(() => storage.setItem(NS + "pref:" + k, JSON.stringify(v))),
    /** Dates (any pack) on which the daily was finished on its own day. */
    liveDates() {
      const out = new Set();
      safe(() => {
        const keys = storage.keys ? storage.keys() : Object.keys(storage);
        for (const k of keys) {
          if (!k.startsWith(NS + "res:")) continue;
          const r = JSON.parse(storage.getItem(k));
          if (r && r.live) out.add(k.split(":").pop());
        }
      });
      return out;
    },
  };
}

/**
 * Current streak = consecutive days ending today (or yesterday, if today is
 * not played yet). Best = longest run anywhere in the set.
 */
export function computeStreak(dates, today) {
  const has = (d) => dates.has(d);
  let cur = 0;
  let d = has(today) ? today : addDays(today, -1);
  while (has(d)) { cur++; d = addDays(d, -1); }
  let best = 0;
  for (const s of dates) {
    if (has(addDays(s, -1))) continue; // not a run start
    let n = 0, x = s;
    while (has(x)) { n++; x = addDays(x, 1); }
    best = Math.max(best, n);
  }
  return { current: cur, best };
}
