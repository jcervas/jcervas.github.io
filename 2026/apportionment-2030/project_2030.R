# 2030 apportionment projection from Census Bureau Vintage population estimates.
# Base R only.
#
# Usage:
#   Rscript project_2030.R NST-EST2026-ALLDATA.csv [NST-EST2025-ALLDATA.csv]
# The optional second file is the previous vintage: the same projection is run
# on it and compared (out/prior_vintage.csv and a section of out/numbers.md).
#
# Input: the state "alldata" totals file from
#   https://www2.census.gov/programs-surveys/popest/datasets/2020-<V>/state/totals/NST-EST<V>-ALLDATA.csv
# (columns used: SUMLEV, NAME, ESTIMATESBASE2020, POPESTIMATE2020 ... POPESTIMATE<V>).
#
# Outputs (in ./out): projections.csv, seats.csv, priority.csv (seats 51-500), regions.csv,
# region_history.csv, electoral.csv, senate_ec.csv, numbers.md (tables pasted
# into the article), and prior_vintage.csv with a prior file.
#
# Method: apportionment population = resident estimate + the state's 2020
# Census overseas federal employee count (apportionment_2020.csv), held constant
# at every date; ~350k nationally. Projection to April 1, 2030:
#   wls - (the article's projection) weighted least-squares regression of
#         population on time over every point in the file (April 2020 base,
#         July 2020 ... July V), weights 1, 2, ..., n in date order so the most
#         recent years count most; predicted at April 1, 2030
#   ols - the same regression unweighted (footnote alternative)
#   avg - average annual numeric change, April 2020 base -> July V, extended
#         from July V (footnote alternative)
# Seats are assigned with the Huntington-Hill method (2 U.S.C. 2a).

args <- commandArgs(trailingOnly = TRUE)
if (length(args) < 1) stop("usage: Rscript project_2030.R CURRENT.csv [PRIOR.csv]")
here <- local({
  f <- sub("^--file=", "", grep("^--file=", commandArgs(FALSE), value = TRUE))
  if (length(f)) dirname(normalizePath(f)) else getwd()
})

SEATS_2020 <- c(
  Alabama = 7, Alaska = 1, Arizona = 9, Arkansas = 4, California = 52, Colorado = 8,
  Connecticut = 5, Delaware = 1, Florida = 28, Georgia = 14, Hawaii = 2, Idaho = 2,
  Illinois = 17, Indiana = 9, Iowa = 4, Kansas = 4, Kentucky = 6, Louisiana = 6,
  Maine = 2, Maryland = 8, Massachusetts = 9, Michigan = 13, Minnesota = 8,
  Mississippi = 4, Missouri = 8, Montana = 2, Nebraska = 3, Nevada = 4,
  "New Hampshire" = 2, "New Jersey" = 12, "New Mexico" = 3, "New York" = 26,
  "North Carolina" = 14, "North Dakota" = 1, Ohio = 15, Oklahoma = 5, Oregon = 6,
  Pennsylvania = 17, "Rhode Island" = 2, "South Carolina" = 7, "South Dakota" = 1,
  Tennessee = 9, Texas = 38, Utah = 4, Vermont = 1, Virginia = 11, Washington = 10,
  "West Virginia" = 2, Wisconsin = 8, Wyoming = 1)
stopifnot(sum(SEATS_2020) == 435)
STATES <- sort(names(SEATS_2020), method = "radix")

# Census regions (DC, which has no seat, is in the South)
REGIONS <- c("Northeast", "Midwest", "South", "West")
REGION <- setNames(rep("South", 50), STATES)
REGION[c("Connecticut", "Maine", "Massachusetts", "New Hampshire", "New Jersey",
         "New York", "Pennsylvania", "Rhode Island", "Vermont")] <- "Northeast"
REGION[c("Illinois", "Indiana", "Iowa", "Kansas", "Michigan", "Minnesota", "Missouri",
         "Nebraska", "North Dakota", "Ohio", "South Dakota", "Wisconsin")] <- "Midwest"
REGION[c("Alaska", "Arizona", "California", "Colorado", "Hawaii", "Idaho", "Montana",
         "Nevada", "New Mexico", "Oregon", "Utah", "Washington", "Wyoming")] <- "West"
