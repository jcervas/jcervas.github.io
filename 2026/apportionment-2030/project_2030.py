#!/usr/bin/env python3
"""
2030 apportionment projection from Census Bureau Vintage population estimates.

Usage:
    python3 project_2030.py NST-EST2026-alldata.csv [--vintage 2026]

Input: the state "alldata" totals file from
  https://www2.census.gov/programs-surveys/popest/datasets/2020-<V>/state/totals/NST-EST<V>-alldata.csv
(columns used: SUMLEV, NAME, ESTIMATESBASE2020, POPESTIMATE2020 ... POPESTIMATE<V>).

Outputs (in ./out): projections.csv, seats.csv, priority.csv, electoral.csv,
and numbers.md (tables/fill-ins pasted into the article).

Method: apportionment population = resident estimate + the state's 2020
Census overseas federal employee count (apportionment_2020.csv), held constant
at every date; ~350k nationally. Projection to April 1, 2030:
  wls - (the article's projection) weighted least-squares line through every
        point in the file (April 2020 base, July 2020 ... July V), with weights
        1, 2, ..., n in date order so the most recent years count most;
        the fitted line is evaluated at April 1, 2030
  ols - the same line with equal weights (footnote alternative)
  avg - average annual numeric change, April 2020 base -> July V, extended
        from July V (footnote alternative; the earlier draft's method)
Seats are assigned with the Huntington-Hill method (2 U.S.C. 2a).
"""
import csv, math, sys, os, heapq, argparse

SEATS_2020 = {  # 2020 Census apportionment (effective 2022-2030)
 "Alabama":7,"Alaska":1,"Arizona":9,"Arkansas":4,"California":52,"Colorado":8,
 "Connecticut":5,"Delaware":1,"Florida":28,"Georgia":14,"Hawaii":2,"Idaho":2,
 "Illinois":17,"Indiana":9,"Iowa":4,"Kansas":4,"Kentucky":6,"Louisiana":6,
 "Maine":2,"Maryland":8,"Massachusetts":9,"Michigan":13,"Minnesota":8,
 "Mississippi":4,"Missouri":8,"Montana":2,"Nebraska":3,"Nevada":4,
 "New Hampshire":2,"New Jersey":12,"New Mexico":3,"New York":26,
 "North Carolina":14,"North Dakota":1,"Ohio":15,"Oklahoma":5,"Oregon":6,
 "Pennsylvania":17,"Rhode Island":2,"South Carolina":7,"South Dakota":1,
 "Tennessee":9,"Texas":38,"Utah":4,"Vermont":1,"Virginia":11,"Washington":10,
 "West Virginia":2,"Wisconsin":8,"Wyoming":1}
assert sum(SEATS_2020.values()) == 435

# Census regions (DC, which has no seat, is in the South)
NE = "Connecticut Maine Massachusetts New_Hampshire New_Jersey New_York Pennsylvania Rhode_Island Vermont"
MW = "Illinois Indiana Iowa Kansas Michigan Minnesota Missouri Nebraska North_Dakota Ohio South_Dakota Wisconsin"
WE = "Alaska Arizona California Colorado Hawaii Idaho Montana Nevada New_Mexico Oregon Utah Washington Wyoming"
REGION = {s: "South" for s in SEATS_2020}
for reg, names in (("Northeast", NE), ("Midwest", MW), ("West", WE)):
    for n in names.split(): REGION[n.replace("_", " ")] = reg
REGIONS = ["Northeast", "Midwest", "South", "West"]
# Seats by region at each census, 1960-2020 (Census Bureau apportionment series,
# via jcervas/democracys-data regional-shift lab)
REGION_HIST = {1960: (108,125,133,69), 1970: (104,121,134,76), 1980: (95,113,142,85),
               1990: (88,105,149,93), 2000: (83,100,154,98), 2010: (78,94,161,102),
               2020: (76,91,164,104)}

# 2024 presidential winner by state (R = Trump, D = Harris).
# Maine and Nebraska split: ME 3D/1R (ME-2 R); NE 4R/1D (NE-2 D).
R24 = {"Alabama","Alaska","Arizona","Arkansas","Florida","Georgia","Idaho",
 "Indiana","Iowa","Kansas","Kentucky","Louisiana","Michigan","Mississippi",
 "Missouri","Montana","Nebraska","Nevada","North Carolina","North Dakota",
 "Ohio","Oklahoma","Pennsylvania","South Carolina","South Dakota","Tennessee",
 "Texas","Utah","West Virginia","Wisconsin","Wyoming"}
