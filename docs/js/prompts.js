// Pick the prompt for a (pack, date). Pure and deterministic.
import { hash32, seededShuffle, puzzleNumber } from "./seed.js";
import { candidates } from "./prompts-counties.js";

const KINDS = { counties: candidates };

export function allCandidates(pack) {
  const f = KINDS[pack.kind];
  if (!f) throw new Error("unknown pack kind: " + pack.kind);
  return f(pack);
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
export function pickPrompt(pack, key, cache = null) {
  const cands = cache || allCandidates(pack);
  const groups = byType(cands);
  const types = [...groups.keys()].sort();
  const d = puzzleNumber(key);
  const T = types.length;
  const cycle = Math.floor(d / T);
  const order = seededShuffle(types, `${pack.id}:cycle:${cycle}`);
  const type = order[((d % T) + T) % T];
  const list = groups.get(type);
  const pick = list[hash32(`${pack.id}:${key}:${type}`) % list.length];
  return { ...pick, number: d, date: key, id: `${pack.id}:${key}`, typeCount: T };
}
