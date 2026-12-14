// gameone.js — Electoral College game: input, Supabase I/O, results flow and charts.

// --- Supabase client setup ---
const SUPABASE_URL = 'https://renowzxywrnuomxzsydn.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InJlbm93enh5d3JudW9teHpzeWRuIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NTYwODc1NDgsImV4cCI6MjA3MTY2MzU0OH0.8AvSHDFDPD9b-hHOTN1DPLwrtjdWnXjmjXNpumh0YL0';
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// --- Game constants ---
const STATES = ["A", "B", "C", "D", "E", "F", "G"];
const KEYS = STATES.map(s => s.toLowerCase());
const EC = [3, 5, 8, 13, 21, 34, 55];
const TOTAL_EC = 139;
const TO_WIN = 70;
const BUDGET = 100;
const COLOR = {
  you: "#257de0", opp: "#f47230", field: "#8b95a1", bin: "#c5ccd4",
  grid: "#e6e8eb", ink: "#191919", ink2: "#5f6670", ink3: "#8a919a", surface: "#ffffff"
};
const STEPS = ["result", "field", "tournament", "strategy"];

const sum = arr => arr.reduce((a, b) => a + b, 0);
const toArray = row => KEYS.map(k => +row[k]);
const fmt$ = v => "$" + (Math.round(v * 10) / 10).toLocaleString("en-US");
const pct = v => Math.round(v * 100) + "%";
const listStates = arr => arr.length <= 1 ? (arr[0] || "") : arr.slice(0, -1).join(", ") + (arr.length > 2 ? "," : "") + " and " + arr[arr.length - 1];

// ======================================================================
// Input
// ======================================================================
function readAllocations() {
  return STATES.map(id => Math.max(0, Math.trunc(+document.getElementById("jc-user-submit-input" + id).value || 0)));
}
function updateRemainingAndButton() {
  const total = sum(readAllocations());
  const remainingEl = document.getElementById("jc-total-allocated");
  if (remainingEl) {
    remainingEl.textContent = BUDGET - total;
    const pill = remainingEl.closest(".jc-remaining");
    pill?.classList.toggle("is-done", total === BUDGET);
    pill?.classList.toggle("is-over", total > BUDGET);
  }
  document.querySelector(".jc-totalHighWarning-jc-warning")?.classList.toggle("jc-hidden", total <= BUDGET);
  const btn = document.querySelector(".jc-submit");
  if (!btn) return;
  const ok = total === BUDGET;
  btn.classList.toggle("jc-disabled", !ok);
  btn.disabled = !ok;
}

// Fill in the worked example in the instructions with a fresh pair of states each visit.
function fillExample() {
  const r = (lo, hi) => lo + Math.floor(Math.random() * (hi - lo + 1));
  const i1 = r(0, STATES.length - 1);
  let i2 = r(0, STATES.length - 2); if (i2 >= i1) i2++;
  const opt1 = r(8, 30), ans1 = r(0, opt1 - 1), opt2 = r(5, 30);
  const set = (cls, v) => document.querySelectorAll("." + cls).forEach(e => { e.textContent = v; });
  set("jc-state-1", STATES[i1]); set("jc-state-1a", STATES[i1]); set("jc-ev-1", EC[i1]);
  set("jc-option-1", opt1); set("jc-answer-1", ans1);
  set("jc-state-2", STATES[i2]); set("jc-ev-2", EC[i2]); set("jc-option-2", opt2); set("jc-answer-3", opt2 + 1);
}

// ======================================================================
// Data
// ======================================================================
async function getOpponent() {
  const { data, error } = await sb.rpc("get_random_participant");
  if (error) throw error;
  return Array.isArray(data) && data[0] ? toArray(data[0]) : null;
}
async function getField() {
  const { data, error } = await sb.rpc("get_all_allocations");
  if (error) throw error;
  return (data || []).map(toArray);
}
async function loadStats() {
  try {
    const { data, error } = await sb.rpc("get_participant_count");
    if (error) throw error;
    document.querySelectorAll(".participant-count").forEach(el => { el.textContent = (+data).toLocaleString("en-US") + " participants"; });
  } catch (e) { console.error("Count failed:", e); }
}
async function savePlay(v) {
  const payload = Object.fromEntries(KEYS.map((k, i) => [k, v[i]]));
  const { error } = await sb.from("responses").insert([payload]);
  if (error) { console.error("Insert error:", error); return false; }
  return true;
}

