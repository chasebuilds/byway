import { dateKey, isDateKey, puzzleNumber, addDays, formatDate, EPOCH } from "./seed.js";
import { buildIndex, suggest } from "./match.js";
import { rarityTable, TIERS } from "./rarity.js";
import { allCandidates, pickPrompt, DIFFICULTIES } from "./prompts.js";
import { isValidSaved, newGame, submit, totalScore, rating, finish, MAX_ANSWERS, MAX_STRIKES } from "./game.js";
import { shareText, emojiLine } from "./share.js";
import { createStore, computeStreak } from "./store.js";
import { drawMap, drawPlacesMap, drawFoodMap } from "./map.js";

const store = createStore(window.localStorage);
const params = new URLSearchParams(location.search);
const clock = () => (isDateKey(params.get("date") || "") ? params.get("date") : dateKey());
const TIER = Object.fromEntries(TIERS.map((t) => [t.id, t]));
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
const mobileNav = h("nav", { class: "mobile-nav glass", "aria-label": "Main" },
  h("a", { href: "#/play", "data-nav": "play" }, "Play"), h("a", { href: "#/archive", "data-nav": "archive" }, "Archive"), h("a", { href: "#/help", "data-nav": "help" }, "How it works"));
document.body.append(mobileNav);
function setNav(which) {
  for (const k of ["play", "archive", "help"]) {
    const a = document.getElementById("nav-" + k);
    if (k === which) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  }
  for (const a of mobileNav.querySelectorAll("a")) { if (a.dataset.nav === which) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); }
}
function refreshChrome(packId) {
  const chip = document.getElementById("state-chip");
  const meta = INDEX && INDEX.packs.find((p) => p.id === packId);
  document.getElementById("state-chip-text").textContent = meta ? meta.state : "Pick a state";
  chip.onclick = () => (location.hash = "#/pick");
  const st = computeStreak(store.liveDates(), clock());
  const sc = document.getElementById("streak-chip");
  sc.hidden = st.current < 1;
  document.getElementById("streak-n").textContent = st.current;
  sc.title = `${st.current} day streak, best ${st.best}`;
}

let ticker = null;
function stopTicker() { if (ticker) { clearInterval(ticker); ticker = null; } }

