// Pick the prompt for a (pack, date, difficulty). Pure and deterministic.
import { hash32, seededShuffle, puzzleNumber } from "./seed.js";
import { candidates as counties, GENERATORS as GC, EASY as EC } from "./prompts-counties.js";
import { candidates as places, GENERATORS as GP, EASY as EP } from "./prompts-places.js";
import { candidates as food, GENERATORS as GF, EASY as EF } from "./prompts-food.js";

const KINDS = { counties, places, food };
const EASY_TYPES = { counties: EC, places: EP, food: EF };
export const GENERATOR_COUNT = GC.length + GP.length + GF.length;

export const DIFFICULTIES = {
  easy: { label: "Gentle", note: "Big answer pools: plenty of right answers" },
  hard: { label: "Expert", note: "Small answer pools: you have to know it" },
};

/** Gentle needs a big answer pool: at least 20% of the pack, between 8 and 25 answers. */
export const easyMin = (n) => Math.max(8, Math.min(Math.round(n * 0.2), 25));

export function allCandidates(pack, difficulty = "hard") {
  const f = KINDS[pack.kind];
  if (!f) throw new Error("unknown pack kind: " + pack.kind);
  const bounds = { min: difficulty === "easy" ? easyMin(pack.entities.length) : 6, maxShare: 0.5 };
  if (pack.kind === "food") bounds.min = difficulty === "easy" ? 10 : 5;
  const all = f(pack, bounds);
  return difficulty === "easy" ? all.filter((c) => EASY_TYPES[pack.kind].has(c.type)) : all;
}

/** Group candidates by prompt type id. */
export function byType(cands) {
  const m = new Map();
  for (const c of cands) {
    if (!m.has(c.type)) m.set(c.type, []);
    m.get(c.type).push(c);
  }
  return m;
}

/**
 * Types rotate through a seeded shuffle so a type does not repeat until every
 * other type has had a turn. Within a type the pick is a hash of the date.
 */
export function pickPrompt(pack, key, cache = null, difficulty = "hard") {
  const cands = cache || allCandidates(pack, difficulty);
  const groups = byType(cands);
  const types = [...groups.keys()].sort();
  const d = puzzleNumber(key);
  const T = types.length;
  const salt = `${pack.id}${difficulty === "easy" ? ":easy" : ""}`;
  const order = seededShuffle(types, `${salt}:cycle:${Math.floor(d / T)}`);
  const type = order[((d % T) + T) % T];
  const list = groups.get(type);
  const pick = list[hash32(`${salt}:${key}:${type}`) % list.length];
  return { ...pick, number: d, date: key, id: `${pack.id}:${key}`, typeCount: T, difficulty };
}
