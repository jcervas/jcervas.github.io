// Equal-area House cartogram of the projected 2030 apportionment, solved with
// the Cartogram Studio solver (jonathancervas.com/maps/cartogram-studio/), run
// headless in Node. Each state is sized by its projected 2030 seats, carved into
// one cell per seat, and shaded by its gain or loss from 2020.
// Writes seat-cartogram.svg and seat-cartogram-split.svg.
// Usage: node make_cartogram.js [scenario=wls]
//        node make_cartogram.js hist   (1960 to 2020, from seats_1960_2020.csv;
//                                       writes seat-cartogram-1960*.svg)
const fs = require("fs"), vm = require("vm"), path = require("path");
const DIR = path.join(__dirname, "cartogram");
const scen = process.argv[2] || "wls";

// --- run the studio's worker unchanged, with a tiny Web Worker shim ---
let result = null;
const self = { postMessage: (m) => { if (m.type === "done") result = m.result; if (m.type === "error") throw new Error(m.message); } };
const ctx = { self, performance, Math, console,
  importScripts: (f) => vm.runInContext(fs.readFileSync(path.join(DIR, f), "utf8"), ctx) };
ctx.window = self; ctx.globalThis = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(DIR, "studio.worker.1f475078.js"), "utf8"), ctx);
if (!self.CartogramSolver && ctx.CartogramSolver) self.CartogramSolver = ctx.CartogramSolver;

const payload = JSON.parse(fs.readFileSync(path.join(DIR, "studio.json"), "utf8"));
const names = JSON.parse(fs.readFileSync(path.join(__dirname, "state-names.json"), "utf8"));
const LONG = scen === "long";            // 1960 to the 2030 projection
const HIST = scen === "hist" || LONG;
const unq = (x) => x.replace(/^"|"$/g, "");
const rows = fs.readFileSync(path.join(__dirname, HIST ? "seats_1960_2020.csv" : "out/seats.csv"), "utf8")
  .trim().split(/\r?\n/).filter((l) => !l.startsWith("#"));
const hdr = rows[0].split(",").map(unq);
const seats = {}, chg = {};
for (const r of rows.slice(1)) {
  const v = r.split(",").map(unq), st = names[v[0]];
  if (!st) continue;
  seats[st] = +v[hdr.indexOf(HIST ? "seats2020" : "seats_" + scen)];
  chg[st] = +v[hdr.indexOf(HIST ? "chg" : "chg_" + scen)];
}
if (LONG) {  // 2030 projected seats, change measured from 1960
  const r30 = fs.readFileSync(path.join(__dirname, "out/seats.csv"), "utf8").trim().split(/\r?\n/);
  const h30 = r30[0].split(",").map(unq);
  for (const r of r30.slice(1)) {
    const v = r.split(",").map(unq), st = names[v[0]];
    if (!st) continue;
    const s1960 = seats[st] - chg[st];
    seats[st] = +v[h30.indexOf("seats_wls")];
    chg[st] = seats[st] - s1960;
  }
}

// A losing state keeps its 2020 cells so the seats it loses can be drawn;
// every other state gets its projected 2030 count.
const cellsWanted = Object.fromEntries(Object.keys(seats).map((st) => [st, seats[st] + Math.max(0, -chg[st])]));

self.onmessage({ data: { type: "init", payload } });
self.onmessage({ data: { type: "solve", id: 1, params: {
  seatKey: "custom", customSeats: cellsWanted, cellMode: "balanced", colourBy: "none",
  areaDivisor: LONG ? 3.8 : HIST ? 3.2 : 2.9, padding: 2, // 3.2: the 1960 map has 510 cells, and the slots only fit at that size pointsPerSeat: 200, balanceIters: 40, seed: 20221108,
  placement: "auto", gravity: 0.005, linkStrength: 0.05, tweaks: true, groupNE: true,
} } });
if (!result) throw new Error("solver returned nothing");

// --- render ---
const EAST = ["AL","AR","CT","DE","FL","GA","IA","IL","IN","KY","LA","MA","MD","ME","MI","MN","MO","MS",
  "NC","NH","NJ","NY","OH","PA","RI","SC","TN","VA","VT","WI","WV"];
const WEST = ["AK","AZ","CA","CO","HI","ID","KS","MT","ND","NE","NM","NV","OK","OR","SD","TX","UT","WA","WY"];
const BASE = "#c8c8c8", BASE_LINE = "#c4c4c4", GAIN = "#1f8a70", LOSS = "#d9691e", GAIN_T = "#a9d9ca", LOSS_T = "#f8c9a6";
const f1 = (n) => Math.round(n * 10) / 10;
const ring = (r, q = f1) => "M" + r.map((p) => q(p[0]) + "," + q(p[1])).join("L") + "Z";
const geomPath = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
  .map((poly) => poly.map((r) => ring(r)).join("")).join("");
const mid = (r) => { let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; };

