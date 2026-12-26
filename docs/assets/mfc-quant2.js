/* assets/mfc-quant2.js — v1.3.0: Quant view 2. Loaded with assets/mfc-quant.js and drawn into the same #q-root.
   - The stock dossier: a panel per holding (overview, risk & factors, events, owners, accounts & value, trading)
     that replaces the inline tear sheet; ◀ ▶ or j / k step through the book, Esc closes, #quant/SYMBOL opens one.
   - The monitor: what changed or is coming for each holding (results, ex-dates, surveillance, circuits, pledges,
     promoter selling, bulk and block deals), as a card and as the holdings sheet's "Monitor" columns.
   - The calendar, with an .ics file built in the browser. v1.3.3: the market's own dates too (RBI, the Budget, India's
     and the US's inflation and GDP, the Fed, Nifty's expiry, NSE holidays: events.json "macro"), and a company's
     dates only while it is on this month's list and only until the next list, when the list may change.
   - The risk model: the book's factor exposures against the index, forecast risk and where it comes from, with the
     model's own out-of-sample check; the factor attribution of the member's own path since they started.
   - Before you trade (when this month's list is out), capacity, the crash gauge and the macro strip.
   Data: screener/qx-extra.json, events.json, rm.json, macro.json (screener/quant_extra.py, the whole market) plus what
   mfc-quant.js already holds. Nothing here leaves the browser: no symbol is sent to analytics. */