# Seats by region at each census, 1960-2020 (Census Bureau apportionment series)
REGION_HIST <- data.frame(
  census    = c(1960, 1970, 1980, 1990, 2000, 2010, 2020),
  Northeast = c(108, 104, 95, 88, 83, 78, 76),
  Midwest   = c(125, 121, 113, 105, 100, 94, 91),
  South     = c(133, 134, 142, 149, 154, 161, 164),
  West      = c(69, 76, 85, 93, 98, 102, 104))

# 2024 presidential winner by state (R = Trump). Maine and Nebraska split:
# ME 3D/1R (ME-2 R); NE 4R/1D (NE-2 D), which net out in the totals.
R24 <- c("Alabama", "Alaska", "Arizona", "Arkansas", "Florida", "Georgia", "Idaho",
         "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Michigan", "Mississippi",
         "Missouri", "Montana", "Nebraska", "Nevada", "North Carolina", "North Dakota",
         "Ohio", "Oklahoma", "Pennsylvania", "South Carolina", "South Dakota", "Tennessee",
         "Texas", "Utah", "West Virginia", "Wisconsin", "Wyoming")
BLUE_WALL <- c("Michigan", "Pennsylvania", "Wisconsin")  # + Harris states + NE-2
DC_EV <- 3

ap20 <- read.csv(file.path(here, "apportionment_2020.csv"), stringsAsFactors = FALSE)
OVERSEAS <- setNames(ap20$overseas, ap20$state)[STATES]
APP_POP <- setNames(ap20$app_pop, ap20$state)[STATES]

sen <- read.csv(file.path(here, "senate_2027.csv"), comment.char = "#", stringsAsFactors = FALSE)
SEN_D <- setNames(sen$sen_D, sen$state)[STATES]
SEN_R <- setNames(sen$sen_R, sen$state)[STATES]
stopifnot(all(SEN_D + SEN_R == 2), !anyNA(SEN_D))

# ---- helpers ----
comma <- function(x) formatC(round(x), format = "d", big.mark = ",")
signed <- function(x) paste0(ifelse(round(x) < 0, "-", "+"), comma(abs(x)))
chg <- function(x) ifelse(x == 0, "\u2014", sprintf("%+d", as.integer(x)))
row_md <- function(...) paste0("| ", paste(..., sep = " | "), " |")

# Huntington-Hill. Returns seats at `house` and the priority order of seats
# 51 .. house + extra (seat number, state, nth seat of that state, priority value).
hh <- function(pop, house = 435, extra = 10) {
  n <- setNames(rep(1L, length(pop)), names(pop))
  pv <- pop / sqrt(2)
  k <- seq(length(pop) + 1, house + extra)
  ord <- data.frame(seat = k, state = "", nth = 0L, pv = 0, stringsAsFactors = FALSE)
  for (i in seq_along(k)) {
    s <- names(pop)[which.max(pv)]
    n[s] <- n[s] + 1L
    ord$state[i] <- s; ord$nth[i] <- n[s]; ord$pv[i] <- pv[s]
    if (k[i] == house) seats <- n
    pv[s] <- pop[s] / sqrt(n[s] * (n[s] + 1))
  }
  list(seats = seats, order = ord)
}

# For the last 5 in / first 5 out: people a state could lose and keep its seat,
# or would need to gain to win it, against the cutoff priority value.
margins <- function(pop, ord, house = 435) {
  i435 <- which(ord$seat == house)
  cut_in <- ord$pv[i435]; cut_out <- ord$pv[i435 + 1]
  m <- ord[(i435 - 4):(i435 + 5), ]
  mult <- sqrt(m$nth * (m$nth - 1))
  m$margin <- ifelse(m$seat <= house, pop[m$state] - cut_out * mult,
                     cut_in * mult - pop[m$state])
  m$label <- ifelse(m$seat <= house, paste("keeps unless", comma(ceiling(m$margin)), "fewer"),
                    paste("needs", comma(ceiling(m$margin)), "more"))  # rounded up, as the Census Bureau does
  m
}

wls <- function(t, y, w, x) {
  tm <- sum(w * t) / sum(w); ym <- sum(w * y) / sum(w)
  slope <- sum(w * (t - tm) * (y - ym)) / sum(w * (t - tm)^2)
  ym + slope * (x - tm)
}

