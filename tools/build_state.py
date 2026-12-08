#!/usr/bin/env python3
"""Build a Byway county pack for one US state (or several) from public files.

    python tools/build_state.py --state TN
    python tools/build_state.py --all          # KY TN OH WV VA + packs/index.json

Standard library only. Downloads are cached in tools/cache/ (gitignored).

Sources (all public):
  * Census cartographic boundary file cb_2020_us_county_20m (shapefile): shapes,
    names, FIPS, land area. Parsed here with struct, no GDAL.
  * Census county adjacency file county_adjacency.txt: neighbour counties.
  * Census Population Estimates co-est2023-alldata.csv, column ESTIMATESBASE2020:
    the April 1, 2020 base, which is the 2020 Census count carried into the
    Vintage 2023 series (the keyless Census API now refuses requests).
  * Wikipedia "List of counties in <State>": county seats only.
"""
import argparse
import csv
import html.parser
import io
import json
import math
import os
import re
import struct
import sys
import urllib.parse
import urllib.request
import zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "cache")
OUT = os.path.join(os.path.dirname(HERE), "docs", "packs")
UA = "byway-builder/1.0 (open-source portfolio project)"

URL_SHP = "https://www2.census.gov/geo/tiger/GENZ2020/shp/cb_2020_us_county_20m.zip"
URL_ADJ = "https://www2.census.gov/geo/docs/reference/county_adjacency.txt"
URL_PLACES = ("https://www2.census.gov/programs-surveys/popest/datasets/"
              "2020-2023/cities/totals/sub-est2023.csv")
URL_GAZ = "https://www2.census.gov/geo/docs/maps-data/data/gazetteer/2020_Gazetteer/2020_Gaz_place_national.zip"
URL_POP = ("https://www2.census.gov/programs-surveys/popest/datasets/"
           "2020-2023/counties/totals/co-est2023-alldata.csv")

STATES = {
    "KY": ("21", "Kentucky"), "TN": ("47", "Tennessee"), "OH": ("39", "Ohio"),
    "WV": ("54", "West Virginia"), "VA": ("51", "Virginia"), "CA": ("06", "California"),
    "NC": ("37", "North Carolina"), "IN": ("18", "Indiana"), "IL": ("17", "Illinois"),
    "MO": ("29", "Missouri"), "GA": ("13", "Georgia"), "AL": ("01", "Alabama"),
    "MD": ("24", "Maryland"), "OR": ("41", "Oregon"), "NV": ("32", "Nevada"), "AZ": ("04", "Arizona"), "DC": ("11", "District of Columbia"), "PA": ("42", "Pennsylvania"),
}
ABBR_BY_FIPS = {v[0]: k for k, v in STATES.items()}
SHIP = ["KY", "TN", "OH", "WV", "VA", "CA"]
SQM_PER_SQMI = 2589988.11


def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path) or os.path.getsize(path) < 1000:
        print("  downloading", url)
        req = urllib.request.Request(url, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=180) as r, open(path, "wb") as f:
            f.write(r.read())
    return path


# ---------------------------------------------------------------- shapefile
def read_dbf(data):
    n, hlen, rlen = struct.unpack("<xxxxIHH", data[:12])
    fields, pos = [], 32
    while data[pos] != 0x0D:
        name = data[pos:pos + 11].split(b"\0")[0].decode()
        fields.append((name, data[pos + 16]))
        pos += 32
    rows = []
    for i in range(n):
        rec = data[hlen + i * rlen: hlen + (i + 1) * rlen]
        off, row = 1, {}
        for name, ln in fields:
            row[name] = rec[off:off + ln].decode("latin-1").strip()
            off += ln
        rows.append(row)
    return rows


def read_shp(data):
    """Polygon records -> list of rings per record, each ring a list of (lon, lat)."""
    pos, out = 100, []
    while pos < len(data):
        clen = struct.unpack(">I", data[pos + 4:pos + 8])[0] * 2
        rec = data[pos + 8: pos + 8 + clen]
        pos += 8 + clen
        stype = struct.unpack("<i", rec[:4])[0]
        if stype == 0:
            out.append([])
            continue
        nparts, npts = struct.unpack("<ii", rec[36:44])
        parts = list(struct.unpack("<%di" % nparts, rec[44:44 + 4 * nparts]))
        pts_off = 44 + 4 * nparts
        pts = struct.unpack("<%dd" % (2 * npts), rec[pts_off:pts_off + 16 * npts])
        pts = [(pts[2 * i], pts[2 * i + 1]) for i in range(npts)]
        parts.append(npts)
        out.append([pts[parts[i]:parts[i + 1]] for i in range(nparts)])
    return out