// Which cells stand for the changed seats is arbitrary; take a compact cluster
// on the state's rim (the cell farthest from the centre, then its nearest cells)
// so the changed seats read as one block.
// even-odd point-in-polygon over every ring of a state's outline
function inside(pt, geom) {
  let k = false;
  for (const poly of (geom.type === "Polygon" ? [geom.coordinates] : geom.coordinates)) for (const r of poly)
    for (let i = 0, j = r.length - 1; i < r.length; j = i++)
      if ((r[i][1] > pt[1]) !== (r[j][1] > pt[1]) &&
          pt[0] < ((r[j][0] - r[i][0]) * (pt[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) k = !k;
  return k;
}

function pick(cells, n, ctr, outline) {
  if (!n) return new Set();
  const m = cells.map((c) => (c && c.length > 2 ? mid(c) : null));
  // seeds, farthest from the centre first; a seed on a small piece of the state
  // (an island) may not reach n touching cells, so the next one is tried
  const seeds = m.map((q, i) => [q ? Math.hypot(q[0] - ctr[0], q[1] - ctr[1]) : -1, i])
    .filter(([d]) => d >= 0).sort((x, y) => y[0] - x[0]).map(([, i]) => i);
  // Neighbours: two cells touch when they share an edge, i.e. two vertices.
  const near = (p, q) => Math.abs(p[0] - q[0]) < 0.5 && Math.abs(p[1] - q[1]) < 0.5;
  // ...and that shared edge lies inside the state: raw cells run past the
  // outline, so two cells can touch only where the clip has cut them away.
  const touch = (u, v) => {
    const sh = u.filter((p) => v.some((q) => near(p, q)));
    for (let a = 0; a < sh.length; a++) for (let b = a + 1; b < sh.length; b++)
      for (const t of [0.25, 0.5, 0.75])
        if (inside([sh[a][0] + t * (sh[b][0] - sh[a][0]), sh[a][1] + t * (sh[b][1] - sh[a][1])], outline)) return true;
    return false;
  };
  // grow the cluster one touching cell at a time, taking the one nearest its centre
  for (const seed of seeds) {
    const got = grow(seed);
    if (got) return new Set(got);
  }
  throw new Error("no touching cluster of " + n + " cells");
  function grow(seed) {
  const got = [seed];
  while (got.length < n) {
    const cx = got.reduce((t, i) => t + m[i][0], 0) / got.length, cy = got.reduce((t, i) => t + m[i][1], 0) / got.length;
    let best = -1, bd = Infinity;
    m.forEach((q, i) => {
      if (!q || got.includes(i) || !got.some((j) => touch(cells[i], cells[j]))) return;
      const d = Math.hypot(q[0] - cx, q[1] - cy); if (d < bd) { bd = d; best = i; }
    });
    if (best < 0) return null;
    got.push(best);
  }
  return got;
  }
}

const W = payload.design.width, H = payload.design.height;
const dw = payload.design.w, dh = payload.design.h;
const byState = Object.fromEntries(payload.states.map((s) => [s.st, s]));
const cellsBy = Object.fromEntries(result.cells.states.map((c) => [c.st, c]));
const FADE = 0.15; // unchanged states fade toward the page background

// Draw the states in `keep` (all when null). `k` scales label text, for the
// phone panels, which are shrunk to fit 390px. `pre` keeps ids unique when two
// drawings share a page. Returns the markup and its bounding box.
function draw(keep, k = 1, pre = "") {
  let defs = "", body = "", edges = "", labs = "";
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const b of result.bodies) {
    if (keep && !keep.includes(b.st)) continue;
    const s = byState[b.st], d = geomPath(s.outline), c = chg[b.st] || 0;
    const bb = s.bbox;
    x0 = Math.min(x0, bb[0] * b.scale + b.tx); x1 = Math.max(x1, bb[2] * b.scale + b.tx);
    y0 = Math.min(y0, bb[1] * b.scale + b.ty); y1 = Math.max(y1, bb[3] * b.scale + b.ty);
    const tr = `translate(${b.tx.toFixed(2)},${b.ty.toFixed(2)}) scale(${b.scale.toFixed(5)})`;
    const id = (HIST ? "h" : "") + pre + b.st;
    defs += `<path id="o-${id}" d="${d}"/><clipPath id="k-${id}"><use href="#o-${id}"/></clipPath>`;
    const sw = (0.7 / b.scale / k).toFixed(3), hw = (1.6 / b.scale / k).toFixed(3);
    const all = cellsBy[b.st].cells, hot = pick(all, Math.abs(c), s.centroid, s.outline);
    const cells = all.map((x, i) => (x && x.length > 2
      ? `<path d="${ring(x, Math.round)}"${hot.has(i) ? ` fill="${c > 0 ? GAIN : LOSS}"` : ""}/>` : "")).join("");
    body += `<g transform="${tr}"><g clip-path="url(#k-${id})" fill="${c > 0 ? GAIN_T : c < 0 ? LOSS_T : BASE}"${c ? "" : ` fill-opacity="${FADE}"`} stroke="${c ? "#ffffff" : BASE_LINE}" stroke-width="${sw}">${cells}</g>` +
      `<use href="#o-${id}" fill="none" stroke="${c ? "#ffffff" : BASE_LINE}" stroke-width="${c ? hw : sw}" stroke-linejoin="round"/></g>`;
    if (c) edges += `<use href="#o-${id}" transform="${tr}" fill="none" stroke="${c > 0 ? GAIN : LOSS}" ` +
      `stroke-width="${(1.8 / b.scale / k).toFixed(3)}" stroke-linejoin="round"/>`;
    let x, y;
    if (c) { x = s.centroid[0] * b.scale + b.tx; y = s.centroid[1] * b.scale + b.ty; }
    else if (s.label && result.place.mode !== "free") {
      x = (s.label[0] / dw) * W + (b.tx - b.seedTx); y = (s.label[1] / dh) * H + (b.ty - b.seedTy);
    } else { x = s.centroid[0] * b.scale + b.tx; y = s.centroid[1] * b.scale + b.ty; }
    if (!c) continue; // only the states that change are labelled
    const lab = c ? `${b.st} ${c > 0 ? "+" : "−"}${Math.abs(c)}` : b.st;
    const fs_ = (c ? 12 : 10) / k;
    labs += `<text x="${f1(x)}" y="${f1(y + fs_ * 0.35)}" text-anchor="middle" font-size="${f1(fs_)}" font-weight="${c ? 700 : 500}" ` +
      `fill="${c > 0 ? "#0b5a4c" : c < 0 ? "#9a3d0a" : "#3d4046"}"${c ? "" : ` opacity="${FADE + 0.2}"`} stroke="#ffffff" stroke-width="${f1(3 / k)}" paint-order="stroke" stroke-linejoin="round">${lab}</text>`;
  }
  return { defs, g: body + edges + labs, box: [x0 - 4, y0 - 4, x1 + 4, y1 + 4] };
}

const KEYS = [[GAIN, "Seat gained"], [LOSS, "Seat lost"]];
const TITLE = LONG ? "Apportionment Changes, 1960 to 2030 (Projected)" : HIST ? "Apportionment Changes, 1960 to 2020" : "2030 Apportionment Projection, Vintage 2026";
const ARIA = LONG ? "Map of the projected 2030 House apportionment, with the seats gained and lost since 1960 shaded" : HIST ? "Map of the 2020 House apportionment, with the seats gained and lost since 1960 shaded"
  : "Map of the projected 2030 House apportionment, with the seats gained and lost since 2020 shaded";
const STEM = LONG ? "seat-cartogram-1960-2030" : HIST ? "seat-cartogram-1960" : "seat-cartogram";
const open_ = (w, h) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(w)} ${f1(h)}" width="${f1(w)}" height="${f1(h)}" style="width:100%;height:auto" ` +
  `font-family="Inter, 'Libre Franklin', system-ui, sans-serif" role="img" aria-label="${ARIA}">`;
const out = (f, svg) => { fs.writeFileSync(path.join(__dirname, f), svg); console.log(`${f}: ${(svg.length / 1024).toFixed(0)} KB`); };

// --- whole country ---
{
  const top = 40, d = draw(null);
  let leg = `<text x="0" y="14" font-size="14" font-weight="600" fill="#1b1d21">${TITLE}</text>`;
  let lx = 0;
  KEYS.forEach(([col, t]) => {
    leg += `<rect x="${lx}" y="24" width="16" height="12" fill="${col}"/><text x="${lx + 22}" y="34" font-size="12" fill="#3d4046">${t}</text>`;
    lx += 22 + t.length * 6.6 + 22;
  });
  out(STEM + ".svg", open_(W, H + top) + `<defs>${d.defs}</defs><g transform="translate(8,0)">${leg}</g>` +
    `<g transform="translate(0,${top})">${d.g}</g></svg>`);
}

// --- phones: east over west, each panel scaled to the full 390px width ---
{
  const PW = 390, pad = 6;
  const panels = [["EAST", EAST], ["WEST", WEST]].map(([name, sts]) => {
    const box = draw(sts).box, k = (PW - 2 * pad) / (box[2] - box[0]);
    return { name, k, d: draw(sts, k, name[0]), box };
  });
  let y = 0, inner = "", defs = "";
  inner += `<text x="${pad}" y="14" font-size="13" font-weight="600" fill="#1b1d21">${TITLE}</text>`;
  KEYS.forEach(([col, t], i) => {
    const x = pad + i * 120, yy = 24;
    inner += `<rect x="${x}" y="${yy}" width="13" height="10" fill="${col}"/><text x="${x + 18}" y="${yy + 9}" font-size="11.5" fill="#3d4046">${t}</text>`;
  });
  y = 50;
  for (const p of panels) {
    inner += `<text x="${pad}" y="${y + 12}" font-size="11" font-weight="700" fill="#595959" letter-spacing="0.08em">${p.name}</text>`;
    y += 20;
    defs += p.d.defs;
    inner += `<g transform="translate(${pad},${f1(y)}) scale(${p.k.toFixed(5)}) translate(${f1(-p.box[0])},${f1(-p.box[1])})">${p.d.g}</g>`;
    y += (p.box[3] - p.box[1]) * p.k + 14;
  }
  out(STEM + "-split.svg", open_(PW, y) + `<defs>${defs}</defs>${inner}</svg>`);
}
