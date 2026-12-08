import test from "node:test";
import assert from "node:assert/strict";
import { loadPack } from "../tools/loadpack.js";

const EXPECT = { ky: 120, tn: 95, oh: 88, wv: 55, va: 133, ca: 58 };
for (const [a, n] of Object.entries(EXPECT)) {
  test(`${a} pack: ${n} entities, unique ids and names, symmetric neighbours`, () => {
    const p = loadPack(a);
    assert.equal(p.entities.length, n);
    assert.equal(new Set(p.entities.map((e) => e.id)).size, n);
    assert.equal(new Set(p.entities.map((e) => e.name)).size, n);
    const by = new Map(p.entities.map((e) => [e.id, e]));
    for (const e of p.entities) {
      assert.ok(e.pop > 0 && e.area > 0 && e.path.startsWith("M") && e.seat, e.name);
      for (const m of e.nbrs) assert.ok(by.get(m).nbrs.includes(e.id), `${e.name} <-> ${by.get(m).name}`);
    }
    assert.ok(p.sources.length >= 4 && p.sources.every((s) => s.year && s.url));
  });
}
test("KY facts from the Census data", () => {
  const p = loadPack("ky");
  const by = (n) => p.entities.find((e) => e.name === n);
  assert.ok(by("Jefferson").pop > 700000);
  assert.equal(by("Jefferson").seat, "Louisville");
  assert.ok(by("Fulton").outStates.includes("TN") && by("Fulton").outStates.includes("MO"));
  assert.ok(by("Pike").outStates.includes("WV") && by("Pike").outStates.includes("VA"));
});
