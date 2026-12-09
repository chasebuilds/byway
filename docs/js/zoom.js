// Pinch / button zoom for the map. The pure view maths lives here so it can be tested;
// attachZoom wires it to touch events and +/- buttons.

export const MAX_ZOOM = 4;

/** view and base are {x, y, w, h} in viewBox units. Keeps the aspect ratio and stays inside base. */
export function clampView(view, base) {
  const w = Math.min(base.w, Math.max(base.w / MAX_ZOOM, view.w));
  const h = w * (base.h / base.w);
  const x = Math.min(base.x + base.w - w, Math.max(base.x, view.x));
  const y = Math.min(base.y + base.h - h, Math.max(base.y, view.y));
  return { x, y, w, h };
}

/** Zoom by `factor` (>1 zooms in), keeping map point (cx, cy) fixed on screen. */
export function zoomAt(view, base, factor, cx, cy) {
  const w = view.w / factor;
  const k = w / view.w;
  return clampView({ x: cx - (cx - view.x) * k, y: cy - (cy - view.y) * k, w, h: view.h * k }, base);
}

export function panBy(view, base, dx, dy) {
  return clampView({ ...view, x: view.x + dx, y: view.y + dy }, base);
}

export const zoomLevel = (view, base) => base.w / view.w;

/** Screen point to map point for a view drawn into `rect`. */
export function toMap(view, rect, px, py) {
  return [view.x + ((px - rect.left) / rect.width) * view.w, view.y + ((py - rect.top) / rect.height) * view.h];
}

export function attachZoom(svg, viewBox, host, doc = document) {
  const base = { x: 0, y: 0, w: viewBox[0], h: viewBox[1] };
  let view = { ...base };
  const apply = () => { svg.setAttribute("viewBox", `${view.x} ${view.y} ${view.w} ${view.h}`); reset.hidden = zoomLevel(view, base) < 1.05; };
  const mk = (cls, label, text, fn) => { const b = doc.createElement("button"); b.type = "button"; b.className = "zoom-btn " + cls; b.setAttribute("aria-label", label); b.textContent = text; b.addEventListener("click", fn); return b; };
  const centre = () => [view.x + view.w / 2, view.y + view.h / 2];
  const zin = mk("in", "Zoom the map in", "+", () => { view = zoomAt(view, base, 1.6, ...centre()); apply(); });
  const zout = mk("out", "Zoom the map out", "−", () => { view = zoomAt(view, base, 1 / 1.6, ...centre()); apply(); });
  const reset = mk("reset", "Reset the map", "Reset", () => { view = { ...base }; apply(); });
  const box = doc.createElement("div"); box.className = "zoom-ctl"; box.append(zin, zout, reset); host.append(box);
  let pinch = null, drag = null;
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  svg.addEventListener("touchstart", (ev) => {
    if (ev.touches.length === 2) { pinch = { d: dist(ev.touches), view }; drag = null; }
    else if (ev.touches.length === 1 && zoomLevel(view, base) > 1.05) drag = { x: ev.touches[0].clientX, y: ev.touches[0].clientY, view };
  }, { passive: true });
  svg.addEventListener("touchmove", (ev) => {
    const rect = svg.getBoundingClientRect();
    if (pinch && ev.touches.length === 2) {
      ev.preventDefault();
      const mx = (ev.touches[0].clientX + ev.touches[1].clientX) / 2, my = (ev.touches[0].clientY + ev.touches[1].clientY) / 2;
      const [cx, cy] = toMap(pinch.view, rect, mx, my);
      view = zoomAt(pinch.view, base, dist(ev.touches) / pinch.d, cx, cy); apply();
    } else if (drag && ev.touches.length === 1) {
      ev.preventDefault();
      const k = drag.view.w / rect.width;
      view = panBy(drag.view, base, -(ev.touches[0].clientX - drag.x) * k, -(ev.touches[0].clientY - drag.y) * k); apply();
    }
  }, { passive: false });
  const end = (ev) => { if (ev.touches.length < 2) pinch = null; if (!ev.touches.length) drag = null; };
  svg.addEventListener("touchend", end); svg.addEventListener("touchcancel", end);
  apply();
  return { reset: () => { view = { ...base }; apply(); } };
}
