import test from "node:test";
import assert from "node:assert/strict";
import { allCandidates, byType, pickPrompt } from "../docs/js/prompts.js";
import { MIN_ANSWERS, GENERATORS } from "../docs/js/prompts-counties.js";
import { addDays } from "../docs/js/seed.js";
import { loadPack } from "../tools/loadpack.js";

const ky = loadPack("ky");
const cache = allCandidates(ky);

test("at least 30 distinct prompt types are defined", () => {
  assert.ok(new Set(GENERATORS.map((g) => g.id)).size >= 30);
});
test("at least 30 distinct prompt types produce valid KY prompts", () => {
  assert.ok(byType(cache).size >= 30, "got " + byType(cache).size);
});
test("every shipped state has 30+ types", () => {
  for (const a of ["ky", "tn", "oh", "wv", "va", "ca"]) assert.ok(byType(allCandidates(loadPack(a))).size >= 30, a);
});
test("every answer id exists in the pack and answer lists have no duplicates", () => {
  const ids = new Set(ky.entities.map((e) => e.id));
  for (const c of cache) {
    assert.equal(new Set(c.answers).size, c.answers.length, c.text);
    for (const a of c.answers) assert.ok(ids.has(a), c.text + " " + a);
  }
});
test("every prompt has between the minimum and 50% of the entities", () => {
  for (const c of cache) {
    assert.ok(c.answers.length >= MIN_ANSWERS && c.answers.length <= ky.entities.length * 0.5, c.text);
  }
});
test("borders Tennessee answers are exactly the counties adjacent to Tennessee", () => {
  const c = cache.find((x) => x.type === "borders-state" && x.key === "TN");
  const names = new Set(c.answers.map((id) => ky.entities.find((e) => e.id === id).name));
  for (const n of ["Fulton", "Hickman", "Simpson", "Pike"]) assert.equal(names.has(n), n !== "Pike", n);
  assert.ok(names.has("Allen") && names.has("Pulaski") === false);
});
test("population-under answers really are under the threshold", () => {
  const c = cache.find((x) => x.type === "pop-under" && x.key === "u10000");
  for (const id of c.answers) assert.ok(ky.entities.find((e) => e.id === id).pop < 10000);
  assert.equal(c.answers.length, ky.entities.filter((e) => e.pop < 10000).length);
});
test("neighbour prompts are symmetric with the data", () => {
  const c = cache.find((x) => x.type === "neighbors-of");
  const subject = ky.entities.find((e) => e.id === c.key);
  for (const id of c.answers) assert.ok(ky.entities.find((e) => e.id === id).nbrs.includes(subject.id));
});
test("same date and pack give the same prompt", () => {
  assert.deepEqual(pickPrompt(ky, "2026-12-09", cache), pickPrompt(ky, "2026-12-09"));
});
test("different packs get different prompts on the same date (usually)", () => {
  const tn = loadPack("tn");
  let diff = 0;
  for (let i = 0; i < 20; i++) { const d = addDays("2026-12-01", i); if (pickPrompt(ky, d, cache).text !== pickPrompt(tn, d).text) diff++; }
  assert.ok(diff >= 15);
});
test("a prompt type does not repeat within one rotation", () => {
  const T = byType(cache).size;
  const seen = new Set();
  // a rotation is aligned to puzzle numbers 0..T-1 of a cycle; start at cycle boundary
  const start = addDays("2026-12-01", T - 1); // puzzle number T is the first of cycle 1
  for (let i = 0; i < T; i++) seen.add(pickPrompt(ky, addDays(start, i), cache).type);
  assert.equal(seen.size, T);
});
test("60 days of KY prompts are all valid and mostly distinct text", () => {
  const texts = new Set();
  for (let i = 0; i < 60; i++) { const p = pickPrompt(ky, addDays("2026-12-01", i), cache); assert.ok(p.answers.length >= MIN_ANSWERS); texts.add(p.text); }
  assert.ok(texts.size >= 45);
});

test("no prompt text says 'city County' in any shipped state", () => {
  for (const a of ["ky", "tn", "oh", "wv", "va", "ca"]) for (const c of allCandidates(loadPack(a))) assert.ok(!/ city County/.test(c.text), c.text);
});
test("Virginia uses the noun 'county or city', other states 'county'", () => {
  assert.equal(loadPack("va").noun.one, "county or city");
  assert.equal(loadPack("ky").noun.one, "county");
  assert.ok(allCandidates(loadPack("va")).every((c) => c.text.startsWith("Name a county or city")));
});
test("neighbour prompts label each entity by its full name", () => {
  const va = loadPack("va");
  const texts = allCandidates(va).filter((c) => c.type === "neighbors-of").map((c) => c.text);
  assert.ok(texts.some((t) => /borders \w[\w ]* city$/.test(t)), "an independent city is named 'X city'");
  assert.ok(texts.some((t) => /borders \w[\w ]* County$/.test(t)));
});
test("pop-between is inclusive and says so", () => {
  const c = cache.find((x) => x.type === "pop-between");
  assert.match(c.text, /inclusive/);
  const [a, b] = c.text.match(/[\d,]+/g).map((s) => Number(s.replace(/,/g, "")));
  for (const id of c.answers) { const p = ky.entities.find((e) => e.id === id).pop; assert.ok(p >= a && p <= b); }
});
test("regions use Northwestern style names", () => {
  const regs = new Set(loadPack("ky").entities.map((e) => e.region));
  for (const r of regs) assert.match(r, /^(Northern|Southern|Eastern|Western|Central|Northwestern|Northeastern|Southwestern|Southeastern)$/);
});
test("alphabetical prompts use a fixed locale order", () => {
  const first = cache.find((x) => x.type === "alpha-first" && x.key === "a10");
  const names = ky.entities.map((e) => e.name).sort((a, b) => a.localeCompare(b, "en")).slice(0, 10);
  assert.deepEqual(first.answers.map((id) => ky.entities.find((e) => e.id === id).name), names);
});
