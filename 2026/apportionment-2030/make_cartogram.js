// Equal-area House cartogram of the projected 2030 apportionment, solved with
// the Cartogram Studio solver (jonathancervas.com/maps/cartogram-studio/), run
// headless in Node. Each state is sized by its projected 2030 seats, carved into
// one cell per seat, and shaded by its gain or loss from 2020.
// Writes seat-cartogram.svg. Usage: node make_cartogram.js [scenario=long]
const fs = require("fs"), vm = require("vm"), path = require("path");
const DIR = path.join(__dirname, "cartogram");
const scen = process.argv[2] || "long";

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
const rows = fs.readFileSync(path.join(__dirname, "out/seats.csv"), "utf8").trim().split("\n");
const hdr = rows[0].split(",");
const seats = {}, chg = {};
for (const r of rows.slice(1)) {
  const v = r.split(","), st = names[v[0]];
  if (!st) continue;
  seats[st] = +v[hdr.indexOf("seats_" + scen)];
  chg[st] = +v[hdr.indexOf("chg_" + scen)];
}

// A losing state keeps its 2020 cells so the seats it loses can be drawn;
// every other state gets its projected 2030 count.
const cellsWanted = Object.fromEntries(Object.keys(seats).map((st) => [st, seats[st] + Math.max(0, -chg[st])]));

self.onmessage({ data: { type: "init", payload } });
self.onmessage({ data: { type: "solve", id: 1, params: {
  seatKey: "custom", customSeats: cellsWanted, cellMode: "balanced", colourBy: "none",
  areaDivisor: 2.9, padding: 2, pointsPerSeat: 200, balanceIters: 40, seed: 20221108,
  placement: "auto", gravity: 0.005, linkStrength: 0.05, tweaks: true, groupNE: true,
} } });
if (!result) throw new Error("solver returned nothing");

// --- render ---
const BASE = "#ecebe8", GAIN = "#1f8a70", LOSS = "#d9691e", GAIN_T = "#cfe8e0", LOSS_T = "#fbe0cc";
const f1 = (n) => Math.round(n * 10) / 10;
const ring = (r, q = f1) => "M" + r.map((p) => q(p[0]) + "," + q(p[1])).join("L") + "Z";
const geomPath = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
  .map((poly) => poly.map((r) => ring(r)).join("")).join("");
const mid = (r) => { let x = 0, y = 0; for (const p of r) { x += p[0]; y += p[1]; } return [x / r.length, y / r.length]; };

// Which cells stand for the changed seats is arbitrary; take a compact cluster
// on the state's rim (the cell farthest from the centre, then its nearest cells)
// so the changed seats read as one block.
function pick(cells, n, ctr) {
  if (!n) return new Set();
  const m = cells.map((c) => (c && c.length > 2 ? mid(c) : null));
  let seed = -1, far = -1;
  m.forEach((q, i) => { if (q) { const d = Math.hypot(q[0] - ctr[0], q[1] - ctr[1]); if (d > far) { far = d; seed = i; } } });
  // grow the cluster one cell at a time, always taking the cell nearest its centre
  const got = [seed];
  while (got.length < n) {
    const cx = got.reduce((t, i) => t + m[i][0], 0) / got.length, cy = got.reduce((t, i) => t + m[i][1], 0) / got.length;
    let best = -1, bd = Infinity;
    m.forEach((q, i) => { if (q && !got.includes(i)) { const d = Math.hypot(q[0] - cx, q[1] - cy); if (d < bd) { bd = d; best = i; } } });
    got.push(best);
  }
  return new Set(got);
}

