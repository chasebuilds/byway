import test from "node:test";
import assert from "node:assert/strict";
import { loadPack } from "../tools/loadpack.js";
import { allCandidates, byType, pickPrompt, easyMin, GENERATOR_COUNT } from "../docs/js/prompts.js";
import { buildIndex, resolve, suggest, editDistance } from "../docs/js/match.js";
import { newGame, submit, MAX_STRIKES } from "../docs/js/game.js";
import { rarityTable } from "../docs/js/rarity.js";
import { addDays } from "../docs/js/seed.js";

const STATES = ["ky", "tn", "oh", "wv", "va", "ca"];

test("generator count is reported", () => { assert.ok(GENERATOR_COUNT >= 70); });
for (const a of STATES) {
  test(`${a} places pack: unique ids and names, valid counties, positions inside the viewBox`, () => {
    const p = loadPack(a, "places"), c = loadPack(a);
    assert.ok(p.entities.length > 150);
    assert.equal(new Set(p.entities.map((e) => e.id)).size, p.entities.length);
    assert.equal(new Set(p.entities.map((e) => e.name)).size, p.entities.length, "duplicate names must carry a county");
    const ids = new Set(c.entities.map((e) => e.id));
    for (const e of p.entities) {
      assert.ok(ids.has(e.cid) && e.pop > 0 && e.cx > 0 && e.cx < p.viewBox[0] && e.cy > 0 && e.cy < p.viewBox[1], e.name);
    }
    assert.ok(p.entities.some((e) => e.seat));
  });
  test(`${a} food pack: has local foods and wrong answers`, () => {
    const f = loadPack(a, "food");
    assert.ok(f.entities.filter((e) => e.here).length >= 10);
    assert.ok(f.entities.filter((e) => !e.here).length >= 40);
  });
}
test("big cities are present and named plainly", () => {
  const names = (a) => new Set(loadPack(a, "places").entities.map((e) => e.name));
  assert.ok(names("ky").has("Louisville") && names("ky").has("Lexington"));
  assert.ok(names("tn").has("Nashville") && names("oh").has("Columbus"));
});
test("every state has 12+ place prompt types and at least one food type in both modes", () => {
  for (const a of STATES) {
    assert.ok(byType(allCandidates(loadPack(a, "places"), "hard")).size >= 12, a);
    assert.ok(byType(allCandidates(loadPack(a, "food"), "hard")).size >= 1, a);
    assert.ok(byType(allCandidates(loadPack(a, "food"), "easy")).size >= 1, a);
  }
});
test("Gentle prompts have big answer pools and skip wordplay types", () => {
  for (const a of STATES) for (const kind of ["counties", "places"]) {
    const p = loadPack(a, kind), cands = allCandidates(p, "easy");
    assert.ok(cands.length > 5, `${a} ${kind}`);
    for (const c of cands) {
      assert.ok(c.answers.length >= easyMin(p.entities.length), c.text);
      assert.ok(!["has-letter", "lacks-letter", "double-letter", "ends-with", "two-away", "alpha-first", "seat-starts"].includes(c.type), c.type);
    }
  }
});
test("Gentle and Expert pick different but deterministic prompts", () => {
  const p = loadPack("ky", "places");
  const e = allCandidates(p, "easy"), h = allCandidates(p, "hard");
  assert.deepEqual(pickPrompt(p, "2026-12-14", e, "easy"), pickPrompt(p, "2026-12-14", e, "easy"));
  let diff = 0;
  for (let i = 0; i < 14; i++) { const d = addDays("2026-12-01", i); if (pickPrompt(p, d, e, "easy").text !== pickPrompt(p, d, h, "hard").text) diff++; }
  assert.ok(diff >= 10);
});
test("Gentle gives four strikes, Expert three", () => {
  assert.equal(newGame("x", { date: "d", type: "t", key: "k", difficulty: "easy" }).maxStrikes, MAX_STRIKES + 1);
  assert.equal(newGame("x", { date: "d", type: "t", key: "k", difficulty: "hard" }).maxStrikes, MAX_STRIKES);
  const p = loadPack("ky"), ents = p.entities, index = buildIndex(ents), table = rarityTable(ents);
  let g = newGame("x", { date: "d", type: "t", key: "k", difficulty: "easy" });
  const ctx = { index, table, answerSet: new Set() };
  for (const n of ["Pike", "Adair", "Boyd"]) g = submit(g, n, ctx).game;
  assert.equal(g.over, false);
  g = submit(g, "Clay", ctx).game;
  assert.equal(g.over, true);
});
test("a food from another state is a strike, not unknown", () => {
  const f = loadPack("ky", "food"), index = buildIndex(f.entities), table = rarityTable(f.entities);
  const answerSet = new Set(f.entities.filter((e) => e.here).map((e) => e.id));
  const g = newGame("x", { date: "d", type: "t", key: "k", difficulty: "hard" });
  assert.equal(submit(g, "Texas brisket", { index, table, answerSet }).event.type, "strike");
  assert.equal(submit(g, "hot brown sandwich", { index, table, answerSet }).event.type, "correct");
  assert.equal(submit(g, "Skyline chili", { index, table, answerSet }).event.type, "strike");
});

// ---- autocorrect
const names = ["Louisville", "Lexington", "Elizabethtown", "Owensboro", "Paducah", "Bowling Green", "Covington", "Frankfort", "Hopkinsville", "Georgetown"].map((n, i) => ({ id: String(i), name: n }));
const idx = buildIndex(names);
test("swapped letters count as one typo", () => {
  assert.equal(editDistance("lousiville", "louisville", 2), 1);
  assert.equal(editDistance("covignton", "covington", 2), 1);
});
test("autocomplete offers the right place for dropped, doubled, wrong and swapped letters", () => {
  const top = (q) => suggest(q, idx)[0]?.name;
  assert.equal(top("lousville"), "Louisville");
  assert.equal(top("elisabethtown"), "Elizabethtown");
  assert.equal(top("owensbro"), "Owensboro");
  assert.equal(top("paduca"), "Paducah");
  assert.equal(top("covignton"), "Covington");
  assert.equal(top("bowlin gren"), "Bowling Green");
  assert.equal(top("frankfurt"), "Frankfort");
});
test("an exact name always ranks first", () => {
  assert.equal(suggest("lexington", idx)[0].name, "Lexington");
});
test("long names allow two typos, short names fewer", () => {
  assert.equal(resolve("hopkinsvile", idx).entity?.name, "Hopkinsville");
  assert.equal(resolve("elisabethtwn", idx).entity?.name, "Elizabethtown");
  assert.equal(resolve("pad", idx).status, "none");
});
test("a prefix typo still suggests while typing", () => {
  assert.equal(suggest("lousv", idx)[0]?.name, "Louisville");
});
