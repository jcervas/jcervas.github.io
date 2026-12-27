/* Population estimates dashboard. Data files are built by build_population.py.
   A series is [April 2020 base, July 2020, July 2021, ... July <vintage>]. */
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var US, counties = {};                      // counties[ST] = loaded state file
  var S = { place: 'us', v: null, m: 'mid', map: 'est' };
  var sort = { k: 'pop', dir: -1 };
  var seq = 0;

  // ---------- projections ----------
  var END = 10;                               // April 1, 2030, in years since April 1, 2020
  // back: how many years before the latest July 1 estimate the method reaches.
  var METHODS = {
    mid: { n: 'Middle of all methods', g: 'Middle' },
    wls: { n: 'Weighted trend', g: 'Trend lines' },
    ols: { n: 'Linear trend, equal weights', g: 'Trend lines' },
    avg: { n: 'Average change since 2020', g: 'Average yearly change' },
    y5: { n: 'Average change, last 5 years', g: 'Average yearly change', back: 5 },
    y3: { n: 'Average change, last 3 years', g: 'Average yearly change', back: 3 },
    y1: { n: 'Latest year\u2019s change', g: 'Average yearly change', back: 1 },
    geo: { n: 'Constant growth rate since 2020', g: 'Growth rate' }
  };
  var ALL = Object.keys(METHODS);
  function lower(m) { return METHODS[m].n.charAt(0).toLowerCase() + METHODS[m].n.slice(1); }
  // A 5-year average needs a July estimate from 5 years earlier, so early vintages lack some methods.
  function can(v, m) { return v - (METHODS[m].back || 0) >= 2020; }
  function useM(v) { return can(v, S.m) ? S.m : 'mid'; }
  function methodsFor(v) { return ALL.filter(function (m) { return can(v, m); }); }
  // The median of the other methods this vintage allows (the average of the middle two when their number is even).
  function middle(y) {
    var a = methodsFor(y.length + 2018).filter(function (m) { return m !== 'mid'; })
      .map(function (m) { return project(y, m); }).sort(function (p, q) { return p - q; });
    var h = a.length >> 1;
    return a.length % 2 ? a[h] : (a[h - 1] + a[h]) / 2;
  }
  function times(y) { return y.map(function (_, i) { return i ? i - 1 + 0.25 : 0; }); }

  function project(y, m) {                    // population on April 1, 2030
    if (m === 'mid') return middle(y);
    var t = times(y), n = y.length - 1, W = 0, tm = 0, ym = 0, a = 0, b = 0, i, w;
    var k = METHODS[m].back, left = END - t[n];
    if (k) return Math.max(0, y[n] + (y[n] - y[n - k]) / k * left);
    if (m === 'avg') return Math.max(0, y[n] + (y[n] - y[0]) / t[n] * left);
    if (m === 'geo') return y[n] * Math.pow(y[n] / y[0], left / t[n]);
    var wt = function (i) { return m === 'wls' ? i + 1 : 1; };
    for (i = 0; i <= n; i++) { w = wt(i); W += w; tm += w * t[i]; ym += w * y[i]; }
    tm /= W; ym /= W;
    for (i = 0; i <= n; i++) { w = wt(i); a += w * (t[i] - tm) * (y[i] - ym); b += w * (t[i] - tm) * (t[i] - tm); }
    return Math.max(0, ym + a / b * (END - tm));
  }
  // Path from the latest estimate to April 2030: [[t, population], ...]
  function path(y, m) {
    var t0 = times(y)[y.length - 1], p0 = y[y.length - 1], p1 = project(y, m), pts = [[t0, p0]], t;
    for (t = t0 + 1; t < END; t++) {
      var f = (t - t0) / (END - t0);
      pts.push([t, m === 'geo' ? p0 * Math.pow(p1 / p0, f) : p0 + (p1 - p0) * f]);
    }
    pts.push([END, p1]);
    return pts;
  }

  // ---------- formatting ----------
  var MINUS = '\u2212';
  function num(x) { return Math.round(x).toLocaleString('en-US'); }
  function sgn(x) { var r = Math.round(x); return (r > 0 ? '+' : r < 0 ? MINUS : '') + Math.abs(r).toLocaleString('en-US'); }
  function pct(x) { var s = Math.abs(x).toFixed(1); return (s === '0.0' ? '' : x > 0 ? '+' : MINUS) + s + '%'; }
  function dateName(t) { return t === 0 ? 'April 1, 2020' : t === END ? 'April 1, 2030' : 'July 1, ' + (2020 + t - 0.25); }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function sv(tag, at, text) {
    var e = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (var k in at) e.setAttribute(k, at[k]);
    if (text != null) e.textContent = text;
    return e;
  }

  // ---------- places ----------
  function stateOf(id) { return US.states.find(function (s) { return s.id === id.slice(0, 2); }); }
  function place() {
    if (S.place === 'us') return { id: 'us', n: 'United States', v: US.us, c: US.usc };
    var s = stateOf(S.place);
    if (S.place.length === 2) return s;
    var c = counties[s.id].counties.find(function (c) { return c.id === S.place; });
    return { id: c.id, n: c.n + ', ' + s.n, v: c.v, c: c.c };
  }
  function vints(p) { return Object.keys(p.v).map(Number).sort(); }
  function useV(p) {                          // the chosen vintage, or the nearest one this place has
    var vs = vints(p);
    return vs.indexOf(S.v) >= 0 ? S.v : S.v > vs[vs.length - 1] ? vs[vs.length - 1] : vs[0];
  }
  // What the map and the list show: states, or the counties of the selected state.
  function group() {
    if (S.place === 'us') return { items: US.states, w: US.w, h: US.h, v: S.v, name: 'state' };
    var s = stateOf(S.place), f = counties[s.id];
    return { items: f.counties, w: f.w, h: f.h, v: useV(f.counties[0]), name: 'county', state: s };
  }
  function unit(g, many) {
    if (g.name === 'state') return many ? 'states' : 'State';
    var u = { '02': ['Borough', 'boroughs and census areas'], '09': ['Planning region', 'planning regions'],
              '11': ['District', 'district'], '22': ['Parish', 'parishes'] }[g.state.id] || ['County', 'counties'];
    return u[many ? 1 : 0];
  }

  // ---------- rendering ----------
  function render() {
    var p = place(), v = useV(p), y = p.v[v], n = y.length - 1, g = group();
    controls(p, v);
    $('place').textContent = p.n;
    $('up').textContent = '';
    if (S.place !== 'us') {
      var up = S.place.length === 5 ? stateOf(S.place) : { id: 'us', n: 'United States' };
      var b = el('button', 'link', '\u2190 ' + up.n);
      b.type = 'button';
      b.onclick = function () { go({ place: up.id }); };
      $('up').appendChild(b);
    }
    stats(y, v, n);
    drawMap(g);
    drawChart(p, v);
    drawParts(p, v);
    drawMethods(y, v, n);
    drawTable(p, v);
    drawList(g);
  }

  function options(sel, list, val) {
    sel.textContent = '';
    list.forEach(function (o) {
      var e = el('option', '', o[1]);
      e.value = o[0]; e.disabled = !!o[2];
      sel.appendChild(e);
    });
    sel.value = val;
  }
  function controls(p, v) {
    options($('state'), [['us', 'United States']].concat(US.states.map(function (s) { return [s.id, s.n]; })),
      S.place === 'us' ? 'us' : S.place.slice(0, 2));
    var c = $('county');
    if (S.place === 'us') { options(c, [['', 'Choose a state first']], ''); c.disabled = true; }
    else {
      var st = S.place.slice(0, 2), g = group();
      options(c, [[st, 'All of ' + g.state.n]].concat(g.items.map(function (x) { return [x.id, x.n]; })), S.place);
      c.disabled = false;
    }
    var vs = vints(p);
    options($('vintage'), US.stateVintages.slice().reverse().map(function (x) {
      var has = vs.indexOf(x) >= 0;
      return [x, 'Vintage ' + x + (has ? '' : ' (not available here)'), !has];
    }), v);
    var ms = $('method'), grp;
    ms.textContent = '';
    ALL.forEach(function (m) {
      if (!grp || grp.label !== METHODS[m].g) { grp = el('optgroup'); grp.label = METHODS[m].g; ms.appendChild(grp); }
      var o = el('option', '', METHODS[m].n + (can(v, m) ? '' : ' (needs a later vintage)'));
      o.value = m; o.disabled = !can(v, m);
      grp.appendChild(o);
    });
    ms.value = useM(v);
    document.querySelectorAll('#measure button').forEach(function (b) { b.setAttribute('aria-pressed', b.dataset.m === S.map); });
  }

  function stats(y, v, n) {
    var all = methodsFor(v).map(function (m) { return project(y, m); });
    var pr = project(y, useM(v)), lo = Math.min.apply(0, all), hi = Math.max.apply(0, all);
    var box = $('stats');
    box.textContent = '';
    [['July 1, ' + v + ' estimate', num(y[n]), 'Vintage ' + v],
     ['Change since April 2020', sgn(y[n] - y[0]), pct((y[n] / y[0] - 1) * 100)],
     ['Change in the latest year', sgn(y[n] - y[n - 1]), pct((y[n] / y[n - 1] - 1) * 100) + ' from July ' + (v - 1)],
     ['Projected for April 1, 2030', num(pr), 'All methods: ' + num(lo) + ' to ' + num(hi)]
    ].forEach(function (r) {
      var d = el('div'), dd = el('dd', '', r[1]);
      d.appendChild(el('dt', '', r[0]));
      dd.appendChild(el('small', '', r[2]));
      d.appendChild(dd);
      box.appendChild(d);
    });
  }

  // ---------- map ----------
  var CUTS = [-10, -5, -2, 0, 2, 5, 10];
  var FILLS = ['--n4', '--n3', '--n2', '--n1', '--p1', '--p2', '--p3', '--p4'];
  var KEYS = [MINUS + '10%', MINUS + '5', MINUS + '2', '0', '+2', '+5', '+10%'];
  function change(y) { return ((S.map === 'proj' ? project(y, useM(y.length + 2018)) : y[y.length - 1]) / y[0] - 1) * 100; }
  function bin(x) { var i = 0; while (i < CUTS.length && x >= CUTS[i]) i++; return i; }

  function drawMap(g) {
    $('map-title').textContent = g.state ? g.state.n + ' by ' + unit(g).toLowerCase() : 'Change by state';
    var lag = g.state && g.v !== S.v ? ' Vintage ' + S.v + ' has no estimates for these areas, so this map uses Vintage ' + g.v + '.' : '';
    $('map-sub').textContent = 'Percent change from April 2020 to ' +
      (S.map === 'proj' ? 'April 2030, projected' : 'July ' + g.v) + ', Vintage ' + g.v + '.' + lag +
      ' Select a ' + (g.state ? unit(g).toLowerCase() : 'state') + ' for detail.';
    var svg = sv('svg', { viewBox: '0 0 ' + g.w + ' ' + g.h, role: 'img', 'aria-label': 'Map of population change. The menus and tables hold the same information.' });
    svg.style.maxHeight = '430px';
    var sel;
    g.items.forEach(function (it) {
      var y = it.v[g.v];
      var e = sv('path', { d: it.d, 'fill-rule': 'evenodd' });
      e.style.fill = 'var(' + (y ? FILLS[bin(change(y))] : '--none') + ')';
      e.addEventListener('pointermove', function (ev) {
        tip(ev.pageX, ev.pageY, it.n, y ? [
          ['July ' + g.v, num(y[y.length - 1])],
          ['Since April 2020', pct((y[y.length - 1] / y[0] - 1) * 100)],
          ['April 2030 (projected)', num(project(y, useM(g.v)))]] : [['No Vintage ' + g.v + ' estimate', '']]);
      });
      e.addEventListener('pointerleave', hideTip);
      e.addEventListener('click', function () { hideTip(); go({ place: it.id }); });
      if (it.id === S.place) { e.setAttribute('class', 'sel'); sel = e; } else svg.appendChild(e);
    });
    if (sel) svg.appendChild(sel);            // on top, so its outline is not covered
    $('map').replaceChildren(svg);
    var key = $('key');
    key.textContent = '';
    FILLS.forEach(function (f, i) {
      var s = el('span'), c = el('i');
      c.style.background = 'var(' + f + ')';
      s.appendChild(c);
      s.appendChild(document.createTextNode(i === 0 ? 'below ' + KEYS[0] : i === 7 ? KEYS[6] + ' or more' : KEYS[i - 1] + ' to ' + KEYS[i]));
      key.appendChild(s);
    });
  }

  // ---------- tooltip ----------
  var tipEl = el('div', 'tip');
  function tip(x, y, title, rows) {
    tipEl.textContent = '';
    tipEl.appendChild(el('b', '', title));
    rows.forEach(function (r) {
      var d = el('div', r[2] ? 'on' : '');
      d.appendChild(el('span', '', r[0]));
      d.appendChild(el('span', '', r[1]));
      tipEl.appendChild(d);
    });
    tipEl.hidden = false;
    var w = tipEl.offsetWidth, h = tipEl.offsetHeight, left = x + 14;
    if (left + w > document.documentElement.clientWidth - 6) left = Math.max(6, x - w - 14);
    tipEl.style.left = left + 'px';
    tipEl.style.top = Math.max(window.scrollY + 6, y - h - 12) + 'px';
  }
  function hideTip() { tipEl.hidden = true; }

  // ---------- chart ----------
  function ticks(lo, hi) {
    var raw = (hi - lo) / 4, p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p;
    var st = Math.max(1, (f < 1.5 ? 1 : f < 3.5 ? 2 : f < 7.5 ? 5 : 10) * p), a = [], i;
    for (i = Math.ceil(lo / st); i * st <= hi; i++) a.push(i * st);
    return { step: st, list: a };
  }
  function axisLabel(x, step) {
    if (x >= 1e6) return (x / 1e6).toFixed(Math.max(0, Math.min(3, Math.ceil(-Math.log10(step / 1e6) - 1e-9)))) + 'M';
    return x.toLocaleString('en-US');
  }
  function drawChart(p, v) {
    var box = $('chart'), W = Math.max(280, box.clientWidth), H = Math.min(400, Math.max(300, W * 0.72));
    var M = useM(v), vs = vints(p), last = vs[vs.length - 1];
    $('chart-sub').textContent = 'Resident population, ' + p.n + '. The vertical axis does not start at zero.';

    var lk = $('lkey');
    lk.textContent = '';
    var items = [['s', 'Vintage ' + v], ['o', 'Other vintages'], ['s proj', 'Projection: ' + lower(M)], ['band', 'Range of methods']];
    items.forEach(function (k) {
      var s = el('span'), i = sv('svg', { viewBox: '0 0 24 10', 'aria-hidden': 'true' });
      if (k[0] === 'band') i.appendChild(sv('rect', { width: 24, height: 10, style: 'fill:var(--band)' }));
      else {
        var c = k[0][0] === 's' ? 'var(--red)' : 'var(--other)';
        i.appendChild(sv('line', { x1: 0, x2: 24, y1: 5, y2: 5, style: 'stroke:' + c + ';stroke-width:' + (k[0] === 'o' ? 1.5 : 2.5) + (k[0] === 's proj' ? ';stroke-dasharray:5 4' : '') }));
      }
      i.style.display = 'inline-block';
      s.appendChild(i); s.appendChild(document.createTextNode(k[1]));
      lk.appendChild(s);
    });

    var y = p.v[v], paths = {}, vals = [];
    vs.forEach(function (x) { vals = vals.concat(p.v[x]); });
    methodsFor(v).forEach(function (m) { paths[m] = path(y, m); vals.push(paths[m][paths[m].length - 1][1]); });
    var lo = Math.min.apply(0, vals), hi = Math.max.apply(0, vals), pad = Math.max((hi - lo) * 0.1, 2);
    lo = Math.max(0, lo - pad); hi += pad;
    var tk = ticks(lo, hi), labels = tk.list.map(function (t) { return axisLabel(t, tk.step); });
    var L = 14 + 7.2 * Math.max.apply(0, labels.map(function (s) { return s.length; })), R = 26, T = 14, B = 28;
    var X = function (t) { return L + t / END * (W - L - R); };
    var Y = function (q) { return T + (hi - q) / (hi - lo) * (H - T - B); };
    var line = function (pts) { return 'M' + pts.map(function (q) { return X(q[0]).toFixed(1) + ',' + Y(q[1]).toFixed(1); }).join('L'); };
    var ser = function (x) { var t = times(p.v[x]); return p.v[x].map(function (q, i) { return [t[i], q]; }); };

    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Line chart of population by vintage for ' + p.n + '. The table below holds the same numbers.' });
    tk.list.forEach(function (t, i) {
      svg.appendChild(sv('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), 'class': 'grid' }));
      svg.appendChild(sv('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end' }, labels[i]));
    });
    // Year labels sit at July 1, except the 2030 census at April 1.
    var every = W < 420 ? 2 : 1;
    for (var yr = 2020; yr <= 2030; yr += every)
      svg.appendChild(sv('text', { x: X(yr === 2030 ? END : yr - 2020 + 0.25), y: H - 8, 'text-anchor': 'middle' }, yr));

    var ts = paths.wls.map(function (q) { return q[0]; });
    var edge = function (fn) { return ts.map(function (t, i) { return [t, fn.apply(0, Object.keys(paths).map(function (m) { return paths[m][i][1]; }))]; }); };
    svg.appendChild(sv('path', { d: line(edge(Math.max)) + 'L' + line(edge(Math.min).reverse()).slice(1) + 'Z', style: 'fill:var(--band)' }));
    vs.forEach(function (x) { if (x !== v) svg.appendChild(sv('path', { d: line(ser(x)), 'class': 'o' })); });
    svg.appendChild(sv('path', { d: line(paths[M]), 'class': 's proj' }));
    svg.appendChild(sv('path', { d: line(ser(v)), 'class': 's' }));
    ser(v).forEach(function (q) { svg.appendChild(sv('circle', { cx: X(q[0]), cy: Y(q[1]), r: 4.5, 'class': 'dot' })); });
    // Name each other vintage where it ends, on the side away from the selected line.
    vs.forEach(function (x) {
      if (x === v) return;
      var e = ser(x).pop(), i = p.v[x].length - 1, ref = y[Math.min(i, y.length - 1)];
      svg.appendChild(sv('circle', { cx: X(e[0]), cy: Y(e[1]), r: 2.5, style: 'fill:var(--other)' }));
      svg.appendChild(sv('text', { x: X(e[0]), y: Y(e[1]) + (e[1] > ref ? -10 : 19), 'text-anchor': 'middle', 'class': 'halo' }, '\u2019' + String(x).slice(2)));
    });
    var e = paths[M][paths[M].length - 1];
    svg.appendChild(sv('circle', { cx: X(e[0]), cy: Y(e[1]), r: 4.5, 'class': 'dot open' }));
    svg.appendChild(sv('text', { x: X(e[0]) + 14, y: Y(e[1]) + (e[1] >= y[y.length - 1] ? -13 : 24), 'text-anchor': 'end', 'class': 'main halo' }, num(e[1])));

    // Crosshair: one readout for every vintage at the nearest date.
    var stops = times(p.v[last]);
    paths[M].forEach(function (q) { if (stops.indexOf(q[0]) < 0) stops.push(q[0]); });
    var cross = sv('line', { y1: T, y2: H - B, 'class': 'cross', visibility: 'hidden' });
    svg.appendChild(cross);
    var hit = sv('rect', { x: 0, y: 0, width: W, height: H, fill: 'transparent' });
    var show = function (ev) {
      var r = svg.getBoundingClientRect(), mx = (ev.clientX - r.left) / r.width * W, best = stops[0];
      stops.forEach(function (t) { if (Math.abs(X(t) - mx) < Math.abs(X(best) - mx)) best = t; });
      cross.setAttribute('x1', X(best)); cross.setAttribute('x2', X(best)); cross.setAttribute('visibility', 'visible');
      var rows = [];
      vs.slice().reverse().forEach(function (x) {
        var i = times(p.v[x]).indexOf(best);
        if (i >= 0) rows.push(['Vintage ' + x, num(p.v[x][i]), x === v]);
      });
      paths[M].slice(1).forEach(function (q) { if (q[0] === best) rows.unshift(['Projected from Vintage ' + v, num(q[1]), true]); });
      tip(ev.pageX, ev.pageY, dateName(best), rows);
    };
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', function () { cross.setAttribute('visibility', 'hidden'); hideTip(); });
    svg.appendChild(hit);
    box.replaceChildren(svg);
  }

  // ---------- births, deaths, and migration ----------
  var PARTS = [{ k: 'b', n: 'Births', c: '--births' }, { k: 'd', n: 'Deaths', c: '--deaths' },
               { k: 'i', n: 'Net international migration', c: '--intl' }, { k: 'm', n: 'Net domestic migration', c: '--dom' }];
  // Moves between states cancel out nationally, so the U.S. has no domestic migration.
  function partsFor(p) { return p.id === 'us' ? PARTS.slice(0, 3) : PARTS; }
  // One row per period: April-June 2020, then each year ending July 1. Deaths are negative, so a row adds up.
  function partRows(p, v) {
    var c = p.c[v], y = p.v[v];
    return c[0].map(function (b, i) {
      var r = { yr: 2020 + i, b: b, d: -c[1][i], i: c[2][i], m: c[3][i], net: y[i + 1] - y[i], cum: y[i + 1] - y[0] };
      r.nat = r.b + r.d;
      r.res = r.net - r.nat - r.i - r.m;
      return r;
    });
  }
  function period(yr) { return yr === 2020 ? 'April 1 to July 1, 2020' : 'July ' + (yr - 1) + ' to July ' + yr; }
  function short(x, step) { return x === 0 ? '0' : (x < 0 ? MINUS : '') + axisLabel(Math.abs(x), step); }

  function drawPartsChart(p, v) {
    var box = $('parts-chart'), W = Math.max(280, box.clientWidth), H = W < 500 ? 300 : 340, ps = partsFor(p);
    var rows = partRows(p, v).slice(1);       // the first period is only three months long
    var up = rows.map(function (r) { return ps.reduce(function (a, q) { return a + Math.max(0, r[q.k]); }, 0); });
    var dn = rows.map(function (r) { return ps.reduce(function (a, q) { return a + Math.min(0, r[q.k]); }, 0); });
    var hi = Math.max.apply(0, up.concat(1)), lo = Math.min.apply(0, dn.concat(-1)), tk = ticks(lo, hi);
    var labels = tk.list.map(function (t) { return short(t, tk.step); });
    var L = 14 + 7.2 * Math.max.apply(0, labels.map(function (s) { return s.length; })), R = 6, T = 26, B = 28;
    var Y = function (q) { return T + (hi - q) / (hi - lo) * (H - T - B); };
    var slot = (W - L - R) / rows.length, bw = Math.min(64, slot * 0.62);
    var svg = sv('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Stacked bars of births, deaths, and migration by year for ' + p.n + '. The table below holds the same numbers.' });
    tk.list.forEach(function (t, i) {
      svg.appendChild(sv('line', { x1: L, x2: W - R, y1: Y(t), y2: Y(t), 'class': 'grid' }));
      svg.appendChild(sv('text', { x: L - 8, y: Y(t) + 4, 'text-anchor': 'end' }, labels[i]));
    });
    rows.forEach(function (r, j) {
      var cx = L + slot * (j + 0.5), a = 0, b = 0;
      ps.forEach(function (q) {
        var x = r[q.k], from = x < 0 ? b : a, to = from + x;
        if (x < 0) b = to; else a = to;
        var h = Math.abs(Y(to) - Y(from));
        // the background-colored edge leaves a gap between segments
        if (h > 0.3) svg.appendChild(sv('rect', { x: cx - bw / 2, width: bw, y: Math.min(Y(to), Y(from)), height: h, style: 'fill:var(' + q.c + ')', 'class': h > 4 ? 'part' : '' }));
      });
      svg.appendChild(sv('line', { x1: cx - bw / 2 - 5, x2: cx + bw / 2 + 5, y1: Y(r.net), y2: Y(r.net), 'class': 'net-edge' }));
      svg.appendChild(sv('line', { x1: cx - bw / 2 - 5, x2: cx + bw / 2 + 5, y1: Y(r.net), y2: Y(r.net), 'class': 'net' }));
      svg.appendChild(sv('text', { x: cx, y: Y(up[j]) - 8, 'text-anchor': 'middle', 'class': 'main halo' },
        Math.abs(r.net) >= 1e6 ? (r.net > 0 ? '+' : MINUS) + (Math.abs(r.net) / 1e6).toFixed(2) + 'M' : sgn(r.net)));
      svg.appendChild(sv('text', { x: cx, y: H - 8, 'text-anchor': 'middle' }, r.yr));
      var hit = sv('rect', { x: L + slot * j, y: 0, width: slot, height: H, fill: 'transparent' });
      var show = function (ev) {
        tip(ev.pageX, ev.pageY, period(r.yr), ps.map(function (q) { return [q.n, sgn(r[q.k])]; })
          .concat(r.res ? [['Residual', sgn(r.res)]] : [], [['Total change', sgn(r.net), true]]));
      };
      hit.addEventListener('pointermove', show);
      hit.addEventListener('pointerdown', show);
      hit.addEventListener('pointerleave', hideTip);
      svg.appendChild(hit);
    });
    svg.appendChild(sv('line', { x1: L, x2: W - R, y1: Y(0), y2: Y(0), 'class': 'zero' }));
    box.replaceChildren(svg);
  }

  function partCols(p) {
    return [['b', 'Births'], ['d', 'Deaths'], ['nat', 'Natural change'], ['i', 'Net international migration']]
      .concat(p.id === 'us' ? [] : [['m', 'Net domestic migration'], ['res', 'Residual']], [['net', 'Total change'], ['cum', 'Cumulative change since April 2020']]);
  }
  function drawParts(p, v) {
    $('parts-sub').textContent = p.n + ', Vintage ' + v + '. Each bar covers the 12 months ending July 1 of the year shown. ' +
      'Gains stack above zero and losses below; the crossbar and the number on top give the total change.' +
      (p.id === 'us' ? ' Moves within the country cancel out nationally; pick a state to see domestic migration.' : '');
    var lk = $('parts-key');
    lk.textContent = '';
    partsFor(p).concat({ n: 'Total change' }).forEach(function (q) {
      var s = el('span'), i = sv('svg', { viewBox: '0 0 24 10', 'aria-hidden': 'true' });
      i.appendChild(q.c ? sv('rect', { x: 6, width: 12, height: 10, style: 'fill:var(' + q.c + ')' })
        : sv('line', { x1: 0, x2: 24, y1: 5, y2: 5, style: 'stroke:var(--ink);stroke-width:2.5' }));
      i.style.display = 'inline-block';
      s.appendChild(i); s.appendChild(document.createTextNode(q.n));
      lk.appendChild(s);
    });
    drawPartsChart(p, v);
    var rows = partRows(p, v), cols = partCols(p), sum = {};
    cols.forEach(function (c) { sum[c[0]] = rows.reduce(function (a, r) { return a + r[c[0]]; }, 0); });
    sum.cum = null;                           // the total row already is the cumulative change
    var cells = function (name, r) {
      return [{ text: name }].concat(cols.map(function (c) { return { text: r[c[0]] == null ? '' : r[c[0]] ? sgn(r[c[0]]) : '0', on: c[0] === 'net' }; }));
    };
    table([{ text: 'Period' }].concat(cols.map(function (c) { return { text: c[1], on: c[0] === 'net' }; })),
      rows.map(function (r) { return { cells: cells(period(r.yr), r) }; })
        .concat({ cls: 'here first', cells: cells('April 2020 to July ' + v, sum) }), $('parts-table'));
  }

  // ---------- tables ----------
  function table(head, body, box) {           // head: [{text, on, node}], body: [{cls, cells: [{text, on}]}]
    var t = el('table'), h = t.createTHead().insertRow(), b = t.createTBody();
    head.forEach(function (c) {
      var th = el('th', c.on ? 'on' : '', c.node ? null : c.text);
      th.scope = 'col';
      if (c.sort) th.setAttribute('aria-sort', c.sort);
      if (c.node) th.appendChild(c.node);
      h.appendChild(th);
    });
    body.forEach(function (r) {
      var tr = b.insertRow();
      if (r.cls) tr.className = r.cls;
      r.cells.forEach(function (c) {
        var td = el('td', c.on ? 'on' : '', c.node ? null : c.text);
        if (c.node) td.appendChild(c.node);
        tr.appendChild(td);
      });
    });
    var kept = [box.scrollLeft, box.scrollTop];
    box.replaceChildren(t);
    box.scrollLeft = kept[0]; box.scrollTop = kept[1];
  }

  function drawMethods(y, v, n) {
    $('methods-sub').textContent = 'Population on April 1, 2030, projected from Vintage ' + v + '. Select a method to use it across the page.' +
      (can(v, S.m) ? '' : ' \u201c' + METHODS[S.m].n + '\u201d needs more years than Vintage ' + v + ' has, so the page is using the middle of the methods it does have.');
    table([{ text: 'Method' }, { text: 'April 1, 2030' }, { text: 'Change per year from now' }, { text: '% change, 2020\u20132030' }],
      ALL.map(function (m) {
        if (!can(v, m)) return { cells: [{ text: METHODS[m].n }, { text: 'Needs a later vintage' }, { text: '' }, { text: '' }] };
        var b = el('button', 'link', METHODS[m].n), pr = project(y, m);
        b.type = 'button'; b.style.textAlign = 'left';
        b.setAttribute('aria-pressed', m === useM(v));
        b.onclick = function () { go({ m: m }); };
        return { cls: m === useM(v) ? 'here' : '', cells: [{ node: b }, { text: num(pr) },
          { text: sgn((pr - y[n]) / (END - times(y)[n])) }, { text: pct((pr / y[0] - 1) * 100) }] };
      }), $('methods'));
  }

  function matrix(p) {                        // rows of {t, proj, vals: [by vintage], rev}
    var vs = vints(p), last = vs[vs.length - 1], rows = [], m = useM(useV(p));
    times(p.v[last]).forEach(function (t, i) {
      var vals = vs.map(function (x) { var q = p.v[x][i]; return q == null ? null : q; });
      var have = vals.filter(function (q) { return q != null; });
      rows.push({ t: t, vals: vals, rev: have.length > 1 ? have[have.length - 1] - have[0] : null });
    });
    var pts = vs.map(function (x) { return can(x, m) ? path(p.v[x], m).slice(1) : []; });
    for (var yr = vs[0] + 1; yr <= 2030; yr++) {
      var t = yr === 2030 ? END : yr - 2020 + 0.25;
      rows.push({ t: t, proj: true, vals: pts.map(function (a) { var h = a.find(function (q) { return q[0] === t; }); return h ? h[1] : null; }) });
    }
    return { vs: vs, rows: rows, m: m };
  }
  // Projections are listed only for dates past the latest vintage's last estimate.
  function shown(mx) { var last = mx.vs[mx.vs.length - 1]; return mx.rows.filter(function (r) { return !r.proj || r.t > last - 2020 + 0.25; }); }

  function drawTable(p, v) {
    var mx = matrix(p), first = true;
    $('table-sub').textContent = 'Resident population, ' + p.n + '. Read across a row to see how the estimate for one date changed as new vintages came out. ' +
      'Rows in italics are projections (' + lower(mx.m) + '), each made from that column\u2019s vintage alone.' +
      (mx.vs.every(function (x) { return can(x, mx.m); }) ? '' : ' Vintages with too few years for this method are blank.');
    table([{ text: 'Date' }].concat(mx.vs.map(function (x) { return { text: 'Vintage ' + x, on: x === v }; }), [{ text: 'First to latest' }]),
      shown(mx).map(function (r) {
        var cls = r.proj ? 'proj' + (first ? ' first' : '') : '';
        if (r.proj) first = false;
        var rev = r.rev;
        if (r.proj) {
          var have = r.vals.filter(function (q) { return q != null; });
          rev = have.length > 1 ? have[have.length - 1] - have[0] : null;
        }
        return { cls: cls, cells: [{ text: dateName(r.t) }].concat(
          r.vals.map(function (q, i) { return { text: q == null ? '' : num(q), on: mx.vs[i] === v }; }),
          [{ text: rev == null ? '' : sgn(rev) }]) };
      }), $('table'));
    // On narrow screens, bring the selected vintage's column into view.
    var bx = $('table'), on = bx.querySelector('th.on');
    if (bx.scrollWidth > bx.clientWidth) bx.scrollLeft = on.offsetLeft + on.offsetWidth - bx.clientWidth;
  }

  function listRows(g) {
    return g.items.filter(function (it) { return it.v[g.v]; }).map(function (it) {
      var y = it.v[g.v], n = y.length - 1, pr = project(y, useM(g.v));
      return { id: it.id, n: it.n, pop: y[n], chg: y[n] - y[0], pc: (y[n] / y[0] - 1) * 100, pr: pr, pp: (pr / y[0] - 1) * 100 };
    });
  }
  function listCols(g) {
    return [['n', unit(g)], ['pop', 'July ' + g.v], ['chg', 'Change since April 2020'], ['pc', '% change'],
            ['pr', 'Projected April 2030'], ['pp', '% change, 2020\u20132030']];
  }
  function drawList(g) {
    var rows = listRows(g), k = sort.k;
    rows.sort(function (a, b) { return (k === 'n' ? a.n.localeCompare(b.n) : a[k] - b[k]) * sort.dir; });
    $('list-title').textContent = g.state ? (g.state.id === '11' ? g.state.n : 'All ' + unit(g, true) + ' in ' + g.state.n) : 'All states and D.C.';
    $('list-sub').textContent = 'Vintage ' + g.v + '. Projection: ' + lower(useM(g.v)) + '.' +
      (g.v !== S.v ? ' Vintage ' + S.v + ' has no estimates for these areas.' : '') +
      ' Select a column heading to sort, or a name to open it.';
    table(listCols(g).map(function (c) {
      var b = el('button', '', c[1] + (c[0] === k ? (sort.dir < 0 ? ' \u2193' : ' \u2191') : ''));
      b.type = 'button';
      b.onclick = function () {
        sort = { k: c[0], dir: sort.k === c[0] ? -sort.dir : c[0] === 'n' ? 1 : -1 };
        drawList(g);
        $('list').querySelectorAll('thead button')[listCols(g).findIndex(function (q) { return q[0] === c[0]; })].focus();
      };
      return { node: b, sort: c[0] === k ? (sort.dir < 0 ? 'descending' : 'ascending') : null };
    }), rows.map(function (r) {
      var b = el('button', 'link', r.n);
      b.type = 'button'; b.style.textAlign = 'left';
      b.onclick = function () { go({ place: r.id }); $('place').scrollIntoView({ block: 'center' }); };
      return { cls: r.id === S.place ? 'here' : '', cells: [{ node: b }, { text: num(r.pop) }, { text: sgn(r.chg) }, { text: pct(r.pc) }, { text: num(r.pr) }, { text: pct(r.pp) }] };
    }), $('list'));
  }

  // ---------- downloads ----------
  function save(name, rows) {
    var csv = rows.map(function (r) {
      return r.map(function (c) { c = c == null ? '' : String(c); return /[",\n]/.test(c) ? '"' + c.replace(/"/g, '""') + '"' : c; }).join(',');
    }).join('\r\n') + '\r\n';
    var a = el('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = name;
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }
  var slug = function (s) { return s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''); };
  $('dl1').onclick = function () {
    var p = place(), mx = matrix(p);
    save('population-by-vintage-' + slug(p.n) + '.csv',
      [['place', 'date', 'type'].concat(mx.vs.map(function (x) { return 'vintage_' + x; }))].concat(shown(mx).map(function (r) {
        return [p.n, dateName(r.t), r.proj ? 'projection (' + lower(mx.m) + ')' : r.t ? 'estimate' : 'estimates base'].concat(
          r.vals.map(function (q) { return q == null ? null : Math.round(q); }));
      })));
  };
  $('dl3').onclick = function () {
    var p = place(), v = useV(p);
    save('population-change-' + slug(p.n) + '-vintage-' + v + '.csv',
      [['place', 'vintage', 'period_start', 'period_end', 'births', 'deaths', 'natural_change', 'net_international_migration', 'net_domestic_migration', 'residual', 'total_change', 'cumulative_change_since_4_1_2020']]
        .concat(partRows(p, v).map(function (r) {
          return [p.n, v, r.yr === 2020 ? '4/1/2020' : '7/1/' + (r.yr - 1), '7/1/' + r.yr, r.b, r.d ? -r.d : 0, r.nat, r.i, r.m, r.res, r.net, r.cum];
        })));
  };
  $('dl2').onclick = function () {
    var g = group();
    save('population-' + (g.state ? slug(g.state.n) + '-counties' : 'states') + '-vintage-' + g.v + '.csv',
      [['fips', 'name', 'april_2020_base', 'july_' + g.v, 'projected_april_2030_' + useM(g.v)]].concat(listRows(g).map(function (r) {
        return [r.id, r.n, r.pop - r.chg, r.pop, Math.round(r.pr)];
      })));
  };

  // ---------- state, kept in the address so a view can be linked ----------
  function hash() {
    var q = new URLSearchParams();
    q.set('place', S.place); q.set('vintage', S.v); q.set('method', S.m);
    return '#' + q;
  }
  function read() {
    var q = new URLSearchParams(location.hash.slice(1)), pl = q.get('place') || 'us', v = +q.get('vintage'), m = q.get('method');
    S.place = /^\d{2}(\d{3})?$/.test(pl) && stateOf(pl) ? pl : 'us';
    S.v = US.stateVintages.indexOf(v) >= 0 ? v : US.stateVintages[US.stateVintages.length - 1];
    S.m = Object.prototype.hasOwnProperty.call(METHODS, m) ? m : 'mid';
  }
  function get(url) { return fetch(url).then(function (r) { if (!r.ok) throw new Error(url + ' ' + r.status); return r.json(); }); }
  function fail(e) { console.error(e); $('err').hidden = false; $('err').textContent = 'The population data did not load. Please reload the page to try again.'; }

  // Load what the view needs, then draw. The previous view stays up until then.
  function update() {
    var mine = ++seq, st = S.place === 'us' ? null : S.place.slice(0, 2);
    var ready = !st || counties[st] ? Promise.resolve() : get('data/counties/' + st + '.json').then(function (d) { counties[st] = d; });
    return ready.then(function () {
      if (mine !== seq) return;
      if (S.place.length === 5 && !counties[st].counties.some(function (c) { return c.id === S.place; })) S.place = st;
      $('err').hidden = true;
      render();
    }).catch(function (e) { if (mine === seq) fail(e); });
  }
  function go(ch) {
    Object.assign(S, ch);
    history.pushState(null, '', hash());
    update();
  }

  $('state').onchange = function () { go({ place: this.value }); };
  $('county').onchange = function () { go({ place: this.value }); };
  $('vintage').onchange = function () { go({ v: +this.value }); };
  $('method').onchange = function () { go({ m: this.value }); };
  $('measure').onclick = function (e) { if (e.target.dataset.m) { S.map = e.target.dataset.m; render(); } };
  window.addEventListener('popstate', function () { read(); update(); });

  tipEl.hidden = true;
  document.body.appendChild(tipEl);
  get('data/us.json').then(function (d) {
    US = d;
    read();
    return update();
  }).then(function () {
    var w = $('chart').clientWidth;
    new ResizeObserver(function () {
      if ($('chart').clientWidth === w) return;
      w = $('chart').clientWidth;
      var p = place();
      drawChart(p, useV(p));
      drawPartsChart(p, useV(p));
    }).observe($('chart'));
  }).catch(fail);
})();
