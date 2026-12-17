# 2030 apportionment projection (Vintage 2026)

1. Download `NST-EST2026-alldata.csv` from census.gov popest state totals.
2. `Rscript project_2030.R NST-EST2026-ALLDATA.csv NST-EST2025-ALLDATA.csv` (base R; the second file is the prior vintage, for the comparison paragraph)
3. Fill `article-draft.md` from `out/numbers.md`.

Checked: the Electoral College tally of the 2020 seats reproduces 2024 (312–226; blue wall = 270).
Populations include each state's 2020 Census overseas federal count (`apportionment_2020.csv`,
copied from jcervas/democracys-data), held constant. Each run asserts that the official 2020
apportionment populations reproduce the 2020 seats under Huntington–Hill.

`senate_2027.csv` holds each state's Senate delegation by party for January 2027 and drives the
Senate-based Electoral College table. It is built from `jcervas/maps`
`elections/2028/data/senate2028.json` (chamber.all_seats, as of Nov 5, 2026). Alaska and
Mississippi were still uncalled then; update both when they are certified.

`NST-EST2025-ALLDATA.csv`: the Census Bureau's official Vintage 2025 state totals, from
https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/state/totals/NST-EST2025-ALLDATA.csv
(it matches the earlier county-sum build exactly). `out/` contains the Vintage 2025 run.

Figures and reading page: `python3 make_figures.py` (after `project_2030.R`; needs `pip install markdown`)
regenerates `seats-by-region.svg`, the cartogram and `out/draft.html`, the page published to claude.ai
as "2030 apportionment draft". (An earlier geographic seat-change map, make_map.js, was dropped in
favor of the cartogram; it is in the git history.)

Cartograms: `node make_cartogram.js [wls|ols|avg]` (2030 projection) and `node make_cartogram.js hist` (1960 to 2020, from `seats_1960_2020.csv`; writes `seat-cartogram-1960*.svg`) (also run by make_figures.py) draws
`seat-cartogram.svg`, an equal-area cartogram with one cell per seat. Only the seats that move are
shaded (teal gained, orange lost; losing states keep their 2020 cells so the lost seats can be
drawn), and changed states are outlined in their color; unchanged states are faded. It also writes
`seat-cartogram-split.svg` (east over west, 390px) for phones. It runs the Cartogram Studio solver unchanged
(jonathancervas.com/maps/cartogram-studio/; copied into `cartogram/` from jcervas/maps:
`solver.*.js`, `studio.worker.*.js`, `studio.json`) headless in Node with the projected seats as
custom seat counts, using the studio's default settings (hand-drawn slots, padding 2, area divisor
2.9, 200 sample points per seat, seed 20221108).

Publishing. On jonathancervas.com (Jekyll) use `article-draft.md` as is: the two `<picture>`
elements show the split (east over west) map and cartogram on screens up to 1024px and the
whole-country versions on wider ones; copy the two `seat-cartogram*.svg` files and `seats-by-region.svg`
next to the post. Medium takes neither SVG nor screen-size switching, so `export_png.js` (run by
make_figures.py, uses Playwright) writes PNG copies of every figure to `png/`: whole-country
versions at 2x, split versions at 3x. Upload one version of each figure to Medium.

The public page is jonathancervas.com/maps/apportionment/vintage-2026-projections/, in the
jcervas/maps repository (`apportionment/vintage-2026-projections/index.md`), a "coming soon"
placeholder for now; `/maps/apportionment/` indexes the apportionment pages, and
jonathancervas.com/apportionment-2030/ redirects to the article. This working folder is excluded
from this site's Jekyll build in `_config.yml`, so the draft and scripts never publish. To publish
the article, replace the placeholder's body in jcervas/maps with the article (keep its front
matter), copy `seat-cartogram.svg`, `seat-cartogram-split.svg` and `seats-by-region.svg` next to
it, and drop "coming soon" from the /maps/apportionment/ index.