const W = payload.design.width, H = payload.design.height;
const dw = payload.design.w, dh = payload.design.h;
const byState = Object.fromEntries(payload.states.map((s) => [s.st, s]));
const cellsBy = Object.fromEntries(result.cells.states.map((c) => [c.st, c]));
const top = 40;
let defs = "", body = "", edges = "", labs = "";
for (const b of result.bodies) {
  const s = byState[b.st], d = geomPath(s.outline), c = chg[b.st] || 0;
  const tr = `translate(${b.tx.toFixed(2)},${(b.ty + top).toFixed(2)}) scale(${b.scale.toFixed(5)})`;
  defs += `<path id="o-${b.st}" d="${d}"/><clipPath id="k-${b.st}"><use href="#o-${b.st}"/></clipPath>`;
  const sw = (0.7 / b.scale).toFixed(3), hw = (1.6 / b.scale).toFixed(3);
  const all = cellsBy[b.st].cells, hot = pick(all, Math.abs(c), s.centroid);
  const cells = all.map((x, i) => (x && x.length > 2
    ? `<path d="${ring(x, Math.round)}"${hot.has(i) ? ` fill="${c > 0 ? GAIN : LOSS}"` : ""}/>` : "")).join("");
  body += `<g transform="${tr}"><g clip-path="url(#k-${b.st})" fill="${c > 0 ? GAIN_T : c < 0 ? LOSS_T : BASE}" stroke="#ffffff" stroke-width="${sw}">${cells}</g>` +
    `<use href="#o-${b.st}" fill="none" stroke="#ffffff" stroke-width="${hw}" stroke-linejoin="round"/></g>`;
  // changed states get an outline in their colour, drawn above everything
  if (c) edges += `<use href="#o-${b.st}" transform="${tr}" fill="none" stroke="${c > 0 ? GAIN : LOSS}" ` +
    `stroke-width="${(1.8 / b.scale).toFixed(3)}" stroke-linejoin="round"/>`;
  let x, y;
  if (c) { // changed states: label on the state, at its own centre
    x = s.centroid[0] * b.scale + b.tx; y = s.centroid[1] * b.scale + b.ty;
  } else if (s.label && result.place.mode !== "free") {
    x = (s.label[0] / dw) * W + (b.tx - b.seedTx); y = (s.label[1] / dh) * H + (b.ty - b.seedTy);
  } else { x = s.centroid[0] * b.scale + b.tx; y = s.centroid[1] * b.scale + b.ty; }
  const lab = c ? `${b.st} ${c > 0 ? "+" : "−"}${Math.abs(c)}` : b.st;
  const fs_ = c ? 12 : 10;
  labs += `<text x="${f1(x)}" y="${f1(y + top + fs_ * 0.35)}" text-anchor="middle" font-size="${fs_}" font-weight="${c ? 700 : 500}" ` +
    `fill="${c > 0 ? "#0b5a4c" : c < 0 ? "#9a3d0a" : "#3d4046"}" stroke="#ffffff" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${lab}</text>`;
}
// legend
let leg = `<text x="0" y="14" font-size="12" font-weight="600" fill="#595959" letter-spacing="0.06em">ONE CELL PER SEAT · SEATS THAT MOVE, 2020 TO 2030</text>`;
[[GAIN, "Seat gained"], [GAIN_T, "Kept, gaining state"], [LOSS, "Seat lost"], [LOSS_T, "Kept, losing state"], [BASE, "No change"]].forEach(([col, t], i) => {
  leg += `<rect x="${i * 150}" y="24" width="16" height="12" fill="${col}"/>` +
    `<text x="${i * 150 + 22}" y="34" font-size="12" fill="#3d4046">${t}</text>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(W)} ${f1(H + top)}" width="${f1(W)}" height="${f1(H + top)}" style="width:100%;height:auto" ` +
  `font-family="Inter, 'Libre Franklin', system-ui, sans-serif" role="img" aria-label="Cartogram of the projected 2030 House apportionment, one cell per seat, with the seats gained and lost since 2020 shaded">` +
  `<defs>${defs}</defs><g transform="translate(8,0)">${leg}</g>${body}${edges}${labs}</svg>`;
fs.writeFileSync(path.join(__dirname, "seat-cartogram.svg"), svg);
console.log(`seat-cartogram.svg: ${(svg.length / 1024).toFixed(0)} KB, placement ${result.place.mode}, ` +
  `${Object.values(cellsWanted).reduce((a, b) => a + b, 0)} cells`);