# "Blue wall" path: Harris-won states + MI, PA, WI + NE-2
BLUE_WALL = {"Michigan","Pennsylvania","Wisconsin"}
DC_EV = 3

HERE = os.path.dirname(os.path.abspath(__file__))
OVERSEAS = {r["state"]: int(r["overseas"]) for r in
            csv.DictReader(open(os.path.join(HERE, "apportionment_2020.csv")))}

SENATE = {r["state"]: (int(r["sen_D"]), int(r["sen_R"])) for r in csv.DictReader(
    l for l in open(os.path.join(HERE, "senate_2027.csv")) if not l.startswith("#"))}
assert all(sum(v) == 2 for v in SENATE.values()) and len(SENATE) == 50

def senate_ec(ev):
    """Electoral votes allocated by each state's Senate delegation: both D -> all
    D, both R -> all R, split -> half each. DC (no senators) counted D."""
    both_d = sum(v for s, v in ev.items() if SENATE[s] == (2, 0)) + DC_EV
    both_r = sum(v for s, v in ev.items() if SENATE[s] == (0, 2))
    split = sum(v for s, v in ev.items() if SENATE[s] == (1, 1))
    return both_d, both_r, split, both_d + split / 2, both_r + split / 2

def wls_line(ts, ys, ws, x):
    """Weighted least-squares line through (ts, ys), evaluated at x."""
    W = sum(ws)
    tm = sum(w * t for w, t in zip(ws, ts)) / W
    ym = sum(w * y for w, y in zip(ws, ys)) / W
    slope = (sum(w * (t - tm) * (y - ym) for w, t, y in zip(ws, ts, ys))
             / sum(w * (t - tm) ** 2 for w, t in zip(ws, ts)))
    return ym + slope * (x - tm)

def hh(pops, house=435, extra=10):
    """Huntington-Hill priority list; returns seats at `house` and the
    ordered list of (seat#, state, nth seat, priority value) to house+extra."""
    n = {s: 1 for s in pops}
    pq = [(-p / math.sqrt(2), s) for s, p in pops.items()]
    heapq.heapify(pq)
    order, seats = [], None
    for k in range(len(pops) + 1, house + extra + 1):
        pv, s = heapq.heappop(pq)
        n[s] += 1
        order.append((k, s, n[s], -pv))
        if k == house: seats = dict(n)
        heapq.heappush(pq, (-pops[s] / math.sqrt(n[s] * (n[s] + 1)), s))
    return seats, order

def margins(pops, order, house=435):
    """For the last 5 in / first 5 out: people a state could gain/lose and
    keep/obtain that seat (vs. the cutoff priority value)."""
    cut_in = order[house - len(pops) - 1][3]   # seat 435 PV
    cut_out = order[house - len(pops)][3]      # seat 436 PV
    rows = []
    for k, s, n, pv in order[house-len(pops)-5: house-len(pops)+5]:
        mult = math.sqrt(n * (n - 1))
        if k <= house:   # how many fewer residents before losing it to #436
            m = pops[s] - cut_out * mult
        else:            # how many more residents needed to beat #435
            m = cut_in * mult - pops[s]
        rows.append((k, s, n, round(pv), round(m)))
    return rows

