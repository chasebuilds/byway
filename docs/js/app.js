import { dateKey, isDateKey, puzzleNumber, addDays, formatDate, EPOCH } from "./seed.js";
import { buildIndex, suggest } from "./match.js";
import { canonTier, rarityTable, TIERS } from "./rarity.js";
import { allCandidates, pickPrompt, DIFFICULTIES } from "./prompts.js";
import { isValidSaved, newGame, submit, totalScore, rating, finish, MAX_ANSWERS, MAX_STRIKES } from "./game.js";
import { shareText, emojiLine } from "./share.js";
import { watchViewport, keepVisible } from "./viewport.js";
import { buzz, patternFor } from "./haptics.js";
import { attachZoom } from "./zoom.js";
import { runOdds, formatOdds, milestone } from "./odds.js";
import { createStore, computeStreak } from "./store.js";
import { drawMap, drawPlacesMap, drawFoodMap } from "./map.js";
import { weekKey, weeklyPackId, stateDailyPackId, runSid, randomDateKey } from "./daily.js";

const store = createStore(window.localStorage);
const params = new URLSearchParams(location.search);
const clock = () => (isDateKey(params.get("date") || "") ? params.get("date") : dateKey());
const TIER = Object.fromEntries(TIERS.map((t) => [t.id, t]));
const tierOf = (id) => TIER[canonTier(id)];
/** Honest percentile line: where this answer sits among the places in the pack. */
const pctLine = (pct, pack) => (pct >= 1 ? `rarer than ${pct}% of ${pack.state.name} ${pack.noun.many}` : `among the most familiar ${pack.state.name} ${pack.noun.many}`);
const main = document.getElementById("main");
const toastEl = document.getElementById("toast");

/* ---------- tiny DOM helper ---------- */
function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k === "text") e.textContent = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c));
  return e;
}
let toastT;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add("on"); clearTimeout(toastT); toastT = setTimeout(() => toastEl.classList.remove("on"), 1800); }

/* ---------- theme ---------- */
function applyTheme(t) { if (t) document.documentElement.dataset.theme = t; else delete document.documentElement.dataset.theme; }
applyTheme(store.getPref("theme"));
document.getElementById("theme").addEventListener("click", () => {
  const cur = document.documentElement.dataset.theme || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  const next = cur === "dark" ? "light" : "dark";
  applyTheme(next); store.setPref("theme", next);
});

/* ---------- packs ---------- */
let INDEX = null;
const cache = new Map();
async function loadIndex() { if (!INDEX) INDEX = await (await fetch("packs/index.json")).json(); return INDEX; }
async function loadPack(id) {
  if (cache.has(id)) return cache.get(id);
  const meta = (await loadIndex()).packs.find((p) => p.id === id);
  if (!meta) throw new Error("no such pack");
  const pack = await (await fetch(meta.file)).json();
  const base = pack.mapFrom ? (await loadPack(pack.mapFrom)).pack : pack;
  const entry = { pack, base, cands: {}, candsFor(d) { return (this.cands[d] ||= allCandidates(pack, d)); }, index: buildIndex(pack.entities), table: rarityTable(pack.entities), byId: new Map(pack.entities.map((e) => [e.id, e])) };
  cache.set(id, entry);
  return entry;
}

/* ---------- chrome ---------- */
watchViewport();
const mobileNav = h("nav", { class: "mobile-nav glass", "aria-label": "Main" },
  h("a", { href: "#/home", "data-nav": "play" }, "Daily"), h("a", { href: "#/pick", "data-nav": "pick" }, "Unlimited"), h("a", { href: "#/archive", "data-nav": "archive" }, "Archive"), h("a", { href: "#/help", "data-nav": "help" }, "How it works"));
