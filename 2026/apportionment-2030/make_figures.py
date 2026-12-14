#!/usr/bin/env python3
"""Regenerate the figures and the reading page from the latest projection run.

Run after project_2030.py:
    python3 make_figures.py
Writes seats-by-region.svg, seat-change-map.svg and out/draft.html (the article
with figures inlined, for the claude.ai reading page). Needs `pip install markdown`.
"""
import csv, html, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)
import project_2030 as pj

num = open(P("out", "numbers.md")).read()
V = re.search(r"from Vintage (\d{4})", num).group(1)

# ---------- chart: seats by region ----------
reg = {r["scenario"]: r for r in csv.DictReader(open(P("out", "regions.csv")))}["long"]
D = {k: list(pj.REGION_HIST[y][i] for y in sorted(pj.REGION_HIST)) + [int(reg[k])]
     for i, k in enumerate(pj.REGIONS)}
C = {"South": "#c2410c", "West": "#0f766e", "Midwest": "#7c3aed", "Northeast": "#475569"}
Y = list(range(1960, 2040, 10))
W, H, l, r, t, b = 680, 340, 40, 96, 16, 30
lo = min(60, min(min(v) for v in D.values()) // 20 * 20)
hi = max(180, -(-max(max(v) for v in D.values()) // 20) * 20)
x = lambda y: l + (y - 1960) / 70 * (W - l - r)
yv = lambda v: t + (hi - v) / (hi - lo) * (H - t - b)
s = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="House seats by Census region, 1960 to 2030 projected" style="width:100%;height:auto;font:12px Inter,system-ui,sans-serif">']
for v in range(lo, hi + 1, 20):
    s.append(f'<line x1="{l}" x2="{W-r}" y1="{yv(v):.1f}" y2="{yv(v):.1f}" stroke="currentColor" stroke-opacity=".15"/><text x="{l-6}" y="{yv(v)+4:.1f}" text-anchor="end" fill="currentColor" fill-opacity=".6">{v}</text>')
for y in Y:
    s.append(f'<text x="{x(y):.1f}" y="{H-10}" text-anchor="middle" fill="currentColor" fill-opacity=".6">{y if y < 2030 else "2030*"}</text>')
s.append(f'<line x1="{x(2020):.1f}" x2="{x(2020):.1f}" y1="{t}" y2="{H-b}" stroke="currentColor" stroke-opacity=".3" stroke-dasharray="2 3"/>')
for k, v in D.items():
    c = C[k]; pts = [(x(y), yv(n)) for y, n in zip(Y, v)]
    s.append(f'<polyline fill="none" stroke="{c}" stroke-width="2.5" points="{" ".join(f"{a:.1f},{q:.1f}" for a, q in pts[:7])}"/>')
    s.append(f'<line x1="{pts[6][0]:.1f}" y1="{pts[6][1]:.1f}" x2="{pts[7][0]:.1f}" y2="{pts[7][1]:.1f}" stroke="{c}" stroke-width="2.5" stroke-dasharray="5 4"/>')
    s += [f'<circle cx="{a:.1f}" cy="{q:.1f}" r="3" fill="{c}"/>' for a, q in pts]
    s.append(f'<text x="{pts[7][0]+8:.1f}" y="{pts[7][1]+4:.1f}" fill="{c}" font-weight="600">{k} {v[-1]}</text>')
s.append("</svg>")
chart = "".join(s)

# ---------- map: seat change by state ----------
geo = json.load(open(P("state-outlines.json")))
ch = {r["state"]: int(r["chg_long"]) for r in csv.DictReader(open(P("out", "seats.csv")))}
G = ["#e3e5e8", "#99d8c9", "#41ae9a", "#1b7f6c", "#0b5a4c", "#06382f"]
L = ["#e3e5e8", "#fdc58f", "#f28c3c", "#d4651a", "#b4480c", "#7f2f05"]
col = lambda c: G[min(c, 5)] if c >= 0 else L[min(-c, 5)]
MW, MH = geo["width"], geo["height"]
s = [f'<svg viewBox="0 0 {MW:g} {MH:g}" role="img" aria-label="Map of projected House seat changes by state, 2020 to 2030" style="width:100%;height:auto;font:600 15px Inter,system-ui,sans-serif">']
labels = []
off = {"Florida": (25, 25), "Idaho": (0, 30), "California": (-10, 20), "Minnesota": (0, 10), "Illinois": (0, 10)}
small = {"Rhode Island": (1095, 262, 1100, 280), "Connecticut": (1070, 262, 1060, 300),
         "Delaware": (1040, 330, 1090, 350), "New Jersey": (1055, 290, 1110, 320),
         "Massachusetts": (1100, 200, 1125, 175), "New Hampshire": (1085, 150, 1120, 130),
         "Vermont": (1060, 140, 1040, 110), "Maryland": (1030, 320, 1080, 380)}
for st in geo["states"]:
    c = ch[st["name"]]; o = st["outline"]
    polys = [o["coordinates"]] if o["type"] == "Polygon" else o["coordinates"]
    path = "".join("M" + "L".join(f"{p[0]:g},{p[1]:g}" for p in ring) + "Z" for poly in polys for ring in poly)
    s.append(f'<path d="{path}" fill="{col(c)}" stroke="#fff" stroke-width="1"><title>{st["name"]}: {c:+d}</title></path>')
    if not c:
        continue
    cx, cy = st["centroid"]; lab = f'{st["st"]} {c:+d}'.replace("-", "−")
    if st["name"] in small:
        x2, y2, tx, ty = small[st["name"]]
        labels.append(f'<line x1="{cx:g}" y1="{cy+3:g}" x2="{x2}" y2="{y2}" stroke="#555"/><text x="{tx}" y="{ty}" text-anchor="middle" fill="#333">{lab}</text>')
    else:
        dx, dy = off.get(st["name"], (0, 0))
        labels.append(f'<text x="{cx+dx:g}" y="{cy+dy+5:g}" text-anchor="middle" fill="{"#fff" if abs(c) >= 2 else "#1b1d21"}">{lab}</text>')
s += labels
vals = sorted(set(ch.values()) | {0})
lx = MW - 20 - 44 * len(vals); ly = MH - 40
for i, c in enumerate(vals):
    s.append(f'<rect x="{lx+i*44}" y="{ly}" width="42" height="14" fill="{col(c)}"/><text x="{lx+i*44+21}" y="{ly+32}" text-anchor="middle" font-weight="400" font-size="17" fill="#555">{("%+d" % c if c else "0").replace("-", chr(8722))}</text>')
s.append("</svg>")
smap = "".join(s)

xmlns = lambda v: v.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
open(P("seats-by-region.svg"), "w").write(xmlns(chart).replace("currentColor", "#1b1d21"))
open(P("seat-change-map.svg"), "w").write(xmlns(smap))
moved = sum(v for v in ch.values() if v > 0)
caps = {
 "seats-by-region.svg": (chart, f"House seats by Census region, 1960–2020, with the 2030 projection (dashed) from Vintage {V} estimates, long-run trend."),
 "seat-change-map.svg": (smap, f"Projected change in House seats, 2020 to 2030, from Vintage {V} estimates (long-run trend, including 2020 overseas counts). Teal states gain seats, orange states lose them. {moved} seats change states."),
}

# ---------- data for the interactive map (seat-map.js) ----------
pr = {r["state"]: r for r in csv.DictReader(open(P("out", "projections.csv")))}
se = {r["state"]: r for r in csv.DictReader(open(P("out", "seats.csv")))}
pop = {k: float(v["proj2030_long"]) for k, v in pr.items()}
_, order = pj.hh(pop)
cut_in = order[435 - 51][3]; cut_out = order[435 - 50][3]   # priority values of seats 435, 436
abbr = {g["name"]: g["st"] for g in geo["states"]}
rows = []
for k in sorted(se):
    n = int(se[k]["seats_long"]); p = pop[k]
    gain = cut_in * (n * (n + 1)) ** 0.5 - p                  # more people for seat n+1
    lose = p - cut_out * (n * (n - 1)) ** 0.5 if n > 1 else None  # fewer people to drop seat n
    rows.append({"name": k, "st": abbr[k], "s20": int(se[k]["seats2020"]),
                 "now": int(se[k]["seats_current"]), "long": n,
                 "short": int(se[k]["seats_short"]), "geom": int(se[k]["seats_geom"]),
                 "b20": int(pr[k]["base2020_incl_overseas"]), "est": int(pr[k][f"est{V}_incl_overseas"]),
                 "p30": round(p), "gain": round(gain), "lose": None if lose is None else round(lose)})
json.dump({"vintage": int(V), "states": rows}, open(P("seat-map.json"), "w"), separators=(",", ":"))

# ---------- reading page ----------
import markdown
src = open(P("article-draft.md")).read()
_, fm, body = src.split("---", 2)
title = re.search(r'title: "(.*)"', fm).group(1)
body = re.sub(r"<!--.*?-->", "", body, flags=re.S)
notes, out, i = [], "", 0
while (j := body.find("^[", i)) >= 0:
    out += body[i:j]; d = 0; k = j + 1
    while True:
        d += {"[": 1, "]": -1}.get(body[k], 0)
        if d == 0: break
        k += 1
    notes.append(body[j+2:k]); n = len(notes)
    out += f'<sup id="r{n}"><a href="#n{n}">{n}</a></sup>'; i = k + 1
body = (out + body[i:]).replace("⚠", "<mark>⚠ check</mark>")
# the map is the interactive component (seat-map.js); the static SVG stays the fallback in the .md
body = re.sub(r"!\[[^\]]*\]\(seat-change-map\.svg\)",
              '<div class="sm" data-geo="states.topojson" data-seats="seat-map.json"></div>', body)
for f, (svg, cap) in caps.items():
    body = re.sub(r"!\[[^\]]*\]\(" + re.escape(f) + r"\)",
                  lambda m: f'<figure style="margin:20px 0">{svg}<figcaption style="font:13px/1.4 Inter,system-ui,sans-serif;opacity:.75">{cap}</figcaption></figure>', body)
h = markdown.markdown(body, extensions=["tables"])
h = re.sub(r"\[\[(.*?)\]\]", r"<mark>[\1]</mark>", h)
h = h.replace("<table>", '<div class="scroll"><table>').replace("</table>", "</table></div>")
fnh = "".join(f'<li id="n{n}">{markdown.markdown(t)[3:-4]} <a href="#r{n}">↩</a></li>' for n, t in enumerate(notes, 1))
h, fnh = (z.replace('href="/publications', 'href="https://jonathancervas.com/publications') for z in (h, fnh))
css = open(P("page.css")).read()
page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>2030 apportionment draft</title>
<meta name="claude:search" content="A draft article projecting the 2030 U.S. House apportionment from Census Bureau population estimates. Readers scroll through seat changes by state, a map, regional trends since 1960, and Electoral College consequences, set in a plain editorial layout with tables.">
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Inter:wght@400;600&family=Libre+Franklin:wght@400;600;700&display=swap" rel="stylesheet">
<style>{css}</style></head><body><main>
<div class="draft"><b>Draft.</b> Figures are from the Census Bureau's Vintage {V} estimates. Highlighted items still need checking.</div>
<h1>{html.escape(title)}</h1><div class="by">Jonathan Cervas · draft, December 2026</div>
{h}
<ol class="notes">{fnh}</ol>
</main>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/topojson/3.0.2/topojson.min.js"></script>
<script src="seat-map.js"></script>
</body></html>'''
open(P("out", "draft.html"), "w").write(page)
print(f"Vintage {V}: wrote seats-by-region.svg, seat-change-map.svg, out/draft.html")
