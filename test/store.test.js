import test from "node:test";
import assert from "node:assert/strict";
import { createStore, memoryStorage, computeStreak } from "../docs/js/store.js";

test("streak counts back from today", () => {
  const s = new Set(["2026-12-06", "2026-12-07", "2026-12-08"]);
  assert.deepEqual(computeStreak(s, "2026-12-08"), { current: 3, best: 3 });
});
test("streak survives an unplayed today", () => {
  const s = new Set(["2026-12-06", "2026-12-07"]);
  assert.equal(computeStreak(s, "2026-12-08").current, 2);
});
test("streak breaks after a gap and best remembers the longest run", () => {
  const s = new Set(["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(computeStreak(s, "2026-12-06"), { current: 2, best: 3 });
  assert.equal(computeStreak(s, "2026-12-09").current, 0);
});
test("empty history", () => {
  assert.deepEqual(computeStreak(new Set(), "2026-12-08"), { current: 0, best: 0 });
});
test("store round-trips results and only live results feed liveDates", () => {
  const st = createStore(memoryStorage());
  st.saveResult("ky", "2026-12-08", { score: 200, live: true });
  st.saveResult("tn", "2026-12-07", { score: 100, live: false });
  assert.equal(st.getResult("ky", "2026-12-08").score, 200);
  assert.equal(st.getResult("ky", "2026-01-01"), null);
  assert.deepEqual([...st.liveDates()], ["2026-12-08"]);
});
test("progress save and clear", () => {
  const st = createStore(memoryStorage());
  st.saveProgress("ky", "2026-12-08", { a: 1 });
  assert.deepEqual(st.getProgress("ky", "2026-12-08"), { a: 1 });
  st.clearProgress("ky", "2026-12-08");
  assert.equal(st.getProgress("ky", "2026-12-08"), null);
});
test("broken storage never throws", () => {
  const bad = { getItem() { throw new Error("no"); }, setItem() { throw new Error("no"); }, removeItem() { throw new Error("no"); } };
  const st = createStore(bad);
  assert.equal(st.getResult("ky", "x"), null);
  st.saveResult("ky", "x", {});
  assert.equal(st.liveDates().size, 0);
});