/* ---------- router ---------- */
async function route() {
  stopTicker();
  const [, view = "", a, b] = location.hash.split("/");
  await loadIndex();
  const saved = store.getPref("state");
  main.replaceChildren();
  window.scrollTo(0, 0);
  try {
    if (view === "pick") { setNav(""); refreshChrome(saved); return await renderPick(); }
    if (view === "help") { setNav("help"); refreshChrome(saved); return await renderHelp(INDEX.packs.some((p) => p.id === saved) ? saved : "ky"); }
    if (view === "archive") { const id = INDEX.packs.some((p) => p.id === a) ? a : INDEX.packs.some((p) => p.id === saved) ? saved : "ky"; setNav("archive"); refreshChrome(id); return await renderArchive(id); }
    if (view === "play" || view === "") {
      const id = a || saved;
      if (!id || !INDEX.packs.some((p) => p.id === id)) { location.hash = "#/pick"; return; }
      let date = b || clock();
      if (!isDateKey(date) || date < EPOCH || date > clock()) date = clock();
      store.setPref("state", id);
      setNav("play"); refreshChrome(id);
      return await renderPlay(id, date);
    }
    location.hash = "#/pick";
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
  const today = clock();
  const route = `<svg class="route" viewBox="0 0 420 70" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" aria-hidden="true"><path d="M8 52C60 52 70 14 130 14s60 40 120 40 70-34 130-34"/></svg>`;
  const hero = h("section", { class: "hero" },
    h("div", { class: "eyebrow" }, "A daily map game"),
    h("h1", {}, "Name the places ", h("em", {}, "nobody"), " names."),
    h("p", {}, "One prompt a day. Five answers, three strikes. The rarer the answer, the more it scores, and the map lights up as you go."));
  hero.insertAdjacentHTML("beforeend", route);
  const grid = h("div", { class: "grid", role: "list" });
  main.append(hero, h("h2", { class: "eyebrow", style: "text-align:center" }, "Pick your state"), grid);
  const mode = store.getPref("mode", "places");
  const diff = store.getPref("diff", "easy");
  const abbrs = [...new Set(INDEX.packs.map((p) => p.abbr))];
  for (const ab of abbrs) {
    const packs = INDEX.packs.filter((p) => p.abbr === ab);
    const target = packs.find((p) => p.kind === mode) || packs[0];
    const done = packs.some((p) => store.getResult(p.id + (diff === "hard" ? "~h" : ""), today));
    const mini = h("div", { class: "mini" });
    const card = h("a", { class: "state-card", href: `#/play/${target.id}/${today}`, role: "listitem", "aria-label": `${target.state}${done ? ", done today" : ""}` },
      mini, h("h3", {}, target.state),
      h("div", { class: "meta" }, h("span", {}, packs.map((p) => p.label.split(" ")[0]).join(" · ")), h("span", { class: "badge " + (done ? "done" : "go") }, done ? "Done today" : "Play today")));
    grid.append(card);
    loadPack(packs[0].id).then(({ pack }) => mini.append(miniMap(pack)));
  }
  main.append(h("p", { class: "foot" }, "Plain JS, no accounts, no tracking. Your streak lives in this browser."));
}

/* ---------- mode and difficulty bar ---------- */
function modeBar(pack, packId, date, diff, page = "play") {
  const modes = INDEX.packs.filter((p) => p.abbr === pack.state.abbr);
  const link = (id) => `#/${page}/${id}` + (page === "play" ? `/${date}` : "");
  const bar = h("div", { class: "modebar", role: "group", "aria-label": "Game mode" },
    h("div", { class: "seg", role: "tablist" }, modes.map((m) => h("a", { href: link(m.id), role: "tab", "aria-selected": String(m.id === packId), class: m.id === packId ? "on" : "" }, m.label))),
    h("div", { class: "seg", role: "group", "aria-label": "Difficulty" }, Object.entries(DIFFICULTIES).map(([k, v]) => h("button", { type: "button", class: k === diff ? "on" : "", "aria-pressed": String(k === diff), title: v.note, onclick: () => { store.setPref("diff", k); route(); } }, v.label))));
  return bar;
}

/* ---------- play ---------- */
async function renderPlay(packId, date) {
  const entry = await loadPack(packId);
  const { pack, index, table, byId, base } = entry;
  const diff = store.getPref("diff", "easy");
  const sid = packId + (diff === "hard" ? "~h" : ""); // Gentle and Expert keep separate results
  store.setPref("mode", pack.kind);
  const prompt = pickPrompt(pack, date, entry.candsFor(diff), diff);
  const answerSet = new Set(prompt.answers);
  const ctx = { index, table, answerSet };
  const isToday = date === clock();
  // Saved games from a different prompt or a rebuilt pack are discarded, never trusted.
  const key = prompt.type + ":" + prompt.key;
  const valid = (g) => isValidSaved(g, key, (id) => byId.has(id));
  const savedRes = store.getResult(sid, date);
  const done = valid(savedRes && savedRes.game) ? savedRes : null;
  const prog = store.getProgress(sid, date);
  let game = done ? done.game : valid(prog) ? prog : newGame(sid, prompt);
  const noun = pack.noun;

  // ----- left panel
  const promptEl = h("h1", { class: "prompt" });
  const words = prompt.text.split(" ");
  promptEl.textContent = prompt.text;
  const meta = h("div", { class: "prompt-meta" },
    h("span", { class: "pill" }, `#${prompt.number}`), h("span", { class: "pill" }, isToday ? "Today" : formatDate(date)),
    h("span", { class: "pill", title: "Number of valid answers" }, `${prompt.answers.length} valid answers`));
  const slots = h("div", { class: "slots", "aria-label": "Answers" }, Array.from({ length: MAX_ANSWERS }, () => h("span", { class: "slot" })));
  const pips = h("div", { class: "strikes", role: "img", "aria-label": `0 of ${game.maxStrikes || MAX_STRIKES} strikes` }, Array.from({ length: game.maxStrikes || MAX_STRIKES }, () => h("span", { class: "strike-pip" }, "×")));
  const live = h("div", { class: "score-live num" });
  const top = h("div", { class: "slots" }, slots, h("span", { class: "score-live num", id: "score" }), pips);
  const left = h("section", { class: "panel glass prompt-card" }, meta, promptEl);
  const mapCard = h("section", { class: "panel glass map-card", "aria-label": "Map" });
  const sr = h("div", { class: "sr", role: "status", "aria-live": "polite" });
  const play = h("div", { class: "play" }, left, mapCard, sr);
  main.append(modeBar(pack, packId, date, diff), play);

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
  const cleanup = new MutationObserver(() => { if (!document.body.contains(main.firstChild)) { tip.remove(); cleanup.disconnect(); } });
  cleanup.observe(main, { childList: true });

  const paint = (g) => {
    g.answers.forEach((a, i) => { slots.children[i].className = "slot t-" + a.tier; revealed.add(a.id); map.mark(a.id, a.tier); map.label(a.id, byId.get(a.id).name); });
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
  input.addEventListener("input", renderChips);
  // On phones the keyboard hides half the screen: shrink the sticky map so lit counties stay above the input.
  input.addEventListener("focus", () => { document.body.classList.add("typing"); });
  input.addEventListener("blur", () => { document.body.classList.remove("typing"); });
  input.addEventListener("keydown", (ev) => {
    if (ev.key === "ArrowDown") { ev.preventDefault(); moveSel(1); } else if (ev.key === "ArrowUp") { ev.preventDefault(); moveSel(-1); } else if (ev.key === "Escape") { input.value = ""; renderChips(); }
  });
  form.addEventListener("submit", (ev) => { ev.preventDefault(); const pickd = sel >= 0 && shown[sel] ? shown[sel].name : input.value; doSubmit(pickd); });

  const persist = () => store.saveProgress(sid, date, game);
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
      if ((a.tier === "uncharted" || a.tier === "hidden") && navigator.vibrate) navigator.vibrate(a.tier === "uncharted" ? [30, 40, 60] : 25);
      say("good", h("span", { class: "tag", style: `background:var(--t-${a.tier})` }, TIER[a.tier].name), `${ev.entity.name}: +${a.points}` + (ev.fuzzy ? " (read as " + ev.entity.name + ")" : ""));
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
    const first = !done;
    if (first) store.saveResult(sid, date, { score, game, live: isToday, number: prompt.number, at: Date.now() });
    store.clearProgress(sid, date);
    refreshChrome(packId);
    for (const a of prompt.answers) if (!revealed.has(a) ) map.ghost(a, table.get(a).tier.id);
    const st = computeStreak(store.liveDates(), clock());
    const missed = prompt.answers.filter((id) => !game.answers.some((a) => a.id === id)).sort((a, b) => table.get(b).rarity - table.get(a).rarity);
    const scoreEl = h("div", { class: "big num", "aria-live": "polite" }, "0");
    const reason = game.reason === "strikes" ? "Out of strikes." : game.reason === "five" ? "Five answers." : "Run ended early.";
    const shareBtn = h("button", { class: "btn primary", type: "button", onclick: doShare }, svgShare(), "Share result");
    const next = h("span", { class: "num" });
    const res = h("div", { class: "result" },
      h("div", { class: "eyebrow" }, `${pack.state.name} #${prompt.number} · ${reason}`),
      scoreEl, h("div", { class: "rating" }, rating(score, game.answers.length)),
      h("div", { class: "emoji", "aria-label": "Your result as colored squares" }, emojiLine(game) || "No answers"),
      h("div", { class: "row" }, shareBtn, h("a", { class: "btn", href: `#/archive/${packId}` }, "Archive")),
      h("div", { class: "stats" }, h("div", {}, h("b", {}, String(st.current)), h("span", { class: "small muted" }, "day streak")), h("div", {}, h("b", {}, String(st.best)), h("span", { class: "small muted" }, "best")),
        h("div", {}, h("b", {}, String(game.answers.length)), h("span", { class: "small muted" }, "answers"))),
      h("div", { class: "sec" }, h("h3", {}, "Your run"),
        h("ul", { class: "list" },
          game.answers.map((a) => h("li", {}, h("i", { class: "dot d-" + a.tier }), h("span", { class: "nm" }, byId.get(a.id).name), h("span", { class: "tg" }, TIER[a.tier].name), h("span", { class: "pt" }, "+" + a.points))),
          game.strikes.map((s) => h("li", {}, h("i", { class: "dot d-strike" }), h("span", { class: "nm" }, byId.get(s.id).name), h("span", { class: "tg" }, "Strike"), h("span", { class: "pt" }, "0"))))),
      missed.length ? h("div", { class: "sec" }, h("h3", {}, "The rarest you could have named"),
        h("ul", { class: "list" }, missed.slice(0, 3).map((id) => { const t = table.get(id); return h("li", {}, h("i", { class: "dot d-" + t.tier.id }), h("span", { class: "nm" }, byId.get(id).name), h("span", { class: "tg" }, t.tier.name), h("span", { class: "pt" }, "+" + t.points)); })),
        h("details", {}, h("summary", {}, `All ${prompt.answers.length} valid answers`),
          h("div", { class: "ans-grid" }, prompt.answers.slice().sort((a, b) => table.get(b).rarity - table.get(a).rarity).map((id) => h("span", {}, h("i", { class: "dot d-" + table.get(id).tier.id, style: "width:9px;height:9px;border-radius:50%;display:inline-block" }), byId.get(id).name))))) : null,
      h("p", { class: "fine" }, "Points come from an estimate based on population. There is no live player data behind them."),
      isToday ? h("p", { class: "small muted" }, "Next puzzle in ", next) : h("a", { class: "btn", href: `#/play/${packId}/${clock()}` }, "Play today's puzzle"),
      h("div", { class: "row" }, isToday ? h("a", { class: "btn", href: `#/play/${packId}/${addDays(date, -1)}` }, "Play yesterday") : null, h("a", { class: "btn", href: "#/pick" }, "Another state")));
    left.replaceChildren(meta, promptEl, res);
    document.body.classList.remove("typing");
    sr.textContent = `Run over. ${reason} You scored ${score} points: ${game.answers.length} correct, ${game.strikes.length} of ${game.maxStrikes || MAX_STRIKES} strikes. Rating: ${rating(score, game.answers.length)}.`;
    // count-up
    const t0 = performance.now();
    const step = (t) => { const k = Math.min(1, (t - t0) / 900); scoreEl.textContent = String(Math.round(score * (1 - Math.pow(1 - k, 3)))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
    if (isToday) { const tick = () => { const n = new Date(); const e = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1); const s = Math.max(0, Math.floor((e - n) / 1000)); next.textContent = [Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60].map((x) => String(x).padStart(2, "0")).join(":"); }; tick(); ticker = setInterval(tick, 1000); }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  async function doShare() {
    const text = shareText(game, { number: prompt.number, stateAbbr: pack.state.abbr, label: ({ counties: "Counties", places: "Towns", food: "Food" })[pack.kind] + (diff === "hard" ? " Expert" : "") });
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
async function renderArchive(packId) {
  const { pack } = await loadPack(packId);
  const diff = store.getPref("diff", "easy");
  const sid = packId + (diff === "hard" ? "~h" : "");
  const today = clock();
  const st = computeStreak(store.liveDates(), today);
  let played = 0;
  const cal = h("div", { class: "cal" });
  for (let i = 0; i < 30; i++) {
    const d = addDays(today, -i);
    if (d < EPOCH) break;
    const r = store.getResult(sid, d);
    const prog = !r && store.getProgress(sid, d);
    if (r) played++;
    cal.append(h("a", { class: "day" + (i === 0 ? " today" : ""), href: `#/play/${packId}/${d}` },
      h("div", { class: "dn" }, h("span", {}, i === 0 ? "Today" : formatDate(d)), h("span", { class: "muted num" }, "#" + puzzleNumber(d))),
      h("div", { class: "em" }, r ? emojiLine(r.game) || "no answers" : prog ? "in progress" : ""),
      h("div", { class: "small muted" }, r ? `${r.score} pts` : prog ? "Resume" : "Play")));
  }
  main.append(
    modeBar(pack, packId, today, diff, "archive"),
    h("div", { class: "page-h" }, h("div", { class: "eyebrow" }, pack.state.name), h("h1", {}, "Archive"),
      h("p", { class: "muted" }, "Every past day is playable. Only a puzzle played on its own day counts toward your streak.")),
    h("div", { class: "panel glass", style: "margin-bottom:14px" }, h("div", { class: "stats" },
      h("div", {}, h("b", {}, String(st.current)), h("span", { class: "small muted" }, "day streak")), h("div", {}, h("b", {}, String(st.best)), h("span", { class: "small muted" }, "best streak")), h("div", {}, h("b", {}, String(played)), h("span", { class: "small muted" }, "played (30 days)")))),
    cal);
}

/* ---------- help ---------- */
async function renderHelp(packId) {
  const { pack } = await loadPack(packId);
  main.append(h("div", { class: "page-h" }, h("div", { class: "eyebrow" }, "How it works"), h("h1", {}, "Rare answers win")),
    h("article", { class: "panel glass prose" },
      h("h2", {}, "The game"),
      h("p", {}, `Every day each state gets one prompt per mode, like "Name a city or town in the Northern part of Kentucky" or "Name a Kentucky food or drink that is a dessert". Type an answer and pick it from the list. You get up to ${MAX_ANSWERS} answers. A wrong answer is a strike: three in Expert, four in Gentle. Text that matches nothing never costs a strike.`),
      h("h2", {}, "Modes"),
      h("p", {}, "Counties, Cities and towns, and Food and drink. Gentle prompts have big answer pools and friendlier wording, with four strikes. Expert prompts are narrower, with three strikes. Gentle and Expert keep separate results."),
      h("h2", {}, "Scoring"),
      h("p", {}, "Each correct answer is worth 10 to 100 points. The less familiar the place, the more it scores. Familiarity is estimated from the Census population estimates base (April 2020):"),
      h("div", { class: "tier-table" }, TIERS.map((t, i) => h("div", {}, h("i", { class: "dot d-" + t.id, style: "width:14px;height:14px;border-radius:50%;display:inline-block" }), h("span", { style: "flex:1" }, t.name), h("span", { class: "muted small" }, `${Math.round(i * 25)} to ${Math.round((i + 1) * 25)} percent rarity`)))),
      h("p", {}, "rarity = half the place's rank by population plus half its position on a log population scale. points = 10 + 90 x rarity."),
      h("h2", {}, "Be honest about the numbers"),
      h("p", {}, "Byway has no server, so it cannot know what other players typed. Rarity is a deterministic estimate, the same for everybody, and the game never shows a made-up \"X percent of players\" figure."),
      h("h2", {}, "Matching"),
      h("p", {}, 'Case, accents, punctuation and a trailing "County" are ignored. "St." and "Saint" match. Autocomplete forgives typos and swapped letters and shows its best guesses as you type. If you press Go on a misspelling, it is read as the single closest name, which can score or can cost a strike.'),
      h("h2", {}, "Streaks and privacy"),
      h("p", {}, "Results and streaks are kept in this browser with localStorage. Nothing is sent anywhere. A streak counts days you finished that day's puzzle on its own day, in any state."),
      h("h2", {}, `Data: ${pack.state.name}`),
      h("ul", {}, pack.sources.map((s) => h("li", {}, `${s.what}: ${s.name} (${s.year}). `, s.what === "County seats" ? "License: CC BY-SA 4.0. " : "", h("a", { href: s.url, rel: "noopener" }, "source")))),
      h("p", { class: "small" }, pack.regionNote)));
}

route();