// ======================================================================
// Game logic
// ======================================================================
function computeResult(player, opp) {
  let youEC = 0, oppEC = 0;
  const rows = STATES.map((s, i) => {
    let winner, flip = false;
    if (player[i] > opp[i]) winner = "you";
    else if (player[i] < opp[i]) winner = "opp";
    else { flip = true; winner = Math.random() < 0.5 ? "you" : "opp"; }
    if (winner === "you") youEC += EC[i]; else oppEC += EC[i];
    return { state: s, ev: EC[i], you: player[i], opp: opp[i], winner, flip };
  });
  // 139 is odd, so one side always reaches 70.
  return { youEC, oppEC, rows, verdict: youEC >= TO_WIN ? "win" : "lose" };
}

// Exact probability that allocation x beats y, resolving tied states by fair coin.
function winProb(x, y) {
  let base = 0; const tied = [];
  for (let i = 0; i < 7; i++) {
    if (x[i] > y[i]) base += EC[i];
    else if (x[i] === y[i]) tied.push(EC[i]);
  }
  if (!tied.length) return base >= TO_WIN ? 1 : 0;
  let wins = 0; const n = 1 << tied.length;
  for (let m = 0; m < n; m++) {
    let t = base;
    for (let j = 0; j < tied.length; j++) if (m & (1 << j)) t += tied[j];
    if (t >= TO_WIN) wins++;
  }
  return wins / n;
}

// Round robin: index 0 is the player, the rest are everyone else.
function roundRobin(player, others) {
  const all = [player, ...others];
  const n = all.length, score = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const p = winProb(all[i], all[j]);
      score[i] += p; score[j] += 1 - p;
    }
  }
  const rates = Array.from(score, s => s / (n - 1));
  const you = rates[0];
  const rank = 1 + rates.slice(1).filter(r => r > you).length;
  const beatenBy = rates.slice(1).filter(r => r < you).length; // players you outperform
  return { all, rates, you, rank, n, wins: score[0], beatenBy };
}

function minimalWinningCoalitions() {
  const out = [];
  for (let mask = 1; mask < (1 << 7); mask++) {
    const idx = [...Array(7).keys()].filter(i => mask & (1 << i));
    const t = sum(idx.map(i => EC[i]));
    if (t >= TO_WIN && idx.every(i => t - EC[i] < TO_WIN)) out.push({ idx, total: t });
  }
  return out.sort((a, b) => a.idx.length - b.idx.length || b.total - a.total || a.idx.join().localeCompare(b.idx.join()));
}

// ======================================================================
// Chart helpers
// ======================================================================
const tip = document.querySelector(".pg-tip");
function showTip(html, evt) {
  tip.innerHTML = html; tip.classList.add("show");
  moveTip(evt);
}
function moveTip(evt) {
  const pad = 14, r = tip.getBoundingClientRect();
  let x = evt.clientX + pad, y = evt.clientY + pad;
  if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - pad;
  if (y + r.height > window.innerHeight - 8) y = evt.clientY - r.height - pad;
  tip.style.left = x + "px"; tip.style.top = y + "px";
}
function hideTip() { tip.classList.remove("show"); }
function bindTip(sel, html) {
  sel.on("mouseenter", (e, d) => showTip(html(d), e))
    .on("mousemove", e => moveTip(e))
    .on("mouseleave", hideTip);
}
const dot = c => `<span class="tip-dot" style="background:${c}"></span>`;

function chartWidth() {
  const host = document.querySelector(".pg-steps");
  const cs = host ? getComputedStyle(host) : null;
  const inner = host ? host.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) : 700;
  // cards add 18px padding + 1px border on each side
  return Math.max(280, Math.floor(inner - 38));
}
function newSvg(id, w, h, label) {
  return d3.select(id).html("").append("svg")
    .attr("width", w).attr("height", h).attr("viewBox", `0 0 ${w} ${h}`)
    .attr("role", "img").attr("aria-label", label);
}
function stateLabel(g, y, d, x0 = 0) {
  g.append("text").attr("x", x0).attr("y", y - 2).attr("font-size", 14).attr("font-weight", 650).attr("fill", COLOR.ink).text("State " + d.state);
  g.append("text").attr("x", x0).attr("y", y + 14).attr("font-size", 12).attr("fill", COLOR.ink2).text(d.ev + " EV");
}
function dollarAxis(svg, x, top, bottom) {
  const ticks = (x.range()[1] - x.range()[0]) < 260 ? [0, 50, 100] : [0, 25, 50, 75, 100];
  const g = svg.append("g").attr("class", "axis");
  g.selectAll("line").data(ticks).join("line")
    .attr("x1", d => x(d)).attr("x2", d => x(d)).attr("y1", top).attr("y2", bottom)
    .attr("stroke", COLOR.grid).attr("stroke-width", 1);
  g.selectAll("text").data(ticks).join("text")
    .attr("x", d => x(d)).attr("y", top - 8).attr("text-anchor", "middle")
    .attr("font-size", 11).attr("fill", COLOR.ink3).text(d => "$" + d);
}

