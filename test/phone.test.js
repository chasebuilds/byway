import test from "node:test";
import assert from "node:assert/strict";
import { keyboardInset, scrollDelta } from "../docs/js/viewport.js";
import { clampView, zoomAt, panBy, zoomLevel, toMap, MAX_ZOOM } from "../docs/js/zoom.js";
import { buzz, patternFor } from "../docs/js/haptics.js";

const BASE = { x: 0, y: 0, w: 800, h: 400 };

test("keyboard inset is what the visual viewport lost, never negative", () => {
  assert.equal(keyboardInset(812, 812, 0), 0);
  assert.equal(keyboardInset(812, 520, 0), 292);
  assert.equal(keyboardInset(812, 520, 40), 252); // page scrolled inside the visual viewport
  assert.equal(keyboardInset(800, 805, 0), 0);
});

test("scrollDelta moves only when the element is under the keyboard", () => {
  assert.equal(scrollDelta(300, 500), 0);
  assert.equal(scrollDelta(495, 500), 7); // inside the padding band
  assert.equal(scrollDelta(620, 500), 132);
});

test("zoom in keeps the point under the finger fixed and respects the limits", () => {
  const v = zoomAt(BASE, BASE, 2, 600, 100);
  assert.equal(v.w, 400); assert.equal(v.h, 200);
  assert.ok(Math.abs((600 - v.x) / v.w - 600 / 800) < 1e-9); // the point stays at the same screen fraction
  assert.equal(zoomLevel(v, BASE), 2);
  const mid = zoomAt(BASE, BASE, 2, 400, 200);
  assert.equal(mid.x, 200); assert.equal(mid.y, 100);
  const maxed = zoomAt(BASE, BASE, 100, 400, 200);
  assert.equal(zoomLevel(maxed, BASE), MAX_ZOOM);
});

test("zooming out never leaves the map and stops at the full view", () => {
  const z = zoomAt(BASE, BASE, 3, 100, 100);
  const out = zoomAt(z, BASE, 1 / 10, 100, 100);
  assert.deepEqual(out, BASE);
});

test("pan is clamped to the map edges", () => {
  const z = zoomAt(BASE, BASE, 2, 400, 200);
  const p = panBy(z, BASE, -9999, 9999);
  assert.equal(p.x, 0); assert.equal(p.y, BASE.h - z.h);
  assert.deepEqual(clampView({ x: -50, y: -50, w: 5000, h: 5000 }, BASE), BASE);
});

test("toMap converts a screen point into map units", () => {
  const rect = { left: 10, top: 20, width: 400, height: 200 };
  assert.deepEqual(toMap(BASE, rect, 210, 120), [400, 200]);
  assert.deepEqual(toMap({ x: 100, y: 50, w: 400, h: 200 }, rect, 10, 20), [100, 50]);
});

test("buzz never throws and does nothing on iOS or before a tap", () => {
  assert.equal(buzz(30, {}), false); // iOS Safari: no vibrate
  assert.equal(buzz(30, { vibrate: () => true, userActivation: { hasBeenActive: false } }), false);
  assert.equal(buzz(30, { vibrate: () => { throw new Error("blocked"); } }), false);
  let got;
  assert.equal(buzz([1, 2], { vibrate: (p) => { got = p; return true; }, userActivation: { hasBeenActive: true } }), true);
  assert.deepEqual(got, [1, 2]);
});

test("haptic patterns get stronger with rarity", () => {
  assert.equal(patternFor("highway"), null);
  assert.equal(patternFor("backroad"), null);
  assert.equal(patternFor("byway"), 25);
  assert.ok(patternFor("offmap").length > patternFor("dirt").length);
});
