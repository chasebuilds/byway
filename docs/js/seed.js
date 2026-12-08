// Deterministic daily seeding. No Math.random anywhere in puzzle selection:
// the same date and pack give the same prompt for every player, on every device.

export const EPOCH = "2026-12-01"; // puzzle #1

/** FNV-1a, 32 bit. */
export function hash32(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** mulberry32: small fast PRNG, returns a function giving floats in [0,1). */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates with a string seed. Returns a new array. */
export function seededShuffle(arr, seedStr) {
  const rnd = mulberry32(hash32(seedStr));
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const pad = (n) => String(n).padStart(2, "0");

/** Local calendar date as YYYY-MM-DD. */
export function dateKey(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function isDateKey(s) {
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s + "T00:00:00Z"));
}

function utcDays(key) {
  return Math.round(Date.parse(key + "T00:00:00Z") / 86400000);
}

/** Puzzle number for a date key; EPOCH is #1. */
export function puzzleNumber(key) {
  return utcDays(key) - utcDays(EPOCH) + 1;
}

export function addDays(key, n) {
  const d = new Date((utcDays(key) + n) * 86400000);
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}

export function formatDate(key) {
  const d = new Date(key + "T12:00:00Z");
  return d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
}