document.body.append(mobileNav);
function setNav(which) {
  for (const k of ["play", "pick", "archive", "help"]) {
    const a = document.getElementById("nav-" + k);
    if (k === which) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  for (const a of mobileNav.querySelectorAll("a")) { if (a.dataset.nav === which) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
}
function refreshChrome(packId) {
  const st = computeStreak(store.liveDates(), clock());
  const sc = document.getElementById("streak-chip");
  sc.hidden = st.current < 1;
  document.getElementById("streak-n").textContent = st.current;
  sc.title = `${st.current} day streak, best ${st.best}`;
}

let ticker = null;
function stopTicker() { if (ticker) { clearInterval(ticker); ticker = null; } }

/* ---------- router ---------- */
const LABEL = { counties: "Counties", places: "Cities and towns", food: "Food and drink" };
const validPack = (id) => INDEX.packs.some((p) => p.id === id);
async function route() {
  stopTicker();
  document.body.classList.remove("run-over", "typing");
  const [, view = "", a, b, c, d5] = location.hash.split("/");
  await loadIndex();
  main.replaceChildren();
  window.scrollTo(0, 0);
  refreshChrome();
  try {
    if (view === "pick") { setNav("pick"); return await renderPick(); }
    if (view === "help") { setNav("help"); return await renderHelp(); }
    if (view === "archive") { setNav("archive"); return await renderArchive(); }
    if (view === "weekly" && (a === "easy" || a === "hard")) {
      setNav("play");
      const date = weekKey(clock());
      return await renderPlay(weeklyPackId(INDEX.packs, date, a), date, { diff: a, official: true, scope: "weekly" });
    }
    if (view === "day" && (b === "easy" || b === "hard")) {
      let date = c || clock();
      if (!isDateKey(date) || date < EPOCH || date > clock()) date = clock();
      const id = stateDailyPackId(INDEX.packs, a || "", date, b);
      if (!id) return await renderHome();
      setNav("play");
      return await renderPlay(id, date, { diff: b, official: true, scope: "day" });
    }
    if (view === "free" && validPack(a) && (b === "easy" || b === "hard")) {
      setNav("pick");
      const date = isDateKey(c || "") && c >= EPOCH && c <= clock() ? c : randomDateKey();
      return await renderPlay(a, date, { diff: b, official: false, retry: isDateKey(c || ""), scope: d5 === "wk" ? "weekly" : "day" });
    }
    setNav("play");
    return await renderHome();
  } catch (err) {
    main.replaceChildren(h("div", { class: "panel glass" }, h("h2", {}, "Something went wrong"), h("p", { class: "muted" }, String(err.message || err))));
  }
}
window.addEventListener("hashchange", route);

/* ---------- picker ---------- */
function miniMap(pack) {
  const [w, hgt] = pack.viewBox;
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", `0 0 ${w} ${hgt}`); svg.setAttribute("aria-hidden", "true");
  for (const e of pack.entities) { const p = document.createElementNS("http://www.w3.org/2000/svg", "path"); p.setAttribute("d", e.path); p.setAttribute("class", "cty"); svg.append(p); }
  return svg;
}
async function renderPick() {
  const route = `<svg class="route" viewBox="0 0 420 70" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" aria-hidden="true"><path d="M8 52C60 52 70 14 130 14s60 40 120 40 70-34 130-34"/></svg>`;
  const hero = h("section", { class: "hero" },
    h("div", { class: "eyebrow" }, "Unlimited play"),
    h("h1", {}, "Your game, ", h("em", {}, "your"), " rules."),
    h("p", {}, "Pick a mode, a difficulty and a state. Play as many runs as you like. These do not count toward your daily score or streak."));
  hero.insertAdjacentHTML("beforeend", route);
  const grid = h("div", { class: "grid", role: "list" });
  const pm = store.getPref("mode", "places"), pd = store.getPref("diff", "easy");
  const choose = (k, v) => () => { store.setPref(k, v); route(); };
  const setup = h("div", { class: "setup" },
    h("div", { class: "seg", role: "group", "aria-label": "Game mode" }, [["counties", "Counties"], ["places", "Cities and towns"], ["food", "Food and drink"]].map(([k, l]) => h("button", { type: "button", class: k === pm ? "on" : "", "aria-pressed": String(k === pm), onclick: choose("mode", k) }, l))),
    h("div", { class: "seg", role: "group", "aria-label": "Difficulty" }, Object.entries(DIFFICULTIES).map(([k, v]) => h("button", { type: "button", class: k === pd ? "on" : "", "aria-pressed": String(k === pd), title: v.note, onclick: choose("diff", k) }, v.label))));
  main.append(hero, setup, h("h2", { class: "eyebrow", style: "text-align:center;margin-top:18px" }, "Then pick your state"), grid);
  const abbrs = [...new Set(INDEX.packs.map((p) => p.abbr))];
  for (const ab of abbrs) {
    const packs = INDEX.packs.filter((p) => p.abbr === ab);
    const target = packs.find((p) => p.kind === pm) || packs[0];
    const mini = h("div", { class: "mini" });
    const card = h("a", { class: "state-card", href: `#/free/${target.id}/${pd}`, role: "listitem", "aria-label": `${target.state}, ${LABEL[target.kind]}, ${DIFFICULTIES[pd].label}` },
      mini, h("h3", {}, target.state),
      h("div", { class: "meta" }, h("span", {}, LABEL[target.kind]), h("span", { class: "badge go" }, "Play")));
    grid.append(card);
    loadPack(packs[0].id).then(({ pack }) => mini.append(miniMap(pack)));
  }
  main.append(h("p", { class: "foot" }, "Plain JS, no accounts, no tracking. Your streak lives in this browser."));
}

/* ---------- home: weekly runs on top, a daily run per state below ---------- */
async function renderHome() {
  const today = clock(), wk = weekKey(today);
  main.append(h("section", { class: "hero slim" },
    h("div", { class: "eyebrow" }, "A daily map game"),
    h("h1", {}, "Name the places ", h("em", {}, "nobody"), " names."),
    h("p", {}, "The rarer your answer, the more it scores. Each run counts once: your first score is the one that stands. Retries are free but do not count.")));
  main.append(h("h2", { class: "sect" }, "This week"));
  const grid = h("div", { class: "dailies" });
  main.append(grid);
  for (const diff of ["easy", "hard"]) {
    const id = weeklyPackId(INDEX.packs, wk, diff);
    const meta = INDEX.packs.find((p) => p.id === id);
    const res = store.getResult(runSid(id, diff, "weekly"), wk);
    const mini = h("div", { class: "mini big" });
    const strikes = diff === "easy" ? MAX_STRIKES + 1 : MAX_STRIKES;
    grid.append(h("a", { class: "daily-card " + diff, href: `#/weekly/${diff}` },
      mini,
      h("div", { class: "dc-body" },
        h("div", { class: "eyebrow" }, `Weekly ${DIFFICULTIES[diff].label}`),
        h("h2", {}, `${meta.state}: ${LABEL[meta.kind]}`),
        h("p", { class: "muted small" }, `${DIFFICULTIES[diff].note}. ${MAX_ANSWERS} answers, ${strikes} strikes.`),
        res ? h("div", { class: "dc-done" }, h("b", { class: "num" }, `${res.score} pts`), h("span", { class: "emoji sm" }, emojiLine(res.game)), h("span", { class: "small muted" }, "Counted. Tap to review or retry."))
            : h("span", { class: "btn primary" }, "Play the " + DIFFICULTIES[diff].label.toLowerCase() + " weekly"))));
    loadPack(id).then(({ pack, base }) => mini.append(miniMap(base || pack)));
  }
  main.append(h("h2", { class: "sect" }, "Today, state by state"), h("p", { class: "muted small", style: "margin:-4px 0 10px" }, "One run per state and difficulty each day. For now you can pick either."));
  const states = [...new Map(INDEX.packs.map((p) => [p.abbr, p.state])).entries()];
  const sg = h("div", { class: "states" });
  for (const [abbr, name] of states) {
    const rows = ["easy", "hard"].map((diff) => {
      const id = stateDailyPackId(INDEX.packs, abbr, today, diff), meta = INDEX.packs.find((p) => p.id === id);
      const res = store.getResult(runSid(id, diff, "day"), today);
      return h("a", { class: "srow " + diff, href: `#/day/${abbr.toLowerCase()}/${diff}` },
        h("b", {}, DIFFICULTIES[diff].label), h("span", { class: "muted small" }, LABEL[meta.kind]),
        h("span", { class: "num" }, res ? `${res.score} pts` : "Play"));
    });
    sg.append(h("div", { class: "scard" }, h("h3", {}, name), rows));
  }
  main.append(sg);
  main.append(h("a", { class: "daily-card free", href: "#/pick" },
    h("div", { class: "dc-body" }, h("div", { class: "eyebrow" }, "Want more?"), h("h2", {}, "Unlimited play"),
      h("p", { class: "muted small" }, "Pick any mode, state and difficulty and play as many runs as you like. They do not count toward your score or streak."))));
  main.append(h("p", { class: "foot" }, "Plain JS, no accounts, no tracking. Your streak lives in this browser."));
}

function lockedBar(pack, diff, opts) {
  const tag = opts.official ? (opts.scope === "weekly" ? "Weekly" : "Daily") : opts.retry ? "Retry: does not count" : "Unlimited";
  return h("div", { class: "modebar" }, h("div", { class: "prompt-meta" },
    h("span", { class: "pill on" }, tag), h("span", { class: "pill" }, pack.state.name), h("span", { class: "pill" }, LABEL[pack.kind]), h("span", { class: "pill" }, DIFFICULTIES[diff].label)),
    opts.official ? h("a", { class: "linkbtn", href: "#/home" }, "Back") : h("a", { class: "linkbtn", href: "#/pick" }, "Change game"));
}

/* ---------- play ---------- */
async function renderPlay(packId, date, opts) {
  const entry = await loadPack(packId);
  const { pack, index, table, byId, base } = entry;
  const { diff, official } = opts;
  const scope = opts.scope || "day", weekly = scope === "weekly";
  const sid = runSid(packId, diff, scope); // Gentle, Expert and weekly runs keep separate results
  const prompt = pickPrompt(pack, date, entry.candsFor(diff), diff);
  const answerSet = new Set(prompt.answers);
  const ctx = { index, table, answerSet };
  const isToday = date === clock();
  // Saved games from a different prompt or a rebuilt pack are discarded, never trusted.
  const key = prompt.type + ":" + prompt.key;
  const valid = (g) => isValidSaved(g, key, (id) => byId.has(id));
  const savedRes = store.getResult(sid, date); // an official score, if one exists for this prompt
  const official_ = valid(savedRes && savedRes.game) ? savedRes : null;
  const done = official ? official_ : null;
  const prog = official ? store.getProgress(sid, date) : null;
  let game = done ? done.game : valid(prog) ? prog : newGame(sid, prompt);
  const noun = pack.noun;

  // ----- left panel
  const promptEl = h("h1", { class: "prompt" });
  const words = prompt.text.split(" ");
  promptEl.textContent = prompt.text;
  const meta = h("div", { class: "prompt-meta" },
    h("span", { class: "pill" }, weekly ? "Weekly" : `#${prompt.number}`), h("span", { class: "pill" }, weekly ? "Week of " + formatDate(date) : isToday ? "Today" : formatDate(date)),
    h("span", { class: "pill", title: "Number of valid answers" }, `${prompt.answers.length} valid answers`));
  const slots = h("div", { class: "slots", "aria-label": "Answers" }, Array.from({ length: MAX_ANSWERS }, () => h("span", { class: "slot" })));
  const pips = h("div", { class: "strikes", role: "img", "aria-label": `0 of ${game.maxStrikes || MAX_STRIKES} strikes` }, Array.from({ length: game.maxStrikes || MAX_STRIKES }, () => h("span", { class: "strike-pip" }, "×")));
  const live = h("div", { class: "score-live num" });
  const top = h("div", { class: "slots" }, slots, h("span", { class: "score-live num", id: "score" }), pips);
  const left = h("section", { class: "panel glass prompt-card" }, meta, promptEl);
  const mapCard = h("section", { class: "panel glass map-card", "aria-label": "Map" });
  const sr = h("div", { class: "sr", role: "status", "aria-live": "polite" });
  const play = h("div", { class: "play" }, left, mapCard, sr);
  main.append(lockedBar(pack, diff, opts), play);

  // ----- map
  const tip = h("div", { class: "tip", hidden: true });
  document.body.append(tip);
  const revealed = new Set();
  const mapFn = pack.kind === "places" ? (o) => drawPlacesMap(base, pack, o) : pack.kind === "food" ? (o) => drawFoodMap(base, pack, o) : (o) => drawMap(pack, o);
  const map = mapFn({ interactive: true, onTip(id, ev) {
    if (!id || !(revealed.has(id) || game.over)) { tip.hidden = true; return; }
    const e = byId.get(id); const t = table.get(id);
    tip.textContent = revealed.has(id) || game.over ? `${e.name}${answerSet.has(id) ? "  ·  " + t.points + " pts" : ""}` : "";
    tip.style.left = ev.clientX + "px"; tip.style.top = ev.clientY + "px"; tip.hidden = false;
  } });
  const legend = h("div", { class: "legend" }, TIERS.map((t) => h("span", {}, h("i", { class: "d-" + t.id }), t.name)));
  mapCard.append(map.svg, map.tray || "", legend);
  attachZoom(map.svg, pack.viewBox, mapCard);
  const cleanup = new MutationObserver(() => { if (!document.body.contains(main.firstChild)) { tip.remove(); cleanup.disconnect(); } });
  cleanup.observe(main, { childList: true });

  const paint = (g) => {
    g.answers.forEach((a, i) => { slots.children[i].className = "slot t-" + canonTier(a.tier); revealed.add(a.id); map.mark(a.id, canonTier(a.tier)); map.label(a.id, byId.get(a.id).name); });
    g.strikes.forEach((s, i) => { pips.children[i].classList.add("on"); revealed.add(s.id); map.strike(s.id); });
    pips.setAttribute("aria-label", `${g.strikes.length} of ${game.maxStrikes || MAX_STRIKES} strikes`);
    top.querySelector("#score").innerHTML = `<b>${totalScore(g)}</b> pts`;
  };
  paint(game);

  // ----- input area
  const input = h("input", { type: "text", id: "guess", placeholder: `Type a ${noun.one} name`, autocomplete: "off", autocorrect: "off", autocapitalize: "words", spellcheck: "false", enterkeyhint: "go", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false", "aria-controls": "chips", "aria-label": `Your ${noun.one} answer` });
  const chips = h("div", { class: "chips", id: "chips", role: "listbox", "aria-label": "Suggestions" });
  const hint = h("div", { class: "hint", role: "status", "aria-live": "polite" });
  const go = h("button", { class: "go", type: "submit" }, "Go");
  const form = h("form", { class: "field", autocomplete: "off" }, input, go);
  const fine = h("p", { class: "fine" }, "Rarity is an estimate from population, not from other players. ", h("a", { href: "#/help" }, "How scoring works"));
  const endBtn = h("button", { class: "linkbtn", type: "button", onclick: () => { game = finish(game); persist(); showResult(); } }, "End this run early");
  const inputArea = h("div", { style: "display:flex;flex-direction:column;gap:12px" }, top, chips, form, hint, h("div", { style: "display:flex;justify-content:space-between;gap:10px;align-items:center;flex-wrap:wrap" }, fine, endBtn));
  left.append(inputArea);

  let sel = -1, shown = [];
  const renderChips = () => {
    const used = new Set([...game.answers.map((a) => a.id), ...game.strikes.map((s) => s.id)]);
    shown = suggest(input.value, index, { limit: 6, exclude: used });
    sel = shown.length && input.value.trim() ? 0 : -1;
    chips.replaceChildren(...shown.map((e, i) => h("button", { type: "button", role: "option", id: "opt" + i, "aria-selected": String(i === sel), onpointerdown: (ev) => ev.preventDefault(), onclick: () => doSubmit(e.name) }, e.name)));
    input.setAttribute("aria-expanded", String(shown.length > 0));
    if (sel >= 0) input.setAttribute("aria-activedescendant", "opt" + sel); else input.removeAttribute("aria-activedescendant");
  };
  const moveSel = (d) => { if (!shown.length) return; sel = (sel + d + shown.length) % shown.length; [...chips.children].forEach((c, i) => c.setAttribute("aria-selected", String(i === sel))); input.setAttribute("aria-activedescendant", "opt" + sel); };
  input.addEventListener("input", () => { renderChips(); keepVisible(chips); });
  // On phones the keyboard hides half the screen: shrink the sticky map so lit counties stay above the input.
  input.addEventListener("focus", () => { document.body.classList.add("typing"); setTimeout(() => keepVisible(chips.children.length ? chips : input), 320); });
  input.addEventListener("blur", () => { document.body.classList.remove("typing"); });
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); moveSel(1); } else if (ev.key === "ArrowUp") { ev.preventDefault(); moveSel(-1); } else if (ev.key === "Escape") { input.value = ""; renderChips(); }
  });
  form.addEventListener("submit", (ev) => { ev.preventDefault(); const pickd = sel >= 0 && shown[sel] ? shown[sel].name : input.value; doSubmit(pickd); });

  const persist = () => { if (official) store.saveProgress(sid, date, game); };
  function say(cls, ...kids) { hint.className = "hint " + cls; hint.replaceChildren(...kids); }
  function doSubmit(text) {
    if (!text.trim() || game.over) return;
    const r = submit(game, text, ctx);
    const ev = r.event;
    if (ev.type === "unknown") { say("bad", pack.kind === "food" ? `Not in Byway's ${pack.state.name} food list. Try another. No strike.` : `No ${noun.one} by that name in ${pack.state.name}. Check the spelling. No strike.`); return; }
    if (ev.type === "ambiguous") { say("bad", "Did you mean " + ev.candidates.map((c) => c.name).join(" or ") + "? No strike."); return; }
    if (ev.type === "duplicate") { say("bad", `Already used ${ev.entity.name}.`); input.value = ""; renderChips(); return; }
    game = r.game; input.value = ""; sel = -1; renderChips(); persist();
    if (ev.type === "correct") {
      const a = ev.answer; const i = game.answers.length - 1;
      slots.children[i].className = "slot t-" + a.tier; revealed.add(a.id);
      map.mark(a.id, a.tier); map.label(a.id, ev.entity.name); map.burst(a.id, a.tier);
      { const pat = patternFor(a.tier); if (pat) buzz(pat); }
      say("good", h("span", { class: "tag", style: `background:var(--t-${a.tier})` }, TIER[a.tier].name), `${ev.entity.name}: +${a.points}` + (ev.fuzzy ? " (read as " + ev.entity.name + ")" : ""), h("span", { class: "pct" }, " · " + pctLine(table.get(a.id).pct, pack)));
    } else if (ev.type === "strike") {
      const i = game.strikes.length - 1; pips.children[i].classList.add("on"); pips.setAttribute("aria-label", `${game.strikes.length} of ${game.maxStrikes || MAX_STRIKES} strikes`); revealed.add(ev.entity.id); map.strike(ev.entity.id);
      say("bad", `${ev.entity.name} does not fit this prompt. Strike ${game.strikes.length} of ${game.maxStrikes || MAX_STRIKES}.`);
    }
    top.querySelector("#score").innerHTML = `<b>${totalScore(game)}</b> pts`;
    if (game.over) setTimeout(showResult, ev.type === "correct" ? 1100 : 700);
  }

  // ----- results
  function showResult() {
    const score = totalScore(game);
    if (official) {
      if (!done) store.saveResult(sid, date, { score, game, live: isToday && !weekly, number: prompt.number, at: Date.now() });
      store.clearProgress(sid, date);
    }
    refreshChrome();
    for (const a of prompt.answers) if (!revealed.has(a) ) map.ghost(a, table.get(a).tier.id);
    const st = computeStreak(store.liveDates(), clock());
    const missed = prompt.answers.filter((id) => !game.answers.some((a) => a.id === id)).sort((a, b) => table.get(b).rarity - table.get(a).rarity);
    const scoreEl = h("div", { class: "big num", "aria-live": "polite" }, "0");
    const reason = game.reason === "strikes" ? "Out of strikes." : game.reason === "five" ? "Five answers." : "Run ended early.";
    const shareBtn = h("button", { class: "btn primary", type: "button", onclick: doShare }, svgShare(), "Share result");
    const next = h("span", { class: "num" });
    const odds = runOdds(game.answers, table), ms = milestone(odds);
    const oddsEl = odds == null ? null : h("p", { class: "odds" }, `Your run: ${formatOdds(odds)} (estimated)`, ms.reached ? h("span", { class: "ms" }, ms.reached.name) : null, ms.next ? h("span", { class: "small muted", style: "display:block;font-weight:500" }, `${ms.next.name} at ${ms.next.goal}`) : null);
    const res = h("div", { class: "result" },
      h("div", { class: "eyebrow" }, `${official ? (weekly ? "Official weekly" : "Official daily") : opts.retry ? "Retry" : "Unlimited"} ${DIFFICULTIES[diff].label} · ${pack.state.name} · ${reason}`),
      !official && official_ ? h("p", { class: "small" }, h("b", {}, `Your official score stays ${official_.score}.`), " This run does not count.") : null,
      scoreEl, h("div", { class: "rating" }, rating(score, game.answers.length)),
      h("div", { class: "emoji", "aria-label": "Your result as colored squares" }, emojiLine(game) || "No answers"),
      oddsEl,
      h("div", { class: "row" }, official ? shareBtn : null, h("a", { class: "btn", href: "#/archive" }, "Archive")),
      h("div", { class: "stats" }, h("div", {}, h("b", {}, String(st.current)), h("span", { class: "small muted" }, "day streak")), h("div", {}, h("b", {}, String(st.best)), h("span", { class: "small muted" }, "best")),
        h("div", {}, h("b", {}, String(game.answers.length)), h("span", { class: "small muted" }, "answers"))),
      h("div", { class: "sec" }, h("h3", {}, "Your run"),
        h("ul", { class: "list" },
          game.answers.map((a) => h("li", {}, h("i", { class: "dot d-" + canonTier(a.tier) }), h("span", { class: "nm" }, byId.get(a.id).name), h("span", { class: "tg" }, tierOf(a.tier).name), h("span", { class: "pt" }, "+" + a.points), h("span", { class: "pct" }, pctLine(table.get(a.id).pct, pack)))),
          game.strikes.map((s) => h("li", {}, h("i", { class: "dot d-strike" }), h("span", { class: "nm" }, byId.get(s.id).name), h("span", { class: "tg" }, "Strike"), h("span", { class: "pt" }, "0"))))),
      missed.length ? h("div", { class: "sec" }, h("h3", {}, "The rarest you could have named"),
        h("ul", { class: "list" }, missed.slice(0, 3).map((id) => { const t = table.get(id); return h("li", {}, h("i", { class: "dot d-" + t.tier.id }), h("span", { class: "nm" }, byId.get(id).name), h("span", { class: "tg" }, t.tier.name), h("span", { class: "pt" }, "+" + t.points)); })),
        h("details", {}, h("summary", {}, `All ${prompt.answers.length} valid answers`),
          h("div", { class: "ans-grid" }, prompt.answers.slice().sort((a, b) => table.get(b).rarity - table.get(a).rarity).map((id) => h("span", {}, h("i", { class: "dot d-" + table.get(id).tier.id, style: "width:9px;height:9px;border-radius:50%;display:inline-block" }), byId.get(id).name))))) : null,
      h("p", { class: "fine" }, "Points come from an estimate based on population. There is no live player data behind them."),
      isToday && official && !weekly ? h("p", { class: "small muted" }, "Next daily in ", next) : null,
      h("div", { class: "row" },
        official ? h("a", { class: "btn", href: `#/free/${packId}/${diff}/${date}${weekly ? "/wk" : ""}` }, "Retry (does not count)") : h("button", { class: "btn primary", type: "button", onclick: () => (opts.retry ? (location.hash = `#/free/${packId}/${diff}`) : route()) }, opts.retry ? "Play a new prompt" : "Play again"),
        official ? h("a", { class: "btn", href: weekly ? `#/weekly/${diff === "easy" ? "hard" : "easy"}` : `#/day/${pack.state.abbr.toLowerCase()}/${diff === "easy" ? "hard" : "easy"}${isToday ? "" : "/" + date}` }, `The ${diff === "easy" ? "Expert" : "Gentle"} ${weekly ? "weekly" : "daily"}`) : h("a", { class: "btn", href: "#/home" }, "Home"),
        h("a", { class: "btn", href: "#/pick" }, "Unlimited")));
    left.replaceChildren(meta, promptEl, res);
    document.body.classList.remove("typing"); document.body.classList.add("run-over");
    sr.textContent = `Run over. ${reason} You scored ${score} points: ${game.answers.length} correct, ${game.strikes.length} of ${game.maxStrikes || MAX_STRIKES} strikes. Rating: ${rating(score, game.answers.length)}.`;
    // count-up
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 900); scoreEl.textContent = String(Math.round(score * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    if (isToday && official) { const tick = () => { const n = new Date(); const e = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); const s = Math.max(0, Math.floor((e - n) / 1000)); next.textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, "0")).join(":"); }; tick(); ticker = setInterval(tick, 1000); }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function doShare() {
    const text = shareText(game, { number: prompt.number, stateAbbr: pack.state.abbr, label: (weekly ? "Weekly " : "Daily ") + DIFFICULTIES[diff].label + " " + ({ counties: "Counties", places: "Towns", food: "Food" })[pack.kind], odds: runOdds(game.answers, table) });
    try {
      if (navigator.share && matchMedia("(pointer: coarse)").matches) { await navigator.share({ text }); return; }
      await navigator.clipboard.writeText(text); toast("Copied. Paste it anywhere.");
    } catch {
      const ta = h("textarea", { style: "position:fixed;opacity:0" }, text); document.body.append(ta); ta.select();
      try { document.execCommand("copy"); toast("Copied. Paste it anywhere."); } catch { toast("Copy failed. Select the squares by hand."); }
      ta.remove();
    }
  }

  if (game.over) { showResult(); } else { renderChips(); if (!matchMedia("(pointer: coarse)").matches) input.focus(); }
}
function svgShare() {
  const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("width", "18"); s.setAttribute("height", "18"); s.setAttribute("aria-hidden", "true");
  s.innerHTML = '<path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/>';
  return s;
}

