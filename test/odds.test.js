import test from "node:test";
import assert from "node:assert/strict";
import { runOdds, formatOdds, milestone } from "../docs/js/odds.js";
import { rarityTable } from "../docs/js/rarity.js";
import { shareText, oddsLine } from "../docs/js/share.js";

const mk = (pops) => pops.map((pop, i) => ({ id: "c" + i, pop, name: "C" + i }));
const EM = String.fromCharCode(0x2014);

test("run odds multiply each answer's population share", () => {
  const t = rarityTable(mk([500, 300, 200]));
  assert.ok(Math.abs(runOdds([{ id: "c0" }], t) - 2) < 1e-9);
  assert.ok(Math.abs(runOdds([{ id: "c1" }, { id: "c2" }], t) - 1 / (0.3 * 0.2)) < 1e-6);
  assert.equal(runOdds([], t), null);
});

test("rarer answers always make longer odds", () => {
  const t = rarityTable(mk([900, 80, 20]));
  assert.ok(runOdds([{ id: "c2" }], t) > runOdds([{ id: "c1" }], t));
  assert.ok(runOdds([{ id: "c2" }, { id: "c1" }], t) > runOdds([{ id: "c2" }], t));
});

test("formatOdds: commas below a million, one decimal above", () => {
  assert.equal(formatOdds(4.2e9), "1 in 4.2 billion");
  assert.equal(formatOdds(1.25e6), "1 in 1.3 million");
  assert.equal(formatOdds(3.04e12), "1 in 3.0 trillion");
  assert.equal(formatOdds(999999), "1 in 999,999");
  assert.equal(formatOdds(999999990), "1 in 1.0 billion");
  assert.equal(formatOdds(12), "1 in 12");
  assert.equal(formatOdds(2.5e15), "1 in 2.5 quadrillion");
  assert.equal(formatOdds(1e6), "1 in 1.0 million");
  assert.equal(formatOdds(null), "");
});

test("milestones: Back Country, Ghost Town, Off the Grid, and the next goal", () => {
  assert.equal(milestone(500).reached, null);
  assert.equal(milestone(500).next.name, "Back Country");
  assert.equal(milestone(1e6).reached.name, "Back Country");
  assert.equal(milestone(1e6).next.goal, "1 in a billion");
  assert.equal(milestone(2e9).reached.name, "Ghost Town");
  assert.match(milestone(2e9).next.name, /^Off the Grid/);
  assert.match(milestone(5e12).reached.name, /^Off the Grid/);
  assert.equal(milestone(5e12).next, null);
  assert.equal(milestone(null).next.name, "Back Country");
});

test("share text carries the odds line and milestone, never player stats", () => {
  const t = rarityTable(mk([1000, 10, 9, 8, 7, 6, 5]));
  const g = { answers: [{ id: "c6", tier: "offmap", points: 100 }, { id: "c5", tier: "dirt", points: 90 }], strikes: [], maxStrikes: 3 };
  const odds = runOdds(g.answers, t);
  const text = shareText(g, { number: 3, stateAbbr: "KY", odds });
  assert.match(text, /Run odds: 1 in [\d,.]+ ?\w* \(estimated\)/);
  assert.ok(!/player/i.test(text));
  assert.equal(oddsLine(null), "");
  assert.match(oddsLine(2e9), /Ghost Town/);
  assert.ok(!text.includes(EM));
});