def load_counties(state_fips):
    zpath = fetch(URL_SHP, "cb_county_20m.zip")
    with zipfile.ZipFile(zpath) as z:
        base = [n for n in z.namelist() if n.endswith(".dbf")][0][:-4]
        dbf = read_dbf(z.read(base + ".dbf"))
        shp = read_shp(z.read(base + ".shp"))
    return [(d, s) for d, s in zip(dbf, shp) if d["STATEFP"] == state_fips]


# ---------------------------------------------------------------- geometry
def ring_area(r):
    return sum(r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1] for i in range(len(r) - 1)) / 2


def dp(points, tol):
    """Douglas-Peucker on an open polyline."""
    if len(points) < 3:
        return points
    keep = [False] * len(points)
    keep[0] = keep[-1] = True
    stack = [(0, len(points) - 1)]
    while stack:
        a, b = stack.pop()
        (x1, y1), (x2, y2) = points[a], points[b]
        dx, dy = x2 - x1, y2 - y1
        norm = math.hypot(dx, dy) or 1e-12
        best, idx = 0.0, -1
        for i in range(a + 1, b):
            d = abs(dy * points[i][0] - dx * points[i][1] + x2 * y1 - y2 * x1) / norm
            if d > best:
                best, idx = d, i
        if best > tol:
            keep[idx] = True
            stack += [(a, idx), (idx, b)]
    return [p for p, k in zip(points, keep) if k]


def centroid(ring):
    a = ring_area(ring)
    if abs(a) < 1e-12:
        return ring[0]
    cx = cy = 0.0
    for i in range(len(ring) - 1):
        f = ring[i][0] * ring[i + 1][1] - ring[i + 1][0] * ring[i][1]
        cx += (ring[i][0] + ring[i + 1][0]) * f
        cy += (ring[i][1] + ring[i + 1][1]) * f
    return cx / (6 * a), cy / (6 * a)


def build_paths(recs, width=1000.0, tol_px=0.9):
    allpts = [p for _, rings in recs for r in rings for p in r]
    lat0 = sum(p[1] for p in allpts) / len(allpts)
    k = math.cos(math.radians(lat0))
    minx = min(p[0] for p in allpts) * k
    maxx = max(p[0] for p in allpts) * k
    miny = min(p[1] for p in allpts)
    maxy = max(p[1] for p in allpts)
    scale = (width - 2 * 20) / (maxx - minx)
    h = round((maxy - miny) * scale + 40)

    def proj(p):
        return ((p[0] * k - minx) * scale + 20, (maxy - p[1]) * scale + 20)

    res = {}
    for d, rings in recs:
        segs, big = [], None
        for r in rings:
            if len(r) < 4:
                continue
            pr = [proj(p) for p in r]
            area = abs(ring_area(pr))
            if area < 6:  # tiny islands vanish at this size
                continue
            s = dp(pr[:-1], tol_px)
            if len(s) < 3:
                continue
            segs.append("M" + "L".join("%.1f %.1f" % q for q in s) + "Z")
            if big is None or area > big[0]:
                big = (area, pr)
        cx, cy = centroid(big[1]) if big else (0, 0)
        res[d["GEOID"]] = ("".join(segs), round(cx, 1), round(cy, 1),
                           sum(p[1] for r in rings for p in r) / max(1, sum(len(r) for r in rings)),
                           sum(p[0] for r in rings for p in r) / max(1, sum(len(r) for r in rings)))
    return int(width), h, res, proj


# ---------------------------------------------------------------- tables
def parse_adjacency(path):
    adj, cur = {}, None
    with open(path, encoding="latin-1") as f:
        for row in csv.reader(f, delimiter="\t"):
            if len(row) < 4:
                continue
            if row[0].strip():
                cur = row[1]
                adj.setdefault(cur, set())
            nb = row[3]
            if cur and nb != cur:
                adj[cur].add(nb)
    return adj


def parse_pop(path):
    pop = {}
    with open(path, encoding="latin-1", newline="") as f:
        for r in csv.DictReader(f):
            if r["SUMLEV"] == "050":
                pop[r["STATE"].zfill(2) + r["COUNTY"].zfill(3)] = int(r["ESTIMATESBASE2020"])
    return pop


