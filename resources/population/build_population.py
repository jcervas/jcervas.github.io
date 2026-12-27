"""Build the static data files for the population dashboard (jonathancervas.com/resources/population/).

Usage:  python3 resources/population/build_population.py <download dir>
Needs mapshaper on the PATH (npm install -g mapshaper). Standard library otherwise.

Missing inputs are downloaded from census.gov into <download dir>:
  https://www2.census.gov/programs-surveys/popest/datasets/2020-<V>/state/totals/NST-EST<V>-ALLDATA.csv
  https://www2.census.gov/programs-surveys/popest/datasets/2020-<V>/counties/totals/co-est<V>-alldata.csv
  https://www2.census.gov/geo/tiger/GENZ2024/shp/cb_2024_us_county_5m.zip   (map shapes)

When a new vintage comes out, add its year to STATE_VINTAGES / COUNTY_VINTAGES and rerun.

Outputs (in resources/population/data/):
  us.json             {stateVintages, countyVintages, us, usc, states: [{id, n, v, c, d}]}
  counties/<ST>.json  {w, h, counties: [{id, n, v, c, d}]}
where v = {vintage: [April 2020 estimates base, July 2020, July 2021, ... July <vintage>]}
c = {vintage: [births, deaths, net international migration, net domestic migration]}, each a list of
[April-June 2020, year ending July 1, 2021, ... year ending July 1, <vintage>], and d is an SVG path.
What the four components leave unexplained is the Census Bureau's "residual"; the page derives it. The page computes the projections itself.
"""
import csv, json, math, subprocess, sys, urllib.request
from pathlib import Path

STATE_VINTAGES = [2021, 2022, 2023, 2024, 2025, 2026]
COUNTY_VINTAGES = [2021, 2022, 2023, 2024, 2025]
BASE = "https://www2.census.gov/programs-surveys/popest/datasets"
SHAPES = "cb_2024_us_county_5m.zip"

if len(sys.argv) != 2:
    sys.exit(__doc__)
raw = Path(sys.argv[1])
raw.mkdir(parents=True, exist_ok=True)
out = Path(__file__).resolve().parent / "data"
(out / "counties").mkdir(parents=True, exist_ok=True)


def fetch(url):
    p = raw / url.rsplit("/", 1)[1]
    if not p.exists():
        print("downloading", url)
        tmp = p.with_suffix(".part")
        urllib.request.urlretrieve(url, tmp)
        tmp.rename(p)
    return p


def rows(path):
    with open(path, encoding="latin-1", newline="") as f:
        yield from csv.DictReader(f)


def series(r, v):
    return [int(r["ESTIMATESBASE2020"])] + [int(r[f"POPESTIMATE{y}"]) for y in range(2020, v + 1)]


def components(r, v):
    """Births, deaths, and migration by period, checked against the change in population."""
    get = lambda name: [int(r[f"{name}{y}"]) for y in range(2020, v + 1)]
    b, d, i, m, res = map(get, ("BIRTHS", "DEATHS", "INTERNATIONALMIG", "DOMESTICMIG", "RESIDUAL"))
    y = series(r, v)
    assert [q - p for p, q in zip(y, y[1:])] == [B - D + I + M + R for B, D, I, M, R in zip(b, d, i, m, res)], r
    return [b, d, i, m]


def total(recs):
    return [[sum(x) for x in zip(*col)] for col in zip(*recs)]


# ---- estimates ----
us, usc, states, counties = {}, {}, {}, {}
for v in STATE_VINTAGES:
    ext = "alldata" if v == 2021 else "ALLDATA"   # the 2021 file name is lowercase
    for r in rows(fetch(f"{BASE}/2020-{v}/state/totals/NST-EST{v}-{ext}.csv")):
        lev, st = int(r["SUMLEV"]), r["STATE"].zfill(2)
        if lev == 10:
            us[v], usc[v] = series(r, v), components(r, v)
        elif lev == 40 and st != "72":            # Puerto Rico is not in the U.S. total
            s = states.setdefault(st, {"id": st, "n": r["NAME"], "v": {}, "c": {}})
            s["v"][v], s["c"][v] = series(r, v), components(r, v)
for v in COUNTY_VINTAGES:
    for r in rows(fetch(f"{BASE}/2020-{v}/counties/totals/co-est{v}-alldata.csv")):
        if int(r["SUMLEV"]) != 50:
            continue
        fips = r["STATE"].zfill(2) + r["COUNTY"].zfill(3)
        c = counties.setdefault(fips, {"id": fips, "v": {}, "c": {}})
        c["n"] = r["CTYNAME"]                     # latest vintage's name wins
        c["v"][v], c["c"][v] = series(r, v), components(r, v)

assert len(states) == 51
for v in STATE_VINTAGES:
    assert us[v] == [sum(x) for x in zip(*(s["v"][v] for s in states.values()))], v
    assert usc[v] == total([s["c"][v] for s in states.values()]), v
for v in COUNTY_VINTAGES:
    for st, s in states.items():
        tot = [sum(x) for x in zip(*(c["v"][v] for k, c in counties.items() if k[:2] == st and v in c["v"]))]
        assert tot == s["v"][v], (v, st)
        assert total([c["c"][v] for k, c in counties.items() if k[:2] == st and v in c["c"]]) == s["c"][v], (v, st)

