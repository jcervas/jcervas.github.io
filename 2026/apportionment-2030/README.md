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

`data-v2025-states.csv`: Vintage 2025 state totals, built by summing the Census Bureau's
co-est2025-alldata county rows. Census.gov is blocked in the build environment, so the county
files came from a public mirror in The-Art-of-Data-Journalism/the-art-of-data-journalism.github.io
(`tutorial-data/census-estimates/`). Spot-check a few states against NST-EST2025 before publishing.
`out/` contains the Vintage 2025 run.
