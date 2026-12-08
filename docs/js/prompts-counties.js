// Prompt generators for the "counties" pack kind.
// Every answer list is computed from the pack data. Nothing is typed by hand
// except the human wording around it and the lookup of state names for labels.

export const STATE_NAMES = {
  AL: "Alabama", AR: "Arkansas", DC: "Washington, D.C.", GA: "Georgia", IL: "Illinois", IN: "Indiana",
  KY: "Kentucky", MD: "Maryland", MO: "Missouri", NC: "North Carolina", OH: "Ohio", PA: "Pennsylvania",
  TN: "Tennessee", VA: "Virginia", WV: "West Virginia", MS: "Mississippi", LA: "Louisiana", NY: "New York",
  NJ: "New Jersey", OR: "Oregon", NV: "Nevada", AZ: "Arizona", DE: "Delaware", MI: "Michigan", WI: "Wisconsin", IA: "Iowa", KS: "Kansas",
};

const fmt = (n) => n.toLocaleString("en-US");
const letters = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
const first = (s) => letters(s)[0] || "";
const ids = (list) => list.map((e) => e.id);
const cap = (s) => s.toUpperCase();

/** A generator: {id, make(ctx) -> [{key, text, answers:[id]}]}. ctx = {E, S, byId, label}. */
const G = [];
const add = (id, make) => G.push({ id, make });

const where = (c) => `in ${c.S}`;

// 1. borders another state
add("borders-state", (c) => {
  const states = [...new Set(c.E.flatMap((e) => e.outStates))];
  return states.map((st) => ({
    key: st,
    text: `Name a ${c.one} ${where(c)} that borders ${STATE_NAMES[st] || st}`,
    answers: ids(c.E.filter((e) => e.outStates.includes(st))),
  }));
});
// 2. borders any other state
add("borders-any-state", (c) => [{ key: "any", text: `Name a ${c.one} ${where(c)} that touches another state`, answers: ids(c.E.filter((e) => e.outStates.length)) }]);
// 3. borders no other state
add("interior", (c) => [{ key: "interior", text: `Name a ${c.one} ${where(c)} that does not touch any other state`, answers: ids(c.E.filter((e) => !e.outStates.length)) }]);
// 4. population under N
add("pop-under", (c) => [5000, 8000, 10000, 12000, 15000, 20000, 25000, 30000, 40000, 50000].map((n) => ({
  key: "u" + n, text: `Name a ${c.one} ${where(c)} with fewer than ${fmt(n)} people`, answers: ids(c.E.filter((e) => e.pop < n)) })));
// 5. population over N
add("pop-over", (c) => [40000, 60000, 80000, 100000, 150000, 200000, 300000].map((n) => ({
  key: "o" + n, text: `Name a ${c.one} ${where(c)} with more than ${fmt(n)} people`, answers: ids(c.E.filter((e) => e.pop > n)) })));
// 6. population band
add("pop-between", (c) => [[10000, 20000], [20000, 40000], [30000, 60000], [15000, 30000], [40000, 100000]].map(([a, b]) => ({
  key: `b${a}-${b}`, text: `Name a ${c.one} ${where(c)} with between ${fmt(a)} and ${fmt(b)} people (inclusive)`, answers: ids(c.E.filter((e) => e.pop >= a && e.pop <= b)) })));
// 7. starts with letter
add("starts-with", (c) => [..."abcdefghijklmnopqrstuvwxyz"].map((l) => ({
  key: l, text: `Name a ${c.one} ${where(c)} whose name starts with ${cap(l)}`, answers: ids(c.E.filter((e) => first(e.name) === l)) })));
// 8. ends with letter
add("ends-with", (c) => [..."abcdefghijklmnopqrstuvwxyz"].map((l) => ({
  key: l, text: `Name a ${c.one} ${where(c)} whose name ends with ${cap(l)}`, answers: ids(c.E.filter((e) => letters(e.name).endsWith(l))) })));
// 9. neighbours of a named county
add("neighbors-of", (c) => c.E.filter((e) => e.nbrs.length >= 4).map((e) => ({
  key: e.id, text: `Name a ${c.one} that borders ${e.full}`, answers: e.nbrs.filter((n) => c.byId.has(n)) })));
// 10. two steps away
add("two-away", (c) => c.E.filter((e) => e.nbrs.length >= 3).map((e) => {
  const one = new Set([e.id, ...e.nbrs]);
  const two = new Set();
  for (const n of e.nbrs) for (const m of (c.byId.get(n)?.nbrs || [])) if (!one.has(m) && c.byId.has(m)) two.add(m);
  return { key: e.id, text: `Name a ${c.one} exactly two steps from ${e.full} (it touches a neighbour of ${e.name}, not ${e.name} itself)`, answers: [...two] };
}));
// 11. compass region
add("region", (c) => [...new Set(c.E.map((e) => e.region))].map((r) => ({
  key: r, text: `Name a ${c.one} in the ${r} part of ${c.S}`, answers: ids(c.E.filter((e) => e.region === r)) })));
