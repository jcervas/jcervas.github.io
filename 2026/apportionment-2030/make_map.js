// Static maps of projected House seat change, 2020 to 2030.
//
//   node make_map.js            (after project_2030.py; reads out/seats.csv)
//
// Writes two SVGs, both geoAlbersUsa over states.topojson:
//   seat-change-map.svg        the whole country, for wide screens
//   seat-change-map-split.svg  the country in two stacked panels, east over
//                              west, each fitted to the full width, for phones
// The split groups are the ones jonathancervas.com/maps/redrawn-districts-2026
// uses for its phone overview. States too small to hold a label get one out in
// the margin with a leader line.
const fs = require("fs"), path = require("path");
const d3 = require("d3-geo"), topojson = require("topojson-client");
const P = (...a) => path.join(__dirname, ...a);

const EAST = ["AL","AR","CT","DE","FL","GA","IA","IL","IN","KY","LA","MA","MD","ME","MI","MN","MO","MS",
              "NC","NH","NJ","NY","OH","PA","RI","SC","TN","VA","VT","WI","WV"];
const WEST = ["AK","AZ","CA","CO","HI","ID","KS","MT","ND","NE","NM","NV","OK","OR","SD","TX","UT","WA","WY"];

// ---- data
const simp = require("topojson-simplify");
let topo = JSON.parse(fs.readFileSync(P("states.topojson")));
topo = simp.presimplify(topo);
topo = simp.simplify(topo, simp.quantile(topo, 0.08));   // keep the top 8% of points by weight
const feats = topojson.feature(topo, topo.objects.states).features.filter(f => f.properties.state !== "DC");
const csv = fs.readFileSync(P("out", "seats.csv"), "utf8").trim().split("\n").map(l => l.split(","));
const hdr = csv[0], names = require(P("state-names.json"));
const chg = {};
csv.slice(1).forEach(r => { chg[names[r[0]]] = +r[hdr.indexOf("chg_long")]; });

// ---- look: the cartogram's colors (make_cartogram.js). +/-1 is its tint for a
// changed state, +/-3 its colour for a moved seat; unchanged states are neutral gray.
const G = ["#f0f0f0", "#a9d9ca", "#62b39b", "#1f8a70", "#0f5e4b", "#073d31"];
const L = ["#f0f0f0", "#f8c9a6", "#ee9a5f", "#d9691e", "#9a3d0a", "#6b2805"];
const fill = c => (c >= 0 ? G : L)[Math.min(Math.abs(c), 5)];
const ink = c => Math.abs(c) >= 3 ? "#ffffff" : "#1b1d21";
const sgn = c => c > 0 ? "+" + c : "−" + -c;
const FONT = "font-family=\"'Libre Franklin','Helvetica Neue',Helvetica,Arial,sans-serif\"";
const r1 = v => Math.round(v * 10) / 10;

// One panel: fit the group to width w, draw at (x, y). Returns {svg, h}.
function panel(group, w, x0, y0, o) {
  const fs_ = group ? feats.filter(f => group.includes(f.properties.state)) : feats;
  const fc = { type: "FeatureCollection", features: fs_ };
  const right = o.callout ? o.calloutW : 0;
  const proj = d3.geoAlbersUsa().fitWidth(w - right, fc);
  const b = d3.geoPath(proj).bounds(fc);
  proj.translate([proj.translate()[0] + x0 - b[0][0], proj.translate()[1] + y0 - b[0][1]]);
  const gp = d3.geoPath(proj), h = Math.ceil(b[1][1] - b[0][1]);
  let s = "";
  for (const f of fs_) {
    const c = chg[f.properties.state];
    s += `<path d="${gp(f).replace(/(\d+\.\d)\d+/g, "$1")}" fill="${fill(c)}" stroke="#ffffff" stroke-width="${o.stroke}" stroke-linejoin="round"/>`;
  }
  // labels: inside when the state is big enough, else in the right margin with a leader
  const inside = [], outside = [];
  for (const f of fs_) {
    const st = f.properties.state, c = chg[st];
    if (!c) continue;
    let [cx, cy] = gp.centroid(f);
    const bb = gp.bounds(f), bw = bb[1][0] - bb[0][0], bh = bb[1][1] - bb[0][1];
    // where the centroid falls on or off the edge, anchor by the state's own box
    const AT = { FL: [0.84, 0.64], CA: [0.45, 0.6], MI: [0.7, 0.72], LA: [0.4, 0.45], MD: [0.6, 0.3] };
    if (AT[st]) { cx = bb[0][0] + AT[st][0] * bw; cy = bb[0][1] + AT[st][1] * bh; }
    const lab = `${st} ${sgn(c)}`, tw = lab.length * o.fs * 0.62;
    (bw > tw + 4 && bh > o.fs * 1.4 ? inside : outside).push({ st, c, cx, cy, lab });
  }
  for (const d of inside)
    s += `<text x="${r1(d.cx)}" y="${r1(d.cy + o.fs * 0.36)}" text-anchor="middle" font-size="${o.fs}" font-weight="700" fill="${ink(d.c)}" stroke="${fill(d.c)}" stroke-width="3" paint-order="stroke" stroke-linejoin="round">${d.lab}</text>`;
  if (outside.length) {
    const lx = x0 + w - right + 10;
    outside.sort((a, b) => a.cy - b.cy);
    let last = -1e9;
    for (const d of outside) { d.ly = Math.max(d.cy, last + o.fs * 1.35); last = d.ly; }
    for (const d of outside) {
      s += `<path d="M${r1(d.cx)},${r1(d.cy)}L${r1(lx - 3)},${r1(d.ly)}" stroke="#6b6b6b" stroke-width="1" fill="none"/>`;
      s += `<circle cx="${r1(d.cx)}" cy="${r1(d.cy)}" r="1.8" fill="#6b6b6b"/>`;
      s += `<text x="${r1(lx)}" y="${r1(d.ly + o.fs * 0.36)}" font-size="${o.fs}" font-weight="700" fill="#1b1d21">${d.lab}</text>`;
    }
  }
  return { svg: s, h };
}

