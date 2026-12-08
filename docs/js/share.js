import { TIERS, STRIKE_EMOJI } from "./rarity.js";
import { totalScore, rating } from "./game.js";

export const SITE = "https://chasebuilds.github.io/byway/";
const EMO = Object.fromEntries(TIERS.map((t) => [t.id, t.emoji]));

/** One emoji line: answers in order, then strikes. */
export function emojiLine(g) {
  return g.answers.map((a) => EMO[a.tier]).join("") + g.strikes.map(() => STRIKE_EMOJI).join("");
}

export function shareText(g, { number, stateAbbr, label = "" }) {
  const score = totalScore(g);
  return `Byway #${number} ${stateAbbr}${label ? " " + label : ""}  ${score} pts  ${rating(score, g.answers.length)}\n${emojiLine(g) || "(no answers)"}\n${SITE}`;
}
