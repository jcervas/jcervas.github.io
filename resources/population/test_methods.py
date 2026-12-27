"""Test the dashboard's projection methods on last decade.

Usage:  python3 resources/population/test_methods.py <download dir>
Standard library only. Run build_population.py first; this reads data/us.json.

Projects April 1, 2020 from the Vintage 2016 estimates (April 2010 base through July 2016), the same
distance from the count as Vintage 2026 is from 2030, and compares the result with the April 1, 2020
estimates base in Vintage 2021. Errors are percentages of that base, for the 50 states and D.C.

Input, downloaded if missing:
  https://www2.census.gov/programs-surveys/popest/datasets/2010-2016/national/totals/nst-est2016-alldata.csv
"""
import csv, json, sys, urllib.request
from pathlib import Path
from statistics import mean, median

URL = "https://www2.census.gov/programs-surveys/popest/datasets/2010-2016/national/totals/nst-est2016-alldata.csv"


def fit(y, weight):
    """Value of the (weighted) least-squares line 10 years after the April base."""
    t = [0] + [i + 0.25 for i in range(len(y) - 1)]
    w = [weight(i) for i in range(len(y))]
    tm = sum(a * b for a, b in zip(w, t)) / sum(w)
    ym = sum(a * b for a, b in zip(w, y)) / sum(w)
    slope = sum(k * (a - tm) * (q - ym) for k, a, q in zip(w, t, y)) / sum(k * (a - tm) ** 2 for k, a in zip(w, t))
    return ym + slope * (10 - tm)


def methods(y):
    t, last = len(y) - 2 + 0.25, y[-1]
    left = 10 - t
    p = {"weighted trend": fit(y, lambda i: i + 1), "linear trend": fit(y, lambda i: 1),
         "average since base": last + (last - y[0]) / t * left,
         "constant growth rate": last * (last / y[0]) ** (left / t)}
    for k in (5, 3, 1):
        p[f"last {k} year(s)"] = last + (last - y[-1 - k]) / k * left
    p["middle of all methods"] = median(p.values())
    return p


if __name__ == "__main__":
    if len(sys.argv) != 2:
        sys.exit(__doc__)
    raw = Path(sys.argv[1])
    raw.mkdir(parents=True, exist_ok=True)
    path = raw / URL.rsplit("/", 1)[1]
    if not path.exists():
        urllib.request.urlretrieve(URL, path)
    states = json.load(open(Path(__file__).resolve().parent / "data" / "us.json"))["states"]
    actual = {s["id"]: s["v"]["2021"][0] for s in states}
    errors, inside = {}, 0
    for r in csv.DictReader(open(path, encoding="latin-1")):
        st = r["STATE"].zfill(2)
        if int(r["SUMLEV"]) != 40 or st not in actual:
            continue
        p = methods([int(r["ESTIMATESBASE2010"])] + [int(r[f"POPESTIMATE{y}"]) for y in range(2010, 2017)])
        inside += min(p.values()) <= actual[st] <= max(p.values())
        for k, v in p.items():
            errors.setdefault(k, []).append((v / actual[st] - 1) * 100)
    n = len(errors["weighted trend"])
    assert n == 51
    print(f"{'method':24}{'mean abs. error':>16}{'median abs. error':>19}")
    for k, e in errors.items():
        print(f"{k:24}{mean(map(abs, e)):15.2f}%{median(map(abs, e)):18.2f}%")
    print(f"2020 population inside the range of methods: {inside} of {n}")