# Read an alldata file; return vintage, base (April 2020), latest estimate and
# the three projections, all including the 2020 overseas count.
project <- function(path) {
  d <- read.csv(path, stringsAsFactors = FALSE, fileEncoding = "latin1")
  d <- d[d$SUMLEV == 40 & d$NAME %in% STATES, ]
  stopifnot(nrow(d) == 50)
  d <- d[match(STATES, d$NAME), ]
  yrs <- as.integer(sub("POPESTIMATE", "", grep("^POPESTIMATE[0-9]{4}$", names(d), value = TRUE)))
  V <- max(yrs)
  Y <- as.matrix(d[, c("ESTIMATESBASE2020", paste0("POPESTIMATE", 2020:V))]) + OVERSEAS
  rownames(Y) <- STATES
  tt <- c(0, 2020:V - 2020 + 0.25)          # years since April 1, 2020
  w <- seq_along(tt)                        # 1, 2, ..., n: newest counts most
  b <- Y[, 1]; p <- Y[, ncol(Y)]
  span <- V - 2020 + 0.25; h <- 2030 - V - 0.25
  list(V = V, base = b, cur = p,
       proj = list(wls = apply(Y, 1, function(y) wls(tt, y, w, 10)),
                   ols = apply(Y, 1, function(y) wls(tt, y, rep(1, length(tt)), 10)),
                   avg = p + (p - b) / span * h))
}

# ---- run ----
P <- project(args[1]); V <- P$V
scen <- c(list(current = P$cur), P$proj)
stopifnot(all(hh(APP_POP)$seats[STATES] == SEATS_2020[STATES]))  # reproduces 2020
res <- lapply(scen, hh)
seats <- sapply(res, function(r) r$seats[STATES])                 # 50 x scenario
change <- seats - SEATS_2020[STATES]
dir.create("out", showWarnings = FALSE)

write.csv(data.frame(state = STATES, base2020_incl_overseas = P$base,
                     setNames(list(P$cur), paste0("est", V, "_incl_overseas")),
                     overseas2020 = OVERSEAS,
                     setNames(lapply(P$proj, round), paste0("proj2030_", names(P$proj)))),
          "out/projections.csv", row.names = FALSE)
write.csv(data.frame(state = STATES, seats2020 = SEATS_2020[STATES],
                     setNames(as.data.frame(seats), paste0("seats_", names(scen))),
                     setNames(as.data.frame(change), paste0("chg_", names(scen)))),
          "out/seats.csv", row.names = FALSE)

md <- c(sprintf("<!-- generated by project_2030.R from Vintage %d -->", V), "",
        paste("- Apportionment population (resident + 2020 overseas), Apr 2020 base:", comma(sum(P$base))),
        sprintf("- Vintage %d (July 1, %d): %s (%+.2f%%)", V, V, comma(sum(P$cur)), (sum(P$cur) / sum(P$base) - 1) * 100),
        paste("- Projected April 2030 (weighted trend):", comma(sum(P$proj$wls))), "")

md <- c(md, "### Seat changes vs. 2020 apportionment", "",
        "| State | 2020 | If apportioned today | 2030 (weighted trend) | 2030 (equal weights) | 2030 (avg. change) |",
        "|---|---:|---:|---:|---:|---:|")
for (s in STATES[order(-change[, "wls"], STATES, method = "radix")])
  if (any(change[s, ] != 0))
    md <- c(md, row_md(s, SEATS_2020[s], paste(chg(change[s, ]), collapse = " | ")))

md <- c(md, "", "### Article seat table (weighted trend)", "",
        "| State | 2020<br>seats | Change<br>now | Proj. change<br>by 2030 | Proj. pop.<br>2030 | Proj. growth<br>2020\u2060\u2013\u206030 |",
        "|---|---:|---:|---:|---:|---:|")
for (s in STATES[order(-change[, "wls"], -change[, "current"], STATES, method = "radix")])
  if (change[s, "wls"] != 0 || change[s, "current"] != 0)
    md <- c(md, row_md(s, SEATS_2020[s], chg(change[s, "current"]), chg(change[s, "wls"]),
                       sprintf("%.1fM", P$proj$wls[s] / 1e6),
                       sprintf("%+.1f%%", (P$proj$wls[s] / P$base[s] - 1) * 100)))