function legend(x, y, w, fs) {
  const vals = [...new Set(Object.values(chg).concat([0]))].sort((a, b) => a - b);
  const lo = vals[0], hi = vals[vals.length - 1], steps = [];
  for (let c = lo; c <= hi; c++) steps.push(c);
  const cw = Math.min(44, w / steps.length);
  let s = `<text x="${x}" y="${y}" font-size="${fs * 0.85}" font-weight="600" fill="#595959" letter-spacing="0.06em">SEATS GAINED OR LOST, 2020 TO 2030</text>`;
  steps.forEach((c, i) => {
    s += `<rect x="${r1(x + i * cw)}" y="${y + 8}" width="${r1(cw - 1)}" height="9" fill="${fill(c)}"/>`;
    s += `<text x="${r1(x + i * cw + cw / 2)}" y="${y + 17 + fs * 1.15}" text-anchor="middle" font-size="${fs * 0.9}" fill="#595959">${c ? sgn(c) : "0"}</text>`;
  });
  return { svg: s, h: 17 + fs * 1.6 };
}

function write(file, w, body, h, label) {
  fs.writeFileSync(P(file),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${Math.ceil(h)}" role="img" aria-label="${label}" ${FONT}>` +
    `<rect width="${w}" height="${Math.ceil(h)}" fill="#ffffff"/>${body}</svg>`);
}

// ---- wide: whole country, 960 wide
{
  const W = 960, pad = 16;
  const m = panel(null, W - 2 * pad, pad, pad, { stroke: 1, fs: 14, callout: true, calloutW: 64 });
  const lg = legend(pad, pad + m.h + 30, 400, 14);
  write("seat-change-map.svg", W, m.svg + lg.svg, pad + m.h + 30 + lg.h + pad,
        "Map of projected House seat changes by state, 2020 to 2030");
}
// ---- phones: east over west, 390 wide (scales down cleanly to 320)
{
  const W = 390, px = 14, gap = 22;
  const head = (t, y) => `<text x="${px}" y="${y}" font-size="11" font-weight="600" fill="#595959" letter-spacing="0.06em">${t}</text>`;
  let y = 20, body = head("EAST", y); y += 10;
  const e = panel(EAST, W - 2 * px, px, y, { stroke: 0.8, fs: 12, callout: true, calloutW: 58 });
  body += e.svg; y += e.h + gap;
  body += head("WEST", y); y += 10;
  const wv = panel(WEST, W - 2 * px, px, y, { stroke: 0.8, fs: 12, callout: false });
  body += wv.svg; y += wv.h + 26;
  const lg = legend(px, y, W - 2 * px, 12);
  body += lg.svg; y += lg.h + 12;
  write("seat-change-map-split.svg", W, body, y,
        "Map of projected House seat changes by state, 2020 to 2030, in two panels: eastern states above, western states below");
}
console.log("wrote seat-change-map.svg, seat-change-map-split.svg");
