#!/usr/bin/env python3
"""Regenerate the figures and the reading page from the latest projection run.

Run after project_2030.R:
    python3 make_figures.py
Writes seats-by-region.svg, seat-cartogram.svg and out/draft.html (the article
with figures inlined, for the claude.ai reading page). Needs `pip install markdown`.
"""
import csv, html, json, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
P = lambda *a: os.path.join(HERE, *a)

num = open(P("out", "numbers.md")).read()
V = re.search(r"from Vintage (\d{4})", num).group(1)

# ---------- chart: seats by region ----------
reg = {r["scenario"]: r for r in csv.DictReader(open(P("out", "regions.csv")))}["wls"]
hist = list(csv.DictReader(open(P("out", "region_history.csv"))))
D = {k: [int(h[k]) for h in hist] + [int(reg[k])] for k in ("Northeast", "Midwest", "South", "West")}
C = {"South": "#c2410c", "West": "#0f766e", "Midwest": "#7c3aed", "Northeast": "#475569"}
Y = list(range(1960, 2040, 10))
W, H, l, r, t, b = 680, 376, 40, 96, 52, 30
lo = min(60, min(min(v) for v in D.values()) // 20 * 20)
hi = max(180, -(-max(max(v) for v in D.values()) // 20) * 20)
x = lambda y: l + (y - 1960) / 70 * (W - l - r)
yv = lambda v: t + (hi - v) / (hi - lo) * (H - t - b)
s = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="House seats by Census region, 1960 to 2030 projected" style="width:100%;height:auto;font:12px Inter,system-ui,sans-serif">',
     '<text x="0" y="16" font-size="15" font-weight="600" fill="currentColor">House Seats by Census Region, 1960–2030</text>',
     f'<text x="0" y="34" fill="currentColor" fill-opacity=".6">*2030 projected from the Census Bureau\'s Vintage {V} estimates</text>']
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

# ---------- arrow plot: how a year of data moved each state's projection ----------
# Projected 2030 growth since the April 2020 base under the prior vintage (open
# dot) and this vintage (arrowhead). Shows the states whose projected seats
# differ between the two runs plus the largest revisions, sorted by revision.
vchart = None
if os.path.exists(P("out", "prior_vintage.csv")):
    pv = list(csv.DictReader(open(P("out", "prior_vintage.csv"))))
    base = {r["state"]: int(r["base2020_incl_overseas"]) for r in csv.DictReader(open(P("out", "projections.csv")))}
    PV = re.search(r"seats_V(\d{4})", ",".join(pv[0])).group(1)
    rows = []
    for r in pv:
        b0 = base[r["state"]]
        a, z = (int(r[f"proj2030_V{PV}"]) / b0 - 1) * 100, (int(r[f"proj2030_V{V}"]) / b0 - 1) * 100
        rows.append(dict(st=r["state"], a=a, z=z, d=z - a, sa=int(r[f"seats_V{PV}"]), sz=int(r[f"seats_V{V}"]),
                         n=int(r[f"proj2030_V{V}"]) - int(r[f"proj2030_V{PV}"])))
    pick = {q["st"] for q in rows if q["sa"] != q["sz"]}
    for q in sorted(rows, key=lambda q: -abs(q["d"])):
        if len(pick) >= 14: break
        pick.add(q["st"])
    rows = sorted([q for q in rows if q["st"] in pick], key=lambda q: q["d"])
    dmin, dmax = min(q["d"] for q in rows), max(q["d"] for q in rows)
    lo, hi = min(0, dmin) * 1.3, max(0, dmax) * 1.3
    span = max(hi - lo, 1); lo, hi = min(lo, -0.35 * span), max(hi, 0.35 * span)
    m = max(-lo, hi); step = 1 if hi - lo <= 4.5 else 2
    W, l, r, t, rh = 640, 195, 30, 32, 26
    H = t + rh * len(rows) + 30
    xs = lambda v: l + (v - lo) / (hi - lo) * (W - l - r)
    INK = "currentColor"
    mn = lambda v, f: f.format(v).replace("-", "\u2212")
    s = [f'<svg viewBox="0 0 {W} {H}" role="img" aria-label="Revision to each state\'s projected 2020 to 2030 growth, Vintage {PV} to Vintage {V}, in percentage points" style="width:100%;height:auto;font:13px Inter,system-ui,sans-serif">']
    v = -((-lo) // step) * step
    while v <= hi + 1e-9:
        s.append(f'<line x1="{xs(v):.1f}" x2="{xs(v):.1f}" y1="{t-6}" y2="{H-30}" stroke="{INK}" stroke-opacity="{.5 if v == 0 else .12}"/>'
                 f'<text x="{xs(v):.1f}" y="{H-14}" text-anchor="middle" fill="{INK}" fill-opacity=".6">{"0" if v == 0 else mn(v, "{:+.0f}")}</text>')
        v += step
    s.append(f'<text x="{xs(lo):.1f}" y="14" fill="{INK}" fill-opacity=".7">\u2190 lower than a year ago</text>'
             f'<text x="{xs(hi):.1f}" y="14" text-anchor="end" fill="{INK}" fill-opacity=".7">higher than a year ago \u2192</text>')
    for i, q in enumerate(rows):
        y = t + rh * i + rh / 2
        seat = f' \u00b7 {q["sa"]}\u2192{q["sz"]} seats' if q["sa"] != q["sz"] else ""
        x0, x1 = xs(0), xs(q["d"]); sg = 1 if q["d"] >= 0 else -1
        s.append(f'<g><title>{q["st"]}: {mn(q["d"], "{:+.1f}")} points ({mn(q["n"], "{:+,}")} people in 2030){seat}</title>'
                 f'<rect x="0" y="{y-rh/2:.1f}" width="{W}" height="{rh}" fill="transparent"/>'
                 f'<text x="{l-10}" y="{y+4:.1f}" text-anchor="end" fill="{INK}" font-weight="{600 if seat else 400}">{q["st"]}{seat}</text>'
                 f'<line x1="{x0:.1f}" x2="{x1:.1f}" y1="{y:.1f}" y2="{y:.1f}" stroke="{INK}" stroke-opacity=".35" stroke-width="2"/>'
                 f'<circle cx="{x1:.1f}" cy="{y:.1f}" r="5" fill="{INK}"/>'
                 f'<text x="{x1+sg*11:.1f}" y="{y+4:.1f}" text-anchor="{"start" if sg > 0 else "end"}" fill="{INK}" fill-opacity=".75">{mn(q["d"], "{:+.1f}")}</text></g>')
    s.append("</svg>")
    vchart = "".join(s)

# ---------- cartogram: drawn by make_cartogram.js (Cartogram Studio solver) ----------
import subprocess
subprocess.run(["node", P("make_cartogram.js")], check=True)
subprocess.run(["node", P("make_cartogram.js"), "hist"], check=True)
subprocess.run(["node", P("make_cartogram.js"), "long"], check=True)
ch = {r["state"]: int(r["chg_wls"]) for r in csv.DictReader(open(P("out", "seats.csv")))}
carto = open(P("seat-cartogram.svg")).read()
csplit = open(P("seat-cartogram-split.svg")).read()
hist = open(P("seat-cartogram-1960-2030.svg")).read()
hsplit = open(P("seat-cartogram-1960-2030-split.svg")).read()

xmlns = lambda v: v.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
open(P("seats-by-region.svg"), "w").write(xmlns(chart).replace("currentColor", "#1b1d21"))
moved = sum(v for v in ch.values() if v > 0)
if vchart:
    open(P("vintage-change.svg"), "w").write(xmlns(vchart).replace("currentColor", "#1b1d21"))
caps = {
 "seats-by-region.svg": (chart, f"House seats by Census region, 1960–2020, with the 2030 projection (dashed) from Vintage {V} estimates, weighted linear trend."),
 "vintage-change.svg": (vchart or "", f"How the projection moved in a year: the change in each state's projected growth from April 2020 to April 2030, Vintage {PV if vchart else ''} estimates to Vintage {V} estimates, in percentage points. Shown are the states whose projected seats differ between the two runs, in bold, and the largest revisions. Weighted linear trend; growth includes the 2020 overseas count."),
 "seat-cartogram-1960.svg": ('<div class="mw">' + hist + '</div><div class="mn">' + hsplit + '</div>', ""),
 "seat-cartogram.svg": ('<div class="mw">' + carto + '</div><div class="mn">' + csplit + '</div>', f"The same projection as a map: each cell is one seat, and each state is drawn in proportion to its seats. Teal cells are seats gained and orange cells seats lost (a losing state is drawn with its 2020 seats); where in the state they sit means nothing. {moved} seats change states. Vintage {V} estimates, weighted linear trend."),
}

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
body = re.sub(r"<picture>\s*<source[^>]*seat-cartogram-1960-2030-split\.svg.*?</picture>", "![cartogram 1960](seat-cartogram-1960.svg)", body, flags=re.S)
body = re.sub(r"<picture>.*?seat-cartogram\.svg.*?</picture>", "![cartogram](seat-cartogram.svg)", body, flags=re.S)
# the 1960 map's caption is the italic paragraph under it in the article
m = re.search(r"(!\[cartogram 1960\]\(seat-cartogram-1960\.svg\))\s*\n\s*\n\*(.+?)\*\n", body, re.S)
if m:
    caps["seat-cartogram-1960.svg"] = (caps["seat-cartogram-1960.svg"][0], markdown.markdown(" ".join(m.group(2).split()))[3:-4])
    body = body[:m.start()] + m.group(1) + "\n" + body[m.end():]
for f, (svg, cap) in caps.items():
    body = re.sub(r"!\[[^\]]*\]\(" + re.escape(f) + r"\)",
                  lambda m: f'<figure style="margin:20px 0">{svg}<figcaption style="font:13px/1.4 Inter,system-ui,sans-serif;opacity:.75">{cap}</figcaption></figure>', body)
h = markdown.markdown(body, extensions=["tables"])
h = re.sub(r"\[\[(.*?)\]\]", r"<mark>[\1]</mark>", h)
# bubble table: a heavier rule under seat 435, the last seat assigned
h = h.replace('<tr>\n<td style="text-align: right;">435</td>', '<tr class="cut">\n<td style="text-align: right;">435</td>', 1)
h = h.replace("<table>", '<div class="scroll"><table>').replace("</table>", "</table></div>")
fnh = "".join(f'<li id="n{n}">{markdown.markdown(t)[3:-4]} <a href="#r{n}">↩</a></li>' for n, t in enumerate(notes, 1))
h, fnh = (z.replace('href="/publications', 'href="https://jonathancervas.com/publications') for z in (h, fnh))
css = open(P("page.css")).read()
page = f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>2030 apportionment draft</title>
<meta name="claude:search" content="A draft article projecting the 2030 U.S. House apportionment from Census Bureau population estimates. Readers scroll through seat changes by state, a seat map, regional trends since 1960, and Electoral College consequences, set in a plain editorial layout with tables.">
<link href="https://fonts.googleapis.com/css2?family=Source+Serif+4:opsz,wght@8..60,400;8..60,600;8..60,700&family=Inter:wght@400;600&family=Libre+Franklin:wght@400;600;700&display=swap" rel="stylesheet">
<style>{css}
.mw svg,.mn svg{{width:100%;height:auto;display:block}}.mn{{display:none}}
@media(max-width:1024px){{.mw{{display:none}}.mn{{display:block;max-width:400px;margin:0 auto}}}}</style></head><body><main>
<div class="draft">Figures are from the Census Bureau's Vintage {V} estimates, released December 17, 2026.</div>
<h1>{html.escape(title)}</h1>
{h}
<ol class="notes">{fnh}</ol>
</main>
</body></html>'''
open(P("out", "draft.html"), "w").write(page)
subprocess.run(["node", P("export_png.js")], check=True)
print(f"Vintage {V}: wrote seats-by-region.svg, seat-cartogram.svg, out/draft.html")
