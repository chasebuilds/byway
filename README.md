# Byway

**Name the places nobody names.** A daily map game where the rarer your answer, the more it scores.

**Play it: <https://chasebuilds.github.io/byway/>**

One prompt a day per state, like *"Name a county in Kentucky with fewer than 10,000 people"* or *"Name a county that touches Tennessee"*. Type an answer (it autocompletes), get up to five answers, lose a life for each wrong county, and watch the state's map light up. Common answers glow softly. Rare ones burst.

![Byway on desktop and phone](docs/media/hero.jpg)

```
Byway #8 KY  194 pts  Trailblazer
🟪🟩🟪🟥🟥🟥
```

Plain JavaScript. No dependencies, no build step, no accounts, no tracking. Light and dark. Layout checked at 375 px in a desktop browser pane; not yet tried on real phones.

## How scoring works

There is no server, so Byway cannot know what other players typed. Rarity is a **deterministic estimate**, and the UI says so. There are no invented "X% of players" numbers.

The idea: the better known a place is, the sooner a player names it. Familiarity is proxied by population. For every county in the state:

```
rankRarity = rank by population, 0 (biggest) .. 1 (smallest)
logRarity  = 1 - (ln pop - ln minPop) / (ln maxPop - ln minPop)
rarity     = 0.5 * rankRarity + 0.5 * logRarity
points     = 10 + round(90 * rarity)            (10 to 100)
```

Rank keeps the points spread evenly. The log term separates a place that is barely smaller than its neighbour from one that is far smaller. Rarity is measured over the whole pack, not only the prompt's answers. Code and rationale: [`docs/js/rarity.js`](docs/js/rarity.js).

**Tiers** are road types, thinning toward the rarest. They are percentile bands of the pack ranked by population, and they do not change the points:

| Tier | Band of the pack | Colour | Emoji |
|---|---|---|---|
| Highway | biggest 50% | grey | ⬜ |
| Back road | next 30% | green | 🟩 |
| Byway | next 15% | blue | 🟦 |
| Dirt road | next 4% | purple | 🟪 |
| Off the map | smallest 1% (at least one place per pack) | gold | 🟨 |
| Strike | wrong answer | red | 🟥 |

Each answer also shows an honest percentile, like "rarer than 99% of Kentucky counties". That means 99% of the counties are bigger. It says nothing about other players.

**Run odds.** Each place's chance is its share of the pack's total population. Your run's odds are those chances multiplied together, shown as "Your run: 1 in 4.2 billion (estimated)", also on the share card. It is a model of how familiar places are, not a count of what players typed. Milestones: 1 in a million is **Back Country**, a billion is **Ghost Town**, a trillion is **Off the Grid**, and the results screen shows the next one as a goal. Code: [`docs/js/odds.js`](docs/js/odds.js).

Rules: every prompt has at least 6 and at most half of the state as answers. A run ends after **5 answers or 3 strikes**. Text that matches no county never costs a strike. A one-letter typo is read as the county it is closest to, so it can cost a strike if that county is wrong. Reusing an answer is free and scores nothing.

## Modes

## Daily and Unlimited

**Weekly** (top of the home page): one Gentle (green) and one Expert (purple) run for everyone, each on a different state and mode that changes every Monday. **Daily** (below): every state has its own Gentle and Expert run each day, on that state's counties, towns or food, picked by the date, so players who only know their own state still get a fair run. Each run counts once: your first score stands, and Retry is free. Only state dailies played on their own day feed the streak. For now you can play either difficulty in every state. **Unlimited** lets you pick mode, difficulty and state before the run starts, and those runs never touch your score or streak.

Modes:

| Mode | What you name | Data |
|---|---|---|
| Counties | a county (or county or city in Virginia) | Census |
| Cities and towns | an incorporated place, shown as a dot on the state map | Census places, population and location |
| Food and drink | a food or drink linked to the state (foods from other states are wrong answers) | hand-curated list, see LIMITATIONS |

