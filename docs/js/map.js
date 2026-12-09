// SVG map: soft silhouette, counties light up as answers land.
const NS = "http://www.w3.org/2000/svg";
const el = (n, a = {}) => { const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); return e; };

export function drawMap(pack, { interactive = false, onTip = null } = {}) {
  const [w, h] = pack.viewBox;
  const svg = el("svg", { viewBox: `0 0 ${w} ${h}`, class: "map", "aria-hidden": "true", focusable: "false" });
  const land = el("g", { class: "land-g" });
  const fx = el("g", { class: "fx" });
  const paths = new Map();
  for (const e of pack.entities) {
    const p = el("path", { d: e.path, class: "cty", "data-id": e.id });
    land.appendChild(p);
    paths.set(e.id, p);
  }
  svg.append(land, fx);
  const api = {
    svg, paths,
    mark(id, tier) { const p = paths.get(id); p.classList.remove("hit-highway", "hit-backroad", "hit-byway", "hit-dirt", "hit-offmap", "miss"); p.classList.add("hit", "hit-" + tier); p.parentNode.appendChild(p); },
    strike(id) { const p = paths.get(id); p.classList.add("strike"); },
    ghost(id, tier) { paths.get(id).classList.add("ghost", "ghost-" + tier); },
    label(id, text) { const p = paths.get(id); p.setAttribute("aria-label", text); },
    centroid(id) { const e = pack.entities.find((x) => x.id === id); return [e.cx, e.cy]; },
    burst(id, tier) {
      const [x, y] = api.centroid(id);
      const big = tier === "offmap" ? 3 : tier === "dirt" ? 2 : tier === "byway" ? 1.4 : tier === "backroad" ? 0.9 : 0.6;
      const g = el("g", { class: "burst b-" + tier, transform: `translate(${x} ${y})` });
      const ring = el("circle", { r: 8, class: "ring" }); ring.style.setProperty("--s", String(3 + big * 4));
      g.appendChild(ring);
      if (big > 0.8) { const r2 = el("circle", { r: 8, class: "ring r2" }); r2.style.setProperty("--s", String(2 + big * 3)); g.appendChild(r2); }
      const n = big > 2.5 ? 26 : big > 1.5 ? 16 : big > 1 ? 12 : big > 0.8 ? 8 : 0;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + (i % 2) * 0.2;
        const d = 34 + big * 22 + (i % 3) * 8;
        const s = el("circle", { r: 2.600, class: "spark" });
        s.style.setProperty("--dx", `${Math.cos(a) * d}px`); s.style.setProperty("--dy", `${Math.sin(a) * d}px`);
        s.style.animationDelay = (i % 4) * 25 + "ms";
        g.appendChild(s);
      }
      fx.appendChild(g);
      setTimeout(() => g.remove(), 1400);
    },
  };
  if (interactive) {
    svg.addEventListener("pointermove", (ev) => { const t = ev.target.closest?.(".cty, .dot"); onTip && onTip(t ? t.getAttribute("data-id") : null, ev); });
    svg.addEventListener("pointerleave", () => onTip && onTip(null));
  }
  return api;
}

/** Cities and towns: county silhouette from the counties pack, places are dots that light up. */
export function drawPlacesMap(base, pack, opts = {}) {
  const api = drawMap(base, opts);
  const byId = new Map(pack.entities.map((e) => [e.id, e]));
  const dots = el("g", { class: "dots" });
  api.svg.insertBefore(dots, api.svg.querySelector(".fx"));
  const dot = new Map();
  const R = { highway: 11, backroad: 12, byway: 14, dirt: 17, offmap: 21 };
  const at = (id) => byId.get(id);
  const ensure = (id) => {
    if (!dot.has(id)) { const e = at(id); const c = el("circle", { cx: e.cx, cy: e.cy, r: 4, class: "dot", "data-id": id }); dots.appendChild(c); dot.set(id, c); }
    return dot.get(id);
  };
  api.centroid = (id) => [at(id).cx, at(id).cy];
  api.mark = (id, tier) => { const c = ensure(id); c.setAttribute("r", R[tier]); c.setAttribute("class", "dot hit hit-" + tier); };
  api.strike = (id) => { const c = ensure(id); c.setAttribute("r", 11); c.setAttribute("class", "dot strike"); };
  api.ghost = (id, tier) => { const c = ensure(id); c.setAttribute("r", 5); c.setAttribute("class", "dot ghost ghost-" + tier); };
  api.label = (id, text) => ensure(id).setAttribute("aria-label", text);
  api.paths = new Map();
  return api;
}

/** Food and drink: the state glows more with every answer, answers collect in a tray. */
export function drawFoodMap(base, pack, opts = {}) {
  const api = drawMap(base, { interactive: false });
  api.svg.classList.add("foodmap");
  const [w, h] = base.viewBox;
  const byId = new Map(pack.entities.map((e) => [e.id, e]));
  let lit = 0;
  const tray = document.createElement("div");
  tray.className = "tray";
  api.tray = tray;
  const spot = (n) => [w * (0.25 + ((n * 0.37) % 0.5)), h * (0.3 + ((n * 0.23) % 0.4))];
  api.centroid = () => spot(lit);
  api.mark = (id, tier) => {
    lit++;
    api.svg.style.setProperty("--lit", String(Math.min(1, lit / 5)));
    api.svg.setAttribute("class", "map foodmap lit-" + tier);
    const pill = document.createElement("span");
    pill.className = "tray-pill d-" + tier; pill.textContent = byId.get(id).name;
    tray.appendChild(pill);
  };
  api.strike = (id) => { const pill = document.createElement("span"); pill.className = "tray-pill d-strike"; pill.textContent = byId.get(id).name; tray.appendChild(pill); };
  api.ghost = () => {};
  api.label = () => {};
  api.paths = new Map();
  return api;
}