// 12-13. name length
add("short-name", (c) => [5, 6].map((n) => ({ key: "s" + n, text: `Name a ${c.one} ${where(c)} whose name has ${n} letters or fewer`, answers: ids(c.E.filter((e) => letters(e.name).length <= n)) })));
add("long-name", (c) => [9, 10, 11].map((n) => ({ key: "l" + n, text: `Name a ${c.one} ${where(c)} whose name has ${n} letters or more`, answers: ids(c.E.filter((e) => letters(e.name).length >= n)) })));
// 14. exact length
add("exact-length", (c) => [4, 5, 6, 7, 8].map((n) => ({ key: "x" + n, text: `Name a ${c.one} ${where(c)} whose name has exactly ${n} letters`, answers: ids(c.E.filter((e) => letters(e.name).length === n)) })));
// 15. multiword
add("multi-word", (c) => [{ key: "mw", text: `Name a ${c.one} ${where(c)} whose name is more than one word`, answers: ids(c.E.filter((e) => e.name.trim().split(/\s+/).length > 1)) }]);
// 16. contains letter
add("has-letter", (c) => [..."zqxjkwyvfbgph"].map((l) => ({
  key: l, text: `Name a ${c.one} ${where(c)} with the letter ${cap(l)} in its name`, answers: ids(c.E.filter((e) => letters(e.name).includes(l))) })));
// 17. lacks letter
add("lacks-letter", (c) => [..."aeiourst"].map((l) => ({
  key: l, text: `Name a ${c.one} ${where(c)} with no letter ${cap(l)} in its name`, answers: ids(c.E.filter((e) => !letters(e.name).includes(l))) })));
// 18. starts with vowel
add("vowel-start", (c) => [{ key: "v", text: `Name a ${c.one} ${where(c)} whose name starts with a vowel`, answers: ids(c.E.filter((e) => "aeiou".includes(first(e.name)))) }]);
// 19. double letter
add("double-letter", (c) => [{ key: "dbl", text: `Name a ${c.one} ${where(c)} with a double letter in its name`, answers: ids(c.E.filter((e) => /(.)\1/.test(letters(e.name)))) }]);
// 20. suffix
add("suffix", (c) => ["ton", "son", "ford", "land", "ville", "ell", "er", "ing", "ey", "wood", "ia", "an"].map((s) => ({
  key: s, text: `Name a ${c.one} ${where(c)} whose name ends in "-${s}"`, answers: ids(c.E.filter((e) => letters(e.name).endsWith(s))) })));
// 21. two-letter prefix
add("prefix", (c) => {
  const set = new Set(c.E.map((e) => letters(e.name).slice(0, 2)));
  return [...set].map((p) => ({ key: p, text: `Name a ${c.one} ${where(c)} whose name starts with "${p[0].toUpperCase() + p[1]}"`, answers: ids(c.E.filter((e) => letters(e.name).startsWith(p))) }));
});
// 22. seat starts with letter
add("seat-starts", (c) => [..."abcdefghijklmnopqrstuvwxyz"].map((l) => ({
  key: l, text: `Name a ${c.one} ${where(c)} whose seat starts with ${cap(l)}`, answers: ids(c.E.filter((e) => e.seat && first(e.seat) === l)) })));
// 23-24. seat shares name
add("seat-same", (c) => [{ key: "same", text: `Name a ${c.one} ${where(c)} whose seat has the same name as the ${c.one}`, answers: ids(c.E.filter((e) => e.seat && letters(e.seat) === letters(e.name.replace(/ city$/, "")))) }]);
add("seat-different", (c) => [{ key: "diff", text: `Name a ${c.one} ${where(c)} whose seat is named something different from the ${c.one}`, answers: ids(c.E.filter((e) => e.seat && letters(e.seat) !== letters(e.name.replace(/ city$/, "")))) }]);
// 25. seat length
add("seat-long", (c) => [{ key: "sl", text: `Name a ${c.one} ${where(c)} whose seat has 10 letters or more`, answers: ids(c.E.filter((e) => e.seat && letters(e.seat).length >= 10)) }]);
// 26-27. top/bottom by population
const rankSets = (key, label, dir) => (c) => [8, 10, 12, 15, 20].map((n) => {
  const sorted = c.E.slice().sort((a, b) => dir * (a[key] - b[key]));
  return { key: "n" + n, text: `Name a ${c.one} that is one of the ${n} ${label} in ${c.S}`, answers: ids(sorted.slice(0, n)) };
});
add("top-pop", rankSets("pop", "most populous", -1));
add("bottom-pop", rankSets("pop", "least populous", 1));
// 28-29. land area
add("top-area", rankSets("area", "largest by land area", -1));
add("bottom-area", rankSets("area", "smallest by land area", 1));
// 30-31. density
add("dense", (c) => [100, 200, 400, 1000].map((n) => ({ key: "d" + n, text: `Name a ${c.one} ${where(c)} with more than ${fmt(n)} people per square mile`, answers: ids(c.E.filter((e) => e.pop / e.area > n)) })));
add("sparse", (c) => [15, 25, 40, 60].map((n) => ({ key: "p" + n, text: `Name a ${c.one} ${where(c)} with fewer than ${n} people per square mile`, answers: ids(c.E.filter((e) => e.pop / e.area < n)) })));
// 32-33. neighbour count
add("degree-exact", (c) => [3, 4, 5, 6, 7, 8].map((n) => ({ key: "k" + n, text: `Name a ${c.one} ${where(c)} that touches exactly ${n} other ${c.many} in ${c.S}`, answers: ids(c.E.filter((e) => e.nbrs.length === n)) })));
add("degree-min", (c) => [6, 7, 8].map((n) => ({ key: "m" + n, text: `Name a ${c.one} ${where(c)} that touches ${n} or more other ${c.many} in ${c.S}`, answers: ids(c.E.filter((e) => e.nbrs.length >= n)) })));
// 34. touches a big county
add("touches-big", (c) => [50000, 100000, 200000].map((n) => ({
  key: "t" + n, text: `Name a ${c.one} ${where(c)} that touches a ${c.one} with more than ${fmt(n)} people`,
  answers: ids(c.E.filter((e) => e.nbrs.some((m) => (c.byId.get(m)?.pop || 0) > n))) })));
