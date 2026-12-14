---
title: "Halfway to 2030: The Census Bureau's Latest Estimates and the Next Apportionment"
author: Jonathan Cervas
date: 2026-12-XX   # set on release day
status: DRAFT — fill every [[...]] from out/numbers.md after running project_2030.py
---

<!--
Release-day checklist
1. Download NST-EST2026-alldata.csv (popest "State Population Totals" 2020–2026).
2. python3 project_2030.py NST-EST2026-alldata.csv
3. Paste out/numbers.md tables below; replace [[...]] fill-ins.
4. Re-read the "expected" claims (marked ⚠) — delete any the data contradicts.
-->

On [[release date]], the Census Bureau released its Vintage 2026 population
estimates, the sixth annual update since the 2020 Census. They are the last
estimates before the midpoint of the decade, and they give us a reasonably
clear picture of what the 2030 apportionment of the House of
Representatives, and so the Electoral College for the 2032, 2036 and 2040
presidential elections, is likely to look like.

The short version: the shift of political power from the Northeast, Midwest
and California toward the South and Mountain West is continuing, and if
anything it is accelerating. ⚠ Sun Belt states are on track to gain
[[N]] seats, almost all of them from states that Kamala Harris carried in 2024.

## The numbers

The United States had an estimated [[national pop]] residents on July 1,
2026, up [[x.x]]% from the April 2020 Census base. Growth was uneven:
[[fastest-growing states]] grew fastest in percentage terms, while
[[Texas]] and [[Florida]] added the most people. [[N]] states lost population
since 2020, led by [[state(s)]].

Apportionment, however, depends on relative rather than absolute growth. A
state can grow and still lose a seat if others grow faster. To project to
April 1, 2030, I extend the observed trends forward three ways: the average
annual change since 2020; the average over just the last three years, which
captures the post-pandemic rebound in immigration and its recent slowdown;
and a compound-growth version. I then apply the Huntington–Hill
method the Census Bureau uses to divide the 435 seats.

[[TABLE: Seat changes vs. 2020 apportionment — from out/numbers.md]]

⚠ Expected pattern (confirm): Texas and Florida gain the most (Texas
[[+3/+4]], Florida [[+3/+4]]); [[North Carolina, Georgia, Arizona, Utah, Idaho]]
each gain one. California loses [[3–4]] seats, the largest loss in its
history and the second decade in a row it has lost representation, after losing
its first-ever seat in 2020. New York and Illinois each lose [[1–2]], with
[[Pennsylvania, Minnesota, Oregon, Rhode Island]] at risk of losing one.

### Seats on the bubble

Rounding rules matter. Because seats come in whole numbers, the last few
seats are often decided by small margins. In 2020, New York missed keeping
a seat by 89 people. Under the long-run trend, the 435th seat goes to
[[state]], and the first state left out is [[state]], which would need
roughly [[N]] more residents. With three and a half years of growth still to
come, and with immigration policy changing faster than at any time in
recent memory, the states in this range should be considered toss-ups.

[[TABLE: On the bubble — from out/numbers.md]]

Two caveats apply. First, the annual estimates count residents only, but
the official apportionment count also includes overseas federal employees
and their dependents (348,698 people in the 50 states in 2020). I add each
state's 2020 overseas count to every year's estimate and hold it constant.
That number will change by 2030, and at the margin it can decide a seat.
Second, the estimates rely heavily on net international migration,
which has swung sharply since 2022 and is the component most likely to be
revised. A sustained drop in immigration slows growth most in states with
large immigrant populations, including California, New York, New Jersey and
Florida, as well as Texas. Any proposal to exclude noncitizens or
undocumented immigrants from the apportionment base would shift the
results further. (See my earlier work on [excluding undocumented immigrants
from apportionment](/publications/excluding-undocumented-apportionment).)

## What it means for the Electoral College

Each state's electoral votes equal its House seats plus two, so every seat
that moves also moves one electoral vote. The new numbers would first apply
in the 2032 presidential election.

The simplest way to measure the partisan consequences is to hold the 2024
map fixed and apply the new allocation. In 2024, Donald Trump won 312
electoral votes to Kamala Harris's 226. Under the projected 2030
apportionment, the same states would give Trump [[R]] and Harris [[D]],
a net swing of [[±N]] electoral votes toward the Republican coalition,
before a single voter changes their mind.

[[TABLE: Electoral College — from out/numbers.md]]

The bigger story concerns the Democrats' most reliable path to 270. In 2024,
the "blue wall" (every Harris state plus Michigan, Pennsylvania, Wisconsin
and Nebraska's 2nd District) was worth exactly 270 electoral votes, the bare
minimum. ⚠ Under the projection it is worth [[N]]. **For the first time
in decades, a Democrat could sweep the industrial Midwest and still lose.** A
Democratic path to 270 in 2032 would require winning at least one Sun Belt
state, such as Arizona, Georgia, Nevada or North Carolina, in addition to
the Rust Belt. (Nevada would add 6 votes; the others gain seats themselves.)

Three points help put this in context:

1. **The coalitions are not fixed.** The states gaining population are not
   uniformly Republican. Arizona, Georgia and North Carolina are
   competitive, and Texas's growth comes mostly from its metropolitan areas.
   Migration changes the composition of the electorate in gaining states as
   well as their size. Holding the 2024 map fixed measures where the seats
   go, not how the next election will turn out.
2. **The Electoral College bias is distinct from apportionment.**
   Apportionment shifts which states matter. The Electoral College's
   partisan bias depends on how close the tipping-point state is relative to the
   national vote. Moving seats from safe blue California to safe red Texas
   leaves the tipping point unchanged but raises the vote threshold
   Democrats need in their remaining battlegrounds.
3. **The House follows the same pattern, mediated by redistricting.** New seats in Texas and
   Florida will be drawn by Republican legislatures, and the losses in
   California, New York and Illinois will be absorbed by maps drawn by
   commissions or Democratic legislatures. The mid-decade redistricting
   wars of 2025–26 suggest that every party will treat each new seat as
   an opportunity.

## Bottom line

With four years of data left before the 2030 Census, the direction is clear,
and only the exact margins remain uncertain. The Census Bureau's 2026
estimates point to [[N]] seats changing hands, a net [[±N]] electoral-vote
shift toward states Trump won in 2024, and a blue wall that is no longer
enough on its own.

*Data and code: [project_2030.py](project_2030.py). Projections are
extrapolations, not forecasts. Comments and corrections are welcome.*
