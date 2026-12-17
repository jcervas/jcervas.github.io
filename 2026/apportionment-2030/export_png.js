// PNG copies of every figure, for places that take images but not SVG or
// screen-size switching (Medium). Written to png/ at 2x for sharp screens.
// Usage: node export_png.js   (run by make_figures.py)
const { chromium } = require("playwright"), fs = require("fs"), path = require("path");
const FIGS = ["seat-cartogram", "seat-cartogram-split", "seat-cartogram-1960", "seat-cartogram-1960-split", "seats-by-region", "vintage-change", "seat-cartogram-1960-2030", "seat-cartogram-1960-2030-split"];
(async () => {
  const out = path.join(__dirname, "png"); fs.mkdirSync(out, { recursive: true });
  const b = await chromium.launch();
  for (const f of FIGS) {
    const svg = fs.readFileSync(path.join(__dirname, f + ".svg"), "utf8");
    const vb = svg.match(/viewBox="([\d.\s-]+)"/)[1].trim().split(/\s+/).map(Number);
    const w = Math.round(vb[2]), h = Math.round(vb[3]);
    const p = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: f.endsWith("split") ? 3 : 2 });
    await p.setContent(`<html><body style="margin:0;background:#fff">${svg.replace(/style="width:100%;height:auto"/, `style="width:${w}px;height:${h}px;display:block"`)}</body></html>`);
    await p.screenshot({ path: path.join(out, f + ".png") });
    await p.close();
    console.log(`png/${f}.png`);
  }
  await b.close();
})();
