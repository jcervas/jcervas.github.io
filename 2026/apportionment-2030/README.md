# 2030 apportionment projection (Vintage 2026)

1. Download `NST-EST2026-alldata.csv` from census.gov popest state totals.
2. `python3 project_2030.py NST-EST2026-alldata.csv`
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

Figures and reading page: `python3 make_figures.py` (after `project_2030.py`; needs `pip install markdown`)
regenerates `seats-by-region.svg`, `seat-change-map.svg` (outlines in `state-outlines.json`, from
jcervas/maps) and `out/draft.html`, the page published to claude.ai as "2030 apportionment draft".

Interactive map: `seat-map.js` (d3 + geoAlbersUsa, after the redrawn-districts-2026 map's patterns) reads
`states.topojson` (from jcervas/maps elections/2028) and `seat-map.json` (written by make_figures.py).
Embed with `<div class="sm" data-geo="states.topojson" data-seats="seat-map.json"></div>` plus d3 7 and
topojson 3. The reading page is published with index.html = out/draft.html and those three files beside it.
