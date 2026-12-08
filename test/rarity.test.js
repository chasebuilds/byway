import test from "node:test";
import assert from "node:assert/strict";
import { rarityTable, tierByRank, canonTier, pointsOf, TIERS } from "../docs/js/rarity.js";
import { loadPack } from "../tools/loadpack.js";

const mk = (pops) => pops.map((p, i) => ({ id: "c" + i, pop: p }));

test("biggest is most common, smallest is most rare", () => {
  const t = rarityTable(mk([1000000, 50000, 3000]));
  assert.equal(t.get("c0").rarity, 0);
  assert.equal(t.get("c2").rarity, 1);
  assert.equal(t.get("c0").points, 10);
  assert.equal(t.get("c2").points, 100);
});
test("rarity is monotone in population", () => {
  const ents = mk([5, 50, 500, 5000, 50000, 500000]);
  const t = rarityTable(ents);
  for (let i = 0; i < ents.length - 1; i++) assert.ok(t.get(ents[i].id).rarity > t.get(ents[i + 1].id).rarity);
});
test("equal populations get equal-ish tiers and no NaN", () => {
  const t = rarityTable(mk([100, 100, 100]));
  for (const v of t.values()) assert.ok(Number.isFinite(v.rarity));
});
test("single entity does not divide by zero", () => {
  const t = rarityTable(mk([100]));
  assert.ok(Number.isFinite(t.get("c0").rarity));
});
test("tier cutoffs by rank: 50 / 30 / 15 / 4 / 1 percent of 100", () => {
  const ids = Array.from({ length: 100 }, (_, r) => tierByRank(r, 100).id);
  const count = (id) => ids.filter((x) => x === id).length;
  assert.deepEqual(["highway", "backroad", "byway", "dirt", "offmap"].map(count), [50, 30, 15, 4, 1]);
  assert.equal(ids[49], "highway"); assert.equal(ids[50], "backroad");
  assert.equal(ids[79], "backroad"); assert.equal(ids[80], "byway");
  assert.equal(ids[94], "byway"); assert.equal(ids[95], "dirt");
  assert.equal(ids[98], "dirt"); assert.equal(ids[99], "offmap");
  assert.equal(TIERS.length, 5);
});
test("every pack size has at least one Off the map entity, and it is the smallest", () => {
  for (const n of [2, 5, 20, 55, 58, 120, 250]) {
    const ids = Array.from({ length: n }, (_, r) => tierByRank(r, n).id);
    assert.ok(ids.includes("offmap"), "n=" + n);
    assert.equal(ids[n - 1], "offmap");
    assert.notEqual(ids[0], "offmap");
  }
});
test("tiers never go backwards as rank grows", () => {
  const order = TIERS.map((t) => t.id);
  for (const n of [3, 10, 58, 133]) {
    let last = 0;
    for (let r = 0; r < n; r++) { const i = order.indexOf(tierByRank(r, n).id); assert.ok(i >= last); last = i; }
  }
});
test("rarityTable: percentile and share", () => {
  const t = rarityTable(mk([1000, 500, 250, 125, 125]));
  assert.equal(t.get("c0").pct, 0);
  assert.equal(t.get("c1").pct, 20);
  assert.equal(t.get("c3").pct, 60);
  assert.equal(t.get("c3").pct, t.get("c4").pct);
  const total = [...t.values()].reduce((x, v) => x + v.share, 0);
  assert.ok(Math.abs(total - 1) < 1e-12);
  assert.ok(Math.abs(t.get("c0").share - 0.5) < 1e-12);
});
test("canonTier maps pre-road ids", () => {
  assert.equal(canonTier("trodden"), "highway");
  assert.equal(canonTier("uncharted"), "dirt");
  assert.equal(canonTier("offmap"), "offmap");
});
test("points range", () => {
  assert.equal(pointsOf(0), 10);
  assert.equal(pointsOf(1), 100);
});
test("real KY: Jefferson is common, a tiny county is not", () => {
  const p = loadPack("ky");
  const t = rarityTable(p.entities);
  const jeff = p.entities.find((e) => e.name === "Jefferson");
  const small = [...p.entities].sort((a, b) => a.pop - b.pop)[0];
  assert.equal(t.get(jeff.id).tier.id, "highway");
  assert.equal(t.get(small.id).tier.id, "offmap");
});
test("real KY: all five tiers are populated, one Off the map", () => {
  const p = loadPack("ky");
  const tiers = new Set([...rarityTable(p.entities).values()].map((v) => v.tier.id));
  assert.equal(tiers.size, 5);
  assert.equal([...rarityTable(p.entities).values()].filter((v) => v.tier.id === "offmap").length, 1);
});
