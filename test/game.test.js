import test from "node:test";
import assert from "node:assert/strict";
import { newGame, submit, totalScore, finish, rating, MAX_ANSWERS, MAX_STRIKES } from "../docs/js/game.js";
import { buildIndex } from "../docs/js/match.js";
import { rarityTable } from "../docs/js/rarity.js";
import { shareText, emojiLine } from "../docs/js/share.js";
import { loadPack } from "../tools/loadpack.js";

const ky = loadPack("ky");
const index = buildIndex(ky.entities);
const table = rarityTable(ky.entities);
const byName = (n) => ky.entities.find((e) => e.name === n);
const answerSet = new Set(ky.entities.filter((e) => e.outStates.includes("TN")).map((e) => e.id));
const ctx = { index, table, answerSet };
const g0 = () => newGame("ky", { date: "2026-12-08", type: "borders-state", key: "TN" });

test("correct answer scores its tier points", () => {
  const { game, event } = submit(g0(), "allen", ctx);
  assert.equal(event.type, "correct");
  assert.equal(game.answers.length, 1);
  assert.equal(totalScore(game), table.get(byName("Allen").id).points);
});
test("wrong county is a strike; unknown text is free", () => {
  let r = submit(g0(), "Pike", ctx);
  assert.equal(r.event.type, "strike");
  assert.equal(r.game.strikes.length, 1);
  r = submit(g0(), "Narnia", ctx);
  assert.equal(r.event.type, "unknown");
  assert.equal(r.game.strikes.length, 0);
});
test("duplicates cost nothing and score nothing", () => {
  let r = submit(g0(), "Allen", ctx);
  r = submit(r.game, "allen county", ctx);
  assert.equal(r.event.type, "duplicate");
  assert.equal(r.game.answers.length, 1);
  r = submit(submit(g0(), "Pike", ctx).game, "Pike", ctx);
  assert.equal(r.event.type, "duplicate");
  assert.equal(r.game.strikes.length, 1);
});
test("three strikes end the run", () => {
  let g = g0();
  for (const n of ["Pike", "Adair", "Boyd"]) g = submit(g, n, ctx).game;
  assert.equal(g.over, true);
  assert.equal(g.reason, "strikes");
  assert.equal(g.strikes.length, MAX_STRIKES);
});
test("five answers end the run", () => {
  let g = g0();
  const five = [...answerSet].slice(0, MAX_ANSWERS).map((id) => ky.entities.find((e) => e.id === id).name);
  for (const n of five) g = submit(g, n, ctx).game;
  assert.equal(g.over, true);
  assert.equal(g.reason, "five");
});
test("no input accepted after the end; input game is not mutated", () => {
  const g = g0();
  const r = submit(g, "Allen", ctx);
  assert.equal(g.answers.length, 0);
  const done = finish(r.game);
  assert.equal(submit(done, "Fulton", ctx).event.type, "over");
});
test("fuzzy answers are flagged", () => {
  const r = submit(g0(), "Fultun", ctx);
  assert.equal(r.event.type, "correct");
  assert.equal(r.event.fuzzy, true);
});
test("rating tiers", () => {
  assert.equal(rating(0, 0), "Lost at the trailhead");
  assert.equal(rating(500, 5), "Cartographer");
  assert.equal(rating(100, 5), "Sightseer");
});
test("share text has number, state, score and emoji line", () => {
  let g = g0();
  g = submit(g, "Allen", ctx).game;
  g = submit(g, "Pike", ctx).game;
  const line = emojiLine(g);
  assert.equal([...line].length, 2);
  assert.ok(line.endsWith("\u{1F7E5}"));
  const t = shareText(g, { number: 8, stateAbbr: "KY" });
  assert.match(t, /^Byway #8 KY {2}\d+ pts/);
  assert.ok(t.includes("chasebuilds.github.io/rare-answers"));
  assert.ok(!t.includes("\u2014"));
});

import { isValidSaved } from "../docs/js/game.js";
test("saved games for another prompt or with unknown ids are discarded", () => {
  const g = { promptKey: "a:b", answers: [{ id: "1" }], strikes: [{ id: "2" }] };
  const has = (id) => id === "1" || id === "2";
  assert.equal(isValidSaved(g, "a:b", has), true);
  assert.equal(isValidSaved(g, "a:c", has), false);
  assert.equal(isValidSaved(g, "a:b", (id) => id === "1"), false);
  assert.equal(isValidSaved(null, "a:b", has), false);
  assert.equal(isValidSaved({ promptKey: "a:b" }, "a:b", has), false);
});