def electoral(seats):
    ev = {s: seats[s] + 2 for s in seats}
    def tally(evd):
        r = sum(v for s, v in evd.items() if s in R24)
        d = sum(v for s, v in evd.items() if s not in R24) + DC_EV
        # splits: ME-2 to R, NE-2 to D
        r, d = r + 1, d - 1   # ME-2
        r, d = r - 1, d + 1   # NE-2
        return r, d
    def bw(evd):
        return sum(v for s, v in evd.items() if s not in R24 or s in BLUE_WALL) + DC_EV - 1 + 1
    return ev, tally, bw

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("csv"); ap.add_argument("--vintage", type=int)
    a = ap.parse_args()
    rows = [r for r in csv.DictReader(open(a.csv, encoding="latin-1"))
            if r["SUMLEV"] == "040" and r["NAME"] in SEATS_2020]
    assert len(rows) == 50, len(rows)
    V = a.vintage or max(int(k[-4:]) for k in rows[0] if k.startswith("POPESTIMATE") and k[-4:].isdigit())
    t = (V - 2020) + 0.25          # April 2020 -> July V, years
    h = 2030 - V - 0.25            # July V -> April 2030
    proj = {"wls": {}, "ols": {}, "avg": {}}
    base = {}
    ts = [0.0] + [y - 2020 + 0.25 for y in range(2020, V + 1)]   # years since April 1, 2020
    wts = list(range(1, len(ts) + 1))                            # 1, 2, ..., n: newest counts most
    for r in rows:
        s = r["NAME"]; o = OVERSEAS[s]                           # add 2020 overseas count
        ys = [int(r["ESTIMATESBASE2020"]) + o] + [int(r[f"POPESTIMATE{y}"]) + o for y in range(2020, V + 1)]
        b, p = ys[0], ys[-1]
        base[s] = (b, p)
        proj["wls"][s] = wls_line(ts, ys, wts, 10.0)
        proj["ols"][s] = wls_line(ts, ys, [1] * len(ts), 10.0)
        proj["avg"][s] = p + (p - b) / t * h
    cur = {s: base[s][1] for s in base}
    scen = {"current": cur, **proj}
    os.makedirs("out", exist_ok=True)
    # validation: official 2020 apportionment populations must reproduce 2020 seats
    ap20 = {r["state"]: int(r["app_pop"]) for r in csv.DictReader(open(os.path.join(HERE, "apportionment_2020.csv")))}
    assert hh(ap20)[0] == SEATS_2020, "Huntington-Hill check failed"
    res = {k: hh(v) for k, v in scen.items()}

    with open("out/projections.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["state","base2020_incl_overseas",f"est{V}_incl_overseas","overseas2020"]+[f"proj2030_{k}" for k in proj])
        for s in sorted(base): w.writerow([s, *base[s], OVERSEAS[s]] + [round(proj[k][s]) for k in proj])
    with open("out/seats.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["state","seats2020"]+[f"seats_{k}" for k in scen]+[f"chg_{k}" for k in scen])
        for s in sorted(base):
            w.writerow([s, SEATS_2020[s]]+[res[k][0][s] for k in scen]+[res[k][0][s]-SEATS_2020[s] for k in scen])

    md = [f"<!-- generated by project_2030.py from Vintage {V} -->", ""]
    nat_b = sum(b for b, _ in base.values()); nat_p = sum(cur.values())
    md += [f"- Apportionment population (resident + 2020 overseas), Apr 2020 base: {nat_b:,}", f"- Vintage {V} (July 1, {V}): {nat_p:,} ({(nat_p/nat_b-1)*100:+.2f}%)",
           f"- Projected April 2030 (weighted trend): {round(sum(proj['wls'].values())):,}", ""]
    md += ["### Seat changes vs. 2020 apportionment", "",
           "| State | 2020 | If apportioned today | 2030 (weighted trend) | 2030 (equal weights) | 2030 (avg. change) |",
           "|---|---:|---:|---:|---:|---:|"]
    for s in sorted(base, key=lambda s: -(res["wls"][0][s]-SEATS_2020[s])):
        ch = [res[k][0][s]-SEATS_2020[s] for k in scen]
        if any(ch):
            md.append(f"| {s} | {SEATS_2020[s]} | " + " | ".join(f"{c:+d}" if c else "—" for c in ch) + " |")
    md += ["", "### Article seat table (weighted trend)", "",
           "| State | 2020<br>seats | Change<br>now | Proj. change<br>by 2030 | Proj. pop.<br>2030 | Proj. growth<br>2020⁠–⁠30 |",
           "|---|---:|---:|---:|---:|---:|"]
    fmt = lambda c: f"{c:+d}" if c else "—"
    for s in sorted(base, key=lambda s: (-(res["wls"][0][s]-SEATS_2020[s]), -(res["current"][0][s]-SEATS_2020[s]), s)):
        cw, cc = res["wls"][0][s]-SEATS_2020[s], res["current"][0][s]-SEATS_2020[s]
        if cw or cc:
            pw = proj["wls"][s]
            md.append(f"| {s} | {SEATS_2020[s]} | {fmt(cc)} | {fmt(cw)} | {pw/1e6:.1f}M | {(pw/base[s][0]-1)*100:+.1f}% |")
    tw, tb = sum(proj["wls"].values()), sum(b for b, _ in base.values())
    md.append(f"| *All 50 states* | *435* | | | *{tw/1e6:.1f}M* | *{(tw/tb-1)*100:+.1f}%* |")
    md += ["", "### Seats by Census region, 1960-2030", "",
           "| Census | " + " | ".join(REGIONS) + " | NE+MW |", "|---|" + "---:|" * 5]
    for y, v in REGION_HIST.items():
        md.append(f"| {y} | " + " | ".join(map(str, v)) + f" | {v[0]+v[1]} |")
    with open("out/regions.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["scenario"] + REGIONS + ["pop_share_" + r for r in REGIONS])
        for k in scen:
            rs = [sum(res[k][0][s] for s in base if REGION[s] == r) for r in REGIONS]
            tot = sum(scen[k].values())
            ps = [round(100 * sum(scen[k][s] for s in base if REGION[s] == r) / tot, 2) for r in REGIONS]
            w.writerow([k] + rs + ps)
            if k in ("current", "wls"):
                lab = f"V{V} (now)" if k == "current" else "2030 proj."
                md.append(f"| {lab} | " + " | ".join(map(str, rs)) + f" | {rs[0]+rs[1]} |")
    md += ["", "### On the bubble (weighted-trend projection)", "",
           "| Seat # | State | Its seat | Margin (people) |", "|---:|---|---:|---:|"]
    for k, s, n, pv, m in margins(proj["wls"], res["wls"][1]):
        lab = f"keeps unless {m:,} fewer" if k <= 435 else f"needs {m:,} more"
        md.append(f"| {k} | {s} | {n} | {lab} |")
    with open("out/priority.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["seat","state","nth_seat","priority_value"])
        for k, s, n, pv in res["wls"][1]: w.writerow([k, s, n, round(pv)])

    md += ["", "### Electoral College", "",
           "| Scenario | Trump 2024 states | Harris 2024 states | Blue wall (Harris + MI/PA/WI + NE-2) | Texas EV | Harris states + Texas |",
           "|---|---:|---:|---:|---:|---:|"]
    _, tally, bw = electoral(SEATS_2020)
    md.append(f"| 2024 actual (2020 apportionment) | {tally({s:SEATS_2020[s]+2 for s in base})[0]} | {tally({s:SEATS_2020[s]+2 for s in base})[1]} | {bw({s:SEATS_2020[s]+2 for s in base})} | 40 | {tally({s:SEATS_2020[s]+2 for s in base})[1]+40} |")
    with open("out/electoral.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["scenario","trump2024_states","harris2024_states","blue_wall","texas_ev","harris_plus_texas"])
        for k in scen:
            ev = {s: res[k][0][s]+2 for s in base}
            r, d = tally(ev); b = bw(ev); tx = ev["Texas"]
            w.writerow([k, r, d, b, tx, d + tx])
            md.append(f"| {k} | {r} | {d} | {b} | {tx} | {d + tx} |")
    md += ["", "### Electoral College by Senate delegation (2027 Senate)", "",
           "| Scenario | Both senators D (+DC) | Both R | Split states | D (splits halved) | R (splits halved) |",
           "|---|---:|---:|---:|---:|---:|"]
    labs = [("2020 apportionment", {s: SEATS_2020[s] + 2 for s in base})] + \
           [(k, {s: res[k][0][s] + 2 for s in base}) for k in scen]
    with open("out/senate_ec.csv", "w", newline="") as f:
        w = csv.writer(f); w.writerow(["scenario","both_D_plus_DC","both_R","split","D_halved","R_halved"])
        for lab, ev in labs:
            v = senate_ec(ev); w.writerow([lab, *v])
            md.append(f"| {lab} | " + " | ".join(f"{x:g}" for x in v) + " |")
    md.append("")
    md.append("Split delegations: " + ", ".join(s for s in sorted(SENATE) if SENATE[s] == (1, 1)))
    open("out/numbers.md", "w").write("\n".join(md) + "\n")
    print("\n".join(md))

if __name__ == "__main__":
    main()
