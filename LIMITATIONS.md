# Limitations

Byway is a portfolio-sized game. These are the honest edges.

- **Rarity is an estimate, not player data.** There is no backend, so nothing knows what other people answered. Scores come from population (see README). A county can be obscure for reasons population does not capture, and a small county that is famous (a distillery, a disaster, a basketball team) is still scored as rare.
- **Population is the April 2020 estimates base**, which is the 2020 Census count carried into the Vintage 2023 series. The Census API now needs a key, so the builder reads the public estimates CSV instead of the decennial tables. Counts can differ slightly from the raw P.L. 94-171 numbers.
- **County seats come from Wikipedia** tables (the only part of the data not from the Census). Virginia independent cities are treated as their own seat.
- **Regions are computed, not traditional.** "Eastern", "Southern Western" and so on come from county centroids (outer thirds of the state), not from names like "Bluegrass" or "Pennyrile".
- **Adjacency comes from the Census county adjacency file**, which predates some Virginia changes. Bedford city (merged into Bedford County in 2013) is dropped because it has no 2020 boundary. Neighbours across water or only by a point follow the Census file.
- **Boundaries are the 1:20,000,000 cartographic file**, simplified again at build time. Shapes are a silhouette, not survey quality, and tiny islands are removed. Lake and river edges are generalised.
- **The daily prompt is computed in the browser from the local date.** Players in different time zones see different "todays" for a few hours. Anyone can read the source and see the day's answers. This is a casual game, not a contest.
- **Local only.** Results and streaks live in one browser's localStorage. Clearing site data or switching device resets them. There is no leaderboard.
- **Matching is forgiving, not magic.** It handles case, accents, punctuation, "St." and "Saint", a trailing "County", missing spaces and one typo that points to a single place. It does not handle nicknames or abbreviations.
- **One pack kind so far.** The engine takes any list of entities with a name and a weight, but only the `counties` prompt generators are written. Other themes (NFL players, Excel functions, Python built-ins) need their own generators and a rarity weight.
- **Not tested on real phones.** Layout was checked at 375 x 812 in a desktop browser pane. The iOS keyboard and Safari were not tried.
- **No audio, no animation preference beyond `prefers-reduced-motion`.**
