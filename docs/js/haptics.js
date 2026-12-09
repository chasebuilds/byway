// Vibration is Android-only: iOS Safari has no navigator.vibrate, and Chrome blocks it until the
// page has had a tap. Never throw, never warn.
export function buzz(pattern, nav = typeof navigator === "undefined" ? {} : navigator) {
  if (typeof nav.vibrate !== "function") return false;
  if (nav.userActivation && nav.userActivation.hasBeenActive === false) return false;
  try { return nav.vibrate(pattern) !== false; } catch { return false; }
}

/** Haptic pattern for a tier id; the rarer the answer, the stronger. */
export function patternFor(tier) {
  return tier === "offmap" ? [50, 40, 80, 40, 120, 40, 200] : tier === "dirt" ? [30, 40, 60] : tier === "byway" ? 25 : null;
}
