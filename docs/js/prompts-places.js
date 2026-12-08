// Prompt generators for "places" packs (cities, towns, villages). Same idea as
// prompts-counties.js: every answer list is computed from the pack data.
const fmt = (n) => n.toLocaleString("en-US");
const letters = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
const ids = (l) => l.map((e) => e.id);
const first = (s) => letters(s)[0] || "";
const G = [];
const add = (id, make) => G.push({ id, make });
const where = (c) => `in ${c.S}`;
const rank = (key, label, dir, sizes = [15, 25, 40]) => (c) => sizes.map((n) => ({
  key: "n" + n, text: `Name a ${c.one} that is one of the ${n} ${label} ${where(c)}`,
  answers: ids(c.E.slice().sort((a, b) => dir * (a[key] - b[key])).slice(0, n)) }));

add("region", (c) => [...new Set(c.E.map((e) => e.region))].map((r) => ({ key: r, text: `Name a ${c.one} in the ${r} part of ${c.S}`, answers: ids(c.E.filter((e) => e.region === r)) })));
add("in-county", (c) => {
  const by = new Map();
  for (const e of c.E) by.set(e.county, (by.get(e.county) || []).concat(e));
  return [...by].map(([name, list]) => ({ key: name, text: `Name a ${c.one} in ${name} County`, answers: ids(list) }));
});
add("county-seat", (c) => [{ key: "seat", text: `Name a ${c.one} ${where(c)} that is a county seat`, answers: ids(c.E.filter((e) => e.seat)) }]);
add("not-seat", (c) => [{ key: "notseat", text: `Name a ${c.one} ${where(c)} that is NOT a county seat`, answers: ids(c.E.filter((e) => !e.seat)) }]);
add("pop-over", (c) => [2000, 5000, 10000, 25000, 50000].map((n) => ({ key: "o" + n, text: `Name a ${c.one} ${where(c)} with more than ${fmt(n)} people`, answers: ids(c.E.filter((e) => e.pop > n)) })));
add("pop-under", (c) => [500, 1000, 2000, 5000].map((n) => ({ key: "u" + n, text: `Name a ${c.one} ${where(c)} with fewer than ${fmt(n)} people`, answers: ids(c.E.filter((e) => e.pop < n)) })));
add("pop-between", (c) => [[1000, 3000], [3000, 10000], [10000, 30000]].map(([a, b]) => ({ key: `b${a}`, text: `Name a ${c.one} ${where(c)} with between ${fmt(a)} and ${fmt(b)} people (inclusive)`, answers: ids(c.E.filter((e) => e.pop >= a && e.pop <= b)) })));
add("starts-with", (c) => [..."abcdefghijklmnopqrstuvwxyz"].map((l) => ({ key: l, text: `Name a ${c.one} ${where(c)} whose name starts with ${l.toUpperCase()}`, answers: ids(c.E.filter((e) => first(e.name) === l)) })));
add("ends-with", (c) => [..."abcdefghijklmnopqrstuvwxyz"].map((l) => ({ key: l, text: `Name a ${c.one} ${where(c)} whose name ends with ${l.toUpperCase()}`, answers: ids(c.E.filter((e) => letters(e.name).endsWith(l))) })));
add("suffix", (c) => ["ville", "ton", "burg", "field", "town", "wood", "land", "ford", "ridge", "park"].map((s) => ({ key: s, text: `Name a ${c.one} ${where(c)} whose name ends in "-${s}"`, answers: ids(c.E.filter((e) => letters(e.name).endsWith(s))) })));
add("has-letter", (c) => [..."zqxjkwyvf"].map((l) => ({ key: l, text: `Name a ${c.one} ${where(c)} with the letter ${l.toUpperCase()} in its name`, answers: ids(c.E.filter((e) => letters(e.name).includes(l))) })));
add("short-name", (c) => [4, 5, 6].map((n) => ({ key: "s" + n, text: `Name a ${c.one} ${where(c)} whose name has ${n} letters or fewer`, answers: ids(c.E.filter((e) => letters(e.name).length <= n)) })));
add("long-name", (c) => [9, 10, 11].map((n) => ({ key: "l" + n, text: `Name a ${c.one} ${where(c)} whose name has ${n} letters or more`, answers: ids(c.E.filter((e) => letters(e.name).length >= n)) })));
add("multi-word", (c) => [{ key: "mw", text: `Name a ${c.one} ${where(c)} whose name is more than one word`, answers: ids(c.E.filter((e) => /\s/.test(e.name.replace(/ \(.*\)$/, "")))) }]);
add("double-letter", (c) => [{ key: "dbl", text: `Name a ${c.one} ${where(c)} with a double letter in its name`, answers: ids(c.E.filter((e) => /(.)\1/.test(letters(e.name)))) }]);
add("top-pop", rank("pop", "biggest", -1, [10, 20, 40]));
add("bottom-pop", rank("pop", "smallest", 1, [20, 40]));
add("northmost", rank("lat", "northernmost", -1));
add("southmost", rank("lat", "southernmost", 1));
add("eastmost", rank("lon", "easternmost", -1));
add("westmost", rank("lon", "westernmost", 1));
add("shares-name", (c) => {
  const cnt = new Map();
  for (const e of c.E) cnt.set(e.county, 0);
  return [{ key: "samecounty", text: `Name a ${c.one} ${where(c)} named the same as its county`, answers: ids(c.E.filter((e) => letters(e.name) === letters(e.county))) }];
});

export const GENERATORS = G;
export const EASY = new Set(["region", "in-county", "county-seat", "not-seat", "pop-over", "pop-under", "pop-between", "starts-with", "suffix", "top-pop", "northmost", "southmost", "eastmost", "westmost", "short-name", "multi-word"]);
export function candidates(pack, bounds) {
  const E = pack.entities;
  const ctx = { E, S: pack.state.name, one: pack.noun.one, many: pack.noun.many };
  const out = [];
  for (const g of G) for (const p of g.make(ctx)) {
    const n = p.answers.length;
    if (n >= bounds.min && n <= Math.floor(E.length * bounds.maxShare)) out.push({ type: g.id, key: p.key, text: p.text, answers: p.answers });
  }
  return out;
}
