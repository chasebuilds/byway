// Rarity estimate. There is no backend, so there are NO real "X% of players" numbers.
//
// Idea: the more familiar a place is, the more likely a player names it first.
// Familiarity is proxied by population. For every entity in the pack:
//
//   rankRarity = rank by population, 0 (biggest) .. 1 (smallest)
//   logRarity  = 1 - (ln pop - ln minPop) / (ln maxPop - ln minPop)   [0 = biggest]
//   rarity     = 0.5 * rankRarity + 0.5 * logRarity
//
// Rank keeps the four tiers evenly filled; the log term separates a county that
// is barely smaller than its neighbour from one that is far smaller. Rarity is
// measured over the WHOLE pack, not just the prompt's answers, so a prompt with
// only rare answers is a genuinely rare-answer prompt.
//
// points = 10 + round(90 * rarity)   (10 to 100)

export const TIERS = [
  { id: "trodden", name: "Well-trodden", max: 0.25, emoji: "\u{1F7E9}" },
  { id: "offpath", name: "Off the path", max: 0.5, emoji: "\u{1F7E8}" },
  { id: "hidden", name: "Hidden", max: 0.75, emoji: "\u{1F7E7}" },
  { id: "uncharted", name: "Uncharted", max: 1.0001, emoji: "\u{1F7EA}" },
];
export const STRIKE_EMOJI = "\u{1F7E5}";

export function tierOf(rarity) {
  return TIERS.find((t) => rarity < t.max) || TIERS[TIERS.length - 1];
}

export function pointsOf(rarity) {
  return 10 + Math.round(90 * rarity);
}

/** entities need {id, pop}. Returns Map id -> {rarity, points, tier}. */
export function rarityTable(entities, weight = (e) => e.pop) {
  const n = entities.length;
  const ws = entities.map((e) => Math.max(1, weight(e)));
  const lmax = Math.log(Math.max(...ws));
  const lmin = Math.log(Math.min(...ws));
  const order = entities.map((e, i) => [e.id, ws[i]]).sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "en"));
  const rank = new Map(order.map(([id], i) => [id, i]));
  const out = new Map();
  entities.forEach((e, i) => {
    const rr = n > 1 ? rank.get(e.id) / (n - 1) : 0.5;
    const lr = lmax > lmin ? 1 - (Math.log(ws[i]) - lmin) / (lmax - lmin) : 0.5;
    const rarity = 0.5 * rr + 0.5 * lr;
    out.set(e.id, { rarity, points: pointsOf(rarity), tier: tierOf(rarity) });
  });
  return out;
}
