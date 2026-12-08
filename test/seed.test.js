import test from "node:test";
import assert from "node:assert/strict";
import { hash32, mulberry32, seededShuffle, dateKey, puzzleNumber, addDays, isDateKey, EPOCH } from "../docs/js/seed.js";

test("hash32 is stable", () => {
  assert.equal(hash32("byway"), hash32("byway"));
  assert.notEqual(hash32("byway"), hash32("byways"));
  assert.equal(hash32(""), 0x811c9dc5);
});
test("mulberry32 repeats and stays in [0,1)", () => {
  const a = mulberry32(42), b = mulberry32(42);
  for (let i = 0; i < 100; i++) { const x = a(); assert.equal(x, b()); assert.ok(x >= 0 && x < 1); }
});
test("seededShuffle is deterministic, a permutation, and seed-sensitive", () => {
  const src = Array.from({ length: 30 }, (_, i) => i);
  const s1 = seededShuffle(src, "x"), s2 = seededShuffle(src, "x"), s3 = seededShuffle(src, "y");
  assert.deepEqual(s1, s2);
  assert.notDeepEqual(s1, s3);
  assert.deepEqual([...s1].sort((a, b) => a - b), src);
  assert.deepEqual(src, Array.from({ length: 30 }, (_, i) => i), "input untouched");
});
test("dateKey formats local date", () => {
  assert.equal(dateKey(new Date(2026, 11, 8)), "2026-12-08");
  assert.equal(dateKey(new Date(2027, 0, 3)), "2027-01-03");
});
test("puzzle numbers count from the epoch", () => {
  assert.equal(puzzleNumber(EPOCH), 1);
  assert.equal(puzzleNumber("2026-12-08"), 8);
  assert.equal(puzzleNumber("2027-01-01"), 32);
});
test("addDays crosses month and year", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(addDays("2028-02-28", 1), "2028-02-29");
});
test("isDateKey rejects junk", () => {
  assert.ok(isDateKey("2026-12-08"));
  assert.ok(!isDateKey("2026-13-40"));
  assert.ok(!isDateKey("tomorrow"));
});
