/* Projected change in House seats, 2020 to 2030: an interactive state map.

   Built on the patterns of jonathancervas.com/maps/redrawn-districts-2026:
   d3 + geoAlbersUsa, Libre Franklin, Post-style zoom chips bottom-right, a
   readout panel, the legend as a band beneath the map rather than over it,
   and phone rules that keep the map readable and the page scrollable.

   Usage:  <div class="sm" data-geo="states.topojson" data-seats="seat-map.json"></div>
           then load d3 7, topojson 3 and this file.                              */
(function () {
  var css = `
  .sm{--paper:#fff;--panel:#f7f7f7;--ink:#2a2a2a;--ink-soft:#595959;--rule:#e9e9e9;
    --zoom-glyph:#6b6b6b;--base:#f1f1ef;--edge:#ffffff;--hi:#2a2a2a;
    --g1:#a8dccd;--g2:#5fb8a2;--g3:#238a74;--g4:#0b5a4c;--g5:#063a31;
    --l1:#fdcf9f;--l2:#f39a52;--l3:#d9691e;--l4:#b4480c;--l5:#7f2f05;
    font-family:"Libre Franklin","Helvetica Neue",Helvetica,Arial,sans-serif;color:var(--ink);
    margin:22px 0;border-top:1px solid var(--rule);border-bottom:1px solid var(--rule)}
  @media (prefers-color-scheme:dark){:root:not([data-theme=light]) .sm{
    --paper:#141414;--panel:#1f1f1f;--ink:#e7e7e7;--ink-soft:#a0a0a0;--rule:#333;
    --zoom-glyph:#a0a0a0;--base:#262626;--edge:#141414;--hi:#e7e7e7;
    --g1:#1f4f45;--g2:#2b7a69;--g3:#3fa58c;--g4:#6fcfb6;--g5:#a8ecd9;
    --l1:#5a3418;--l2:#8a4a1c;--l3:#c0641f;--l4:#ec8a3e;--l5:#ffb27a}}
  :root[data-theme=dark] .sm{
    --paper:#141414;--panel:#1f1f1f;--ink:#e7e7e7;--ink-soft:#a0a0a0;--rule:#333;
    --zoom-glyph:#a0a0a0;--base:#262626;--edge:#141414;--hi:#e7e7e7;
    --g1:#1f4f45;--g2:#2b7a69;--g3:#3fa58c;--g4:#6fcfb6;--g5:#a8ecd9;
    --l1:#5a3418;--l2:#8a4a1c;--l3:#c0641f;--l4:#ec8a3e;--l5:#ffb27a}
  .sm-head{padding:10px 0 8px}
  .sm-head h4{margin:0;font-size:16.5px;line-height:20px;font-weight:700}
  .sm-head p{margin:2px 0 0;font-size:12.25px;line-height:14.7px;color:var(--ink-soft)}
  .sm-wrap{position:relative}
  .sm-stage{position:relative;background:var(--paper);overflow:hidden}
  .sm-stage svg{display:block;width:100%;height:100%;touch-action:pan-y}
  .sm-stage.zoomed svg{touch-action:none}
  .sm path.st{stroke:var(--edge);stroke-width:.8px;vector-effect:non-scaling-stroke;cursor:pointer}
  .sm path.st.on{stroke:var(--hi);stroke-width:2px}
  .sm text.lb{font-size:12.5px;font-weight:700;paint-order:stroke;stroke-width:3px;stroke-linejoin:round;pointer-events:none;text-anchor:middle}
  .sm-zb{position:absolute;right:14px;bottom:14px;display:flex;flex-direction:column;align-items:flex-end;gap:8px;z-index:2}
  .sm-zb button{appearance:none;border:0;padding:0;cursor:pointer;width:34px;height:34px;display:grid;place-items:center;
    background:var(--paper);color:var(--zoom-glyph);box-shadow:0 1px 3px #0000002e}
  .sm-zb button svg{width:16px;height:16px}
  .sm-zb .solo{border-radius:6px}
  .sm-zb .pair{display:flex;flex-direction:column;border-radius:6px;overflow:hidden;box-shadow:0 1px 3px #0000002e}
  .sm-zb .pair button{box-shadow:none}.sm-zb .pair button:first-child{border-bottom:1px solid var(--rule)}
  .sm-zb button:hover{color:var(--ink)}.sm-zb button:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
  .sm-ro{position:absolute;right:14px;top:14px;background:var(--paper);border:1px solid var(--rule);border-radius:3px;
    padding:10px 12px;font-size:14px;min-width:12.5rem;max-width:17rem;box-shadow:0 1px 4px rgba(0,0,0,.08)}
  .sm-ro .rt{font-weight:700;margin-bottom:6px}
  .sm-ro dl{display:grid;grid-template-columns:auto 1fr;gap:3px 8px;margin:0;font-variant-numeric:tabular-nums}
  .sm-ro dt{color:var(--ink-soft)}.sm-ro dd{margin:0;text-align:right}
  .sm-ro .idle{color:var(--ink-soft);font-style:italic}
  .sm-ro .note{margin-top:.4rem;padding-top:.35rem;border-top:1px solid var(--rule);font-size:12.25px;color:var(--ink-soft)}
  .sm-ro .g{color:var(--g4);font-weight:700}.sm-ro .l{color:var(--l4);font-weight:700}
  .sm-legend{border-top:1px solid var(--rule);padding:10px 0 12px;font-size:12.25px;line-height:14.7px}
  .sm-legend .lt{font-size:10.5px;letter-spacing:.06em;font-weight:600;text-transform:uppercase;color:var(--ink-soft);margin-bottom:.4rem}
  .sm-ramp{display:flex;max-width:26rem}.sm-ramp span{flex:1;height:9px}
  .sm-ends{display:flex;max-width:26rem;font-variant-numeric:tabular-nums;color:var(--ink-soft)}.sm-ends span{flex:1;text-align:center}
  .sm-chips{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
  .sm-chips button{appearance:none;font:inherit;font-size:12.5px;font-weight:600;border:1px solid var(--rule);background:var(--paper);
    color:var(--ink);border-radius:4px;padding:5px 8px;min-height:32px;cursor:pointer;display:flex;gap:6px;align-items:center}
  .sm-chips button i{width:10px;height:10px;display:inline-block}
  .sm-chips button[aria-pressed=true]{box-shadow:inset 0 0 0 2px var(--ink)}
  .sm-foot{font-size:11.5px;color:var(--ink-soft);padding:0 0 10px}
  @media (max-width:620px){
    .sm-head h4{font-size:15px}
    .sm-ro{position:static;min-width:0;max-width:none;font-size:13px;padding:8px 0;border:0;border-top:1px solid var(--rule);border-radius:0;box-shadow:none;background:none}
    .sm-ro[data-idle] .rt{font-weight:400;color:var(--ink-soft);margin:0}
    .sm-zb{right:10px;bottom:10px;flex-direction:row}.sm-zb button{width:30px;height:30px}
    .sm-zb .pair{flex-direction:row}.sm-zb .pair button:first-child{border-bottom:0;border-right:1px solid var(--rule)}
  }
  @media (prefers-reduced-motion:reduce){.sm *{transition:none!important}}`;
  var st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  var ICON = {
    fit: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M6.2 2.4 3.6 2.4 3.6 5M9.8 2.4 12.4 2.4 12.4 5M6.2 13.6 3.6 13.6 3.6 11M9.8 13.6 12.4 13.6 12.4 11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    in: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 3.6V12.4M3.6 8H12.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    out: '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.6 8H12.4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>'
  };
  var fmt = d3.format(","), sgn = function (n) { return n > 0 ? "+" + n : n < 0 ? "−" + (-n) : "0"; };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return "&#" + c.charCodeAt(0) + ";"; }); };
  var ord = function (n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };
  var fill = function (c) { return c === 0 ? "var(--base)" : "var(--" + (c > 0 ? "g" : "l") + Math.min(Math.abs(c), 5) + ")"; };
  var ink = function (c) { return Math.abs(c) >= 3 ? "#fff" : "#1b1d21"; };

  document.querySelectorAll(".sm[data-geo]").forEach(function (root) {
    root.innerHTML =
      '<div class="sm-head"><h4>Projected change in House seats, 2020 to 2030</h4><p></p></div>' +
      '<div class="sm-wrap"><div class="sm-stage"><svg role="img" aria-label="Map of projected House seat changes by state"></svg>' +
      '<div class="sm-zb"><button class="solo" data-z="fit" aria-label="Reset zoom" title="Reset zoom">' + ICON.fit + '</button>' +
      '<div class="pair"><button data-z="in" aria-label="Zoom in" title="Zoom in">' + ICON.in + '</button>' +
      '<button data-z="out" aria-label="Zoom out" title="Zoom out">' + ICON.out + '</button></div></div>' +
      '</div><div class="sm-ro" data-idle aria-live="polite"><div class="rt">Tap a state</div><div class="idle">or pick one below</div><dl></dl><div class="note" hidden></div></div></div>' +
      '<div class="sm-legend"><div class="lt">Seats gained or lost</div><div class="sm-ramp"></div><div class="sm-ends"></div><div class="sm-chips"></div></div>' +
      '<div class="sm-foot"></div>';
    var stage = root.querySelector(".sm-stage"), svg = d3.select(stage.querySelector("svg")),
        ro = root.querySelector(".sm-ro"), g = svg.append("g"), gs = g.append("g"), gl = g.append("g");
    var sel = null, data, feats, path, W, H;

    Promise.all([d3.json(root.dataset.geo), d3.json(root.dataset.seats)]).then(function (r) {
      var topo = r[0]; data = {}; r[1].states.forEach(function (s) { data[s.st] = s; });
      var V = r[1].vintage, list = r[1].states, moved = d3.sum(list, function (s) { return Math.max(0, s.long - s.s20); });
      root.querySelector(".sm-head p").textContent = moved + " seats change states. Vintage " + V +
        " Census estimates trended to April 2030, with 2020 overseas counts; equal proportions.";
      root.querySelector(".sm-foot").textContent = "Long-run trend shown; the readout gives the range across three trend methods. Drag or pinch to move once zoomed in.";
      feats = topojson.feature(topo, topo.objects.states).features.filter(function (f) { return data[f.properties.state]; });
      var ch = list.map(function (s) { return s.long - s.s20; }), lo = d3.min(ch), hi = d3.max(ch), steps = d3.range(lo, hi + 1);
      root.querySelector(".sm-ramp").innerHTML = steps.map(function (c) { return '<span style="background:' + fill(c) + '"></span>'; }).join("");
      root.querySelector(".sm-ends").innerHTML = steps.map(function (c) { return "<span>" + sgn(c) + "</span>"; }).join("");
      var chg = list.filter(function (s) { return s.long !== s.s20; }).sort(function (a, b) { return (b.long - b.s20) - (a.long - a.s20) || d3.ascending(a.name, b.name); });
      root.querySelector(".sm-chips").innerHTML = chg.map(function (s) {
        var c = s.long - s.s20;
        return '<button data-st="' + esc(s.st) + '" aria-pressed="false"><i style="background:' + fill(c) + '"></i>' + esc(s.st) + " " + sgn(c) + "</button>";
      }).join("");
      root.querySelectorAll(".sm-chips button").forEach(function (b) {
        b.addEventListener("click", function () { pick(b.dataset.st === sel ? null : b.dataset.st, true); });
      });
      draw(); new ResizeObserver(draw).observe(stage);
    }).catch(function (e) { stage.textContent = "Map failed to load: " + e.message; });

    var zoom = d3.zoom().scaleExtent([1, 10])
      .filter(function (e) { return e.type === "wheel" ? (e.ctrlKey || e.metaKey) : !e.button; })
      .on("zoom", function (e) {
        g.attr("transform", e.transform);
        gl.selectAll("text").style("font-size", 12.5 / e.transform.k + "px").style("stroke-width", 3 / e.transform.k + "px")
          .attr("display", function (d) { return d.area * e.transform.k * e.transform.k > 1400 ? null : "none"; });
        stage.classList.toggle("zoomed", e.transform.k > 1.01);
      });
    svg.call(zoom).on("dblclick.zoom", null);

    function draw() {
      W = stage.clientWidth; if (!W) return;
      var fc = { type: "FeatureCollection", features: feats },
          proj = d3.geoAlbersUsa().fitWidth(W - 16, fc), bb = d3.geoPath(proj).bounds(fc);
      H = Math.ceil(bb[1][1] - bb[0][1]) + 16;
      proj.translate([proj.translate()[0] + 8 - bb[0][0], proj.translate()[1] + 8 - bb[0][1]]);
      stage.style.height = H + "px"; svg.attr("viewBox", "0 0 " + W + " " + H);
      path = d3.geoPath(proj);
      zoom.extent([[0, 0], [W, H]]).translateExtent([[0, 0], [W, H]]);
      gs.selectAll("path").data(feats, function (f) { return f.properties.state; }).join("path")
        .attr("class", "st").attr("d", path)
        .attr("fill", function (f) { var s = data[f.properties.state]; return fill(s.long - s.s20); })
        .classed("on", function (f) { return f.properties.state === sel; })
        .on("mouseenter", function (e, f) { if (!sel && e.pointerType !== "touch") show(f.properties.state); })
        .on("mouseleave", function () { if (!sel) show(null); })
        .on("click", function (e, f) { var s = f.properties.state; pick(s === sel ? null : s, true); });
      var lab = feats.filter(function (f) { var s = data[f.properties.state]; return s.long !== s.s20; })
        .map(function (f) { var s = data[f.properties.state]; var xy = path.centroid(f); if (s.st === "FL") xy = [xy[0] + W * 0.012, xy[1] + W * 0.012];
          return { st: s.st, c: s.long - s.s20, xy: xy, area: path.area(f) }; });
      gl.selectAll("text").data(lab, function (d) { return d.st; }).join("text").attr("class", "lb")
        .attr("x", function (d) { return d.xy[0]; }).attr("y", function (d) { return d.xy[1] + 4; })
        .attr("fill", function (d) { return ink(d.c); })
        .attr("stroke", function (d) { return Math.abs(d.c) >= 3 ? "#0003" : "#fff9"; })
        .text(function (d) { return d.st + " " + sgn(d.c); });
      svg.call(zoom.transform, d3.zoomIdentity);
      if (sel) pick(sel, false);
    }

    function pick(s, animate) {
      sel = s;
      gs.selectAll("path").classed("on", function (f) { return f.properties.state === sel; })
        .filter(function (f) { return f.properties.state === sel; }).raise();
      root.querySelectorAll(".sm-chips button").forEach(function (b) { b.setAttribute("aria-pressed", b.dataset.st === sel); });
      show(s);
      var t = d3.zoomIdentity;
      if (s) {
        var f = feats.find(function (f) { return f.properties.state === s; }), b = path.bounds(f),
            k = Math.min(10, 0.55 / Math.max((b[1][0] - b[0][0]) / W, (b[1][1] - b[0][1]) / H));
        k = Math.max(1, k);
        t = d3.zoomIdentity.translate(W / 2, H / 2).scale(k).translate(-(b[0][0] + b[1][0]) / 2, -(b[0][1] + b[1][1]) / 2);
      }
      var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      (animate && !reduce ? svg.transition().duration(650) : svg).call(zoom.transform, t);
    }

    function show(s) {
      var dl = ro.querySelector("dl"), note = ro.querySelector(".note");
      if (!s) { ro.setAttribute("data-idle", ""); ro.querySelector(".rt").textContent = "Tap a state";
        ro.querySelector(".idle").hidden = false; dl.innerHTML = ""; note.hidden = true; return; }
      var d = data[s], c = d.long - d.s20, lo = Math.min(d.long, d.short, d.geom), hi = Math.max(d.long, d.short, d.geom);
      ro.removeAttribute("data-idle"); ro.querySelector(".rt").textContent = d.name; ro.querySelector(".idle").hidden = true;
      dl.innerHTML =
        "<dt>2020 apportionment</dt><dd>" + d.s20 + "</dd>" +
        "<dt>2030 projected</dt><dd>" + d.long + ' <span class="' + (c > 0 ? "g" : c < 0 ? "l" : "") + '">(' + sgn(c) + ")</span></dd>" +
        "<dt>Range, three methods</dt><dd>" + (lo === hi ? lo : lo + "–" + hi) + "</dd>" +
        "<dt>If apportioned now</dt><dd>" + d.now + "</dd>" +
        "<dt>Growth since 2020</dt><dd>" + (d.est >= d.b20 ? "+" : "−") + Math.abs(100 * (d.est / d.b20 - 1)).toFixed(1) + "%</dd>";
      var m = [];
      if (d.lose != null && d.lose < 250000) m.push("Keeps its " + ord(d.long) + " seat by about " + fmt(Math.round(d.lose / 1000) * 1000) + " people.");
      if (d.gain < 250000) m.push("About " + fmt(Math.round(d.gain / 1000) * 1000) + " more people would give it a " + ord(d.long + 1) + " seat.");
      note.textContent = m.join(" "); note.hidden = !m.length;
    }

    root.querySelectorAll(".sm-zb button").forEach(function (b) {
      b.addEventListener("click", function () {
        var z = b.dataset.z;
        if (z === "fit") pick(null, true);
        else svg.transition().duration(300).call(zoom.scaleBy, z === "in" ? 1.6 : 1 / 1.6);
      });
    });
  });
})();