class TableParser(html.parser.HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables, self._t, self._row, self._cell = [], None, None, None
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self._t = []
        elif tag == "tr" and self._t is not None:
            self._row = []
        elif tag in ("td", "th") and self._row is not None:
            self._cell = []
        elif tag in ("sup", "style") and self._cell is not None:
            self._skip += 1

    def handle_endtag(self, tag):
        if tag in ("sup", "style") and self._skip:
            self._skip -= 1
        elif tag in ("td", "th") and self._cell is not None:
            self._row.append(re.sub(r"\s+", " ", "".join(self._cell)).strip())
            self._cell = None
        elif tag == "tr" and self._row is not None:
            if self._t is not None:
                self._t.append(self._row)
            self._row = None
        elif tag == "table" and self._t is not None:
            self.tables.append(self._t)
            self._t = None

    def handle_data(self, data):
        if self._cell is not None and not self._skip:
            self._cell.append(data)


def fetch_seats(state_name):
    page = "List_of_counties_in_" + state_name.replace(" ", "_")
    url = ("https://en.wikipedia.org/w/api.php?action=parse&prop=text&format=json&formatversion=2&redirects=1&page="
           + urllib.parse.quote(page))
    path = fetch(url, "seats_%s.json" % state_name.replace(" ", "_"))
    with open(path, encoding="utf-8") as f:
        doc = json.load(f)["parse"]["text"]
    tp = TableParser()
    tp.feed(doc)
    seats = {}
    for t in tp.tables:
        if not t:
            continue
        head = [c.lower() for c in t[0]]
        fi = next((i for i, c in enumerate(head) if "fips" in c), None)
        si = next((i for i, c in enumerate(head) if "seat" in c), None)
        if fi is None or si is None:
            continue
        for row in t[1:]:
            if len(row) <= max(fi, si):
                continue
            code = re.sub(r"\D", "", row[fi])
            if len(code) in (3,):
                seats[code] = clean_seat(row[si])
            elif len(code) == 5:
                seats[code[2:]] = clean_seat(row[si])
    return seats


def clean_seat(s):
    s = re.sub(r"\[[^\]]*\]", "", s).strip()
    return s


# ---------------------------------------------------------------- regions
def region_label(lat, lon, lat_cuts, lon_cuts):
    ns = "S" if lat < lat_cuts[0] else ("N" if lat > lat_cuts[1] else "")
    ew = "W" if lon < lon_cuts[0] else ("E" if lon > lon_cuts[1] else "")
    if not ns and not ew:
        return "Central"
    names = {"N": "Northern", "S": "Southern", "E": "Eastern", "W": "Western",
             "NW": "Northwestern", "NE": "Northeastern", "SW": "Southwestern", "SE": "Southeastern"}
    return names[ns + ew]


def display_name(namelsad):
    """'Jefferson County' -> 'Jefferson'; Virginia 'Richmond city' keeps 'city'."""
    n = namelsad
    for suf in (" County", " Parish", " Borough", " Census Area", " Municipality"):
        if n.endswith(suf):
            return n[: -len(suf)]
    return n


# ---------------------------------------------------------------- build
def build(abbr):
    fips, state_name = STATES[abbr]
    print("== %s (%s)" % (state_name, abbr))
    recs = load_counties(fips)
    adj = parse_adjacency(fetch(URL_ADJ, "county_adjacency.txt"))
    pop = parse_pop(fetch(URL_POP, "co-est2023-alldata.csv"))
    try:
        seats = fetch_seats(state_name)
    except Exception as e:  # network or layout change: seats are optional
        print("  seats unavailable:", e)
        seats = {}
    w, h, geo, proj = build_paths([(d, rings) for d, rings in recs])
    lats = sorted(g[3] for g in geo.values())
    lons = sorted(g[4] for g in geo.values())
    third = len(lats) // 3
    lat_cuts = (lats[third], lats[-third - 1])
    lon_cuts = (lons[third], lons[-third - 1])
    byfips = {d["GEOID"]: d for d, _ in recs}

    ents = []
    for d, _ in sorted(recs, key=lambda x: x[0]["NAME"]):
        g = d["GEOID"]
        name = display_name(d["NAMELSAD"])
        is_city = d["NAMELSAD"].endswith(" city")
        seat = seats.get(g[2:])
        if is_city and (not seat or seat.upper() in ("N/A", "NA", "\u2014", "-")):
            seat = name.replace(" city", "")  # independent cities are their own seat
        nbr_in, nbr_out = [], set()
        for n in sorted(adj.get(g, ())):
            if n[:2] == fips:
                if n in byfips:  # the 2010-era file still lists merged counties (Bedford city)
                    nbr_in.append(n)
            elif n[:2] in ABBR_BY_FIPS:
                nbr_out.add(ABBR_BY_FIPS[n[:2]])
            else:
                nbr_out.add(n[:2])
        path, cx, cy, lat, lon = geo[g]
        ents.append({
            "id": g, "name": name, "full": d["NAMELSAD"],
            "pop": pop[g], "seat": seat,
            "area": round(int(d["ALAND"]) / SQM_PER_SQMI, 1),
            "nbrs": nbr_in, "outStates": sorted(nbr_out),
            "region": region_label(lat, lon, lat_cuts, lon_cuts),
            "lat": round(lat, 3), "lon": round(lon, 3),
            "cx": cx, "cy": cy, "path": path,
        })
    # border state codes are stored as USPS letters where known
    pack = {
        "format": 1, "kind": "counties", "id": abbr.lower(),
        "state": {"abbr": abbr, "name": state_name, "fips": fips},
        "title": "%s counties" % state_name,
        "noun": ({"one": "county or city", "many": "counties and cities"} if any(e["full"].endswith(" city") for e in ents)
                 else {"one": "county", "many": "counties"}),
        "viewBox": [w, h],
        "sources": [
            {"what": "Boundaries", "name": "Census cartographic boundary file, 1:20,000,000", "year": 2020,
             "url": "https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html"},
            {"what": "Neighbours", "name": "Census county adjacency file", "year": 2020,
             "url": URL_ADJ},
            {"what": "Population", "name": "Census Population Estimates, April 1 2020 base (2020 Census count, Vintage 2023 series)",
             "year": 2020, "url": URL_POP},
            {"what": "County seats", "name": "Wikipedia, List of counties in %s" % state_name, "year": 2026,
             "url": "https://en.wikipedia.org/wiki/List_of_counties_in_" + state_name.replace(" ", "_")},
        ],
        "regionNote": "Regions are computed from county centroids: outer thirds of the state by latitude and longitude (Northwestern, Southern, and so on).",
        "entities": ents,
    }
    build_places(abbr, recs, ents, proj, w, h, lat_cuts, lon_cuts)
    os.makedirs(OUT, exist_ok=True)
    fn = os.path.join(OUT, "%s-counties.json" % abbr.lower())
    with open(fn, "w", encoding="utf-8") as f:
        json.dump(pack, f, separators=(",", ":"), ensure_ascii=False)
    missing = [e["name"] for e in ents if not e["seat"]]
    print("  %d counties, %.0f KB, seats missing: %s" % (len(ents), os.path.getsize(fn) / 1024, missing or "none"))
    return pack


def point_in_rings(x, y, rings):
    inside = False
    for r in rings:
        j = len(r) - 1
        for i in range(len(r)):
            xi, yi, xj, yj = r[i][0], r[i][1], r[j][0], r[j][1]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                inside = not inside
            j = i
    return inside


def clean_place(raw):
    n = re.sub(r" \((balance|pt\.)\)$", "", raw)
    n = re.sub(r" (metro|metropolitan|urban county|consolidated) government$", "", n)
    n = re.sub(r" (city|town|village|borough|municipality)$", "", n)
    n = n.split("/")[0]
    if "urban county" in raw or "metropolitan government" in raw:
        n = re.sub(r" urban county$", "", n).split("-")[0]
    return n.strip()


def build_places(abbr, recs, county_ents, proj, w, h, lat_cuts, lon_cuts):
    """Incorporated places (cities, towns, villages) with population, county and map position."""
    fips = STATES[abbr][0]
    pop = {}
    with open(fetch(URL_PLACES, "sub-est2023.csv"), encoding="latin-1", newline="") as f:
        for r in csv.DictReader(f):
            if r["SUMLEV"] == "162" and r["STATE"] == fips and r["FUNCSTAT"] in ("A", "F"):
                pop[fips + r["PLACE"]] = (r["NAME"], int(r["ESTIMATESBASE2020"]))
    gaz = {}
    with zipfile.ZipFile(fetch(URL_GAZ, "gaz_place.zip")) as z:
        txt = z.read(z.namelist()[0]).decode("latin-1").splitlines()
    for line in txt[1:]:
        c = [x.strip() for x in line.split("	")]
        if len(c) >= 12 and c[1] in pop:
            gaz[c[1]] = (float(c[10]), float(c[11]))
    cty_name = {e["id"]: e for e in county_ents}
    cty_rings = [(d["GEOID"], rings) for d, rings in recs]
    places = []
    for gid, (raw, p) in pop.items():
        if gid not in gaz or p <= 0:
            continue
        lat, lon = gaz[gid]
        cid = next((g for g, rings in cty_rings if point_in_rings(lon, lat, rings)), None)
        if cid is None:  # 20m boundaries clip coasts and rivers: take the nearest centroid
            cid = min(county_ents, key=lambda e: (e["lat"] - lat) ** 2 + (e["lon"] - lon) ** 2)["id"]
        x, y = proj((lon, lat))
        c = cty_name[cid]
        places.append({"id": "p" + gid, "name": clean_place(raw), "pop": p, "cid": cid, "county": c["name"],
                       "seat": False, "lat": round(lat, 3), "lon": round(lon, 3), "cx": round(x, 1), "cy": round(y, 1),
                       "region": region_label(lat, lon, lat_cuts, lon_cuts)})
    for pl in places:
        pl["seat"] = bool(cty_name[pl["cid"]]["seat"]) and pl["name"].lower() == cty_name[pl["cid"]]["seat"].lower()
    seen = {}
    for pl in places:
        seen.setdefault(pl["name"], []).append(pl)
    for name, group in seen.items():  # same name twice in one state: add the county
        if len(group) > 1:
            for pl in group:
                pl["name"] = "%s (%s)" % (name, pl["county"])
    places.sort(key=lambda e: e["name"])
    pack = {"format": 1, "kind": "places", "id": abbr.lower() + "-places",
            "state": {"abbr": abbr, "name": STATES[abbr][1], "fips": fips}, "mapFrom": abbr.lower(),
            "title": "%s cities and towns" % STATES[abbr][1], "noun": {"one": "city or town", "many": "cities and towns"},
            "viewBox": [w, h],
            "sources": [
                {"what": "Places and population", "name": "Census Population Estimates, incorporated places, April 1 2020 base", "year": 2020, "url": URL_PLACES},
                {"what": "Place locations", "name": "Census 2020 Gazetteer, places (internal points)", "year": 2020, "url": URL_GAZ},
                {"what": "Counties", "name": "Census cartographic boundary file, 1:20,000,000 (point in county)", "year": 2020,
                 "url": "https://www.census.gov/geographies/mapping-files/time-series/geo/cartographic-boundary.html"}],
            "regionNote": "Regions use the same outer-thirds rule as the county pack, applied to each place's internal point.",
            "entities": places}
    fn = os.path.join(OUT, "%s-places.json" % abbr.lower())
    os.makedirs(OUT, exist_ok=True)
    with open(fn, "w", encoding="utf-8") as f:
        json.dump(pack, f, separators=(",", ":"), ensure_ascii=False)
    print("  %d places, %.0f KB" % (len(places), os.path.getsize(fn) / 1024))


def write_index(abbrs):
    idx = {"format": 1, "packs": []}
    for a in abbrs:
        for suffix, kind, label in (("", "counties", "Counties"), ("-places", "places", "Cities and towns"), ("-food", "food", "Food and drink")):
            fn = ("%s-counties" % a.lower()) if suffix == "" else ("%s%s" % (a.lower(), suffix))
            if os.path.exists(os.path.join(OUT, fn + ".json")):
                idx["packs"].append({"id": a.lower() + suffix, "file": "packs/%s.json" % fn, "state": STATES[a][1],
                                     "abbr": a, "kind": kind, "label": label})
    with open(os.path.join(OUT, "index.json"), "w", encoding="utf-8") as f:
        json.dump(idx, f, indent=1)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--state", action="append", help="USPS code, repeatable (e.g. --state TN)")
    ap.add_argument("--index", action="store_true", help="rewrite packs/index.json from the pack files present")
    ap.add_argument("--all", action="store_true", help="build the five shipped states and the index")
    a = ap.parse_args(argv)
    todo = SHIP if a.all else [s.upper() for s in (a.state or [])]
    if not todo and not a.index:
        ap.error("give --state XX or --all")
    for s in todo:
        if s not in STATES:
            ap.error("unknown state %s; add it to STATES" % s)
        build(s)
    if a.all:
        write_index(SHIP)
        import build_food  # food packs are curated, not downloaded
        build_food.main()
        write_index(SHIP)
    if a.index:
        write_index(SHIP)


if __name__ == "__main__":
    main()