// --- 1a. Electoral vote race bar ---
function renderRace(o) {
  const W = chartWidth(), H = 104, barY = 40, barH = 30;
  const svg = newSvg("#pg-race", W, H, `You won ${o.youEC} electoral votes; your opponent won ${o.oppEC}.`);
  const x = d3.scaleLinear([0, TOTAL_EC], [0, W]);
  const segs = [];
  let acc = 0;
  o.rows.filter(r => r.winner === "you").sort((a, b) => b.ev - a.ev)
    .forEach(r => { segs.push({ ...r, x0: acc, x1: acc + r.ev }); acc += r.ev; });
  acc = TOTAL_EC;
  o.rows.filter(r => r.winner === "opp").sort((a, b) => b.ev - a.ev)
    .forEach(r => { segs.push({ ...r, x0: acc - r.ev, x1: acc }); acc -= r.ev; });

  // headers
  const head = svg.append("g").attr("font-size", 13);
  head.append("circle").attr("cx", 5).attr("cy", 14).attr("r", 5).attr("fill", COLOR.you);
  head.append("text").attr("x", 15).attr("y", 18).attr("fill", COLOR.ink2).text("You ")
    .append("tspan").attr("font-weight", 700).attr("fill", COLOR.ink).attr("font-size", 17).text(o.youEC);
  const right = head.append("g").attr("transform", `translate(${W},0)`);
  right.append("text").attr("x", -15).attr("y", 18).attr("text-anchor", "end").attr("fill", COLOR.ink2)
    .text("Opponent ").append("tspan").attr("font-weight", 700).attr("fill", COLOR.ink).attr("font-size", 17).text(o.oppEC);
  right.append("circle").attr("cx", -5).attr("cy", 14).attr("r", 5).attr("fill", COLOR.opp);

  const g = svg.append("g").selectAll("g").data(segs).join("g").style("cursor", "default");
  g.append("rect")
    .attr("x", d => x(d.x0) + 1).attr("y", barY)
    .attr("width", d => Math.max(1, x(d.x1) - x(d.x0) - 2)).attr("height", barH).attr("rx", 3)
    .attr("fill", d => d.winner === "you" ? COLOR.you : COLOR.opp);
  g.each(function (d) {
    const w = x(d.x1) - x(d.x0) - 2;
    const label = w >= 46 ? `${d.state} · ${d.ev}` : w >= 16 ? d.state : "";
    if (label) d3.select(this).append("text")
      .attr("x", (x(d.x0) + x(d.x1)) / 2).attr("y", barY + barH / 2 + 4.5).attr("text-anchor", "middle")
      .attr("font-size", 12.5).attr("font-weight", 600).attr("fill", d.winner === "you" ? "#fff" : COLOR.ink)
      .attr("pointer-events", "none").text(label);
  });
  bindTip(g, d => `<b>State ${d.state}</b> · ${d.ev} EV<br>${dot(d.winner === "you" ? COLOR.you : COLOR.opp)}Won by ${d.winner === "you" ? "you" : "your opponent"}${d.flip ? " (coin flip)" : ""}<br><span class="tip-muted">You ${fmt$(d.you)} · Opponent ${fmt$(d.opp)}</span>`);

  // 70-to-win threshold (between 69 and 70 votes from either end)
  const tx = x(TOTAL_EC / 2);
  [[barY - 10, barY - 2], [barY + barH + 2, barY + barH + 10]].forEach(([a, b]) =>
    svg.append("line").attr("x1", tx).attr("x2", tx).attr("y1", a).attr("y2", b)
      .attr("stroke", COLOR.ink2).attr("stroke-width", 1.5));
  svg.append("line").attr("x1", tx).attr("x2", tx).attr("y1", barY).attr("y2", barY + barH)
    .attr("stroke", COLOR.surface).attr("stroke-width", 1.5).attr("stroke-dasharray", "4 3").attr("pointer-events", "none");
  svg.append("text").attr("x", tx).attr("y", barY + barH + 24).attr("text-anchor", "middle")
    .attr("font-size", 12).attr("fill", COLOR.ink2).text("70 to win");
}