# Connecticut's eight old counties appear only in Vintage 2021; from Vintage 2022 on
# the Census Bureau reports its nine planning regions. Keep areas in the latest vintage.
dropped = [k for k, c in counties.items() if COUNTY_VINTAGES[-1] not in c["v"]]
print("dropped (not in latest vintage):", dropped)
assert all(k[:2] == "09" for k in dropped)
counties = {k: c for k, c in counties.items() if k not in dropped}

# ---- shapes ----
zip_ = fetch(f"https://www2.census.gov/geo/tiger/GENZ2024/shp/{SHAPES}")
keep = '+STATEFP <= 56'
subprocess.run(["mapshaper", str(zip_), "-filter", keep, "-simplify", "weighted", "25%", "keep-shapes",
                "-o", str(raw / "county.json"), "format=geojson"], check=True)
subprocess.run(["mapshaper", str(zip_), "-filter", keep, "-dissolve", "STATEFP", "-proj", "albersusa",
                "-simplify", "weighted", "6%", "keep-shapes",
                "-o", str(raw / "state.json"), "format=geojson"], check=True)


def polys(g):
    return [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"]


def area(ring):
    return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(ring, ring[1:]))) / 2


def fit(feats, width, height):
    """Scale projected features into a width x height box; return paths and the box used."""
    pts = [p for ps in feats.values() for poly in ps for ring in poly for p in ring]
    x0, x1 = min(p[0] for p in pts), max(p[0] for p in pts)
    y0, y1 = min(p[1] for p in pts), max(p[1] for p in pts)
    k = min(width / (x1 - x0), height / (y1 - y0))
    paths = {}
    for key, ps in feats.items():
        d = ""
        # skip islets under a third of a square pixel, but never the largest piece
        big = max(area(poly[0]) for poly in ps) * k * k
        for poly in ps:
            if area(poly[0]) * k * k < min(0.35, big):
                continue
            for ring in poly:
                q = []
                for x, y in ring:
                    p = (round((x - x0) * k, 1), round((y1 - y) * k, 1))
                    if not q or q[-1] != p:
                        q.append(p)
                if len(q) > 3 or ring is poly[0]:
                    d += "M" + "L".join(f"{x:g},{y:g}" for x, y in q[:-1]) + "Z"
        paths[key] = d
    return paths, round((x1 - x0) * k, 1), round((y1 - y0) * k, 1)


def albers(feats):
    """Equal-area conic projection centered on the features (lon/lat in degrees)."""
    pts = [p for ps in feats.values() for poly in ps for ring in poly for p in ring]
    lon = [p[0] for p in pts]; lat = [p[1] for p in pts]
    l0 = math.radians((min(lon) + max(lon)) / 2)
    a, b = min(lat), max(lat)
    p1, p2 = math.radians(a + (b - a) / 6), math.radians(b - (b - a) / 6)
    n = (math.sin(p1) + math.sin(p2)) / 2
    C = math.cos(p1) ** 2 + 2 * n * math.sin(p1)
    def f(p):
        r = math.sqrt(C - 2 * n * math.sin(math.radians(p[1]))) / n
        t = n * (math.radians(p[0]) - l0)
        return (r * math.sin(t), -r * math.cos(t))
    return {k: [[[f(p) for p in ring] for ring in poly] for poly in ps] for k, ps in feats.items()}


sf = {f["properties"]["STATEFP"]: polys(f["geometry"]) for f in json.load(open(raw / "state.json"))["features"]}
assert set(sf) == set(states)
paths, w, h = fit(sf, 960, 620)
for st, s in states.items():
    s["d"] = paths[st]
    assert s["d"], s["n"]

by_state = {}
for f in json.load(open(raw / "county.json"))["features"]:
    st = f["properties"]["STATEFP"]
    ps = polys(f["geometry"])
    if st == "02":    # the Aleutians cross 180 degrees
        ps = [[[[x - 360 if x > 0 else x, y] for x, y in ring] for ring in poly] for poly in ps]
    if st == "15":    # leave out the uninhabited northwestern Hawaiian Islands
        ps = [p for p in ps if min(x for x, _ in p[0]) > -161]
    by_state.setdefault(st, {})[f["properties"]["GEOID"]] = ps
assert {k for d in by_state.values() for k in d} == set(counties)

dump = lambda o, p: p.write_text(json.dumps(o, separators=(",", ":"), ensure_ascii=False))
for st, feats in by_state.items():
    cp, cw, ch = fit(albers(feats), 960, 760)
    rec = [dict(counties[k], d=cp[k]) for k in sorted(feats, key=lambda k: counties[k]["n"])]
    for r in rec:
        assert r["d"], r
    dump({"w": cw, "h": ch, "counties": rec}, out / "counties" / f"{st}.json")
dump({"stateVintages": STATE_VINTAGES, "countyVintages": COUNTY_VINTAGES, "w": w, "h": h, "us": us, "usc": usc,
      "states": sorted(states.values(), key=lambda s: s["n"])}, out / "us.json")
print(len(states), "states,", len(counties), "counties")
