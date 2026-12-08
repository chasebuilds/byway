#!/usr/bin/env python3
"""Build the food and drink packs from tools/data/food.tsv.

The list is curated by hand: it is the one hand-typed data set in Byway, and the
`fame` column (1-100) is a human guess at how widely each food is known. It feeds
the rarity estimate the same way population does for counties. Every state pack
holds every food; `here` marks the ones tied to that state, the rest act as
wrong answers (Texas brisket in Kentucky costs a strike).
"""
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "docs", "packs")
sys.path.insert(0, HERE)
from build_state import STATES, SHIP  # noqa: E402


def load():
    rows = []
    with open(os.path.join(HERE, "data", "food.tsv"), encoding="utf-8") as f:
        for ln in f:
            if not ln.strip() or ln.startswith("#"):
                continue
            name, cat, states, fame, aliases = (ln.rstrip("\n").split("|") + [""])[:5]
            rows.append({"name": name.strip(), "cat": cat.strip(), "states": [s for s in states.split(",") if s],
                         "fame": int(fame), "aliases": [a.strip() for a in aliases.split(",") if a.strip()]})
    return rows


def main():
    rows = load()
    os.makedirs(OUT, exist_ok=True)
    for abbr in SHIP:
        ents = [{"id": "f%03d" % i, "name": r["name"], "aliases": r["aliases"], "cat": r["cat"], "pop": r["fame"] * 100,
                 "here": abbr in r["states"]} for i, r in enumerate(rows)]
        pack = {"format": 1, "kind": "food", "id": abbr.lower() + "-food",
                "state": {"abbr": abbr, "name": STATES[abbr][1], "fips": STATES[abbr][0]}, "mapFrom": abbr.lower(),
                "title": "%s food and drink" % STATES[abbr][1], "noun": {"one": "food or drink", "many": "foods and drinks"},
                "viewBox": [1000, 600],
                "sources": [{"what": "Food list", "name": "Hand-curated by the author (tools/data/food.tsv); fame scores are judgement, not data", "year": 2026,
                             "url": "https://github.com/chasebuilds/rare-answers/blob/main/tools/data/food.tsv"}],
                "regionNote": "", "entities": ents}
        fn = os.path.join(OUT, "%s-food.json" % abbr.lower())
        with open(fn, "w", encoding="utf-8") as f:
            json.dump(pack, f, separators=(",", ":"), ensure_ascii=False)
        print("%s: %d foods, %d from here" % (abbr, len(ents), sum(e["here"] for e in ents)))


if __name__ == "__main__":
    main()
