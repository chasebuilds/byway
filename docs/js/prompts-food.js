// Prompt generators for "food" packs. Each pack lists every food; `here` marks the
// ones tied to the state, so a famous dish from somewhere else is a wrong answer.
const ids = (l) => l.map((e) => e.id);
const letters = (s) => s.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "");
const G = [];
const add = (id, make) => G.push({ id, make });

add("all", (c) => [{ key: "all", text: `Name a food or drink people link to ${c.S}`, answers: ids(c.E.filter((e) => e.here)) }]);
add("category", (c) => [...new Set(c.E.map((e) => e.cat))].map((cat) => ({
  key: cat, text: `Name a ${cat} from ${c.S}`, answers: ids(c.E.filter((e) => e.here && e.cat === cat)) })));
add("starts-with", (c) => [..."abcdefghijklmnopqrstuvwxyz"].map((l) => ({
  key: l, text: `Name a ${c.S} food or drink whose name starts with ${l.toUpperCase()}`, answers: ids(c.E.filter((e) => e.here && letters(e.name)[0] === l)) })));
add("not-dessert", (c) => [{ key: "savory", text: `Name a ${c.S} food or drink that is not a dessert`, answers: ids(c.E.filter((e) => e.here && e.cat !== "dessert")) }]);
add("one-word", (c) => [{ key: "oneword", text: `Name a ${c.S} food or drink with a one-word name`, answers: ids(c.E.filter((e) => e.here && !/[\s-]/.test(e.name))) }]);
add("shared", (c) => [{ key: "famous", text: `Name a ${c.S} food or drink that most people have heard of`, answers: ids(c.E.filter((e) => e.here && e.pop >= 4000)) }]);

export const GENERATORS = G;
export const EASY = new Set(["all", "category", "not-dessert", "one-word", "shared", "starts-with"]);
export function candidates(pack, bounds) {
  const E = pack.entities;
  const ctx = { E, S: pack.state.name };
  const out = [];
  for (const g of G) for (const p of g.make(ctx)) {
    if (p.answers.length >= bounds.min) out.push({ type: g.id, key: p.key, text: p.text, answers: p.answers });
  }
  return out;
}
