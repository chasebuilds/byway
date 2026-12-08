// The two official dailies: one Gentle, one Expert, the same for every player.
// The date picks which (state, mode) pack each daily uses; the pack picks the prompt.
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