// --- 1b. State-by-state dumbbell ---
function renderMatch(o) {
  const W = chartWidth();
  const narrow = W < 520;
  const L = narrow ? 64 : 84, R = narrow ? 104 : 150, T = 28, rowH = 44;
  const rows = [...o.rows].sort((a, b) => b.ev - a.ev);
  const H = T + rows.length * rowH + 4;
  const svg = newSvg("#pg-match", W, H, "Spending by you and your opponent in each state, and who won it.");
  const x = d3.scaleLinear([0, 100], [L + 8, W - R - 8]);
  const xMax = d3.max(rows, d => Math.max(d.you, d.opp));
  if (xMax > 100) x.domain([0, xMax]);
  dollarAxis(svg, x, T, H - 4);

  const row = svg.append("g").selectAll("g").data(rows).join("g")
    .attr("transform", (d, i) => `translate(0,${T + i * rowH})`);
  row.append("rect").attr("x", 0).attr("y", 2).attr("width", W).attr("height", rowH - 4).attr("rx", 8)
    .attr("fill", d => d.winner === "you" ? COLOR.you : COLOR.opp).attr("fill-opacity", 0.07);
  row.each(function (d) { stateLabel(d3.select(this), rowH / 2, d, 10); });
  const cy = rowH / 2;
  row.append("line")
    .attr("x1", d => x(Math.min(d.you, d.opp))).attr("x2", d => x(Math.max(d.you, d.opp)))
    .attr("y1", cy).attr("y2", cy).attr("stroke", "#b9c0c8").attr("stroke-width", 2).attr("stroke-linecap", "round");
  row.append("circle").attr("cx", d => x(d.opp)).attr("cy", d => d.you === d.opp ? cy + 5 : cy).attr("r", 6.5)
    .attr("fill", COLOR.opp).attr("stroke", COLOR.surface).attr("stroke-width", 2);
  row.append("circle").attr("cx", d => x(d.you)).attr("cy", d => d.you === d.opp ? cy - 5 : cy).attr("r", 6.5)
    .attr("fill", COLOR.you).attr("stroke", COLOR.surface).attr("stroke-width", 2);

  // outcome column
  const out = row.append("g").attr("transform", `translate(${W - R + 8},${cy})`);
  out.append("circle").attr("cx", 4).attr("cy", -4).attr("r", 4).attr("fill", d => d.winner === "you" ? COLOR.you : COLOR.opp);
  out.append("text").attr("x", 14).attr("y", 0).attr("font-size", 13).attr("font-weight", 600).attr("fill", COLOR.ink)
    .text(d => (d.winner === "you" ? "You" : narrow ? "Opp." : "Opponent") + (d.flip ? "" : ` +$${Math.abs(d.you - d.opp)}`));
  out.append("text").attr("x", 14).attr("y", 15).attr("font-size", 11.5).attr("fill", COLOR.ink2)
    .text(d => d.flip ? "tie, coin flip" : `wins ${d.ev} EV`);

  // hit target
  const hit = row.append("rect").attr("x", 0).attr("y", 0).attr("width", W).attr("height", rowH).attr("fill", "transparent");
  bindTip(hit, d => `<b>State ${d.state}</b> · ${d.ev} EV<br>${dot(COLOR.you)}You ${fmt$(d.you)}<br>${dot(COLOR.opp)}Opponent ${fmt$(d.opp)}<br><span class="tip-muted">${d.flip ? `Tied. A coin flip gave it to ${d.winner === "you" ? "you" : "your opponent"}.` : `${d.winner === "you" ? "You" : "Your opponent"} outspent by ${fmt$(Math.abs(d.you - d.opp))}.`}</span>`);
}

