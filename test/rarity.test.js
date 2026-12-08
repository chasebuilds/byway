import test from "node:test";
import assert from "node:assert/strict";
import { rarityTable, tierOf, pointsOf, TIERS } from "../docs/js/rarity.js";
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
test("tier boundaries", () => {
  assert.equal(tierOf(0).id, "trodden");
  assert.equal(tierOf(0.25).id, "offpath");
  assert.equal(tierOf(0.74).id, "hidden");
  assert.equal(tierOf(1).id, "uncharted");
  assert.equal(TIERS.length, 4);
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
  assert.equal(t.get(jeff.id).tier.id, "trodden");
  assert.equal(t.get(small.id).tier.id, "uncharted");
});
test("real KY: all four tiers are populated", () => {
  const p = loadPack("ky");
  const tiers = new Set([...rarityTable(p.entities).values()].map((v) => v.tier.id));
  assert.equal(tiers.size, 4);
});
