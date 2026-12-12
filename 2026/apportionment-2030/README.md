# 2030 apportionment projection (Vintage 2026)

1. Download `NST-EST2026-alldata.csv` from census.gov popest state totals.
2. `python3 project_2030.py NST-EST2026-alldata.csv`
3. Fill `article-draft.md` from `out/numbers.md`.

Checked: the Electoral College tally of the 2020 seats reproduces 2024 (312–226; blue wall = 270).
Huntington–Hill was checked on synthetic data. Validate it on real data by confirming that
2020 apportionment populations reproduce the 2020 seats.