// --- 2. Your allocation vs. the field ---
function renderField(player, others) {
  const W = chartWidth();
  const narrow = W < 520;
  const L = narrow ? 64 : 84, R = narrow ? 86 : 132, T = 28, rowH = 56;
  const order = [...STATES.keys()].sort((a, b) => EC[b] - EC[a]);
  const H = T + order.length * rowH + 4;
  const svg = newSvg("#pg-field", W, H, "Every player's spending in each state, with the average and your allocation marked.");
  const x = d3.scaleLinear([0, 100], [L + 8, W - R - 8]);
  // zebra bands first, then gridlines over them
  order.forEach((si, r) => { if (r % 2 === 0) svg.append("rect").attr("x", 0).attr("y", T + r * rowH + 2).attr("width", W).attr("height", rowH - 4).attr("rx", 8).attr("fill", "#f6f7f8"); });
  dollarAxis(svg, x, T, H - 4);

  // deterministic jitter so the cloud doesn't jump around on re-render
  const jitter = i => { const s = Math.sin(i * 12.9898) * 43758.5453; return s - Math.floor(s); };

  order.forEach((si, r) => {
    const y0 = T + r * rowH, cy = y0 + rowH / 2;
    const vals = others.map(o => o[si]);
    const mean = d3.mean(vals) ?? 0, med = d3.median(vals) ?? 0;
    const zero = vals.filter(v => v === 0).length / Math.max(1, vals.length);
    const below = vals.filter(v => v < player[si]).length / Math.max(1, vals.length);
    const d = { state: STATES[si], ev: EC[si] };
    const g = svg.append("g");
    stateLabel(g, cy, d, 10);
    g.append("g").selectAll("circle").data(vals).join("circle")
      .attr("cx", v => x(v)).attr("cy", (v, i) => cy + (jitter(i + si * 1000) - 0.5) * (rowH - 18))
      .attr("r", 2.6).attr("fill", COLOR.field).attr("fill-opacity", 0.3);
    g.append("line").attr("x1", x(mean)).attr("x2", x(mean)).attr("y1", y0 + 3).attr("y2", y0 + rowH - 3)
      .attr("stroke", COLOR.surface).attr("stroke-width", 5);
    g.append("line").attr("x1", x(mean)).attr("x2", x(mean)).attr("y1", y0 + 3).attr("y2", y0 + rowH - 3)
      .attr("stroke", "#3b4550").attr("stroke-width", 2).attr("stroke-dasharray", "5 3");
    g.append("circle").attr("cx", x(player[si])).attr("cy", cy).attr("r", 7)
      .attr("fill", COLOR.you).attr("stroke", COLOR.surface).attr("stroke-width", 2.5);
    const t = g.append("g").attr("transform", `translate(${W - R + 10},${cy})`);
    t.append("text").attr("y", -2).attr("font-size", 13).attr("font-weight", 600).attr("fill", COLOR.ink).text(`You ${fmt$(player[si])}`);
    t.append("text").attr("y", 14).attr("font-size", 11.5).attr("fill", COLOR.ink2).text(`avg ${fmt$(mean)}`);
    const hit = g.append("rect").attr("x", 0).attr("y", y0).attr("width", W).attr("height", rowH).attr("fill", "transparent").datum(d);
    bindTip(hit, () => `<b>State ${d.state}</b> · ${d.ev} EV<br>${dot(COLOR.you)}You ${fmt$(player[si])}, more than ${pct(below)} of players<br>Average ${fmt$(mean)} · median ${fmt$(med)}<br><span class="tip-muted">${pct(zero)} of players spent nothing here</span>`);
  });
}

// --- 3a. Round-robin histogram ---
function renderHist(rr) {
  const W = chartWidth(), H = 250, M = { t: 34, r: 8, b: 40, l: 40 };
  const svg = newSvg("#pg-hist", W, H, `Distribution of round-robin win rates; yours is ${pct(rr.you)}.`);
  const vals = rr.rates.map(r => r * 100);
  const bins = d3.bin().domain([0, 100]).thresholds(d3.range(0, 100, 5))(vals);
  const yourBin = bins.findIndex(b => rr.you * 100 >= b.x0 && (rr.you * 100 < b.x1 || (b.x1 === 100 && rr.you * 100 <= 100)));
  const x = d3.scaleLinear([0, 100], [M.l, W - M.r]);
  const y = d3.scaleLinear([0, d3.max(bins, b => b.length) || 1], [H - M.b, M.t]).nice();

  svg.append("g").selectAll("line").data(y.ticks(4)).join("line")
    .attr("x1", M.l).attr("x2", W - M.r).attr("y1", d => y(d)).attr("y2", d => y(d)).attr("stroke", COLOR.grid);
  svg.append("g").selectAll("text").data(y.ticks(4)).join("text")
    .attr("x", M.l - 8).attr("y", d => y(d) + 4).attr("text-anchor", "end").attr("font-size", 11).attr("fill", COLOR.ink3).text(d => d);
  svg.append("text").attr("x", M.l - 8).attr("y", M.t - 18).attr("text-anchor", "end").attr("font-size", 11).attr("fill", COLOR.ink3).text("Players");

  const slot = x(5) - x(0), bw = Math.min(24, slot - 2);
  const b = svg.append("g").selectAll("g").data(bins).join("g");
  b.append("path").attr("d", (d, i) => {
    const x0 = x(d.x0) + (slot - bw) / 2, y0 = y(d.length), y1 = y(0), r = Math.min(4, (y1 - y0) / 2, bw / 2);
    if (!d.length) return "";
    return `M${x0},${y1}V${y0 + r}Q${x0},${y0} ${x0 + r},${y0}H${x0 + bw - r}Q${x0 + bw},${y0} ${x0 + bw},${y0 + r}V${y1}Z`;
  }).attr("fill", (d, i) => i === yourBin ? COLOR.you : COLOR.bin);
  b.append("rect").attr("x", d => x(d.x0)).attr("y", M.t).attr("width", slot).attr("height", H - M.b - M.t).attr("fill", "transparent");
  bindTip(b, d => `<b>${d.x0}–${d.x1}% win rate</b><br>${d.length} player${d.length === 1 ? "" : "s"}`);

  svg.append("line").attr("x1", M.l).attr("x2", W - M.r).attr("y1", y(0)).attr("y2", y(0)).attr("stroke", "#c9ced4");
  svg.append("g").selectAll("text").data([0, 25, 50, 75, 100]).join("text")
    .attr("x", d => x(d)).attr("y", H - M.b + 18).attr("text-anchor", "middle").attr("font-size", 11).attr("fill", COLOR.ink3).text(d => d + "%");
  svg.append("text").attr("x", (M.l + W - M.r) / 2).attr("y", H - 4).attr("text-anchor", "middle").attr("font-size", 12).attr("fill", COLOR.ink2).text("Share of round-robin matchups won");

  // "You" marker
  const yx = x(rr.you * 100), top = yourBin >= 0 ? y(bins[yourBin].length) : y(0);
  svg.append("line").attr("x1", yx).attr("x2", yx).attr("y1", top - 4).attr("y2", top - 14).attr("stroke", COLOR.ink2).attr("stroke-width", 1.5);
  svg.append("text").attr("x", yx).attr("y", top - 19).attr("text-anchor", yx > W - 60 ? "end" : yx < 60 ? "start" : "middle")
    .attr("font-size", 12.5).attr("font-weight", 650).attr("fill", COLOR.ink).text(`You · ${pct(rr.you)}`);

  // median reference
  const med = d3.median(vals);
  svg.append("line").attr("x1", x(med)).attr("x2", x(med)).attr("y1", M.t - 4).attr("y2", H - M.b)
    .attr("stroke", COLOR.ink2).attr("stroke-width", 1.5).attr("stroke-dasharray", "6 4").attr("opacity", .7).lower();
  svg.append("text").attr("x", x(med) + 5).attr("y", M.t + 6).attr("font-size", 11).attr("fill", COLOR.ink2).text(`Median ${Math.round(med)}%`);
}

