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

self.onmessage({ data: { type: "init", payload } });
self.onmessage({ data: { type: "solve", id: 1, params: {
  seatKey: "custom", customSeats: seats, cellMode: "balanced", colourBy: "none",
  areaDivisor: 2.9, padding: 2, pointsPerSeat: 200, balanceIters: 40, seed: 20221108,
  placement: "auto", gravity: 0.005, linkStrength: 0.05, tweaks: true, groupNE: true,
} } });
if (!result) throw new Error("solver returned nothing");

// --- render ---
const G = ["#ecebe8", "#a8dccd", "#5fb8a2", "#238a74", "#0b5a4c", "#063a31"];
const L = ["#ecebe8", "#fdcf9f", "#f39a52", "#d9691e", "#b4480c", "#7f2f05"];
const fill = (c) => (c >= 0 ? G : L)[Math.min(Math.abs(c), 5)];
const ink = (c) => (Math.abs(c) >= 3 ? "#ffffff" : "#1b1d21");
const f1 = (n) => Math.round(n * 10) / 10;
const ring = (r, q = f1) => "M" + r.map((p) => q(p[0]) + "," + q(p[1])).join("L") + "Z";
const geomPath = (g) => (g.type === "Polygon" ? [g.coordinates] : g.coordinates)
  .map((poly) => poly.map((r) => ring(r)).join("")).join("");

const W = payload.design.width, H = payload.design.height;
const dw = payload.design.w, dh = payload.design.h;
const byState = Object.fromEntries(payload.states.map((s) => [s.st, s]));
const cellsBy = Object.fromEntries(result.cells.states.map((c) => [c.st, c]));
const top = 40;
let defs = "", body = "", labs = "";
for (const b of result.bodies) {
  const s = byState[b.st], d = geomPath(s.outline), c = chg[b.st] || 0;
  const tr = `translate(${b.tx.toFixed(2)},${(b.ty + top).toFixed(2)}) scale(${b.scale.toFixed(5)})`;
  defs += `<path id="o-${b.st}" d="${d}"/><clipPath id="k-${b.st}"><use href="#o-${b.st}"/></clipPath>`;
  const sw = (0.7 / b.scale).toFixed(3), hw = (1.6 / b.scale).toFixed(3);
  const cells = cellsBy[b.st].cells.filter((x) => x && x.length > 2)
    .map((x) => `<path d="${ring(x, Math.round)}"/>`).join("");
  body += `<g transform="${tr}"><g clip-path="url(#k-${b.st})" fill="${fill(c)}" stroke="#ffffff" stroke-width="${sw}">${cells}</g>` +
    `<use href="#o-${b.st}" fill="none" stroke="#ffffff" stroke-width="${hw}" stroke-linejoin="round"/></g>`;
  let x, y;
  if (c) { // changed states: label on the state itself, at its own centroid
    x = s.centroid[0] * b.scale + b.tx; y = s.centroid[1] * b.scale + b.ty;
  } else if (s.label && result.place.mode !== "free") {
    x = (s.label[0] / dw) * W + (b.tx - b.seedTx); y = (s.label[1] / dh) * H + (b.ty - b.seedTy);
  } else { x = s.centroid[0] * b.scale + b.tx; y = s.centroid[1] * b.scale + b.ty; }
  const lab = c ? `${b.st} ${c > 0 ? "+" : "−"}${Math.abs(c)}` : b.st;
  const fs_ = c ? 12 : 10;
  labs += `<text x="${f1(x)}" y="${f1(y + top + fs_ * 0.35)}" text-anchor="middle" font-size="${fs_}" font-weight="${c ? 700 : 500}" ` +
    `fill="${c ? ink(c) : "#3d4046"}" stroke="${fill(c)}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${lab}</text>`;
}
// legend
let leg = `<text x="0" y="14" font-size="12" font-weight="600" fill="#595959" letter-spacing="0.06em">ONE CELL PER PROJECTED 2030 SEAT · SHADED BY CHANGE FROM 2020</text>`;
const steps = [-4, -3, -2, -1, 0, 1, 2, 3, 4], cw = 34;
steps.forEach((c, i) => {
  leg += `<rect x="${i * cw}" y="22" width="${cw - 1}" height="10" fill="${fill(c)}"/>` +
    `<text x="${i * cw + cw / 2}" y="46" text-anchor="middle" font-size="11" fill="#595959">${c > 0 ? "+" + c : c < 0 ? "−" + -c : "0"}</text>`;
});
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${f1(W)} ${f1(H + top)}" width="${f1(W)}" height="${f1(H + top)}" style="width:100%;height:auto" ` +
  `font-family="Inter, 'Libre Franklin', system-ui, sans-serif" role="img" aria-label="Cartogram of the projected 2030 House apportionment, one cell per seat, shaded by change from 2020">` +
  `<defs>${defs}</defs><g transform="translate(8,0)">${leg}</g>${body}${labs}</svg>`;
fs.writeFileSync(path.join(__dirname, "seat-cartogram.svg"), svg);
console.log(`seat-cartogram.svg: ${(svg.length / 1024).toFixed(0)} KB, placement ${result.place.mode}, ` +
  `${Object.values(seats).reduce((a, b) => a + b, 0)} seats`);