/* ---------- archive ---------- */
async function renderArchive() {
  const today = clock();
  const st = computeStreak(store.liveDates(), today);
  let played = 0;
  const cal = h("div", { class: "cal wide" });
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i);
    if (d < EPOCH) break;
    const rows = [];
    const states = [...new Map(INDEX.packs.map((p) => [p.abbr, p])).keys()];
    for (const abbr of states) for (const diff of ["easy", "hard"]) {
      const id = stateDailyPackId(INDEX.packs, abbr, d, diff), meta = INDEX.packs.find((p) => p.id === id);
      const r = store.getResult(runSid(id, diff, "day"), d);
      if (!r) continue;
      played++;
      rows.push(h("a", { class: "arow", href: `#/day/${abbr.toLowerCase()}/${diff}/${d}` },
        h("b", {}, `${abbr} ${DIFFICULTIES[diff].label}`), h("span", { class: "muted small" }, LABEL[meta.kind]),
        h("span", { class: "em" }, emojiLine(r.game) || "no answers"), h("span", { class: "num" }, String(r.score))));
    }
    if (!rows.length) rows.push(h("a", { class: "arow", href: "#/home" }, h("span", { class: "muted small" }, i === 0 ? "Nothing played yet" : "Nothing played"), h("span", {}), h("span", {}), h("span", { class: "num" }, i === 0 ? "Play" : "")));
    cal.append(h("div", { class: "day" + (i === 0 ? " today" : "") },
      h("div", { class: "dn" }, h("span", {}, i === 0 ? "Today" : formatDate(d)), h("span", { class: "muted num" }, "#" + puzzleNumber(d))), rows));
  }
  main.append(
    h("div", { class: "page-h" }, h("h1", {}, "Archive"), h("p", { class: "muted" }, "Your past state dailies. Any past day is playable from its link, and your first score on each counts. Only dailies played on their own day count toward your streak.")),
    h("div", { class: "panel glass", style: "margin-bottom:14px" }, h("div", { class: "stats" },
      h("div", {}, h("b", {}, String(st.current)), h("span", { class: "small muted" }, "day streak")), h("div", {}, h("b", {}, String(st.best)), h("span", { class: "small muted" }, "best streak")), h("div", {}, h("b", {}, String(played)), h("span", { class: "small muted" }, "dailies played (30 days)")))),
    cal);
}