**Gentle** uses prompts with big answer pools and friendly wording, and gives four strikes. **Expert** uses narrow pools and three strikes. Autocomplete forgives typos, dropped letters and swapped letters as you type.

## On a phone

Checked at 375x812 and 390x844, light and dark. Controls are at least 44px, the answer field is 16px so iOS does not zoom, the page respects notch safe areas, the map shrinks above the on-screen keyboard (it follows `visualViewport`) and zooms with pinch or the + and - buttons, and vibration is only used where the browser allows it. Real-device testing on iOS Safari is still outstanding.

## Prompts

Each state gets a prompt per day from the same seed on every device (`FNV-1a` of pack and date, rotated through a seeded shuffle of prompt types so a type does not repeat until all have had a turn). There are **70 prompt generators** across the three modes (counties 42, cities and towns, food). In Gentle mode only friendly types with big answer pools are used, such as: borders a named state, population under or over N, population band, starts or ends with a letter, neighbours of a named county, two steps from a county, compass region, name length, contains or lacks a letter, double letters, suffixes and prefixes, county seat starts with a letter, seat shares the county's name, most or least populous, largest or smallest by area, density, number of neighbours, touches a big county, northernmost, southernmost, easternmost, westernmost, alphabetical edges. Every answer list is computed from the data. Nothing is typed by hand.

## Data and credits

Built by [`tools/build_state.py`](tools/build_state.py) (Python standard library only) into `docs/packs/<state>-counties.json`:

| What | Source | Year |
|---|---|---|
| Boundaries, names, FIPS, land area | U.S. Census Bureau cartographic boundary file, 1:20,000,000 (shapefile, parsed with `struct`) | 2020 |
| Neighbouring counties | Census county adjacency file | 2020 |
| Population | Census population estimates base, `ESTIMATESBASE2020` (April 1, 2020; the 2020 Census count in the Vintage 2023 series) | 2020 |
| Cities and towns | Census Population Estimates (incorporated places, April 2020 base) and the 2020 Gazetteer (internal points) | 2020 |
| Food list | hand-curated in `tools/data/food.tsv` | 2026 |
| County seats | Wikipedia, *List of counties in &lt;State&gt;* | 2026 |

Census data is public domain. Wikipedia text is CC BY-SA 4.0; only county seat names are taken. See [LIMITATIONS.md](LIMITATIONS.md) for caveats.

Shipped states: Kentucky (120 counties), Tennessee (95), Ohio (88), West Virginia (55), Virginia (133, including independent cities), California (58).

## Run it

```bash
python -m http.server 8842 --directory docs     # then open http://localhost:8842
node --test                                      # 117 tests, Node 20+
python tools/build_ky.py                         # rebuild Kentucky
python tools/build_state.py --state TN           # any state in the STATES table
python tools/build_state.py --all                # the six shipped states and the index
```

Add a state: put its USPS code and FIPS in `STATES` in `build_state.py`, run `--state XX`, and add it to the `SHIP` list. Add `?date=2026-12-08` to the URL to preview any day.

Deploy: GitHub Pages from the `docs/` folder.

## Layout

```
docs/                 the whole site (index.html, css/, js/, packs/)
  js/seed.js          daily seed, date maths
  js/match.js         forgiving matching and autocomplete
  js/rarity.js        rarity estimate and tiers
  js/prompts*.js      prompt generators and daily picker
  js/game.js          rules, scoring, ratings
  js/share.js         emoji share text
  js/store.js         localStorage and streaks
  js/map.js, app.js   SVG map and UI
tools/                data builders
test/                 node --test suites
```

The engine is generic: a pack is a list of entities with a name and a population-like weight. New themes (NFL players, Excel functions, Python built-ins) add a pack file and a prompt generator module.

## License

MIT, Chase Builds. See [LICENSE](LICENSE).