// 35-38. compass extremes
const extreme = (key, label, dir) => (c) => [10, 12, 15].map((n) => ({
  key: "e" + n, text: `Name a ${c.one} that is one of the ${n} ${label} in ${c.S}`,
  answers: ids(c.E.slice().sort((a, b) => dir * (a[key] - b[key])).slice(0, n)) }));
add("northmost", extreme("lat", "northernmost", -1));
add("southmost", extreme("lat", "southernmost", 1));
add("eastmost", extreme("lon", "easternmost", -1));
add("westmost", extreme("lon", "westernmost", 1));
// 39-40. alphabetical edges
add("alpha-first", (c) => [10, 15].map((n) => ({ key: "a" + n, text: `Name a ${c.one} that is among the first ${n} ${c.many} in ${c.S} alphabetically`, answers: ids(c.E.slice().sort((a, b) => a.name.localeCompare(b.name, "en")).slice(0, n)) })));
add("alpha-last", (c) => [10, 15].map((n) => ({ key: "z" + n, text: `Name a ${c.one} that is among the last ${n} ${c.many} in ${c.S} alphabetically`, answers: ids(c.E.slice().sort((a, b) => b.name.localeCompare(a.name, "en")).slice(0, n)) })));
// 41. neighbours a named state's county that also borders another state: border both
add("borders-two-states", (c) => {
  const out = [];
  const states = [...new Set(c.E.flatMap((e) => e.outStates))];
  for (let i = 0; i < states.length; i++) for (let j = i + 1; j < states.length; j++) {
    out.push({ key: states[i] + states[j], text: `Name a ${c.one} ${where(c)} that touches ${STATE_NAMES[states[i]] || states[i]} or ${STATE_NAMES[states[j]] || states[j]}`,
      answers: ids(c.E.filter((e) => e.outStates.includes(states[i]) || e.outStates.includes(states[j]))) });
  }
  return out;
});
// 42. mid-sized cluster: pop rank odd-position fun: population over the state median
add("above-median", (c) => {
  const s = c.E.map((e) => e.pop).sort((a, b) => a - b);
  const med = s[Math.floor(s.length / 2)];
  return [{ key: "med+", text: `Name a ${c.one} ${where(c)} with more people than the typical ${c.one} (above ${fmt(med)})`, answers: ids(c.E.filter((e) => e.pop > med)) },
          { key: "med-", text: `Name a ${c.one} ${where(c)} with fewer people than the typical ${c.one} (below ${fmt(med)})`, answers: ids(c.E.filter((e) => e.pop < med)) }];
});

export const GENERATORS = G;
/** Prompt types that stay friendly in Gentle mode (no letter puzzles or graph theory). */
export const EASY = new Set(["borders-state", "borders-any-state", "interior", "region", "pop-under", "pop-over", "pop-between", "starts-with", "northmost", "southmost", "eastmost", "westmost", "above-median", "short-name", "multi-word", "vowel-start", "borders-two-states"]);
export const MIN_ANSWERS = 6;

/** Build the candidate prompts for a pack. bounds = {min, maxShare}. */
export function candidates(pack, bounds = { min: MIN_ANSWERS, maxShare: 0.5 }) {
  const E = pack.entities;
  const ctx = {
    E, S: pack.state.name, byId: new Map(E.map((e) => [e.id, e])),
    one: pack.noun.one, many: pack.noun.many,
  };
  const out = [];
  for (const g of G) {
    for (const p of g.make(ctx)) {
      const n = p.answers.length;
      if (n >= bounds.min && n <= Math.floor(E.length * bounds.maxShare)) out.push({ type: g.id, key: p.key, text: p.text, answers: p.answers });
    }
  }
  return out;
}
