import { TIERS, STRIKE_EMOJI, canonTier } from "./rarity.js";
import { formatOdds, milestone } from "./odds.js";
import { totalScore, rating } from "./game.js";

export const SITE = "https://chasebuilds.github.io/byway/";
const EMO = Object.fromEntries(TIERS.map((t) => [t.id, t.emoji]));

/** One emoji line: answers in order, then strikes. */
export function emojiLine(g) {
  return g.answers.map((a) => EMO[canonTier(a.tier)]).join("") + g.strikes.map(() => STRIKE_EMOJI).join("");
}

export function shareText(g, { number, stateAbbr, label = "", odds = null }) {
  const score = totalScore(g);
  return `Byway #${number} ${stateAbbr}${label ? " " + label : ""}  ${score} pts  ${rating(score, g.answers.length)}\n${emojiLine(g) || "(no answers)"}\n${oddsLine(odds)}${SITE}`;
}

/** "Run odds: 1 in 4.2 billion (estimated), Ghost Town\n" or "" when there is no run. */
export function oddsLine(odds) {
  if (odds == null) return "";
  const { reached } = milestone(odds);
  return `Run odds: ${formatOdds(odds)} (estimated)${reached ? ", " + reached.name : ""}\n`;
}