md <- c(md, row_md("*All 50 states*", "*435*", "", "",
                   sprintf("*%.1fM*", sum(P$proj$wls) / 1e6),
                   sprintf("*%+.1f%%*", (sum(P$proj$wls) / sum(P$base) - 1) * 100)))

if (length(args) >= 2) {
  Q <- project(args[2]); PV <- Q$V
  stopifnot(PV == V - 1)
  q <- hh(Q$proj$wls); qs <- q$seats[STATES]; cs <- seats[, "wls"]
  d <- P$proj$wls - Q$proj$wls
  diff <- STATES[qs != cs]
  big <- STATES[order(-abs(d), method = "radix")][1:8]
  md <- c(md, "", sprintf("### Change from the Vintage %d projection (same method)", PV), "",
          sprintf("| State | 2030 seats, V%d projection | 2030 seats, V%d projection | Proj. 2030 pop., V%d | Proj. 2030 pop., V%d | Difference |", PV, V, PV, V),
          "|---|---:|---:|---:|---:|---:|")
  for (s in c(diff, setdiff(big, diff)))
    md <- c(md, row_md(paste0(s, if (s %in% diff) " (seat changes)" else ""), qs[s], cs[s],
                       comma(Q$proj$wls[s]), comma(P$proj$wls[s]), signed(d[s])))
  md <- c(md, row_md("*All 50 states*", "", "", comma(sum(Q$proj$wls)), comma(sum(P$proj$wls)),
                     signed(sum(P$proj$wls) - sum(Q$proj$wls))),
          "", sprintf("V%d projection, last in / first out:", PV))
  qm <- margins(Q$proj$wls, q$order)[4:7, ]
  md <- c(md, sprintf("- #%d %s seat %d: %s", qm$seat, qm$state, qm$nth, qm$label))
  write.csv(setNames(data.frame(STATES, qs, cs, round(Q$proj$wls), round(P$proj$wls)),
                     c("state", paste0("seats_V", PV), paste0("seats_V", V),
                       paste0("proj2030_V", PV), paste0("proj2030_V", V))),
            "out/prior_vintage.csv", row.names = FALSE)
}

md <- c(md, "", "### Seats by Census region, 1960-2030", "",
        paste0("| Census | ", paste(REGIONS, collapse = " | "), " | NE+MW |"), "|---|---:|---:|---:|---:|---:|")
for (i in seq_len(nrow(REGION_HIST)))
  md <- c(md, row_md(REGION_HIST$census[i], paste(unlist(REGION_HIST[i, REGIONS]), collapse = " | "),
                     REGION_HIST$Northeast[i] + REGION_HIST$Midwest[i]))
write.csv(REGION_HIST, "out/region_history.csv", row.names = FALSE)
reg <- t(sapply(names(scen), function(k) {
  rs <- tapply(seats[, k], REGION[STATES], sum)[REGIONS]
  ps <- round(100 * tapply(scen[[k]], REGION[STATES], sum)[REGIONS] / sum(scen[[k]]), 2)
  c(rs, setNames(ps, paste0("pop_share_", REGIONS)))
}))
write.csv(data.frame(scenario = names(scen), reg, check.names = FALSE), "out/regions.csv", row.names = FALSE)
for (k in c("current", "wls"))
  md <- c(md, row_md(if (k == "current") sprintf("V%d (now)", V) else "2030 proj.",
                     paste(reg[k, REGIONS], collapse = " | "), reg[k, "Northeast"] + reg[k, "Midwest"]))

md <- c(md, "", "### On the bubble (weighted-trend projection)", "",
        "| Seat # | State | Its seat | Margin (people) |", "|---:|---|---:|---:|")
m <- margins(P$proj$wls, res$wls$order)
md <- c(md, row_md(m$seat, m$state, m$nth, m$label))
# Priority list out to seat 500, for readers who want to see past the cutoff.
ord500 <- hh(scen$wls, extra = 65)$order
stopifnot(identical(ord500$state[seq_len(nrow(res$wls$order))], res$wls$order$state))
write.csv(data.frame(seat = ord500$seat, state = ord500$state,
                     nth_seat = ord500$nth, priority_value = round(ord500$pv)),
          "out/priority.csv", row.names = FALSE)