/* ---------- help ---------- */
async function renderHelp() {
  const { pack } = await loadPack("ky");
  main.append(h("div", { class: "page-h" }, h("div", { class: "eyebrow" }, "How it works"), h("h1", {}, "Rare answers win")),
    h("article", { class: "panel glass prose" },
      h("h2", {}, "The game"),
      h("p", {}, `Every day each state gets one prompt per mode, like "Name a city or town in the Northern part of Kentucky" or "Name a Kentucky food or drink that is a dessert". Type an answer and pick it from the list. You get up to ${MAX_ANSWERS} answers. A wrong answer is a strike: three in Expert, four in Gentle. Text that matches nothing never costs a strike.`),
      h("h2", {}, "Modes"),
      h("p", {}, "Weekly: one Gentle and one Expert run for everyone, each on a different state and mode that changes every Monday. Daily: every state has its own Gentle and Expert run each day, on that state's counties, towns or food, picked by the date. Gentle has big answer pools and four strikes. Expert has narrow pools and three strikes. You can retry any official run, but only your first score counts. Unlimited play lets you pick any mode, state and difficulty and never counts toward a score or streak."),
      h("h2", {}, "Scoring"),
      h("p", {}, "Each correct answer is worth 10 to 100 points. The less familiar the place, the more it scores. Familiarity is estimated from the Census population estimates base (April 2020):"),
      h("div", { class: "tier-table" }, TIERS.map((t) => h("div", {}, h("i", { class: "dot d-" + t.id, style: "width:14px;height:14px;border-radius:50%;display:inline-block" }), h("span", { style: "flex:1" }, t.name), h("span", { class: "muted small" }, t.band)))),
      h("p", {}, "Tiers are bands of the place list, ranked by population, so each state has its own Highways and its own Off the map places. Points follow the rarity score below, not the tier."),
      h("p", {}, "rarity = half the place's rank by population plus half its position on a log population scale. points = 10 + 90 x rarity."),
      h("h2", {}, "Be honest about the numbers"),
      h("p", {}, "Byway has no server, so it cannot know what other players typed. Rarity is a deterministic estimate, the same for everybody, and the game never shows a made-up \"X percent of players\" figure. \"Rarer than 99% of Kentucky counties\" means 99% of the counties are bigger, nothing about players."),
      h("h2", {}, "Run odds"),
      h("p", {}, "Each place gets a chance equal to its share of the state's population in that list. Your run's odds are those chances multiplied together, shown as 1 in N. It is a model of how familiar places are, not a count of what players typed. 1 in a million is Back Country, a billion is Ghost Town, a trillion is Off the Grid."),
      h("h2", {}, "Matching"),
      h("p", {}, 'Case, accents, punctuation and a trailing "County" are ignored. "St." and "Saint" match. Autocomplete forgives typos and swapped letters and shows its best guesses as you type. If you press Go on a misspelling, it is read as the single closest name, which can score or can cost a strike.'),
      h("h2", {}, "Streaks and privacy"),
      h("p", {}, "Results and streaks are kept in this browser with localStorage. Nothing is sent anywhere. A streak counts days you finished that day's puzzle on its own day, in any state."),
      h("h2", {}, `Data: ${pack.state.name}`),
      h("ul", {}, pack.sources.map((s) => h("li", {}, `${s.what}: ${s.name} (${s.year}). `, s.what === "County seats" ? "License: CC BY-SA 4.0. " : "", h("a", { href: s.url, rel: "noopener" }, "source")))),
      h("p", { class: "small" }, pack.regionNote)));
}

route();
