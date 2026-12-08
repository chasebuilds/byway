// Rarity estimate. There is no backend, so there are NO real "X% of players" numbers.
//
// Idea: the more familiar a place is, the more likely a player names it first.
// Familiarity is proxied by population. For every entity in the pack:
//
//   rankRarity = rank by population, 0 (biggest) .. 1 (smallest)
//   logRarity  = 1 - (ln pop - ln minPop) / (ln maxPop - ln minPop)   [0 = biggest]
//   rarity     = 0.5 * rankRarity + 0.5 * logRarity
//
// Rank keeps the points spread evenly; the log term separates a county that
// is barely smaller than its neighbour from one that is far smaller. Rarity is
// measured over the WHOLE pack, not just the prompt's answers, so a prompt with
// only rare answers is a genuinely rare-answer prompt.
//
// points = 10 + round(90 * rarity)   (10 to 100)

// Tiers are road types, thinning toward the rarest. They are percentile bands of the
// pack, ranked by familiarity (population): Highway = the biggest 50%, Back road the
// next 30%, Byway 15%, Dirt road 4%, Off the map = the smallest 1% (never fewer than
// one entity per pack). Points do not depend on the tier, only on the rarity score.
export const TIERS = [
  { id: "highway", name: "Highway", band: "biggest 50%", emoji: "\u2B1C" },
  { id: "backroad", name: "Back road", band: "next 30%", emoji: "\u{1F7E9}" },
  { id: "byway", name: "Byway", band: "next 15%", emoji: "\u{1F7E6}" },
  { id: "dirt", name: "Dirt road", band: "next 4%", emoji: "\u{1F7EA}" },
  { id: "offmap", name: "Off the map", band: "smallest 1%", emoji: "\u{1F7E8}" },
];
export const STRIKE_EMOJI = "\u{1F7E5}";
// Ids from before the road tiers, kept so old saved runs still draw.
const LEGACY = { trodden: "highway", offpath: "backroad", hidden: "byway", uncharted: "dirt" };
export const canonTier = (id) => LEGACY[id] || id;

/** Tier for rank r (0 = most familiar) in a pack of n. */
export function tierByRank(r, n) {
  const k = Math.max(1, Math.round(0.01 * n));
  const offFrom = n - k;
  const dirtFrom = Math.min(Math.round(0.95 * n), offFrom);
  const byFrom = Math.min(Math.round(0.8 * n), dirtFrom);
  const backFrom = Math.min(Math.round(0.5 * n), byFrom);
  const id = r >= offFrom ? "offmap" : r >= dirtFrom ? "dirt" : r >= byFrom ? "byway" : r >= backFrom ? "backroad" : "highway";
  return TIERS.find((t) => t.id === id);
}

export function pointsOf(rarity) {
  return 10 + Math.round(90 * rarity);
}

/** entities need {id, pop}. Returns Map id -> {rarity, points, tier, pct, share}.
 *  pct   = whole percent of the pack that is more familiar than this entity (0 to 99).
 *  share = this entity's share of the pack's total familiarity; run odds multiply these. */
export function rarityTable(entities, weight = (e) => e.pop) {
  const n = entities.length;
  const ws = entities.map((e) => Math.max(1, weight(e)));
  const lmax = Math.log(Math.max(...ws));
  const lmin = Math.log(Math.min(...ws));
  const order = entities.map((e, i) => [e.id, ws[i]]).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "en"));
  const rank = new Map(order.map(([id], i) => [id, i]));
  const total = ws.reduce((x, y) => x + y, 0);
  const out = new Map();
  entities.forEach((e, i) => {
    const rr = n > 1 ? rank.get(e.id) / (n - 1) : 0.5;
    const lr = lmax > lmin ? 1 - (Math.log(ws[i]) - lmin) / (lmax - lmin) : 0.5;
    const rarity = 0.5 * rr + 0.5 * lr;
    const more = ws.filter((w) => w > ws[i]).length; // strictly more familiar: ties share a percentile
    out.set(e.id, { rarity, points: pointsOf(rarity), tier: tierByRank(rank.get(e.id), n), pct: Math.floor((100 * more) / n), share: ws[i] / total });
  });
  return out;
}
