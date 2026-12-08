// Forgiving answer matching: case, accents, punctuation, "St." vs "Saint",
// a trailing "County", missing spaces ("De Kalb" / "DeKalb"), and one typo.

const SAINT = new Map([["st", "saint"], ["ste", "sainte"]]);
const DROP_TAIL = new Set(["county", "co", "parish"]);

export function normalize(s) {
  let t = String(s)
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9 ]+/g, " ");
  const words = t.split(/\s+/).filter(Boolean).map((w) => SAINT.get(w) || w);
  while (words.length > 1 && DROP_TAIL.has(words[words.length - 1])) words.pop();
  return words.join(" ");
}

const compact = (n) => n.replace(/ /g, "");

/** Levenshtein distance, early exit above `max`. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      const v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      cur.push(v);
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/** Precompute normalized keys for a list of entities ({id, name, aliases?}). */
export function buildIndex(entities) {
  const rows = entities.map((e) => {
    const keys = [e.name, ...(e.aliases || [])].map(normalize);
    return { e, keys, compacts: keys.map(compact) };
  });
  return { rows };
}

/**
 * Resolve typed text to one entity.
 * -> {status:'exact'|'fuzzy'|'none'|'ambiguous', entity?, candidates?}
 */
export function resolve(input, index) {
  const n = normalize(input);
  if (!n) return { status: "none" };
  const c = compact(n);
  let hit = index.rows.filter((r) => r.keys.includes(n));
  if (hit.length === 1) return { status: "exact", entity: hit[0].e };
  if (hit.length > 1) return { status: "ambiguous", candidates: hit.map((r) => r.e) };
  hit = index.rows.filter((r) => r.compacts.includes(c));
  if (hit.length === 1) return { status: "exact", entity: hit[0].e };
  if (hit.length > 1) return { status: "ambiguous", candidates: hit.map((r) => r.e) };
  if (c.length >= 5) {
    const maxd = 1;
    const near = index.rows.filter((r) => r.compacts.some((k) => editDistance(k, c, maxd) <= maxd));
    if (near.length === 1) return { status: "fuzzy", entity: near[0].e };
    if (near.length > 1) return { status: "ambiguous", candidates: near.map((r) => r.e) };
  }
  return { status: "none" };
}

/** Autocomplete: prefix matches first, then word-prefix, then substring. */
export function suggest(query, index, { limit = 6, exclude = new Set() } = {}) {
  const q = normalize(query);
  if (!q) return [];
  const qc = compact(q);
  const scored = [];
  for (const r of index.rows) {
    if (exclude.has(r.e.id)) continue;
    let best = 9;
    r.keys.forEach((k, i) => {
      const kc = r.compacts[i];
      if (k.startsWith(q) || kc.startsWith(qc)) best = Math.min(best, 0);
      else if (k.split(" ").some((w) => w.startsWith(q))) best = Math.min(best, 1);
      else if (k.includes(q)) best = Math.min(best, 2);
    });
    if (best < 9) scored.push([best, r.e]);
  }
  scored.sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name, "en"));
  return scored.slice(0, limit).map((s) => s[1]);
}
