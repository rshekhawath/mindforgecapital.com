/* assets/mfc-perf.js — v1.0.2 the Performance page (/performance/).
   Every figure here is READ from the three strategy pages, never typed: the publish step
   rewrites their MFSTAT / MFRISK / MFMIN / MFPEER markers, their month-by-month grid and
   their chart images, and this page lifts them as they are. So the two pages cannot
   disagree, and a monthly publish needs no step for this page.
   Charts drawn here are plots of the published month-by-month grid (before tax, like the
   grid itself); nothing is recomputed into a new headline number. */
(function () {
  'use strict';
  var D = document;
  var BOOKS = [
    { code: 'ma', name: 'MultiAsset', page: '/multiasset.html', role: 'Eight ETFs across equity, gold, silver and debt. Free.', price: 'Free' },
    { code: 'lm', name: 'LargeMidcap 250', page: '/largemidcap.html', role: 'Fifteen established large and mid-sized companies.', price: '₹699 a month' },
    { code: 'sm', name: 'SmallMicro 500', page: '/smallmicro.html', role: 'Fifteen smaller, faster-growing companies. The one to size smallest.', price: '₹1,199 a month' }
  ];
  var BY = {}; BOOKS.forEach(function (b) { BY[b.code] = b; });
  var cache = {};
  var root = D.getElementById('pf-panel');
  var tabs = [].slice.call(D.querySelectorAll('.pf-tab'));
  if (!root) return;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function txt(el) { return el ? el.textContent.replace(/\s+/g, ' ').trim() : ''; }
  function num(s) { var m = String(s).replace(/−/g, '-').replace(/,/g, '').match(/-?\d+(\.\d+)?/); return m ? parseFloat(m[0]) : NaN; }
  function inr(n) { return '₹' + Math.round(n).toLocaleString('en-IN'); }

  /* ── read one strategy page ─────────────────────────────────────────── */
  function parse(code, html) {
    var o = { code: code, mk: {}, rows: {}, sub: {}, ctx: [], charts: [], grid: [] };
    var re = /<!--MF(STAT|RISK|MIN|PEER):([a-z]+):([a-z_0-9]+)-->([\s\S]*?)<!--\/MF\1-->/g, m;
    while ((m = re.exec(html))) {
      if (m[2] !== code) continue;
      var k = m[3];
      if (!(k in o.mk)) o.mk[k] = m[4].replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').trim();
    }
    var doc = new DOMParser().parseFromString(html, 'text/html');
    var cards = doc.querySelectorAll('.strat-sidebar .sidebar-card');
    if (cards[0]) {
      o.window = txt(cards[0].querySelector('h3')).replace(/^Backtest snapshot\s*/, '').replace(/[()]/g, '');
      [].forEach.call(cards[0].querySelectorAll('.sidebar-row'), function (r) { o.rows[txt(r.querySelector('.key'))] = txt(r.querySelector('.val')); });
    }
    if (cards[1]) [].forEach.call(cards[1].querySelectorAll('.sidebar-row'), function (r) { o.sub[txt(r.querySelector('.key'))] = txt(r.querySelector('.val')); });
    [].forEach.call(doc.querySelectorAll('.ctx-rows .ctx-row'), function (r) {
      o.ctx.push({ name: txt(r.querySelector('.ctx-name')), val: txt(r.querySelector('.ctx-val')), us: r.classList.contains('is-us') });
    });
    [].forEach.call(doc.querySelectorAll('.bt-chart-full'), function (c) {
      var img = c.querySelector('img'); if (!img) return;
      var lab = c.querySelector('.bt-chart-label'), l = '';
      if (lab) { var cl = lab.cloneNode(true); [].forEach.call(cl.querySelectorAll('.tip-icon'), function (t) { t.remove(); }); l = txt(cl); }
      var src = c.querySelector('source');
      o.charts.push({ label: l, src: '/' + img.getAttribute('src').replace(/^\//, ''), alt: img.getAttribute('alt') || l,
        w: img.getAttribute('width'), h: img.getAttribute('height'),
        srcset: src ? src.getAttribute('srcset').replace(/(^|, )assets\//g, '$1/assets/') : '' });
    });
    var g = doc.querySelector('table.mcal-grid');
    if (g) [].forEach.call(g.querySelectorAll('tbody tr'), function (tr) {
      var cells = [].slice.call(tr.querySelectorAll('td'));
      var months = cells.slice(0, 12).map(function (td) { var v = txt(td); return v === '' ? null : num(v); });
      o.grid.push({ year: txt(tr.querySelector('th')), months: months, total: num(txt(cells[12])), gap: num(txt(cells[13])), partial: !!(cells[12] && cells[12].querySelector('.mcal-part')) });
    });
    o.bench = o.rows['Benchmark'] || '';
    o.beat = o.rows['Beat benchmark'] || '';
    o.close = o.sub['Recommended'] || '';
    return o;
  }
  function load(code) {
    if (!cache[code]) cache[code] = fetch(BY[code].page, { credentials: 'same-origin' })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
      .then(function (h) { return parse(code, h); });
    return cache[code];
  }

  /* ── series from the published monthly grid ─────────────────────────── */
  var MON = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
  function series(o) {
    var s = [];
    o.grid.forEach(function (y) { y.months.forEach(function (v, i) { if (v !== null && !isNaN(v)) s.push({ t: MON[i] + ' ' + y.year, r: v }); }); });
    return s;
  }

  /* ── SVG helpers ────────────────────────────────────────────────────── */
  function niceTicks(lo, hi, n) {
    var span = hi - lo || 1, step = Math.pow(10, Math.floor(Math.log10(span / n))), err = span / n / step;
    step *= err >= 7.5 ? 10 : err >= 3 ? 5 : err >= 1.5 ? 2 : 1;
    var a = Math.floor(lo / step) * step, out = [];
    for (var v = a; v <= hi + step * 0.5; v += step) out.push(+v.toFixed(6));
    if (out[out.length - 1] < hi) out.push(+(out[out.length - 1] + step).toFixed(6));   // v1.3.9: an axis that stopped at 80% had cut off the +82% bar
    return out;
  }
  function sg(t) { return String(t).replace(/-(?=\d)/g, '\u2212'); }   // a true minus, as the strategy pages' grids print it
  /* v1.3.9: each chart is drawn at the width it is shown at (plots(), below), so its words stay 11 to 12px. A fixed
     760-wide drawing used to be shrunk with its text: about 5px on a phone and in the two half-width cards. */
  function growthSVG(s, W) {
    var H = Math.round(Math.max(220, Math.min(390, W * 0.37))), L = W < 520 ? 44 : 60, Rr = 14, T = 14, B = 34, v = 100000, pts = [{ x: 0, y: v }];
    s.forEach(function (p, i) { v *= 1 + p.r / 100; pts.push({ x: i + 1, y: v }); });
    var ys = pts.map(function (p) { return p.y; }), lo = Math.min.apply(0, ys), hi = Math.max.apply(0, ys);
    var ticks = niceTicks(Math.min(lo, 100000), hi, 4);
    lo = ticks[0]; hi = ticks[ticks.length - 1];
    function X(i) { return L + (W - L - Rr) * i / (pts.length - 1); }
    function Y(y) { return T + (H - T - B) * (1 - (y - lo) / (hi - lo)); }
    var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(p.x).toFixed(1) + ' ' + Y(p.y).toFixed(1); }).join('');
    var area = d + 'L' + X(pts.length - 1).toFixed(1) + ' ' + Y(lo).toFixed(1) + 'L' + X(0) + ' ' + Y(lo).toFixed(1) + 'Z';
    var g = ticks.map(function (t) { return '<line class="pf-grid" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="pf-ax" x="' + (L - 8) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + (t >= 100000 ? '₹' + (t / 100000).toFixed(t % 100000 ? 1 : 0) + 'L' : '₹' + Math.round(t / 1000) + 'k') + '</text>'; }).join('');
    var xl = '';
    s.forEach(function (p, i) { if (/^Jan /.test(p.t)) xl += '<text class="pf-ax" x="' + X(i + 1) + '" y="' + (H - 12) + '" text-anchor="middle">' + p.t.slice(4) + '</text>'; });
    var base = '<line class="pf-base" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(100000) + '" y2="' + Y(100000) + '"/>';
    return '<svg class="pf-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Growth of 1 lakh rupees, month by month, before tax">' + g + base + xl +
      '<path class="pf-area" d="' + area + '"/><path class="pf-line" d="' + d + '"/></svg>';
  }
  function ddSVG(s, W) {
    var H = W < 380 ? 190 : 220, L = 46, Rr = 14, T = 10, B = 30, v = 1, peak = 1, pts = [0];
    s.forEach(function (p) { v *= 1 + p.r / 100; peak = Math.max(peak, v); pts.push((v / peak - 1) * 100); });
    var lo = Math.min.apply(0, pts), ticks = niceTicks(lo, 0, 3); lo = ticks[0];
    function X(i) { return L + (W - L - Rr) * i / (pts.length - 1); }
    function Y(y) { return T + (H - T - B) * (y / lo); }
    var d = pts.map(function (y, i) { return (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(y).toFixed(1); }).join('');
    var g = ticks.map(function (t) { return '<line class="pf-grid" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="pf-ax" x="' + (L - 8) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + sg(Math.round(t)) + '%</text>'; }).join('');
    var xl = ''; s.forEach(function (p, i) { if (/^Jan /.test(p.t)) xl += '<text class="pf-ax" x="' + X(i + 1) + '" y="' + (H - 10) + '" text-anchor="middle">' + p.t.slice(4) + '</text>'; });
    return '<svg class="pf-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Fall from the previous high, month by month">' + g + xl +
      '<path class="pf-dd" d="' + d + 'L' + X(pts.length - 1) + ' ' + Y(0) + 'L' + X(0) + ' ' + Y(0) + 'Z"/></svg>';
  }
  function yearsSVG(grid, W) {
    var H = 220, L = 46, Rr = 8, T = 18, B = 28;
    var vals = []; grid.forEach(function (y) { vals.push(y.total, y.gap); });
    var lo = Math.min(0, Math.min.apply(0, vals)), hi = Math.max(0, Math.max.apply(0, vals));
    var ticks = niceTicks(lo, hi, 4); lo = ticks[0]; hi = ticks[ticks.length - 1];
    function Y(v) { return T + (H - T - B) * (1 - (v - lo) / (hi - lo)); }
    var n = grid.length, slot = (W - L - Rr) / n, bw = Math.min(30, slot / 2.7), plus = W < 440 ? '' : '+';   // on a phone two "+125" would touch
    var out = ticks.map(function (t) { return '<line class="pf-grid" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(t) + '" y2="' + Y(t) + '"/><text class="pf-ax" x="' + (L - 8) + '" y="' + (Y(t) + 4) + '" text-anchor="end">' + sg(t) + '%</text>'; }).join('');
    out += '<line class="pf-base" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + Y(0) + '" y2="' + Y(0) + '"/>';
    grid.forEach(function (y, i) {
      var cx = L + slot * (i + 0.5);
      [[y.total, 'pf-bar-us', -1], [y.gap, y.gap >= 0 ? 'pf-bar-gap' : 'pf-bar-neg', 1]].forEach(function (b) {
        var x = cx + (b[2] < 0 ? -bw - 2 : 2), y0 = Y(Math.max(0, b[0])), h = Math.abs(Y(b[0]) - Y(0));
        out += '<rect class="' + b[1] + '" x="' + x.toFixed(1) + '" y="' + y0.toFixed(1) + '" width="' + bw.toFixed(1) + '" height="' + Math.max(1, h).toFixed(1) + '" rx="3"><title>' + y.year + ': ' + (b[2] < 0 ? 'year ' : 'vs index ') + (b[0] > 0 ? '+' : '') + sg(b[0]) + '%</title></rect>';
        out += '<text class="pf-val" x="' + (x + bw / 2).toFixed(1) + '" y="' + (b[0] >= 0 ? y0 - 4 : y0 + h + 12).toFixed(1) + '" text-anchor="middle">' + (b[0] > 0 ? plus : '') + sg(Math.round(b[0])) + '</text>';
      });
      out += '<text class="pf-ax" x="' + cx.toFixed(1) + '" y="' + (H - 8) + '" text-anchor="middle">' + y.year + (y.partial ? '*' : '') + '</text>';
    });
    return '<svg class="pf-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Each calendar year: the return, and how far ahead of or behind its index">' + out + '</svg>';
  }
  function histSVG(s, W) {
    var H = 220, L = 16, Rr = 16, T = 18, B = 30, step = 2;
    var vals = s.map(function (p) { return p.r; }), lo = Math.floor(Math.min.apply(0, vals) / step) * step, hi = Math.ceil(Math.max.apply(0, vals) / step) * step;
    if (hi === lo) hi = lo + step;
    var bins = []; for (var b = lo; b < hi; b += step) bins.push({ a: b, n: 0 });
    vals.forEach(function (v) { var i = Math.min(bins.length - 1, Math.floor((v - lo) / step)); bins[i].n++; });
    var mx = Math.max.apply(0, bins.map(function (x) { return x.n; })), bw = (W - L - Rr) / bins.length;
    var out = '', lab = step * 2; while (lab / step * bw < 40) lab *= 2;   // a label only as often as there is room for one

    bins.forEach(function (x, i) {
      var h = (H - T - B) * x.n / mx, X0 = L + i * bw;
      out += '<rect class="' + (x.a < 0 ? 'pf-bar-neg' : 'pf-bar-us') + '" x="' + (X0 + 1).toFixed(1) + '" y="' + (H - B - h).toFixed(1) + '" width="' + (bw - 2).toFixed(1) + '" height="' + Math.max(0, h).toFixed(1) + '" rx="2"><title>' + sg(x.a) + '% to ' + sg(x.a + step) + '%: ' + x.n + ' months</title></rect>';
      if (x.n) out += '<text class="pf-val" x="' + (X0 + bw / 2).toFixed(1) + '" y="' + (H - B - h - 4).toFixed(1) + '" text-anchor="middle">' + x.n + '</text>';
      if (x.a % lab === 0) out += '<text class="pf-ax" x="' + X0.toFixed(1) + '" y="' + (H - 10) + '" text-anchor="middle">' + sg(x.a) + '%</text>';
    });
    out += '<line class="pf-base" x1="' + L + '" x2="' + (W - Rr) + '" y1="' + (H - B) + '" y2="' + (H - B) + '"/>';
    return '<svg class="pf-svg" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="How many months landed in each band of return">' + out + '</svg>';
  }
  function heat(o) {
    var mx = 0; o.grid.forEach(function (y) { y.months.forEach(function (v) { if (v !== null) mx = Math.max(mx, Math.abs(v)); }); });
    var h = '<div class="pf-heat-scroll" tabindex="0" role="group" aria-label="Monthly returns, scrolls sideways"><table class="pf-heat"><caption class="pf-sr">Monthly returns of ' + esc(BY[o.code].name) + ' by year, backtest, before tax</caption><thead><tr><th scope="col">Year</th>' +
      MON.map(function (m) { return '<th scope="col">' + m + '</th>'; }).join('') + '<th scope="col">Year</th><th scope="col">vs index</th></tr></thead><tbody>';
    o.grid.forEach(function (y) {
      h += '<tr><th scope="row">' + esc(y.year) + '</th>' + y.months.map(function (v) {
        if (v === null) return '<td class="pf-h0"></td>';
        var a = Math.min(1, Math.abs(v) / (mx || 1)), bg = v >= 0 ? 'rgba(16,150,90,' + (0.12 + 0.6 * a).toFixed(2) + ')' : 'rgba(210,50,40,' + (0.12 + 0.6 * a).toFixed(2) + ')';
        return '<td style="background:' + bg + '">' + (v > 0 ? '+' : '') + sg(v.toFixed(1)) + '</td>';
      }).join('') + '<td class="pf-ht">' + (y.total > 0 ? '+' : '') + sg(y.total.toFixed(1)) + (y.partial ? '*' : '') + '</td><td class="pf-ht ' + (y.gap >= 0 ? 'pf-up' : 'pf-dn') + '">' + (y.gap > 0 ? '+' : '') + sg(y.gap.toFixed(1)) + '</td></tr>';
    });
    return h + '</tbody></table></div>';
  }

  /* ── one book's panel ───────────────────────────────────────────────── */
  function kpi(label, val, sub, cls) {
    return '<div class="pf-kpi' + (cls ? ' ' + cls : '') + '"><p class="pf-kl">' + label + '</p><p class="pf-kv">' + esc(sg(val)) + '</p>' + (sub ? '<p class="pf-ks">' + sub + '</p>' : '') + '</div>';
  }
  function bars(o) {
    if (!o.ctx.length) return '';
    var mx = Math.max.apply(0, o.ctx.map(function (r) { return Math.abs(num(r.val)) || 0; }));
    return '<div class="pf-rank">' + o.ctx.map(function (r) {
      var w = Math.max(2, Math.abs(num(r.val)) / (mx || 1) * 100);
      return '<div class="pf-rr' + (r.us ? ' is-us' : '') + '"><span class="pf-rn">' + esc(r.name) + '</span><span class="pf-rt"><i style="width:' + w.toFixed(1) + '%"></i></span><span class="pf-rv">' + esc(r.val) + '</span></div>';
    }).join('') + '</div>';
  }
  function render(o) {
    var b = BY[o.code], k = o.mk, s = series(o), has = s.length > 0;
    var h = '<h2 class="pf-sr">MindForge ' + esc(b.name) + '</h2><div class="pf-head"><div><p class="pf-role">' + esc(b.role) + '</p><p class="pf-win">Backtest ' + esc(o.window) + ' &middot; against the ' + esc(o.bench) + ' &middot; ' + esc(b.price) + '</p></div>' +
      '<div class="pf-head-a"><a class="pf-btn" href="' + b.page + '">The ' + esc(b.name) + ' page &rarr;</a><a class="pf-btn is-pri" href="/signup.html?strategy=' + ({ ma: 'multiasset', lm: 'largemidcap', sm: 'smallmicro' })[o.code] + '">' + (o.code === 'ma' ? 'Start free' : 'Get started') + ' &rarr;</a></div></div>';
    h += '<div class="pf-kpis">' +
      kpi('A year, after tax', k.cagr_posttax, 'Backtest CAGR', 'is-big') +
      (k.cagr_posttax_postfee ? kpi('After tax and our fee', k.cagr_posttax_postfee, 'at ' + esc(o.close || 'the amount shown')) : '') +
      kpi('Its index, after tax', k.bench_cagr_posttax, esc(o.bench)) +
      kpi('Ahead of the index', k.alpha_posttax, 'a year, after tax') +
      kpi('Sharpe ratio', k.sharpe, 'index: ' + esc(sg(k.bench_sharpe || '—'))) +
      kpi('Deepest fall', k.max_dd, 'index: ' + esc(sg(k.bench_max_dd || '—')), 'is-bad') +
      kpi('Months that lost money', (k.neg || '?') + ' of ' + (k.months || '?'), 'backtest') +
      kpi('Longest below a previous high', (k.underwater || '?') + ' months', esc(o.beat ? 'beat the index in ' + o.beat.replace(/^~/, 'about ') : '')) +
      '</div>';
    if (has) {
      h += '<section class="pf-card" aria-labelledby="pf-g-h"><h3 id="pf-g-h">₹1,00,000, month by month</h3><p class="pf-note">The backtest&rsquo;s own monthly returns, compounded, <b>before tax</b> (' + esc(k.cagr_pretax || '') + ' a year before tax; ' + esc(k.cagr_posttax) + ' after). Plotted from the month-by-month grid below.</p><div class="pf-plot" data-plot="growth"></div></section>';
      h += '<div class="pf-two"><section class="pf-card" aria-labelledby="pf-y-h"><h3 id="pf-y-h">Year by year, and against its index</h3><p class="pf-note"><span class="pf-key pf-k-us"></span>the year&rsquo;s return <span class="pf-key pf-k-gap"></span>how far ahead of the index (red: behind). *&nbsp;part&nbsp;year.</p><div class="pf-plot" data-plot="years"></div></section>' +
        '<section class="pf-card" aria-labelledby="pf-d-h"><h3 id="pf-d-h">How far below its last high</h3><p class="pf-note">Month-end values. The ' + esc(sg(k.max_dd)) + ' deepest fall is measured day by day, so the lowest point here can sit a little above it.</p><div class="pf-plot" data-plot="dd"></div></section></div>';
      h += '<div class="pf-two"><section class="pf-card" aria-labelledby="pf-hi-h"><h3 id="pf-hi-h">How the months landed</h3><p class="pf-note">Each bar counts the months whose return fell in that 2\u2011point band. Red: months that lost money.</p><div class="pf-plot" data-plot="hist"></div></section>' +
        '<section class="pf-card" aria-labelledby="pf-c-h"><h3 id="pf-c-h">Against real funds, after tax</h3><p class="pf-note">Funds: what their investors actually got (Direct Plans, AMFI NAVs, the same months). Ours: backtest.</p>' + bars(o) + '</section></div>';
      h += '<section class="pf-card" aria-labelledby="pf-m-h"><h3 id="pf-m-h">Every month</h3><p class="pf-note">Backtest, before tax, in %. Green: up; red: down; the stronger the colour, the bigger the move.</p>' + heat(o) + '</section>';
    } else {
      h += '<section class="pf-card" aria-labelledby="pf-c-h"><h3 id="pf-c-h">Against its index, after tax</h3>' + bars(o) + '<p class="pf-note">MultiAsset is measured against the Nifty 50 with dividends, not against funds. Its backtest starts in 2023, when the youngest of its ETFs began trading.</p></section>';
    }
    h += '<section class="pf-card" aria-labelledby="pf-ch-h"><h3 id="pf-ch-h">The model&rsquo;s own charts</h3><p class="pf-note">Drawn by the backtest itself, before tax.</p><div class="pf-gal">' + o.charts.map(function (c) {
      return '<figure class="pf-fig"><figcaption>' + esc(c.label) + '</figcaption><picture>' + (c.srcset ? '<source srcset="' + esc(c.srcset) + '" sizes="(max-width: 1100px) calc(100vw - 48px), 1040px" type="image/webp">' : '') + '<img src="' + esc(c.src) + '" alt="' + esc(c.alt) + '" width="' + esc(c.w) + '" height="' + esc(c.h) + '" loading="lazy" decoding="async"></picture></figure>';
    }).join('') + '</div></section>';
    root.innerHTML = h;
    plots(o);
    root.setAttribute('aria-busy', 'false');
    badYear();
  }
  var shown = null, plotTimer = 0;
  function plots(o) {
    shown = o; var s = series(o);
    [].forEach.call(root.querySelectorAll('.pf-plot'), function (el) {
      var W = Math.max(240, Math.round(el.clientWidth || 760)), k = el.getAttribute('data-plot');
      if (el.getAttribute('data-w') === String(W)) return;
      el.setAttribute('data-w', W);
      el.innerHTML = k === 'growth' ? growthSVG(s, W) : k === 'years' ? yearsSVG(o.grid, W) : k === 'dd' ? ddSVG(s, W) : histSVG(s, W);
    });
  }
  window.addEventListener('resize', function () { clearTimeout(plotTimer); plotTimer = setTimeout(function () { if (shown) plots(shown); }, 120); });

  /* ── what the deepest fall would cost, in rupees (moved from the homepage) ── */
  var amt = D.getElementById('by-amt'), shareBtns = [].slice.call(D.querySelectorAll('.by-share button')), byOut = D.getElementById('by-out');
  var share = 0.25;
  function badYear() {
    if (!byOut) return;
    var corpus = num(amt.value) || 0;
    Promise.all(BOOKS.map(function (b) { return load(b.code); })).then(function (all) {
      byOut.innerHTML = all.map(function (o) {
        var dd = num(o.mk.max_dd), loss = corpus * share * Math.abs(dd) / 100;
        return '<div class="by-row' + (o.code === cur ? ' is-cur' : '') + '"><span class="by-n">' + esc(BY[o.code].name) + '<small>deepest fall ' + esc(sg(o.mk.max_dd)) + ' &middot; up to ' + esc(o.mk.underwater) + ' months below a previous high</small></span><span class="by-v">&minus;' + inr(loss) + '</span></div>';
      }).join('');
    });
  }
  if (amt) {
    amt.addEventListener('input', function () { var n = num(amt.value); if (!isNaN(n)) amt.value = Math.round(n).toLocaleString('en-IN'); badYear(); });
    shareBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        share = parseFloat(btn.getAttribute('data-s'));
        shareBtns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === btn)); });
        D.getElementById('by-share-l').textContent = Math.round(share * 100) + '%';
        badYear();
      });
    });
  }

  /* ── all three, side by side ───────────────────────────────────────── */
  function compare() {
    var t = D.getElementById('pf-cmp-body'); if (!t) return;
    Promise.all(BOOKS.map(function (b) { return load(b.code); })).then(function (all) {
      t.innerHTML = all.map(function (o) {
        var k = o.mk, best = o.ctx.filter(function (r) { return !r.us; })[0];
        return '<tr><th scope="row"><a href="#' + o.code + '" data-pf="' + o.code + '">' + esc(BY[o.code].name) + '</a><small>' + esc(o.window) + '</small></th><td class="pf-strong">' + esc(k.cagr_posttax) + '</td><td>' + esc(k.cagr_posttax_postfee || 'free, no fee') + '</td><td>' + esc(k.bench_cagr_posttax) + '<small>' + esc(o.bench) + '</small></td><td>' + (best && o.code !== 'ma' ? esc(best.val) + '<small>' + esc(best.name) + '</small>' : '—') + '</td><td>' + esc(k.sharpe) + '</td><td class="pf-bad">' + esc(sg(k.max_dd)) + '</td></tr>';
      }).join('');
      [].forEach.call(t.querySelectorAll('a[data-pf]'), function (a) { a.addEventListener('click', function (e) { e.preventDefault(); show(a.getAttribute('data-pf'), true); D.getElementById('pf-tabs').scrollIntoView({ behavior: 'smooth', block: 'start' }); }); });
    }).catch(function () { t.innerHTML = '<tr><td colspan="7">Could not load the figures. Each strategy page has them: <a href="/multiasset.html">MultiAsset</a>, <a href="/largemidcap.html">LargeMidcap 250</a>, <a href="/smallmicro.html">SmallMicro 500</a>.</td></tr>'; });
  }

  /* ── tabs ──────────────────────────────────────────────────────────── */
  var cur = null;
  function show(code, push) {
    if (!BY[code]) code = 'lm';
    if (code === cur) return;
    cur = code;
    tabs.forEach(function (t) { var on = t.getAttribute('data-pf') === code; t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1; });
    root.setAttribute('aria-labelledby', 'pf-tab-' + code);
    root.setAttribute('aria-busy', 'true');
    root.innerHTML = '<p class="pf-loading">Loading ' + esc(BY[code].name) + '&hellip;</p>';
    if (push) try { history.replaceState(null, '', '#' + code); } catch (e) {}
    load(code).then(function (o) { if (cur === code) render(o); }).catch(function () {
      root.innerHTML = '<p class="pf-loading">Could not load the figures. They are on <a href="' + BY[code].page + '">the ' + esc(BY[code].name) + ' page</a>.</p>';
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { show(t.getAttribute('data-pf'), true); });
    t.addEventListener('keydown', function (e) {
      var j = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
      if (j === null) return; e.preventDefault(); var n = tabs[(j + tabs.length) % tabs.length]; n.focus(); n.click();
    });
  });
  window.addEventListener('hashchange', function () { var h = location.hash.slice(1); if (BY[h]) show(h, false); });
  var start = location.hash.slice(1);
  show(BY[start] ? start : 'lm', false);
  if (location.hash === '#bad-year' || location.hash === '#compare') setTimeout(function () { var el = D.getElementById(location.hash.slice(1)); if (el) el.scrollIntoView(); }, 400);
  compare();
})();
