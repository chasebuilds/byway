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
    mark(id, tier) { const p = paths.get(id); p.classList.remove("hit-trodden", "hit-offpath", "hit-hidden", "hit-uncharted", "miss"); p.classList.add("hit", "hit-" + tier); p.parentNode.appendChild(p); },
    strike(id) { const p = paths.get(id); p.classList.add("strike"); },
    ghost(id, tier) { paths.get(id).classList.add("ghost", "ghost-" + tier); },
    label(id, text) { const p = paths.get(id); p.setAttribute("aria-label", text); },
    centroid(id) { const e = pack.entities.find((x) => x.id === id); return [e.cx, e.cy]; },
    burst(id, tier) {
      const [x, y] = api.centroid(id);
      const big = tier === "uncharted" ? 2 : tier === "hidden" ? 1.4 : tier === "offpath" ? 0.9 : 0.6;
      const g = el("g", { class: "burst b-" + tier, transform: `translate(${x} ${y})` });
      const ring = el("circle", { r: 8, class: "ring" }); ring.style.setProperty("--s", String(3 + big * 4));
      g.appendChild(ring);
      if (big > 0.8) { const r2 = el("circle", { r: 8, class: "ring r2" }); r2.style.setProperty("--s", String(2 + big * 3)); g.appendChild(r2); }
      const n = big > 1.5 ? 16 : big > 1 ? 12 : big > 0.8 ? 8 : 0;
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
    svg.addEventListener("pointermove", (ev) => { const t = ev.target.closest?.(".cty"); onTip && onTip(t ? t.getAttribute("data-id") : null, ev); });
    svg.addEventListener("pointerleave", () => onTip && onTip(null));
  }
  return api;
}
