// Pure game rules. A run ends after 5 correct answers or 3 strikes.
import { resolve } from "./match.js";

export const MAX_ANSWERS = 5;
export const MAX_STRIKES = 3;

export function newGame(packId, prompt) {
  return { maxStrikes: prompt.difficulty === "easy" ? MAX_STRIKES + 1 : MAX_STRIKES, packId, date: prompt.date, promptKey: prompt.type + ":" + prompt.key, answers: [], strikes: [], over: false, reason: null };
}

export function totalScore(g) {
  return g.answers.reduce((s, a) => s + a.points, 0);
}

/**
 * ctx: {index, answerSet:Set, table:Map id->{rarity,points,tier}}
 * -> {game, event}. event.type is one of
 * correct | strike | duplicate | unknown | ambiguous | over
 */
export function submit(game, input, ctx) {
  if (game.over) return { game, event: { type: "over" } };
  const r = resolve(input, ctx.index);
  if (r.status === "none") return { game, event: { type: "unknown" } };
  if (r.status === "ambiguous") return { game, event: { type: "ambiguous", candidates: r.candidates } };
  const e = r.entity;
  const used = game.answers.some((a) => a.id === e.id) || game.strikes.some((s) => s.id === e.id);
  if (used) return { game, event: { type: "duplicate", entity: e } };
  const g = { ...game, answers: game.answers.slice(), strikes: game.strikes.slice() };
  if (ctx.answerSet.has(e.id)) {
    const t = ctx.table.get(e.id);
    const a = { id: e.id, points: t.points, tier: t.tier.id, rarity: t.rarity };
    g.answers.push(a);
    if (g.answers.length >= MAX_ANSWERS) { g.over = true; g.reason = "five"; }
    return { game: g, event: { type: "correct", entity: e, answer: a, fuzzy: r.status === "fuzzy" } };
  }
  g.strikes.push({ id: e.id });
  if (g.strikes.length >= (g.maxStrikes || MAX_STRIKES)) { g.over = true; g.reason = "strikes"; }
  return { game: g, event: { type: "strike", entity: e } };
}

/** A saved game is only trusted if it is for this exact prompt and every id still exists in the pack. */
export function isValidSaved(g, promptKey, hasId) {
  return !!g && g.promptKey === promptKey && Array.isArray(g.answers) && Array.isArray(g.strikes) &&
    [...g.answers, ...g.strikes].every((x) => x && hasId(x.id));
}

/** Give up early: ends the run, keeps what was scored. */
export function finish(game) {
  return game.over ? game : { ...game, over: true, reason: "ended" };
}

export function rating(score, answers) {
  if (answers === 0) return "Lost at the trailhead";
  const avg = score / answers;
  if (answers < 3) return "Wanderer";
  if (avg >= 80) return "Cartographer";
  if (avg >= 60) return "Trailblazer";
  if (avg >= 40) return "Pathfinder";
  if (avg >= 25) return "Hiker";
  return "Sightseer";
}