// --- 3b. Tiles & top-plans table ---
function renderTiles(rr, outcome) {
  const others = rr.n - 1;
  const tiles = [
    { label: "Your round-robin win rate", value: pct(rr.you), sub: `about ${Math.round(rr.wins).toLocaleString("en-US")} of ${others.toLocaleString("en-US")} matchups` },
    { label: "Your rank", value: `#${rr.rank.toLocaleString("en-US")}`, sub: `of ${rr.n.toLocaleString("en-US")} plans` },
    { label: "Better than", value: pct(rr.beatenBy / others), sub: "of other players" },
    { label: "Your head-to-head", value: outcome.verdict === "win" ? "Won" : "Lost", sub: `${outcome.youEC}–${outcome.oppEC} vs. one random opponent` },
  ];
  document.getElementById("pg-tiles").innerHTML = tiles.map(t =>
    `<div class="pg-tile"><div class="pg-tile-label">${t.label}</div><div class="pg-tile-value">${t.value}</div><div class="pg-tile-sub">${t.sub}</div></div>`).join("");
}
function renderTop(rr) {
  // group identical plans so duplicates don't crowd the table
  const groups = new Map();
  rr.all.forEach((a, i) => {
    if (i === 0) return;
    const k = a.join("-");
    if (!groups.has(k)) groups.set(k, { a, rate: rr.rates[i], count: 0 });
    groups.get(k).count++;
  });
  const top = [...groups.values()].sort((p, q) => q.rate - p.rate).slice(0, 5);
  const youKey = rr.all[0].join("-");
  const rows = top.map((g, i) => ({ ...g, label: `#${i + 1}`, isYou: g.a.join("-") === youKey }));
  if (!rows.some(r => r.isYou)) rows.push({ a: rr.all[0], rate: rr.you, label: `You (#${rr.rank})`, isYou: true, count: 1 });
  const head = `<tr><th>Plan</th>${STATES.map((s, i) => `<th>${s}<small>${EC[i]} EV</small></th>`).join("")}<th class="pg-right">Win rate</th></tr>`;
  const body = rows.map(r => `<tr class="${r.isYou ? "is-you" : ""}"><td>${r.isYou && !r.label.startsWith("You") ? r.label + " · You" : r.label}${r.count > 1 ? ` <span style="color:#8a919a">×${r.count}</span>` : ""}</td>${r.a.map(v => `<td class="${v === 0 ? "pg-zero" : ""}">$${v}</td>`).join("")}<td class="pg-num-strong">${(r.rate * 100).toFixed(1)}%</td></tr>`).join("");
  document.getElementById("pg-top").innerHTML = `<table class="pg-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

// --- 4. Coalitions ---
function renderCoalitions(outcome) {
  const won = new Set(outcome.rows.map((r, i) => r.winner === "you" ? i : -1).filter(i => i >= 0));
  const coal = minimalWinningCoalitions();
  const head = `<tr><th>Coalition</th>${STATES.map((s, i) => `<th>${s}<small>${EC[i]}</small></th>`).join("")}<th class="pg-right">EV</th><th>You won it</th></tr>`;
  const body = coal.map(c => {
    const isWon = c.idx.every(i => won.has(i));
    return `<tr class="${isWon ? "is-won" : ""}"><td>${c.idx.map(i => STATES[i]).join(" + ")}</td>${STATES.map((s, i) => `<td>${c.idx.includes(i) ? `<span class="pg-cell-on">${s}</span>` : `<span class="pg-cell-off"></span>`}</td>`).join("")}<td class="pg-num-strong">${c.total}</td><td>${isWon ? '<span class="pg-check">✓</span>' : ""}</td></tr>`;
  }).join("");
  document.getElementById("pg-coalitions").innerHTML = `<table class="pg-table"><thead>${head}</thead><tbody>${body}</tbody></table>`;
  const n = coal.filter(c => c.idx.every(i => won.has(i))).length;
  document.getElementById("pg-coal-note").textContent = n
    ? `Highlighted: the coalition${n > 1 ? "s" : ""} you completed in your head-to-head game.`
    : "You did not complete any of these in your head-to-head game, which is why you fell short of 70.";
}

// ======================================================================
// Narrative text
// ======================================================================
function writeResultText(o) {
  const chip = document.getElementById("pg-chip");
  chip.className = "pg-chip pg-chip--" + o.verdict;
  chip.textContent = o.verdict === "win" ? "Victory" : "Defeat";
  document.getElementById("pg-title").textContent = o.verdict === "win"
    ? `You won, ${o.youEC} to ${o.oppEC}`
    : `You lost, ${o.youEC} to ${o.oppEC}`;
  const mine = o.rows.filter(r => r.winner === "you").sort((a, b) => b.ev - a.ev).map(r => r.state);
  const theirs = o.rows.filter(r => r.winner === "opp").sort((a, b) => b.ev - a.ev).map(r => r.state);
  let s = mine.length
    ? `You carried ${mine.length === 1 ? "State " : "States "}${listStates(mine)}`
    : "You did not carry a single state";
  s += theirs.length ? `; your opponent took ${listStates(theirs)}.` : ", a clean sweep.";
  if (o.verdict === "lose") s += ` You were ${TO_WIN - o.youEC} electoral votes short of 70.`;
  const contested = o.rows.filter(r => !r.flip && Math.abs(r.you - r.opp) <= 2 && (r.you || r.opp));
  const flips = o.rows.filter(r => r.flip && r.you > 0);
  if (flips.length) s += ` ${listStates(flips.map(r => r.state))} ended in a tie and ${flips.length > 1 ? "were" : "was"} settled by coin flip.`;
  else if (contested.length) {
    const c = contested.sort((a, b) => b.ev - a.ev)[0];
    s += ` The closest call was State ${c.state}, decided by $${Math.abs(c.you - c.opp)}.`;
  }
  document.getElementById("pg-lede").textContent = s;
}
function writeFieldText(player, others) {
  const n = others.length;
  const diffs = STATES.map((s, i) => ({ s, d: player[i] - d3.mean(others, o => o[i]) }));
  const over = [...diffs].sort((a, b) => b.d - a.d)[0], under = [...diffs].sort((a, b) => a.d - b.d)[0];
  const same = others.filter(o => o.every((v, i) => v === player[i])).length;
  let s = `Each gray dot is one of ${n.toLocaleString("en-US")} other players. Compared with the average, you spent the most extra in State ${over.s} (${over.d >= 0 ? "+" : ""}${fmt$(over.d).replace("$-", "−$")}) and held back most in State ${under.s} (${fmt$(under.d).replace("$-", "−$")}).`;
  s += same ? ` ${same} other player${same > 1 ? "s" : ""} submitted exactly your plan.` : " Nobody else has submitted exactly your plan.";
  document.getElementById("pg-field-lede").textContent = s;
  document.getElementById("pg-field-source").textContent = `Based on ${n.toLocaleString("en-US")} plays submitted to this game. Hover over or tap a state for details.`;
}

// ======================================================================
// Modal navigation
// ======================================================================
const modal = document.getElementById("postGame");
const game = { player: null, opponent: null, outcome: null, others: null, rr: null, step: "loading", fieldError: false };

function pgShow(step) {
  game.step = step;
  modal.classList.add("show"); modal.setAttribute("aria-hidden", "false");
  document.body.classList.add("pg-open");
  modal.querySelectorAll(".pg-step").forEach(s => s.classList.toggle("active", s.dataset.step === step));
  const i = STEPS.indexOf(step), inFlow = i >= 0;
  modal.querySelector(".pg-header").classList.toggle("is-hidden", !inFlow);
  modal.querySelector(".pg-footer").classList.toggle("is-hidden", !inFlow);
  modal.querySelectorAll(".pg-tab").forEach(t => {
    const on = t.dataset.step === step;
    t.setAttribute("aria-selected", String(on));
    if (on) t.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
  if (inFlow) {
    modal.querySelector(".pg-back").hidden = i === 0;
    modal.querySelector(".pg-next").textContent = i === STEPS.length - 1 ? "Play again" : "Next";
    modal.querySelector(".pg-progress").textContent = `${i + 1} of ${STEPS.length}`;
  }
  modal.querySelector(".pg-steps").scrollTop = 0;
  hideTip();
}
function pgHide() {
  modal.classList.remove("show"); modal.setAttribute("aria-hidden", "true");
  document.body.classList.remove("pg-open"); hideTip();
}
function resetGame() {
  pgHide();
  document.querySelectorAll(".jc-num").forEach(inp => { inp.value = ""; });
  updateRemainingAndButton();
  window.scrollTo({ top: document.getElementById("jc-input").offsetTop - 40, behavior: "smooth" });
  document.getElementById("jc-user-submit-inputA")?.focus({ preventScroll: true });
}
function go(delta) {
  const i = STEPS.indexOf(game.step);
  if (i < 0) return;
  if (i + delta >= STEPS.length) return resetGame();
  pgShow(STEPS[Math.max(0, i + delta)]);
}

modal.querySelector(".pg-close").addEventListener("click", pgHide);
modal.querySelector(".pg-next").addEventListener("click", () => go(1));
modal.querySelector(".pg-back").addEventListener("click", () => go(-1));
modal.querySelectorAll(".pg-tab").forEach(t => t.addEventListener("click", () => { if (game.outcome) pgShow(t.dataset.step); }));
modal.addEventListener("click", e => { if (e.target === modal) pgHide(); });
document.addEventListener("keydown", e => {
  if (!modal.classList.contains("show")) return;
  if (e.key === "Escape") pgHide();
  if (e.key === "ArrowRight" && game.outcome) go(1);
  if (e.key === "ArrowLeft" && game.outcome) go(-1);
});

function fieldUnavailable() {
  const msg = '<p class="pg-note">Comparison data is unavailable right now. Please try again later.</p>';
  ["#pg-field", "#pg-hist", "#pg-top"].forEach(id => { document.querySelector(id).innerHTML = msg; });
  document.getElementById("pg-field-lede").textContent = "";
  document.getElementById("pg-tiles").innerHTML = "";
}

function renderAll() {
  if (!game.outcome) return;
  renderRace(game.outcome);
  renderMatch(game.outcome);
  renderCoalitions(game.outcome);
  if (game.others && game.others.length) {
    renderField(game.player, game.others);
    writeFieldText(game.player, game.others);
    renderHist(game.rr);
    renderTiles(game.rr, game.outcome);
    renderTop(game.rr);
  } else fieldUnavailable();
}
let resizeTimer;
window.addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(renderAll, 150); });

// ======================================================================
// Submit
// ======================================================================
document.querySelector(".jc-submit")?.addEventListener("click", async () => {
  const player = readAllocations();
  if (sum(player) !== BUDGET) { alert("Please allocate exactly $100."); return; }
  Object.assign(game, { player, opponent: null, outcome: null, others: null, rr: null });
  pgShow("loading");
  const started = Date.now();
  try {
    // Draw the opponent before saving so you can never be paired with yourself.
    const opponent = await getOpponent();
    if (!opponent) throw new Error("No opponent returned");
    const saved = await savePlay(player);
    let others = null;
    try {
      others = await getField();
      // drop the row we just saved so "everyone else" really is everyone else
      if (saved) {
        const k = player.join("-");
        const at = others.findIndex(o => o.join("-") === k);
        if (at >= 0) others.splice(at, 1);
      }
    } catch (e) { console.error("Field load failed:", e); }

    game.opponent = opponent;
    game.outcome = computeResult(player, opponent);
    game.others = others;
    if (others && others.length) game.rr = roundRobin(player, others);
    writeResultText(game.outcome);

    // Show the result step before drawing so charts measure the visible panel.
    const wait = Math.max(0, 700 - (Date.now() - started));
    setTimeout(() => { pgShow("result"); renderAll(); }, wait);
    loadStats();
  } catch (e) {
    console.error(e);
    pgShow("error");
  }
});

// ======================================================================
// Init
// ======================================================================
document.addEventListener("DOMContentLoaded", () => {
  fillExample();
  loadStats();
  updateRemainingAndButton();
  document.querySelectorAll(".jc-num").forEach(inp => {
    inp.addEventListener("input", updateRemainingAndButton);
    inp.addEventListener("blur", updateRemainingAndButton);
  });
});