(function () {
  'use strict';
  var W = window, D = document;
  function H() { return W.mfcQuant && W.mfcQuant._h; }
  var data = null, loading = null, M = null, dos = null, cur = -1, order = [], finC = {};

  function need() {
    if (data) return Promise.resolve(data);
    if (loading) return loading;
    var h = H();
    loading = Promise.all(['/screener/qx-extra.json', '/screener/events.json', '/screener/rm.json', '/screener/macro.json'].map(function (u) { return h.J(u); }))
      .then(function (a) { data = { xe: a[0], ev: a[1], rm: a[2], mac: a[3] }; return data; });
    return loading;
  }
  function today() { return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10); }      // India's day (v1.4.1), as in mfc-quant.js
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'], WDS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  function addDays(iso, n) { var d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); }
  function daysTo(iso) { return Math.round((new Date(iso + 'T12:00:00Z') - new Date(today() + 'T12:00:00Z')) / 864e5); }
  function xr(t) {
    var x = data && data.xe; if (!x || !x.rows || !x.rows[t]) return null;
    var r = x.rows[t], o = {}; x.cols.forEach(function (c, i) { o[c] = r[i]; }); return o;
  }

  /* ── the risk model on this book ──────────────────────────────────────────────────────────────── */
  function expo(t, f) {
    var rm = data.rm, s = rm && rm.sym[t]; if (!s) return null;
    var K = rm.factors.length, e = []; for (var k = 0; k < K; k++) e.push(0);
    e[s[0]] = 1;
    rm.P.mu.forEach(function (mu, j) {
      var v = f && f[j]; if (typeof v !== 'number' || !isFinite(v)) return;
      v = Math.min(rm.P.hi[j], Math.max(rm.P.lo[j], v));
      e[rm.nsec + j] = Math.max(-3, Math.min(3, (v - mu) / rm.P.sd[j]));
    });
    return e;
  }
  function mv(A, x) { return A.map(function (row) { var s = 0; for (var k = 0; k < x.length; k++) s += row[k] * x[k]; return s; }); }
  function dot(a, b) { var s = 0; for (var k = 0; k < a.length; k++) s += a[k] * b[k]; return s; }
  function book(m) {
    var rm = data && data.rm; if (!rm || m.b === 'ma') return null;
    var K = rm.factors.length, xp = [], rows = [], cov = 0, k;
    for (k = 0; k < K; k++) xp.push(0);
    m.names.forEach(function (x) { var e = expo(x.t, x.f), s = rm.sym[x.t]; if (!e || !s || !(s[1] > 0)) return; rows.push({ x: x, e: e, sv: s[1] }); cov += x.w; });
    if (cov < 0.6) return null;
    rows.forEach(function (r) { r.w = r.x.w / cov; for (k = 0; k < K; k++) xp[k] += r.w * r.e[k]; });
    var Fx = mv(rm.F, xp), fvar = dot(xp, Fx), spec = rows.reduce(function (a, r) { return a + r.w * r.w * r.sv; }, 0), tot = fvar + spec;
    rows.forEach(function (r) { r.ctr = r.w * (dot(r.e, Fx) + r.w * r.sv) / tot; });
    var out = { rows: rows, cov: cov, xp: xp, fvar: fvar, spec: spec, sigma: Math.sqrt(tot) };
    var B = rm.bench[m.b], cons = (m.base.cons || {})[m.b];
    if (B && cons) {
      var d = xp.map(function (v, i) { return v - B.x[i]; }), Fd = mv(rm.F, d), aF = dot(d, Fd), aS = 0, mine = {};
      var cs = 0; Object.keys(cons).forEach(function (t) { cs += cons[t]; });
      rows.forEach(function (r) { mine[r.x.t] = r; var wb = (cons[r.x.t] || 0) / cs; aS += (r.w - wb) * (r.w - wb) * r.sv; });
      Object.keys(cons).forEach(function (t) { if (mine[t]) return; var s = rm.sym[t]; if (s && s[1] > 0) { var wb = cons[t] / cs; aS += wb * wb * s[1]; } });
      var te2 = aF + aS;
      out.d = d; out.te = Math.sqrt(te2); out.aF = aF; out.aS = aS; out.bsig = B.sigma;
      out.cF = d.map(function (v, i) { return v * Fd[i] / te2; });
      out.beta = (dot(xp, mv(rm.F, B.x))) / (B.sigma * B.sigma);
    }
    return out;
  }

  /* ── the monitor ──────────────────────────────────────────────────────────────────────────────── */
  function nextResults(t) {
    var ev = data.ev || {}, up = (ev.up && ev.up[t]) || [], r = up.filter(function (e) { return e[1] === 'results' && e[0] >= today(); })[0];
    if (r) return { d: r[0], sure: 1 };
    var past = (ev.res && ev.res[t]) || []; if (!past.length) return null;
    var last = past[past.length - 1], guess = addDays(last, 91); while (guess < today()) guess = addDays(guess, 91);
    return { d: guess, sure: 0 };
  }
  // v1.4.3: a name was cut at 32 letters, mid-word. Whole now; the filings file itself keeps 60, so one that long ends at a word, with an ellipsis
  function party(n) { n = String(n || ''); return n.length < 60 ? n : n.replace(/\s+\S*$/, '').replace(/[\s\-/.,]+$/, '') + '…'; }
  function flagsFor(m, x) {
    var h = H(), r = xr(x.t) || {}, co = x.co || {}, ev = data.ev || {}, F = [], T = today();
    var nr = nextResults(x.t);
    if (nr && daysTo(nr.d) <= 21 && daysTo(nr.d) >= 0) F.push([nr.sure ? 2 : 1, nr.sure ? 'Results ' + h.day(nr.d) : 'Results expected around ' + h.day(nr.d)]);
    ((ev.up && ev.up[x.t]) || []).forEach(function (e) { if (e[1] === 'ex' && e[0] >= T && daysTo(e[0]) <= 30) F.push([1, e[2].replace(/^Ex-date: /, 'Ex-date ' + h.day(e[0]) + ': ')]); });
    if (r.surv) F.push([3, 'Under exchange surveillance (' + r.surv + '): trading limits may apply']);
    if (r.lc20 > 0) F.push([3, 'Hit its lower circuit on ' + r.lc20 + ' of the last 20 sessions']);
    else if (r.lc > 0) F.push([1, 'Hit its lower circuit ' + r.lc + '× in 60 sessions, last ' + h.day(r.lcd)]);
    if (r.plp > 20) F.push([2, h.f1(r.plp, 1) + '% of promoter shares pledged']);
    var sh = r.shp; if (sh && sh.length > 1) { var a = sh[sh.length - 1][1], b = sh[sh.length - 2][1], c4 = sh[Math.max(0, sh.length - 5)][1];
      if (h.ok(a) && h.ok(b) && a - b <= -1) F.push([2, 'Promoter holding down from ' + h.f1(b, 1) + '% to ' + h.f1(a, 1) + '% since the previous filing']);   // v1.3.7: a stake also shrinks when new shares are issued
      else if (h.ok(a) && h.ok(c4) && a - c4 <= -3) F.push([1, 'Promoters down ' + h.f1(c4 - a, 1) + ' points in a year']); }
    // net by party over 30 days: a market maker that bought and sold the same day is not a seller
    var so = co.shares_outstanding, deals = (ev.deals && ev.deals[x.t]) || [], net = {}, sold = 0, who = '';
    deals.forEach(function (d) { if (daysTo(d[0]) >= -30) net[d[2]] = (net[d[2]] || 0) + (d[3] === 'SELL' ? 1 : -1) * (d[4] || 0); });
    Object.keys(net).forEach(function (k) { if (net[k] > 0) { sold += net[k]; if (!who || net[k] > net[who]) who = k; } });
    if (sold && so > 0 && sold / so >= 0.005) F.push([2, 'Net selling in bulk/block deals: ' + h.f1(sold / so * 100, 1) + '% of shares in 30 days, mostly ' + party(who)]);
    if (h.ok(r.d20) && data.xe.d20_median && r.d20 < 0.6 * data.xe.d20_median) F.push([1, 'Delivery ' + h.f1(r.d20, 0) + '%: mostly intraday trading']);
    if (h.ok(x.fh6) && x.fh6 < -0.25) F.push([1, h.pc(-x.fh6, 0) + ' below its 6-month high']);
    if (h.ok(x.posAdv) && x.posAdv > 0.1) F.push([2, 'Your position is ' + h.pc(x.posAdv, 0) + ' of a day’s trading']);
    if (h.ok(r.gap) && Math.abs(r.gap) > 0.08) F.push([1, 'Opened ' + h.pc(Math.abs(r.gap), 0) + (r.gap < 0 ? ' below' : ' above') + ' the previous close on ' + h.day(r.gapd)]);   // v1.3.7: signed, and a split is not a gap
    F.sort(function (a, z) { return z[0] - a[0]; });
    return F;
  }
  function annotate(m) {
    m.names.forEach(function (x) {
      var r = xr(x.t) || {}, F = flagsFor(m, x), nr = nextResults(x.t), sh = r.shp;
      x._flags = F; x._flag = F.length ? F.map(function (f) { return f[1]; }).slice(0, 2).join(' · ') + (F.length > 2 ? ' · ' + (F.length - 2) + ' more' : '') : '';      // v1.4.9: "2 more"
      x._next = nr ? (nr.sure ? 'Results ' : 'Results ~') + H().day(nr.d) : '';
      x._dlv = r.d20; x._plp = r.plp;
      x._promq = sh && sh.length > 1 && H().ok(sh[sh.length - 1][1]) && H().ok(sh[sh.length - 2][1]) ? H().f1(sh[sh.length - 1][1], 1) + '% (' + (sh[sh.length - 1][1] - sh[sh.length - 2][1] >= 0 ? '+' : '−') + H().f1(Math.abs(sh[sh.length - 1][1] - sh[sh.length - 2][1]), 2) + ')' : '';
    });
  }
  function monitorCard(m) {
    var h = H(), rows = m.names.filter(function (x) { return x._flags && x._flags.length; }).sort(function (a, z) { return z._flags[0][0] - a._flags[0][0] || z.w - a.w; });
    var red = rows.filter(function (x) { return x._flags[0][0] >= 3; }).length, amb = rows.filter(function (x) { return x._flags[0][0] === 2; }).length;
    var body = rows.length ? '<div class="q-tw"><table class="q-t q2-mon"><thead><tr><th>Holding</th><th class="q-n">Weight</th><th>What to know</th></tr></thead><tbody>' +
      rows.map(function (x) { return '<tr><th scope="row"><button type="button" class="q-nm" data-q2="open" data-t="' + h.esc(x.t) + '">' + h.esc(x.n) + '</button></th><td class="q-n" data-l="Weight">' + h.pc(x.w) + '</td><td>' +
        x._flags.map(function (f) { return '<span class="q2-flag q2-s' + f[0] + '">' + h.esc(f[1]) + '</span>'; }).join('') + '</td></tr>'; }).join('') + '</tbody></table></div>'
      : '<p class="q-p">Nothing to flag on any holding today.</p>';
    return h.card('q2-mon', 'Monitor', body +
      '<p class="q-note">Checked every trading day across the whole market: results dates, ex-dates, exchange surveillance, lower circuits, promoter pledges and selling, bulk and block deals, delivery, gaps and your size against each day’s trading. Red needs a look; amber is worth knowing; blue is context. None of it is a reason to trade off the list.</p>',
      { stamp: 'NSE filings to ' + h.day((data.ev && data.ev.up_as_of) || data.xe.as_of) + ' · trading to ' + h.day(data.xe.as_of),
        reading: rows.length ? '<b>' + rows.length + '</b> of ' + m.names.length + ' holdings ' + (rows.length === 1 ? 'has' : 'have') + ' something to know' + (red ? ', <b>' + red + '</b> in red' : '') + (amb ? ', ' + amb + ' amber' : '') + '.' : 'A quiet portfolio: no flags today.' });
  }

  /* ── the calendar ─────────────────────────────────────────────────────────────────────────────── */
  var CAL_DAYS = 120, CAL_SHOW = 14, calF = 'all', calMore = false;
  var CAL_TAG = { results: 'Results', guess: 'Results, expected', board: 'Board meeting', ex: 'Ex-date', list: 'MindForge', index: 'Index review',
    rbi: 'RBI', budget: 'Budget', cpi: 'Inflation', gdp: 'GDP', expiry: 'F&O expiry', holiday: 'Market shut', season: 'Results season', fed: 'US Fed', uscpi: 'US inflation' };
  var CAL_F = [['all', 'All'], ['stk', 'Your stocks'], ['in', 'India'], ['gl', 'Global']];
  function isoL(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function listEnd() {                         // the day the next list is out: this rebalance runs until then
    var s = H().S(), f = null, T = today().split('-'), now = new Date(+T[0], T[1] - 1, +T[2]); try { f = s && s.listFirst ? s.listFirst() : null; } catch (e) {}
    var d = f ? new Date(f.getFullYear(), f.getMonth() + 1, 1) : null;
    if (!d || d <= now) d = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    return isoL(d);
  }
  function events(m) {
    var h = H(), E = [], T = today(), ev = data.ev || {}, end = listEnd(), tg = {}, nm = {};
    try { tg = h.S().targets() || {}; } catch (e) {}
    m.names.forEach(function (x) { nm[x.t] = x.n; });
    /* a company's dates count only while it is on this month's list (a holding the list has dropped is on its way out)
       and only before the next list, which may change it; the model list's names if the list can't be read */
    var on = Object.keys(tg).filter(function (t) { return tg[t] && tg[t].s; }); if (!on.length) on = m.names.map(function (x) { return x.t; });
    on.forEach(function (t) {
      var n = nm[t] || (tg[t] && tg[t].s && tg[t].s.company_name) || t;
      ((ev.up && ev.up[t]) || []).forEach(function (e) { if (e[0] >= T && e[0] < end) E.push({ d: e[0], t: t, n: n, k: e[1], g: 'stk', s: e[1] === 'results' ? 'Results: ' + n : e[1] === 'ex' ? n + ': ' + e[2].replace(/^Ex-date: /, '') : n + ': ' + e[2] }); });
      var nr = nextResults(t); if (nr && !nr.sure && nr.d < end) E.push({ d: nr.d, t: t, n: n, k: 'guess', g: 'stk', s: 'Results expected around now: ' + n });
    });
    E.push({ d: end, k: 'list', g: 'mfc', s: (typeof W._subIsPinned === 'function' && W._subIsPinned(W._currentSub || {}) && !m.demo ? 'The' : 'Your') + ' next MindForge list' });      // v1.4.7: a one-month plan has the list it bought; the next is booked
    /* v1.4.9: NSE's index review takes effect on the last trading day of March and September (niftyindices.com, Index Reconstitution
       Calendar). It was the last Friday here, which for March 2027 is Good Friday, a day NSE is shut. */
    var d = new Date(T + 'T12:00:00Z'), shut = {}, isoD = function (x) { return x.toISOString().slice(0, 10); }; (ev.macro || []).forEach(function (e) { if (e[1] === 'holiday') shut[e[0]] = 1; });
    [[2, 'March'], [8, 'September']].forEach(function (p) {
      for (var y = d.getUTCFullYear(); y <= d.getUTCFullYear() + 1; y++) { var last = new Date(Date.UTC(y, p[0] + 1, 0)); while (last.getUTCDay() % 6 === 0 || shut[isoD(last)]) last.setUTCDate(last.getUTCDate() - 1);
        var iso = isoD(last); if (iso >= T && daysTo(iso) <= 200) E.push({ d: iso, k: 'index', g: 'in', s: 'NSE index review takes effect (' + p[1] + ')' }); }
    });
    (ev.macro || []).forEach(function (e) { if (e[0] >= T) E.push({ d: e[0], k: e[1] === 'results' ? 'season' : e[1], g: e[2] === 'gl' ? 'gl' : 'in', s: e[3] }); });
    E.sort(function (a, z) { return a.d < z.d ? -1 : a.d > z.d ? 1 : (a.g === 'stk' ? 0 : 1) - (z.g === 'stk' ? 0 : 1); });
    var seen = {}, out = [];
    E.forEach(function (e) { e.s = e.s.replace(/: Board meeting: Board Meeting Intimation$/i, ': board meeting');
      var k = e.d + '|' + (e.t || e.s) + (e.k === 'ex' ? '|ex' : '');           // v1.3.7: an ex-date keeps its own line beside results, and a split and a bonus on one day are one line
      if (seen[k] && e.k === 'ex') { seen[k].s += '; ' + e.s.slice(e.n.length + 2); return; }
      if (seen[k] && e.k === 'board') { seen[k].s += ' · ' + e.s.replace(/^[^:]*: Board meeting: /, '').toLowerCase(); return; } if (seen[k]) return; seen[k] = e; out.push(e); });
    return out;
  }
  function calShown(E) { return E.filter(function (e) { return calF === 'all' || e.g === calF || e.g === 'mfc'; }); }
  function calList(E) {
    var h = H(), V = calShown(E).filter(function (e) { return daysTo(e.d) <= CAL_DAYS; }), cut = calMore ? V.length : Math.min(V.length, CAL_SHOW), mo = '', out = '';
    if (!V.length) return '<p class="q-p q2-none">' + (calF === 'stk' ? 'Nothing filed by the companies on this month’s list before the next list is out.' : 'Nothing in the next ' + CAL_DAYS + ' days.') + '</p>';
    V.slice(0, cut).forEach(function (e) {
      var dt = new Date(e.d + 'T12:00:00Z'), m2 = MONTHS[dt.getUTCMonth()] + ' ' + dt.getUTCFullYear(), n = daysTo(e.d);
      if (m2 !== mo) { out += (mo ? '</ol></div>' : '') + '<div class="q2-mg"><h4 class="q2-mo" aria-level="3">' + m2 + '</h4><ol class="q2-agenda">'; mo = m2; }
      var txt = e.t ? '<button type="button" class="q2-lnk" data-q2="open" data-t="' + h.esc(e.t) + '">' + h.esc(e.s) + '</button>' : h.esc(e.s);
      out += '<li class="q2-ev q2-g-' + e.g + ' q2-k-' + h.esc(e.k) + '"><span class="q2-day"><b>' + dt.getUTCDate() + '</b><small>' + WDS[dt.getUTCDay()] + '</small></span>' +
        '<span class="q2-evt"><span class="q2-tag">' + h.esc(CAL_TAG[e.k] || 'Event') + '</span>' + txt + (e.k === 'guess' ? ' <small>(from its past dates)</small>' : '') + '</span>' +
        '<span class="q2-in">' + (n === 0 ? 'today' : n === 1 ? 'tomorrow' : 'in ' + n + ' days') + '</span></li>';
    });
    out = '<div class="q2-mgs">' + out + '</ol></div></div>';
    if (V.length > CAL_SHOW) out += '<button type="button" class="q2-more" data-q2="calmore" aria-expanded="' + calMore + '">' + (calMore ? 'Show fewer' : 'Show all ' + V.length + ' dates') + '</button>';
    return out;
  }
  function calCard(m) {
    var h = H(), E = events(m), end = listEnd(), nS = E.filter(function (e) { return e.g === 'stk'; }).length, stk = m.b !== 'ma';   // MultiAsset holds funds: no company dates
    if (!stk && calF === 'stk') calF = 'all';
    var next = calShown(E).filter(function (e) { return e.g !== 'mfc'; })[0];
    var body = '<div class="q2-calf" role="group" aria-label="Show">' + CAL_F.filter(function (f) { return stk || f[0] !== 'stk'; }).map(function (f) { return '<button type="button" class="q-chip q2-cf" data-q2="calf" data-f="' + f[0] + '" aria-pressed="' + (calF === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      '<div class="q2-calbox">' + calList(E) + '</div>' +
      '<div class="q-act"><button type="button" class="s2-btn" data-q2="ics">Add these to my calendar (.ics)</button></div>' +
      '<p class="q-note">' + (stk ? 'Your stocks: the dates each company on this month’s list has filed with NSE before the next list is out on ' + h.day(end) + ' (after that the list may change), and, where it hasn’t filed yet, the day its results usually fall. India and Global: ' : 'Your next list is out on ' + h.day(end) + '. India and Global: ') + 'RBI policy, the Union Budget, inflation and GDP releases, the US Fed and US inflation (both land in India’s evening), Nifty’s monthly expiry and the days NSE is shut, from each publisher’s own schedule. The file is made on this page; nothing is sent anywhere.</p>';
    return h.card('q2-cal', 'Calendar', body, { stamp: (stk ? 'Your stocks to ' + h.day(end) + ' · the market' : 'The market') + ' for ' + CAL_DAYS + ' days',
      reading: next ? 'Next: <b>' + h.esc(next.s) + '</b>, ' + (daysTo(next.d) === 0 ? 'today' : daysTo(next.d) === 1 ? 'tomorrow' : h.day(next.d, 1)) + '.' + (nS ? ' ' + nS + ' compan' + (nS === 1 ? 'y date' : 'y dates') + ' before the next list.' : '') : '' });
  }
  function calRedraw() {
    var box = D.querySelector('#q2-cal .q2-calbox'); if (!box || !M) return;
    box.innerHTML = calList(events(M));
    [].forEach.call(D.querySelectorAll('#q2-cal .q2-cf'), function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-f') === calF)); });
  }
  function ics(m) {
    var E = calShown(events(m)), L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MindForge Capital//Quant view//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:MindForge calendar'];
    E.forEach(function (e, i) {
      var d = e.d.replace(/-/g, ''), d2 = addDays(e.d, 1).replace(/-/g, '');
      L.push('BEGIN:VEVENT', 'UID:mfc-' + d + '-' + e.k + '-' + i + '@mindforgecapital.com', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + d2, 'SUMMARY:' + e.s.replace(/[,;\\]/g, function (c) { return '\\' + c; }), 'TRANSP:TRANSPARENT', 'END:VEVENT');
    });
    L.push('END:VCALENDAR');
    var a = D.createElement('a'); a.href = URL.createObjectURL(new Blob([L.join('\r\n') + '\r\n'], { type: 'text/calendar' })); a.download = 'mindforge-calendar.ics'; D.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    if (typeof W.showToast === 'function') W.showToast('Calendar file ready — open it to add ' + E.length + ' date' + (E.length === 1 ? '' : 's'));   // v1.4.7
    H().track('quant_ics', calF + ':' + E.length);
  }

  /* v1.4.4 — the model's style tilts are shown once, in "Factors and style" (H().tiltsFrom); this card says what the risk
     against the index is made of. The rows add up to 100%: the companies, the sectors, each style worth 0.5% or more, the rest. */
  function styleTilts(bk) { var rm = data.rm, ns = rm.nsec; return rm.factors.slice(ns).map(function (n, j) { return { k: (rm.styles || [])[j], name: n, z: bk.d[ns + j] }; }); }
  function activeParts(bk) {
    var rm = data.rm, ns = rm.nsec, all = bk.aF + bk.aS, st = rm.factors.slice(ns).map(function (n, j) { return [n, bk.cF[ns + j]]; }).sort(function (a, z) { return z[1] - a[1]; });
    var big = st.filter(function (s) { return Math.abs(s[1]) >= 0.005; }), rest = st.filter(function (s) { return Math.abs(s[1]) < 0.005; });
    return [['The companies themselves', bk.aS / all], ['Sectors', bk.cF.slice(0, ns).reduce(function (a, v) { return a + v; }, 0)]].concat(big)
      .concat(rest.length ? [[big.length ? 'The other ' + (rest.length === 1 ? 'style' : rest.length + ' styles') : 'All ' + rest.length + ' styles', rest.reduce(function (a, s) { return a + s[1]; }, 0)]] : []);
  }
  var PARTS_NOTE = 'Shares of the forecast tracking error (its variance). A minus offsets another bet. How far each style is from the index is in Factors and style.';
  function share(v) { return Math.abs(v) < 0.005 ? '0%' : H().pc(v, 0); }

  function othersNote(R) {                     // v1.4.9: the list stops after a few names, and did not say so
    var h = H(), s = function (k) { return h.pc(R.reduce(function (a, r) { return a + r[k]; }, 0), 0); };
    return !R.length ? '' : R.length === 1 ? 'The other one carries ' + s('ctr') + '; its weight is ' + s('w') + '.' : 'The other ' + R.length + ' carry ' + s('ctr') + ' between them; their weight is ' + s('w') + '.';
  }

  /* ── the risk model card ──────────────────────────────────────────────────────────────────────── */
  function rmCard(m, bk) {
    var h = H(), rm = data.rm, ns = rm.nsec, cal = rm.cal || {}, parts = bk.d ? activeParts(bk) : [];
    var st = rm.factors.slice(ns).map(function (nm, j) { return { n: nm, c: bk.cF ? bk.cF[ns + j] : NaN }; });
    var mx = Math.max.apply(null, parts.map(function (p) { return Math.abs(p[1]); }).concat([0.01]));
    var secC = bk.cF ? bk.cF.slice(0, ns).reduce(function (a, v) { return a + v; }, 0) : NaN, styC = bk.cF ? bk.cF.slice(ns).reduce(function (a, v) { return a + v; }, 0) : NaN;
    var top = st.slice().sort(function (a, z) { return (z.c || 0) - (a.c || 0); })[0], byR = bk.rows.slice().sort(function (a, z) { return z.ctr - a.ctr; });
    var calTxt = cal.bench ? 'Tested out of sample over the last ' + cal.days + ' sessions (' + h.dayY(cal.from) + ' to ' + h.dayY(cal.to) + '): on the index, the days’ actual swings were <b>' + h.f1(cal.bench.bias, 2) + '×</b> the forecast (1.00 is exact) and losses passed the 95% line on <b>' + h.pc(cal.bench.breach, 1) + '</b> of days (5% expected); on 100 random 15-stock portfolios, ' + h.f1(cal.rand.bias, 2) + '× (middle 80%: ' + h.f1(cal.rand.bias_p10, 2) + '–' + h.f1(cal.rand.bias_p90, 2) + '). ' + (cal.bench.bias < 0.9 ? 'The model has leaned cautious: it forecast more risk than came.' : cal.bench.bias > 1.1 ? 'Risk ran above the forecast.' : 'Close to exact.') : '';
    var body = '<div class="q-tiles"><div class="q-tile"><div class="q-tk">Forecast volatility</div><div class="q-tv">' + h.pc(bk.sigma) + '</div><div class="q-ts">index ' + h.pc(bk.bsig) + ' · a year</div></div>' +
      '<div class="q-tile"><div class="q-tk">Forecast tracking error</div><div class="q-tv">' + h.pc(bk.te) + '</div><div class="q-ts">against the ' + h.esc(m.bname.replace(/ TRI$/, '')) + '</div></div>' +
      '<div class="q-tile"><div class="q-tk">Beta (model)</div><div class="q-tv">' + h.f1(bk.beta, 2) + '</div><div class="q-ts">history said ' + h.f1(m.beta, 2) + '</div></div>' +
      '<div class="q-tile"><div class="q-tk">Active risk from</div><div class="q-tv q-tvs">' + h.pc(bk.aS / (bk.aF + bk.aS), 0) + ' stocks</div><div class="q-ts">sectors ' + h.pc(secC, 0) + ' · styles ' + h.pc(styC, 0) + '</div></div></div>' +
      (parts.length ? '<div class="q-sub"><h3>Where the risk against the index comes from</h3><ul class="q-bars">' + parts.map(function (p) {
        return '<li><span class="q-bl">' + h.esc(p[0]) + '</span>' + h.bar(p[1], mx, p[1] < 0 ? 'q-dneg' : '') + '<span class="q-bv">' + share(p[1]) + '</span></li>'; }).join('') + '</ul><p class="q-note">' + PARTS_NOTE + '</p></div>' : '') +
      '<div class="q-sub"><h3>Where the portfolio’s risk comes from, by holding</h3><ul class="q-bars">' + byR.slice(0, 8).map(function (r) {
        return '<li><span class="q-bl">' + h.esc(r.x.n) + '</span>' + h.bar(r.ctr, Math.max.apply(null, bk.rows.map(function (q) { return q.ctr; })), '') + '<span class="q-bv">' + h.pc(r.ctr, 0) + '<small>weight ' + h.pc(r.w, 1) + '</small></span></li>'; }).join('') + '</ul>' + (byR.length > 8 ? '<p class="q-note">' + othersNote(byR.slice(8)) + '</p>' : '') + '</div>' +
      '<p class="q-note">' + calTxt + (bk.cov < 0.98 ? ' Covers ' + h.pc(bk.cov, 0) + ' of the portfolio; the rest has too short a history for the model.' : '') + '</p>';
    return h.card('q2-rm', 'Risk model', body, { stamp: 'Fitted on ' + data.rm.est_n.toLocaleString('en-IN') + ' NSE stocks to ' + h.day(data.rm.as_of),
      reading: 'Forecast tracking error <b>' + h.pc(bk.te) + '</b> a year' + (top && top.c >= 0.005 ? '. Of the styles, <b>' + h.esc(top.n.toLowerCase()) + '</b> adds the most: ' + h.pc(top.c, 0) + ' of the risk against the index.' : '.') });
  }

  /* ── before you trade, capacity, crash gauge, macro ───────────────────────────────────────────── */
  function preCard(m, bk) {
    var h = H(), s = h.S(); if (m.src !== 'held' || !bk || !data.rm || h.settled(m)) return '';   // v1.3.7: with no holdings there is no "now" to set the list against; v1.4.9: and once every share on it is held there is nothing to place
    var tg = {}; try { tg = s.targets() || {}; } catch (e) { tg = {}; } if (!Object.keys(tg).length) return '';
    var rm = data.rm, K = rm.factors.length, xp = [], wsum = 0, spec = 0, i;
    for (i = 0; i < K; i++) xp.push(0);
    var lists = Object.keys(tg).map(function (t) { return { t: t, w: (tg[t].q || 0) * (tg[t].price || 0) }; }).filter(function (t) { return t.w > 0; });
    var miss = 0, cons = (m.base.cons || {})[m.b] || {}, cs = 0, over = 0; Object.keys(cons).forEach(function (t) { cs += cons[t]; });
    lists.forEach(function (t) {
      var q = data.qxCache && data.qxCache[t.t], hit = m.names.filter(function (x) { return x.t === t.t; })[0], f = hit ? hit.f : q ? q.f : null, e = expo(t.t, f), sv = rm.sym[t.t];
      if (!e || !sv || !(sv[1] > 0)) { miss++; return; } wsum += t.w; for (i = 0; i < K; i++) xp[i] += t.w * e[i]; spec += t.w * t.w * sv[1]; if (cs > 0) over += t.w * (cons[t.t] || 0) / cs * sv[1];
    });
    if (wsum < 0.6) return '';
    xp = xp.map(function (v) { return v / wsum; }); spec /= wsum * wsum;
    var sig = Math.sqrt(dot(xp, mv(rm.F, xp)) + spec), B = rm.bench[m.b];
    var d = xp.map(function (v, k) { return v - B.x[k]; }), te = Math.sqrt(Math.max(0, dot(d, mv(rm.F, d)) + spec + B.spec - 2 * over / wsum));   // v1.3.7: a name in both the list and the index is active only by its difference, as in the figure beside it
    var ns = rm.nsec, moved = rm.factors.slice(ns).map(function (nm, j) { return [nm, xp[ns + j] - bk.xp[ns + j]]; }).sort(function (a, z) { return Math.abs(z[1]) - Math.abs(a[1]); }).slice(0, 3);
    return h.card('q2-pre', 'Before you place this month’s orders', '<ul class="q-facts"><li>Forecast volatility <b>' + h.pc(bk.sigma) + '</b> now → <b>' + h.pc(sig) + '</b> after the list</li>' +
      '<li>Forecast tracking error <b>' + h.pc(bk.te) + '</b> → about <b>' + h.pc(te) + '</b></li>' +
      '<li>' + h.seps('Biggest style changes: ' + moved.map(function (x) { return h.esc(x[0].toLowerCase()) + ' <b>' + (x[1] >= 0 ? '+' : '−') + h.f1(Math.abs(x[1]), 2) + '</b>'; }).join(' · ')) + '</li></ul>' +
      '<p class="q-note">The new list at its order quantities, against the portfolio you hold today. ' + (miss ? miss + ' name' + (miss === 1 ? ' is' : 's are') + ' too new for the model and left out. ' : '') + 'The list is placed in full each month; this is to see it, not to change it.</p>' +
      '<div class="q-act"><button type="button" class="s2-btn s2-pri" data-q="back">Go to the orders</button></div>', { stamp: 'Risk model to ' + h.day(rm.as_of) });
  }
  function capCard(m) {
    var h = H(); if (m.b === 'ma') return '';
    var base = m.amt;
    return h.card('q2-cap', 'If the portfolio were bigger', '<label class="q2-rng"><span>Amount <b id="q2-capv">' + h.lakh(base) + '</b></span><input type="range" id="q2-capr" min="0" max="100" value="' + Math.round(Math.log(base / 1e5) / Math.log(1e4) * 100) + '" aria-label="Amount to test"></label>' +
      '<div id="q2-capo"></div><p class="q-note">Each holding at its weight, sold at no more than 20% of its average daily trading; the impact is the square-root estimate traders use. An estimate, not a quote.</p>', { stamp: 'Average daily trading, 20 sessions' });
  }
  function capAt(m, amt) {                     // v1.3.4: one sum for the slider and the PDF's table
    var h = H(), worst = 0, wn = '', slow = 0, imp = 0;
    m.names.forEach(function (x) { if (!h.ok(x.adv) || !(x.adv > 0)) return; var pos = amt * x.w / 1e7, days = pos / (0.2 * x.adv); if (days > worst) { worst = days; wn = x.n; } if (days > 1) slow += x.w;
      var vol = h.ok(x.v120) ? x.v120 / Math.sqrt(252) : 0.02; imp += x.w * vol * Math.sqrt(pos / x.adv); });
    return { worst: worst, wn: wn, slow: slow, imp: imp };
  }
  function capFill(m) {
    var h = H(), el = D.getElementById('q2-capr'); if (!el) return;
    function draw(e) {                         // v1.3.5: opens at the book's own amount; the slider's nearest step was ₹14.45 lakh for ₹15 lakh
      var amt = e ? 1e5 * Math.pow(1e4, el.value / 100) : m.amt, z = capAt(m, amt), worst = z.worst, wn = z.wn, slow = z.slow, imp = z.imp;
      D.getElementById('q2-capv').textContent = h.lakh(amt);
      D.getElementById('q2-capo').innerHTML = '<ul class="q-facts"><li>Slowest exit <b>' + h.dx(worst) + ' days</b> (' + h.esc(wn) + ')</li><li><b>' + h.pc(slow, 0) + '</b> of the portfolio needs more than a day</li><li>Estimated cost of moving the whole portfolio <b>' + h.pcTiny(imp) + '</b> (' + h.inr(imp * amt) + ')</li></ul>';
    }
    el.addEventListener('input', draw); draw();
  }
  function gaugeCard(m) {
    var h = H(), L = (m.base.long || {})[m.b] || (m.base.long || {}).sm; if (!L || !L.months) return '';
    var r = L.months, g = [], i, j;
    for (i = 24; i <= r.length; i++) { var v = 1; for (j = i - 24; j < i; j++) v *= 1 + r[j]; g.push(v - 1); }
    var now = g[g.length - 1], rank = g.length > 1 ? g.filter(function (v) { return v < now; }).length / (g.length - 1) : 0;   // v1.3.7: against the other runs, so never "higher than 100%"
    var fwd = [], fwdTop = [], cut = g.slice().sort(function (a, z) { return a - z; })[Math.floor(g.length * 0.8)];
    for (i = 0; i + 12 < g.length; i++) { var f = 1; for (j = i + 24; j < i + 36 && j < r.length; j++) f *= 1 + r[j]; if (i + 36 > r.length) break; fwd.push(f - 1); if (g[i] >= cut) fwdTop.push(f - 1); }
    var vx = (m.d.mkt && m.d.mkt.vix) || {}, lvl = rank >= 0.8 ? 'Stretched' : rank <= 0.2 ? 'Washed out' : 'Normal';
    var body = '<div class="q-tiles"><div class="q-tile"><div class="q-tk">Index, last 24 months</div><div class="q-tv">' + h.spc(now, 0) + '</div><div class="q-ts">higher than ' + h.pc(rank, 0) + ' of 24-month runs since ' + h.esc(String(L.m0 || '2007').slice(0, 4)) + '</div></div>' +
      '<div class="q-tile"><div class="q-tk">Reading</div><div class="q-tv q-tvs">' + lvl + '</div><div class="q-ts">top fifth is stretched, bottom fifth washed out</div></div>' +
      '<div class="q-tile"><div class="q-tk">India VIX</div><div class="q-tv">' + h.f1(vx.last, 1) + '</div><div class="q-ts">' + (h.ok(vx.pctile_1y) ? (vx.as_of ? 'on ' + h.day(vx.as_of, 1) + ', ' : '') + 'higher than on ' + Math.round(vx.pctile_1y) + '% of the past year’s days' : '') + '</div></div>' +
      '<div class="q-tile"><div class="q-tk">After a stretched run</div><div class="q-tv">' + h.spc(h.quant(fwdTop, 0.5), 0) + '</div><div class="q-ts">median next 12 months (all runs ' + h.spc(h.quant(fwd, 0.5), 0) + ')</div></div></div>' +
      macroStrip(m) +
      '<p class="q-note">From the index’s monthly total returns since ' + h.ym(L.m0 || '2007') + ' (' + fwdTop.length + ' stretched months in the record, overlapping). A reading of where the market has been, not a forecast; the strategy does not time the market.</p>';
    return h.card('q2-gauge', 'Market temperature', body, { stamp: h.esc(m.bname) + ' · months to ' + h.ym(new Date(Date.UTC(+String(L.m0 || '2007-09').slice(0, 4), +String(L.m0 || '2007-09').slice(5, 7) - 2 + r.length, 1)).toISOString().slice(0, 7)) });
  }
  function macroRows(m) {                      // v1.3.4: shared with the PDF
    var h = H(), mac = data && data.mac; if (!mac || !mac.series) return [];
    var rp = m.rp || [], n = rp.length;
    return Object.keys(mac.series).map(function (k) {
      var s = mac.series[k], c = s.c, last = null, m1 = null, y1 = null, i;
      for (i = c.length - 1; i >= 0; i--) if (c[i] != null) { last = c[i]; break; }
      for (i = Math.max(0, c.length - 22); i >= 0; i--) if (c[i] != null) { m1 = c[i]; break; }   // the last close on or before a month ago, so a holiday never leaves it blank
      y1 = c.filter(function (v) { return v != null; })[0];
      var mr = []; for (i = 1; i < c.length; i++) mr.push(c[i] != null && c[i - 1] != null ? c[i] / c[i - 1] - 1 : NaN);
      var off = mr.length - n, xs = [], ys = []; for (i = 0; i < n; i++) { var a = mr[i + off], b = rp[i]; if (h.ok(a) && h.ok(b) && a !== 0) { xs.push(a); ys.push(b); } }
      return { name: s.name, c: c, last: k === 'usdinr' ? h.f1(last, 2) : h.ok(last) ? Math.round(last).toLocaleString('en-IN') : '—', m1: last / m1 - 1, y1: last / y1 - 1, rho: xs.length > 60 ? h.corr(xs, ys) : NaN };
    });
  }
  function goldNote(m, brief) {                // v1.3.7: the page shows two gold returns, and they differ by the rupee and the duty
    var h = H(), g = m.mix && m.mix.rows.filter(function (x) { return x.k === 'Gold' && x.w > 0.0005; })[0];
    return !g || !h.ok(g.y1) ? '' : brief ? ' Gold is in dollars; your fund, in rupees and after import duty, returned ' + h.spc(g.y1, 1) + '.' : 'Gold here is the world price in dollars. Your gold fund follows the price in India, in rupees and after import duty: ' + h.spc(g.y1, 1) + ' over the same year.';
  }
  function macroStrip(m) {
    var h = H(), R = macroRows(m); if (!R.length) return '';
    return '<div class="q-sub"><h3>Rupee, oil and gold</h3><div class="q-two q2-mac">' + R.map(function (r) {
      return '<div><b>' + h.esc(r.name) + '</b> ' + r.last + ' <small>1 month ' + h.spc(r.m1, 1) + ' · a year ' + h.spc(r.y1, 1) + ' · your portfolio’s daily correlation ' + h.f1(r.rho, 2) + '</small>' +
        h.spark(r.c, 300, 44, { label: r.name + ', a year' }) + '</div>'; }).join('') + '</div><p class="q-note">' + [macroDay(), goldNote(m)].filter(Boolean).join(' ') + '</p></div>';
  }
  function macroDay(yr) { var d = data && data.mac && data.mac.as_of; return d ? 'Closes to ' + (yr ? H().dayY(d) : H().day(d, 1)) + '.' : ''; }      // v1.4.6: it had no date

  /* ── "since you started": factor attribution ──────────────────────────────────────────────────── */
  function since(m, s2) {
    var h = H(); if (!data || !data.rm || !s2 || !s2.R || m.b === 'ma') return '';
    var bk = book(m); if (!bk || !bk.d) return '';
    var rm = data.rm, ns = rm.nsec, fr = rm.fr, end = m.ses.indexOf(rm.as_of), off = fr.length - (end > 0 ? end : m.ses.length - 1), parts = [];      // v1.4.9: by the model's own last day, which can be a session behind the prices
    for (var k = 0; k < rm.factors.length; k++) parts.push(0);
    for (var t = 0; t < s2.R.length; t++) { var row = fr[s2.i0 + t + off]; if (!row) continue; for (k = 0; k < parts.length; k++) parts[k] += bk.d[k] * row[k]; }
    var sec = parts.slice(0, ns).reduce(function (a, v) { return a + v; }, 0), sty = parts.slice(ns), tot = s2.ret - s2.bret, rest = tot - sec - sty.reduce(function (a, v) { return a + v; }, 0);
    // v1.4.9: the four styles that did the most, then the others in one line. They were in neither the list nor "the rest", so what was shown fell short of the gap
    var all = rm.factors.slice(ns).map(function (nm, j) { return [nm, sty[j]]; }).sort(function (a, z) { return Math.abs(z[1]) - Math.abs(a[1]); }), top = all.slice(0, 4), oth = all.slice(4);
    return '<div class="q-sub"><h3>What drove the gap to the index</h3><ul class="q-facts"><li>Sectors <b>' + h.spc(sec, 1) + '</b></li>' + top.map(function (x) { return '<li>' + h.esc(x[0]) + ' <b>' + h.spc(x[1], 1) + '</b></li>'; }).join('') +
      (oth.length ? '<li>The other ' + (oth.length === 1 ? 'style' : oth.length + ' styles') + ' <b>' + h.spc(oth.reduce(function (a, x) { return a + x[1]; }, 0), 1) + '</b></li>' : '') +
      '<li>The companies themselves, and the rest <b>' + h.spc(rest, 1) + '</b></li><li>Together <b>' + h.spc(tot, 1) + '</b>: yours ' + h.spc(s2.ret, 1) + ', the index’s ' + h.spc(s2.bret, 1) + '</li></ul><p class="q-note">Today’s tilts against the index times each factor’s daily return on your days, summed; an approximation, since the tilts drift between lists.</p></div>';
  }

  /* ── v1.4.9: ALL YOUR PORTFOLIOS TOGETHER ─────────────────────────────────────────────────────────
     A member with two or three plans had two or three Quant views and no answer to "how much can I lose, in all?". Each other plan's
     holdings are read from this device or from the member's own record on the server (whichever is newer), valued at the same closes,
     and the three are added up: the risk of the whole, what each brings to it, how alike they move, and any company held twice. */
  var asked = {}, whole = null, wait = 0;
  function plain(n) { return String(n || '').replace(/\u00a0/g, ' ').trim(); }
  function brief(n) { return plain(n).replace(/^MindForge /, '').replace(/^MultiFactor /, ''); }
  function bookId(n) { return /largemidcap/i.test(n) ? 'lm' : /multiasset/i.test(n) ? 'ma' : /smallmicro/i.test(n) ? 'sm' : ''; }
  /* The member's other plans, one for each portfolio. The server's own list says which are running (my_strategies, a few seconds after
     the page); this browser's memory stands in only when that list does not come, since it can still name a plan that has ended, and an
     old link is answered "nothing saved", not "no such plan". */
  function plans() {
    var L = W._myStrats, me = bookId(H().S().bookKey()), by = {}, reg = {}, exp = {};
    if (!L) {
      try { reg = W.readStratRegistry() || {}; } catch (e) {}
      try { exp = W._stratExpRead() || {}; } catch (e) {}
      L = Object.keys(reg).map(function (k) { return { strategy: k, token: reg[k], expires_at: exp[plain(k)] }; });
    }
    L.forEach(function (s) {
      var n = plain(s && s.strategy), b = bookId(n), x = Date.parse((s && s.expires_at) || '') || 0;
      if (b && b !== me && s.token && !(x && x < Date.now()) && (!by[b] || x > by[b].x)) by[b] = { n: n, tok: s.token, x: x };
    });
    return Object.keys(by).map(function (b) { return by[b]; });
  }
  function heldIn(p) {
    if (asked[p.n]) return asked[p.n];
    var s = H().S(), url = W.APPS_SCRIPT_URL || (typeof APPS_SCRIPT_URL !== 'undefined' ? APPS_SCRIPT_URL : ''), jp = function (t) { try { return JSON.parse(t); } catch (e) { return null; } };
    return (asked[p.n] = fetch(url + '?action=get_progress&token=' + encodeURIComponent(p.tok) + '&_=' + Date.now()).then(function (r) { return r.json(); }).catch(function () { return null; }).then(function (d) {
      var e = (d && d.progress && d.progress[('capital::' + p.n).slice(0, 120)]) || {}, sv = e.hold && e.hold.d ? { t: e.hold.t, h: jp(e.hold.d) } : null;
      var loc = (jp(s.lsGet('mfc_hold_v1') || '{}') || {})[p.n], lp = (jp(s.lsGet('mfc_s2_paper_v1') || '{}') || {})[p.n], sp = e.paper && e.paper.d ? jp(e.paper.d) : null;
      var pp = sp && (!lp || String(sp.t || '') > String(lp.t || '')) ? sp : lp;      // the newer copy, as the dashboard takes it
      if (!d || d.status === 'error') { delete asked[p.n]; if (!loc) return { no: 'fail' }; }      // no answer: asked again next time, and this device's copy stands in
      if (pp && pp.on) return { no: 'paper' };  // a list watched on paper is not money
      return (!sv || !sv.h || loc && String(loc.t || '') > String(sv.t || '') ? loc : sv) || { no: 'none' };
    }));
  }
  function valued(m, p, got) {                 // one plan's holdings at the last closes, and its daily returns as held today
    var h = H(), S1 = (got && got.h) || {}, T = Object.keys(S1).filter(function (t) { return Number(S1[t].q) > 0; }), b = bookId(p.n), bn = m.base.bench[b], at = Date.parse((got && got.t) || '');
    if (got && got.no || !T.length || !bn) return Promise.resolve({ no: (got && got.no) || 'none', n: p.n });
    var rb = h.rets(bn.c);
    return Promise.all(T.map(function (t) { return h.J('/screener/qx/' + h.fname(t) + '.json'); })).then(function (Q) {
      var L = [], V = 0, rp = [], i;
      T.forEach(function (t, k) {
        var c = Q[k] && Q[k].c, x = S1[t], q = Number(x.q), last = 0; if (!c) return;
        for (var j = c.length - 1; j >= 0; j--) if (h.ok(c[j])) { last = c[j]; break; }
        ((Q[k] && Q[k].x) || []).forEach(function (z) { if (!(x.sp && x.sp >= z[0]) && at < Date.parse(z[0] + 'T09:15:00+05:30') && z[1] > 0) q = Math.floor(q * z[1] + 1e-6); });   // saved before a split: today's shares
        if (last > 0 && q > 0) { L.push({ t: t, n: x.n || t, v: q * last, r: h.rets(c) }); V += q * last; }
      });
      if (!(V > 0)) return { no: 'fail', n: p.n };
      for (i = 0; i < m.ses.length - 1; i++) rp.push(L.reduce(function (a, x) { return a + x.v / V * (h.ok(x.r[i]) ? x.r[i] : h.ok(rb[i]) ? rb[i] : 0); }, 0));
      return { n: p.n, b: b, V: V, rp: rp, L: L, miss: T.length - L.length };
    });
  }
  function addUp(m, B, out) {
    var h = H(), V = B.reduce(function (a, x) { return a + x.V; }, 0), R = m.rp.map(function (_, i) { return B.reduce(function (a, x) { return a + x.V / V * x.rp[i]; }, 0); }), rn = h.rets(m.base.bench.ma.c), yr = Math.sqrt(252), mu = h.mean(R);
    B.forEach(function (x) { x.w = x.V / V; x.vol = h.sd(x.rp) * yr; x.rs = x.w * h.beta(x.rp, R); x.beta = h.beta(x.rp, rn); });
    var pairs = [], by = {}, cls = {}, i, j;
    for (i = 0; i < B.length; i++) for (j = i + 1; j < B.length; j++) pairs.push([B[i], B[j], h.corr(B[i].rp, B[j].rp)]);
    B.forEach(function (x) { x.L.forEach(function (y) { var k = x.b === 'ma' ? h.cls[y.t] || 'Other' : 'Indian shares'; cls[k] = (cls[k] || 0) + y.v / V; if (x.b === 'ma') return; (by[y.t] = by[y.t] || { n: h.shortN(y.n), v: 0, in: [] }).v += y.v; by[y.t].in.push(x.n); }); });
    var one = Object.keys(by).map(function (t) { return by[t]; }).sort(function (a, z) { return z.v - a.v; });
    return { m: m, B: B, out: out, V: V, vol: h.sd(R) * yr, nvol: h.sd(rn) * yr, apart: B.reduce(function (a, x) { return a + x.w * x.vol; }, 0), beta: h.beta(R, rn), v95: -h.quant(R.map(function (r) { return r - mu; }), 0.05), mdd: (h.drawdowns(h.path(R))[0] || { d: 0 }).d,
             nmdd: (h.drawdowns(h.path(rn))[0] || { d: 0 }).d, pairs: pairs.sort(function (a, z) { return z[2] - a[2]; }), top: one[0], twice: one.filter(function (x) { return x.in.length > 1; }), cls: cls };
  }
  function together(m) {
    var h = H(), P = plans(); if (!P.length || m.demo || m.src !== 'held') return Promise.resolve(null);
    var L = m.names.map(function (x) { return { t: x.t, n: x.n, v: x.q * (x.last || 0) }; }).filter(function (x) { return x.v > 0; }), mine = { n: plain(h.S().bookKey()), b: m.b, rp: m.rp, L: L, V: L.reduce(function (a, x) { return a + x.v; }, 0), miss: 0 };
    return Promise.all(P.map(function (p) { return heldIn(p).then(function (g) { return valued(m, p, g); }); })).then(function (A) {
      var B = [mine].concat(A.filter(function (x) { return !x.no; })), out = { none: [], paper: [], fail: [] };
      A.forEach(function (x) { if (x.no) out[x.no].push(brief(x.n)); });
      return B.length > 1 && mine.V > 0 ? addUp(m, B, out) : { m: m, out: out };
    });
  }
  function left(A) { return A.out.none.length + A.out.paper.length + A.out.fail.length; }
  function names(L) { return L.map(H().esc).join(' and '); }
  function why(A) {                            // the plans that are not in the sum, and the reason
    var o = A.out, one = function (L, a, z) { return L.length ? ' ' + names(L) + (L.length > 1 ? z : a) : ''; };
    return one(o.none, ' has no holdings recorded yet, so it is not counted.', ' have no holdings recorded yet, so they are not counted.') +
      one(o.paper, ' is followed on paper, so it is not counted.', ' are followed on paper, so they are not counted.') +
      one(o.fail, ' could not be loaded just now, so it is missing from these figures.', ' could not be loaded just now, so they are missing from these figures.');
  }
  function allTiles(A) {
    var h = H(); return [['All together', h.lakh(A.V), A.B.length + (left(A) ? ' of ' + (A.B.length + left(A)) : '') + ' portfolios'], ['Volatility', h.pc(A.vol), 'Nifty 50 ' + h.pc(A.nvol) + ' · a year'], ['1-day VaR (95%)', h.inr(A.v95 * A.V), h.pc(A.v95) + ' of ' + h.lakh(A.V)], ['Max drawdown', h.pc(A.mdd), 'Nifty 50 ' + h.pc(A.nmdd)]];
  }
  function allFacts(A) {
    var h = H(), hi = A.pairs[0], lo = A.pairs[A.pairs.length - 1], nm = function (p) { return h.esc(brief(p[0].n)) + ' and ' + h.esc(brief(p[1].n)) + ' (<b>' + h.f1(p[2], 2) + '</b>)'; }, c = A.cls, g = (c.Gold || 0) + (c.Silver || 0), F = [];
    F.push('On their own they swing <b>' + h.pc(A.apart) + '</b> a year on average, by weight. Together, <b>' + h.pc(A.vol) + '</b>: holding ' + (A.B.length > 2 ? 'all of them' : 'both') + ' takes out <b>' + h.pc(1 - A.vol / A.apart, 0) + '</b> of it');
    F.push(A.pairs.length > 1 ? 'Most alike day to day: ' + nm(hi) + '. Least alike: ' + nm(lo) : 'Correlation between ' + nm(hi));
    F.push(A.twice.length ? 'Held in more than one: ' + A.twice.slice(0, 4).map(function (x) { return h.esc(x.n) + ' <b>' + h.pc(x.v / A.V) + '</b>'; }).join(', ') + ' of everything' + (A.twice.length > 4 ? ', and ' + (A.twice.length - 4) + ' more' : '') : 'No company is in more than one of them');
    if (A.top) F.push('Largest company: ' + h.esc(A.top.n) + ', <b>' + h.pc(A.top.v / A.V) + '</b> of everything');
    if (c['US shares'] || g || c.Bonds) F.push(h.seps(['Indian shares <b>' + h.pc(c['Indian shares'] || 0) + '</b>', c['US shares'] ? 'US shares <b>' + h.pc(c['US shares']) + '</b>' : '', g ? 'gold and silver <b>' + h.pc(g) + '</b>' : '', c.Bonds ? 'bonds <b>' + h.pc(c.Bonds) + '</b>' : ''].filter(Boolean).join(' · ')));
    return F;
  }
  function allNote(A) {
    var h = H(), miss = A.B.reduce(function (a, x) { return a + x.miss; }, 0);
    return 'Each portfolio as you hold it today, over the past year, at the closes of ' + h.day(A.m.asof, 1) + '. Share of risk: each one’s part of the swings of the whole.' + why(A) + (miss ? ' ' + miss + ' holding' + (miss === 1 ? '' : 's') + ' with no price history ' + (miss === 1 ? 'is' : 'are') + ' left out.' : '');
  }
  function allRead(A) { var h = H(), x = A.B.slice().sort(function (a, z) { return z.rs - a.rs; })[0]; return '<b>' + h.esc(brief(x.n)) + '</b> is ' + h.pc(x.w, 0) + ' of the money and <b>' + h.pc(x.rs, 0) + '</b> of the risk. On about 1 day in 20, all of it together has lost more than <b>' + h.inr(A.v95 * A.V) + '</b>.'; }
  function allCard(A) {
    var h = H(), o = A.out, again = o.fail.length ? '<div class="q-act"><button type="button" class="s2-btn" data-q2="again">Try again</button></div>' : '';
    if (!A.B) return h.card('q2-all', 'All your portfolios', '<p class="q-p">' + (o.fail.length ? names(o.fail) + ' could not be loaded just now, so there is nothing to add up yet.'
      : !o.none.length ? names(o.paper) + (o.paper.length > 1 ? ' are' : ' is') + ' followed on paper, so this is the only portfolio with money in it.'
      : 'Only this portfolio has holdings recorded so far. Record the orders of ' + names(o.none) + ' and ' + (o.none.length > 1 ? 'their' : 'its') + ' risk adds up here, as one.') + '</p>' + again, {});
    return h.card('q2-all', 'All your portfolios', '<div class="q-tiles">' + allTiles(A).map(function (t, i) { return h.qtile(t[0], t[1], t[2], i ? '' : 'q2-amt'); }).join('') + '</div>' +
      '<div class="q-sub"><h3>What each one brings</h3><div class="q-tw"><table class="q-t q-nostack q2-allt"><thead><tr><th scope="col">Portfolio</th><th scope="col" class="q-n q-wo">Value</th><th scope="col" class="q-n">Money</th><th scope="col" class="q-n">Risk</th><th scope="col" class="q-n">' + h.wn('Volatility', 'Vol.') + '</th><th scope="col" class="q-n q-wo">Beta to the Nifty&nbsp;50</th></tr></thead><tbody>' +
      A.B.map(function (x) { return '<tr><th scope="row">' + h.esc(brief(x.n)) + '<small class="q-nar">' + h.inr(x.V) + '</small></th><td class="q-n q-wo">' + h.inr(x.V) + '</td><td class="q-n">' + h.pc(x.w) + '</td><td class="q-n"><b>' + h.pc(x.rs) + '</b></td><td class="q-n">' + h.pc(x.vol) + '</td><td class="q-n q-wo">' + h.f1(x.beta, 2) + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><th scope="row">Together<small class="q-nar">' + h.inr(A.V) + '</small></th><td class="q-n q-wo">' + h.inr(A.V) + '</td><td class="q-n">100%</td><td class="q-n"><b>100%</b></td><td class="q-n">' + h.pc(A.vol) + '</td><td class="q-n q-wo">' + h.f1(A.beta, 2) + '</td></tr></tfoot></table></div></div>' +
      '<ul class="q-facts">' + allFacts(A).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul><p class="q-note">' + allNote(A) + '</p>' + again, { stamp: (A.m.ses.length - 1) + ' sessions to ' + h.day(A.m.asof, 1), reading: allRead(A) });
  }
  /* The card keeps its place while the other plans' holdings are on their way, so nothing below it moves twice. On a device that has
     not met the other plans yet, the list of them arrives a few seconds after the page. */
  function allWait() { return H().card('q2-all', 'All your portfolios', '<p class="q-note q2-allw" aria-busy="true">Adding up your portfolios…</p>', {}); }
  function allGone(root) { wait = 0; var el = D.getElementById('q2-all'), c = root.querySelector('.q-secs [href="#q2-all"]'); if (el) el.remove(); if (c) c.remove(); }
  function allStart(m, root, n, again) {
    n = n || 0;
    if (m.demo || m.src !== 'held' || !root.isConnected || W.mfcQuant._m() !== m) { wait = 0; return; }
    var P = plans(), sure = !!W._myStrats;
    if (P.length || sure) wait = P.length ? 1 : 0;
    if (P.length && !D.getElementById('q2-all')) {
      insert(root, allWait(), D.getElementById('q2-mon') ? 'q2-mon' : m.b === 'ma' ? 'q-mix' : 'q-risk'); chip(root, 'q2-all', 'All portfolios');
    }
    if (!sure && n < 24) { setTimeout(function () { allStart(m, root, n + 1, again); }, 350); return; }      // the server's list is on its way: about eight seconds, then this browser's memory
    if (!P.length) { allGone(root); return; }
    together(m).then(function (A) {
      wait = 0; var el = D.getElementById('q2-all'); if (!el || !root.isConnected || W.mfcQuant._m() !== m) return;
      if (!A) { allGone(root); return; }
      whole = A.B ? A : null; el.outerHTML = allCard(A);
      if (again) { el = D.getElementById('q2-all'); var b = el.querySelector('[data-q2="again"]'); if (!b) { b = el; b.tabIndex = -1; } b.focus({ preventScroll: true }); }      // the pressed button is gone: the keyboard stays with the card
    }).catch(function () { allGone(root); });
  }

  /* ── the dossier ──────────────────────────────────────────────────────────────────────────────── */
  var TABS = [['ov', 'Overview'], ['rk', 'Risk & factors'], ['ev', 'Events'], ['ow', 'Owners'], ['ac', 'Accounts & value'], ['tr', 'Trading']], tab = 'ov';
  /* v1.4.9: a window counts once four fifths of its sessions traded. A company listed in the year had windows of two or three
     prices, and the first days of trading read as a volatility of 157%. */
  function rollVol(r, w) { var h = H(), out = []; for (var i = w; i <= r.length; i++) { var a = r.slice(i - w, i).filter(h.ok); if (a.length >= w * 0.8) out.push(h.sd(a) * Math.sqrt(252)); } return out; }
  function riskTab(m, x) {
    var h = H(), r = x.r || [], rows = '', cone = [20, 60, 120].map(function (w) { var v = rollVol(r, w); if (!v.length) return ''; var s = v.slice().sort(function (a, z) { return a - z; });
      return '<tr><td>' + w + ' sessions</td><td class="q-n">' + h.pc(s[0], 0) + '</td><td class="q-n">' + h.pc(s[Math.floor(s.length / 2)], 0) + '</td><td class="q-n">' + h.pc(s[s.length - 1], 0) + '</td><td class="q-n"><b>' + h.pc(v[v.length - 1], 0) + '</b></td></tr>'; }).join('');
    var days = r.filter(h.ok).length, big = r.filter(function (v) { return h.ok(v) && Math.abs(v) > 0.05; }).length;
    // the book's VaR with and without it (de-meaned, history)
    var wo = [], wi = [], n = m.rp ? m.rp.length : 0, others = m.names.filter(function (y) { return y !== x && y.r; });
    for (var t = 0; t < n; t++) { var s = 0, ws = 0; others.forEach(function (y) { var v = y.r[t]; if (h.ok(v)) { s += y.w * v; ws += y.w; } }); if (ws > 0) wo.push(s / ws); wi.push(m.rp[t]); }
    function v95(a) { var mu = h.mean(a); return -h.quant(a.map(function (v) { return v - mu; }), 0.05); }
    var vw = v95(wi), vo = v95(wo);
    var best = null; Object.keys(m.base.bench || {}).forEach(function (k) { var c = m.base.bench[k].c, br = []; for (var i = 1; i < c.length; i++) br.push(c[i] / c[i - 1] - 1);
      var a = [], b = []; for (i = 0; i < Math.min(br.length, r.length); i++) if (h.ok(r[i]) && h.ok(br[i])) { a.push(r[i]); b.push(br[i]); }
      if (a.length > 60) { var rho = h.corr(a, b); if (!best || rho * rho > best.r2) best = { n: m.base.bench[k].name, r2: rho * rho, b: h.beta(a, b) }; } });
    var e = data.rm ? expo(x.t, x.f) : null, sty = '', gone = 0;
    if (e) { var ns = data.rm.nsec, sv = data.rm.sym[x.t]; sty = '<div class="q-sub"><h3>Factor exposures</h3><ul class="q-tilts">' + data.rm.factors.slice(ns).map(function (nm, j) { var v = e[ns + j], w = Math.min(50, Math.abs(v) / 3 * 50), no = !h.ok((x.f || [])[j]); if (no) gone = 1;
        return '<li><span class="q-bl">' + h.esc(nm) + '</span><span class="q-dbar"><span class="q-dmid"></span><span class="' + (v >= 0 ? 'q-dpos' : 'q-dneg') + '" style="' + (v >= 0 ? 'left:50%' : 'right:50%') + ';width:' + w.toFixed(1) + '%"></span></span><span class="q-bv">' + (no ? '—' : (v >= 0 ? '+' : '−') + h.f1(Math.abs(v), 2)) + '</span></li>'; }).join('') + '</ul>' +
        '<p class="q-note">' + (gone ? 'A dash: no figure on file, so the model uses the market’s average. ' : '') + 'Sector: ' + h.esc(data.rm.sectors[sv[0]]) + ' · its own (specific) risk ' + h.pc(Math.sqrt(sv[1]), 0) + ' a year.</p></div>'; }
    return '<div class="q-two"><ul class="q-facts"><li>Beta to the Nifty 50 (60 months) <b>' + h.f1(x.b60, 2) + '</b> · volatility (120 sessions) <b>' + h.pc(x.v120) + '</b></li>' +
      '<li>Share of the portfolio’s risk <b>' + h.pc(x.rs) + '</b> · correlation to the rest <b>' + h.f1(x.rhoRest, 2) + '</b></li>' +
      '<li>The portfolio’s 1-day VaR (95%) <b>' + h.pc(vw) + '</b>; without it <b>' + h.pc(vo) + '</b></li>' +
      '<li>Days it moved more than 5% <b>' + big + '</b> of ' + days + '</li>' +
      (best ? '<li>Closest index: the ' + h.esc(best.n) + ', which explains <b>' + h.pc(best.r2, 0) + '</b> of its daily moves (beta ' + h.f1(best.b, 2) + ')</li>' : '') + '</ul>' +
      '<div><h3 class="q2-h">Volatility cone</h3><div class="q-tw"><table class="q-t"><thead><tr><th>Window</th><th class="q-n">Low</th><th class="q-n">Middle</th><th class="q-n">High</th><th class="q-n">Now</th></tr></thead><tbody>' + cone + '</tbody></table></div><p class="q-note">Rolling volatility over the year, a year’s scale.</p></div></div>' + sty;
  }
  function eventsTab(m, x) {
    var h = H(), ev = data.ev || {}, up = (ev.up && ev.up[x.t]) || [], res = ((ev.res && ev.res[x.t]) || []).slice(-4), deals = (ev.deals && ev.deals[x.t]) || [], nr = nextResults(x.t);
    var bc = m.base.bench[m.b].c, c = x.c || [];
    var rx = res.map(function (d) { var i = m.ses.findIndex ? m.ses.findIndex(function (s) { return s >= d; }) : -1; if (i < 1 || !c[i] || !c[i - 1]) return '<li>' + h.day(d) + '</li>';
      var j = Math.min(i + 1, c.length - 1), a = c[j] / c[i - 1] - 1, b2 = bc[j] / bc[i - 1] - 1; return '<li>' + h.dayY(d) + ': <b class="' + (a - b2 >= 0 ? 'q-pos' : 'q-neg') + '">' + h.spc(a - b2, 1) + '</b> against the index over two sessions</li>'; }).join('');
    return '<ul class="q-facts">' + (nr ? '<li>Next results <b>' + h.day(nr.d, 1) + '</b>' + (nr.sure ? ' (filed with NSE)' : ' (expected, from its past dates)') + '</li>' : '') +
      up.filter(function (e) { return e[1] !== 'results'; }).map(function (e) { return '<li>' + h.day(e[0], 1) + (e[1] === 'ex' ? ', ex-date: ' : ': ') + h.esc(e[2].replace(/^Ex-date: /, '')) + '</li>'; }).join('') + '</ul>' +
      (rx ? '<div class="q-sub"><h3>How the price took its last results</h3><ul class="q-facts">' + rx + '</ul></div>' : '') +
      '<div class="q-sub"><h3>Bulk and block deals, 90 days</h3>' + (deals.length ? '<div class="q-tw"><table class="q-t q-stack"><thead><tr><th>Date</th><th>Who</th><th>Side</th><th class="q-n">Shares</th><th class="q-n">Price</th></tr></thead><tbody>' +
        deals.map(function (d) { return '<tr><td>' + h.day(d[0]) + '</td><td data-l="Who">' + h.esc(party(d[2])) + '<small>' + d[1] + '</small></td><td data-l="Side">' + (d[3] === 'SELL' ? '<span class="q-neg">Sold</span>' : '<span class="q-pos">Bought</span>') + '</td><td class="q-n" data-l="Shares">' + Math.round(d[4] || 0).toLocaleString('en-IN') + '</td><td class="q-n" data-l="Price">₹' + Number(d[5] || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + '</td></tr>'; }).join('') + '</tbody></table></div>'
        : '<p class="q-note">None.</p>') + '</div>';
  }
  function ownersTab(m, x) {
    var h = H(), r = xr(x.t) || {}, co = x.co || {}, sh = r.shp || [];
    var mx = Math.max.apply(null, sh.map(function (q) { return q[1] || 0; }).concat([1]));
    // v1.3.1: the headline promoter figure is the last NSE filing, the same as the bars below it (the stock file's figure only without one)
    var lq = sh.length ? sh[sh.length - 1] : null, pv = lq && h.ok(lq[1]) ? lq[1] : co.promoter_holding, iv = co.institutional_holding;
    if (h.ok(pv) && h.ok(iv) && pv + iv > 101) iv = NaN;
    return '<ul class="q-facts"><li>Promoters <b>' + h.fmt(pv, 'pp') + '</b> · institutions <b>' + h.fmt(iv, 'pp') + '</b> · free float <b>' + h.fmt(co.float_pct, 'pp') + '</b></li>' +
      '<li>Promoter shares pledged <b>' + (h.ok(r.plp) ? h.f1(r.plp, 2) + '%' : '—') + '</b>' + (h.ok(r.plt) ? ' (' + h.f1(r.plt, 2) + '% of all shares)' : '') + (r.pld ? ' · filed ' + h.day(r.pld) : '') + '</li>' +
      '<li>Exchange surveillance <b>' + (r.surv ? h.esc(r.surv) : 'none') + '</b> · F&amp;O ' + (r.fo ? '<b>yes</b>, lot ' + r.fo : '<b>no</b>') + '</li></ul>' +
      (sh.length ? '<div class="q-sub"><h3>Promoter holding by quarter</h3><ul class="q-bars">' + sh.map(function (q) { return '<li><span class="q-bl">' + h.dayY(q[0]) + '</span>' + h.bar(q[1] || 0, mx, '') + '<span class="q-bv">' + h.f1(q[1], 2) + '%</span></li>'; }).join('') + '</ul></div>'
        : '<p class="q-note">The quarterly shareholding history for this company is still being collected; it appears within a week.</p>');
  }
  function accountsTab(m, x, fin) {
    var h = H(), A = fin && fin.annual ? fin.annual : [], co = x.co || {}; if (A.length < 2) return '<p class="q-p">Too few years of accounts on file.</p>';
    var L = A[A.length - 1], P = A[A.length - 2], ln = h.lender(x), dil = h.issued(x, P, L);   // v1.3.7: a lender's cash flow and debt are the business itself
    function roa(y) { return y.total_assets ? y.net_income / y.total_assets : NaN; }
    function gm(y) { return y.revenue && y.gross_profit != null ? y.gross_profit / y.revenue : NaN; }
    function at(y) { return y.total_assets ? y.revenue / y.total_assets : NaN; }
    function lev(y) { return y.total_assets ? (y.total_debt || 0) / y.total_assets : NaN; }
    var F = [['Profit (ROA above 0)', roa(L) > 0], !ln && ['Cash from operations above 0', h.ok(L.op_cashflow) ? L.op_cashflow > 0 : null], ['ROA up', h.ok(roa(L)) && h.ok(roa(P)) ? roa(L) > roa(P) : null],
      !ln && ['Cash from operations above profit', h.ok(L.op_cashflow) && h.ok(L.net_income) ? L.op_cashflow > L.net_income : null], !ln && ['Debt to assets down', h.ok(lev(L)) && h.ok(lev(P)) ? lev(L) <= lev(P) : null],
      !ln && ['Current ratio above 1', h.ok(co.current_ratio) ? co.current_ratio > 1 : null], ['No new shares (under 2%, splits and bonuses apart)', h.ok(dil) ? dil <= 1.02 : null],
      !ln && ['Gross margin up', h.ok(gm(L)) && h.ok(gm(P)) ? gm(L) > gm(P) : null], !ln && ['Asset turnover up', h.ok(at(L)) && h.ok(at(P)) ? at(L) > at(P) : null]].filter(Boolean);
    var sc = F.filter(function (f) { return f[1] === true; }).length, kn = F.filter(function (f) { return f[1] != null; }).length;
    var acc = L.total_assets ? (L.net_income - L.op_cashflow) / L.total_assets : NaN, conv = L.net_income > 0 ? L.op_cashflow / L.net_income : NaN;
    var nm = L.revenue ? L.net_income / L.revenue : NaN, tu = at(L), em = L.total_equity ? L.total_assets / L.total_equity : NaN;
    var ic = (L.total_debt || 0) + (L.total_equity || 0), roic = ic > 0 && h.ok(L.operating_income) ? L.operating_income * 0.75 / ic : NaN;
    // reverse DCF: the free-cash-flow growth for ten years, then 5% for ever, at 13%, that today's value implies
    var mc = co.market_cap_cr ? co.market_cap_cr * 1e7 : NaN, ev2 = co.enterprise_value || (h.ok(mc) ? mc + (co.net_debt || 0) : NaN), f0 = L.fcf, implied = NaN;
    function pv(g) { var v = 0, f = f0; for (var y = 1; y <= 10; y++) { f *= 1 + g; v += f / Math.pow(1.13, y); } return v + f * 1.05 / (0.13 - 0.05) / Math.pow(1.13, 10); }
    if (f0 > 0 && ev2 > 0) { var lo = -0.5, hi = 1.0; if (pv(lo) < ev2 && pv(hi) > ev2) { for (var k = 0; k < 60; k++) { var mid = (lo + hi) / 2; if (pv(mid) > ev2) hi = mid; else lo = mid; } implied = (lo + hi) / 2; } }
    return '<div class="q-two"><div><h3 class="q2-h">Piotroski checks: ' + sc + ' of ' + kn + '</h3><ul class="q-checks">' + F.map(function (f) { return '<li class="' + (f[1] === true ? 'q-yes' : f[1] === false ? 'q-no' : 'q-unk') + '">' + (f[1] === true ? '✓ ' : f[1] === false ? '✗ ' : '– ') + f[0] + '</li>'; }).join('') + '</ul></div>' +
      '<ul class="q-facts">' + (ln ? '' : '<li>Accruals <b>' + h.pc(acc, 1) + '</b> of assets ' + (h.ok(acc) ? (acc > 0.1 ? '<span class="q-neg">(profit well ahead of cash)</span>' : '') : '') + '</li>' +
      '<li>Cash conversion <b>' + h.f1(conv, 2) + '×</b> profit</li>') +
      (em < 0 ? '<li>Equity was <b>' + h.cr(L.total_equity / 1e7) + '</b> at the last year-end: it owed more than it owned, so a return on equity means nothing</li>'
        : '<li>ROE as margin × turnover × leverage: <b>' + h.pc(nm, 1) + '</b> × <b>' + h.f1(tu, 2) + '</b> × <b>' + h.f1(em, 2) + '</b> = <b>' + h.pc(nm * tu * em, 1) + '</b></li>') +
      (ln ? '' : '<li>Return on invested capital <b>' + h.pc(roic, 1) + '</b> after a 25% tax, against an assumed 13% cost of capital ' + (h.ok(roic) ? (roic > 0.13 ? '<span class="q-pos">(creating value)</span>' : '<span class="q-neg">(below it)</span>') : '') + '</li>' +
      (f0 > 0 ? '<li>Priced for free cash flow to grow <b>' + (h.ok(implied) ? h.pc(implied, 0) + ' a year' : '—') + '</b> for ten years, then 5% <small>reverse DCF at 13%, from last year’s ' + h.cr(f0 / 1e7) + '</small></li>'
        : h.ok(f0) ? '<li>Free cash flow was <b>' + h.cr(f0 / 1e7) + '</b> last year, so the price can’t be read as a growth rate <small>a reverse DCF needs cash coming in</small></li>' : '')) + '</ul></div>' +
      '<p class="q-note">From the last ' + A.length + ' annual reports (' + h.esc(A[0].year) + '–' + h.esc(L.year) + ').' + (ln ? ' The checks and ratios built on cash flow, debt and margins are left out: for a company that lends or insures, they are the business itself.' : '') + '</p>';
  }
  function tradingTab(m, x) {
    var h = H(), r = xr(x.t) || {}, nb = r.nb || [], names = {};
    m.names.forEach(function (y) { names[y.t] = 1; });
    return '<ul class="q-facts"><li>Delivery <b>' + (h.ok(r.d20) ? h.f1(r.d20, 1) + '%' : '—') + '</b> of traded shares, 20 sessions (market median ' + h.f1(data.xe.d20_median, 0) + '%)</li>' +
      '<li>Daily traded <b>' + h.cr(x.adv) + '</b> · your position <b>' + h.pcTiny(x.posAdv) + '</b> of a day · <b>' + h.dx(x.exit20) + '</b> days to exit · impact <b>' + (x.impact < 0.00005 ? '' : 'about ') + h.pcTiny(x.impact) + '</b></li>' +
      '<li>Price band <b>' + (r.band ? r.band + '%' : r.fo ? 'none (F&amp;O)' : '—') + '</b> · lower circuits <b>' + (r.lc || 0) + '</b>, upper <b>' + (r.uc || 0) + '</b> in 60 sessions</li>' +
      '<li>Largest opening gap <b>' + h.spc(r.gap, 1) + '</b>' + (r.gapd ? ' on ' + h.day(r.gapd) : '') + ' · estimated bid-ask spread <b>' + h.pc(r.cs, 2) + '</b> · illiquidity rank <b>' + (h.ok(r.illp) ? r.illp + ' of 100' : '—') + '</b></li></ul>' +
      (nb.length ? '<div class="q-sub"><h3>Moves most like it, across the market</h3><ul class="q-facts">' + nb.map(function (p) { return '<li>' + h.esc(p[0]) + (names[p[0]] ? ' <small>(you hold it)</small>' : '') + ' <b>' + h.f1(p[1], 2) + '</b></li>'; }).join('') + '</ul></div>' : '') +
      '<p class="q-note">Spread from daily highs and lows (Corwin–Schultz); illiquidity is the average move per rupee traded (Amihud), ranked across the market, 100 the least liquid.</p>';
  }
  function body(m, x, fin) {
    var h = H();
    if (tab === 'ov') return h.tear(m, x, fin).replace(/<button type="button" class="ret-x"[^>]*>×<\/button>/, '').replace(/^<div class="q-tearbox"><div class="q-ch"><h3>[\s\S]*?<\/h3><\/div>/, '<div class="q-tearbox">');
    if (tab === 'rk') return riskTab(m, x);
    if (tab === 'ev') return eventsTab(m, x);
    if (tab === 'ow') return ownersTab(m, x);
    if (tab === 'ac') return accountsTab(m, x, fin);
    return tradingTab(m, x);
  }
  function draw() {
    var h = H(), x = order[cur]; if (!x || !dos) return;
    var F = x._flags || [];
    dos.querySelector('.q2-dh').innerHTML = '<div><p class="q-eye">' + h.seps((cur + 1) + ' of ' + order.length + ' · weight ' + h.pc(x.w)) + '</p><h2 id="q2-dt">' + h.esc(x.n) + ' <span class="q-tk">' + h.esc(x.t) + '</span></h2></div>' +
      '<div class="q2-nav"><button type="button" data-q2="prev" aria-label="Previous holding (k)">◀︎</button><button type="button" data-q2="next" aria-label="Next holding (j)">▶︎</button><button type="button" class="ret-x" data-q2="close" aria-label="Close (Esc)">×</button></div>';
    // v1.4.9: every warning (it stopped at three), under the title and not in it: the title stays in view, and four of them took half a phone
    dos.querySelector('.q2-fls').innerHTML = F.length ? '<p class="q2-fl">' + F.map(function (f) { return '<span class="q2-flag q2-s' + f[0] + '">' + h.esc(f[1]) + '</span>'; }).join('') + '</p>' : '';
    headH();
    dos.querySelector('.q2-tabs').innerHTML = TABS.map(function (t) { return '<button type="button" role="tab" data-q2="tab" data-k="' + t[0] + '" aria-selected="' + (tab === t[0]) + '">' + t[1] + '</button>'; }).join('');
    var pane = dos.querySelector('.q2-pane'); pane.innerHTML = '<p class="q-note">Loading…</p>';
    var t = x.t;
    (finC[t] ? Promise.resolve(finC[t]) : h.J('/screener/fin/' + h.fname(t) + '.json').then(function (f) { finC[t] = f; return f; })).then(function (fin) {
      if (order[cur] !== x) return; pane.innerHTML = h.sepLi(body(M, x, fin)); dos.querySelector('.q2-panel').scrollTop = 0; });
    try { history.replaceState(history.state, '', location.pathname + location.search + '#quant/' + encodeURIComponent(t)); } catch (e) {}
  }
  function headH() { if (dos && !dos.hidden) dos.style.setProperty('--q2-dh', dos.querySelector('.q2-dh').offsetHeight + 'px'); }      // v1.4.9: where the tabs stop, under the title; it was never set, so they went behind it
  function open(m, t, from) {
    if (m.b === 'ma') return false;
    M = m; order = m.names.slice().sort(function (a, z) { return z.w - a.w; });
    var i = -1; order.forEach(function (x, k) { if (x.t === t) i = k; }); if (i < 0) return false;
    cur = i;
    if (!dos) {
      dos = D.createElement('div'); dos.className = 'q2-dos'; dos.setAttribute('role', 'dialog'); dos.setAttribute('aria-modal', 'true'); dos.setAttribute('aria-labelledby', 'q2-dt');
      dos.innerHTML = '<div class="q2-back" data-q2="close"></div><div class="q2-panel" tabindex="-1"><div class="q2-dh"></div><div class="q2-fls"></div><div class="q2-tabs" role="tablist" aria-label="Dossier sections"></div><div class="q2-pane"></div></div>';
      D.body.appendChild(dos);
      dos.addEventListener('click', onDos); W.addEventListener('resize', headH);
    }
    dos._from = from || null;
    function show() { dos.hidden = false; D.documentElement.classList.add('q2-open'); draw(); dos.querySelector('.q2-panel').focus(); }
    var reduce = W.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (from && D.startViewTransition && !reduce) { from.style.viewTransitionName = 'q2-name'; var vt = D.startViewTransition(function () { from.style.viewTransitionName = ''; show(); var h2 = D.getElementById('q2-dt'); if (h2) h2.style.viewTransitionName = 'q2-name'; });
      if (vt.ready) vt.ready.catch(function () {}); if (vt.updateCallbackDone) vt.updateCallbackDone.catch(function () {});
      vt.finished.then(function () { var h2 = D.getElementById('q2-dt'); if (h2) h2.style.viewTransitionName = ''; }).catch(function () {}); }
    else show();
    H().track('quant_dossier', 'open');
    return true;
  }
  function close() {
    if (!dos || dos.hidden) return;
    dos.hidden = true; D.documentElement.classList.remove('q2-open');
    try { history.replaceState(history.state, '', location.pathname + location.search + '#quant'); } catch (e) {}
    if (dos._from && D.body.contains(dos._from)) dos._from.focus();
  }
  function step(d) { if (!order.length) return; cur = (cur + d + order.length) % order.length; draw(); }
  function onDos(e) {
    var b = e.target.closest && e.target.closest('[data-q2]'); if (!b) return;
    var q = b.getAttribute('data-q2');
    if (q === 'close') close(); else if (q === 'prev') step(-1); else if (q === 'next') step(1);
    else if (q === 'tab') { tab = b.getAttribute('data-k'); draw(); var nb = dos.querySelector('[data-q2="tab"][data-k="' + tab + '"]'); if (nb) { nb.focus(); try { nb.scrollIntoView({ block: 'nearest', inline: 'center' }); } catch (e2) {} } H().track('quant_dossier', tab); }   // v1.3.9: the chosen tab comes fully into view
  }
  D.addEventListener('keydown', function (e) {
    if (!dos || dos.hidden) return;
    var tg = e.target && e.target.tagName; if (/INPUT|TEXTAREA|SELECT/.test(tg || '')) return;
    if (e.key === 'Escape') { e.preventDefault(); close(); }
    else if (e.key === 'j' || e.key === 'ArrowRight' && e.altKey) step(1);
    else if (e.key === 'k' || e.key === 'ArrowLeft' && e.altKey) step(-1);
    else if (e.key === 'Tab') {                                      // keep focus inside the panel
      var f = dos.querySelectorAll('.q2-panel button, .q2-panel a[href], .q2-panel [tabindex="0"]'); if (!f.length) return;
      if (e.shiftKey && D.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && D.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });

  /* ── into the view ────────────────────────────────────────────────────────────────────────────── */
  function insert(root, html, beforeId, afterId) {
    if (!html) return;
    var t = D.createElement('div'); t.innerHTML = html; var el = t.firstChild; if (!el) return;
    var ref = beforeId && D.getElementById(beforeId), aft = afterId && D.getElementById(afterId);
    if (aft && aft.parentNode === root) aft.after(el); else if (ref && ref.parentNode === root) root.insertBefore(el, ref); else { var foot = root.querySelector('.q-foot'); root.insertBefore(el, foot || null); }
  }
  function chip(root, id, label, afterId) {
    var bar = root.querySelector('.q-secs'); if (!bar || bar.querySelector('[href="#' + id + '"]')) return;
    var a = D.createElement('a'); a.href = '#' + id; a.setAttribute('data-q', 'sec'); a.textContent = label;
    var ref = afterId && bar.querySelector('[href="#' + afterId + '"]'), f = bar.firstElementChild;
    if (!ref && f && f.getAttribute('href') === '#q-rebal') ref = f;      // v1.4.9: with a list out, the rebalance comes first
    if (ref) ref.after(a); else bar.insertBefore(a, bar.firstChild);
  }
  function after(m, root) {
    M = m; whole = null;
    need().then(function () {
      if (!root.isConnected || W.mfcQuant._m() !== m) return;
      if (m.b !== 'ma') {
        annotate(m);
        var bk = book(m); H().tiltsFrom(m, bk && bk.d ? styleTilts(bk) : null);      // v1.4.4: first, so a card that fails below can't hold them back
        var demo = m.demo, s = H().S(), listOut = !demo && !s.isDone() && !s.isPaper() && s.listMonth();
        if (listOut) {
          var tg = {}; try { tg = s.targets() || {}; } catch (e) {}
          var held = {}; m.names.forEach(function (x) { held[x.t] = 1; }); data.qxCache = data.qxCache || {};
          Promise.all(Object.keys(tg).filter(function (t) { return !held[t]; }).map(function (t) { return H().J('/screener/qx/' + H().fname(t) + '.json').then(function (q) { data.qxCache[t] = q; }); }))
            .then(function () { if (root.isConnected && W.mfcQuant._m() === m && !D.getElementById('q2-pre')) insert(root, preCard(m, bk), null, 'q-rebal'); });
        }
        insert(root, monitorCard(m), 'q-risk'); chip(root, 'q2-mon', 'Monitor');
        if (bk) { insert(root, rmCard(m, bk), null, 'q-risk'); chip(root, 'q2-rm', 'Risk model', 'q-risk'); }
        insert(root, capCard(m), null, 'q-hold'); capFill(m);
      }
      insert(root, calCard(m), 'q-mkt'); chip(root, 'q2-cal', 'Calendar', 'q-stress');   // v1.3.3: every book; the market's dates matter to MultiAsset too
      insert(root, gaugeCard(m), 'q-mkt'); chip(root, 'q2-gauge', 'Temperature', 'q2-cal');
      allStart(m, root, 0);
      if (!root._q2) { root._q2 = 1; root.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('[data-q2]'); if (!b) return;
        var q = b.getAttribute('data-q2');
        if (q === 'open') open(W.mfcQuant._m(), b.getAttribute('data-t'), b);
        else if (q === 'ics') ics(W.mfcQuant._m());
        else if (q === 'calf') { calF = b.getAttribute('data-f') || 'all'; calMore = false; calRedraw(); H().track('quant_calf', calF); }
        else if (q === 'again') { var wc = D.getElementById('q2-all'); if (wc) wc.outerHTML = allWait(); allStart(W.mfcQuant._m(), root, 99, 1); }
        else if (q === 'calmore') { calMore = !calMore; calRedraw(); if (!calMore) { var c = D.getElementById('q2-cal'); if (c) c.scrollIntoView({ block: 'nearest' }); } }
      }); }
      var mm = /^#quant\/(.+)$/.exec(location.hash); if (mm) { var t = decodeURIComponent(mm[1]); setTimeout(function () { var el = root.querySelector('.q-nm[data-t="' + t.replace(/"/g, '') + '"]'); open(m, t, el); }, 60); }
    });
  }
  W.mfcQuant2 = { after: after, open: open, since: function (m, s2) { return since(m, s2); }, close: close, _book: function () { return M && data ? book(M) : null; },
    // v1.3.4 — read by assets/mfc-quant-report.js (the PDF)
    _r: { need: need, parts: activeParts, partsNote: PARTS_NOTE, others: othersNote, share: share, book: function (m) { return data ? book(m) : null; }, events: function (m) { return data ? events(m) : []; }, rm: function () { return data && data.rm; }, capAt: capAt, macroRows: macroRows, macroDay: macroDay, goldNote: goldNote, tag: CAL_TAG, daysTo: daysTo, days: CAL_DAYS, listEnd: listEnd,
      // v1.4.9: every portfolio together
      all: function (m) { return whole && whole.m === m ? whole : null; }, allBusy: function () { return !!wait; }, allTiles: allTiles, allFacts: allFacts, allNote: allNote, allRead: allRead, brief: brief } };
})();