# The same list laid out like the Census Bureau's Table B1. For each seat past
# 435, the additional apportionment population the state would need for its
# priority value to beat seat 435's, rounded up as the Census Bureau does
# (this gives New York's 89 in 2020).
cut435 <- ord500$pv[ord500$seat == 435]
needed <- ifelse(ord500$seat > 435,
                 ceiling(cut435 * sqrt(ord500$nth * (ord500$nth - 1)) - scen$wls[ord500$state]), NA)
write.csv(setNames(data.frame(ord500$state, ord500$seat, ord500$nth, round(ord500$pv), needed),
                   c("State", "Priority Value Rank", "Next Seat Number", "Priority Value",
                     "Additional Apportionment Population Needed")),
          "out/priority-list-to-500.csv", row.names = FALSE, na = "")
# The same list in the article's "on the bubble" layout: seats up to 435 show
# how many fewer people would cost the state that seat (against seat 436's
# priority value); seats past 435 show how many more it would need to win one.
cut436 <- ord500$pv[ord500$seat == 436]
mult <- sqrt(ord500$nth * (ord500$nth - 1))
pop <- scen$wls[ord500$state]
write.csv(setNames(data.frame(ord500$seat, ord500$state, ord500$nth,
                              ifelse(ord500$seat <= 435,
                                     paste("keeps unless", comma(ceiling(pop - cut436 * mult)), "fewer"),
                                     paste("needs", comma(ceiling(cut435 * mult - pop)), "more"))),
                   c("Seat #", "State", "Its seat", "Margin (people)")),
          "out/bubble-list-to-500.csv", row.names = FALSE)

# Electoral College on the 2024 map
ec <- function(ev) {
  r <- sum(ev[names(ev) %in% R24]); d <- sum(ev[!names(ev) %in% R24]) + DC_EV
  bw <- sum(ev[!names(ev) %in% R24 | names(ev) %in% BLUE_WALL]) + DC_EV
  c(r, d, bw, ev[["Texas"]], d + ev[["Texas"]])
}
ev20 <- SEATS_2020[STATES] + 2
md <- c(md, "", "### Electoral College", "",
        "| Scenario | Trump 2024 states | Harris 2024 states | Blue wall (Harris + MI/PA/WI + NE-2) |",
        "|---|---:|---:|---:|",
        row_md("2024 actual (2020 apportionment)", paste(ec(ev20)[1:3], collapse = " | ")))
E <- t(sapply(names(scen), function(k) ec(setNames(seats[, k] + 2, STATES))))
md <- c(md, row_md(names(scen), apply(E[, 1:3], 1, paste, collapse = " | ")))  # Texas columns: electoral.csv only
write.csv(setNames(data.frame(names(scen), E), c("scenario", "trump2024_states", "harris2024_states",
                   "blue_wall", "texas_ev", "harris_plus_texas")), "out/electoral.csv", row.names = FALSE)

# Electoral College by Senate delegation: both D -> D, both R -> R, split -> half
# each. DC (no senators) counted D.
senate_ec <- function(ev) {
  dd <- sum(ev[SEN_D == 2]) + DC_EV; rr <- sum(ev[SEN_R == 2]); sp <- sum(ev[SEN_D == 1])
  c(dd, rr, sp, dd + sp / 2, rr + sp / 2)
}
S <- rbind("2020 apportionment" = senate_ec(ev20),
           t(sapply(names(scen), function(k) senate_ec(seats[, k] + 2))))
md <- c(md, "", "### Electoral College by Senate delegation (2027 Senate)", "",
        "| Scenario | Both senators D (+DC) | Both R | Split states | D (splits halved) | R (splits halved) |",
        "|---|---:|---:|---:|---:|---:|",
        row_md(rownames(S), apply(S, 1, function(x) paste(format(x, trim = TRUE, drop0trailing = TRUE), collapse = " | "))),
        "", paste("Split delegations:", paste(STATES[SEN_D == 1], collapse = ", ")))
write.csv(setNames(data.frame(rownames(S), S), c("scenario", "both_D_plus_DC", "both_R", "split",
                   "D_halved", "R_halved")), "out/senate_ec.csv", row.names = FALSE)

writeLines(md, "out/numbers.md", useBytes = TRUE)
cat(md, sep = "\n")
