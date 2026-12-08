import test from "node:test";
import assert from "node:assert/strict";
import { normalize, buildIndex, resolve, suggest, editDistance } from "../docs/js/match.js";
import { loadPack } from "../tools/loadpack.js";

const ents = [
  { id: "1", name: "St. Clair" }, { id: "2", name: "McCracken" }, { id: "3", name: "De Kalb" },
  { id: "4", name: "Richmond" }, { id: "5", name: "Richmond city" }, { id: "6", name: "Pike" }, { id: "7", name: "Pickett" },
  { id: "8", name: "Hardin" }, { id: "9", name: "Harlan" },
];
const idx = buildIndex(ents);

test("normalize handles case, accents, punctuation, County", () => {
  assert.equal(normalize("  JEFFERSON  County "), "jefferson");
  assert.equal(normalize("Doña Ana"), "dona ana");
  assert.equal(normalize("O'Brien Co."), "o brien");
});
test("St. and Saint are the same", () => {
  assert.equal(normalize("St. Clair"), normalize("Saint Clair"));
  assert.equal(resolve("saint clair county", idx).entity.id, "1");
  assert.equal(resolve("st clair", idx).entity.id, "1");
});
test("missing or extra spaces match", () => {
  assert.equal(resolve("dekalb", idx).entity.id, "3");
  assert.equal(resolve("mc cracken", idx).entity.id, "2");
});
test("exact beats city variant", () => {
  assert.equal(resolve("Richmond", idx).entity.id, "4");
  assert.equal(resolve("richmond city", idx).entity.id, "5");
});
test("one typo is forgiven when unique", () => {
  const r = resolve("Pickkett", idx);
  assert.equal(r.status, "fuzzy");
  assert.equal(r.entity.id, "7");
});
test("short or far-off input does not fuzzy match", () => {
  assert.equal(resolve("Pik", idx).status, "none");
  assert.equal(resolve("Texas", idx).status, "none");
  assert.equal(resolve("", idx).status, "none");
});
test("ambiguous typos report candidates instead of guessing", () => {
  const r = resolve("Harlin", buildIndex(ents)); // Hardin vs Harlan
  assert.equal(r.status, "ambiguous");
  assert.equal(r.candidates.length, 2);
});
test("editDistance", () => {
  assert.equal(editDistance("kitten", "sitten"), 1);
  assert.ok(editDistance("abc", "xyzxyz") > 2);
});
test("suggest ranks prefix first and skips excluded", () => {
  const s = suggest("ri", idx).map((e) => e.id);
  assert.deepEqual(s.slice(0, 2), ["4", "5"]);
  assert.ok(!suggest("ri", idx, { exclude: new Set(["4"]) }).some((e) => e.id === "4"));
  assert.deepEqual(suggest("", idx), []);
});
test("every real KY county resolves to itself by its own name and by Name + County", () => {
  const p = loadPack("ky");
  const index = buildIndex(p.entities);
  for (const e of p.entities) {
    assert.equal(resolve(e.name, index).entity.id, e.id, e.name);
    assert.equal(resolve(e.name.toUpperCase() + " County", index).entity.id, e.id, e.name);
  }
});
test("every real VA entity resolves to itself", () => {
  const p = loadPack("va");
  const index = buildIndex(p.entities);
  for (const e of p.entities) assert.equal(resolve(e.name, index).entity.id, e.id, e.name);
});
