/* assets/mfc-quant.js — v1.2.0 (16 Dec 2026). markdowns/quant-view-plan-2026-12-16.md: the Quant view.

   The same portfolio, the way a risk desk reads it: Q1 risk at a glance, Q2 risk in depth, Q3 factors and style,
   Q4 attribution, Q5 the holdings sheet and tear sheets, Q6 correlation, Q7 liquidity and costs, Q8 fundamentals,
   Q9 stress tests, Q10 market context, Q11 the rebalance, Q12 tax, Q13 the strategy's backtest, Q14 readings and
   export; and an asset-class version for MultiAsset.

   Loaded only when the switch is first turned on (the switch itself is in dashboard.html, mf-quant-switch).
   Rules it keeps:
     - Textbook statistics on public prices and fundamentals only. Nothing about how the list is made.
     - Official NSE closes to the last session, dated. No live prices. A missing figure is "—", never a guess.
     - The member's names and weights come only from the page's own (token-gated) data; the price files it reads
       cover the whole market, so fetching them says nothing about the list.
     - The sample never shows profit: attribution, "since you started", the rebalance and tax are lock cards there. */
(function () {
  'use strict';
  var D = document, W = window;
  if (W.mfcQuant && W.mfcQuant.ready) return;

  /* ── settings ──────────────────────────────────────────────────────────────────────────────────────── */
  var TAX = { st: 0.20, lt: 0.125, exempt: 125000 };          // equity, from 23 Jul 2024. Check at each Budget.
  var CH = { stt: 0.001, stamp: 0.00015, exch: 0.0000307, sebi: 0.000001, gst: 0.18, dp: 15.34 };   // delivery, per side; DP per name sold. v1.3.7: the same table as mfc-dash.js CHARGE_RATES
  var WA = 'https://wa.me/917601032082';
  var BK = { sm: 'sm', lm: 'lm', ma: 'ma' };
  var SECS = [['q-risk', 'Risk'], ['q-factors', 'Factors'], ['q-attr', 'Attribution'], ['q-hold', 'Holdings'], ['q-corr', 'Correlation'],
              ['q-liq', 'Liquidity'], ['q-fund', 'Fundamentals'], ['q-stress', 'Stress tests'], ['q-mkt', 'Market'], ['q-rebal', 'Rebalance'],
              ['q-tax', 'Tax'], ['q-model', 'The strategy']];
  var MA_SECS = [['q-mix', 'Asset mix'], ['q-risk', 'Risk'], ['q-hold', 'Funds'], ['q-corr', 'Correlation'], ['q-stress', 'Stress tests'], ['q-mkt', 'Market'], ['q-tax', 'Tax']];
  var NSE_IND = { 'it services': 'Information Technology', 'it': 'Information Technology', 'information technology': 'Information Technology', 'technology': 'Information Technology',
    'banks': 'Financial Services', 'financial services': 'Financial Services', 'finance': 'Financial Services', 'insurance': 'Financial Services',
    'fmcg': 'Fast Moving Consumer Goods', 'fast moving consumer goods': 'Fast Moving Consumer Goods', 'consumer staples': 'Fast Moving Consumer Goods',
    'oil & gas': 'Oil Gas & Consumable Fuels', 'oil gas & consumable fuels': 'Oil Gas & Consumable Fuels', 'energy': 'Oil Gas & Consumable Fuels',
    'pharma': 'Healthcare', 'healthcare': 'Healthcare', 'automobile': 'Automobile and Auto Components', 'automobile and auto components': 'Automobile and Auto Components', 'auto': 'Automobile and Auto Components',
    'telecom': 'Telecommunication', 'telecommunication': 'Telecommunication', 'cement': 'Construction Materials', 'construction materials': 'Construction Materials',
    'metals & mining': 'Metals & Mining', 'metals': 'Metals & Mining', 'power': 'Power', 'utilities': 'Power', 'realty': 'Realty', 'real estate': 'Realty',
    'capital goods': 'Capital Goods', 'industrials': 'Capital Goods', 'chemicals': 'Chemicals', 'construction': 'Construction', 'consumer durables': 'Consumer Durables',
    'consumer services': 'Consumer Services', 'services': 'Services', 'textiles': 'Textiles', 'diversified': 'Diversified', 'media entertainment & publication': 'Media Entertainment & Publication', 'media': 'Media Entertainment & Publication' };
  var MA_CLASS = { MON100: 'US shares', MAFANG: 'US shares', GOLDBEES: 'Gold', SILVERBEES: 'Silver', GILT5YBEES: 'Bonds', EBBETF0431: 'Bonds', LIQUIDBEES: 'Cash',
    HDFCSML250: 'Indian shares', JUNIORBEES: 'Indian shares', MID150BEES: 'Indian shares', NIFTYBEES: 'Indian shares', BANKBEES: 'Indian shares', ITBEES: 'Indian shares', CPSEETF: 'Indian shares' };
  /* v1.3.7, MultiAsset's funds: what each holds, and how a gain on it is taxed. 'eq': Indian shares, 20% up to 12 months and
     12.5% after, above the yearly exemption. 'fo': US shares, gold and silver, the slab rate up to 12 months and 12.5% after,
     no exemption. 'debt': the slab rate however long it is held. As docs/fees-and-tax says; check at each Budget. */
  var MA_FUND = { NIFTYBEES: ['the Nifty 50', 'eq'], JUNIORBEES: ['the Nifty Next 50', 'eq'], MID150BEES: ['the Nifty Midcap 150', 'eq'], HDFCSML250: ['the Nifty Smallcap 250', 'eq'],
    BANKBEES: ['the Nifty Bank', 'eq'], ITBEES: ['the Nifty IT', 'eq'], CPSEETF: ['the Nifty CPSE', 'eq'], MON100: ['the Nasdaq-100', 'fo'], MAFANG: ['ten large US technology companies', 'fo'],
    GOLDBEES: ['gold', 'fo'], SILVERBEES: ['silver', 'fo'], GILT5YBEES: ['5-year government bonds', 'debt'], EBBETF0431: ['public-sector bonds to April 2031', 'debt'], LIQUIDBEES: ['overnight money', 'debt'] };
  var AC = [['Indian shares', 'in'], ['US shares', 'us'], ['Bonds', 'bd'], ['Gold', 'gd'], ['Silver', 'sv'], ['Cash', 'cs'], ['Other', 'cs']];   // the order and the colour of each class, wherever it is drawn
  var DOLLAR = { 'US shares': 1, Gold: 1, Silver: 1 };      // priced in dollars, so the rupee moves them too
  var STYLE = [['size', 'Size', 'Larger companies'], ['ey', 'Value (earnings)', 'Cheaper on earnings'], ['bp', 'Value (book)', 'Cheaper on book value'], ['roe', 'Quality', 'Higher return on equity'],
    ['growth', 'Growth', 'Faster-growing revenue'], ['mom12', 'Momentum', 'Stronger past-year return'], ['vol120', 'Low volatility', 'Calmer prices', -1], ['liq', 'Liquidity', 'More heavily traded'],
    ['de', 'Leverage', 'More debt'], ['dy', 'Dividend yield', 'Higher dividends'], ['beta', 'Beta', 'More market-sensitive']];
  var LENS = [['_q', 'Quality', '#047857'], ['_v', 'Value', '#1a50d8'], ['_g', 'Growth', '#b45309'], ['_m', 'Momentum', '#7c3aed'], ['_e', 'Efficiency', '#0e7490']];
  var TIP = {
    vol: 'How much the portfolio’s daily value swings, scaled to a year. Higher means a bumpier ride.',
    beta: 'How much the portfolio moves when the index moves. 1.2 means about 12% when the index moves 10%.',
    te: 'How far the portfolio’s path strays from the index’s, a year. 0% would be the index itself.',
    r2: 'The share of the portfolio’s daily moves that the index explains. The rest comes from styles and from the companies themselves.',
    r2ma: 'The share of the portfolio’s daily moves that the Nifty 50 explains. The rest comes from the other asset classes.',
    corr: 'How closely the holdings move together, on average: 1 is in step, 0 is unrelated, −1 is opposite. Lower spreads the risk better.',
    effn: 'How many equal-sized holdings these weights amount to.',
    dr: 'What the holdings would swing on their own, averaged by weight, over what the portfolio swings. 1 means spreading did nothing; higher is better.',
    var: 'A loss the portfolio has gone past on about 1 day in 20. Not the worst case: see expected shortfall.',
    es: 'The average of the days worse than the VaR: what a bad day looks like when it comes.',
    vares: 'VaR at 95% is a loss the portfolio has gone past on about 1 day in 20; at 99%, on about 1 day in 100. Expected shortfall is the average of the days worse than that: what a bad day looks like when it comes.',
    mdd: 'The biggest fall from a high to a later low in the window.',
    spec: 'The share of the portfolio’s daily swings that comes from the companies themselves, not the market or styles. “Rests on about N names” counts how many holdings that part really depends on.',
    exit: 'Days to sell the whole position without being more than 20% of each day’s trading.',
    active: 'How different the holdings are from the index’s: 0% is the index, 100% is nothing in common.',
    sharpe: 'Return above a risk-free rate per unit of volatility, a year. Your own path is measured over the T-bill rate, the backtest over 6.5%.',
    sortino: 'Like Sharpe, but counting only the downside swings.',
    calmar: 'Return a year divided by the largest fall.',
    capture: 'How much of the index’s average up day (or down day) the portfolio took.',
    rshare: 'Each name’s share of the portfolio’s total risk, from its weight, its swings and how it moves with the rest.',
    tilt: 'How far the portfolio’s average is from the index’s, weighted by holding. 0 is the index; 1 is one standard deviation, the usual spread between companies.',
    brinson: 'Splits the gap to the index into being heavier or lighter in an industry (allocation) and picking better or worse within it (selection).',
    impact: 'An estimate of how far your own order moves the price: the square-root rule traders use. An estimate, not a quote.',
    pe: 'Price over a year’s earnings, combined across holdings by weight of earnings (harmonic), so loss-makers don’t break it.',
    shortfall: 'Your fills against the list’s prices. Better: you paid less on buys, or got more on sells.'
  };

  /* ── small helpers ─────────────────────────────────────────────────────────────────────────────────── */
  function S() { return W.mfcSimple; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function ok(v) { return typeof v === 'number' && isFinite(v); }
  function f1(v, d) { if (!ok(v)) return '—'; d = d == null ? 1 : d; var a = Math.abs(v), t = a.toFixed(d); return (v < 0 && +t ? '−' : '') + (a >= 1000 ? (+t).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }) : t); }   // v1.3.7: no "−0.0"; v1.3.9: "1,963", as every other figure
  function pc(v, d) { return ok(v) ? f1(v * 100, d) + '%' : '—'; }
  function spc(v, d) { if (!ok(v)) return '—'; var t = f1(v * 100, d); return (v > 0 && parseFloat(t) ? '+' : '') + t + '%'; }
  function inr(v) { if (!ok(v)) return '—'; var n = Math.round(v); return (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN'); }
  function lakh(v) {
    if (!ok(v)) return '—';
    var n = Math.abs(v), u = n >= 9999500 ? ' crore' : n >= 1e5 ? ' lakh' : '';      // v1.4.7: from where two decimals of a lakh would print "100 lakh"
    if (!u) return inr(v);
    var s = (n / (u === ' crore' ? 1e7 : 1e5)).toFixed(2);
    s = s.replace(/0+$/, '').replace(/\.$/, '');          // only the decimals: "10.00" -> "10", never "10" -> "1"
    return (v < 0 ? '−' : '') + '₹' + s + u;
  }
  function cr(v) { if (!ok(v)) return '—'; var a = Math.abs(v); return (v < 0 ? '−' : '') + '₹' + (a >= 100 ? Math.round(a).toLocaleString('en-IN') : a.toFixed(a >= 10 ? 1 : 2)) + ' cr'; }
  function pcTiny(v) { return ok(v) && v > 0 && v < 0.00005 ? 'under 0.01%' : pc(v, 2); }   // v1.3.3: a position too small to show, not "0.00%"
  function wn(w, n) { return '<span class="q-wo">' + w + '</span><span class="q-nar">' + n + '</span>'; }   // v1.3.3: words on wide screens, the short form on phones
  /* v1.3.3: line breaks. nb(): a hyphenated word and a date stay whole ("small-cap", "17 Dec"). seps(): "a · b · c" as parts that
     wrap whole, the dot drawn between two parts on one line only, so no line ends on a dot. Both take HTML. */
  function nb(s2) { return String(s2 == null ? '' : s2).replace(/([A-Za-z0-9]+(?:-[A-Za-z0-9]+)+)(?![^<]*>)/g, '<span class="q-nw">$1</span>').replace(/(\d) (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, '$1\u00a0$2'); }
  function seps(s2) { s2 = nb(s2); return s2.indexOf(' · ') < 0 ? s2 : '<span class="q-seps">' + s2.split(' · ').map(function (x) { return '<span>' + x + '</span>'; }).join(' ') + '</span>'; }
  function sepLi(html) {                     // v1.3.7: the same for every "a · b" fact in a list, so no line starts or ends on a dot
    return String(html).replace(/<li>((?:(?!<\/?li[ >])[\s\S])*)<\/li>/g, function (all, x) {
      if (x.indexOf(' · ') < 0) return all;
      return x.split(' · ').every(function (p) { return (p.match(/<[a-z]/gi) || []).length === (p.match(/<\//g) || []).length; }) ? '<li>' + seps(x) + '</li>' : all;
    });
  }
  function pcCell(v) { return ok(v) && v > 0 && v < 0.00005 ? wn('under 0.01%', '&lt;0.01%') : pc(v, 2); }
  function dxCell(v) { return ok(v) && v < 0.01 ? wn('under 0.01', '&lt;0.01') : dx(v); }
  function dx(v) { return ok(v) ? (v < 0.01 ? 'under 0.01' : f1(v, 2)) : '—'; }
  function sg(v) { return ok(v) && v ? (v < 0 ? 'q-neg' : 'q-pos') : ''; }   // v1.3.7: a zero is neither
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function day(iso, wd) { var d = new Date(String(iso).slice(0, 10) + 'T12:00:00Z'); if (isNaN(d)) return '—'; return (wd ? WD[d.getUTCDay()] + ' ' : '') + d.getUTCDate() + ' ' + MON[d.getUTCMonth()]; }
  function dayP(iso, ref) { return day(iso) + (String(iso).slice(0, 4) !== String(ref).slice(0, 4) ? ' ' + String(iso).slice(0, 4) : ''); }   // v1.3.9: last year's date says so (a year of falls listed "23 Dec" beside today's)
  function dayY(iso) { var d = new Date(String(iso).slice(0, 10) + 'T12:00:00Z'); return isNaN(d) ? '—' : d.getUTCDate() + ' ' + MON[d.getUTCMonth()] + ' ' + d.getUTCFullYear(); }
  // v1.3.1: NSE writes dates as 15-Dec-2026 and the backtest months as 2022-02; show both the way the rest of the view does
  function nseDay(s) { var m = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(s || '')); if (!m) return esc(s || ''); var i = MON.map(function (x) { return x.toLowerCase(); }).indexOf(m[2].toLowerCase()); return i < 0 ? esc(s) : +m[1] + ' ' + MON[i]; }
  function ym(s) { var m = /^(\d{4})-(\d{2})/.exec(String(s || '')); return m && +m[2] >= 1 && +m[2] <= 12 ? MON[+m[2] - 1] + ' ' + m[1] : esc(s || ''); }
  function track(e, l, v) { try { if (S()) S().track(e, l, v); else if (W.mfcTrack) W.mfcTrack(e, l, v); } catch (x) {} }
  var cache = {};
  function J(u) {                            // v1.3.7: only an answer is kept (a missing file is one); a failed request is asked for again next time
    if (!cache[u]) cache[u] = fetch(u, { cache: 'no-cache' }).then(function (r) { if (r.ok) return r.json(); if (r.status !== 404) delete cache[u]; return null; }).catch(function () { delete cache[u]; return null; });
    return cache[u];
  }
  function fname(t) { return String(t).replace(/[^A-Za-z0-9._-]/g, '_'); }   // v1.3.0: the safe name qx/, co/ and fin/ use (M&M -> M_M)
  function tip(k, label) { return '<button type="button" class="q-i" data-tip="' + k + '" aria-label="What is ' + esc(label || k) + '?" aria-expanded="false">?</button>'; }

  /* ── statistics ────────────────────────────────────────────────────────────────────────────────────── */
  function mean(a) { var s = 0, n = 0; for (var i = 0; i < a.length; i++) if (ok(a[i])) { s += a[i]; n++; } return n ? s / n : NaN; }
  function sd(a) { var m = mean(a), s = 0, n = 0; for (var i = 0; i < a.length; i++) if (ok(a[i])) { s += (a[i] - m) * (a[i] - m); n++; } return n > 1 ? Math.sqrt(s / (n - 1)) : NaN; }
  /* v1.3.9: ONE Sharpe and one Sortino, as printed on the Strategies page: the average return over the risk-free rate, per period,
     over the swing (or the downside swing), scaled to a year. The backtest line had used the compounded yearly return instead, so
     SmallMicro's backtest read 1.92 here and 1.59 there. */
  function rfP(rf, per) { return Math.pow(1 + rf, 1 / per) - 1; }
  function sharpeOf(r, rf, per) { return (mean(r) - rfP(rf, per)) / sd(r) * Math.sqrt(per); }
  function sortinoOf(r, rf, per) { var t = rfP(rf, per); return (mean(r) - t) / Math.sqrt(mean(r.map(function (x) { var q = Math.min(x - t, 0); return q * q; }))) * Math.sqrt(per); }
  function quant(a, p) { var b = a.filter(ok).sort(function (x, y) { return x - y; }); if (!b.length) return NaN; var h = (b.length - 1) * p, i = Math.floor(h); return b[i] + (h - i) * ((b[i + 1] == null ? b[i] : b[i + 1]) - b[i]); }
  function moments(a) {
    var m = mean(a), n = 0, m2 = 0, m3 = 0, m4 = 0;
    a.forEach(function (x) { if (!ok(x)) return; var d = x - m; n++; m2 += d * d; m3 += d * d * d; m4 += d * d * d * d; });
    m2 /= n; m3 /= n; m4 /= n;
    return { skew: m3 / Math.pow(m2, 1.5), kurt: m4 / (m2 * m2) - 3 };
  }
  function pairCorr(a, b) {                 // correlation over the days both have a real close
    if (!a || !b) return NaN; var x = [], y = []; for (var i = 0; i < a.length; i++) if (ok(a[i]) && ok(b[i])) { x.push(a[i]); y.push(b[i]); }
    return x.length > 30 ? corr(x, y) : NaN;
  }
  function wmed(pairs) {                    // weighted median and quartiles of [value, weight]
    var p = pairs.filter(function (q) { return ok(q[0]) && q[1] > 0; }).sort(function (a, z) { return a[0] - z[0]; }), tw = p.reduce(function (a, q) { return a + q[1]; }, 0);
    if (!p.length) return { v: NaN, lo: NaN, hi: NaN };
    function at(f) { var c = 0; for (var i = 0; i < p.length; i++) { c += p[i][1]; if (c >= f * tw) return p[i][0]; } return p[p.length - 1][0]; }
    return { v: at(0.5), lo: at(0.25), hi: at(0.75) };
  }
  function covar(a, b) { var ma = mean(a), mb = mean(b), s = 0, n = 0; for (var i = 0; i < a.length; i++) if (ok(a[i]) && ok(b[i])) { s += (a[i] - ma) * (b[i] - mb); n++; } return n > 1 ? s / (n - 1) : NaN; }
  function corr(a, b) { return covar(a, b) / (sd(a) * sd(b)); }
  function beta(a, b) { return covar(a, b) / (sd(b) * sd(b)); }
  function rets(c) { var r = []; for (var i = 1; i < c.length; i++) r.push(ok(c[i]) && ok(c[i - 1]) && c[i - 1] > 0 ? c[i] / c[i - 1] - 1 : null); return r; }
  function compound(r, from, to) { var v = 1; for (var i = from; i < to; i++) if (ok(r[i])) v *= 1 + r[i]; return v - 1; }
  /* v1.4.9: the average correlation between two names over the returns a..z-1, over the names that traded on nine of its ten days: from
     the spread of their summed standardised returns, so a year of windows costs nothing */
  function avgCorrAt(names, a, z) {
    var cols = [], len = z - a, tot = 0, n, i, k;
    names.forEach(function (x) {
      var v = x.r ? x.r.slice(a, z) : [], g = v.filter(ok), mu = mean(g), s2 = 0; if (g.length < len * 0.9) return;
      g.forEach(function (y) { s2 += (y - mu) * (y - mu); }); s2 = Math.sqrt(s2 / len);
      if (s2 > 0) cols.push(v.map(function (y) { return ok(y) ? (y - mu) / s2 : 0; }));
    });
    n = cols.length; if (n < 2) return NaN;
    for (i = 0; i < len; i++) { var q = 0; for (k = 0; k < n; k++) q += cols[k][i]; tot += q * q; }
    return (tot / len - n) / (n * (n - 1));
  }
  function path(r) { var v = [1]; r.forEach(function (x) { v.push(v[v.length - 1] * (1 + (ok(x) ? x : 0))); }); return v; }
  function drawdowns(v) {
    var out = [], pk = 0, cur = null;
    for (var i = 1; i < v.length; i++) {
      if (v[i] >= v[pk]) { if (cur) { cur.rec = i; out.push(cur); cur = null; } pk = i; continue; }
      var d = v[i] / v[pk] - 1;
      if (!cur) cur = { pk: pk, tr: i, d: d, rec: null };
      else if (d < cur.d) { cur.d = d; cur.tr = i; }
    }
    if (cur) out.push(cur);
    return out.sort(function (a, b) { return a.d - b.d; });
  }
  function under(v) { var pk = v[0], u = []; v.forEach(function (x) { if (x > pk) pk = x; u.push(x / pk - 1); }); return u; }
  // Ledoit & Wolf (2004), shrinkage to constant correlation. X: T rows of n returns, no nulls.
  function lw(X) {
    var T = X.length, n = X[0].length, i, j, t, m = [], Y = [], Sm = [];
    for (j = 0; j < n; j++) { var s = 0; for (t = 0; t < T; t++) s += X[t][j]; m.push(s / T); }
    for (t = 0; t < T; t++) { Y.push([]); for (j = 0; j < n; j++) Y[t].push(X[t][j] - m[j]); }
    for (i = 0; i < n; i++) { Sm.push([]); for (j = 0; j < n; j++) { var c = 0; for (t = 0; t < T; t++) c += Y[t][i] * Y[t][j]; Sm[i].push(c / T); } }
    var sdv = Sm.map(function (r, k) { return Math.sqrt(r[k]); }), rb = 0, cnt = 0;
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) { rb += Sm[i][j] / (sdv[i] * sdv[j]); cnt++; }
    rb = cnt ? rb / cnt : 0;
    var F = Sm.map(function (r, a) { return r.map(function (v, b) { return a === b ? v : rb * sdv[a] * sdv[b]; }); });
    var piM = [], pih = 0;
    for (i = 0; i < n; i++) { piM.push([]); for (j = 0; j < n; j++) { var p = 0; for (t = 0; t < T; t++) { var z = Y[t][i] * Y[t][j] - Sm[i][j]; p += z * z; } p /= T; piM[i].push(p); pih += p; } }
    var rho = 0;
    for (i = 0; i < n; i++) rho += piM[i][i];
    for (i = 0; i < n; i++) for (j = 0; j < n; j++) {
      if (i === j) continue;
      var th1 = 0, th2 = 0;
      for (t = 0; t < T; t++) { var cij = Y[t][i] * Y[t][j] - Sm[i][j]; th1 += (Y[t][i] * Y[t][i] - Sm[i][i]) * cij; th2 += (Y[t][j] * Y[t][j] - Sm[j][j]) * cij; }
      rho += rb / 2 * (Math.sqrt(Sm[j][j] / Sm[i][i]) * th1 / T + Math.sqrt(Sm[i][i] / Sm[j][j]) * th2 / T);
    }
    var gam = 0; for (i = 0; i < n; i++) for (j = 0; j < n; j++) gam += (F[i][j] - Sm[i][j]) * (F[i][j] - Sm[i][j]);
    var k = gam > 0 ? (pih - rho) / gam : 1, dl = Math.max(0, Math.min(1, k / T));
    return { S: Sm.map(function (r, a) { return r.map(function (v, b) { return dl * F[a][b] + (1 - dl) * v; }); }), delta: dl };
  }
  function solve(A, b) {                     // Gauss–Jordan: A x = b, and A's inverse
    var n = A.length, M = A.map(function (r, i) { return r.concat([b[i]], r.map(function (_, j) { return i === j ? 1 : 0; })); });
    for (var c = 0; c < n; c++) {
      var p = c; for (var r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      if (Math.abs(M[p][c]) < 1e-14) return null;
      var tmp = M[c]; M[c] = M[p]; M[p] = tmp;
      var d = M[c][c]; for (var k = 0; k < M[c].length; k++) M[c][k] /= d;
      for (r = 0; r < n; r++) if (r !== c) { var f = M[r][c]; if (f) for (k = 0; k < M[r].length; k++) M[r][k] -= f * M[c][k]; }
    }
    return { x: M.map(function (r) { return r[n]; }), inv: M.map(function (r) { return r.slice(n + 1); }) };
  }
  function ols(y, cols) {                    // y on an intercept and cols; rows with a null anywhere are dropped
    var rows = [], ys = [];
    for (var t = 0; t < y.length; t++) {
      if (!ok(y[t])) continue; var r = [1], good = true;
      for (var k = 0; k < cols.length; k++) { if (!ok(cols[k][t])) { good = false; break; } r.push(cols[k][t]); }
      if (good) { rows.push(r); ys.push(y[t]); }
    }
    var p = cols.length + 1, n = rows.length; if (n < p + 20) return null;
    var XtX = [], Xty = [];
    for (var i = 0; i < p; i++) { XtX.push([]); var s = 0; for (t = 0; t < n; t++) s += rows[t][i] * ys[t]; Xty.push(s); for (var j = 0; j < p; j++) { var c = 0; for (t = 0; t < n; t++) c += rows[t][i] * rows[t][j]; XtX[i].push(c); } }
    var sol = solve(XtX, Xty); if (!sol) return null;
    var b = sol.x, res = [], sse = 0, my = mean(ys), sst = 0;
    for (t = 0; t < n; t++) { var f = 0; for (i = 0; i < p; i++) f += b[i] * rows[t][i]; var e = ys[t] - f; res.push(e); sse += e * e; sst += (ys[t] - my) * (ys[t] - my); }
    var s2 = sse / (n - p);
    return { b: b, se: sol.inv.map(function (r, i) { return Math.sqrt(Math.max(0, s2 * r[i])); }), r2: 1 - sse / sst, resid: res, n: n };
  }
  function cluster(R) {                      // average linkage on 1 − ρ: leaf order and the last few merges
    var n = R.length, cl = [], i, j; for (i = 0; i < n; i++) cl.push({ m: [i] });
    function dist(a, b) { var s = 0; a.m.forEach(function (x) { b.m.forEach(function (y) { s += 1 - R[x][y]; }); }); return s / (a.m.length * b.m.length); }
    var merges = [];
    while (cl.length > 1) {
      var bi = 0, bj = 1, bd = Infinity;
      for (i = 0; i < cl.length; i++) for (j = i + 1; j < cl.length; j++) { var d = dist(cl[i], cl[j]); if (d < bd) { bd = d; bi = i; bj = j; } }
      var nc = { m: cl[bi].m.concat(cl[bj].m) }; merges.push({ d: bd, m: nc.m.slice() });
      cl.splice(bj, 1); cl.splice(bi, 1, nc);
    }
    return { order: cl[0].m, merges: merges };
  }

  /* ── the portfolio, as the page knows it ───────────────────────────────────────────────────────────── */
  function bookOf() {
    var s = S(), b = s && s.sbook ? s.sbook() : '';
    if (BK[b]) return b;
    var n = s ? s.strat() : ''; return /largemidcap/i.test(n) ? 'lm' : /multiasset/i.test(n) ? 'ma' : 'sm';
  }
  function holdingsNow() {
    var s = S(), demo = s.demo(), T = s.targets(), H = demo ? {} : s.holdings(), out = [], src = 'held';
    var names = Object.keys(H).filter(function (t) { return Number(H[t].q) > 0; });
    if (!names.length) {
      src = demo ? 'sample' : 'model';
      Object.keys(T).forEach(function (t) { var x = T[t]; if (x.q > 0 && x.price > 0) out.push({ t: t, n: x.s.company_name || t, ind: x.s.industry || '', q: x.q, p: x.price, px: x.price, listPx: x.price }); });
    } else names.forEach(function (t) {
      var h = H[t], st = T[t] && T[t].s;
      out.push({ t: t, n: h.n || (st && st.company_name) || t, ind: (st && st.industry) || h.ind || '', q: Number(h.q), p: Number(h.p) || 0, px: 0, y: h.y, listPx: T[t] ? T[t].price : 0 });
    });
    return { list: out, src: src, demo: demo };
  }
  /* v1.3.7: what the figures are drawn from: the book, the amount and the holdings. show() draws again when any of them changed;
     before, the view kept the first model it built, so a new amount or a recorded order never reached it. */
  function sigNow() {
    var s = S(); if (!s || !s.stocks().length) return '';
    var hn = holdingsNow();
    return [bookOf(), hn.src + (s.lost && s.lost() ? '!' : ''), s.amount(), hn.demo || !s.ledgerT ? '' : s.ledgerT()].concat(hn.list.map(function (h) { return h.t + ':' + h.q + ':' + h.p; })).join('|');
  }
  function whenBook() { return new Promise(function (res) { (function w() { if (sigNow()) res(); else setTimeout(w, 250); })(); }); }
  var M = null, busy = null, busyKey = '', lastFetch = null;
  function build() {
    var key = sigNow();
    if (busy && busyKey === key) return busy;
    busyKey = key;
    var s = S(), b = bookOf(), hn = holdingsNow();
    var urls = { base: '/screener/quant-base.json', sig: '/screener/signals.json', beta: '/screener/beta.json', mkt: '/screener/market.json',
                 fii: '/fii-dii/fii-dii.json', ba: '/screener/bench-attr.json', btm: '/screener/backtest-months.json' };
    var keys = Object.keys(urls);
    busy = Promise.all(keys.map(function (k) { return J(urls[k]); }).concat(hn.list.map(function (h) { return J('/screener/qx/' + fname(h.t) + '.json'); }))
      .concat(hn.list.map(function (h) { return b === 'ma' ? Promise.resolve(null) : J('/screener/co/' + fname(h.t) + '.json'); })))
      .then(function (all) {                       // v1.3.7: a name bought and sold since: its splits, so both orders are in today's shares
        var on = {}, sold = {}; hn.list.forEach(function (h) { on[h.t] = 1; });
        if (!hn.demo && s.ledger) s.ledger().forEach(function (r) { if (r[2] === 'S' && !on[r[1]]) sold[r[1]] = 1; });
        var ks = Object.keys(sold); all.sx = {}; all.sc = {};        // v1.4.5: and its closes, for a sale recorded without a price
        return Promise.all(ks.map(function (t) { return J('/screener/qx/' + fname(t) + '.json').then(function (q) { if (q && q.x) all.sx[t] = q.x; if (q && q.c) all.sc[t] = q.c; }); })).then(function () { return all; });
      })
      .then(function (all) {
        var d = { sx: all.sx, sc: all.sc }; keys.forEach(function (k, i) { d[k] = all[i]; });
        var n = hn.list.length, qx = all.slice(keys.length, keys.length + n), co = all.slice(keys.length + n);
        if (busyKey !== key) return busy;            // the book changed while these were loading: the newer build is the answer
        M = compute(b, hn, d, qx, co); M.key = key;
        lastFetch = { b: b, d: d, qx: qx, co: co, hn: hn };
        busy = null;
        return M;
      });
    return busy;
  }

  function compute(b, hn, d, qx, co) {
    var s = S(), base = d.base || {}, ses = base.sessions || [], N = ses.length;
    var m = { b: b, d: d, base: base, ses: ses, demo: hn.demo, src: hn.src, amount: s.amount(), names: [], warn: [], lost: hn.src === 'model' && !!(s.lost && s.lost()) };      // v1.4.9: lost = the saved holdings did not load, which is not the same as none
    var bc = base.bench && base.bench[b] ? base.bench[b].c : null;
    m.bname = base.bench && base.bench[b] ? base.bench[b].name : '';
    if (!N || !bc) { m.fail = 'The price history could not be loaded. Try again in a minute.'; return m; }
    m.bc = bc; m.rb = rets(bc);
    // each name: its closes, its value today and its weight
    hn.list.forEach(function (h, i) {
      var q = qx[i] || null, c = q && q.c ? q.c : null, last = null, xs = (q && q.x) || [];
      /* v1.3.7: a split whose ex-date is after the last official close is not in these prices yet, though the shares held
         already count it: the closes go on the new footing here, until the evening's file does the same */
      var due = c && s.splitsAfter ? s.splitsAfter(h.t, ses[N - 1]) : [], adj = due.reduce(function (a, z) { return a * z[1]; }, 1);
      if (adj !== 1) { c = c.map(function (v) { return ok(v) ? v / adj : v; }); xs = xs.concat(due); }
      if (c) for (var k = c.length - 1; k >= 0; k--) if (ok(c[k])) { last = c[k]; break; }
      var live = s.demo() ? 0 : (h.y ? s.live(h.y) : 0), px = live || last || h.px || h.p;
      if (live) m.liveN = (m.liveN || 0) + 1; else if (h.y && !s.demo()) m.waitN = (m.waitN || 0) + 1;
      var x = { t: h.t, n: h.n, ind: h.ind, q: h.q, p: h.p, px: px, last: last, val: h.q * px, c: c, s: q && q.s, f: q && q.f, trk: q && q.p, spl: xs, co: co[i] || null, listPx: h.listPx };
      if (b === 'ma') x.cls = MA_CLASS[x.t] || 'Other';
      x.r = c && c.length === N ? rets(c) : null;
      x.have = x.r ? x.r.filter(ok).length : 0;
      m.names.push(x);
    });
    var tot = m.names.reduce(function (a, x) { return a + x.val; }, 0);
    m.value = tot;
    /* v1.3.7: the rupees every risk figure is worked out on: what the recorded holdings are worth. A list with nothing recorded
       yet, and the sample, are on the amount under "Investing". It was always that amount, so raising it before placing the
       orders multiplied the loss shown. */
    m.amt = m.src === 'held' ? tot : (m.amount || tot);
    m.names.forEach(function (x) { x.w = tot > 0 ? x.val / tot : 1 / m.names.length; });
    m.names.sort(function (a, z) { return z.w - a.w; });
    var n = m.names.length; if (!n) { m.fail = 'No holdings to analyse yet.'; return m; }
    // portfolio returns "as held today": today's weights over the window; a day a name has no close uses the benchmark's
    var T = N - 1, short = 0;
    m.rp = []; m.X = [];
    for (var t = 0; t < T; t++) {
      var rp = 0, row = [];
      m.names.forEach(function (x) { var r = x.r && ok(x.r[t]) ? x.r[t] : (ok(m.rb[t]) ? m.rb[t] : 0); rp += x.w * r; row.push(r); });
      m.rp.push(rp); m.X.push(row);
    }
    m.names.forEach(function (x) { if (x.have < T - 5) short++; x.shortHist = x.have < T - 5; });
    m.short = short;
    m.asof = ses[N - 1];
    // Q1 / Q2
    var rp = m.rp, rb = m.rb, rf = ((base.rf && base.rf.pct) || 6) / 100;
    m.vol = sd(rp) * Math.sqrt(252); m.bvol = sd(rb) * Math.sqrt(252);
    m.beta = beta(rp, rb); m.r2 = Math.pow(corr(rp, rb), 2);
    var act = rp.map(function (r, i) { return ok(rb[i]) ? r - rb[i] : null; });
    m.te = sd(act) * Math.sqrt(252);
    m.win = [20, 60, 126, 252].map(function (k) { return { k: k, p: sd(rp.slice(-k)) * Math.sqrt(252), b: sd(rb.slice(-k)) * Math.sqrt(252) }; });
    var dn = rp.map(function (r) { return Math.min(r - rf / 252, 0); });
    m.ddev = Math.sqrt(mean(dn.map(function (x) { return x * x; }))) * Math.sqrt(252);
    m.worstDay = Math.min.apply(null, rp);
    var wk = [], mo = []; for (t = 0; t + 5 <= T; t++) wk.push(compound(rp, t, t + 5)); for (t = 0; t + 21 <= T; t++) mo.push(compound(rp, t, t + 21));
    m.worstWeek = Math.min.apply(null, wk); m.worstMonth = Math.min.apply(null, mo);
    var mm = moments(rp); m.skew = mm.skew; m.kurt = mm.kurt;
    m.V = path(rp); m.Vb = path(rb); m.dds = drawdowns(m.V).slice(0, 3); m.mdd = m.dds.length ? m.dds[0].d : 0; m.bmdd = (drawdowns(m.Vb)[0] || { d: 0 }).d;
    m.ret = m.V[m.V.length - 1] - 1; m.bret = m.Vb[m.Vb.length - 1] - 1;
    var ann = Math.pow(1 + m.ret, 252 / T) - 1;
    m.sharpe = sharpeOf(rp, rf, 252); m.sortino = sortinoOf(rp, rf, 252); m.calmar = m.mdd ? ann / Math.abs(m.mdd) : NaN;
    // VaR and ES
    var mu = mean(rp), sg1 = sd(rp), sk = m.skew, ku = m.kurt;
    function cf(z) { return z + (z * z - 1) * sk / 6 + (z * z * z - 3 * z) * ku / 24 - (2 * z * z * z - 5 * z) * sk * sk / 36; }
    /* v1.3.0 F1: today's names were chosen after the year they are replayed over, and rose in it, so the replay's
       average return is hindsight. Every risk figure here takes that drift out: history VaR and shortfall on the
       de-meaned returns, the normal and Cornish-Fisher figures at zero drift, the month on de-meaned 21-session runs. */
    var rd = rp.map(function (r) { return r - mu; }), mo21 = [];
    for (t = 0; t + 21 <= T; t++) mo21.push(compound(rd, t, t + 21));
    m.drift = mu * 252;
    m.vars = [[0.95, -1.6449], [0.99, -2.3263]].map(function (p) {
      var hd = -quant(rd, 1 - p[0]), hm = -quant(mo21, 1 - p[0]);
      var es = -mean(rd.filter(function (r) { return r <= -hd; }));
      return { p: p[0], hist: hd, norm: -(p[1] * sg1), cf: -(cf(p[1]) * sg1), histM: hm, normM: -(p[1] * sg1 * Math.sqrt(21)), es: es };
    });
    m.var95 = m.vars[0].hist;
    /* v1.3.7: the page used to count the days worse than this line in the very days it was drawn from, which is 1 in 20 by
       construction and checks nothing. Now each day is held against a line drawn from the 126 sessions before it. */
    var hit = 0, tried = 0;
    for (t = 126; t < T; t++) { var bf = rp.slice(t - 126, t), mb = mean(bf); tried++; if (rp[t] < quant(bf.map(function (r) { return r - mb; }), 0.05)) hit++; }
    m.oos = tried >= 60 ? { n: tried, hit: hit } : null;
    // market sensitivity
    var up = [], upb = [], dw = [], dwb = [];
    rp.forEach(function (r, i) { if (!ok(rb[i])) return; if (rb[i] > 0) { up.push(r); upb.push(rb[i]); } else if (rb[i] < 0) { dw.push(r); dwb.push(rb[i]); } });
    m.upBeta = beta(up, upb); m.dnBeta = beta(dw, dwb); m.upCap = mean(up) / mean(upb); m.dnCap = mean(dw) / mean(dwb);
    m.roll = []; for (t = 60; t <= T; t++) m.roll.push(beta(rp.slice(t - 60, t), rb.slice(t - 60, t)));
    m.vroll = []; m.vrollB = []; m.croll = [];      // v1.4.9: the risk through the year, over the same 60 sessions
    for (t = 60; t <= T; t++) { m.vroll.push(sd(rp.slice(t - 60, t)) * Math.sqrt(252)); m.vrollB.push(sd(rb.slice(t - 60, t)) * Math.sqrt(252)); m.croll.push(avgCorrAt(m.names, t - 60, t)); }
    var b60 = 0, wb = 0, B = d.beta && d.beta.rows ? d.beta.rows : {};
    m.names.forEach(function (x) { var r = B[x.t]; x.b60 = r && ok(r[0]) ? r[0] : NaN; if (ok(x.b60)) { b60 += x.w * x.b60; wb += x.w; } });
    m.beta60 = wb > 0.5 ? b60 / wb : NaN; m.beta60cov = wb;
    // covariance, risk shares, bets
    var L = lw(m.X); m.cov = L.S; m.shrink = L.delta;
    var w = m.names.map(function (x) { return x.w; }), Sw = m.cov.map(function (r) { return r.reduce(function (a, v, j) { return a + v * w[j]; }, 0); });
    var pv = Sw.reduce(function (a, v, i) { return a + v * w[i]; }, 0), psd = Math.sqrt(pv);
    m.names.forEach(function (x, i) { x.rs = w[i] * Sw[i] / pv; x.mr = Sw[i] / psd * Math.sqrt(252); x.vol = Math.sqrt(m.cov[i][i] * 252); });
    m.indRisk = {}; m.names.forEach(function (x) { var k = indKey(x); m.indRisk[k] = (m.indRisk[k] || 0) + x.rs; });
    var top3 = m.names.slice().sort(function (a, z) { return z.rs - a.rs; }).slice(0, 3); m.top3 = top3.reduce(function (a, x) { return a + x.rs; }, 0);
    m.R = m.cov.map(function (r, i) { return r.map(function (v, j) { return v / Math.sqrt(m.cov[i][i] * m.cov[j][j]); }); });
    var sr2 = 0, sAvg = 0, cAvg = 0; for (var i = 0; i < n; i++) for (var j = 0; j < n; j++) { sr2 += m.R[i][j] * m.R[i][j]; if (i < j) { sAvg += m.R[i][j]; cAvg++; } }
    m.avgCorr = cAvg ? sAvg / cAvg : NaN; m.pr = n * n / sr2;
    m.apart = m.names.reduce(function (a, x, i2) { return a + x.w * sd(m.X.map(function (r) { return r[i2]; })); }, 0) * Math.sqrt(252);
    m.dr = m.apart / m.vol;                   // v1.3.7: over the volatility the page prints, not the shrunk matrix's own
    m.effN = 1 / w.reduce(function (a, v) { return a + v * v; }, 0);
    m.names.forEach(function (x, i2) {
      x.rhoB = corr(m.X.map(function (r) { return r[i2]; }), rb);
      var rest = m.X.map(function (r, t2) { var s2 = 0, ws = 0; r.forEach(function (v, k) { if (k !== i2) { s2 += w[k] * v; ws += w[k]; } }); return ws ? s2 / ws : 0; });
      x.rhoRest = corr(m.X.map(function (r) { return r[i2]; }), rest);
    });
    // v1.3.0 F4: the heat map and the "most alike" lists show the sample correlations (pairwise, real closes only);
    // the shrunk matrix stays for the risk sums
    m.Rs = m.names.map(function (a) { return m.names.map(function (z) { return a === z ? 1 : pairCorr(a.r, z.r); }); });
    m.sig = 2 / Math.sqrt(T);
    m.cl = cluster(m.Rs.map(function (row) { return row.map(function (v) { return ok(v) ? v : 0; }); }));
    // market vs stock-specific (v1.3.0 F3: replaces the participation-ratio "bets" headline)
    m.mktShare = m.r2; m.spec = 1 - m.r2;
    var sv0 = m.names.map(function (x) { var rb2 = ok(x.rhoB) ? x.rhoB * x.rhoB : 0; return x.w * x.w * x.vol * x.vol * (1 - rb2); }), svT = sv0.reduce(function (a, v) { return a + v; }, 0);
    m.specN = svT > 0 ? Math.exp(-sv0.reduce(function (a, v) { var q = v / svT; return a + (q > 0 ? q * Math.log(q) : 0); }, 0)) : NaN;
    // active share against the benchmark's constituents
    var cons = base.cons && base.cons[b];
    if (cons && b !== 'ma') {
      var as = 0, seen = {};
      m.names.forEach(function (x) { as += Math.abs(x.w - (cons[x.t] || 0)); seen[x.t] = 1; });
      Object.keys(cons).forEach(function (k) { if (!seen[k]) as += cons[k]; });
      m.active = as / 2;
    }
    // Q3: holdings-based tilts. v1.4.4: only a stand-in for the risk model's, which replace them once its file is in (tiltsFrom, below)
    var fc = base.fcols || [], ref = base.ref && base.ref[b];
    if (ref && b !== 'ma') m.tilts = STYLE.map(function (st) {
      var k = fc.indexOf(st[0]); if (k < 0 || !ref[k]) return null;
      var mu2 = ref[k][0], s2 = ref[k][1], sum = 0, ws = 0;
      m.names.forEach(function (x) { var v = x.f && x.f[k]; if (!ok(v) || !(s2 > 0)) return; var z = Math.max(-3, Math.min(3, (v - mu2) / s2)); sum += x.w * z; ws += x.w; });
      if (ws < 0.5) return { k: st[0], name: st[1], z: NaN, cov: ws };
      return { k: st[0], name: st[1], hint: st[2], z: (st[3] || 1) * sum / ws, cov: ws };
    }).filter(Boolean);
    // Q3: returns-based style
    var n100 = base.bench && base.bench.n100 ? rets(base.bench.n100.c) : null, stl = base.style || {};
    if (n100) {
      var spread = function (c) { var r = rets(c); return r.map(function (v, i3) { return ok(v) && ok(n100[i3]) ? v - n100[i3] : null; }); };
      var cols = [rb], names = ['Market (' + (m.bname || 'index') + ')'];
      [['mom', 'Momentum'], ['qual', 'Quality'], ['val', 'Value'], ['lowvol', 'Low volatility']].forEach(function (p) { if (stl[p[0]] && stl[p[0]].c) { cols.push(spread(stl[p[0]].c)); names.push(p[1]); } });
      if (base.bench.sm && b !== 'sm') { cols.push(spread(base.bench.sm.c)); names.push('Size (small − large)'); }
      var reg = ols(rp, cols);
      if (reg) {
        m.reg = { names: names, b: reg.b.slice(1), se: reg.se.slice(1), r2: reg.r2, alpha: reg.b[0] };
        /* v1.3.7: the market's part is what it explains on its own (R², the tile beside it); styles are what they add to
           that. Before, it was the market's loading squared, which gave the same words two different figures. */
        m.split = { mkt: m.r2, styles: Math.max(0, reg.r2 - m.r2), size: names.length > 1 && /^Size/.test(names[names.length - 1]) };
        m.split.spec = Math.max(0, 1 - m.split.mkt - m.split.styles);
        m.resid = sd(reg.resid);
      }
      // the shocks (Q9): the market and size, and momentum
      var szr = base.bench.sm ? spread(base.bench.sm.c) : null;
      var r1 = szr ? ols(rp, [n100, szr]) : null; if (r1) m.szReg = { bm: r1.b[1], bs: r1.b[2], se: sd(r1.resid) };
      if (stl.mom && stl.mom.c) { var r3 = ols(rp, [rb, spread(stl.mom.c)]); if (r3) { m.momB = r3.b[2]; m.momSe = sd(r3.resid); } }
      var n50 = base.bench.ma ? rets(base.bench.ma.c) : null; if (n50) { m.b50 = beta(rp, n50); m.b50se = sd(rp) * Math.sqrt(1 - Math.pow(corr(rp, n50), 2)); }
    }
    // per-name figures for the sheet
    var SIG = d.sig && d.sig.rows ? d.sig.rows : {}, sc = d.sig && d.sig.cols ? d.sig.cols : [];
    var ix = function (k) { return sc.indexOf(k); }, iAdv = ix('adv'), iMc = ix('mc');
    var mcs = []; Object.keys(SIG).forEach(function (k) { var v = SIG[k][iMc]; if (ok(v)) mcs.push(v); }); mcs.sort(function (a, z) { return z - a; });
    var ser = base.series || {};
    m.names.forEach(function (x) {
      var g = SIG[x.t] || [];
      x.adv = ok(g[iAdv]) ? g[iAdv] : NaN; x.mc = ok(g[iMc]) ? g[iMc] : (x.co && x.co.market_cap_cr) || NaN;
      x.rank = ok(x.mc) ? mcs.filter(function (v) { return v > x.mc; }).length + 1 : NaN;
      x.size = !ok(x.rank) ? '—' : x.rank <= 100 ? 'Large' : x.rank <= 250 ? 'Mid' : 'Small';
      x.series = ser[x.t] || 'EQ';
      x.posAdv = ok(x.adv) && x.adv > 0 ? (x.val / 1e7) / x.adv : NaN;
      x.exit20 = ok(x.posAdv) ? x.posAdv / 0.2 : NaN; x.exit10 = ok(x.posAdv) ? x.posAdv / 0.1 : NaN;
      var sdD = x.vol / Math.sqrt(252); x.impact = ok(x.posAdv) && ok(sdD) ? sdD * Math.sqrt(x.posAdv) : NaN;
      var c = x.c || [];
      function back(k) { var a = c[c.length - 1 - k], z = c[c.length - 1]; return ok(a) && ok(z) && a > 0 ? z / a - 1 : NaN; }
      function avg(k) { var sl = c.slice(-k).filter(ok); return sl.length >= k * 0.8 ? mean(sl) : NaN; }
      x.r1 = back(21); x.r3 = back(63); x.r12 = back(N - 1);
      var a50 = avg(50), a100 = avg(100); x.v50 = ok(a50) && x.last ? x.last / a50 - 1 : NaN; x.v100 = ok(a100) && x.last ? x.last / a100 - 1 : NaN;
      var hi6 = Math.max.apply(null, c.slice(-126).filter(ok).concat([0])); x.fh6 = hi6 > 0 && x.last ? x.last / hi6 - 1 : NaN;
      var b3 = bc[N - 64] && bc[N - 1] ? bc[N - 1] / bc[N - 64] - 1 : NaN; x.r3b = ok(x.r3) && ok(b3) ? x.r3 - b3 : NaN;
      x.v120 = x.r ? sd(x.r.slice(-120)) * Math.sqrt(252) : NaN;
      x.mdd = x.r ? (drawdowns(path(x.r))[0] || { d: 0 }).d : NaN;
      var pr = base.peers && x.co ? base.peers[x.co.industry] : null; x.peer = pr || null;
    });
    // Q8 portfolio fundamentals
    function hmean(key, inv) {                  // harmonic for ratios: 1 / Σ w (1/x) over names that have it
      var s2 = 0, ws = 0, c2 = 0; m.names.forEach(function (x) { var v = ratio(x, key); if (!ok(v)) return; c2++; if (inv) { if (v > 0) { s2 += x.w / v; ws += x.w; } else ws += x.w; } else { s2 += x.w * v; ws += x.w; } });
      if (ws < 0.4) return { v: NaN, n: c2 }; return { v: inv ? (s2 > 0 ? ws / s2 : NaN) : s2 / ws, n: c2 };
    }
    /* v1.3.0 F2: an arithmetic average lets one company with near-zero equity (ROE 1,000%+) or a tiny base (growth
       1,000%+) carry the book. ROE is now look-through (earnings over book value); earnings growth is the book's
       earnings per rupee held against a year ago; the other ratios are weighted medians. */
    function wm(key) { var c2 = 0, pr = m.names.map(function (x) { var v = ratio(x, key); if (ok(v)) c2++; return [v, x.w]; }), q = wmed(pr); return { v: c2 ? q.v : NaN, n: c2, lo: q.lo, hi: q.hi, med: 1 }; }
    m.fund = {
      pe: hmean('pe_ratio', 1), pef: hmean('pe_forward', 1), pb: hmean('pb_ratio', 1), eveb: hmean('ev_ebitda', 1), ey: hmean('earnings_yield'), fcf: hmean('fcf_yield'),
      dy: hmean('dividend_yield'), peg: wm('peg_ratio'), roce: wm('roce'), nm: wm('net_margin'), de: wm('debt_to_equity'), ic: wm('interest_coverage'),
      rg: wm('revenue_growth'), egm: wm('earnings_growth')
    };
    /* v1.4.9: earnings over book value, both from the companies that have both. It set the P/B of all 15 against the P/E of the 14
       with earnings, and read 12.2% where those 14 earn 11.7%. market_data.py does the same for the index. */
    (function () {
      var e = 0, b2 = 0, ws = 0, c2 = 0;
      m.names.forEach(function (x) { var pe = ratio(x, 'pe_ratio'), pb = ratio(x, 'pb_ratio'); if (!(pe > 0) || !(pb > 0)) return; e += x.w / pe; b2 += x.w / pb; ws += x.w; c2++; });
      m.fund.roe = { v: ws >= 0.4 ? e / b2 * 100 : NaN, n: c2, look: 1 };
    })();
    (function () {                              // aggregate earnings growth: Σ w·EY now over Σ w·EY a year ago
      var now = 0, then = 0, c2 = 0;
      m.names.forEach(function (x) { var co = x.co || {}, ey = ok(co.earnings_yield) ? co.earnings_yield : (co.pe_ratio > 0 ? 100 / co.pe_ratio : NaN), g = co.earnings_growth;
        if (!(ey > 0) || !ok(g)) return; g = Math.max(-90, Math.min(300, g)); now += x.w * ey; then += x.w * ey / (1 + g / 100); c2++; });
      m.fund.eg = { v: then > 0 ? (now / then - 1) * 100 : NaN, n: c2, agg: 1 };
    })();
    if (d.ba && d.ba.market) { m.uni = {}; Object.keys(d.ba.market).forEach(function (k) { var v = d.ba.market[k]; m.uni[k] = v == null ? NaN : v; }); }
    else if (d.sig && d.sig.rows) {
      var uni = { pe: [], pb: [], roe: [] }; Object.keys(SIG).forEach(function (k) { var g = SIG[k]; if (ok(g[ix('pe')]) && g[ix('pe')] > 0) uni.pe.push(g[ix('pe')]); if (ok(g[ix('pb')]) && g[ix('pb')] > 0) uni.pb.push(g[ix('pb')]); if (ok(g[ix('roe')])) uni.roe.push(g[ix('roe')]); });
      m.uni = { pe: quant(uni.pe, 0.5), pb: quant(uni.pb, 0.5), roe: quant(uni.roe, 0.5) };
    }
    m.bstats = benchStats(b, d.ba);
    // Q9 stress
    var win = base.windows || [], long = base.long && base.long[b];
    /* v1.3.7: a name's own fall; for a fund from before it was listed, what it tracks (in rupees); otherwise its beta times
       the NIFTY 50's fall, the index that beta is measured to (it was multiplied by the book's own index before) */
    var n5 = (base.long && base.long.ma) || {};
    m.stress = win.map(function (wi, k) {
      var tot2 = 0, est = 0, trk = 0, lb = long && long[wi.k] ? long[wi.k].r : null, f5 = n5[wi.k] ? n5[wi.k].r : null;
      m.names.forEach(function (x) {
        var r = x.s && ok(x.s[k]) ? x.s[k] : null;
        if (r == null && x.trk && ok(x.trk[k])) { r = x.trk[k]; trk += x.w; }
        else if (r == null) { r = ok(x.b60) && ok(f5) ? Math.max(-0.95, x.b60 * f5) : lb; est += x.w; }
        tot2 += x.w * (ok(r) ? r : 0);
      });
      return { label: wi.label, from: wi.from, to: wi.to, r: tot2, est: est, trk: trk, b: long && long[wi.k] ? long[wi.k].r : NaN, back: long && long[wi.k] ? long[wi.k].back : NaN };
    });
    // Q4 attribution since the rebalance (members only)
    m.attr = attribution(m, d.ba, b);
    if (b === 'ma') m.mix = mix(m);
    return m;
  }
  /* v1.3.7 — MULTIASSET BY ASSET CLASS: weight, value, the list's weight, its share of the risk, and how it moved over the
     year. One function, so the view and the PDF print the same figures. */
  function mix(m) {
    var G = {}, T = {}, tv = 0, o = { usd: 0, drift: NaN };
    try { T = (m.src === 'held' && S().targets()) || {}; } catch (e) {}
    var on = Object.keys(T).filter(function (t) { return T[t].q > 0 && T[t].price > 0; }); on.forEach(function (t) { tv += T[t].q * T[t].price; });
    function g0(k) { return (G[k] = G[k] || { k: k, w: 0, val: 0, rs: 0, tgt: 0, has: [] }); }
    m.names.forEach(function (x, i) { var g = g0(x.cls); g.w += x.w; g.val += x.val; g.rs += x.rs; g.has.push(i); if (DOLLAR[x.cls]) o.usd += x.w; });
    if (tv > 0) { on.forEach(function (t) { g0(MA_CLASS[t] || 'Other').tgt += T[t].q * T[t].price / tv; }); o.drift = 0; }
    o.rows = AC.map(function (a) { if (G[a[0]]) G[a[0]].id = a[1]; return G[a[0]]; }).filter(Boolean);
    o.rows.forEach(function (g) {
      if (tv > 0) o.drift += Math.abs(g.w - g.tgt) / 2;
      if (!(g.w > 0)) { g.vol = g.y1 = g.rho = g.rest = NaN; return; }
      var r = m.X.map(function (row) { return g.has.reduce(function (a, i) { return a + m.names[i].w * row[i]; }, 0) / g.w; });
      g.vol = sd(r) * Math.sqrt(252); g.y1 = compound(r, 0, r.length); g.m1 = compound(r, r.length - 21, r.length); g.m3 = compound(r, r.length - 63, r.length); g.rho = corr(r, m.rb);
      g.holds = g.has.map(function (i) { return (MA_FUND[m.names[i].t] || [m.names[i].n])[0].replace(/^the (Nifty (?=Next|Midcap|Smallcap))?/, ''); }).join(', ');
    });
    return o;
  }
  /* v1.3.7: a bank's debt is its raw material and its cash flow is its lending, so these five say nothing there: left out
     for financial companies, here and in the index's and the market's figures (screener/market_data.py NOFIN) */
  var NOFIN = { ev_ebitda: 1, fcf_yield: 1, roce: 1, debt_to_equity: 1, interest_coverage: 1 };
  function finco(x) { return !!(x.co && x.co.sector === 'Financial Services'); }
  function ratio(x, k) { return x.co && !(NOFIN[k] && finco(x)) ? x.co[k] : undefined; }
  /* v1.4.6: a company's own row and its own checks. The sector also holds exchanges, depositories, rating agencies and fund houses, whose
     debt and cash flow read like any company's: MCX was called a lender, and went without four of the six red flags. A broker or a wealth
     manager that borrows much lends it on to its clients, so it stays with the lenders. */
  function lender(x) {
    var co = x.co || {}, i = String(co.industry || '');
    return /^(Banks|Credit Services|Mortgage Finance|Financial Conglomerates|Insurance(?! Brokers))/.test(i) ||
      finco(x) && (!i || /^(Capital Markets|Asset Management)$/.test(i) && co.debt_to_equity > 25);
  }
  function indKey(x) { if (x.cls) return x.cls; var k = String(x.ind || (x.co && x.co.sector) || '').trim(); return NSE_IND[k.toLowerCase()] || k || 'Other'; }
  function benchStats(b, ba) {
    if (ba && ba.fund && ba.fund[b]) { var o = { mixed: b === 'lm' ? 1 : 0 }; Object.keys(ba.fund[b]).forEach(function (k) { var v = ba.fund[b][k]; o[k] = v == null ? NaN : v; }); return o; }
    if (!ba || !ba.legs) return null;
    if (b === 'sm') return ba.legs['NIFTYSMLCAP250.NS'] ? ba.legs['NIFTYSMLCAP250.NS'].stats : null;
    if (b === 'lm') { var a = ba.legs['^CNX100'], z = ba.legs['NIFTYMIDCAP150.NS']; if (!a || !z) return null; return { pe: (a.stats.pe + z.stats.pe) / 2, pb: (a.stats.pb + z.stats.pb) / 2, roe: (a.stats.roe + z.stats.roe) / 2, mixed: 1 }; }
    return ba.legs['^CNX100'] ? ba.legs['^CNX100'].stats : null;
  }
  function benchInd(b, ba) {
    if (!ba || !ba.legs) return null;
    if (b === 'sm') { var l = ba.legs['NIFTYSMLCAP250.NS']; return l ? { ind: l.industries, r: l.r_index } : null; }
    if (b !== 'lm') return null;
    var a = ba.legs['^CNX100'], z = ba.legs['NIFTYMIDCAP150.NS']; if (!a || !z) return null;
    var out = {}, keys = {}; Object.keys(a.industries).concat(Object.keys(z.industries)).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) { var p = a.industries[k] || { w: 0, r: 0 }, q = z.industries[k] || { w: 0, r: 0 }, w = (p.w + q.w) / 2; out[k] = { w: w, r: w > 0 ? (p.w * p.r + q.w * q.r) / (p.w + q.w) : 0 }; });
    return { ind: out, r: (a.r_index + z.r_index) / 2 };
  }
  function attribution(m, ba, b) {
    var bi = benchInd(b, ba); if (!bi || !ba.rebalance_date) return null;
    var i0 = -1; for (var i = m.ses.length - 1; i >= 0; i--) if (m.ses[i] <= ba.rebalance_date) { i0 = i; break; }
    if (i0 < 0 || i0 >= m.ses.length - 1) return null;
    var groups = {}, tw = 0;
    m.names.forEach(function (x) {
      var c = x.c, a = c && c[i0], z = x.last; if (!ok(a) || !ok(z) || a <= 0) return;
      var w0 = x.q * a; tw += w0; x.rc = z / a - 1; x.w0 = w0;
      var k = indKey(x); (groups[k] = groups[k] || { w: 0, rw: 0, names: [] }); groups[k].w += w0; groups[k].rw += w0 * x.rc; groups[k].names.push(x);
    });
    if (!(tw > 0)) return null;
    var Rp = 0, rows = [], Rb = 0, bw = 0, tot = { a: 0, s: 0, i: 0 };
    Object.keys(bi.ind).forEach(function (k) { bw += bi.ind[k].w; Rb += bi.ind[k].w * bi.ind[k].r; });
    Rb = bw > 0 ? Rb / bw / 100 : 0;
    var all = {}; Object.keys(groups).concat(Object.keys(bi.ind)).forEach(function (k) { all[k] = 1; });
    Object.keys(all).forEach(function (k) {
      var g = groups[k], wp = g ? g.w / tw : 0, bj = bi.ind[k], wbj = bj ? bj.w / bw : 0, rbj = bj ? bj.r / 100 : Rb, rpj = g && g.w ? g.rw / g.w : rbj;   // v1.3.5: an industry you don't hold has no selection, only allocation
      var alloc = (wp - wbj) * (rbj - Rb), sel = wbj * (rpj - rbj), inter = (wp - wbj) * (rpj - rbj);
      Rp += wp * rpj; tot.a += alloc; tot.s += sel; tot.i += inter;
      if (wp > 0 || wbj > 0.02) rows.push({ k: k, wp: wp, wb: wbj, rp: g ? rpj : NaN, rb: rbj, alloc: alloc, sel: sel, inter: inter });
    });
    rows.sort(function (a, z) { return Math.abs(z.alloc + z.sel + z.inter) - Math.abs(a.alloc + a.sel + a.inter); });
    m.names.forEach(function (x) { x.contrib = ok(x.rc) ? x.w0 / tw * x.rc : NaN; });
    /* v1.3.5: the index's return is NSE's own (the TRI series), not the sum over its industries. That sum uses today's
       weights, so it overstates the index in a month its winners grew; the difference is its own line, `gap`. */
    var b0 = m.bc && m.bc[i0], b1 = null; for (var j = m.bc ? m.bc.length - 1 : -1; j > i0; j--) if (ok(m.bc[j])) { b1 = m.bc[j]; break; }
    var Rt = ok(b0) && b0 > 0 && ok(b1) ? b1 / b0 - 1 : Rb;
    return { from: m.ses[i0], to: m.ses[m.ses.length - 1], rows: rows, Rp: Rp, Rb: Rt, gap: Rb - Rt, tot: tot };
  }

  /* ── drawing ───────────────────────────────────────────────────────────────────────────────────────── */
  function spark(v, wdt, hgt, opt) {
    opt = opt || {}; var a = v.filter(ok); if (a.length < 2) return '';
    var lo = opt.lo != null ? opt.lo : Math.min.apply(null, a), hi = opt.hi != null ? opt.hi : Math.max.apply(null, a); if (hi === lo) hi = lo + 1;
    var pts = v.map(function (y, i) { return ok(y) ? (i / (v.length - 1) * wdt).toFixed(1) + ',' + (hgt - (y - lo) / (hi - lo) * hgt).toFixed(1) : null; }).filter(Boolean);
    var area = opt.fill ? '<path d="M0,' + (hgt - (0 - lo) / (hi - lo) * hgt).toFixed(1) + ' L' + pts.join(' L') + ' L' + wdt + ',' + (hgt - (0 - lo) / (hi - lo) * hgt).toFixed(1) + 'Z" class="q-area' + (opt.up ? ' q-aup' : '') + '"/>' : '';
    return '<svg class="q-spark" viewBox="0 0 ' + wdt + ' ' + hgt + '" preserveAspectRatio="none" role="img" aria-label="' + esc(opt.label || '') + '">' + area + '<polyline points="' + pts.join(' ') + '" class="' + (opt.cls || 'q-line') + '"/>' + (opt.extra || '') + '</svg>';
  }
  function bar(v, max, cls) { var w = Math.max(0, Math.min(100, Math.abs(v) / max * 100)); return '<span class="q-bar"><span class="' + (cls || '') + '" style="width:' + w.toFixed(1) + '%"></span></span>'; }
  function dbar(z) {                         // a diverging bar, the index at the centre, ±3 at the ends
    if (!ok(z)) return '<span class="q-dbar q-na">—</span>';
    var w = Math.min(50, Math.abs(z) / 3 * 50);
    return '<span class="q-dbar"><span class="q-dmid"></span><span class="' + (z < 0 ? 'q-dneg' : 'q-dpos') + '" style="' + (z < 0 ? 'right:50%' : 'left:50%') + ';width:' + w.toFixed(1) + '%"></span></span>';
  }
  function hiLo(v, u) {                       // v1.3.7: a small line with no axis gets its figures in words
    var a = v.filter(ok); if (a.length < 2) return ''; var d = u === '%' ? 0 : 2; return ': ' + f1(a[a.length - 1], d) + u + ' now, between ' + f1(Math.min.apply(null, a), d) + u + ' and ' + f1(Math.max.apply(null, a), d) + u;
  }
  function word(z) { var a = Math.abs(z); return !ok(z) ? '—' : a >= 1 ? 'strong' : a >= 0.35 ? 'mild' : 'none'; }
  function card(id, title, body, opt) {
    opt = opt || {};
    return '<section class="q-card" id="' + id + '" aria-labelledby="' + id + '-h" data-sec="' + id + '">' +
      '<div class="q-ch"><h2 id="' + id + '-h">' + esc(title) + '</h2>' + (opt.stamp ? '<span class="q-stamp">' + seps(opt.stamp) + '</span>' : '') + '</div>' +
      sepLi(body) + (opt.reading ? '<p class="q-read">' + opt.reading + '</p>' : '') +
      '<p class="q-ask"><a href="' + WA + '?text=' + encodeURIComponent('Hi Sagar, a question about the Quant view: ' + title) + '" target="_blank" rel="noopener" data-q="ask" data-l="' + esc(id) + '">Ask Sagar about this ↗</a></p></section>';
  }
  function lock(id, title, what) {
    return '<section class="q-card q-lock" id="' + id + '" aria-labelledby="' + id + '-h" data-sec="' + id + '"><div class="q-ch"><h2 id="' + id + '-h">' + esc(title) + '</h2><span class="q-stamp">Members</span></div>' +
      '<p class="q-p">' + what + '</p><p class="q-p"><b>Members see this on their own money.</b></p><div class="q-act"><a class="s2-btn s2-pri" href="/signup.html" data-q="lock" data-l="' + id + '">Get started</a></div></section>';
  }
  function tiles(m) {
    var amt = m.amt, v = m.vars[0], ma = m.b === 'ma';
    var T = [['Volatility', pc(m.vol), 'Index ' + pc(m.bvol), 'vol'], ['Beta', f1(m.beta, 2), 'to the ' + shortB(m), 'beta'], ['Tracking error', pc(m.te), 'a year', 'te'],
             [ma ? 'Explained by the index' : 'How much is the market', pc(m.r2, 0), 'R² with the ' + shortB(m), ma ? 'r2ma' : 'r2'], ['1-day VaR (95%)', inr(v.hist * amt), pc(v.hist) + ' of ' + lakh(amt), 'var'], ['Max drawdown', pc(m.mdd), 'Index ' + pc(m.bmdd), 'mdd']]
      .concat(ma ? [['Average correlation', f1(m.avgCorr, 2), 'between the funds', 'corr'], ['Diversification ratio', f1(m.dr, 2), 'spreading takes out ' + pc(1 - 1 / m.dr, 0) + ' of the swings', 'dr']]   // v1.3.7: "stock-specific" and "days to exit" say nothing about index funds
        : [['Stock-specific risk', pc(m.split ? m.split.spec : m.spec, 0), 'market and styles ' + pc(m.split ? 1 - m.split.spec : m.r2, 0) + (ok(m.specN) ? ' · rests on about ' + f1(m.specN, 0) + ' names' : ''), 'spec'], ['Days to exit', exitTile(m), 'the slowest name, at 20% of a day’s trading', 'exit']]);
    return '<div class="q-tiles">' + T.map(function (t) { return '<div class="q-tile"><div class="q-tk">' + nb(t[0]) + ' ' + tip(t[3], t[0]) + '</div><div class="q-tv" data-cnt>' + t[1] + '</div><div class="q-ts">' + seps(esc(t[2])) + '</div></div>'; }).join('') + '</div>';
  }
  function exitTile(m) { var mx = 0, any = false; m.names.forEach(function (x) { if (ok(x.exit20)) { any = true; mx = Math.max(mx, x.exit20); } }); return any ? (mx < 0.1 ? 'under 0.1' : f1(mx, mx < 10 ? 1 : 0)) : '—'; }
  /* v1.4.6: on a weekend or a holiday, and before the market opens, "today's prices" are the last session's: they say which */
  function pricesOf(now) { var l = S().lastSes ? S().lastSes() : 'today'; return l === 'today' ? now || 'at today’s prices' : 'at the prices of ' + l.replace(/^on /, ''); }
  function shortB(m) { var b = String(m.bname || 'index').replace(/ TRI$/, ''); return /^Nifty \d+$/.test(b) ? b : b.replace(/^Nifty /, ''); }   // v1.3.3: "Nifty 50", not "50"
  function stamp(m) { return (m.ses.length - 1) + ' sessions to ' + day(m.asof, 1) + ' · ' + esc(m.bname) + ' · ' + (m.src === 'model' ? 'this month’s list' : 'as held today'); }   // v1.3.9: the lens adds a card and leaves this one alone, so it says what this card is

  /* ── the modules ───────────────────────────────────────────────────────────────────────────────────── */
  /* v1.3.7: the words of the risk card, said once here and read by the PDF too. The note used to say every figure takes the
     year's drift out; only VaR and shortfall do (the drawdowns, the volatility and the worst days are on real prices). */
  function replayNote(m) {
    return (m.b === 'ma' ? 'Today’s funds and weights' : 'Today’s names') + ', replayed over the past year (' + spc(m.ret, 0) + ' against the index’s ' + spc(m.bret, 0) + '): ' + (m.b === 'ma' ? 'set' : 'chosen') +
      ' after that year, so it is a picture of how they move, not of what they will make.' + (m.b === 'ma' ? '' : ' The holdings’ returns leave dividends out; the index’s count them.') +
      (m.short ? ' ' + m.short + (m.b === 'ma' ? ' fund' : ' name') + (m.short === 1 ? ' has' : 's have') + ' less than a year of closes; on the missing days ' + (m.short === 1 ? 'it is' : 'they are') + ' taken to move with the index.' : '');
  }
  function lossNote(m) {
    // v1.4.3: the move itself, a day. As "+106% over a year" (the daily moves added up) it stood beside "+181%" (the same year compounded) in the note below
    return 'The replay’s average daily move (' + spc(m.drift / 252, 2) + ') is taken out of these loss figures, so a hindsight gain cannot shrink them; a month’s figure can then be larger than the worst month above. One month: every run of 21 sessions, overlapping.';
  }
  function oosNote(m) {
    var o = m.oos; if (!o) return '';
    var e = Math.round(o.n * 0.05), w = o.hit > e * 1.6 ? ': the line has been too low lately' : o.hit < e * 0.4 ? ': the line has been cautious' : '';
    return 'Checked day by day: over the last ' + o.n + ' sessions the loss passed a 95% line drawn only from the sessions before it on <b>' + o.hit + '</b> day' + (o.hit === 1 ? '' : 's') + ', against about ' + e + ' expected' + w + '.';
  }
  function shape(m) {
    return m.kurt > 1 ? 'more big moves than a normal curve expects' + (m.skew < -0.5 ? ', most of them falls' : m.skew > 0.5 ? ', most of them rises' : ', up and down') : 'about as many big moves as a normal curve expects';
  }
  function carries(m) {
    return 'The top 3 ' + (m.b === 'ma' ? 'funds' : 'names') + ' carry <b>' + pc(m.top3, 0) + '</b> of the risk. The ' + (m.b === 'ma' ? 'Nifty 50 explains <b>' + pc(m.r2, 0) + '</b> of the daily moves; the rest comes from the other asset classes.' : 'market explains <b>' + pc(m.r2, 0) + '</b> of the daily moves; the rest is styles and the companies’ own.');
  }
  function q1(m) {
    var amt = m.amt;
    return card('q-risk', 'Risk at a glance', tiles(m) + '<p class="q-note q-replay">' + replayNote(m) + '</p>' + q2(m),
      { stamp: stamp(m), reading: (m.r2 < 0.5 ? 'When the ' + esc(shortB(m)) + ' moves 1%, this has moved about <b>' + f1(m.beta, 1) + '%</b> the same way on average, but the index explains only <b>' + pc(m.r2, 0) + '</b> of its moves' : 'Moves about <b>' + f1(m.beta, 2) + '×</b> the ' + esc(shortB(m))) +
        '. On about 1 day in 20 it has lost more than <b>' + pc(m.vars[0].hist) + '</b>: ' + inr(m.vars[0].hist * amt) + ' on ' + lakh(amt) + '.' });
  }
  function q2(m) {
    var amt = m.amt, V = m.V, U = under(V);
    var dd = m.dds.map(function (x) { return '<tr><td>' + dayP(m.ses[x.pk], m.asof) + '</td><td>' + dayP(m.ses[x.tr], m.asof) + '</td><td>' + (x.rec != null ? dayP(m.ses[x.rec], m.asof) : 'not yet') + '</td><td class="q-n q-neg">' + pc(x.d) + '</td><td class="q-n">' + (x.tr - x.pk) + '</td></tr>'; }).join('');
    var vr = m.vars.map(function (v) { return '<tr><th scope="row">' + Math.round(v.p * 100) + '%</th><td class="q-n">' + pc(v.hist) + '<small>' + inr(v.hist * amt) + '</small></td><td class="q-n">' + pc(v.norm) + '</td><td class="q-n">' + pc(v.cf) + '</td><td class="q-n">' + pc(v.histM) + '<small>' + inr(v.histM * amt) + '</small></td><td class="q-n">' + pc(v.es) + '<small>' + inr(v.es * amt) + '</small></td></tr>'; }).join('');
    var rs = m.names.slice().sort(function (a, z) { return z.rs - a.rs; });
    var mx = rs.length ? Math.max(rs[0].rs, 0.01) : 1;
    var ind = Object.keys(m.indRisk).map(function (k) { return [k, m.indRisk[k]]; }).sort(function (a, z) { return z[1] - a[1]; });
    return '<div class="q-sub"><h3>Volatility by window</h3><table class="q-t"><thead><tr><th>Window</th><th class="q-n">Portfolio</th><th class="q-n">Index</th></tr></thead><tbody>' +
      m.win.map(function (w) { return '<tr><td>' + (w.k === 252 ? '1 year' : w.k === 126 ? '6 months' : w.k + ' sessions') + '</td><td class="q-n">' + pc(w.p) + '</td><td class="q-n">' + pc(w.b) + '</td></tr>'; }).join('') +
      '</tbody></table><ul class="q-facts"><li>Downside deviation <b>' + pc(m.ddev) + '</b></li><li>Worst day <b class="q-neg">' + pc(m.worstDay) + '</b>, week <b class="q-neg">' + pc(m.worstWeek) + '</b>, month <b class="q-neg">' + pc(m.worstMonth) + '</b></li>' +
      '<li>Skew ' + f1(m.skew, 2) + ', excess kurtosis ' + f1(m.kurt, 2) + ': ' + shape(m) + '</li></ul></div>' +
      '<div class="q-sub"><h3>Risk through the year</h3><p class="q-note">' + yearNote(m) + '</p>' + duo(m.vroll, m.vrollB, 'Volatility over rolling 60-session windows: the portfolio and the index') +
      '<p class="q-legend q-leg2"><span><i class="q-lk1"></i>Your portfolio</span><span><i class="q-lk2"></i>The ' + esc(shortB(m)) + '</span></p></div>' +
      '<div class="q-sub"><h3>Drawdowns ' + tip('mdd', 'drawdown') + '</h3>' + spark(U, 600, 80, { fill: 1, hi: 0, cls: 'q-line q-neg', label: 'The portfolio below its previous high, each session of the year' }) +
      (dd ? '<div class="q-tw"><table class="q-t"><thead><tr><th>Peak</th><th>Low</th><th>Back</th><th class="q-n">Depth</th><th class="q-n">Sessions to the low</th></tr></thead><tbody>' + dd + '</tbody></table></div>' : '') + '</div>' +
      worstBox(m) +
      '<div class="q-sub"><h3>Value at risk and expected shortfall ' + tip('vares', 'value at risk and expected shortfall') + '</h3><div class="q-tw"><table class="q-t"><thead><tr><th>Level</th><th class="q-n">1 day, history</th><th class="q-n">Normal</th><th class="q-n">Cornish–Fisher</th><th class="q-n">1 month</th><th class="q-n">Shortfall ' + tip('es', 'expected shortfall') + '</th></tr></thead><tbody>' + vr + '</tbody></table></div>' +
      '<p class="q-note">' + lossNote(m) + '</p>' + (m.oos ? '<p class="q-note">' + oosNote(m) + '</p>' : '') + '</div>' +
      '<div class="q-sub"><h3>Market sensitivity</h3><ul class="q-facts"><li>Beta to the ' + esc(shortB(m)) + ', daily over the year <b>' + f1(m.beta, 2) + '</b></li>' + (ok(m.beta60) ? '<li>Beta to the Nifty 50, monthly over 60 months <b>' + f1(m.beta60, 2) + '</b></li>' : '') +
      '<li>On the index’s up days <b>' + f1(m.upBeta, 2) + '</b> · on its down days <b>' + f1(m.dnBeta, 2) + '</b></li>' +
      (m.b === 'ma' ? '<li>Return ratios (Sharpe, Sortino, Calmar, capture) are in <b>Since you started</b>, on your real path: on this replay they would only measure hindsight.</li>' : '<li>Return ratios (Sharpe, Sortino, Calmar, capture) are in <b>Since you started</b>, on your real path, and in <b>The strategy</b>, on the backtest: on this replay they would only measure hindsight.</li>') +
      (ok(m.active) ? '<li>Active share <b>' + pc(m.active, 0) + '</b> ' + tip('active', 'active share') + '</li>' : '') + '</ul>' +
      '<p class="q-note">Beta over each run of 60 sessions' + hiLo(m.roll, '') + '</p>' + spark(m.roll, 600, 60, { label: 'Beta over rolling 60-session windows' }) + '</div>' +
      '<div class="q-sub"><h3>Who carries the risk ' + tip('rshare', 'risk share') + '</h3><div class="q-two"><ul class="q-bars">' +
      rs.map(function (x) { return '<li><span class="q-bl">' + esc(x.n) + '</span>' + bar(x.rs, mx) + '<span class="q-bv">' + pc(x.rs) + '</span></li>'; }).join('') + '</ul><ul class="q-bars">' +
      ind.map(function (p) { return '<li><span class="q-bl">' + esc(p[0]) + '</span>' + bar(p[1], ind[0][1]) + '<span class="q-bv">' + pc(p[1]) + '</span></li>'; }).join('') + '</ul></div>' +
      '<p class="q-read">' + carries(m) + '</p></div>';
  }
  /* v1.4.9 — RISK THROUGH THE YEAR and THE WORST DAYS. The volatility tile is one figure for a year; these say whether it is rising or
     falling, and which days and which holdings the losses came from. Today's holdings at today's weights, as in the rest of the card. */
  function duo(a, b, label) {
    var all = a.concat(b).filter(ok), o = { lo: Math.min.apply(null, all), hi: Math.max.apply(null, all) };
    return spark(a, 600, 70, { lo: o.lo, hi: o.hi, label: label, extra: spark(b, 600, 70, { lo: o.lo, hi: o.hi, cls: 'q-line q-idx' }).replace(/^<svg[^>]*>|<\/svg>$/g, '') });
  }
  function yearNote(m) {
    var hd = function (v) { return v.map(function (x) { return x * 100; }); }, now = m.vroll[m.vroll.length - 1], more = m.vroll.filter(function (v) { return v < now; }).length / Math.max(1, m.vroll.length - 1);
    return 'Volatility over each run of 60 sessions' + hiLo(hd(m.vroll), '%') + '; it was lower in <b>' + pc(more, 0) + '</b> of them. The index' + hiLo(hd(m.vrollB), '%') + '. Average correlation between two ' + (m.b === 'ma' ? 'funds' : 'holdings') + hiLo(m.croll, '') + (m.b === 'ma' ? '.' : ': the higher it is, the less spreading helps.');
  }
  function worstDays(m, n) {
    return m.rp.map(function (r, i) { return [r, i]; }).sort(function (a, z) { return a[0] - z[0]; }).slice(0, n || 5).map(function (d) {
      var i = d[1], by = m.names.map(function (x) { return { n: x.n, r: x.r && ok(x.r[i]) ? x.r[i] : NaN, w: x.w }; }).filter(function (o) { return o.r < 0; }).sort(function (a, z) { return a.w * a.r - z.w * z.r; }).slice(0, 2);
      return { day: m.ses[i + 1], r: d[0], b: m.rb[i], by: by };
    });
  }
  function worstNote(m) {
    var R = worstDays(m, 5), k = R.filter(function (d) { return ok(d.b) && d.b < 0; }), a = mean(R.map(function (d) { return d.r; })), b = mean(R.map(function (d) { return d.b; }));
    return (k.length === R.length ? 'The index fell on all five' : 'The index fell on ' + k.length + ' of the five') + ': on average ' + pc(b) + ', against ' + pc(a) + ' here. The names are the two that took the most off that day.';
  }
  function worstBox(m) {
    var R = worstDays(m, 5), who = function (d) { return d.by.map(function (o) { return esc(shortN(o.n)) + ' ' + pc(o.r); }).join(' · '); };
    return '<div class="q-sub"><h3>The five worst days</h3><div class="q-tw"><table class="q-t q-nostack q-wd"><thead><tr><th scope="col">Day</th><th scope="col" class="q-wo">Took the most off</th><th scope="col" class="q-n">Portfolio</th><th scope="col" class="q-n">Index</th></tr></thead><tbody>' +
      R.map(function (d) { return '<tr><th scope="row">' + dayP(d.day, m.asof) + '<small class="q-nar">' + seps(who(d)) + '</small></th><td class="q-wo">' + seps(who(d)) + '</td><td class="q-n q-neg">' + pc(d.r) + '<small>' + inr(d.r * m.amt) + '</small></td><td class="q-n">' + pc(d.b) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="q-note">' + worstNote(m) + '</p></div>';
  }
  function shortN(n) { return String(n || '').replace(/ Ltd\.?$/, ''); }
  /* v1.4.4 — one set of style tilts. This card and the risk model's each worked them out, one on the spread between the
     index's own companies and one on the spread across the whole market, so "Size" read −0.33 here and −0.11 in the card
     above. The model's are the ones shown, here and in the PDF; the risk card says what each adds to the risk instead.
     The ones worked out in this file stand in only when the model can't be read. The list is drawn once it is known which,
     so no figure changes on the screen. */
  function sg2(z) { if (!ok(z)) return '—'; var t = f1(Math.abs(z), 2); return +t === 0 ? t : (z < 0 ? '−' : '+') + t; }
  function tiltNote(m) { return '0 is the ' + shortB(m) + '’s own average company, weighted by size. 1 is the usual spread between ' + (m.tiltMkt ? 'NSE' : 'its') + ' companies (one standard deviation).'; }
  function tiltBox(m) {
    if (!m.tiltOk && W.mfcQuant2) return '';
    return '<h3>Style tilts, against the index ' + tip('tilt', 'tilt') + '</h3><ul class="q-tilts">' + (m.tilts || []).map(function (t) {
      return '<li><span class="q-bl">' + esc(t.name) + '</span>' + dbar(t.z) + '<span class="q-bv">' + sg2(t.z) + ' <small>' + word(t.z) + '</small></span></li>'; }).join('') + '</ul>' +
      '<p class="q-note">' + esc(tiltNote(m)) + ' Bars run to ±3. Textbook measures on public data.</p>';
  }
  function tiltRead(m) {
    var st = (m.d.mkt && m.d.mkt.styles) || [], big = null;
    if (!m.tiltOk && W.mfcQuant2) return '';
    (m.tilts || []).forEach(function (t) { if (ok(t.z) && (!big || Math.abs(t.z) > Math.abs(big.z))) big = t; });
    var stMap = { mom12: 'momentum', roe: 'quality', ey: 'value', bp: 'value', vol120: 'lowvol' }, sw = big && st.filter(function (s2) { return s2.key === stMap[big.k]; })[0];
    return big ? (Math.abs(big.z) < 0.35 ? 'No style tilt to speak of; the largest is <b>' : 'Your strongest tilt is <b>') + esc(big.name.toLowerCase()) + '</b>, ' + sg2(big.z) + (sw ? '. NSE’s ' + esc(sw.name) + ' index is ' + (sw.m1 < 0 ? 'down ' : 'up ') + Math.abs(sw.m1).toFixed(1) + '% over the past month.' : '.') : '';
  }
  function tiltsFrom(m, model) {               // called by mfc-quant2.js when its files are in: the model's tilts, or null when there is no model
    if (model) { m.tilts = model; m.tiltMkt = 1; }
    m.tiltOk = 1;
    var c = D.getElementById('q-factors'), b = c && c.querySelector('.q-tiltbox'); if (!b) return;
    b.innerHTML = tiltBox(m); b.hidden = false;
    var r = [].filter.call(c.children, function (x) { return x.classList.contains('q-read'); })[0], t = tiltRead(m);
    if (!r && t) { r = D.createElement('p'); r.className = 'q-read'; c.insertBefore(r, c.querySelector('.q-ask')); }
    if (r) r.innerHTML = t;
  }
  /* v1.4.9: the holdings against their own average prices, beside every NSE stock's (the breadth in Market context) */
  function trendRows(m) {
    var br = (m.d.mkt && m.d.mkt.breadth) || {}, count = function (f) { var n = 0, c = 0; m.names.forEach(function (x) { var v = f(x); if (v == null) return; c++; if (v) n++; }); return [n, c]; };
    var above = function (k) { return count(function (x) { var s2 = (x.c || []).slice(-k).filter(ok); return ok(x.last) && s2.length >= k * 0.9 ? x.last > mean(s2) : null; }); };
    return [['Above 50-day average'].concat(above(50), br.above50), ['Above 200-day average'].concat(above(200), br.above200), ['Within 10% of 6-month high'].concat(count(function (x) { return ok(x.fh6) ? x.fh6 >= -0.1 : null; }), NaN)].filter(function (r) { return r[2] > 0; });
  }
  function trendNote(m) { var n = ((m.d.mkt || {}).breadth || {}).n; return 'At the closes of ' + day(m.asof, 1) + (n ? '. NSE: the share of ' + n.toLocaleString('en-IN') + ' stocks above the same average' : '') + '. Where prices stand, not a reason to trade: the list decides what is held.'; }
  function q3(m) {
    if (m.b === 'ma') return '';
    var st = (m.d.mkt && m.d.mkt.styles) || [];
    var lensRow = LENS.map(function (l) { var s2 = 0, ws = 0; m.names.forEach(function (x) { var v = x.co && x.co[l[0]]; if (ok(v)) { s2 += x.w * v; ws += x.w; } }); return [l[1], ws > 0.4 ? s2 / ws : NaN, l[2]]; });
    var tb = tiltBox(m), body = '<div class="q-sub q-tiltbox"' + (tb ? '' : ' hidden') + '>' + tb + '</div>';
    if (m.reg) body += '<div class="q-sub"><h3>Style, from the daily returns</h3><div class="q-tw"><table class="q-t q-nostack"><thead><tr><th>Driver</th><th class="q-n">Loading</th><th class="q-n">± 95%</th></tr></thead><tbody>' +
      m.reg.names.map(function (nm, i) { return '<tr><td>' + esc(nm) + '</td><td class="q-n">' + f1(m.reg.b[i], 2) + '</td><td class="q-n">' + f1(1.96 * m.reg.se[i], 2) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      (m.split ? '<p class="q-note">What explained the moves: the market <b>' + pc(m.split.mkt, 0) + '</b>, styles' + (m.split.size ? ' and size' : '') + ' on top of it <b>' + pc(m.split.styles, 0) + '</b>, the companies themselves <b>' + pc(m.split.spec, 0) + '</b>. Styles are NSE’s four style indices, each less the Nifty 100.</p>' : '') + '</div>';
    body += '<div class="q-sub"><h3>Integrity Score lenses</h3><ul class="q-bars">' + lensRow.map(function (l) { return '<li><span class="q-bl">' + l[0] + '</span><span class="q-bar"><span style="width:' + (ok(l[1]) ? l[1] : 0) + '%;background:' + l[2] + '"></span></span><span class="q-bv">' + f1(l[1], 0) + '</span></li>'; }).join('') +
      '</ul><p class="q-note">Each holding’s lens score (0–100), averaged by weight. The same lenses as on each company’s Integrity Score page.</p></div>';
    var tr = trendRows(m); if (tr.length) body += '<div class="q-sub"><h3>Trend of the holdings</h3><ul class="q-bars q-trend">' + tr.map(function (r) { return '<li><span class="q-bl">' + nb(r[0]) + '</span>' + bar(r[1] / r[2], 1) + '<span class="q-bv">' + r[1] + ' of ' + r[2] + (ok(r[3]) ? '<small>NSE ' + pc(r[3] / 100, 0) + '</small>' : '') + '</span></li>'; }).join('') + '</ul><p class="q-note">' + trendNote(m) + '</p></div>';
    if (st.length) body += '<div class="q-sub"><h3>Style weather</h3><div class="q-tw"><table class="q-t q-nostack"><thead><tr><th>Style index</th><th class="q-n">A month</th><th class="q-n">Since the rebalance</th></tr></thead><tbody>' +
      st.map(function (x) { return '<tr><td>' + esc(x.name) + '</td><td class="q-n ' + sg(x.m1) + '">' + spc(x.m1 / 100) + '</td><td class="q-n ' + sg(x.cyc) + '">' + spc(x.cyc / 100) + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
    return card('q-factors', 'Factors and style', body, { stamp: 'Holdings today · returns over ' + (m.ses.length - 1) + ' sessions',
      reading: tiltRead(m) });
  }
  function qtile(k, v, sub, cls) { return '<div class="q-tile"><div class="q-tk">' + nb(k) + '</div><div class="q-tv' + (cls ? ' ' + cls : '') + '">' + v + '</div><div class="q-ts">' + seps(sub) + '</div></div>'; }
  function hitFacts(m) {                      // v1.4.9: how many worked, and how much the best and the weakest weighed
    var a = m.attr, R = a ? m.names.filter(function (x) { return ok(x.rc) && ok(x.contrib); }) : []; if (R.length < 6) return [];
    var up = R.filter(function (x) { return x.rc > 0; }), dn = R.filter(function (x) { return x.rc < 0; }), by = R.map(function (x) { return x.contrib; }).sort(function (p, z) { return z - p; }), sum = function (v) { return v.reduce(function (p, z) { return p + z; }, 0); }, av = function (v) { return mean(v.map(function (x) { return x.rc; })); };
    var hd = R.filter(function (x) { return x.rc > a.Rb; }).length, be = function (n) { return n === 1 ? 'is' : 'are'; };
    return ['<b>' + hd + ' of ' + R.length + '</b> holdings ' + be(hd) + ' ahead of the index, <b>' + up.length + '</b> ' + be(up.length) + ' up',
      up.length && dn.length ? 'Those up have gained <b class="q-pos">' + spc(av(up)) + '</b> on average, those down have lost <b class="q-neg">' + pc(Math.abs(av(dn))) + '</b>' : '',
      'The best three added <b class="' + sg(sum(by.slice(0, 3))) + '">' + spc(sum(by.slice(0, 3)), 2) + '</b> between them, the weakest three <b class="' + sg(sum(by.slice(-3))) + '">' + spc(sum(by.slice(-3)), 2) + '</b>'].filter(Boolean);
  }
  function q4(m) {
    if (m.b === 'ma') return '';
    if (m.demo) return lock('q-attr', 'Attribution', 'What added to the return since the rebalance and what took away: industry allocation against stock selection (Brinson), and each stock’s contribution.');
    var a = m.attr; if (!a) return card('q-attr', 'Attribution', '<p class="q-p">Attribution needs the index’s industry figures since the rebalance, which aren’t in yet. They arrive with the evening data.</p>');
    var tot = a.tot, shown = a.rows.reduce(function (s2, r) { return s2 + r.alloc + r.sel + r.inter; }, 0), small = tot.a + tot.s + tot.i - shown;
    var rows = a.rows.map(function (r) { return { k: r.k, wp: r.wp, wb: r.wb, a: r.alloc, s: r.sel, i: r.inter, t: r.alloc + r.sel + r.inter }; });
    var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.t); }).concat([0.0001]));
    var bigN = rows.slice().sort(function (p, z) { return Math.abs(z.t) - Math.abs(p.t); }).slice(0, 8), rest = rows.filter(function (r) { return bigN.indexOf(r) < 0; });
    var byT = function (p, z) { return z.t - p.t; }, s2p = function (v) { return Math.abs(v) < 0.00005 ? '0.00%' : spc(v, 2); };   // no "−0.00%"
    var li = function (r) { return '<li><span class="q-attn">' + esc(r.k) + '<small>weight ' + pc(r.wp) + ' · index ' + pc(r.wb) + '</small></span>' + dbar(r.t / mx * 3) +
      '<span class="q-attv ' + sg(r.t) + '">' + s2p(r.t) + '</span><span class="q-attb q-seps"><span>allocation <b>' + s2p(r.a) + '</b></span> <span>selection <b>' + s2p(r.s) + '</b></span> <span>interaction <b>' + s2p(r.i) + '</b></span></span></li>'; };
    var byStock = m.names.filter(function (x) { return ok(x.contrib); }).sort(function (p, z) { return z.contrib - p.contrib; });
    var cm = Math.max.apply(null, byStock.map(function (x) { return Math.abs(x.contrib); }).concat([0.0001]));
    var gap = a.Rp - a.Rb;
    return card('q-attr', 'Attribution', '<div class="q-tiles">' + qtile('Against the index', spc(gap, 2), (m.src === 'model' ? 'the list ' : 'yours ') + spc(a.Rp) + ' · index ' + spc(a.Rb), sg(gap)) +
      qtile('Allocation', spc(tot.a, 2), 'which industries you held', sg(tot.a)) + qtile('Selection', spc(tot.s, 2), 'the companies within them', sg(tot.s)) + qtile('Interaction', spc(tot.i, 2), 'the two together', sg(tot.i)) + '</div>' +
      '<div class="q-sub"><h3>By industry, against the index ' + tip('brinson', 'Brinson') + '</h3><ul class="q-attl">' + bigN.sort(byT).map(li).join('') + '</ul>' +
      (rest.length ? '<details class="q-more"><summary>The other ' + rest.length + ' industr' + (rest.length === 1 ? 'y' : 'ies') + ', smaller effects</summary><ul class="q-attl">' + rest.sort(byT).map(li).join('') + '</ul></details>' : '') +
      (Math.abs(small) >= 0.00005 ? '<p class="q-note">Industries under 2% of the index that you don’t hold: ' + spc(small, 2) + ' between them, in the totals above.</p>' : '') +
      '<p class="q-note">' + (m.src === 'model' ? 'This month’s list' : 'Today’s holdings') + ', held from the close of ' + day(a.from) + ' to the close of ' + day(a.to) + ': ' + spc(a.Rp) + ' against the index’s ' + spc(a.Rb) + ' (' + esc(m.bname) + ', which counts dividends). Each bar is the industry’s whole effect; the line under it splits it three ways.' + (Math.abs(a.gap) >= 0.00005 ? ' The last ' + spc(a.gap, 2) + ' is the index itself: its industries, at today’s weights, add up to ' + spc(a.Rb + a.gap, 2) + ', so this split is an estimate.' : '') + '</p></div>' +
      '<div class="q-sub"><h3>By stock</h3><ul class="q-bars">' + byStock.map(function (x) { return '<li><span class="q-bl">' + esc(x.n) + '</span>' + dbar(x.contrib / cm * 3) + '<span class="q-bv ' + sg(x.contrib) + '">' + spc(x.contrib, 2) + '</span></li>'; }).join('') + '</ul>' + (hitFacts(m).length ? '<ul class="q-facts">' + hitFacts(m).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' : '') + '</div>',
      { stamp: 'Closes, ' + day(a.from) + ' to ' + day(a.to) + ' · ' + esc(m.bname) });
  }
  /* Q5 — the holdings sheet */
  var PRESETS = {
    Position: [['w', 'Weight', 'pc'], ['val', 'Value', 'inr'], ['q', 'Shares', 'int'], ['p', 'Average cost', 'px'], ['ga', 'Gain', 'inr'], ['gp', 'Gain %', 'spc'], ['held', 'Days held', 'int']],
    Risk: [['b60', 'Beta to the Nifty 50', 'f2'], ['v120', 'Volatility (120 s)', 'pc'], ['mdd', 'Max drawdown', 'pc'], ['rhoRest', 'Corr. to the rest', 'f2'], ['rs', 'Risk share', 'pc'], ['fh6', 'From 6-month high', 'spc']],
    Trend: [['r1', '1 month', 'spc'], ['r3', '3 months', 'spc'], ['r12', '12 months', 'spc'], ['v50', 'vs 50-day avg', 'spc'], ['v100', 'vs 100-day avg', 'spc'], ['r3b', '3 m vs index', 'spc']],
    Valuation: [['pe_ratio', 'P/E', 'f1'], ['pe_forward', 'Forward P/E', 'f1'], ['pb_ratio', 'P/B', 'f2'], ['ev_ebitda', 'EV/EBITDA', 'f1'], ['fcf_yield', 'FCF yield', 'pp'], ['earnings_yield', 'Earnings yield', 'pp'], ['peg_ratio', 'PEG', 'f2']],
    Quality: [['roe', 'ROE', 'pp'], ['roce', 'ROCE', 'pp'], ['net_margin', 'Net margin', 'pp'], ['debt_to_equity', 'Debt to equity', 'pp'], ['interest_coverage', 'Interest cover', 'f1'], ['cash_conv_cycle', 'Cash cycle (days)', 'f0']],
    Growth: [['revenue_growth', 'Revenue growth', 'pp'], ['earnings_growth', 'Earnings growth', 'pp'], ['earnings_q_growth', 'Last quarter', 'pp']],
    Ownership: [['promoter_holding', 'Promoters', 'pp'], ['institutional_holding', 'Institutions', 'pp'], ['float_pct', 'Free float', 'pp']],
    Liquidity: [['adv', 'Daily traded (₹ cr)', 'f1'], ['posAdv', '% of a day', 'pc2'], ['exit20', 'Days to exit', 'dx'], ['impact', 'Impact (est.)', 'pc2'], ['series', 'Series', 'txt'], ['size', 'Size', 'txt']],
    Scores: [['_overall', 'Integrity Score', 'f0'], ['_q', 'Quality', 'f0'], ['_v', 'Value', 'f0'], ['_g', 'Growth', 'f0'], ['_m', 'Momentum', 'f0'], ['_e', 'Efficiency', 'f0'], ['peerPct', 'ROE in its industry', 'pctile']],
    Analysts: [['tlo', 'Target low', 'px'], ['tmean', 'Mean target', 'px'], ['thi', 'Target high', 'px'], ['tdist', 'To the mean', 'spc'], ['tn', 'Analysts', 'int']],
    Tax: [['held', 'Days held', 'int'], ['term', 'Term', 'txt'], ['toLt', 'Days to long-term', 'int'], ['taxNow', 'Tax if sold today', 'inr']],
    // v1.3.0 — filled by assets/mfc-quant2.js from qx-extra.json and events.json
    Monitor: [['_flag', 'Flags', 'txt'], ['_next', 'Next event', 'txt'], ['_dlv', 'Delivery (20 days)', 'pp'], ['_plp', 'Promoter shares pledged', 'pp'], ['_promq', 'Promoters, a quarter', 'txt']]
  };
  var MA_PRESETS = {
    Position: [['cls', 'Class', 'txt'], ['w', 'Weight', 'pc'], ['val', 'Value', 'inr'], ['q', 'Units', 'int'], ['p', 'Average cost', 'px'], ['ga', 'Gain', 'inr'], ['gp', 'Gain %', 'spc']],
    Risk: [['rs', 'Risk share', 'pc'], ['v120', 'Volatility (120 s)', 'pc'], ['mdd', 'Max drawdown', 'pc'], ['r12', '12 months', 'spc'], ['rhoB', 'Corr. to the Nifty 50', 'f2'], ['rhoRest', 'Corr. to the rest', 'f2']] };
  var sheet = { preset: 'Position', sort: 'w', dir: -1, q: '' };
  /* v1.3.1: promoter holding from the company's latest NSE shareholding filing (screener/qx-extra.json, the source of the
     dossier's quarterly bars and the Monitor's "Promoters, a quarter"); the stock file's figure only where NSE has none.
     An institutions figure that would take the two past the whole company is left out rather than shown. */
  function nseProm(m) {
    if (m._promP) return m._promP;
    return (m._promP = J('/screener/qx-extra.json').then(function (xe) {
      var ci = xe && xe.cols ? xe.cols.indexOf('shp') : -1;
      m.names.forEach(function (x) { var r = ci >= 0 && xe.rows ? xe.rows[x.t] : null, sh = r && r[ci], q = sh && sh.length ? sh[sh.length - 1] : null; if (q && ok(q[1])) x._prom = q[1]; });
      if (sheet.preset === 'Ownership') { var el = D.getElementById('q-sheet'); if (el) el.innerHTML = sheetRows(m); }
    }));
  }
  function prom(x) { return ok(x._prom) ? x._prom : (x.co || {}).promoter_holding; }
  function inst(x) { var i = (x.co || {}).institutional_holding, p = prom(x); return ok(i) && ok(p) && p + i > 101 ? NaN : i; }
  function cell(x, k) {
    if (k === 'promoter_holding') return prom(x);
    if (k === 'institutional_holding') return inst(x);
    if (x.co && x.co[k] !== undefined && !(k in x)) return NOFIN[k] && lender(x) ? undefined : x.co[k];
    if (k === 'peerPct') return x.peer && x.co && ok(x.co.roe) ? pctIn(x.peer.roe, x.co.roe) : NaN;
    return x[k];
  }
  function fmt(v, kind) {
    if (kind === 'txt') return v == null || v === '' ? '—' : esc(v);
    if (!ok(v)) return '—';
    switch (kind) {
      case 'pc': return pc(v); case 'pc2': return pcCell(v); case 'dx': return dxCell(v); case 'spc': return '<span class="' + sg(v) + '">' + spc(v) + '</span>'; case 'inr': return inr(v);
      case 'int': return Math.round(v).toLocaleString('en-IN'); case 'px': return '₹' + v.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
      case 'f0': return f1(v, 0); case 'f2': return f1(v, 2); case 'pp': return f1(v, 1) + '%'; case 'pctile': return v >= 99.95 ? 'highest' : v < 0.05 ? 'lowest' : v > 90 ? 'over 90 of 100' : v < 10 ? 'under 10 of 100' : Math.round(v) + ' of 100';
      default: return f1(v, 1);
    }
  }
  function pctIn(cuts, v) { if (!cuts || !ok(v)) return NaN; if (v <= cuts[0]) return 0; for (var i = 1; i < cuts.length; i++) if (v <= cuts[i]) return (i - 1 + (v - cuts[i - 1]) / ((cuts[i] - cuts[i - 1]) || 1)) * 10; return 100; }
  /* v1.4.9: the industry is on file as tenths, so a place inside the top or the bottom tenth cannot be read off it (one far
     outlier turned 97 into 91): the tenth is named, and between them the figure is an "about". */
  function inInd(v, dear) {
    if (v >= 99.95) return 'the ' + (dear ? 'dearest' : 'highest') + ' in its industry'; if (v < 0.05) return 'the ' + (dear ? 'cheapest' : 'lowest') + ' in its industry';
    if (v > 90) return 'in the ' + (dear ? 'dearest' : 'top') + ' tenth of its industry'; if (v < 10) return 'in the ' + (dear ? 'cheapest' : 'bottom') + ' tenth of its industry';
    return dear && v <= 50 ? 'cheaper than about ' + Math.round(100 - v) + '% of its industry' : (dear ? 'dearer' : 'higher') + ' than about ' + Math.round(v) + '% of its industry';
  }
  function sheetRows(m) {
    var P = ((m.b === 'ma' ? MA_PRESETS : PRESETS)[sheet.preset] || PRESETS.Position).filter(function (c) { return m.src === 'held' || !/^(ga|gp|held)$/.test(c[0]); }).map(function (c) { return c[0] === 'p' && m.src !== 'held' ? ['p', 'List price', c[2]] : c; }), q = sheet.q.toLowerCase();
    var has = function (v) { return typeof v === 'number' ? isFinite(v) : v != null && v !== ''; };
    var P2 = P.filter(function (c) { return m.names.some(function (x) { return has(cell(x, c[0])); }); }); if (P2.length) P = P2;   // v1.3.3: no all-blank column (all blank: still loading)
    var rows = m.names.filter(function (x) { return !q || (x.n + ' ' + x.t).toLowerCase().indexOf(q) >= 0; });
    rows.sort(function (a, z) { var p = cell(a, sheet.sort), r = cell(z, sheet.sort); if (has(p) !== has(r)) return has(p) ? -1 : 1; if (typeof p === 'string' || typeof r === 'string') return sheet.dir * String(p || '').localeCompare(String(r || '')); return ok(p) && ok(r) ? sheet.dir * (p - r) : 0; });      // v1.4.7: a name with no figure goes last, whichever way it is sorted
    return '<table class="q-t q-sheet"><thead><tr><th scope="col" class="q-name"><button type="button" data-q="sort" data-k="n">Name</button></th>' + P.map(function (c) {
      return '<th scope="col" class="q-n"' + (sheet.sort === c[0] ? ' aria-sort="' + (sheet.dir < 0 ? 'descending' : 'ascending') + '"' : '') + '><button type="button" data-q="sort" data-k="' + c[0] + '">' + esc(c[1]) + (sheet.sort === c[0] ? (sheet.dir < 0 ? ' ↓' : ' ↑') : '') + '</button></th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (x) { return '<tr><th scope="row" class="q-name"><button type="button" class="q-nm" data-q="tear" data-t="' + esc(x.t) + '">' + esc(x.n) + '</button><span class="q-tk">' + esc(x.t) + '</span></th>' +
        P.map(function (c) { return '<td class="q-n" data-l="' + esc(c[1]).replace(/-/g, '\u2011') + '">' + about(x, c[0]) + fmt(cell(x, c[0]), c[2]) + '</td>'; }).join('') + '</tr><tr class="q-tear" id="q-tear-' + esc(x.t) + '" hidden><td colspan="' + (P.length + 1) + '"></td></tr>'; }).join('') + (rows.length ? '' : '<tr class="q-nomatch"><td colspan="' + (P.length + 1) + '">No ' + (m.b === 'ma' ? 'fund' : 'name') + ' here matches “' + esc(sheet.q) + '”.</td></tr>') + '</tbody></table>';
  }
  function q5(m) {
    var P = m.b === 'ma' ? MA_PRESETS : PRESETS, keys = Object.keys(P).filter(function (k) { return k !== 'Tax' || m.src === 'held'; });
    if (!P[sheet.preset]) sheet.preset = 'Position';
    var ma = m.b === 'ma';
    return card('q-hold', ma ? 'The funds' : 'Holdings sheet',
      '<div class="q-tools">' + (keys.length > 1 ? '<div class="q-chips" role="group" aria-label="Columns">' + keys.map(function (k) { return '<button type="button" class="q-chip" data-q="preset" data-k="' + k + '" aria-pressed="' + (sheet.preset === k) + '">' + k + '</button>'; }).join('') + '</div>' : '') +
      '<label class="q-search"><span class="s2-sr">Find a ' + (ma ? 'fund' : 'holding') + '</span><input type="search" placeholder="Find a ' + (ma ? 'fund' : 'name') + '" data-q="find" value="' + esc(sheet.q) + '"></label>' +
      '<button type="button" class="s2-btn q-csv" data-q="csv">CSV</button></div>' +
      '<div class="q-tw q-sheetw" id="q-sheet">' + sheetRows(m) + '</div><p class="q-note">' + (ma ? 'Tap a fund for its own page: its price against its averages, and what it does beside the others. Risk is from official closes to ' + day(m.asof) + (m.liveN ? '; values are ' + pricesOf() + '.' : '.')
        : 'Tap a name for its tear sheet. Company figures are the latest filings in the Scanner (promoters: the last NSE shareholding filing). Risk and trend are from official closes to ' + day(m.asof) + (m.liveN ? '; values are ' + pricesOf() : '') + '. “—”: not reported, or not meaningful for a company that lends or insures.') + '</p>',
      { stamp: m.names.length + (m.b === 'ma' ? ' funds' : ' names') + (m.src === 'model' ? ' · the model list (' + (m.lost ? 'your holdings didn’t load' : 'no holdings recorded yet') + ')' : m.src === 'sample' ? ' · the sample' : ' · as you hold them') });
  }
  /* v1.3.7 — MULTIASSET'S FIRST CARD: where the money is and where the risk is, by asset class; what is priced in dollars;
     and what holding the classes together takes out of the swings. A member sees each class against this month's list. */
  function mixRead(m) {                       // the three sleeves, then the class that carries most and least for its size
    var R = m.mix.rows.filter(function (g) { return g.w > 0.005; }), of = function (K) { return R.reduce(function (a, g) { return a + (K.indexOf(g.k) >= 0 ? g.w : 0); }, 0); };
    var part = [['shares', of(['Indian shares', 'US shares'])], ['gold and silver', of(['Gold', 'Silver'])], ['bonds', of(['Bonds'])], ['cash', of(['Cash'])]].filter(function (p) { return p[1] > 0.005; });
    var by = R.slice().sort(function (a, z) { return (z.rs - z.w) - (a.rs - a.w); }), hi = by[0], lo = by[by.length - 1];
    var t = part.map(function (p, i) { return (i ? p[0] : p[0].charAt(0).toUpperCase() + p[0].slice(1)) + ' <b>' + pc(p[1], 0) + '</b>'; }).join(', ') + '.';
    var is = function (g) { return /s$/.test(g.k) ? ' are ' : ' is '; };
    if (hi && lo && hi !== lo && hi.rs - hi.w > 0.03) t += ' <b>' + hi.k + '</b>' + is(hi) + pc(hi.w, 0) + ' of the money and ' + pc(hi.rs, 0) + ' of the risk; <b>' + lo.k.toLowerCase().replace(/^indian/, 'Indian').replace(/^us /, 'US ') + '</b>' + is(lo) + pc(lo.w, 0) + ' of the money and ' + pc(Math.max(0, lo.rs), 0) + ' of the risk.';
    return t;
  }
  function mixTiles(m) {
    var W1 = {}, any = function (k) { return W1[k] || 0; }; m.mix.rows.forEach(function (g) { W1[g.k] = g.w; });
    var two = function (a, an, b2, bn) { return [any(a) > 0.0005 ? an + ' ' + pc(any(a)) : '', any(b2) > 0.0005 ? bn + ' ' + pc(any(b2)) : ''].filter(Boolean).join(' · '); };
    return [['In shares', pc(any('Indian shares') + any('US shares')), two('Indian shares', 'Indian', 'US shares', 'US')], ['In gold and silver', pc(any('Gold') + any('Silver')), two('Gold', 'gold', 'Silver', 'silver')],
      [any('Cash') > 0.0005 ? 'In bonds and cash' : 'In bonds', pc(any('Bonds') + any('Cash')), any('Cash') > 0.0005 ? two('Bonds', 'bonds', 'Cash', 'cash') : (m.mix.rows.filter(function (g) { return g.k === 'Bonds'; })[0] || {}).holds || 'none this month'],
      ['Priced in dollars', pc(m.mix.usd), 'US shares, gold and silver']];
  }
  /* v1.4.9: the shares held are the list's own, so what differs is the prices: nothing is left to order, ticked or not */
  function settled(m) {
    if (m.src !== 'held' || m.demo) return false;
    var T = S().targets() || {}, k = Object.keys(T).filter(function (t) { return Number(T[t].q) > 0; });
    return k.length > 0 && k.length === m.names.length && m.names.every(function (x) { return T[x.t] && Number(T[x.t].q) === Number(x.q); });
  }
  function mixFacts(m) {
    var o = m.mix, L = ['If the rupee falls 5% against the dollar and nothing else moves, the portfolio gains about <b>' + pc(o.usd * 0.05) + '</b>; if it rises 5%, it loses as much. Bonds and Indian shares, <b>' + pc(1 - o.usd) + '</b>, are priced in rupees.',
      'On their own, these funds would have swung <b>' + pc(m.apart) + '</b> a year on average, by weight. Together they swung <b>' + pc(m.vol) + '</b>: holding them side by side took out about <b>' + pc(1 - m.vol / m.apart, 0) + '</b> of it.'];
    if (ok(o.drift)) L.push(o.drift < 0.005 ? 'Your weights match this month’s list.' : '<b>' + pc(o.drift) + '</b> of the money sits in a different class from this month’s list: ' + (S().isDone() || settled(m) ? 'prices have moved since. The next list’s orders put it right.' : 'this month’s orders put it right.'));
    return L;
  }
  function qmix(m) {
    var o = m.mix; if (!o) return '';
    var R = o.rows, tgt = ok(o.drift);
    var strip = function (k, lab) {
      var sum = R.reduce(function (a, g) { return a + Math.max(0, g[k]); }, 0) || 1;
      return '<span class="q-szt q-mixt" role="img" aria-label="' + lab + ' by asset class: ' + R.map(function (g) { return esc(g.k) + ' ' + pc(g[k]); }).join(', ') + '">' + R.map(function (g) { var v = Math.max(0, g[k]) / sum; return v < 0.004 ? '' : '<span class="q-ac-' + g.id + '" style="flex:' + (v * 100).toFixed(2) + ' 1 0" title="' + esc(g.k) + ': ' + pc(g[k]) + (k === 'w' ? ' of the money' : ' of the risk') + '">' + (v >= 0.13 ? pc(g[k], 0) : v >= 0.07 ? '<span class="q-wo">' + pc(g[k], 0) + '</span>' : '') + '</span>'; }).join('') + '</span>';
    };
    var body = '<div class="q-tiles">' + mixTiles(m).map(function (t) { return qtile(t[0], t[1], t[2]); }).join('') + '</div>' +
      '<div class="q-sub"><h3>Where the money is, and where the risk is ' + tip('rshare', 'share of risk') + '</h3><div class="q-szb"><span class="q-szl">Money</span>' + strip('w', 'Money') + '</div><div class="q-szb"><span class="q-szl">Risk</span>' + strip('rs', 'Risk') + '</div>' +
      '<p class="q-legend">' + R.map(function (g) { return '<span><i class="q-ac-' + g.id + '"></i>' + esc(g.k) + '</span>'; }).join('') + '</p></div>' +
      '<div class="q-sub"><h3>Class by class</h3><div class="q-tw"><table class="q-t q-nostack q-mixtb"><thead><tr><th scope="col"><span class="q-wo">Asset class</span><span class="q-nar">Class</span></th><th scope="col" class="q-n">Weight</th>' + (tgt ? '<th scope="col" class="q-n q-wo">This month’s list</th>' : '') + '<th scope="col" class="q-n q-wo">Value</th><th scope="col" class="q-n"><span class="q-wo">Share of risk</span><span class="q-nar">Risk</span></th><th scope="col" class="q-n q-wo">Volatility</th><th scope="col" class="q-n"><span class="q-wo">12 months</span><span class="q-nar">1 year</span></th><th scope="col" class="q-n q-wo">Corr. to the Nifty&nbsp;50</th></tr></thead><tbody>' +
      R.map(function (g) {
        var hs = g.holds && g.holds.toLowerCase() !== g.k.toLowerCase() ? '<small>' + esc(g.holds) + '</small>' : '';
        return '<tr><th scope="row"><span class="q-acn"><i class="q-ac-' + g.id + '"></i>' + esc(g.k) + '</span>' + hs + '<small class="q-nar">' + seps(inr(g.val) + (tgt ? ' · list ' + pc(g.tgt) : '')) + '</small></th><td class="q-n"><b>' + pc(g.w) + '</b></td>' + (tgt ? '<td class="q-n q-wo">' + pc(g.tgt) + '</td>' : '') +
          '<td class="q-n q-wo">' + inr(g.val) + '</td><td class="q-n">' + pc(g.rs) + '</td><td class="q-n q-wo">' + pc(g.vol) + '</td><td class="q-n">' + fmt(g.y1, 'spc') + '</td><td class="q-n q-wo">' + f1(g.rho, 2) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><th scope="row">Together<small class="q-nar">' + inr(m.value) + '</small></th><td class="q-n"><b>100%</b></td>' + (tgt ? '<td class="q-n q-wo">100%</td>' : '') + '<td class="q-n q-wo">' + inr(m.value) + '</td><td class="q-n">100%</td><td class="q-n q-wo">' + pc(m.vol) + '</td><td class="q-n">' + fmt(m.ret, 'spc') + '</td><td class="q-n q-wo">' + f1(corr(m.rp, m.rb), 2) + '</td></tr></tfoot></table></div></div>' +
      '<ul class="q-facts">' + mixFacts(m).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' +
      '<p class="q-note">Share of risk: each class’s part of the portfolio’s own swings, from its weight, its volatility and how it moves with the rest. <span class="q-wo">Volatility, 12 months and correlation are</span><span class="q-nar">1 year is</span> today’s funds at today’s weights over the past year; the weights were set after it.</p>';
    return card('q-mix', 'Asset mix and exposure', body, { stamp: 'Weights ' + (m.liveN ? pricesOf() : 'at the closes of ' + day(m.asof, 1)) + ' · ' + m.names.length + ' funds', reading: mixRead(m) });
  }
  /* v1.3.7: how much a year's share count grew beyond its splits and bonuses (they multiply the count and issue nothing).
     Annual reports are at 31 March. Most filings already restate the older year; one that does not shows the whole factor. */
  function issued(x, a, z) {
    if (!(a && z && a.shares > 0 && z.shares > 0)) return NaN;
    var r = z.shares / a.shares, from = a.year + '-03-31', to = z.year + '-03-31', k = 1;
    (x.spl || []).forEach(function (s2) { if (s2[0] > from && s2[0] <= to) k *= s2[1]; });
    return k > 1.05 && r >= 0.9 * k ? r / k : r;
  }
  function fundTear(m, x, chart) {            // a fund has no filings, no promoters and no industry: what it holds, and what it does here
    var i = m.names.indexOf(x), R = m.Rs[i] || [], best = null, least = null;
    m.names.forEach(function (y, j) { if (j === i || !ok(R[j])) return; if (!best || R[j] > best[1]) best = [y.n, R[j]]; if (!least || R[j] < least[1]) least = [y.n, R[j]]; });
    var fd = MA_FUND[x.t], kind = taxKind(x);
    return '<div class="q-tearbox"><div class="q-ch"><h3>' + esc(x.n) + ' <span class="q-tk">' + esc(x.t) + '</span></h3><button type="button" class="ret-x" data-q="tear" data-t="' + esc(x.t) + '" aria-label="Close">×</button></div>' + chart +
      '<div class="q-two"><ul class="q-facts"><li>' + esc(x.cls) + (fd ? ': holds ' + esc(fd[0]) : '') + '</li><li>Weight <b>' + pc(x.w) + '</b> · share of the portfolio’s risk <b>' + pc(x.rs) + '</b></li>' +
      '<li>Volatility (120 sessions) <b>' + pc(x.v120) + '</b> · deepest fall in the year <b>' + pc(x.mdd) + '</b></li></ul>' +
      '<ul class="q-facts"><li>Correlation with the rest of the portfolio <b>' + f1(x.rhoRest, 2) + '</b></li>' + (best && least && best !== least ? '<li>Moves most like ' + esc(best[0]) + ' (<b>' + f1(best[1], 2) + '</b>), least like ' + esc(least[0]) + ' (<b>' + f1(least[1], 2) + '</b>)</li>' : '') +
      '<li>A gain: ' + (kind === 'debt' ? 'taxed at your income-tax slab, however long you hold it' : kind === 'fo' ? 'taxed at your income-tax slab up to 12 months, 12.5% after' : '20% up to 12 months, 12.5% after, above ₹1.25 lakh a year') + '</li></ul></div></div>';
  }
  function tear(m, x, fin) {
    var c = x.c || [], N = c.length, a50 = [], a100 = [];
    for (var i = 0; i < N; i++) { var s50 = c.slice(Math.max(0, i - 49), i + 1).filter(ok), s100 = c.slice(Math.max(0, i - 99), i + 1).filter(ok); a50.push(i >= 49 && s50.length > 40 ? mean(s50) : null); a100.push(i >= 99 && s100.length > 80 ? mean(s100) : null); }
    var all = c.concat(a50, a100).filter(ok), lo = Math.min.apply(null, all), hi = Math.max.apply(null, all);
    var chart = spark(c, 600, 120, { lo: lo, hi: hi, label: x.n + ': a year of official closes, with its 50- and 100-day averages',
      extra: spark(a50, 600, 120, { lo: lo, hi: hi, cls: 'q-line q-a50' }).replace(/^<svg[^>]*>|<\/svg>$/g, '') + spark(a100, 600, 120, { lo: lo, hi: hi, cls: 'q-line q-a100' }).replace(/^<svg[^>]*>|<\/svg>$/g, '') });
    var key = '<p class="q-note">' + seps('<span class="q-keys"><span><span class="q-key q-k1"></span>Close</span> <span><span class="q-key q-k2"></span>50-day average</span> <span><span class="q-key q-k3"></span>100-day average</span></span> · official closes to ' + day(m.asof)) + '</p>';
    if (m.b === 'ma') return fundTear(m, x, chart + key);
    var A = fin && fin.annual ? fin.annual.slice(-4) : [], fins = '';
    if (A.length) {
      var mxA = Math.max.apply(null, A.map(function (y) { return Math.max(Math.abs(y.revenue || 0), Math.abs(y.ebitda || 0), Math.abs(y.net_income || 0), lender(x) ? 0 : Math.abs(y.fcf || 0)); }).concat([1]));
      /* v1.4.9: as many years as there are, and for a lender no EBITDA and no free cash flow, as everywhere else in the view */
      var ln = lender(x), C5 = [['Revenue', 'revenue'], ['EBITDA', 'ebitda'], ['Net income', 'net_income'], ['FCF', 'fcf']].filter(function (k) { return !ln || !/^(ebitda|fcf)$/.test(k[1]); });
      fins = '<div class="q-sub"><h3>' + ['', 'One year', 'Two years', 'Three years', 'Four years'][A.length] + '</h3><div class="q-tw"><table class="q-t q-stack"><thead><tr><th>Year</th>' + C5.map(function (k) { return '<th class="q-n">' + k[0] + '</th>'; }).join('') + '<th class="q-n">Net margin</th></tr></thead><tbody>' +
        A.map(function (y) { var c2 = function (v) { return ok(v) ? cr(v / 1e7) + bar(v, mxA, v < 0 ? 'q-dneg' : '') : '—'; }; return '<tr><td>' + esc(y.year) + '</td>' + C5.map(function (k) { return '<td class="q-n" data-l="' + k[0] + '">' + c2(y[k[1]]) + '</td>'; }).join('') + '<td class="q-n" data-l="Net margin">' + (y.revenue ? pc(y.net_income / y.revenue) : '—') + '</td></tr>'; }).join('') + '</tbody></table></div></div>';
      var L = A[A.length - 1], P = A[A.length - 2] || {}, dil = issued(x, P, L), checks = [
        ['Profitable last year', L.net_income > 0], !ln && ['Cash from operations positive', ok(L.op_cashflow) ? L.op_cashflow > 0 : null], !ln && ['Cash from operations above profit', ok(L.op_cashflow) && ok(L.net_income) ? L.op_cashflow > L.net_income : null],
        ['Return on assets up', P.total_assets && L.total_assets ? L.net_income / L.total_assets > P.net_income / P.total_assets : null],
        !ln && ['Debt to assets down', P.total_assets && L.total_assets ? (L.total_debt || 0) / L.total_assets <= (P.total_debt || 0) / P.total_assets : null],
        ['No dilution (shares up under 2%, splits and bonuses apart)', ok(dil) ? dil <= 1.02 : null], ['Net margin up', P.revenue && L.revenue ? L.net_income / L.revenue > P.net_income / P.revenue : null]].filter(Boolean);
      var sc = checks.filter(function (k) { return k[1] === true; }).length, known = checks.filter(function (k) { return k[1] != null; }).length;
      fins += '<div class="q-sub"><h3>Quality checks: ' + sc + ' of ' + known + '</h3><ul class="q-checks">' + checks.map(function (k) { return '<li class="' + (k[1] === true ? 'q-yes' : k[1] === false ? 'q-no' : 'q-unk') + '">' + (k[1] === true ? '✓ ' : k[1] === false ? '✗ ' : '– ') + k[0] + '</li>'; }).join('') + '</ul><p class="q-note">In the spirit of Piotroski’s F-score, from the last two annual reports.' + (ln ? ' Cash flow and debt are left out: for a company that lends or insures, they are the business itself.' : '') + '</p></div>';
    }
    var an = fin && fin.analyst, one = an && an.n_analysts === 1, rs0 = function (v) { return '₹' + Math.round(v).toLocaleString('en-IN'); },      // v1.4.9: "1 analysts", with a low and a high that are the same
      anl = an && ok(an.target_mean) ? '<li>' + (one ? 'One analyst’s target: <b>' + rs0(an.target_mean) + '</b>' : 'Analysts’ targets: <b>' + rs0(an.target_low) + ' – ' + rs0(an.target_high) + '</b>, mean ' + rs0(an.target_mean)) + (x.last ? ' (' + spc(an.target_mean / x.last - 1) + ' from the last close)' : '') + (one ? '' : ', ' + (an.n_analysts || '?') + ' analysts') + '</li>' : '';
    var co = x.co || {}, pr = x.peer, pcs = pr ? [['P/E', pr.pe, co.pe_ratio, 1], ['ROE', pr.roe, co.roe], ['Revenue growth', pr.rg, co.revenue_growth], ['Net margin', pr.nm, co.net_margin]].map(function (p) {
      var v = pctIn(p[1], p[2]); return ok(v) ? '<li>' + p[0] + ': ' + inInd(v, p[3]) + '</li>' : ''; }).join('') : '';
    return '<div class="q-tearbox"><div class="q-ch"><h3>' + esc(x.n) + ' <span class="q-tk">' + esc(x.t) + '</span></h3><button type="button" class="ret-x" data-q="tear" data-t="' + esc(x.t) + '" aria-label="Close">×</button></div>' +
      chart + key +
      '<div class="q-two"><ul class="q-facts"><li>Beta to the Nifty 50 (60 months) <b>' + f1(x.b60, 2) + '</b> · volatility (120 sessions) <b>' + pc(x.v120) + '</b></li><li>Correlation to the rest of the portfolio <b>' + f1(x.rhoRest, 2) + '</b> · share of its risk <b>' + pc(x.rs) + '</b></li>' +
      '<li>Daily traded <b>' + (ok(x.adv) ? cr(x.adv) : '—') + '</b> · your position <b>' + pcTiny(x.posAdv) + '</b> of a day · <b>' + dx(x.exit20) + '</b> days to exit</li>' +
      '<li>Promoters ' + fmt(prom(x), 'pp') + ' · institutions ' + fmt(inst(x), 'pp') + ' · free float ' + fmt(co.float_pct, 'pp') + '</li>' + anl + '</ul>' +
      '<ul class="q-facts">' + (pcs || '<li>No industry peers to compare.</li>') + '<li>P/E ' + fmt(co.pe_ratio, 'f1') + ' · P/B ' + fmt(co.pb_ratio, 'f2') + ' · ROE ' + fmt(co.roe, 'pp') + (lender(x) ? '' : ' · ROCE ' + fmt(co.roce, 'pp')) + '</li></ul></div>' + fins +
      '<p class="q-note"><a href="/screener/company.html?symbol=' + encodeURIComponent(x.t) + '" target="_blank" rel="noopener">Open in the Scanner →</a> · Business facts and prices only; nothing about why a name is on the list.</p></div>';
  }
  /* v1.3.7: read from the average correlation and what spreading takes out of the swings. The principal-component lines are
     gone: a component is not "the market" (for MultiAsset it is the metals), and "independent bets" counted noise as bets. */
  function spreadRead(m, pairs) {
    var cut = 1 - m.vol / m.apart, p = pairs[0], t = 'On average, two holdings here have a correlation of <b>' + f1(m.avgCorr, 2) + '</b>. ';
    if (m.b === 'ma' && p) t = '<b>' + esc(m.names[p[0]].n) + '</b> and <b>' + esc(m.names[p[1]].n) + '</b> move most alike (' + f1(p[2], 2) + '); on average two of these funds have a correlation of <b>' + f1(m.avgCorr, 2) + '</b>. ';
    return t + 'Holding them together takes out about <b>' + pc(cut, 0) + '</b> of what they swing on their own.';
  }
  function q6(m) {
    var n = m.names.length, o = m.cl.order, R = m.Rs, pairs = [];
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) if (ok(R[i][j])) pairs.push([i, j, R[i][j]]);
    pairs.sort(function (a, z) { return z[2] - a[2]; });
    var P = function (p) { return '<li>' + seps(esc(m.names[p[0]].n) + ' · ' + esc(m.names[p[1]].n) + ' <b>' + f1(p[2], 2) + '</b>') + '</li>'; };
    var top5w = m.names.slice(0, 5).reduce(function (a, x) { return a + x.w; }, 0);
    var tbl = '<div class="s2-sr"><table class="q-t q-ctab"><caption>Correlations, clustered order</caption><thead><tr><th></th>' + o.map(function (i2) { return '<th scope="col">' + esc(m.names[i2].t) + '</th>'; }).join('') + '</tr></thead><tbody>' +
      o.map(function (i2) { return '<tr><th scope="row">' + esc(m.names[i2].t) + '</th>' + o.map(function (j2) { return '<td>' + (ok(R[i2][j2]) ? f1(R[i2][j2], 2) : '—') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div>';
    return card('q-corr', 'Correlation', '<div class="q-heat"><canvas id="q-heat" width="10" height="10" aria-hidden="true"></canvas>' + tbl + '</div>' +
      '<p class="q-note">Each pair’s own correlation over the days both traded, ordered so ' + (m.b === 'ma' ? 'funds' : 'names') + ' that move together sit together (average linkage on 1 − correlation). The stronger the blue, the more they move together; orange: move apart; grey: within ±' + f1(m.sig, 2) + ', too small to tell from noise. The risk sums use the same matrix shrunk ' + Math.round(m.shrink * 100) + '% toward one correlation.' + (m.short ? ' Names marked * have less than a year of closes.' : '') + '</p>' +
      '<div class="q-two"><div><h3>Most alike</h3><ul class="q-facts">' + pairs.slice(0, 5).map(P).join('') + '</ul></div><div><h3>Most different: the diversifiers</h3><ul class="q-facts">' + pairs.slice(-5).reverse().map(P).join('') + '</ul></div></div>' +
      '<ul class="q-facts"><li>Average correlation between two holdings <b>' + f1(m.avgCorr, 2) + '</b> ' + tip('corr', 'correlation') + '</li>' +
      '<li>Diversification ratio <b>' + f1(m.dr, 2) + '</b> ' + tip('dr', 'the diversification ratio') + ' · effective number by weight <b>' + f1(m.effN, 1) + '</b> of ' + n + ' ' + tip('effn', 'the effective number') + '</li><li>Top 5 weight <b>' + pc(top5w, 0) + '</b></li></ul>',
      { stamp: (m.ses.length - 1) + ' sessions · raw correlations', reading: spreadRead(m, pairs) });
  }
  function drawHeat(m) {
    var cv = D.getElementById('q-heat'); if (!cv) return;
    var n = m.names.length, o = m.cl.order, lab = 74, cell2 = Math.max(14, Math.min(26, Math.floor((Math.min(cv.parentNode.clientWidth || 560, 640) - lab) / n))), dpr = W.devicePixelRatio || 1;
    var wd = lab + n * cell2, ht = lab + n * cell2; cv.width = wd * dpr; cv.height = ht * dpr; cv.style.width = wd + 'px'; cv.style.height = ht + 'px';
    var g = cv.getContext('2d'); g.scale(dpr, dpr);
    var dark = D.documentElement.getAttribute('data-theme') === 'dark', ink = dark ? '#cbd5e1' : '#334155';
    g.font = '10px system-ui, sans-serif'; g.fillStyle = ink; g.textBaseline = 'middle';
    o.forEach(function (i, a) {
      g.save(); g.fillStyle = ink; g.textAlign = 'right'; g.fillText(m.names[i].t.slice(0, 11) + (m.names[i].shortHist ? '*' : ''), lab - 4, lab + a * cell2 + cell2 / 2); g.restore();
      g.save(); g.fillStyle = ink; g.translate(lab + a * cell2 + cell2 / 2, lab - 4); g.rotate(-Math.PI / 2); g.textAlign = 'left'; g.fillText(m.names[i].t.slice(0, 11), 0, 0); g.restore();
      o.forEach(function (j, b) {
        var r = m.Rs[i][j], t = Math.min(1, Math.abs(r));
        g.fillStyle = !ok(r) || (i !== j && Math.abs(r) < m.sig) ? (dark ? 'rgba(148,163,184,.18)' : 'rgba(100,116,139,.12)') : r >= 0 ? 'rgba(26,80,216,' + (0.08 + 0.85 * t) + ')' : 'rgba(217,119,6,' + (0.15 + 0.8 * t) + ')';
        g.fillRect(lab + b * cell2, lab + a * cell2, cell2 - 1, cell2 - 1);
      });
    });
  }
  function q7(m) {
    var amt = m.amt, maxPos = 0, in1 = 0, wExit = 0, any = false;
    m.names.forEach(function (x) { if (ok(x.posAdv)) { any = true; maxPos = Math.max(maxPos, x.posAdv); wExit += x.w * x.exit20; if (x.exit20 <= 1) in1 += x.w; } });
    var flags = m.names.filter(function (x) { return x.series && x.series !== 'EQ'; });
    var buckets = { Large: 0, Mid: 0, Small: 0 }, bb = { Large: 0, Mid: 0, Small: 0 }; m.names.forEach(function (x) { if (buckets[x.size] != null) buckets[x.size] += x.w; });
    var cons = m.base.cons && m.base.cons[m.b], sig = m.d.sig && m.d.sig.rows, mcI = m.d.sig ? m.d.sig.cols.indexOf('mc') : -1;
    if (cons && sig) { var mcs = Object.keys(sig).map(function (k) { return sig[k][mcI]; }).filter(ok).sort(function (a, z) { return z - a; }); Object.keys(cons).forEach(function (k) { var v = sig[k] && sig[k][mcI]; if (!ok(v)) return; var r = mcs.indexOf(v) + 1, b2 = r <= 100 ? 'Large' : r <= 250 ? 'Mid' : 'Small'; bb[b2] += cons[k]; }); }
    var cost = costs(m), top = m.names.filter(function (x) { return ok(x.posAdv); }).sort(function (a, z) { return z.posAdv - a.posAdv; })[0];
    var seg = function (o) { return ['Large', 'Mid', 'Small'].map(function (k, i) { var v = o[k] || 0; return v > 0.0005 ? '<span class="q-sz' + i + '" style="width:' + (v * 100).toFixed(1) + '%">' + (v >= 0.12 ? pc(v, 0) : '') + '</span>' : ''; }).join(''); };
    var lg = function (k, i, lab) { return '<span><i class="q-sz' + i + '"></i>' + lab + ' <b>' + pc(buckets[k], 0) + '</b>' + (cons ? ' · index ' + pc(bb[k], 0) : '') + '</span>'; };
    return card('q-liq', 'Liquidity and costs', '<div class="q-tiles">' + qtile('Sellable in a day', any ? pc(in1, 0) : '—', 'of the portfolio, at 20% of a day’s volume') +
      qtile('Average days to exit', any ? dx(wExit) : '—', 'weighted by holding, at 20%') +
      qtile('Largest position', top ? pcTiny(top.posAdv) : '—', top ? 'of a day’s trading · ' + esc(top.n) : '') +
      qtile('Order costs', cost ? inr(cost.ch + cost.imp) : '—', cost ? (cost.bps < 0.5 ? '' : 'about ') + bpw(cost.bps) + ' · charges ' + inr(cost.ch) + ' + impact ' + inr(cost.imp) : 'no orders to place') + '</div>' +
      '<div class="q-tw q-gap"><table class="q-t q-nostack q-liqt"><thead><tr><th scope="col">Name</th><th scope="col" class="q-n q-wo">Daily traded</th><th scope="col" class="q-n"><span class="q-wo">Your position of a day</span><span class="q-nar">Of a day’s trading</span></th><th scope="col" class="q-n">Days to exit<span class="q-wo"> at 20%</span></th><th scope="col" class="q-n q-wo">at 10%</th><th scope="col" class="q-n q-wo">Impact ' + tip('impact', 'impact') + '</th><th scope="col" class="q-wo">Series</th></tr></thead><tbody>' +
      m.names.map(function (x) { var ns = x.series && x.series !== 'EQ'; return '<tr><th scope="row">' + esc(x.n) + (ns ? ' <span class="q-tag">' + esc(x.series) + '</span>' : '') + '<small class="q-nar">' + cr(x.adv) + ' traded a day</small></th><td class="q-n q-wo">' + cr(x.adv) + '</td><td class="q-n">' + pcCell(x.posAdv) + '</td><td class="q-n">' + dxCell(x.exit20) + '</td><td class="q-n q-wo">' + dx(x.exit10) + '</td><td class="q-n q-wo">' + pcCell(x.impact) + '</td><td class="q-wo">' + esc(x.series) + (x.series === 'BE' || x.series === 'BZ' ? ' <small>trade-for-trade</small>' : x.series === 'SM' || x.series === 'ST' ? ' <small>SME lots</small>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<p class="q-note">Costs are this month’s orders: STT, stamp duty, exchange, SEBI, GST and DP charges at zero brokerage, plus an estimate of the price your own orders move (impact).' +
      (flags.length ? ' ' + flags.map(function (x) { return esc(x.n) + ' (' + esc(x.series) + ')'; }).join(', ') + ' ' + (flags.length === 1 ? 'trades' : 'trade') + ' outside the normal EQ series.' : '') + '</p>' +
      '<div class="q-sub"><h3>Size, by market value rank</h3><div class="q-szb"><span class="q-szl">Yours</span><span class="q-szt">' + seg(buckets) + '</span></div>' + (cons ? '<div class="q-szb"><span class="q-szl">Index</span><span class="q-szt">' + seg(bb) + '</span></div>' : '') +
      '<p class="q-legend">' + lg('Large', 0, 'Large, top 100') + lg('Mid', 1, 'Mid, 101–250') + lg('Small', 2, 'Small, 251 on') + '</p></div>',
      { stamp: 'Average daily traded value over 20 sessions to ' + day(m.d.sig && m.d.sig.as_of || m.asof), reading: any ? (maxPos < 0.01 ? 'Every position is under <b>1%</b> of its name’s normal day of trading.' : 'Your largest position is <b>' + pc(maxPos, 1) + '</b> of a normal day’s trading.') : '' });
  }
  function bpw(v) { return v < 0.5 ? 'under 1 bp' : f1(v, 0) + ' bp'; }
  function costs(m) {
    var s = S(); if (!s) return null;
    var T = s.targets(), held = {}; m.names.forEach(function (x) { held[x.t] = x; });
    var buy = 0, sell = 0, nSell = 0, imp = 0;
    var keys = {}; Object.keys(T).forEach(function (k) { keys[k] = 1; }); Object.keys(held).forEach(function (k) { keys[k] = 1; });
    Object.keys(keys).forEach(function (k) {
      var tq = T[k] ? T[k].q : 0, hq = m.src === 'held' && held[k] ? held[k].q : 0, px = (T[k] && T[k].price) || (held[k] && held[k].px) || 0, dq = tq - hq; if (!dq || !px) return;
      var v = Math.abs(dq) * px; if (dq > 0) buy += v; else { sell += v; nSell++; }
      var x = held[k]; if (x && ok(x.adv) && x.adv > 0 && ok(x.vol)) imp += v * (x.vol / Math.sqrt(252)) * Math.sqrt((v / 1e7) / x.adv);
    });
    if (!(buy + sell > 0)) return null;
    var ex = (buy + sell) * (CH.exch + CH.sebi), ch = (buy + sell) * CH.stt + buy * CH.stamp + ex + ex * CH.gst + nSell * CH.dp;
    return { ch: ch, imp: imp, bps: (ch + imp) / (m.amount || m.value) * 1e4, buy: buy, sell: sell };
  }
  /* v1.4.3: the quality-against-price chart, placed once for the view and the PDF. The largest value set each scale, so one return
     on equity of 1,152% pressed every other holding into a line; a P/E over 150, or none, was left out without a word.
     Now a value that would flatten the rest does not set the scale: it sits at the edge as a triangle, and the note names it
     and whatever has no P/E or ROE to draw. That is one more than twice the largest ordinary value (ordinary: inside Tukey's
     outer fence, three times the middle half's width beyond it) or an ROE as far below, so the ordinary ones always keep
     half the chart; and a P/E over 150 never sets the scale. */
  function scatter(m) {
    var P = m.names.filter(function (x) { return x.co && ok(x.co.roe) && ok(x.co.pe_ratio) && x.co.pe_ratio > 0; }), B = m.bstats || {};
    if (P.length < 3) return null;
    var most = function (a) { return Math.max.apply(null, a); }, least = function (a) { return Math.min.apply(null, a); };
    var fence = function (a, up) { var q1 = quant(a, 0.25), q3 = quant(a, 0.75), w = 3 * (q3 - q1); return a.filter(function (v) { return up ? v <= q3 + w : v >= q1 - w; }); };
    var top = function (a) { var e = most(fence(a, 1)); return most(a.filter(function (v) { return v <= Math.max(e, e * 2); })); };
    var pe = P.map(function (x) { return x.co.pe_ratio; }), ro = P.map(function (x) { return x.co.roe; }), low = pe.filter(function (v) { return v < 150; });
    var hi = Math.max(top(ro), B.roe || 0), lo = Math.min(0, least(fence(ro, 0))); lo = Math.min(lo, least(ro.filter(function (v) { return v >= lo - (hi - lo); })));
    var name = function (x) { return esc(String(x.n || x.t).replace(/\s+(Limited|Ltd\.?)$/i, '')); }, list = function (a) { return a.length > 6 ? a.slice(0, 5).join(', ') + ' and ' + (a.length - 5) + ' more' : a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]; };
    return {
      pe: Math.max(top(low.length ? low : pe), B.pe || 0), hi: hi, lo: lo,
      at: function (xm, y0, y1) {           // the axes' ends, as drawn: which holdings fit, and what to say of the rest
        var off = [], none = m.names.filter(function (x) { return P.indexOf(x) < 0; });
        var pts = P.map(function (x) {
          var a = x.co.pe_ratio, r = x.co.roe, dx2 = a > xm ? 1 : 0, dy = r > y1 ? 1 : r < y0 ? -1 : 0;
          if (dx2 || dy) off.push(name(x) + ' (' + [dy && 'ROE ' + (r < 0 ? '−' : '') + Math.round(Math.abs(r)).toLocaleString('en-IN') + '%', dx2 && 'P/E ' + Math.round(a).toLocaleString('en-IN')].filter(Boolean).join(', ') + ')');
          return { x: x, pe: Math.min(a, xm), roe: Math.max(y0, Math.min(r, y1)), dx: dx2, dy: dy };
        });
        return { pts: pts, note: (off.length ? ' Too far out for the scale, so drawn as a triangle at the edge: ' + list(off) + '.' : '') +
          (none.length ? ' Not on the chart: ' + list(none.map(function (x) { return name(x) + (x.co && ok(x.co.pe_ratio) && x.co.pe_ratio > 0 ? ' (no ROE)' : ' (no P/E)'); })) + '.' : '') };
      },
      tri: function (cx, cy, r, dy) {       // points at the edge it is past: up, down or right
        var n = function (v) { return v.toFixed(1); };
        return dy ? 'M' + n(cx) + ' ' + n(cy - dy * r) + 'L' + n(cx + r) + ' ' + n(cy + dy * r * 0.8) + 'L' + n(cx - r) + ' ' + n(cy + dy * r * 0.8) + 'Z'
                  : 'M' + n(cx + r) + ' ' + n(cy) + 'L' + n(cx - r * 0.8) + ' ' + n(cy - r) + 'L' + n(cx - r * 0.8) + ' ' + n(cy + r) + 'Z';
      }
    };
  }
  function q8(m) {
    if (m.b === 'ma') return '';
    var F = m.fund, B = m.bstats || {}, U = m.uni || {}, N = m.names.length;
    /* v1.3.3: every row has its index and market figure (market_data.py build_fund, the same methods as "Yours"), the
       rows sit in five groups, and the table keeps its four columns on a phone instead of stacking 15 two-line blocks */
    var row = function (lab, v, k, kind, how) {
      var b = B[k], u = U[k === 'eg' ? 'eg' : k];
      var sm = [how, v.n < N ? v.n + ' of ' + N : ''].filter(Boolean).join(' · ');
      return '<tr><th scope="row">' + lab + (sm ? ' <small class="q-how">' + sm + '</small>' : '') + '</th>' +
        '<td class="q-n q-you">' + fmt(v.v, kind) + '</td><td class="q-n">' + fmt(b, kind) + '</td><td class="q-n">' + fmt(u, kind) + '</td></tr>'; };
    var grp = function (t) { return '<tr class="q-grp"><th colspan="4" scope="rowgroup">' + t + '</th></tr>'; };
    var s8 = scatter(m), sc = '';
    if (s8) {
      var W2 = 420, H2 = 210, pmx = s8.pe * 1.1, lo = s8.lo, rmx = s8.hi * 1.12, rmn = lo - (rmx - lo) * 0.08, at = s8.at(pmx, rmn, rmx);
      var X = function (v) { return v / pmx * W2; }, Y = function (v) { return H2 - (v - rmn) / (rmx - rmn) * H2; };
      var cx = ok(B.pe) ? X(B.pe) : W2 / 2, cy = ok(B.roe) ? Y(B.roe) : H2 / 2;
      sc = '<div class="q-sub q-fsc"><h3>Quality against price</h3><div class="q-sct"><span class="q-sct-y">ROE →</span>' +
        '<div class="q-sct-l"><span>quality at a fair price</span><span>expensive quality</span></div>' +
        '<svg class="q-scatter" viewBox="0 0 ' + W2 + ' ' + H2 + '" role="img" aria-label="Return on equity against P/E for each holding, the index’s figures as the crosshair">' +
        '<rect x="0" y="0" width="' + cx.toFixed(1) + '" height="' + cy.toFixed(1) + '" class="q-qd q-qd1"/>' +
        '<rect x="' + cx.toFixed(1) + '" y="' + cy.toFixed(1) + '" width="' + (W2 - cx).toFixed(1) + '" height="' + (H2 - cy).toFixed(1) + '" class="q-qd q-qd2"/>' +
        '<rect x="0" y="0" width="' + W2 + '" height="' + H2 + '" class="q-qf"/>' +
        '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="0" y2="' + H2 + '" class="q-cross"/><line y1="' + cy.toFixed(1) + '" y2="' + cy.toFixed(1) + '" x1="0" x2="' + W2 + '" class="q-cross"/>' +
        at.pts.map(function (o) {
          var x = o.x, r = 4 + Math.sqrt(x.w) * 18, t = '<title>' + esc(x.n) + ': P/E ' + x.co.pe_ratio.toFixed(1) + ', ROE ' + x.co.roe.toFixed(1) + '%</title>';
          if (!o.dx && !o.dy) return '<circle cx="' + X(o.pe).toFixed(1) + '" cy="' + Y(o.roe).toFixed(1) + '" r="' + r.toFixed(1) + '" class="q-dot">' + t + '</circle>';
          return '<path d="' + s8.tri(Math.max(r + 1, Math.min(X(o.pe), W2 - r - 1)), Math.max(r + 1, Math.min(Y(o.roe), H2 - r - 1)), r, o.dy) + '" class="q-dot">' + t + '</path>';
        }).join('') + '</svg>' +
        '<div class="q-sct-l q-sct-b"><span>cheap, lower quality</span><span>P/E →</span><span>dear, lower quality</span></div></div>' +
        '<p class="q-note">Each circle is a holding, sized by weight; the dashed lines are the index’s P/E and ROE.' + at.note + '</p></div>';
    }
    return card('q-fund', 'Fundamentals', '<div class="q-fgrid"><div><div class="q-tw"><table class="q-t q-nostack q-fundt"><thead><tr><th scope="col">Measure</th><th scope="col" class="q-n q-you">Yours</th><th scope="col" class="q-n">Index</th><th scope="col" class="q-n">Market <span class="q-wo">median</span></th></tr></thead><tbody>' +
      grp('Valuation') + row('P/E ' + tip('pe', 'P/E'), F.pe, 'pe', 'f1') + row('Forward P/E', F.pef, 'pef', 'f1') + row('P/B', F.pb, 'pb', 'f2') + row('EV/EBITDA', F.eveb, 'eveb', 'f1') + row('PEG', F.peg, 'peg', 'f2', 'median') +
      grp('Yield') + row('Earnings yield', F.ey, 'ey', 'pp') + row('FCF yield', F.fcf, 'fcf', 'pp') + row('Dividend yield', F.dy, 'dy', 'pp') +
      grp('Quality') + row('ROE', F.roe, 'roe', 'pp', 'look-through') + row('ROCE', F.roce, 'roce', 'pp', 'median') + row('Net margin', F.nm, 'nm', 'pp', 'median') +
      grp('Balance sheet') + row('Debt to equity', F.de, 'de', 'pp', 'median') + row('Interest cover', F.ic, 'ic', 'f1', 'median') +
      grp('Growth') + row('Revenue growth', F.rg, 'rg', 'pp', 'median') + row('Earnings growth', F.eg, 'eg', 'pp', 'the portfolio’s') + '</tbody></table></div>' +
      '<p class="q-note">Index: the ' + esc(shortB(m)) + (B.mixed ? ' (the Nifty 100 and Midcap 150, half each)' : '') + ', its companies weighted by free-float value and measured the same way as yours. Market: the median of ' + (ok(U.n) ? U.n.toLocaleString('en-IN') + ' ' : '') + 'listed companies (valuation multiples over companies with positive earnings). Earnings growth is the portfolio’s earnings per rupee held against a year ago (each company’s growth capped at −90% and +300%); the median holding grew earnings <b>' + fmt(F.egm.v, 'pp') + '</b> (middle half ' + fmt(F.egm.lo, 'pp') + ' to ' + fmt(F.egm.hi, 'pp') + '). Medians are weighted by holding, so one company with near-zero equity or a tiny base cannot carry the portfolio. EV/EBITDA, FCF yield, ROCE, debt to equity and interest cover leave banks and other financial companies out of all three columns: for most of them, debt and cash flow are the business itself.</p></div>' +
      '<div class="q-fside">' + sc + '<div class="q-sub" id="q-flags"><h3>Red flags</h3><p class="q-note">Reading four years of filings…</p></div></div></div>',
      { stamp: 'Latest filings · multiples are harmonic averages · yields plain ones · the rest as marked' });
  }
  function flags(m) {
    var box = D.getElementById('q-flags'); if (!box || m.b === 'ma') return;
    Promise.all([Promise.all(m.names.map(function (x) { return J('/screener/fin/' + fname(x.t) + '.json'); })), nseProm(m)]).then(function (all) {
      var fins = all[0], R = flagList(m, fins);
      m.names.forEach(function (x, i) {
        var an = fins[i] && fins[i].analyst;
        if (an && ok(an.target_mean)) { x.tlo = an.target_low; x.thi = an.target_high; x.tmean = an.target_mean; x.tn = an.n_analysts; x.tdist = x.last ? an.target_mean / x.last - 1 : NaN; }
      });
      if (sheet.preset === 'Analysts') { var sh2 = D.getElementById('q-sheet'); if (sh2) sh2.innerHTML = sheetRows(m); }
      box.innerHTML = '<h3>Red flags</h3><ul class="q-flagl">' + R.F.map(function (r) { return '<li class="' + (r[1].length ? 'q-fl-on' : 'q-fl-off') + '"><span class="q-flc">' + r[1].length + '</span><span class="q-flt">' + r[0] + (r[1].length ? '<small>' + r[1].map(esc).join(', ') + '</small>' : '') + '</span></li>'; }).join('') +
        '</ul><p class="q-note">' + R.note + '</p>';
    });
  }
  /* v1.3.7: one list for the view and the PDF. Lenders and insurers are left out of the first four (their cash flow is their
     lending and their debt is their raw material), by name since v1.4.6; and a split or a bonus is not counted as new shares. */
  function flagList(m, fins) {
    var F = [['Negative free cash flow in 3 of the last 4 years', []], ['Cash from operations below profit two years running', []], ['Interest cover under 2', []], ['Debt over twice equity', []], ['New shares: up more than 5% a year', []], ['Promoters under 30%', []], ['Equity below zero at the last year-end', []]], cov = 0, left = [];
    m.names.forEach(function (x, i) {
      var f = fins[i], A = f && f.annual ? f.annual.slice(-4) : [], co = x.co || {}, ln = lender(x);
      if (ln) left.push(esc(x.n));
      if (A.length) {
        cov++;
        if (!ln && A.filter(function (y) { return y.fcf < 0; }).length >= 3) F[0][1].push(x.n);
        var l2 = A.slice(-2); if (!ln && l2.length === 2 && l2.every(function (y) { return ok(y.op_cashflow) && ok(y.net_income) && y.op_cashflow < y.net_income; })) F[1][1].push(x.n);
        var g = 1, yrs = 0; for (var k = 1; k < A.length; k++) { var r = issued(x, A[k - 1], A[k]); if (ok(r)) { g *= r; yrs++; } }
        if (yrs && Math.pow(g, 1 / yrs) > 1.05) F[4][1].push(x.n);
        if (A[A.length - 1].total_equity < 0) F[6][1].push(x.n);        // v1.4.9: it owed more than it owned
      }
      if (ok(co.interest_coverage) && co.interest_coverage < 2 && !ln) F[2][1].push(x.n);
      if (ok(co.debt_to_equity) && co.debt_to_equity > 200 && !ln) F[3][1].push(x.n);
      if (ok(prom(x)) && prom(x) < 30) F[5][1].push(x.n);
    });
    return { F: F, cov: cov, note: 'Up to four years of filings for ' + cov + ' of ' + m.names.length + ' names.' + (left.length ? ' The first four leave out ' + (left.length > 1 ? left.slice(0, -1).join(', ') + ' and ' : '') + left[left.length - 1] + ': for a company that lends or insures, debt and cash flow are the business itself.' : '') + ' Splits and bonuses are not new shares. A flag is a question to ask, not a verdict.' };
  }
  function took(v) { if (!ok(v)) return 'not back yet'; var n = Math.round(v); return v < 0.75 ? 'under a month' : n + (n === 1 ? ' month' : ' months'); }
  function stressData(m) {                    // v1.3.4: the figures apart from the drawing, so the PDF shows the same ones
    var L = m.base.long && m.base.long[m.b];
    var bm = m.d.btm && m.d.btm.books && m.d.btm.books[m.b], worst = null; if (bm) bm.months.forEach(function (x) { if (!worst || x[1] < worst[1]) worst = x; });
    /* v1.3.3: the strategy's worst backtest month gets its index figures too: the index's total return in that calendar
       month and the time it took to get back (quant_data.py month_backs(), or counted here in whole months from the
       monthly returns if an older quant-base.json has none), so the row is filled whichever month is the worst */
    var wIdx = NaN, wBack = NaN, wFell = null;
    if (worst && L && L.m0 && L.months) {
      var wi = (+worst[0].slice(0, 4) - +L.m0.slice(0, 4)) * 12 + (+worst[0].slice(5, 7) - +L.m0.slice(5, 7)) - 1;
      if (wi >= 0 && wi < L.months.length && ok(L.months[wi])) {
        wIdx = L.months[wi]; wFell = wIdx < 0;
        if (L.mback && wi < L.mback.length) wBack = L.mback[wi] == null ? NaN : L.mback[wi];
        else if (wFell) { var lv = 1, need = 1 / (1 + wIdx); for (var j = wi + 1; j < L.months.length; j++) { lv *= 1 + L.months[j]; if (lv >= need - 1e-9) { wBack = j - wi; break; } } }
      }
    }
    var all = m.stress.map(function (s2) { return { t: s2.label, sub: dayY(s2.from) + ' – ' + dayY(s2.to), r: s2.r, b: s2.b, back: s2.back, fell: ok(s2.b) ? s2.b < 0 : null, tag: s2.est > 0.001 ? pc(s2.est, 0) + ' estimated' : s2.trk > 0.001 ? (s2.trk > 0.999 ? 'on what the funds track' : pc(s2.trk, 0) + ' on what the funds track') : 'own history', you: 'Your portfolio' }; });
    if (worst) all.push({ t: 'The strategy’s worst backtest month', sub: ym(worst[0]), r: worst[1] / 100, b: wIdx, back: wBack, fell: wFell, tag: 'backtest', you: 'The strategy', bt: 1 });
    /* v1.3.7: [the shock, what it does here, the range]. The range is each sensitivity's own: one standard deviation of a
       month of the moves that sensitivity leaves unexplained (one range was printed for every row, a fixed 30% fall included) */
    var sh = [], mo = Math.sqrt(21), part = function (K) { return m.names.reduce(function (a, x) { return a + (K.indexOf(x.cls) >= 0 ? x.w : 0); }, 0); };
    if (ok(m.b50)) sh.push(['The Nifty 50 down 10%', m.b50 * -0.10, m.b50se * mo]);
    if (m.b === 'ma') {
      if (part(['US shares']) > 0.001) sh.push(['US shares down 20%', part(['US shares']) * -0.20]);
      if (part(['Gold', 'Silver']) > 0.001) sh.push(['Gold and silver down 20%', part(['Gold', 'Silver']) * -0.20]);
      if (part(['Bonds']) > 0.001) sh.push(['Interest rates up 1 point', part(['Bonds']) * -0.04]);
      if (m.mix && m.mix.usd > 0.001) sh.push(['The rupee up 5% against the dollar', m.mix.usd * -0.05]);
    } else {
      if (m.szReg) sh.push(['Small caps down 20%, large caps down 10%', m.szReg.bm * -0.10 + m.szReg.bs * -0.10, m.szReg.se * mo]);
      if (ok(m.momB)) sh.push(['Momentum reverses 8% in a month, the market flat', m.momB * -0.08, m.momSe * mo]);
      var top = m.names.slice().sort(function (a, z) { return z.rs - a.rs; })[0]; if (top) sh.push([esc(top.n) + ', the largest risk, down 30%', top.w * -0.30]);
    }
    return { all: all, sh: sh };
  }
  function stressNote(m) {
    return m.b === 'ma' ? 'Replayed on today’s funds and weights: each fund’s own fall where it was listed, otherwise what it tracks, in rupees (its index, gold or silver). Bond funds listed later are counted as flat. “To get back”: from the end of the fall to the index’s level before it.'
      : 'Replayed on today’s holdings: each name’s own fall where it was listed; otherwise its 60-month beta to the Nifty 50 times the Nifty 50’s fall, or the ' + esc(shortB(m)) + '’s own fall for a name too new to have a beta, marked “estimated”. Today’s names are ones that came through, so a replay flatters. The worst backtest month is the strategy’s own record against the index’s total return that calendar month. “To get back”: from the end of the fall to the index’s level before it.';
  }
  function shockNote(m) {
    return (m.b === 'ma' ? 'The Nifty 50 row uses the portfolio’s measured sensitivity to it; its range is one standard deviation of a month of the moves the Nifty 50 does not explain. The other rows move one thing and hold the rest still; a 1-point rise in rates takes about 4% off 5-year bonds.'
      : 'Through the portfolio’s measured sensitivities; each range is one standard deviation of a month of the moves that sensitivity does not explain. The last row moves one name and holds the rest still.');
  }
  function stressRead(m) {
    var big = m.stress.slice().sort(function (a, z) { return a.r - z.r; })[0], amt = m.amt, bn = shortB(m); if (!big) return '';
    return 'A repeat of ' + esc(big.label.replace(/^The /, 'the ')) + ' would cost about <b>' + lakh(Math.abs(big.r * amt)) + '</b> (' + pc(big.r) + '). The ' + esc(bn) + (ok(big.back) ? ' took ' + took(big.back) + ' to recover.' : ' has not recovered from it yet.');
  }
  /* v1.4.9 — TRY YOUR OWN: the rows above at the member's own numbers, by the same sums. It opens on the size row's own fall, so the two
     agree; what was typed is kept while the page is open. MultiAsset moves each class by itself; the rest use the measured sensitivities. */
  var ownV = {};
  function ownDef(m) {
    var W1 = function (K) { return m.names.reduce(function (a, x) { return a + (K.indexOf(x.cls) >= 0 ? x.w : 0); }, 0); };
    if (m.b !== 'ma') return m.szReg ? [{ k: 'l', n: 'Large companies (Nifty 100)', v: -10, lo: -60, hi: 40, s: 1, u: '%' }, { k: 's', n: 'Small companies (Smallcap 250)', v: -20, lo: -70, hi: 60, s: 1, u: '%' }] : [];
    return [{ k: 'in', n: 'Indian shares', v: -20, w: W1(['Indian shares']) }, { k: 'us', n: 'US shares', v: -20, w: W1(['US shares']) }, { k: 'gs', n: 'Gold and silver', v: 10, w: W1(['Gold', 'Silver']) }, { k: 'fx', n: 'The rupee against the dollar', v: 0, lo: -20, hi: 20, w: -((m.mix || {}).usd || 0) },
      { k: 'ir', n: 'Interest rates', v: 0, lo: -3, hi: 3, s: 0.25, u: ' points', w: -4 * W1(['Bonds']) }].filter(function (d) { return Math.abs(d.w) > 0.001; }).map(function (d) { d.lo = d.lo == null ? -60 : d.lo; d.hi = d.hi == null ? 60 : d.hi; d.s = d.s || 1; d.u = d.u || '%'; return d; });
  }
  function ownTxt(d, v) { return (v > 0 ? '+' : v < 0 ? '−' : '') + String(Math.abs(v)) + (d.u === ' points' && Math.abs(v) === 1 ? ' point' : d.u); }
  function ownSum(m, D1, V1) {
    var r = 0, se = NaN;
    if (m.b !== 'ma') { r = m.szReg.bm * V1.l / 100 + m.szReg.bs * (V1.s - V1.l) / 100; se = m.szReg.se * Math.sqrt(21); }
    else D1.forEach(function (d) { r += d.w * V1[d.k] / 100; });
    r = Math.max(-0.95, r);
    return '<b class="' + sg(r) + '">' + spc(r) + '</b> <span>' + (r * m.amt >= 0.5 ? '+' : '') + inr(r * m.amt) + ' on ' + lakh(m.amt) + '</span>' + (ok(se) ? ' <small>range ' + spc(Math.max(-0.95, r - se)) + ' to ' + spc(r + se) + '</small>' : '');
  }
  function ownAt(m, D1) { var V1 = {}, o = ownV[m.b] || {}; D1.forEach(function (d) { V1[d.k] = o[d.k] == null ? d.v : o[d.k]; }); return V1; }
  function ownBox(m) {
    var D1 = ownDef(m); if (!D1.length) return ''; var V1 = ownAt(m, D1);
    return '<div class="q-sub" id="q-own"><h3>Try your own</h3><div class="q-own">' + D1.map(function (d) {
      return '<label class="q2-rng"><span>' + d.n + ' <b id="q-own-' + d.k + '">' + ownTxt(d, V1[d.k]) + '</b></span><input type="range" data-q="own" data-k="' + d.k + '" min="' + d.lo + '" max="' + d.hi + '" step="' + d.s + '" value="' + V1[d.k] + '" aria-valuetext="' + ownTxt(d, V1[d.k]) + '"></label>'; }).join('') +
      '</div><p class="q-own-o" id="q-own-o" aria-live="polite">' + ownSum(m, D1, V1) + '</p><p class="q-note">' + (m.b === 'ma' ? 'Each class moves by what you set and the rest hold still; a point on interest rates takes about 4% off <span class="q-nw">5-year</span> bonds.' : 'By the same measured sensitivities as the rows above. A sketch of a bad month, not a forecast: in a real fall the names move together more.') + '</p></div>';
  }
  function ownDraw(el) {
    var D1 = ownDef(M), k = el.getAttribute('data-k'), d = D1.filter(function (x) { return x.k === k; })[0], out = D.getElementById('q-own-o'), lab = D.getElementById('q-own-' + k); if (!d || !out || !lab) return;
    (ownV[M.b] = ownV[M.b] || {})[k] = Number(el.value); lab.textContent = ownTxt(d, Number(el.value)); el.setAttribute('aria-valuetext', lab.textContent); out.innerHTML = ownSum(M, D1, ownAt(M, D1));
  }
  function q9(m) {
    var amt = m.amt, bn = shortB(m), SD = stressData(m), all = SD.all, sh = SD.sh;
    var mx = Math.max.apply(null, all.map(function (x) { return Math.max(ok(x.r) ? Math.abs(x.r) : 0, ok(x.b) ? Math.abs(x.b) : 0); }).concat([0.01]));
    var pbar = function (lab, v, cls) { return '<div class="q-pb"><span class="q-pbl">' + lab + '</span><span class="q-pbt"><span class="q-pbf ' + cls + (ok(v) && v > 0 ? ' q-pbf-up' : '') + '" style="width:' + (ok(v) ? Math.max(1.5, Math.min(100, Math.abs(v) / mx * 100)) : 0).toFixed(1) + '%"></span></span><span class="q-pbv ' + sg(v) + '">' + (ok(v) ? spc(v) : '—') + '</span></div>'; };
    var cards = all.map(function (x) {
      var back = x.fell === false ? 'did not fall that month' : ok(x.back) ? 'took <b>' + took(x.back) + '</b> to get back' : x.fell ? 'is <b>not back yet</b>' : '';
      return '<div class="q-scn' + (x.bt ? ' q-scn-bt' : '') + '"><div class="q-scn-h"><div class="q-scn-t"><b>' + nb(esc(x.t)) + '</b><small>' + x.sub + '</small></div><div class="q-scn-v ' + sg(x.r) + '">' + (x.r * amt >= 0.5 ? '+' : '') + inr(x.r * amt) + '<small>on ' + lakh(amt) + '</small></div></div>' +
        pbar(x.you, x.r, 'q-pbf-you') + pbar('The ' + esc(bn), x.b, 'q-pbf-idx') +
        '<p class="q-scn-f"><span>' + (back ? 'The ' + esc(bn) + ' ' + back : '') + '</span><span class="q-scn-tag">' + x.tag + '</span></p></div>';
    }).join('');
    var smx = Math.max.apply(null, sh.map(function (r) { return Math.abs(r[1]) || 0; }).concat([0.01]));
    return card('q-stress', 'Stress tests', '<div class="q-scns">' + cards + '</div>' +
      '<p class="q-note">' + stressNote(m) + '</p>' +
      (sh.length ? '<div class="q-sub"><h3>Shocks</h3><ul class="q-shk">' + sh.map(function (r) {
        return '<li><span class="q-shk-n">' + r[0] + (ok(r[2]) ? '<small>range ' + spc(r[1] - r[2]) + ' to ' + spc(r[1] + r[2]) + '</small>' : '') + '</span>' + dbar(r[1] / smx * 3) +
          '<span class="q-shk-v ' + sg(r[1]) + '">' + spc(r[1]) + '<small>' + inr(r[1] * amt) + '</small></span></li>'; }).join('') +
        '</ul><p class="q-note">' + shockNote(m) + '</p></div>' : '') + ownBox(m),
      { stamp: 'Long histories from 2007 · in rupees on ' + lakh(amt), reading: stressRead(m) });
  }
  function ordinal(n) { return n + (n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'); }
  function rankWord(i, n) { return i === 0 ? 'the best of ' + n : i === n - 1 ? 'the weakest of ' + n : i < n / 2 ? 'the ' + ordinal(i + 1) + '-best of ' + n : 'the ' + ordinal(n - i) + '-weakest of ' + n; }   // v1.3.7: not "1st-best", nor "19th-best of 20"
  function classRead(m) {                     // MultiAsset: which class carried the last three months, and which held back
    var R = m.mix.rows.filter(function (g) { return g.w > 0 && ok(g.m3); }).sort(function (a, z) { return z.m3 - a.m3; }); if (R.length < 2) return '';
    var lo = R[R.length - 1]; return 'Over the past three months <b>' + R[0].k.replace(/^(?!Indian|US)./, function (c) { return c.toLowerCase(); }) + '</b> did best (' + spc(R[0].m3) + ') and <b>' + lo.k.replace(/^(?!Indian|US)./, function (c) { return c.toLowerCase(); }) + '</b> least well (' + spc(lo.m3) + ').';
  }
  function q10(m) {
    var k = m.d.mkt || {}, f = m.d.fii || {}, ind = k.industries || {}, br = k.breadth || {}, vx = k.vix || {}, B = m.bstats || {};
    var heat = Object.keys(ind).map(function (n) { return [n, ind[n]]; }).sort(function (a, z) { return z[1].cyc - a[1].cyc; });
    var mine = {}; m.names.forEach(function (x) { var t = indKey(x); mine[t] = (mine[t] || 0) + x.w; });
    var big = Object.keys(mine).sort(function (a, z) { return mine[z] - mine[a]; })[0], rk = heat.map(function (h) { return h[0]; }).indexOf(big);
    var fl = f.cash || {}, pcr = function (v) { return (v > 0 ? '+' : '') + cr(v); };   // v1.3.9: signed both ways, as on the simple view and /fii-dii/
    return card('q-mkt', 'Market context', '<div class="q-tiles q-tiles4"><div class="q-tile"><div class="q-tk">Regime</div><div class="q-tv q-tvs">' + esc((k.regime || {}).label || '—') + '</div><div class="q-ts">the Nifty 50 against its 200-day average, and India VIX</div></div>' +
      '<div class="q-tile"><div class="q-tk">India VIX</div><div class="q-tv">' + f1(vx.last, 1) + '</div><div class="q-ts">' + (ok(vx.pctile_1y) ? 'higher than on ' + Math.round(vx.pctile_1y) + '% of the past year’s days' : '') + '</div></div>' +
      '<div class="q-tile"><div class="q-tk">Above 200-day average</div><div class="q-tv">' + f1(br.above200, 0) + '%</div><div class="q-ts">' + seps('of ' + (br.n ? br.n.toLocaleString('en-IN') : '—') + ' NSE stocks · above 50-day ' + f1(br.above50, 0) + '%') + '</div></div>' +
      '<div class="q-tile"><div class="q-tk">FII and DII cash</div><div class="q-tv q-tvs q-flows"><span><small>FII</small> <b class="' + sg(fl.fii && fl.fii.net) + '">' + pcr(fl.fii && fl.fii.net) + '</b></span> <span><small>DII</small> <b class="' + sg(fl.dii && fl.dii.net) + '">' + pcr(fl.dii && fl.dii.net) + '</b></span></div><div class="q-ts">' + nseDay(fl.date || f.data_date || '') + '</div></div></div>' +
      (br.hist && br.hist.length ? '<p class="q-note">Share of NSE stocks above their 200-day average, over time' + hiLo(br.hist.map(function (h) { return Array.isArray(h) ? h[1] : h; }), '%') + '</p>' + spark(br.hist.map(function (h) { return Array.isArray(h) ? h[1] : h; }), 600, 50, { label: 'Share of stocks above their 200-day average over time' }) : '') +
      (m.b === 'ma' ? '<div class="q-sub"><h3>Your asset classes, past three months</h3><div class="q-heatg">' + m.mix.rows.filter(function (g) { return g.w > 0; }).map(function (g) { var v = g.m3 * 100, t = Math.min(1, Math.abs(v) / 15); return '<div class="q-hc" style="background:' + (v >= 0 ? 'rgba(11,107,53,' : 'rgba(180,35,24,') + (0.1 + t * 0.55).toFixed(2) + ')"><span>' + esc(g.k) + '</span><b>' + spc(g.m3) + '</b><small>a month ' + spc(g.m1) + '</small></div>'; }).join('') + '</div></div>' :
      '<div class="q-sub"><h3>Industries since the rebalance</h3><div class="q-heatg">' + heat.map(function (h) { var v = h[1].cyc, t = Math.min(1, Math.abs(v) / 6); return '<div class="q-hc" style="background:' + (v >= 0 ? 'rgba(11,107,53,' : 'rgba(180,35,24,') + (0.1 + t * 0.55).toFixed(2) + ')"><span>' + esc(h[0]) + '</span><b>' + spc(v / 100) + '</b><small>a month ' + spc(h[1].m1 / 100) + '</small></div>'; }).join('') + '</div></div>') +
      (ok(B.pe) ? '<p class="q-note">' + seps('The ' + esc(shortB(m)) + ': P/E ' + f1(B.pe, 1) + ' · P/B ' + f1(B.pb, 2) + ' · ROE ' + f1(B.roe, 1) + '%' + (B.mixed ? ' (the Nifty 100 and Midcap 150, half each)' : '')) + '</p>' : ''),
      { stamp: (function () { var ix = k.indices || {}, ds = Object.keys(ix).map(function (z) { return ix[z] && ix[z].as_of; }).filter(Boolean).sort(), o2 = ds[0];
          return o2 && o2 < k.as_of ? 'Index closes to ' + day(o2, 1) + ' · breadth to ' + day(k.as_of, 1) + ' · flows carry their own date' : 'Official closes to ' + day(k.as_of, 1) + ' · each figure carries its own date'; })(), reading: m.b === 'ma' ? classRead(m) : big && rk >= 0 ? 'Your largest industry, <b>' + esc(big) + '</b>, is ' + rankWord(rk, heat.length) + ' since the rebalance.' : '' });
  }
  function fillWord(sf, base) {               // v1.3.7: in words; "shortfall" with a plus sign read as a cost
    var p = base ? sf / base : NaN; if (!ok(p)) return '—';
    return Math.abs(p) < 0.00005 ? '<b>the same</b>' : '<b class="' + sg(sf) + '">' + pc(Math.abs(p), 2) + (sf > 0 ? ' better' : ' worse') + '</b> (' + inr(Math.abs(sf)) + ')';
  }
  function q11(m) {
    if (m.b === 'ma' && m.demo) return '';
    if (m.demo) return lock('q-rebal', 'The rebalance', 'Before your orders: what this month’s list changes in risk, style, industries and costs. After them: your fills against the list’s prices.');
    var s = S(), T = s.targets(), tv = 0, tw = {}, out = [], inn = [], rez = 0;
    Object.keys(T).forEach(function (k) { tv += T[k].q * T[k].price; });
    Object.keys(T).forEach(function (k) { tw[k] = tv > 0 ? T[k].q * T[k].price / tv : 0; });
    var cur = {}, curQ = {}; if (m.src === 'held') m.names.forEach(function (x) { cur[x.t] = x.w; curQ[x.t] = Number(x.q); });
    var keys = {}; Object.keys(tw).concat(Object.keys(cur)).forEach(function (k) { keys[k] = 1; });
    var turn = 0; Object.keys(keys).forEach(function (k) { var a = cur[k] || 0, b = tw[k] || 0; turn += Math.abs(b - a); if (!a && b) inn.push(k); else if (a && !b) out.push(k); else if (T[k] && curQ[k] !== Number(T[k].q)) rez++; });   // v1.3.5: a resize is a change in shares; weights drift with prices on their own
    turn /= 2;
    var cost = costs(m), L = orders(m), sf = 0, base2 = 0, nF = 0;   // v1.3.7: a fill over 35% from the list's price is a split not on file yet, or a slip of the keyboard: left out
    L.forEach(function (r) { if (r[6]) return; var lp = Number(r[5]), fp = Number(r[4]), q = Number(r[3]); if (!(lp > 0 && fp > 0 && q > 0) || Math.abs(fp / lp - 1) > 0.35) return; var sd2 = r[2] === 'S' ? 1 : -1; sf += q * (fp - lp) * sd2; base2 += q * lp; nF++; });
    var held = m.src === 'held', trade = cost ? Math.min(cost.buy, cost.sell) / m.value : 0;   // v1.3.7: turnover is what the orders swap: the lesser of buys and sells, as funds report it, so money added is not turnover. It printed the drift in weights: "2%" beside ₹307 of sales
    return card('q-rebal', 'The rebalance', '<ul class="q-facts"><li>' + (m.lost ? 'Your saved holdings didn’t load, so there is nothing here to compare the list with' : !held ? 'No holdings recorded yet: all <b>' + inn.length + '</b> on the list are to buy' : held && !inn.length && !out.length && !rez ? 'Your shares match the list' + (turn >= 0.005 ? '. Prices have moved <b>' + pc(turn, 0) + '</b> of the weights since' : '') : 'One-way turnover <b>' + (held ? (trade < 0.0005 ? 'under 0.1%' : pc(trade, trade < 0.1 ? 1 : 0)) : '—') + '</b>' + (held ? ' · ' + inn.length + ' in, ' + out.length + ' out, ' + rez + ' resized' : '')) + '</li>' +
      (cost ? '<li>' + seps('Estimated costs <b>' + inr(cost.ch + cost.imp) + '</b> (' + bpw(cost.bps) + ') · buys ' + inr(cost.buy) + ', sells ' + inr(cost.sell) + ' · cash ' + (cost.buy > cost.sell ? 'needed ' + inr(cost.buy - cost.sell) : 'freed ' + inr(cost.sell - cost.buy))) + '</li>' : '<li>Nothing to trade against the list.</li>') +
      '<li>Your fills against the list’s prices ' + tip('shortfall', 'this figure') + ': ' + (nF ? fillWord(sf, base2) + ' over ' + nF + ' recorded fill' + (nF === 1 ? '' : 's') : 'shows once you record what went through') + '</li></ul>',
      { stamp: 'This month’s list against ' + (held ? 'your holdings' : 'an empty portfolio') });
  }
  /* v1.3.0 F7: the ledger began with v1.2.0 (16 Dec 2026), so older holdings had no date. The page knows when this
     list was placed (the "Rebalance done" tick) and the previous set (mfc_book_hist_v1 keeps the current and the
     previous one): a name new in this list was bought on its placed date; a name also in the previous set is dated at
     that list's day and marked "or earlier".
     v1.4.6: either can be a day the market was shut. November's list is dated Sunday 1 Nov and nothing could be bought before Monday,
     so the card counted a day too many ("at least 55 days") and would have called a gain long-term a day too soon. Both start from the
     next session now, and every count from an estimated date says "about". */
  function sesFrom(m, d) {
    var i, z; d = String(d).slice(0, 10);
    if (d >= m.ses[0]) for (i = 0; i < m.ses.length; i++) if (m.ses[i] >= d) return m.ses[i];
    z = new Date(d + 'T12:00:00Z'); if (isNaN(z)) return d;
    for (i = 0; i < 12 && (z.getUTCDay() % 6 === 0 || W._nseHolidayOn && W._nseHolidayOn(new Date(z.getUTCFullYear(), z.getUTCMonth(), z.getUTCDate()))); i++) z.setUTCDate(z.getUTCDate() + 1);
    return z.toISOString().slice(0, 10);
  }
  function about(x, k) { return x.heldEst && (k === 'held' || k === 'toLt') && ok(x[k]) ? 'about ' : ''; }
  function runDay(k) { var a = /^(\d{4})(\d{2})(\d{2})/.exec(String(k || '')), b2 = /^d(\d{4}-\d{2}-\d{2})/.exec(String(k || '')); return a ? a[1] + '-' + a[2] + '-' + a[3] : b2 ? b2[1] : null; }
  function listDates() {
    var s = S(), sub = W._currentSub || {}, out = { placed: null, prevDay: null, prev: {}, cur: {} };
    try { var e = s.doneAll()[s.bookKey()]; if (e && e.on && e.c === s.cycleId() && e.t) out.placed = s.istDay ? s.istDay(e.t) : String(e.t).slice(0, 10); } catch (x) {}
    try { var o = JSON.parse(localStorage.getItem('mfc_book_hist_v1') || '{}') || {}, sl = o[String(sub.strategy || '')] || o[String(s.strat() || '')];
      if (sl && sl.prev) { (sl.prev.tickers || []).forEach(function (t) { out.prev[t] = 1; }); out.prevDay = runDay(sl.prev.key) || String(sl.prev.when || '').slice(0, 10) || null; }
      if (sl && sl.cur) (sl.cur.tickers || []).forEach(function (t) { out.cur[t] = 1; });
    } catch (x) {}
    return out;
  }
  /* v1.3.7: long-term means held for MORE than 12 months, so the first such day is the one after the same date a year on
     (the page counted 365 days, which is a day early, and two in a leap year) */
  function ltFrom(d) { var z = new Date(String(d).slice(0, 10) + 'T12:00:00Z'); z.setUTCFullYear(z.getUTCFullYear() + 1); z.setUTCDate(z.getUTCDate() + 1); return z.toISOString().slice(0, 10); }
  function isLt(d, on) { return String(on).slice(0, 10) >= ltFrom(d); }
  function taxKind(x) { return (MA_FUND[x.t] || ['', 'eq'])[1]; }
  function slab() { try { var v = W._taxSlab ? Number(W._taxSlab()) : 30; return v > 0 ? v / 100 : 0.30; } catch (e) { return 0.30; } }   // the member's own answer on the dashboard's cost card, 30% until then
  function bucket(kind, lt) { return kind === 'debt' ? 'o' : kind === 'fo' ? (lt ? 'f' : 'o') : lt ? 'l' : 's'; }
  function rateOf(b2) { return b2 === 's' ? TAX.st : b2 === 'o' ? slab() : TAX.lt; }
  /* v1.3.7: orders recorded before a split or a bonus, in today's shares: the same money, more shares, a lower price each */
  function footing(L, spl, px) {
    return L.map(function (r) {
      var day = String(r[7] || r[0]).slice(0, 10), z = spl[r[1]] || [], k = z.reduce(function (a, v) { return day < v[0] ? a * v[1] : a; }, 1), p = Number(r[4]) / k, lp = Number(r[5]) / k;
      // recorded after it, against a list that still had the old price: the close of that day says which of the two prices is old
      var c = z.length && px ? px(r[1], day) : 0; if (c > 0) z.forEach(function (v) { if (day >= v[0] && daysBetween(v[0], day) < 45) { if (oldPx(p, c, v[1])) p /= v[1]; if (oldPx(lp, c, v[1])) lp /= v[1]; } });
      var o = r.slice(); o[3] = Number(r[3]) * k; o[4] = p; o[5] = lp; return o;      // v1.4.5: with how the row is known (mfc-simple.js, the ledger)
    });
  }
  function oldPx(p, now, f) { return p > 0 && Math.abs(Math.log(p / (now * f))) < Math.abs(Math.log(p / now)); }
  /* the recorded orders in today's shares, for the tax lots and the fills */
  function orders(m) {
    var spl = {}, sx = m.d.sx || {}; Object.keys(sx).forEach(function (t) { spl[t] = sx[t]; }); m.names.forEach(function (x) { spl[x.t] = x.spl; });
    return footing(S().ledger(), spl, function (t, day) { return closeOn(m, t, day); });
  }
  function closeOn(m, t, day) {                // a name's official close on a day, or the last one before it; 0 where there is none
    var x = m.names.filter(function (y) { return y.t === t; })[0], c = x ? x.c : (m.d.sc || {})[t], i; if (!c) return 0;
    for (i = m.ses.length - 1; i >= 0; i--) if (m.ses[i] <= day && ok(c[i])) return c[i];
    return 0;
  }
  /* v1.4.5 — THE RECORD: the orders, oldest first, with the shares held before the first of them, so the rows always come to the shares in
     hand. `from` is the day it is whole from (`after`: from after that day). `gap`: a sale can have been made earlier in this tax year. The
     record began with v1.2.0 (16 Dec 2026), and until v1.4.5 the "Rebalance done" tick wrote nothing to it, so an empty record did not mean
     that nothing was sold: the Tax card said "Realised this year ₹0" and "estimated tax so far ₹0" to members who had just sold. */
  function record(m) {
    var s = S(), L = orders(m).map(function (r, i) { return [r, i]; }).sort(function (a, z) { return a[0][0] < z[0][0] ? -1 : a[0][0] > z[0][0] ? 1 : a[1] - z[1]; }).map(function (x) { return x[0]; }),
      F = s.ledgerFrom ? s.ledgerFrom() : { d: '' }, from = F.d, LD = listDates(), H = {}, net = {}, sold = {}, paid = {}, add = [];
    if (m.src === 'held') m.names.forEach(function (x) { H[x.t] = x; });
    L.forEach(function (r) { var t = r[1], q = Number(r[3]); net[t] = (net[t] || 0) + (r[2] === 'S' ? -q : q); if (r[2] === 'S') sold[t] = 1; else paid[t] = (paid[t] || 0) + q * r[4]; });
    function excess(t, n) {                    // the record has more than is held: the estimates give way, and what is left went at a price nobody recorded
      for (var i = L.length - 1; i >= 0 && n > 0; i--) if (L[i][1] === t && L[i][2] === 'B' && (L[i][6] === 'e' || L[i][6] === 'o')) { var u = Math.min(n, L[i][3]); L[i][3] -= u; n -= u; }
      if (n >= 1) { L.push([today(), t, 'S', n, 0, 0, 'x']); sold[t] = 1; }
    }
    Object.keys(H).forEach(function (t) {
      var x = H[t], miss = Number(x.q) - (net[t] || 0), p = x.p, d = '', est = '', c;
      if (net[t] && Math.abs(miss) < 1) return;                           // a split's part share
      if (miss < 0) { excess(t, -miss); return; }
      if (paid[t] && !sold[t]) { c = (x.q * x.p - paid[t]) / miss; if (c > x.p / 3 && c < x.p * 3) p = c; }   // the earlier shares' own price, out of the average
      if (LD.prev[t] && LD.prevDay) { d = sesFrom(m, LD.prevDay); est = 'or earlier'; } else if (LD.placed) { d = sesFrom(m, LD.placed); est = 'list'; }
      add.push([from || today(), t, 'B', miss, p, 0, 'o', '', d, est]);
    });
    Object.keys(net).forEach(function (t) { if (H[t]) return; if (net[t] <= -1) add.push([from || today(), t, 'B', -net[t], 0, 0, 'o', '', '', '']); else if (net[t] >= 1) excess(t, net[t]); });
    var gap = (!from ? m.src === 'held' : from > fy() || F.after && from === fy()) && !!(s.soldBefore && s.soldBefore(from || today()));
    return { gap: gap, rows: add.concat(L).filter(function (r) { return r[3] > 0; }), from: from, after: !!F.after, sold: sold, est: L.filter(function (r) { return r[6] === 'e'; }).length };
  }
  function lots(m) {                         // FIFO lots from the record (F7: shares held before it are dated from the lists)
    var rec = m.rec = record(m), book = {}, realised = [], fyStart = fy(), now = today();
    rec.sales = rec.soft = rec.bare = rec.unk = 0;
    rec.rows.forEach(function (r) {
      var t = r[1], how = r[6] || '', b = book[t] = book[t] || [];
      if (r[2] === 'B') { b.push({ d: how === 'o' ? r[8] || null : how === 'e' ? sesFrom(m, r[0]) : r[0], q: Number(r[3]), p: Number(r[4]), how: how, est: how === 'o' ? (r[9] == null ? 'or earlier' : r[9]) : how === 'e' ? 'list' : '' }); return; }
      var typed = Number(r[4]) > 0, p = how === 'x' ? 0 : Number(r[4]) || closeOn(m, t, r[0]) || Number(r[5]) || 0, left = Number(r[3]), got = [], lost = !(p > 0);
      while (left > 0 && b.length) {
        var l = b[0], u = Math.min(left, l.q); if (!(l.p > 0)) lost = true;
        got.push({ t: t, q: u, g: u * (p - l.p), k: bucket(taxKind({ t: t }), !!l.d && isLt(l.d, r[0])) });
        l.q -= u; left -= u; if (l.q < 1e-6) b.shift();
      }
      if (r[0] < fyStart || rec.gap && (r[0] < rec.from || r[0] === rec.from && rec.after && !how)) return;
      rec.sales++; if (lost || left >= 1) { rec.unk++; return; }          // no price, or no cost: left out, and the card says so
      if (how === 'e') rec.soft++; else if (!typed) rec.bare++;
      realised = realised.concat(got);
    });
    if (m.src === 'model') return realised;       // v1.3.7: the list as if placed: it printed a "gain on paper", and a tax on it, for shares nobody had bought
    m.names.forEach(function (x) {
      var b = book[x.t] || [], kind = taxKind(x), cost = b.reduce(function (a, l) { return a + l.q * l.p; }, 0);
      // none of it recorded order by order, and none sold: the average price on the member's page is what these shares cost
      if (cost > 0 && x.p > 0 && !rec.sold[x.t] && b.every(function (l) { return l.how; })) b.forEach(function (l) { l.p *= x.q * x.p / cost; });
      x.lots = b;
      var first = b.filter(function (l) { return l.d; })[0]; x.held = first ? Math.max(0, daysBetween(first.d, now)) : NaN; x.heldEst = first ? first.est || '' : '';
      var lt = b.every(function (l) { return l.d && isLt(l.d, now); });
      x.term = !b.length ? '' : kind === 'debt' ? 'Slab rate' : lt ? 'Long-term' : 'Short-term'; x.toLt = first && !lt && kind !== 'debt' ? Math.max(0, daysBetween(now, ltFrom(first.d))) : NaN;
      x.tb = { s: 0, o: 0, l: 0, f: 0 }; b.forEach(function (l) { x.tb[bucket(kind, !!l.d && isLt(l.d, now))] += l.q * (x.px - l.p); });
      x.g = x.tb.s + x.tb.o + x.tb.l + x.tb.f; x.gp = x.p > 0 ? x.px / x.p - 1 : NaN;
      x.ga = x.p > 0 ? x.q * (x.px - x.p) : NaN;      // v1.4.7: the gain on the average cost, for the sheet that prints that cost: x.g counts the oldest shares as sold first, as the tax does, and didn't agree with the Gain % beside it
      x.taxNow = ['s', 'o', 'l', 'f'].reduce(function (a, k) { return a + Math.max(0, x.tb[k]) * rateOf(k); }, 0);
    });
    return realised;
  }
  /* v1.3.3, v1.3.7: a year's tax by kind of gain. s: Indian shares up to 12 months, 20%. o: at the slab (US, gold and silver
     funds up to 12 months; bond funds always). l: Indian shares after 12 months, 12.5% above ₹1.25 lakh. f: US, gold and
     silver funds after 12 months, 12.5%. A long-term loss comes off long-term gains only; a short-term loss off any gain,
     the dearest first. */
  function taxFY(g) {
    var v = {}, rate = { s: TAX.st, o: slab(), f: TAX.lt, l: TAX.lt - 1e-9 }, K = Object.keys(rate); K.forEach(function (k) { v[k] = Math.max(0, g[k] || 0); });
    var off = function (loss, ks) { ks.sort(function (a, z) { return rate[z] - rate[a]; }).forEach(function (k) { var u = Math.min(loss, v[k]); v[k] -= u; loss -= u; }); };
    off(Math.max(0, -(g.l || 0)) + Math.max(0, -(g.f || 0)), ['l', 'f']);
    off(Math.max(0, -(g.s || 0)) + Math.max(0, -(g.o || 0)), ['s', 'o', 'l', 'f']);
    return { tax: v.s * TAX.st + v.o * slab() + v.f * TAX.lt + Math.max(0, v.l - TAX.exempt) * TAX.lt, used: Math.min(TAX.exempt, v.l) };
  }
  /* the year so far, and what selling everything today would add: one sum for the view and the PDF */
  function taxNow(m) {
    var R = { s: 0, o: 0, l: 0, f: 0 }, A = {}, o = { G: 0, nS: 0, nL: 0, soon: 0 };
    (m.realised || []).forEach(function (r) { R[r.k] += r.g; });
    ['s', 'o', 'l', 'f'].forEach(function (k) { A[k] = R[k]; });
    m.names.forEach(function (x) { if (x.tb) ['s', 'o', 'l', 'f'].forEach(function (k) { if (ok(x.tb[k])) A[k] += x.tb[k]; }); if (ok(x.g)) o.G += x.g; if (x.term === 'Short-term') { o.nS++; if (ok(x.toLt) && x.toLt <= 60) o.soon++; } else if (x.term === 'Long-term') o.nL++; });
    var a = taxFY(R), z = taxFY(A); o.st = R.s + R.o; o.lt = R.l + R.f; o.soFar = a.tax; o.used = a.used; o.inc = z.tax - a.tax;
    o.unk = m.names.filter(function (x) { return x.lots && x.lots.some(function (l) { return !l.d; }); }).length;
    return o;
  }
  function lotNote(m) {      // v1.4.7: only when the two ways of counting give this member different sums
    var a = 0, b = 0; m.names.forEach(function (x) { if (ok(x.g) && ok(x.ga)) { a += x.g; b += x.ga; } });
    return Math.abs(a - b) < 1 ? '' : 'The gain here takes your oldest shares as sold first, as the tax rules do. The ' + (m.b === 'ma' ? 'funds table' : 'holdings sheet') + ' uses your average cost, so its total is ' + inr(b) + '. ';
  }
  function taxNote(m) {
    return lotNote(m) + (m.b === 'ma' ? 'Information only, before surcharge and cess. Indian share funds: 20% up to 12 months, 12.5% after, above ₹1.25 lakh a year. US, gold and silver funds: your income-tax slab up to 12 months, 12.5% after. Bond funds: your slab however long you hold them. Your slab is taken as ' + Math.round(slab() * 100) + '%. The column is each fund sold on its own; the total above sets this year’s losses against its gains and takes the exemption first. The list still decides what to sell. Your broker’s tax P&amp;L is the record for filing.'
      : 'Information only, at 20% short-term and 12.5% long-term above ₹1.25 lakh a year, before surcharge and cess. The column is each name sold on its own; the total above sets this year’s losses against its gains (a short-term loss against either kind) and takes the exemption first. The list still decides what to sell. Your broker’s tax P&amp;L is the record for filing.');
  }
  function fy() { var d = new Date(Date.now() + 330 * 60000), y = d.getUTCMonth() >= 3 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; return y + '-04-01'; }
  function today() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }
  function daysBetween(a, b) { return Math.round((new Date(String(b).slice(0, 10)) - new Date(String(a).slice(0, 10))) / 864e5); }
  function q12(m) {
    if (m.demo) return lock('q-tax', 'Tax', 'Each holding’s lots: days held, short- or long-term, days until long-term, and the tax if sold today' + (m.b === 'ma' ? ', at each fund’s own rate' : '') + '. This year’s realised gains and the ₹1.25 lakh long-term exemption left.');
    if (m.src === 'model') return card('q-tax', 'Tax', '<p class="q-p">' + (m.lost ? 'Your saved holdings didn’t load, so the tax on them can’t be shown. Once they do' : 'No holdings are recorded yet, so there is nothing to tax. Once you have placed the list and ticked “Rebalance done”') + ', this shows each holding’s days held, its term and the tax if you sold today.</p>', { stamp: 'From the orders this page recorded' });
    var X = taxNow(m), st = X.st, lt = X.lt, soFar = X.soFar, exU = X.used, unk = X.unk, G = X.G, nS = X.nS, nL = X.nL, soon = X.soon, inc = X.inc, ma = m.b === 'ma';
    /* v1.4.5: a figure only for the sales on record. `gap`: some can have come before the record; `blank`: none that is on it has a price */
    var rec = m.rec || {}, gap = rec.gap, n = rec.sales || 0, nU = rec.unk || 0, nE = rec.soft || 0, nC = rec.bare || 0, blank = (gap || nU) && n === nU, late = rec.after, fd = gap && rec.from ? dayP(rec.from, today()) : '', sales = function (k) { return k + ' sale' + (k === 1 ? '' : 's'); };
    var pnl = 'in your broker’s tax P&amp;L', rest = '. Any sales ' + (late ? 'up to that day' : 'before that') + ', from ' + day(fy()) + ', are ' + pnl + '.';
    return card('q-tax', 'Tax', '<div class="q-tiles">' + qtile('Gain on paper', inr(G), m.liveN ? pricesOf() : 'at the closes of ' + day(m.asof, 1), sg(G)) + qtile('Tax if sold today', inr(Math.max(0, inc)), inc < -0.5 ? 'selling all of it would cut this year’s tax by ' + inr(-inc) : 'all of it: losses set off, ₹1.25 lakh long-term exempt' + (ma ? ' on Indian share funds' : '')) +
      qtile('Short-term', nS + nL ? nS + ' of ' + (nS + nL) : '—', nS + nL ? (soon ? soon + ' turn long-term within 60 days' : (ma ? 'funds held up to a year; bonds are always at your slab' : 'names held up to a year')) : 'no dates recorded yet') +
      (blank ? qtile('Realised this year', '—', gap ? (fd ? 'sales ' + (late ? 'up to ' : 'before ') + fd + ' aren’t counted here' : 'no orders on record yet') : 'no price on record for ' + sales(nU))
        : qtile('Realised this year', inr(st + lt), gap ? (late ? 'after ' : 'since ') + fd + '; earlier sales aren’t counted' : 'exemption used ' + inr(exU) + ' of ' + inr(TAX.exempt), (st + lt) ? sg(st + lt) : '')) + '</div>' +
      '<div class="q-tw q-gap"><table class="q-t q-nostack q-taxt"><thead><tr><th scope="col">Name</th><th scope="col" class="q-n q-wo">Days held</th><th scope="col" class="q-wo">Term</th><th scope="col" class="q-n q-wo">Days to long-term</th><th scope="col" class="q-n">Gain</th><th scope="col" class="q-n">Tax<span class="q-wo"> if sold today</span></th></tr></thead><tbody>' +
      m.names.map(function (x) {
        var held = about(x, 'held') + fmt(x.held, 'int');
        var line = x.term ? esc(x.term) + (x.term === 'Slab rate' ? ', however long it is held' : x.term === 'Short-term' && ok(x.toLt) ? ' for ' + about(x, 'toLt') + Math.round(x.toLt) + ' more day' + (Math.round(x.toLt) === 1 ? '' : 's') : ok(x.held) ? ' · held ' + held + ' days' : '') : 'dates not recorded';
        return '<tr><th scope="row">' + esc(x.n) + '<small class="q-nar">' + line + '</small></th><td class="q-n q-wo">' + held + (x.heldEst ? '<small>from your lists</small>' : '') + '</td><td class="q-wo">' + (x.term ? '<span class="q-term q-term-' + (x.term === 'Short-term' ? 's' : 'l') + '">' + esc(x.term) + '</span>' : '—') + '</td><td class="q-n q-wo">' + about(x, 'toLt') + fmt(x.toLt, 'int') + '</td><td class="q-n ' + sg(x.g) + '">' + inr(x.g) + '</td><td class="q-n">' + inr(x.taxNow) + '</td></tr>'; }).join('') + '</tbody></table></div>' +
      '<ul class="q-facts">' + (blank ? (!gap ? '' : fd ? '<li>The record of your orders here begins ' + (late ? 'after' : 'on') + ' <b>' + fd + '</b>' + (n ? '' : ', and nothing has been sold since') + rest + '</li>' : '<li>No orders are on record here yet. Any sales from ' + day(fy()) + ' are ' + pnl + '.</li>') :
        '<li>' + (gap ? 'Realised ' + (late ? 'after ' : 'since ') + fd : 'Realised this financial year (from ' + day(fy()) + ')') + ': <span class="q-nw">short-term <b class="' + sg(st) + '">' + inr(st) + '</b></span>, <span class="q-nw">long-term <b class="' + sg(lt) + '">' + inr(lt) + '</b></span>' + (gap ? rest : '') + '</li>' +
        '<li>' + seps('Long-term exemption: <b>' + inr(exU) + '</b> used' + (gap ? ' on these' : '') + ' of ' + inr(TAX.exempt) + (ma ? ' (Indian share funds only)' : '') + ' · estimated tax ' + (gap ? 'on these' : 'so far') + ' <b>' + inr(soFar) + '</b>') + '</li>') +
      (nE ? '<li>' + (nE === n ? (n === 1 ? 'This sale is an estimate' : 'These ' + sales(n) + ' are estimates') : '<b>' + nE + '</b> of the ' + sales(n) + (nE === 1 ? ' is an estimate' : ' are estimates')) + ', at the price when you ticked “Rebalance done”. Your broker’s tax P&amp;L has the exact one' + (nE === 1 ? '' : 's') + '.</li>' : '') +
      (nC ? '<li><b>' + sales(nC) + '</b> had no price typed, so that day’s closing price is used.</li>' : '') +
      (nU ? '<li><b>' + sales(nU) + '</b> left out: ' + (nU === 1 ? 'its' : 'their') + ' price, or what the shares cost, is not on record.</li>' : '') +
      '<li>Advance tax: <a href="dashboard.html#advance-tax">the dates and the calculator →</a></li></ul>' +
      (unk ? '<p class="q-note">' + unk + ' name' + (unk === 1 ? '' : 's') + ' were bought before this page kept a record, so ' + (unk === 1 ? 'its' : 'their') + ' dates are unknown and counted as short-term at the average price.</p>' : '') +
      (m.names.some(function (x) { return x.heldEst; }) ? '<p class="q-note">“From your lists” and “about”: an estimate. It counts from the day you ticked this list as placed or, for a name your previous list had too, from the first trading day on or after that list’s date; you may have bought it earlier, or a few days later. The exact dates are in your broker’s tax P&amp;L, and they decide when a gain turns long-term. Each order you record here replaces the estimate.</p>' : '') +
      '<p class="q-note">' + taxNote(m) + '</p>',
      { stamp: 'From your holdings and the orders on record' });
  }
  function btData(m) {                        // v1.3.4: shared with the PDF
    var bm = m.d.btm && m.d.btm.books && m.d.btm.books[m.b]; if (!bm) return null;
    var v = bm.months.map(function (x) { return x[1]; }), pos = v.filter(function (x) { return x > 0; }), neg = v.filter(function (x) { return x <= 0; });
    var run = 0, best = 0; v.forEach(function (x) { run = x < 0 ? run + 1 : 0; best = Math.max(best, run); });
    var lo = Math.floor(Math.min.apply(null, v) / 5) * 5, hi = Math.ceil(Math.max.apply(null, v) / 5) * 5, bins = []; for (var b = lo; b < hi; b += 5) bins.push([b, 0]);
    v.forEach(function (x) { var i = Math.min(bins.length - 1, Math.floor((x - lo) / 5)); bins[i][1]++; });
    var mx = Math.max.apply(null, bins.map(function (x) { return x[1]; }));
    var roll = []; for (var i = 11; i < v.length; i++) { var g = 1; for (var j = i - 11; j <= i; j++) g *= 1 + v[j] / 100; roll.push(g - 1); }
    var years = {}; bm.months.forEach(function (x) { var y = x[0].slice(0, 4), mo = +x[0].slice(5) - 1; (years[y] = years[y] || [])[mo] = x[1]; });
    var rf = 0.065;   // the rate behind the site's published backtests
    var g1 = 1, pk = 1, mdd = 0; v.forEach(function (x) { g1 *= 1 + x / 100; pk = Math.max(pk, g1); mdd = Math.min(mdd, g1 / pk - 1); });
    var annB = Math.pow(g1, 12 / v.length) - 1, fr = v.map(function (x) { return x / 100; });
    return { bm: bm, v: v, pos: pos, neg: neg, best: best, lo: lo, hi: hi, bins: bins, mx: mx, roll: roll, years: years, minM: Math.min.apply(null, v),
             sharpe: sharpeOf(fr, rf, 12), sortino: sortinoOf(fr, rf, 12), calmar: mdd ? annB / Math.abs(mdd) : NaN, mdd: mdd };
  }
  /* v1.4.9 — BY HOW LONG IT WAS HELD: every run of 1 to 36 months in the backtest, beside the index's total return over the same calendar
     months, and the backtest's three deepest falls. The card had the worst month and the average one, and nothing between a month and a year. */
  function holdData(m, B) {
    var L = m.base.long && m.base.long[m.b], mo = B.bm.months, r = B.v.map(function (x) { return x / 100; }), b = null, at;
    if (L && L.m0 && L.months) { at = (+mo[0][0].slice(0, 4) - +L.m0.slice(0, 4)) * 12 + (+mo[0][0].slice(5, 7) - +L.m0.slice(5, 7)) - 1; if (at >= 0 && at + r.length <= L.months.length) b = L.months.slice(at, at + r.length); }
    var rows = [1, 3, 6, 12, 24, 36].map(function (k) {
      var g = [], ahead = 0; for (var i = 0; i + k <= r.length; i++) { var x = compound(r, i, i + k); g.push(x); if (b && x > compound(b, i, i + k)) ahead++; }
      return { k: k, n: g.length, up: g.filter(function (x) { return x > 0; }).length / g.length, ahead: b ? ahead / g.length : NaN, mid: quant(g, 0.5), lo: Math.min.apply(null, g) };
    }).filter(function (x) { return x.n >= 12; });
    var falls = drawdowns(path(r)).slice(0, 3).map(function (d) {
      return { pk: d.pk ? ym(mo[d.pk - 1][0]) : 'the start', tr: ym(mo[d.tr - 1][0]), rec: d.rec != null ? ym(mo[d.rec - 1][0]) : 'not yet', d: d.d, b: b ? compound(b, d.pk, d.tr) : NaN };
    });
    return { rows: rows, falls: falls, years: Math.floor(r.length / 12), from: ym(mo[0][0]) };
  }
  function held(k) { return k === 1 ? '1 month' : k < 12 ? k + ' months' : k === 12 ? '1 year' : k / 12 + ' years'; }
  function holdNote(m, X) { return 'Backtest, before tax. Every run of that length from ' + X.from + ', so they overlap: there are only ' + X.years + ' separate years here, and the longer rows rest on very few. The ' + esc(shortB(m)) + ' counts dividends, over the same calendar months. Not a promise.'; }
  function holdBox(m, B) {
    var X = holdData(m, B); if (!X.rows.length) return '';
    return '<div class="q-sub"><h3>By how long it was held</h3><div class="q-tw"><table class="q-t q-nostack q-hold"><thead><tr><th scope="col">Held for</th><th scope="col" class="q-n">Gained</th><th scope="col" class="q-n">' + wn('Ahead of the index', 'Beat index') + '</th><th scope="col" class="q-n">' + wn('Middle run', 'Middle') + '</th><th scope="col" class="q-n">' + wn('Worst run', 'Worst') + '</th></tr></thead><tbody>' +
      X.rows.map(function (x) { return '<tr><th scope="row">' + held(x.k) + '</th><td class="q-n">' + pc(x.up, 0) + '</td><td class="q-n">' + pc(x.ahead, 0) + '</td><td class="q-n ' + sg(x.mid) + '">' + spc(x.mid, 0) + '</td><td class="q-n ' + sg(x.lo) + '">' + spc(x.lo, 0) + '</td></tr>'; }).join('') +
      '</tbody></table></div><p class="q-note">' + holdNote(m, X) + '</p></div>' +
      (X.falls.length ? '<div class="q-sub"><h3>The backtest’s deepest falls</h3><div class="q-tw"><table class="q-t"><thead><tr><th>Peak</th><th>Low</th><th>Back</th><th class="q-n">Depth</th><th class="q-n">The index</th></tr></thead><tbody>' +
        X.falls.map(function (d) { return '<tr><td>' + d.pk + '</td><td>' + d.tr + '</td><td>' + d.rec + '</td><td class="q-n q-neg">' + pc(d.d) + '</td><td class="q-n ' + sg(d.b) + '">' + spc(d.b) + '</td></tr>'; }).join('') + '</tbody></table></div><p class="q-note">Month-end to month-end, so the falls inside a month were deeper.</p></div>' : '');
  }
  function q13(m) {
    var B = btData(m); if (!B) return '';
    var bm = B.bm, v = B.v, pos = B.pos, neg = B.neg, best = B.best, lo = B.lo, hi = B.hi, bins = B.bins, mx = B.mx, roll = B.roll, years = B.years, minM = B.minM;
    return card('q-model', 'The strategy, by the numbers', '<p class="q-p"><b>Backtest.</b> ' + esc(bm.range) + '. Monthly returns before tax, as printed on the strategy page. Not this portfolio’s record.</p>' +
      '<ul class="q-facts"><li>Positive months <b>' + pos.length + ' of ' + v.length + '</b> (' + pc(pos.length / v.length, 0) + ')</li><li>Average up month <b class="q-pos">' + spc(mean(pos) / 100) + '</b> · average down month <b class="q-neg">' + spc(mean(neg) / 100) + '</b></li><li>Worst month <b class="q-neg">' + spc(minM / 100) + '</b> · longest losing run <b>' + best + ' months</b></li>' +
        '<li>' + seps('Sharpe <b>' + f1(B.sharpe, 2) + '</b> · Sortino <b>' + f1(B.sortino, 2) + '</b> · Calmar <b>' + f1(B.calmar, 2) + '</b> · max drawdown <b class="q-neg">' + pc(B.mdd) + '</b> <small>(backtest, monthly, before tax, over a 6.5% risk-free rate)</small>') + '</li></ul>' +
      '<div class="q-sub"><h3>Monthly returns</h3><div class="q-hist" role="img" aria-label="Histogram of the backtest’s monthly returns">' + bins.map(function (x) { return '<div class="q-hb ' + (x[0] < 0 ? 'q-hbn' : '') + '" style="height:' + (x[1] / mx * 100).toFixed(0) + '%" title="' + f1(x[0], 0) + '% to ' + f1(x[0] + 5, 0) + '%: ' + x[1] + ' month' + (x[1] === 1 ? '' : 's') + '"><span>' + (x[1] || '') + '</span></div>'; }).join('') + '</div><p class="q-note">Months in steps of 5 points, from ' + f1(lo, 0) + '% to ' + f1(hi, 0) + '%.</p></div>' +
      (roll.length > 1 ? '<div class="q-sub"><h3>Rolling 12 months</h3><p class="q-note">Backtest return over each run of 12 months, before tax: ' + f1(roll[roll.length - 1] * 100, 0) + '% in the latest, between ' + f1(Math.min.apply(null, roll) * 100, 0) + '% and ' + f1(Math.max.apply(null, roll) * 100, 0) + '%.</p>' + spark(roll, 600, 70, { fill: 1, up: 1, label: 'Backtest return over each rolling 12 months' }) + '</div>' : '') +
      holdBox(m, B) +
      '<div class="q-sub"><h3>Calendar</h3><div class="q-tw"><table class="q-t q-cal"><thead><tr><th>Year</th>' + MON.map(function (x) { return '<th class="q-n">' + x + '</th>'; }).join('') + '</tr></thead><tbody>' +
      Object.keys(years).map(function (y) { return '<tr><th scope="row">' + y + '</th>' + MON.map(function (_, i2) { var x = years[y][i2]; return '<td class="q-n" style="' + (ok(x) ? 'background:' + (x >= 0 ? 'rgba(11,107,53,' : 'rgba(180,35,24,') + Math.min(0.6, 0.08 + Math.abs(x) / 30).toFixed(2) + ')' : '') + '">' + (ok(x) ? f1(x, 1) : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table></div></div>',
      { stamp: 'Backtest · ' + v.length + ' months' });
  }

  /* the "Since you started" lens: the member's own path, rebuilt from the record (record(), above).
     Value each session = shares held that day × that day's official close; a day's buys and sells are flows, not
     returns. From 30 days after the record begins. */
  function sinceStart(m) {
    var s = S(), rec = m.rec || record(m), L = rec.rows, d0 = rec.from;
    if (s.isPaper && s.isPaper()) return { wait: 'You are watching on paper, so no shares are held. It starts once you place a list.' };
    if (!d0 || !L.length) return { wait: 'It starts once you have placed a list here: record each order, or tick “Rebalance done”.' };
    var ready = new Date(new Date(d0).getTime() + 30 * 864e5);
    if (Date.now() < ready.getTime()) return { wait: 'It shows from ' + dayY(ready.toISOString()) + ', 30 days after ' + (L[0][6] === 'o' ? 'this page’s record of your shares begins' : 'your first order on record') + ' (' + dayY(d0) + ').' };
    var i0 = m.ses.findIndex ? m.ses.findIndex(function (s2) { return s2 >= d0; }) : -1; if (i0 < 1) return { wait: 'Your record is older than the year of closes this view holds.' };
    var closes = {}; m.names.forEach(function (x) { closes[x.t] = x.c; });
    var need = {}; L.forEach(function (r) { if (!closes[r[1]]) need[r[1]] = 1; });
    return Promise.all(Object.keys(need).map(function (t) { return J('/screener/qx/' + fname(t) + '.json').then(function (q) { closes[t] = q && q.c; }); })).then(function () {
      var pos = {}, li = 0, V = [], R = [], prev = null;      // v1.3.7: the closes are in today's shares, so the orders are too
      var was = {}, pl = {}, mon = [];                        // v1.4.9: each name's last close, its rupees since the first day, and the months
      Object.keys(closes).forEach(function (t) { var c = closes[t]; for (var j = i0 - 1; c && j >= 0; j--) if (ok(c[j])) { was[t] = c[j]; break; } });
      for (var i = i0; i < m.ses.length; i++) {
        var flow = 0;
        Object.keys(closes).forEach(function (t) { var c = closes[t]; if (!c || !ok(c[i])) return; if (i > i0 && pos[t] > 0 && was[t] > 0) pl[t] = (pl[t] || 0) + pos[t] * (c[i] - was[t]); was[t] = c[i]; });
        while (li < L.length && String(L[li][0]).slice(0, 10) <= m.ses[i]) {
          // v1.4.5: only an order the member recorded has a price of its own. The rest come in and go out at the day's close: a list's price from days before would be a gain of that one day
          var r = L[li], q = Number(r[3]) * (r[2] === 'S' ? -1 : 1), c1 = closes[r[1]], pr = r[6] || !(r[4] > 0) ? 0 : Number(r[4]);
          pos[r[1]] = (pos[r[1]] || 0) + q; flow += q * (pr || was[r[1]] || 0); li++;
          if (i > i0 && pr && was[r[1]] > 0) pl[r[1]] = (pl[r[1]] || 0) + q * (was[r[1]] - pr);
        }
        var v = 0; Object.keys(pos).forEach(function (t) { if (pos[t] > 0 && was[t] > 0) v += pos[t] * was[t]; });
        if (prev != null && prev > 0) {
          R.push((v - flow) / prev - 1);
          var mk = m.ses[i].slice(0, 7), M1 = mon[mon.length - 1]; if (!M1 || M1.k !== mk) mon.push(M1 = { k: mk, r: 1, b: 1 });
          M1.r *= 1 + R[R.length - 1]; M1.b *= 1 + (ok(m.rb[i - 1]) ? m.rb[i - 1] : 0);
        }
        prev = v; V.push(v);
      }
      if (R.length < 15) return { wait: 'Not enough sessions yet.' };
      var rb = m.rb.slice(i0, i0 + R.length), act = R.map(function (x, k) { return x - rb[k]; });
      var tot = path(R), btot = path(rb), n = R.length, ann = function (g) { return Math.pow(g, 252 / n) - 1; };
      var rf = ((m.base.rf && m.base.rf.pct) || 6) / 100, aR = ann(tot[tot.length - 1]), vR = sd(R) * Math.sqrt(252);
      var up = [], upb = [], dw = [], dwb = []; R.forEach(function (x, k) { if (!ok(rb[k])) return; if (rb[k] > 0) { up.push(x); upb.push(rb[k]); } else if (rb[k] < 0) { dw.push(x); dwb.push(rb[k]); } });
      var mddR = (drawdowns(tot)[0] || { d: 0 }).d;
      // hit rate: each name bought, from its first recorded buy, against the index over the same days
      var first = {}, had = {}; L.forEach(function (r) { if (r[6] === 'o') had[r[1]] = 1; else if (r[2] === 'B' && !first[r[1]] && !had[r[1]]) first[r[1]] = { d: String(r[0]).slice(0, 10), p: r[6] ? 0 : Number(r[4]) }; });   // v1.4.5: not a name held before the record: its day is not known
      var ex = []; Object.keys(first).forEach(function (t) { var f = first[t], c = closes[t], j = m.ses.findIndex ? m.ses.findIndex(function (s2) { return s2 >= f.d; }) : -1; if (!c || j < 1) return;
        var p0 = f.p || c[j]; if (!(p0 > 0)) return;                       // an estimate counts from that day's close, and so does the index beside it
        var lastC = null; for (var k = c.length - 1; k >= 0; k--) if (ok(c[k])) { lastC = c[k]; break; } var bc0 = m.base.bench[m.b].c, b0 = bc0[f.p ? j - 1 : j], b1 = bc0[bc0.length - 1]; if (!lastC || !b0 || !b1) return; ex.push(lastC / p0 - 1 - (b1 / b0 - 1)); });
      var win = ex.filter(function (v) { return v > 0; }), los = ex.filter(function (v) { return v <= 0; });
      var nmOf = {}; m.names.forEach(function (x) { nmOf[x.t] = shortN(x.n); });
      var money = Object.keys(pl).map(function (t) { return { n: nmOf[t] || t, sold: !nmOf[t], v: pl[t] }; }).filter(function (x) { return Math.abs(x.v) >= 1; }).sort(function (a, z) { return z.v - a.v; });
      return { mon: mon.map(function (x) { return { k: x.k, r: x.r - 1, b: x.b - 1 }; }), money: money, what: m.b === 'ma' ? 'funds' : 'names', made: money.reduce(function (a, x) { return a + x.v; }, 0),
               n: n, from: m.ses[i0], ret: tot[tot.length - 1] - 1, bret: btot[btot.length - 1] - 1, vol: vR, beta: beta(R, rb), te: sd(act) * Math.sqrt(252),
               ir: (ann(tot[tot.length - 1]) - ann(btot[btot.length - 1])) / (sd(act) * Math.sqrt(252)), mdd: mddR, U: under(tot), R: R, i0: i0,
               sharpe: sharpeOf(R, rf, 252), sortino: sortinoOf(R, rf, 252), calmar: mddR ? aR / Math.abs(mddR) : NaN, upCap: mean(up) / mean(upb), dnCap: mean(dw) / mean(dwb),
               src: 'your shares and orders on record' + (rec.est ? ' (' + rec.est + ' order' + (rec.est === 1 ? '' : 's') + ' estimated when you ticked “Rebalance done”)' : ''),
               hit: ex.length ? win.length / ex.length : NaN, hitN: ex.length, wl: win.length && los.length ? mean(win) / Math.abs(mean(los)) : NaN };
    });
  }
  function moneyTop(s2) {                      // v1.4.9: the three that made the most and the three that lost the most
    var up = s2.money.filter(function (x) { return x.v > 0; }).slice(0, 3), dn = s2.money.filter(function (x) { return x.v < 0; }).slice(-3); return up.concat(dn);
  }
  function moneyNote(s2) { return 'From the close of ' + day(s2.from) + ', before tax and charges, with the ' + s2.what + ' you have sold: <b class="' + sg(s2.made) + '">' + (s2.made > 0 ? '+' : '') + inr(s2.made) + '</b> in all, over ' + s2.money.length + ' ' + s2.what + '. The three that made the most, and the three that lost the most.'; }
  function pathMore(s2) {
    var T = moneyTop(s2), mx = Math.max.apply(null, T.map(function (x) { return Math.abs(x.v); }).concat([1]));
    return (s2.mon.length ? '<div class="q-sub"><h3>Month by month</h3><div class="q-tw"><table class="q-t q-nostack"><thead><tr><th scope="col">Month</th><th scope="col" class="q-n">Yours</th><th scope="col" class="q-n">Index</th><th scope="col" class="q-n">' + wn('Difference', 'Gap') + '</th></tr></thead><tbody>' +
      s2.mon.slice().reverse().map(function (x) { return '<tr><th scope="row">' + ym(x.k) + '</th><td class="q-n ' + sg(x.r) + '">' + spc(x.r) + '</td><td class="q-n ' + sg(x.b) + '">' + spc(x.b) + '</td><td class="q-n ' + sg(x.r - x.b) + '">' + spc(x.r - x.b) + '</td></tr>'; }).join('') + '</tbody></table></div></div>' : '') +
      (T.length ? '<div class="q-sub"><h3>What made the money</h3><ul class="q-bars q-money">' + T.map(function (x) { return '<li><span class="q-bl">' + esc(x.n) + (x.sold ? ' <small>sold</small>' : '') + '</span>' + dbar(x.v / mx * 3) + '<span class="q-bv ' + sg(x.v) + '">' + (x.v > 0 ? '+' : '') + inr(x.v) + '</span></li>'; }).join('') + '</ul><p class="q-note">' + moneyNote(s2) + '</p></div>' : '');
  }
  function lensCard(m) {
    if (m.demo) return lock('q-since', 'Since you started', 'Your own path from your first order: return against the index, volatility, beta, tracking error and the information ratio.');
    var box = '<section class="q-card" id="q-since" aria-labelledby="q-since-h"><div class="q-ch"><h2 id="q-since-h">Since you started</h2></div><div id="q-since-b"><p class="q-note">Rebuilding your path…</p></div></section>';
    setTimeout(function () {
      Promise.resolve(sinceStart(m)).then(function (s2) {
        var el = D.getElementById('q-since-b'); if (!el) return;
        if (s2.wait) { el.innerHTML = '<p class="q-p">' + esc(s2.wait) + '</p>'; return; }
        el.innerHTML = '<div class="q-tiles q-tiles4"><div class="q-tile"><div class="q-tk">Your return</div><div class="q-tv ' + sg(s2.ret) + '">' + spc(s2.ret) + '</div><div class="q-ts">Index ' + spc(s2.bret) + '</div></div>' +
          '<div class="q-tile"><div class="q-tk">Volatility</div><div class="q-tv">' + pc(s2.vol) + '</div><div class="q-ts">a year</div></div><div class="q-tile"><div class="q-tk">Beta · tracking error</div><div class="q-tv q-tvs">' + f1(s2.beta, 2) + ' · ' + pc(s2.te) + '</div><div class="q-ts">to the ' + esc(shortB(m)) + '</div></div>' +
          '<div class="q-tile"><div class="q-tk">Information ratio</div><div class="q-tv">' + f1(s2.ir, 2) + '</div><div class="q-ts">max drawdown ' + pc(s2.mdd) + '</div></div></div>' +
          spark(s2.U, 600, 60, { fill: 1, hi: 0, cls: 'q-line q-neg', label: 'Your path below its previous high' }) +
          '<ul class="q-facts">' + (s2.n < 120 ? '<li><b>' + s2.n + ' sessions</b>: too short to judge the ratios below; they settle after about six months.</li>' : '') +
          '<li>Sharpe <b>' + f1(s2.sharpe, 2) + '</b> ' + tip('sharpe', 'Sharpe') + ' · Sortino <b>' + f1(s2.sortino, 2) + '</b> ' + tip('sortino', 'Sortino') + ' · Calmar <b>' + f1(s2.calmar, 2) + '</b> ' + tip('calmar', 'Calmar') + '</li>' +
          '<li>Upside capture <b>' + pc(s2.upCap, 0) + '</b> · downside capture <b>' + pc(s2.dnCap, 0) + '</b> ' + tip('capture', 'capture') + '</li>' +
          (ok(s2.hit) ? '<li>Hit rate <b>' + pc(s2.hit, 0) + '</b> of ' + s2.hitN + ' ' + (m.b === 'ma' ? 'funds' : 'names') + ' beat the index from the day you bought them · win/loss <b>' + f1(s2.wl, 2) + '</b></li>' : '') + '</ul>' +
          pathMore(s2) + (W.mfcQuant2 ? W.mfcQuant2.since(m, s2) : '') +
          '<p class="q-note">' + s2.n + ' sessions from ' + dayY(s2.from) + ', from ' + s2.src + '; deposits and sales are flows, not returns.</p>';
      });
    }, 0);
    return box;
  }

  /* ── the view ──────────────────────────────────────────────────────────────────────────────────────── */
  var lens = 'today', root = null;
  // v1.2.0 phone pass: tables of 4+ columns get each cell's header as data-l, so a phone shows them as labelled rows
  function stackTables(r) {
    [].forEach.call(r.querySelectorAll('table.q-t:not(.q-sheet):not(.q-ctab):not(.q-stack):not(.q-nostack)'), function (tb) {
      var hs = [].map.call(tb.querySelectorAll('thead th'), function (h) { return h.textContent.replace(/\s+/g, ' ').replace(/\s*\?$/, '').trim(); });   // v1.3.2: not the "?" of a header's help button
      if (hs.length < 4) return;
      [].forEach.call(tb.querySelectorAll('tbody tr, tfoot tr'), function (tr) {
        // v1.3.2: a first column that holds a date or a level (not a name) keeps its label too
        [].forEach.call(tr.children, function (c, i) { if ((i || /^(Peak|Level)$/.test(hs[0])) && hs[i] && !c.hasAttribute('data-l')) c.setAttribute('data-l', hs[i]); });
      });
      tb.classList.add('q-stack');
    });
  }
  function render(m) {
    root = D.getElementById('q-root'); if (!root) return;
    if (!root._qStack && W.MutationObserver) { root._qStack = 1; var qT = 0; new MutationObserver(function () { clearTimeout(qT); qT = setTimeout(function () { stackTables(root); }, 30); }).observe(root, { childList: true, subtree: true }); }
    if (m.fail) { root.innerHTML = '<section class="q-card"><p class="q-p">' + esc(m.fail) + '</p><div class="q-act"><button type="button" class="s2-btn" data-q="retry">Try again</button></div></section>'; return; }
    if (!m.demo) m.realised = lots(m);
    var secs = m.b === 'ma' ? MA_SECS : SECS, s = S();
    var head = '<div class="q-top"><div><p class="q-eye">Quant view</p><h1 class="q-h" aria-level="2">' + esc((s.strat() || '').replace(/^MindForge /, '').replace(/ /g, ' ')) + ' · ' + lakh(m.amt) + '</h1>' +
      '<p class="q-sub2">' + (m.demo ? 'The sample portfolio. ' : m.src === 'model' ? '<b>This month’s list, as if you had placed it:</b> ' + (m.lost ? 'your saved holdings didn’t load. <button type="button" class="s2-in-l" data-q="reload">Try again</button> ' : 'no holdings are recorded yet. ') : '') + (m.liveN ? 'Values ' + pricesOf() + ' · risk from official NSE closes to ' + day(m.asof, 1) + '.' : 'Official NSE closes to ' + day(m.asof, 1) + '. Updated after the close on most trading days.') + '</p></div>' +
      '<div class="q-act"><button type="button" class="s2-btn" data-q="print">Quant report (PDF)</button></div></div>';
    var out = '';
    if (!m.demo && !s.isDone() && !s.isPaper() && s.listMonth()) out = '<p class="q-out">' + esc(s.listMonth()) + '’s list is out. <button type="button" class="s2-in-l" data-q="back">Back to the orders</button></p>';
    if (out) secs = secs.filter(function (x) { return x[0] === 'q-rebal'; }).concat(secs.filter(function (x) { return x[0] !== 'q-rebal'; }));      // v1.4.9: its card is drawn first, so its chip comes first
    var lensBar = '<div class="q-lens" role="group" aria-label="Lens"><button type="button" class="q-chip" data-q="lens" data-k="today" aria-pressed="' + (lens === 'today') + '">As held today</button><button type="button" class="q-chip" data-q="lens" data-k="start" aria-pressed="' + (lens === 'start') + '">Since you started</button></div>';
    var chips = '<div class="q-secs" role="navigation" aria-label="Quant view sections">' + secs.map(function (x) { return '<a href="#' + x[0] + '" data-q="sec">' + x[1] + '</a>'; }).join('') + '</div>';
    var body = m.b === 'ma' ? qmix(m) + q1(m) + q5(m) + q6(m) + q9(m) + q10(m) + q12(m)
      : (out ? q11(m) : '') + q1(m) + q3(m) + q4(m) + q5(m) + q6(m) + q7(m) + q8(m) + q9(m) + q10(m) + (out ? '' : q11(m)) + q12(m) + q13(m);
    if (lens === 'start') body = lensCard(m) + body;
    root.innerHTML = head + out + lensBar + chips + body + '<p class="q-foot">Quant report · ' + esc(m.demo ? 'Sample' : (W._currentSub && W._currentSub.name) || '') + ' · ' + esc((s.strat() || '').replace(/ /g, ' ')) + ' · official closes to ' + dayY(m.asof) + ' · Made with MindForge · mindforgecapital.com</p>';
    if (m.b !== 'ma') nseProm(m);
    drawHeat(m); flags(m); countUp(); watch(); waitLive(m); spy();
    if (W.mfcQuant2) W.mfcQuant2.after(m, root);
    setTimeout(report, 1500);
  }
  /* v1.3.2 — the section bar sticks right under the nav (its height measured, so no gap to paint over), shows when it
     is stuck, and marks the section on screen, scrolling that chip into view. One rAF per scroll, nothing when hidden. */
  var spyF = 0;
  function spyRun() {
    spyF = 0;
    if (!root || !root.isConnected || !root.offsetParent) return;
    var bar = root.querySelector('.q-secs'); if (!bar) return;
    var nv = D.querySelector('nav'), nh = 0;
    if (nv) { var ps = getComputedStyle(nv).position; if (ps === 'sticky' || ps === 'fixed') nh = Math.max(0, Math.round(nv.getBoundingClientRect().bottom)); }
    if (root._nh !== nh) { root._nh = nh; root.style.setProperty('--q-navh', nh + 'px'); }
    bar.classList.add('q-spy');
    var br = bar.getBoundingClientRect(), stuck = W.scrollY > 0 && br.top <= nh + 1;
    if (bar.classList.contains('is-stuck') !== stuck) bar.classList.toggle('is-stuck', stuck);
    /* v1.3.3: by position on the page, not the chips' order: with the rebalance card drawn first and its chip last but two,
       "the last chip whose section is above the line" lit Rebalance all the way down */
    var links = bar.querySelectorAll('a[href^="#"]'), line = br.bottom + 28, cur = null, i, c, t, best = -Infinity;
    for (i = 0; i < links.length; i++) { c = D.getElementById(links[i].getAttribute('href').slice(1)); if (!c) continue; t = c.getBoundingClientRect().top; if (t <= line && t > best) { best = t; cur = links[i]; } }
    if (!stuck) cur = null;
    if (cur && (W.innerHeight + W.scrollY >= D.documentElement.scrollHeight - 4)) {   // at the very end, the lowest section on screen
      best = -Infinity;
      for (i = 0; i < links.length; i++) { c = D.getElementById(links[i].getAttribute('href').slice(1)); if (!c) continue; t = c.getBoundingClientRect().top; if (t < W.innerHeight && t > best) { best = t; cur = links[i]; } }
    }
    for (i = 0; i < links.length; i++) { if (links[i] === cur) { if (!links[i].hasAttribute('aria-current')) links[i].setAttribute('aria-current', 'true'); } else if (links[i].hasAttribute('aria-current')) links[i].removeAttribute('aria-current'); }
    if (cur !== bar._cur) {
      bar._cur = cur;
      if (bar.scrollWidth > bar.clientWidth) {   // above every section again (a jump to the top): the bar goes back to its first chip
        var x = cur ? Math.max(0, Math.min(bar.scrollWidth - bar.clientWidth, cur.offsetLeft - (bar.clientWidth - cur.offsetWidth) / 2)) : 0;
        try { bar.scrollTo({ left: x, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); } catch (e) { bar.scrollLeft = x; }
      }
    }
  }
  function spyReq() { if (!spyF) spyF = W.requestAnimationFrame ? W.requestAnimationFrame(spyRun) : setTimeout(spyRun, 16); }
  function spy() {
    if (!W._qSpy) { W._qSpy = 1; W.addEventListener('scroll', spyReq, { passive: true }); W.addEventListener('resize', spyReq); }
    spyReq(); setTimeout(spyReq, 400);
  }
  /* v1.3.0 F5: opened straight into this view, the header's live quotes may not have arrived yet. Check every 3 s for
     a minute and a half; when they come, redo the values once so the sheet's total matches the header. */
  var liveT = 0;
  function waitLive(m) {
    if (m.demo || !m.waitN || liveT || !lastFetch) return;
    var n = 0;
    liveT = setInterval(function () {
      var s = S(), got = lastFetch.hn.list.some(function (h) { return h.y && s.live(h.y) > 0; });
      if (got || ++n > 30) {
        clearInterval(liveT); liveT = 0;
        if (got) { var y = W.scrollY, k0 = M && M.key; M = compute(lastFetch.b, lastFetch.hn, lastFetch.d, lastFetch.qx, lastFetch.co); M.key = k0; render(M); W.scrollTo(0, y); }
      }
    }, 3000);
  }
  function countUp() {
    if (W.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    Array.prototype.forEach.call(root.querySelectorAll('[data-cnt]'), function (el) {
      var txt = el.textContent, mm = /^([^0-9]*)([0-9][0-9,]*\.?[0-9]*)(.*)$/.exec(txt); if (!mm) return;
      var target = parseFloat(mm[2].replace(/,/g, '')), dec = (mm[2].split('.')[1] || '').length, comma = mm[2].indexOf(',') >= 0, t0 = performance.now();
      (function step(now) {
        var k = Math.min(1, (now - t0) / 650), e = 1 - Math.pow(1 - k, 3), v = target * e;
        el.textContent = k >= 1 ? txt : mm[1] + (comma ? Math.round(v).toLocaleString('en-IN') : v.toFixed(dec)) + mm[3];
        if (k < 1) requestAnimationFrame(step);
      })(t0);
    });
  }
  /* v1.3.4: the PDF is its own file (assets/mfc-quant-report.js), fetched once the view has been drawn, so the button
     and Cmd/Ctrl+P are ready without the view waiting for it */
  var rep = null;
  function report() {
    if (W.mfcQuantReport) return Promise.resolve(W.mfcQuantReport);
    if (!rep) rep = new Promise(function (res) { var s = D.createElement('script'); s.src = 'assets/mfc-quant-report.js?v=14'; s.onload = function () { res(W.mfcQuantReport || null); }; s.onerror = function () { rep = null; res(null); }; D.body.appendChild(s); });
    return rep;
  }
  var io = null, seen = {};
  function watch() {
    if (!('IntersectionObserver' in W)) return;
    if (io) io.disconnect();
    io = new IntersectionObserver(function (es) { es.forEach(function (e) { var id = e.target.id; if (e.isIntersecting && !seen[id]) { seen[id] = 1; track('quant_section', id); } }); }, { threshold: 0.35 });
    Array.prototype.forEach.call(root.querySelectorAll('.q-card[id]'), function (c) { io.observe(c); });
  }
  function csv(m) {
    var P = (m.b === 'ma' ? MA_PRESETS : PRESETS), cols = []; Object.keys(P).forEach(function (k) { if (k === 'Tax' && m.src !== 'held') return; P[k].forEach(function (c) { if (!cols.some(function (z) { return z[0] === c[0]; })) cols.push(c); }); });
    var est = m.names.some(function (x) { return x.heldEst; });      // v1.4.6
    var rows = [['Name', 'Symbol'].concat(cols.map(function (c) { return c[1]; }), est ? ['Days counted from'] : [])].concat(m.names.map(function (x) { return [x.n, x.t].concat(cols.map(function (c) { var v = cell(x, c[0]); return ok(v) ? (/^(pc|pc2|spc)$/.test(c[2]) ? (v * 100).toFixed(2) : Math.round(v * 100) / 100) : (typeof v === 'string' ? v : ''); }), est ? [x.heldEst ? 'your lists (about)' : ok(x.held) ? 'your orders' : ''] : []); }));
    var text = rows.map(function (r) { return r.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n') + '\r\n';
    var a = D.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv;charset=utf-8' }));   /* v1.3.9: the marker Excel needs to read ₹ */ a.download = 'mindforge-quant-holdings-' + m.asof + '.csv'; D.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    if (typeof W.showToast === 'function') W.showToast('CSV ready');      // v1.4.7: as the order sheet's does
  }
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-q], [data-tip]'); if (!b || !M) return;
    if (b.getAttribute('data-q') === 'retry') { M = null; W.mfcQuant.show(); return; }
    if (b.hasAttribute('data-tip')) { toggleTip(b); return; }
    var q = b.getAttribute('data-q');
    if (q === 'preset') { sheet.preset = b.getAttribute('data-k'); var c = D.getElementById('q-hold'); if (c) { c.outerHTML = q5(M); } }
    else if (q === 'sort') { var k = b.getAttribute('data-k'); if (sheet.sort === k) sheet.dir = -sheet.dir; else { sheet.sort = k; sheet.dir = k === 'n' ? 1 : -1; } D.getElementById('q-sheet').innerHTML = sheetRows(M); var nb = D.querySelector('#q-sheet [data-k="' + k + '"]'); if (nb) nb.focus(); }
    else if (q === 'csv') { csv(M); track('quant_export', 'csv'); }
    else if (q === 'print') { track('quant_export', 'pdf'); report().then(function (r) { if (r) return r.open(b); W.print(); }).catch(function () { W.print(); }); }   // v1.3.4: the report; the page itself only if its file can't load
    else if (q === 'tear') {
      var t = b.getAttribute('data-t'), row = D.getElementById('q-tear-' + t), x = M.names.filter(function (y) { return y.t === t; })[0]; if (!row || !x) return;
      if (W.mfcQuant2 && W.mfcQuant2.open(M, t, b)) return;              // v1.3.0: the stock dossier
      if (!row.hidden) { row.hidden = true; var nm = D.querySelector('#q-sheet .q-nm[data-t="' + t + '"]'); if (nm) nm.focus(); return; }
      row.hidden = false; row.firstChild.innerHTML = '<p class="q-note">Loading…</p>'; track('quant_tear', t);
      (M.b === 'ma' ? Promise.resolve(null) : J('/screener/fin/' + fname(t) + '.json')).then(function (fin) { row.firstChild.innerHTML = sepLi(tear(M, x, fin)); });
    }
    else if (q === 'lens') { lens = b.getAttribute('data-k'); var y = W.scrollY; render(M); W.scrollTo(0, y); var lb = root.querySelector('[data-q="lens"][data-k="' + lens + '"]'); if (lb) lb.focus(); if (lens === 'start') { var sc2 = D.getElementById('q-since'); if (sc2) sc2.scrollIntoView({ block: 'nearest' }); } }
    else if (q === 'reload') { b.disabled = true; b.textContent = 'Trying again…'; location.reload(); }
    else if (q === 'ask') track('quant_ask', b.getAttribute('data-l'));
    else if (q === 'lock') track('quant_lock', b.getAttribute('data-l'));
    else if (q === 'back') { if (W.mfcQuantSwitch) W.mfcQuantSwitch(false); }
    else if (q === 'sec') { e.preventDefault(); var id = b.getAttribute('href').slice(1), el = D.getElementById(id); if (el) { el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' }); el.setAttribute('tabindex', '-1'); el.focus({ preventScroll: true }); } }
  }
  var openTip = null;
  function toggleTip(b) {
    if (openTip && openTip.btn !== b) closeTip();
    if (openTip) { closeTip(); return; }
    var t = D.createElement('span'); t.className = 'q-tipbox'; t.setAttribute('role', 'tooltip'); t.id = 'q-tip-now'; t.textContent = TIP[b.getAttribute('data-tip')] || '';
    var li = b.closest('.q-tk, th') ? null : b.closest('li');   // v1.4.2: under the whole line; right after the "?" it cut the sentence in two
    if (li) li.appendChild(t); else b.after(t); b.setAttribute('aria-expanded', 'true'); b.setAttribute('aria-describedby', 'q-tip-now'); openTip = { btn: b, el: t };
  }
  // v1.4.2: a tap anywhere else closes the note. Escape was the only other way, and a phone or a
  // tablet has no such key, so the note stayed over the figure beside it. The short wait lets the
  // tap do its own work first: in running text the note takes up room, and closing it moves the page.
  function tapAway(e) {
    if (!openTip || (e.target.closest && e.target.closest('[data-tip]'))) return;
    var was = openTip; setTimeout(function () { if (openTip === was) closeTip(); }, 120);
  }
  function closeTip() { if (!openTip) return; openTip.el.remove(); openTip.btn.setAttribute('aria-expanded', 'false'); openTip.btn.removeAttribute('aria-describedby'); openTip = null; }
  function onInput(e) { if (e.target && e.target.getAttribute('data-q') === 'own' && M) { ownDraw(e.target); return; } if (e.target && e.target.getAttribute('data-q') === 'find' && M) { sheet.q = e.target.value; D.getElementById('q-sheet').innerHTML = sheetRows(M); } }

  W.mfcQuant = {
    ready: true,
    prefetch: function () { var b = bookOf(); return Promise.all([J('/screener/quant-base.json'), J('/screener/signals.json')]); },
    show: function () {
      root = D.getElementById('q-root'); if (!root) return Promise.resolve();
      if (!root._wired) { root._wired = 1; root.addEventListener('click', onClick); root.addEventListener('input', onInput); D.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeTip(); }); D.addEventListener('pointerup', tapAway); }
      var key = sigNow();
      if (M && !M.fail && M.key === key && root.firstChild) return Promise.resolve();
      if (busy && busyKey === key && key) return busy;
      var was = M && !M.fail && root.querySelector('.q-card') ? W.scrollY : -1;   // already reading it: redrawn in place, without the placeholder
      if (was < 0) root.innerHTML = '<div class="q-skel" aria-busy="true"><div></div><div></div><div></div><div></div></div>';
      if (!key) return whenBook().then(function () { return W.mfcQuant.show(); });
      return build().then(function (m) {
        if (m !== M || root._drawn === m) return;                 // a newer build is on its way, or this one is already drawn
        if (!m.fail && m.key !== sigNow()) return W.mfcQuant.show();
        root._drawn = m; clearInterval(liveT); liveT = 0; render(m); if (was >= 0) W.scrollTo(0, was);
      });
    },
    reset: function () { M = null; },
    _m: function () { return M; },
    _stats: { lw: lw, ols: ols, cluster: cluster, quant: quant, drawdowns: drawdowns },
    // v1.3.0 — shared with assets/mfc-quant2.js (the dossier, the monitor and the risk model)
    _h: { S: S, J: J, esc: esc, ok: ok, f1: f1, pc: pc, spc: spc, inr: inr, cr: cr, lakh: lakh, day: day, dayY: dayY, dayP: dayP, fmt: fmt, bar: bar, spark: spark, card: card, tip: tip,
          track: track, tear: tear, fname: fname, mean: mean, sd: sd, quant: quant, corr: corr, beta: beta, compound: compound, drawdowns: drawdowns, under: under, dx: dx, seps: seps, sepLi: sepLi, ym: ym,
          // v1.3.4 — and with assets/mfc-quant-report.js (the PDF)
          TIP: TIP, LENS: LENS, shortB: shortB, indKey: indKey, word: word, cell: cell, pcTiny: pcTiny, took: took, exitTile: exitTile, stressData: stressData, btData: btData, sinceStart: sinceStart,
          // v1.3.7 — one source for the words and the sums both print
          mixTiles: mixTiles, mixRead: mixRead, mixFacts: mixFacts, replayNote: replayNote, lossNote: lossNote, oosNote: oosNote, scatter: scatter, shape: shape, carries: carries, stressNote: stressNote, shockNote: shockNote,
          tiltsFrom: tiltsFrom, tiltNote: tiltNote, sg2: sg2,      // v1.4.4
          flagList: flagList, taxNow: taxNow, taxNote: taxNote, hiLo: hiLo, lender: lender, issued: issued, rankWord: rankWord,
          pricesOf: pricesOf, about: about,      // v1.4.6
          // v1.4.9
          rets: rets, path: path, sg: sg, qtile: qtile, wn: wn, settled: settled, shortN: shortN, cls: MA_CLASS, yearNote: yearNote, worstDays: worstDays, worstNote: worstNote, trendRows: trendRows, trendNote: trendNote, hitFacts: hitFacts,
          holdData: holdData, held: held, holdNote: holdNote, moneyTop: moneyTop, moneyNote: moneyNote,
          render: function () { if (M) { var y = W.scrollY; render(M); W.scrollTo(0, y); } } }
  };
})();
