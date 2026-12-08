// Run odds: an ESTIMATE from the same familiarity model as the rarity points.
// P(answer) = the entity's share of its pack's total population. The run's odds are the
// product of its answers' probabilities, shown as "1 in N". This is a model of how
// familiar places are, not a count of what players actually typed.

export const MILESTONES = [
  { at: 1e6, name: "Back Country", goal: "1 in a million" },
  { at: 1e9, name: "Ghost Town", goal: "1 in a billion" },
  { at: 1e12, name: "Off the Grid \u{1F30C}", goal: "1 in a trillion" },
];

/** N in "1 in N" for a run, or null when nothing was answered. */
export function runOdds(answers, table) {
  if (!answers.length) return null;
  let logp = 0;
  for (const a of answers) logp += Math.log(table.get(a.id).share);
  return Math.exp(-logp);
}

const UNITS = [[1e15, "quadrillion"], [1e12, "trillion"], [1e9, "billion"], [1e6, "million"]];

export function formatOdds(n) {
  if (n == null) return "";
  for (let i = 0; i < UNITS.length; i++) {
    const [v, w] = UNITS[i];
    if (n < v) continue;
    const x = (n / v).toFixed(1);
    if (x === "1000.0" && i > 0) return `1 in 1.0 ${UNITS[i - 1][1]}`; // 999.97 million reads as 1.0 billion
    return `1 in ${x} ${w}`;
  }
  return `1 in ${Math.round(n).toLocaleString("en-US")}`;
}

/** {name, goal}: the highest milestone reached (or null) and the next one (or null). */
export function milestone(n) {
  if (n == null) return { reached: null, next: MILESTONES[0] };
  let reached = null, next = null;
  for (const m of MILESTONES) { if (n >= m.at) reached = m; else if (!next) next = m; }
  return { reached, next };
}
