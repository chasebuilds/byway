// Official runs: a Weekly Gentle and Weekly Expert (same for everyone, picked by week),
// and a Daily Gentle and Expert for each state (pack picked by date).
import { hash32 } from "./seed.js";

export const DIFFS = ["easy", "hard"];

/** packs = index entries ({id,...}); returns the pack id for this date and difficulty. */
export function dailyPackId(packs, date, diff) {
  const ids = packs.map((p) => p.id).sort();
  let i = hash32(`daily:${diff}:${date}`) % ids.length;
  if (diff === "hard") { // Expert never lands on the same pack as Gentle that day
    const g = hash32(`daily:easy:${date}`) % ids.length;
    if (i === g) i = (i + 1) % ids.length;
  }
  return ids[i];
}

/** Both dailies for a date: {easy: packId, hard: packId}. */
export function dailiesFor(packs, date) {
  return { easy: dailyPackId(packs, date, "easy"), hard: dailyPackId(packs, date, "hard") };
}

/** Retry and Unlimited runs use a random past-or-present date key so prompts vary. */
export function randomDateKey(rnd = Math.random, base = "2026-12-01") {
  const d = new Date(Date.parse(base + "T00:00:00Z") + Math.floor(rnd() * 3000) * 86400000);
  return d.toISOString().slice(0, 10);
}

/** Monday (ISO date key) of the week containing date. */
export function weekKey(date) {
  const d = new Date(Date.parse(date + "T00:00:00Z"));
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
}

/** Pack for the Weekly run: any state and mode, picked by week. Expert never matches Gentle. */
export function weeklyPackId(packs, date, diff) {
  const w = weekKey(date), ids = packs.map((p) => p.id).sort();
  let i = hash32(`weekly:${diff}:${w}`) % ids.length;
  if (diff === "hard" && i === hash32(`weekly:easy:${w}`) % ids.length) i = (i + 1) % ids.length;
  return ids[i];
}

/** Pack for one state's daily run: its counties, towns or food, picked by date. */
export function stateDailyPackId(packs, abbr, date, diff) {
  abbr = abbr.toUpperCase(); // home links pass KY, routes pass ky: same pick either way
  const ids = packs.filter((p) => p.abbr.toLowerCase() === abbr.toLowerCase()).map((p) => p.id).sort();
  if (!ids.length) return null;
  let i = hash32(`stateday:${abbr}:${diff}:${date}`) % ids.length;
  if (diff === "hard" && ids.length > 1 && i === hash32(`stateday:${abbr}:easy:${date}`) % ids.length) i = (i + 1) % ids.length;
  return ids[i];
}

/** Result-storage id: weekly runs live apart from daily ones. */
export function runSid(packId, diff, scope) {
  return (scope === "weekly" ? "wk~" : "") + packId + (diff === "hard" ? "~h" : "");
}
