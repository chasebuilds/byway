import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dailyPackId, dailiesFor, randomDateKey } from "../docs/js/daily.js";
import { addDays, isDateKey } from "../docs/js/seed.js";

const packs = JSON.parse(readFileSync(new URL("../docs/packs/index.json", import.meta.url), "utf8")).packs;

test("dailies are deterministic and valid pack ids", () => {
  const ids = new Set(packs.map((p) => p.id));
  for (let i = 0; i < 40; i++) {
    const d = addDays("2026-12-01", i);
    const a = dailiesFor(packs, d), b = dailiesFor(packs.slice().reverse(), d);
    assert.deepEqual(a, b, "input order must not matter");
    assert.ok(ids.has(a.easy) && ids.has(a.hard));
  }
});
test("Gentle and Expert never share a pack on the same day", () => {
  for (let i = 0; i < 200; i++) { const x = dailiesFor(packs, addDays("2026-12-01", i)); assert.notEqual(x.easy, x.hard); }
});
test("over a month the dailies cover many states and all three modes", () => {
  const seen = new Set(), kinds = new Set();
  for (let i = 0; i < 60; i++) for (const diff of ["easy", "hard"]) {
    const id = dailyPackId(packs, addDays("2026-12-01", i), diff);
    seen.add(id); kinds.add(packs.find((p) => p.id === id).kind);
  }
  assert.ok(seen.size >= 12);
  assert.equal(kinds.size, 3);
});
test("random date keys are real dates", () => {
  for (let i = 0; i < 20; i++) assert.ok(isDateKey(randomDateKey()));
  assert.equal(randomDateKey(() => 0), "2026-12-01");
});

import { weekKey, weeklyPackId, stateDailyPackId, runSid } from "../docs/js/daily.js";
const PK = [["ky"], ["ky-places"], ["ky-food"], ["tn"], ["tn-places"]].map(([id]) => ({ id, abbr: id.slice(0, 2).toUpperCase() }));

test("weekKey is the Monday of the week", () => {
  assert.equal(weekKey("2026-12-08"), "2026-12-07");
  assert.equal(weekKey("2026-12-07"), "2026-12-07");
  assert.equal(weekKey("2026-12-13"), "2026-12-07");
  assert.equal(weekKey("2026-12-14"), "2026-12-14");
});

test("weekly packs are stable all week, and Expert differs from Gentle", () => {
  for (const d of ["2026-12-07", "2026-12-10", "2026-12-13"]) assert.equal(weeklyPackId(PK, d, "easy"), weeklyPackId(PK, "2026-12-07", "easy"));
  for (let i = 0; i < 40; i++) {
    const d = new Date(Date.parse("2026-12-07") + i * 7 * 86400000).toISOString().slice(0, 10);
    assert.notEqual(weeklyPackId(PK, d, "easy"), weeklyPackId(PK, d, "hard"));
  }
});

test("state daily stays inside its state and is stable per date", () => {
  for (let i = 0; i < 30; i++) {
    const d = new Date(Date.parse("2026-12-01") + i * 86400000).toISOString().slice(0, 10);
    assert.ok(stateDailyPackId(PK, "tn", d, "easy").startsWith("tn"));
    assert.equal(stateDailyPackId(PK, "KY", d, "hard"), stateDailyPackId(PK, "ky", d, "hard"));
  }
  assert.equal(stateDailyPackId(PK, "zz", "2026-12-08", "easy"), null);
});

test("weekly and daily results use different storage ids", () => {
  assert.notEqual(runSid("ky", "easy", "weekly"), runSid("ky", "easy", "day"));
  assert.notEqual(runSid("ky", "hard", "day"), runSid("ky", "easy", "day"));
});
