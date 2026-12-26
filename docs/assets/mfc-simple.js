/* assets/mfc-simple.js — v1.2.2 SIMPLE2 (6 Dec 2026). Loaded after mfc-orders.js; it calls mfc-dash.js's functions
   and never replaces them.

   The owner's brief, in their words:
     "The user dashboards are still complicated, simplify them further."
     "The goal of the dashboard is to show the models recommended quantity and the price, having the interface to
      execute the order exactly how smallcase rebalances and provide holding details (which can be done by
      redirecting the selected stocks to the stock screener part)."
     "Matching the broker holding should be as simple as adding the quantity bought and price at which it is bought
      so that it helps in doing the smallcase related rebalancing."
     "Remove all the screenshotted areas from the user dashboard."
   The owner's answers (6 Dec): the amount is one line in the header; the only performance figure left is one line,
   the member's own holdings' gain or loss on what they paid; after an order, its quantity and price come prefilled
   and are edited only where the fill differed; the extras (add/take out money, reminders, the employer's rules,
   pasting a broker file) all go.

   The page, with the switch on (<html data-simple2="on">, set in dashboard.html's mf-v122-dash-flags):
     1. The header: "Investing ₹10,00,000 · Change" and one line on the member's own holdings.
     2. Rebalance: every order that takes the holdings to the model's quantities, at the model's price, sales first
        (smallcase's rebalance: current shares -> target shares). One button sends them to Kite as baskets of ten
        (other brokers: the list to copy). Then "Record what went through": each order's quantity and price
        prefilled, edited only where the fill differed, saved into the holdings.
     3. Your holdings: shares, average price, today's price and value; each name opens its page in the stock
        screener. Edit changes a quantity or price, removes a name or adds one.
   Everything else on the dashboard is hidden (the CSS in dashboard.html), and nothing else is changed.

   The holdings: { TICKER: { q, p, n, y } } per book, on this device (mfc_hold_v1) and on the server under the
   book's `capital::` key as a second entry beside the amount (`hold`): that key is never pruned and merges entries
   by name, so no Apps Script change is needed. The first time, they are seeded from what the dashboard already
   recorded: last cycle's positions, with this cycle's placed orders applied.
   Switch off (SIMPLE2 = false in dashboard.html) = v1.2.1.

   v1.0.4 (7 Dec 2026) — "Rebalance done". The owner's words: "once the rebalance is done (which should be click
   option), the board should reflect just the portfolio and daily market insights ... It can show in brief the
   percentage returns as well. If a user wants to edit back, he should be unchecking the rebalance option, update it
   and check the box again." So:
     - a checkbox under the rebalance: "Rebalance done for this month". It is kept per book AND per model list
       (mfc_s2_done_v1 here, entry `done` under the same capital:: key on the server), so when the next month's list
       arrives it is unticked by itself and the new orders show: nobody has to remember to untick it.
     - ticked: the orders fold into one line with the box; the page is the portfolio (read only, its value, today's
       move and the gain on what was paid) and "Today's market" (four facts from market.json + fii-dii.json).
     - unticked: everything is as before (orders, Change amount, Edit holdings). Tick it again when finished.

   v1.1.0 (11 Dec 2026) — words, not cards (markdowns/instagram-conversion-plan-2026-12-11.md):
     THE SAMPLE (W7, W9) is three days of a month on real closes: an ordinary day (it opens there), the 1st, a bad
       month. It is sized to the visitor's own amount, and its portfolio comes from matchModel(), the same step a
       member's tick takes.
     ON PAPER (W10): "I'll watch first" fills the holdings with the list at its published prices and says "on paper"
       wherever it shows them. Nothing is sent or placed. The next list asks whether to place that one for real.
     THE TICK (W14) answers "Done. That's your second list. Nothing to do until Fri 1 Jan." and adds up the minutes
       spent on this page. Both are counted only for someone counted from their first list.
     THE RENEWAL (W15): once the next list is out, a one-month member gets the facts of their own month and three equal
       buttons: open it, move to MultiAsset, stop here. Their own list stays open underneath. */
/* v1.2.0 (16 Dec 2026) — markdowns/member-retention-plan-2026-12-16.md. This file gains: the renewal card for every plan
   length with one default button, longer plans in rupees and a quiet "Not now" (P1–P7); "7 out, 7 in, 1 resized" over
   the orders and "Adding this month's savings?" on list day (D13, D7); "All went through as sent" (D13); the market
   card dates each figure and goes when nothing on it is from the latest session (B1); and the "today" move, whose line
   had slipped into a comment. Everything else on the done page is assets/mfc-ret.js, drawn after this file's render().
   Each piece has its own switch in dashboard.html's mf-ret-flags (window.MFC_RET). */
(function () {
  'use strict';
  var D = document, W = window;
  if (D.documentElement.getAttribute('data-simple2') !== 'on') return;
  function ret(k) { var f = W.MFC_RET || {}; return !!f[k]; }

  var HOLD_KEY = 'mfc_hold_v1', PEND_KEY = 'mfc_s2_pending', DONE_KEY = 'mfc_s2_done_v1', PAPER_KEY = 'mfc_s2_paper_v1', HOW_KEY = 'mfc_s2_how_v1', TIME_KEY = 'mfc_s2_time_v1', SEEN_KEY = 'mfc_s2_seen_v1', KB_MAX = 10;

  /* ── mfc-dash.js state, read by name and guarded ─────────────────────────────────────────────────────── */
  function fn(n) { return typeof W[n] === 'function' ? W[n] : null; }
  function call(n) { var f = fn(n); if (!f) return undefined; try { return f.apply(null, [].slice.call(arguments, 1)); } catch (e) { return undefined; } }
  function stocks() { try { return (typeof stocksData !== 'undefined' && stocksData) || []; } catch (e) { return []; } }
  function strat() { try { return (typeof currentStrategy !== 'undefined' && currentStrategy) || ''; } catch (e) { return ''; } }
  function amount() { try { return Number(typeof currentCapital !== 'undefined' ? currentCapital : 0) || 0; } catch (e) { return 0; } }
  function demo() { try { return typeof isDemo !== 'undefined' && !!isDemo; } catch (e) { return false; } }
  function tok() { try { return (typeof token !== 'undefined' && token) || ''; } catch (e) { return ''; } }
  /* which day of the sample is on the screen; '' on a member's own page */
  function view() {
    if (!demo()) return '';
    var m = ''; try { m = demoMode; } catch (e) {}
    return m === 'day' || m === 'bad' ? m : m === '1' || m === 'pinned' || m === 'restricted' ? 'later' : 'first';
  }
  function calm() { var v = view(); return v === 'day' || v === 'bad'; }
  function sbook() { try { return demo() ? demoBook : ''; } catch (e) { return ''; } }
  /* v1.3.9: MultiAsset holds ETFs. The pages asked sbook(), which is empty for a real member, so only the sample said so:
     a member read "8 stocks" and was told to tap names that open nothing. And one estimate of the minutes, not two. */
  function isMA() { return sbook() === 'ma' || /multiasset/i.test(strat()); }
  function unit(n) { return n + (isMA() ? ' ETF' : ' stock') + (n === 1 ? '' : 's'); }
  function minutes(n) { return !n ? 'your holdings match it' : isMA() ? 'a few minutes' : 'about ' + Math.max(5, Math.min(20, Math.round(n * 0.7))) + ' minutes'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inr(v) { var n = Math.round(Number(v) || 0); return (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN'); }
  function nq(v) { return (Number(v) || 0).toLocaleString('en-IN'); }   // v1.3.7: a share count, with its commas
  function price(v) { return '₹' + (Math.round(Number(v) * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function toast(m, no) { call('showToast', m, no); }   // v1.4.7: `no` = it turns something down, so it comes without the green tick
  function track(e, l, v) { try { if (W.mfcPlan) W.mfcPlan.track(e, l, v); else if (W.mfcTrack) W.mfcTrack(e, l, v); } catch (x) {} }
  /* 9 Dec 2026 — THE SAMPLE KEEPS NOTHING ON THE DEVICE. The sample's two months, ?demo=first ("Month one") and
     ?demo=1 ("A later month"), saved their holdings under one record ('demo::' + the book), seeded once by whichever
     opened first and read again on every later visit: open "A later month" first and "Month one" then showed its
     sales, against holdings a first-month member does not have. bookDiff()'s rule for the sample's history (V40.0)
     now holds here too: on a sample page the holdings, the "Rebalance done" tick and the orders waiting to be recorded
     live in this page's memory, so each sample month opens on its own fixture every time and a reload starts it
     again. It also stops the sample overwriting a member's own waiting orders (PEND_KEY is one record per device). */
  var mem = {};
  function lsGet(k) { if (demo()) return Object.prototype.hasOwnProperty.call(mem, k) ? mem[k] : null; try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { if (demo()) { mem[k] = String(v); return; } try { localStorage.setItem(k, v); } catch (e) {} }
  function lsDel(k) { if (demo()) { delete mem[k]; return; } try { localStorage.removeItem(k); } catch (e) {} }
  function bookKey() { return (demo() ? 'demo::' : '') + String(strat() || 'default').replace(/ /g, ' ').trim(); }
  var extraPx = {}, askedPx = {};              // names held outside the list: priced here, once
  function quote(y) { return y ? (demo() ? (W._samplePx || {})[y] : (W._livePx || {})[y] || extraPx[y]) : null; }
  function prevClose(y) {
    var q = quote(y), p = (q && Number(q.prev) > 0) ? Number(q.prev) : 0, sp = p ? splitOf(y) : null;
    return sp && nearOld(p, live(y), sp.f) ? p / sp.f : p;             // v1.3.7: the feed's previous close is not restated on an ex-date
  }
  function pct(v) { return (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2) + '%'; }
  function live(y) {
    var q = quote(y), l = (q && Number(q.price) > 0) ? Number(q.price) : 0, sp = l ? splitOf(y) : null;
    if (sp && Date.now() - openMs(sp) < 4 * 864e5) {                    // v1.3.7: for some minutes after the ex-date's open the feed still carries the old price
      var x = targets()[sp.t]; if (x && x.s.split && nearOld(l, x.price, sp.f)) l = l / sp.f;
    }
    return l;
  }
  /* what a set of holdings cost and is worth, and how many are up or down on what was paid */
  function worth(H) {
    var o = { cost: 0, val: 0, up: 0, dn: 0, live: false, miss: [] }, pv = 0, nv = 0;
    Object.keys(H).forEach(function (t) {
      var h = H[t], q = Number(h.q) || 0, p = Number(h.p) || 0, l = live(h.y), pr = prevClose(h.y);
      if (!(q > 0)) return;
      if (l) { o.live = true; if (p > 0) { if (l > p) o.up++; else if (l < p) o.dn++; } } else if (h.y) o.miss.push(h.y);
      o.cost += q * p; o.val += q * (l || p);
      if (l && pr && Math.abs(l / pr - 1) <= 0.35) { pv += q * pr; nv += q * l; }   // v1.3.7: mfc-dash.js's rule (V44.5): over 35% in a day is a split or bonus not on record yet
    });
    var rc = Math.round(o.cost); o.g = Math.round(o.val) - rc; o.pc = rc > 0 ? o.g / rc * 100 : 0;   // from the rounded totals: the gain shown is the difference shown
    o.d = pv > 0 ? (nv - pv) / pv * 100 : null;   // v1.2.0: this sat at the end of the comment above, so "· +0.4% today" never showed
    return o;
  }
  function gain(g, pc) { return '<span class="' + (g < 0 ? 's2-neg' : 's2-pos') + '"><span class="s2-nw">' + (g < 0 ? '−' : '+') + inr(Math.abs(g)) + '</span> (' + pct(pc) + ')</span>'; }
  function fillPx() {
    if (demo() || !W._livePx) return;
    var need = worth(holdings()).miss.filter(function (y) { return !askedPx[y]; });
    if (!need.length) return;
    need.forEach(function (y) { askedPx[y] = 1; });
    var p = call('_fetchPricesBatch', need);
    if (p && p.then) p.then(function (px) { if (!px) return; Object.keys(px).forEach(function (y) { extraPx[y] = px[y]; }); render(); }, function () {});
  }

  /* ── the holdings ────────────────────────────────────────────────────────────────────────────────────── */
  function loadAll() { try { var o = JSON.parse(lsGet(HOLD_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } }
  function slot() { return loadAll()[bookKey()] || null; }
  function holdings() {
    if (calm()) return modelBook({});
    var s = slot();
    if (s && restate(s)) { var all = loadAll(); all[bookKey()] = s; lsSet(HOLD_KEY, JSON.stringify(all)); }
    return named((s && s.h) || {});
  }
  /* v1.4.7: two companies reach the list without the full stop the others have ("Radico Khaitan Ltd"). The backend adds it from V54;
     a holding keeps the name it was saved with, so it is added here as well. */
  function named(H) { Object.keys(H).forEach(function (t) { var x = H[t]; if (x && /\bLtd$/.test(x.n || '')) x.n += '.'; }); return H; }
  /* v1.3.7 — A SPLIT OR BONUS INSIDE A MONTH. The backend restates the list from the ex-date's open and names the record in
     W._splits (V44.5, see _splitTicks in mfc-dash.js). The holdings kept here stayed as they were saved, so after a 1:1
     bonus a share bought at ₹1,800 stood beside a ₹900 price as a loss of half, and the list asked for shares already
     held. They now move to today's shares as they are read, once, and each name is marked with the ex-date (`sp`).
     Saved before the ex-date's open: count and price both move. Saved after it, from a list that still had the old prices
     (the record was made late): the count moves only for a name held before the ex-date, the price only if it is an old one. */
  function splits() { return (!demo() && W._splits) || {}; }
  function openMs(sp) { return Date.parse(sp.ex + 'T09:15:00+05:30'); }
  function nearOld(p, now, f) { return p > 0 && now > 0 && Math.abs(Math.log(p / (now * f))) < Math.abs(Math.log(p / now)); }
  function splitOf(y) { var S = splits(), t = String(y || '').replace(/\.(NS|BO)$/i, '').toUpperCase(); return S[t] ? { t: t, f: Number(S[t].f), ex: S[t].ex } : null; }
  function lastBefore(ex) {                    // the last session before an ex-date: what was bought by its close got the new shares
    var p = String(ex).split('-'), d = new Date(+p[0], p[1] - 1, +p[2]), i = 0;
    do { d.setDate(d.getDate() - 1); } while ((d.getDay() % 6 === 0 || call('_nseHolidayOn', d)) && ++i < 12);
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function heldBefore(t, ex) {                 // a recorded buy, or a list with a session left before the ex-date
    var d = lastBefore(ex), L = [], sl = (call('_loadBookHist') || {})[call('_bookHistStrat', strat())] || {};
    try { L = (JSON.parse(lsGet(LED_KEY) || '{}') || {})[bookKey()] || []; } catch (e) {}
    return L.some(function (r) { return r[1] === t && r[2] === 'B' && String(r[0]) <= d; }) || [sl.prev, sl.cur].some(function (r) {
      var p = r && r.pos && r.pos[t], day = p ? String(call('_cycleDay', r.key) || '') : ''; return !!day && day < d && Number(p.held != null ? p.held : p.qty) > 0; });
  }
  function restate(s) {
    var S = splits(), ks = s.h ? Object.keys(S).filter(function (t) { return s.h[t] && s.h[t].sp !== S[t].ex; }) : [];
    if (!ks.length) return false;
    var T = targets(), at = Date.parse(s.t || ''), ld = String(call('_cycleDay', cycleId()) || ''), dn = doneAll()[bookKey()] || {}, why = s.why, more = false;
    if (why === 'server' && Math.abs(Date.parse(dn.t || '') - at) < 5000) why = 'done';   // the tick and its holdings are saved together
    ks.forEach(function (t) {
      var sp = S[t], h = s.h[t], f = Number(sp.f), p = Number(h.p) || 0, x = T[t], sl = x && x.s.split, mq = false, mp = false;
      if (at < openMs(sp)) mq = mp = true;
      else if (sl || at && ld && new Date(at + 330 * 6e4).toISOString().slice(0, 10) < ld) {
        mp = nearOld(p, x ? x.price : live(h.y), f);
        mq = why === 'paper' ? mp : why === 'edit' || why === 'server' ? mp && (Math.abs(p - (sl ? Number(sl.was) : 0)) > 0.01 || heldBefore(t, sp.ex)) : heldBefore(t, sp.ex);
      }
      if (mq) { h.q = Math.floor((Number(h.q) || 0) * f + 1e-6); more = true; }
      if (mp) h.p = Math.round(p / f * 100) / 100;
      h.sp = sp.ex;
    });
    if (more && at) s.t = new Date(at + 1).toISOString();                 // a millisecond newer: the member's other devices take this copy (pull)
    return true;
  }
  function save(h, why) {
    var all = loadAll(), t = new Date().toISOString(), S = splits();
    Object.keys(h).forEach(function (k) { if (S[k]) h[k].sp = S[k].ex; });   // v1.3.7: saved beside a restated list, so already in today's shares
    all[bookKey()] = { t: t, h: h, why: why || '' };
    lsSet(HOLD_KEY, JSON.stringify(all));
    push(h, t);
  }
  function push(h, t) { pushEntry('hold', { t: t, d: JSON.stringify(h) }); }
  function pushEntry(name, entry) {
    // the same guard as the amount (_capPush): only to a backend that keeps the capital:: key
    if (demo() || !tok() || !W._capServer) return;
    var key = call('_capServerKey', strat());
    if (!key) return;
    try {
      fetch(W.APPS_SCRIPT_URL || (typeof APPS_SCRIPT_URL !== 'undefined' ? APPS_SCRIPT_URL : ''), {
        method: 'POST', headers: { 'Content-Type': 'text/plain' }, keepalive: true,
        body: JSON.stringify((function () { var m = {}; m[name] = entry; return { action: 'set_progress', token: tok(), cycle_key: key, map: m, removed: [] }; })())
      }).catch(function () {});
    } catch (e) {}
  }
  /* another device's holdings, when they are newer than this one's. v1.4.9: asked at the first draw, however late that is, and
     when no answer comes on a device that holds no copy of its own, the page says so (sayHTML) instead of "You hold 0 of the 15" */
  var asked = false, lost = false;
  function pull() {
    if (demo() || !tok() || typeof _getProgress !== 'function') return;
    _getProgress().then(function (d) {
      if (Array.isArray(d.features) && d.features.indexOf('capital') >= 0) W._capServer = true;
      var ent = d.progress[call('_capServerKey', strat())] || {}, e = ent.hold, changed = false;
      // v1.0.4: the "Rebalance done" tick from another device, when it is newer
      try {
        var dn = ent.done && ent.done.d ? JSON.parse(ent.done.d) : null, mineD = doneAll()[bookKey()];
        if (dn && (!mineD || String(dn.t || '') > String(mineD.t || ''))) { var da = doneAll(); da[bookKey()] = dn; lsSet(DONE_KEY, JSON.stringify(da)); changed = true; }
        if (dn && Number(dn.s) > 0) spent(0, Number(dn.s));
      } catch (x) {}
      // v1.1.0: the paper month, the same way
      try {
        var pp = ent.paper && ent.paper.d ? JSON.parse(ent.paper.d) : null, mineP = paperAll()[bookKey()];
        if (pp && (!mineP || String(pp.t || '') > String(mineP.t || ''))) { var pa = paperAll(); pa[bookKey()] = pp; lsSet(PAPER_KEY, JSON.stringify(pa)); changed = true; }
      } catch (x) {}
      /* v1.4.5: the orders on record, the same way. They were sent and never read back, so each device kept its own. The newer
         copy wins, and what the member recorded one by one on the other device is added to it. */
      try {
        if (ent.led && ent.led.d) {
          var L0 = led(), L1 = ledOpen(ent.led.d), nw = String(ent.led.t || '') > ledT(), base = nw ? L1 : L0, had = {}, F0 = String((ledAll()['~f'] || {})[bookKey()] || ''), F1 = String(ent.led.f || '');
          base.forEach(function (r) { var k = r.join(); had[k] = (had[k] || 0) + 1; });
          var more = (nw ? L0 : L1).filter(function (r) { var k = r.join(); if (r[6]) return false; if (had[k]) { had[k]--; return false; } return true; });
          base = base.concat(more).map(function (r, i) { return [r, i]; }).sort(function (a, z) { return a[0][0] < z[0][0] ? -1 : a[0][0] > z[0][0] ? 1 : a[1] - z[1]; }).map(function (x) { return x[0]; });
          if (nw || more.length) { if (ledPack(base) !== ledPack(L0) || nw && F1 !== F0) changed = true; ledSave(base, more.length ? new Date().toISOString() : String(ent.led.t), nw ? F1 : F0, true); }
        }
      } catch (x) {}
      if (e && e.d) {
        var mine = slot();
        if (!(mine && mine.t && String(e.t) <= String(mine.t))) {
          var h = JSON.parse(e.d);
          if (h && typeof h === 'object') {
            var all = loadAll();
            all[bookKey()] = { t: String(e.t), h: h, why: 'server' };
            lsSet(HOLD_KEY, JSON.stringify(all));
            changed = true;
          }
        }
      }
      // v1.1.0: what was saved here before the server had answered (a paper month started in the first second) goes up now
      [['hold', slot(), function (x) { return { t: x.t, d: JSON.stringify(x.h) }; }], ['done', doneAll()[bookKey()]], ['paper', paperAll()[bookKey()]],
        ['led', ret('LEDGER') && led().length ? { t: ledT(), L: led() } : null, function (x) { return { t: x.t, d: ledPack(x.L), f: String((ledAll()['~f'] || {})[bookKey()] || '') }; }]].forEach(function (x) {
        var mine2 = x[1], srv = ent[x[0]];
        if (mine2 && mine2.t && (!srv || String(mine2.t) > String(srv.t || ''))) pushEntry(x[0], x[2] ? x[2](mine2) : { t: mine2.t, d: JSON.stringify(mine2) });
      });
      if (changed) render();
    }, function () { var own = slot(); if (!(own && own.t)) { lost = true; render(); } }).catch(function () {});
  }
  /* The first visit with this layer: what the dashboard already knew. Last cycle's positions (the quantities its sells
     are sized from), then this cycle's placed orders on top: a placed sale empties its name, a placed buy sets its
     shares and price. A member with neither starts with no holdings, and the rebalance is the whole book to buy. */
  function seed() {
    if (slot()) return;
    var h = {}, seen = {}; try { seen = JSON.parse(lsGet(SEEN_KEY) || '{}') || {}; } catch (e) {}
    if (seen[bookKey()]) return;
    try {
      var hist = call('_loadBookHist') || {}, sl = hist[call('_bookHistStrat', strat())] || {};
      // v1.4.9: only from a list the older dashboard kept: until 6 Dec 2026 it took last month's list as held. Since then holdings are
      // what the member records, and a new device must not say more than the first one does
      var kept = function (r) { return r && r.pos && (demo() || !(Date.parse(r.when) >= Date.UTC(2026, 11, 7))) ? r.pos : null; };
      var pos = kept(sl.prev);
      // a cycle that has not rolled over yet: the book on record is still the one held
      if (!pos && sl.cur && sl.cur.pos && sl.cur.key && sl.cur.key !== call('_cycleKey', W._currentSub)) pos = kept(sl.cur);
      Object.keys(pos || {}).forEach(function (t) {
        var p = pos[t] || {}, q = Math.floor(Number(p.held != null ? p.held : p.qty) || 0);
        if (q > 0) h[String(t).toUpperCase()] = { q: q, p: Number(p.rec) || 0, n: p.n || t, y: p.y || '' };
      });
    } catch (e) {}
    try {
      // the sample has placed no orders: its month one starts empty, its later month from last month's book
      var ticks = demo() ? {} : (call('loadBought', strat()) || {}), list = stocks();
      Object.keys(ticks).forEach(function (k) {
        var v = ticks[k];
        if (!v) return;
        if (k.indexOf('SELL:') === 0) { delete h[k.slice(5).toUpperCase()]; return; }
        if (k.indexOf('RW:') === 0 || typeof v !== 'object') return;
        var s = list.filter(function (x) { return String(x.ticker).toUpperCase() === k.toUpperCase(); })[0];
        var q = Math.floor(Number(v.q) || 0), p = Number(v.p) || (s ? Number(s.recommended_price) : 0) || 0;
        if (q > 0) h[k.toUpperCase()] = { q: q, p: p, n: s ? s.company_name : k, y: s ? s.yahoo_ticker : '' };
      });
    } catch (e) {}
    // v1.4.9: nothing was known. That is noted under a key of its own (so that next month last month's list is not taken for holdings).
    // It used to be an empty entry among the holdings, and one tab's could overwrite what another tab had just saved
    if (!Object.keys(h).length) { seen[bookKey()] = 1; lsSet(SEEN_KEY, JSON.stringify(seen)); return; }
    var all = loadAll(), S = splits();
    Object.keys(h).forEach(function (k) { if (S[k]) h[k].sp = S[k].ex; });   // v1.3.7: both sources above are restated by mfc-dash.js
    all[bookKey()] = { t: '', h: h, why: 'seed' };   // no time: any saved copy on the server wins over a seed
    lsSet(HOLD_KEY, JSON.stringify(all));
  }

  /* ── v1.0.4: "Rebalance done", per book and per model list ───────────────────────────────────────────── */
  function cycleId() {
    var sub = W._currentSub || {}, k = call('_cycleKey', sub);
    if (k) return String(k);
    try { var d = call('parseRebalanceDate', sub); if (d && !isNaN(d.getTime())) return d.toISOString().slice(0, 10); } catch (e) {}
    return String(stocks().map(function (x) { return x.ticker; }).sort().join(',')).slice(0, 200);
  }
  function doneAll() { try { var o = JSON.parse(lsGet(DONE_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } }
  function isDone() { if (calm()) return true; var e = doneAll()[bookKey()]; return !!(e && e.on && e.c === cycleId()); }
  /* v1.1.0 — each tick also keeps which lists were placed (`l`) and the seconds spent on this page (`s`). `f` marks a
     record that began with this member's first list: only then is "your second list" a count, not a guess. */
  function setDone(on) {
    var all = doneAll(), t = new Date().toISOString(), c = cycleId(), was = all[bookKey()] || null, l = (was && Array.isArray(was.l) ? was.l : []).filter(function (x) { return x !== c; });
    if (on) l.push(c);
    var e = { on: !!on, c: c, t: t, l: l.slice(-60), s: spent(0), f: was ? (was.f ? 1 : 0) : (call('_isFirstMonth') ? 1 : 0) };
    all[bookKey()] = e;
    lsSet(DONE_KEY, JSON.stringify(all));
    pushEntry('done', { t: t, d: JSON.stringify(e) });
  }

  /* ── v1.1.0: the time this takes. Seconds this page was in front of someone using it, per portfolio. ──── */
  function spent(add, atLeast) {
    var o = {}; try { o = JSON.parse(lsGet(TIME_KEY) || '{}') || {}; } catch (e) {}
    var n = Math.max(Number(o[bookKey()]) || 0, atLeast || 0) + (add || 0);
    if (n !== (Number(o[bookKey()]) || 0)) { o[bookKey()] = n; lsSet(TIME_KEY, JSON.stringify(o)); }
    return n;
  }
  function startClock() {
    if (demo()) return;
    var last = Date.now();
    ['pointerdown', 'keydown', 'scroll', 'touchstart'].forEach(function (ev) { W.addEventListener(ev, function () { last = Date.now(); }, { passive: true }); });
    setInterval(function () { if (!D.hidden && stocks().length && Date.now() - last < 60000) spent(10); }, 10000);
  }

  /* ── v1.1.0: a month on paper ─────────────────────────────────────────────────────────────────────────── */
  function paperAll() { try { var o = JSON.parse(lsGet(PAPER_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } }
  function paper() { var e = demo() ? null : paperAll()[bookKey()]; return e && e.on ? e : null; }
  function isPaper() { var p = paper(); return !!(p && p.c === cycleId()); }              // watching the list on the screen
  function paperDue() { var p = paper(); return p && p.c !== cycleId() ? p : null; }      // watched the last one, and a new one is here
  function setPaper(o) { var all = paperAll(); o.t = new Date().toISOString(); all[bookKey()] = o; lsSet(PAPER_KEY, JSON.stringify(all)); pushEntry('paper', { t: o.t, d: JSON.stringify(o) }); }
  function startPaper(from) {                  // the list at its published prices, sized to the amount; `from`: a paper month already running
    var now = new Date().toISOString();
    save(modelBook(from ? holdings() : {}), 'paper');
    setPaper({ on: true, c: cycleId(), t0: (from && from.t0) || now, amt: (from && from.amt) || amount() });
    clearPending(); editing = false; mode = '';
  }
  function endPaper() { var p = paper() || {}; save({}, 'paper-end'); setPaper({ on: false, c: cycleId(), t0: p.t0 || '', amt: p.amt || 0 }); setHow('place'); clearPending(); editing = false; mode = ''; }
  /* "I'm placing it" or "I'll watch first": asked once, on a first list, while nothing has been recorded */
  function how() { try { return (JSON.parse(lsGet(HOW_KEY) || '{}') || {})[bookKey()] || ''; } catch (e) { return ''; } }
  function setHow(v) { try { var o = JSON.parse(lsGet(HOW_KEY) || '{}') || {}; o[bookKey()] = v; lsSet(HOW_KEY, JSON.stringify(o)); } catch (e) {} }
  function fresh() { return !demo() && !paper() && !isDone() && !Object.keys(holdings()).length && !getPending() && !!call('_isFirstMonth'); }
  function fromSignup() {                      // chosen on the sign-up page, a second ago
    var h = ''; try { h = sessionStorage.getItem('mfc_dash_how') || ''; if (h) sessionStorage.removeItem('mfc_dash_how'); } catch (e) {}
    if (!h || demo() || !fresh()) return;
    if (h === 'paper' && amount() > 0) { if (!W._capEntered) { W._capEntered = true; call('saveCapital', strat(), amount()); } startPaper(); }
    else setHow('place');
  }
  function folded() { return isDone() || isPaper(); }

  /* v1.0.4b — "Rebalance done" means the orders went through: the holdings become the model's book (its shares; a
     name already held at the model's count keeps its own average price, a changed one is priced at the model's price,
     names outside the model go). A fill that differed is corrected by unticking and editing. */
  function matchModel() {
    // v1.4.5: the orders still on the screen go on record as the tick's estimates, a sale at this moment's price. The tick used to swap
    // the holdings and write nothing, and the Quant view then said "Realised this year ₹0" to someone who had just sold
    var H = holdings(), o = amount() > 0 ? plan().all : [];
    if (o.length) ledger(o.map(function (x) { return { side: x.side, t: x.ticker, q: x.qty, p: x.side === 'SELL' ? live(x.y) : x.price }; }), 'e');
    save(modelBook(H), 'done'); clearPending();
  }
  function modelBook(H) {
    var T = targets(), out = {};
    Object.keys(T).forEach(function (t) {
      var x = T[t], h = H[t], q = x.q;
      if (!(q > 0)) return;
      var have = h ? Math.floor(Number(h.q) || 0) : 0, p = h && Number(h.p) > 0 ? Number(h.p) : x.price;
      if (have < q) p = have > 0 ? Math.round((have * p + (q - have) * x.price) / q * 100) / 100 : x.price;
      out[t] = { q: q, p: p, n: x.s.company_name || t, y: x.s.yahoo_ticker || '' };
    });
    return out;
  }

  /* ── v1.0.4: today's market, four facts. Read once a visit, only when the page shows it. ─────────────── */
  var mkt = null, mktAsked = false;
  function getMarket() {
    if (mktAsked) return;
    mktAsked = true;
    var j = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); };
    Promise.all([j('/screener/market.json'), j('/fii-dii/fii-dii.json')]).then(function (r) { mkt = { m: r[0], f: r[1] }; render(); });
  }

  /* ── the rebalance: model quantities at the model's price, against the holdings ──────────────────────── */
  function targets() {
    var list = stocks(), cap = amount(), tw = 0, out = {}, mine = list.some(function (s) { return s.split; }) ? (slot() || {}).h || {} : {};
    list.forEach(function (s) { var w = Number(s.weight_pct) || 0; if (w > 0) tw += w; });
    list.forEach(function (s) {
      var pr = Number(s.recommended_price) || 0, w = Number(s.weight_pct) || 0, k = String(s.ticker).toUpperCase(), sp = s.split, h = sp ? mine[k] : null;
      var budget = tw > 0 ? cap * w / tw : cap / (list.length || 1), q = pr > 0 ? Math.floor(budget / pr) : 0;
      // v1.3.7: a split never asks for an order by itself. Shares bought to this list before it stay on target: 1 share is 20, not 7 short of 27
      if (h && h.sp === sp.ex && Number(h.q) > 0 && Number(sp.was) > 0 && Number(h.q) === Math.floor(Math.floor(budget / sp.was) * sp.f + 1e-6)) q = Number(h.q);
      out[k] = { s: s, price: pr, q: q };
    });
    return out;
  }
  function plan() {
    var H = holdings(), T = targets(), sells = [], buys = [], held = 0, cant = [];   // the holdings first: reading them settles a split
    Object.keys(H).forEach(function (t) {
      if (T[t]) return;
      var h = H[t], q = Math.floor(Number(h.q) || 0);
      if (q > 0) sells.push({ side: 'SELL', ticker: t, name: h.n || t, y: h.y || '', from: q, to: 0, qty: q, price: live(h.y) || Number(h.p) || 0, out: true });
    });
    Object.keys(T).forEach(function (t) {
      var x = T[t], have = Math.floor(Number((H[t] || {}).q) || 0), d = x.q - have;
      var o = { ticker: t, name: x.s.company_name || t, y: x.s.yahoo_ticker || '', from: have, to: x.q, qty: Math.abs(d), price: x.price, stock: x.s };
      if (d < 0) { o.side = 'SELL'; sells.push(o); } else if (d > 0) { o.side = 'BUY'; buys.push(o); } else if (!have && !x.q && x.price > 0) cant.push(o); else held++;   // v1.3.5: one share costs more than its share of the amount
    });
    var byName = function (a, b) { return String(a.name).localeCompare(String(b.name)); };
    sells.sort(byName); buys.sort(byName);
    return { sells: sells, buys: buys, all: sells.concat(buys), onTarget: held, cant: cant, T: T, H: H };
  }

  /* ── sending: Kite baskets of ten, sales first; other brokers get the list ───────────────────────────── */
  function broker() { return call('getBroker') || 'kite'; }
  function isKite() { return broker() === 'kite'; }
  function row(o) {
    return {
      variety: call('_kbAmoNow') ? 'amo' : 'regular', exchange: 'NSE',
      tradingsymbol: call('kiteSymbol', o.ticker) || o.ticker, transaction_type: o.side,
      order_type: 'MARKET', product: 'CNC', quantity: o.qty, readonly: false, tag: 'MFC'
    };
  }
  function nextBatch(p) {
    var side = p.sells.length ? p.sells : p.buys;
    return isKite() ? side.slice(0, KB_MAX) : side.slice();   // v1.3.9: ten at a time is Kite's limit; a member of another broker read "Kite takes ten orders at a time" and saw ten of fifteen
  }
  function setPending(orders) { lsSet(PEND_KEY, JSON.stringify({ t: Date.now(), k: bookKey(), o: orders.map(function (o) { return { side: o.side, t: o.ticker, q: o.qty, p: o.price, n: o.name, y: o.y }; }) })); }
  function getPending() {
    try {
      var p = JSON.parse(lsGet(PEND_KEY) || 'null');
      if (!p || p.k !== bookKey() || !Array.isArray(p.o) || !(Date.now() - p.t < 3 * 864e5)) return null;
      var S = splits(), T = null;
      p.o.forEach(function (o) {               // v1.3.7: orders sent before a split and recorded after it. Filled by the last close before it, the shares multiply; an order waiting overnight filled at the new price
        var sp = S[o.t], f = sp ? Number(sp.f) : 0, old = false; if (!(f > 0)) return;
        if (p.t < openMs(sp)) { old = true; if (p.t < Date.parse(lastBefore(sp.ex) + 'T15:30:00+05:30')) o.q = Math.floor(o.q * f + 1e-6); }
        else { T = T || targets(); old = !!T[o.t] && nearOld(o.p, T[o.t].price, f); }
        if (old) o.p = Math.round(o.p / f * 100) / 100;
      });
      return p;
    } catch (e) { return null; }
  }
  function clearPending() { lsDel(PEND_KEY); }
  function ready() {
    if (call('_mfOrdersPaused')) { toast('Still checking the latest list. Try again in a moment.', 1); return false; }
    if (!(amount() > 0)) { editAmount(); toast('Enter the amount you are investing first.', 1); return false; }
    return true;
  }
  function send() {
    if (!ready()) return;
    var p = plan(), batch = nextBatch(p);
    if (!batch.length) return;
    if (!demo() && !W._capEntered) { W._capEntered = true; call('saveCapital', strat(), amount()); }
    setPending(batch);
    var sent = call('_kbSubmit', batch.map(row));
    if (sent !== false) { mode = 'sent'; render(); }
  }
  function showList() {
    var p = plan(), batch = nextBatch(p);
    if (!batch.length || !ready()) return;
    setPending(batch);
    mode = 'list'; render();
  }

  /* ── recording what went through ─────────────────────────────────────────────────────────────────────── */
  /* v1.2.0 — the ledger (led): every recorded fill as [day, ticker, B|S, shares, price, the list's price], on this device and
     under the same capital:: key. "Since you started", the year's orders (D9), the fills against the list's prices (Q11) and
     the tax lots (Q12) read it.
     v1.4.5 — it holds every change to the holdings, however the member told the page. A seventh field says how:
       (none)  recorded by the member, one order at a time
       'e'     the "Rebalance done" tick: a buy at the list's price, a sale at the price of that moment (0: no quote just then)
       'x'     fewer shares after Edit: sold, or never bought. No price is known
       'o'     held before the record began, or added with Edit, at the average price paid. Two more fields: the day the shares
               were counted (a split after it is still to come), and the day they were held by
     Rows stay in the shares of their own day; the Quant view moves them over a split. It is sent as short lines, not JSON:
     a year of SmallMicro is about 290 rows, and the server keeps all of a member's records in one 50,000-character cell.
     `~t` is when a portfolio's record last changed, `~f` the day it is whole from ("2026-12-07+": from after that day). */
  var LED_KEY = 'mfc_led_v1', LED_MAX = 13000;
  function istDay(t) { var d = t ? Date.parse(t) : Date.now(); return isNaN(d) ? '' : new Date(d + 330 * 60000).toISOString().slice(0, 10); }
  function ledAll() { try { var o = JSON.parse(lsGet(LED_KEY) || '{}'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function led() { var L = ledAll()[bookKey()]; return Array.isArray(L) ? L : []; }
  function ledT() { return String((ledAll()['~t'] || {})[bookKey()] || ''); }
  function ledFrom() {                         // {d, after}. Before v1.4.5 the tick and Edit changed the holdings and wrote nothing here, so an older record is whole only from the last of those
    var F = String((ledAll()['~f'] || {})[bookKey()] || ''), L, s, e, d0, late;
    if (F) return { d: F.slice(0, 10), after: F.slice(10) === '+' };
    L = led(); s = slot() || {}; e = doneAll()[bookKey()] || {};
    d0 = L.reduce(function (a, r) { return !a || r[0] < a ? r[0] : a; }, ''); late = s.t && (!d0 || s.why !== 'orders' && !(Math.abs(Date.parse(s.t) - Date.parse(ledT())) < 5000)) ? istDay(s.t) : '';   // recorded orders and their holdings are saved together, on either device
    if (e.on && e.t && s.t && istDay(e.t) > late) late = istDay(e.t);
    return late && late >= d0 ? { d: late, after: true } : { d: d0, after: false };
  }
  function ledPack(L) { return L.map(function (r) { return r.join(','); }).join(';'); }
  function ledOpen(d) {                        // what the server holds: short lines, or the JSON sent before v1.4.5
    if (/^\s*\[/.test(d)) { var a = JSON.parse(d); return Array.isArray(a) ? a : []; }
    return String(d || '').split(';').filter(Boolean).map(function (x) { return x.split(',').map(function (v, i) { return i > 2 && i < 6 ? Number(v) : v; }); });
  }
  function ledSave(L, t, F, quiet) {           // F: '2026-12-07', or '2026-12-07+'
    var all = ledAll(), T = all['~t'] || {}, W0 = all['~f'] || {}, k = bookKey();
    while (ledPack(L).length > LED_MAX && L[0][0] !== L[L.length - 1][0]) {                      // the oldest day goes, whole
      var d = L.reduce(function (a, r) { return r[0] < a ? r[0] : a; }, L[0][0]); L = L.filter(function (r) { return r[0] !== d; });
      d = L.reduce(function (a, r) { return r[0] < a ? r[0] : a; }, L[0][0]); if (d > F) F = d;
    }
    all[k] = L; T[k] = t; W0[k] = F; all['~t'] = T; all['~f'] = W0;
    lsSet(LED_KEY, JSON.stringify(all));
    if (!quiet && ret('LEDGER')) pushEntry('led', { t: t, d: ledPack(L), f: F });
  }
  function since(t, day) { var sp = splits()[t]; return sp && Number(sp.f) > 0 && day < sp.ex && openMs(sp) <= Date.now() ? Number(sp.f) : 1; }   // shares counted on `day`, in today's
  /* a name's first row: what was held before it, at the average price paid. A sale is measured against it. Its day is the
     record's first, for the shares in hand have not changed since then: every change is a row. */
  function opening(L, H, names, d0) {
    var e = doneAll()[bookKey()] || {}, by = e.on && e.t ? istDay(e.t) : d0, far = istDay(new Date(Date.now() - 80 * 864e5).toISOString()), did = {};
    names.forEach(function (t) {
      var h = H[t], q = h ? Math.floor(Number(h.q) || 0) : 0, R, net, cost;
      if (did[t] || !(q > 0)) return; did[t] = 1;
      R = L.filter(function (r) { return r[1] === t; });
      if (R.some(function (r) { return (r[7] || r[0]) < far; })) return;   // rows from before v1.4.5 are weeks old; an older one may have a split behind it that this page no longer names
      net = R.reduce(function (a, r) { return a + (r[2] === 'S' ? -1 : 1) * r[3] * since(t, r[7] || r[0]); }, 0);
      if (q - net < 1) return;
      cost = R.some(function (r) { return r[2] === 'S'; }) ? 0 : (q * (Number(h.p) || 0) - R.reduce(function (a, r) { return a + r[3] * r[4]; }, 0)) / (q - net);
      if (!(cost > h.p / 3 && cost < h.p * 3)) cost = Number(h.p) || 0;
      L.unshift([d0, t, 'B', Math.round(q - net), Math.round(cost * 100) / 100, 0, 'o', istDay(), by < d0 ? by : d0]);
    });
  }
  function ledger(rows, how) {                 // called before the holdings change
    if (demo() || paper()) return;             // nothing on paper is an order
    var L = led().slice(), day = istDay(), T = targets(), F = ledFrom(), d0 = F.d || day;
    rows = rows.filter(function (r) { return Math.floor(Number(r.q) || 0) > 0; });
    if (!rows.length) return;
    opening(L, holdings(), rows.map(function (r) { return String(r.t); }), d0);
    rows.forEach(function (r) {
      var o = [day, String(r.t), r.side === 'SELL' ? 'S' : 'B', Math.floor(Number(r.q)), Math.round((Number(r.p) || 0) * 100) / 100, T[r.t] ? T[r.t].price : 0];
      if (how) o.push(how);
      L.push(o);
    });
    ledSave(L, new Date().toISOString(), d0 + (F.after && F.d ? '+' : ''));
  }
  /* Edit: the member says what they hold. This list's estimates give way first (the tick took an order as gone through, and it
     had not); what is left is kept as a change of that day. */
  function amend(H0, H1) {
    if (demo() || paper()) return;
    var L = led().map(function (r) { return r.slice(); }), day = istDay(), T = targets(), F = ledFrom(), d0 = F.d || day, ld = String(call('_cycleDay', cycleId()) || ''), ch = [];
    Object.keys(H0).concat(Object.keys(H1).filter(function (t) { return !H0[t]; })).forEach(function (t) {
      var d = Math.floor(Number((H1[t] || {}).q) || 0) - Math.floor(Number((H0[t] || {}).q) || 0); if (d) ch.push([t, d]);
    });
    if (!ch.length) return;
    opening(L, H0, ch.map(function (c) { return c[0]; }), d0);
    ch.forEach(function (c) {
      var t = c[0], d = c[1], a = H0[t] || {}, b = H1[t] || {}, i, r, f, u, p;
      for (i = L.length - 1; i >= 0 && d; i--) {
        r = L[i]; if (r[1] !== t || r[6] !== 'e' || r[0] < ld || (r[2] === 'B') !== (d < 0)) continue;
        f = since(t, r[0]); u = Math.min(Math.abs(d), r[3] * f); r[3] = Math.round((r[3] - u / f) * 1000) / 1000; d += d < 0 ? u : -u;
      }
      if (d < 0) L.push([day, t, 'S', -d, 0, T[t] ? T[t].price : 0, 'x']);
      else if (d > 0) {
        p = ((Number(b.q) || 0) * (Number(b.p) || 0) - (Number(a.q) || 0) * (Number(a.p) || 0)) / d;
        if (!(p > b.p / 3 && p < b.p * 3)) p = Number(b.p) || 0;
        L.push([day, t, 'B', d, Math.round(p * 100) / 100, 0, 'o', day, day]);
      }
    });
    ledSave(L.filter(function (r) { return r[3] > 0; }), new Date().toISOString(), d0 + (F.after && F.d ? '+' : ''));
  }
  function apply(rows) {
    ledger(rows);
    var H = JSON.parse(JSON.stringify(holdings()));
    rows.forEach(function (r) {
      var t = r.t, q = Math.floor(Number(r.q) || 0), pr = Number(r.p) || 0;
      if (!(q > 0)) return;
      var h = H[t] || { q: 0, p: 0, n: r.n || t, y: r.y || '' };
      if (r.side === 'SELL') {
        h.q = Math.max(0, (Number(h.q) || 0) - q);
      } else {
        var nq = (Number(h.q) || 0) + q;
        h.p = nq > 0 ? Math.round((((Number(h.q) || 0) * (Number(h.p) || 0)) + q * pr) / nq * 100) / 100 : pr;
        h.q = nq;
      }
      if (h.q > 0) H[t] = h; else delete H[t];
    });
    save(H, 'orders');
  }

  /* ── drawing ─────────────────────────────────────────────────────────────────────────────────────────── */
  var mode = '', editing = false, root = null, openAll = false, rn = { step: '' };
  function host() {
    if (root && D.body.contains(root)) return root;
    var c = D.querySelector('#state-dashboard .container');
    if (!c) return null;
    root = D.createElement('div');
    root.id = 's2-root';
    root.innerHTML = '<section class="s2-card s2-say" id="s2-say" aria-live="polite"></section>' +
      '<section class="s2-card s2-head" id="s2-head" aria-label="Your amount"></section>' +
      '<section class="s2-card" id="s2-rebal" aria-labelledby="s2-rebal-h"></section>' +
      '<section class="s2-card" id="s2-hold" aria-labelledby="s2-hold-h"></section>' +
      '<section class="s2-card" id="s2-mkt" aria-labelledby="s2-mkt-h"></section>';
    var hero = c.querySelector('.dash-hero');
    if (hero && hero.nextSibling) c.insertBefore(root, hero.nextSibling); else c.appendChild(root);
    var sn = D.getElementById('split-notice'); if (sn) c.insertBefore(sn, root);   // v1.3.7: drawn first on a slow load, it had stayed at the foot of the page
    root.addEventListener('click', onClick);
    root.addEventListener('submit', function (e) { e.preventDefault(); onSubmit(e.target); });
    return root;
  }
  function stockLink(t, name, y) {
    var nse = /\.NS$/i.test(y || '') || !y;
    // v1.4.3: every MultiAsset holding is a fund, the one to sell too (Bharat Bond, off the list, linked to "Stock not found")
    var etf = /multiasset/i.test(strat()) || stocks().some(function (s) { return String(s.ticker).toUpperCase() === t && s.industry === 'ETF'; });
    var label = '<span class="s2-nm">' + esc(name) + '</span><span class="s2-tk">' + esc(t) + '</span>';
    if (!nse || etf || demo()) return '<span class="s2-co">' + label + '</span>';
    return '<a class="s2-co" href="/screener/company.html?symbol=' + encodeURIComponent(t) + '" target="_blank" rel="noopener" ' +
      'aria-label="' + esc(name) + ' (' + esc(t) + ') in the stock screener, in a new tab">' + label + '</a>';
  }
  /* v1.3.5: the day a price move belongs to. "today" only once the NSE has opened on a trading day; before that, and on a
     weekend or a holiday, the last session by name. */
  function lastSes() {
    var n; try { n = new Date(new Date().toLocaleString('en-US', { timeZone: 'Asia/Kolkata' })); } catch (e) { return 'today'; }
    if (isNaN(n)) return 'today';
    var off = function (d) { return d.getDay() === 0 || d.getDay() === 6 || !!call('_nseHolidayOn', d); }, i = 0;
    if (!off(n) && n.getHours() * 60 + n.getMinutes() >= 555) return 'today';
    do { n.setDate(n.getDate() - 1); } while (off(n) && ++i < 12);
    return 'on ' + ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][n.getDay()] + ' ' + n.getDate() + ' ' + MON[n.getMonth()];
  }
  /* v1.4.6: what the holdings are worth, on the day their prices are from: "it's worth ₹… today" on a holiday was the last session's */
  function worthOn(v, cap) { var d = lastSes(), t = d === 'today'; return (cap ? 'It' : 'it') + (t ? '’s' : ' was') + ' worth <b>' + inr(v) + '</b> ' + d; }
  function headHTML() {
    var H = holdings(), keys = Object.keys(H), cap = amount(), dn = isDone() && !demo(), pp = isPaper();
    var amt = editing === 'amount' && !dn
      ? '<form class="s2-amt-f" data-f="amount"><label for="s2-amt-in">Amount you are investing</label><span class="s2-amt-box"><span aria-hidden="true">₹</span>' +
        '<input id="s2-amt-in" inputmode="numeric" autocomplete="off" value="' + (cap ? Number(cap).toLocaleString('en-IN') : '') + '"></span>' +
        '<button type="submit" class="s2-btn s2-pri">Save</button><button type="button" class="s2-btn" data-a="cancel">Cancel</button></form>'
      : '<p class="s2-amt">' + (pp ? 'Watching' : 'Investing') + ' <b>' + (cap ? inr(cap) : 'no amount yet') + '</b>' + (pp ? ' on paper' : '') + (dn ? '' : ' <button type="button" class="s2-lnk" data-a="amount">Change</button>') + '</p>';
    var pl = '';
    if (keys.length && (!demo() || calm()) && !paperDue()) {
      // v1.1.0 device QA: every line counts from what the shares cost (the table's "Total invested" / "Put in, on paper"),
      // and says so in rupees. Whole shares leave some of the amount unspent, so "Watching ₹15,00,000" over "₹15,41,618 ·
      // +₹44,898" did not add up, and on the 1st the same money read "your ₹15,00,000 is now ₹15,44,898".
      // v1.4.4: with the day's move on the line, the move carries the date and the value has none (it read "₹15,26,858 today · +0.40% today")
      var w = worth(H), mv = dn && w.d != null, day = mv ? '' : view() === 'bad' && W._sampleView ? ' on ' + dm(W._sampleView.to) : w.live ? ' ' + lastSes() : ' at the prices ' + (pp ? 'on the list' : 'you paid');
      // v1.3.7: each part wraps whole and .s2-seps draws the dots, so on a phone no line starts with one
      pl = '<p class="s2-pl s2-seps">' + [(pp ? 'On paper' : 'Your holdings') + ': <b>' + inr(w.val) + '</b>' + day,
        mv ? '<span class="' + (w.d < 0 ? 's2-neg' : 's2-pos') + '">' + pct(w.d) + '</span> ' + lastSes() : '',
        w.live && w.cost > 0 ? gain(w.g, w.pc) + ' on the ' + inr(w.cost) + (pp ? ' put in' : ' you paid') : ''].filter(Boolean).map(function (x) { return '<span>' + x + '</span>'; }).join(' ') + '</p>';
    }
    return amt + pl;
  }
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  function dm(iso, yr) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || '')); return m ? Number(m[3]) + ' ' + MON[m[2] - 1] + (yr ? ' ' + m[1] : '') : ''; }
  function wd(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(String(iso || '')); if (!m) return ''; var d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3])); return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()] + ' ' + Number(m[3]) + ' ' + MON[m[2] - 1]; }
  function fig(k) { var n = D.querySelector('#mfrisk [data-k="' + sbook() + ':' + k + '"]'); return n ? n.textContent.trim().replace('-', '−') : ''; }
  function sname(k) { return { sm: 'SmallMicro 500', lm: 'LargeMidcap 250', ma: 'MultiAsset' }[k || sbook()] || ''; }

  /* ── v1.1.0: the card at the top. In the sample, what this day asks of you; for a member, a question only they can
     answer: the new month's renewal, or whether a paper month becomes a real one. Empty the rest of the time. ── */
  function sayHTML() {
    var v = view();
    if (v === 'day') return '<h2 class="s2-big">That’s the month.</h2><p class="s2-lead">Nothing to do until <b>' + esc(nextList()) + '</b>.</p>';
    if (v === 'bad') {
      var w = worth(holdings()), lb = (W._sampleView || {}).label || 'A bad month', dd = fig('max_dd'), uw = fig('uw');
      return '<h2 class="s2-big">' + esc(lb) + ': ' + (w.pc < 0 ? 'down ' : 'up ') + Math.abs(w.pc).toFixed(1) + '%.</h2><p class="s2-lead">Still nothing to do until the 1st.</p>' +
        '<p class="s2-note">Months like this come.' + (dd ? ' In the test, ' + sname() + '’s worst stretch was <b class="s2-nw">' + esc(dd) + '</b>' + (uw ? ', and it took ' + esc(uw) + ' months to get back' : '') + '.' : '') + '</p>';
    }
    if (v) {
      var p = plan(), n = p.all.length, ten = sbook() === 'ma' ? 'a few minutes' : 'about ten minutes';
      if (v === 'later') {
        var gone = p.sells.filter(function (o) { return o.out; }).length, came = p.buys.filter(function (o) { return !o.from; }).length, adj = n - gone - came;
        return '<h2 class="s2-big">A later month’s list.</h2><p class="s2-lead"><b>' + n + ' orders</b>: ' + (gone ? gone + ' out, ' + came + ' in' + (adj ? ', and ' + adj + ' small adjustment' + (adj === 1 ? '' : 's') : '') : 'small adjustments to what you hold') + '. ' + ten.charAt(0).toUpperCase() + ten.slice(1) + '.</p>' +
          '<p class="s2-note">After month one you place only what changed. <button type="button" class="s2-in-l" data-a="day-first">Back to month one</button></p>';
      }
      return '<h2 class="s2-big">The list is out.</h2><p class="s2-lead"><b>' + n + ' orders</b>, ' + ten + '. Then nothing until the next 1st.</p>' +
        '<p class="s2-note">This is month one, when everything is a buy. <button type="button" class="s2-in-l" data-a="day-later">See a later month</button></p>';
    }
    if (lost) return '<h2 class="s2-big">We couldn’t load what you have saved.</h2><p class="s2-lead">So this page shows no holdings, and not your own amount. If you have placed orders before, please don’t place the ones below.</p>' +
      '<div class="s2-act"><button type="button" class="s2-btn s2-pri" data-a="reload">Try again</button></div>';      // v1.4.9
    if (W._mfRenew) { if (!rn.seen) { rn.seen = 1; track('renew_view', String(W._mfRenew.months || 1)); } return renewHTML(W._mfRenew); }
    var pd = paperDue();
    if (pd) {
      var x = worth(holdings()), mo = listMonth();
      return '<h2 class="s2-big">' + (mo ? mo + '’s list is out.' : 'The new list is out.') + '</h2>' +
        (x.live ? '<p class="s2-lead">On paper, you put in ' + inr(x.cost) + '. ' + worthOn(x.val, 1) + ' (' + pct(x.pc) + ').</p>' : '') +
        '<p class="s2-p">Want to place this one for real?</p>' +
        '<div class="s2-act s2-two"><button type="button" class="s2-btn s2-pri" data-a="real">Place it for real</button><button type="button" class="s2-btn" data-a="paper-on">Keep watching on paper</button></div>';
    }
    return '';
  }
  function orderRows(list, withSide) {
    return list.map(function (o) {
      return '<tr data-t="' + esc(o.ticker) + '"' + (o.side === 'BUY' && !o.from ? ' data-new="1"' : '') + '><td>' + stockLink(o.ticker, o.name, o.y) + '</td>' +
        '<td class="s2-num s2-c2" data-l="Shares">' + (demo() && !o.from ? '' : nq(o.from) + ' <span aria-hidden="true">→</span><span class="s2-sr"> to </span> ') + nq(o.to) + '</td>' +
        '<td class="s2-c1"><span class="s2-side ' + (o.side === 'SELL' ? 's2-sell' : 's2-buy') + '">' + (o.side === 'SELL' ? 'Sell' : 'Buy') + ' ' + nq(o.qty) + '</span></td>' +
        '<td class="s2-num s2-c2" data-l="Price">' + (o.price > 0 ? price(o.price) : '—') + '</td></tr>';
    }).join('');
  }
  function brokerSelect() {
    var B = (typeof BROKERS !== 'undefined' && BROKERS) || { kite: { name: 'Kite' } }, cur = broker();
    return '<label class="s2-brk"><span>Broker</span><select data-a="broker">' + Object.keys(B).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(B[k].name) + '</option>';
    }).join('') + '</select></label>';
  }
  /* v1.3.5: at a portfolio's minimum, a few names cost more for one share than their part of the amount. They used to be
     counted as "already at the model's quantity" (0 and 0), which said the opposite of what happened. */
  function cantHTML(p) {
    var c = p.cant || []; if (!c.length) return '';
    var nm = c.map(function (o) { return esc(String(o.name).replace(/\s+(Ltd\.?|Limited)$/, '')); }), l = nm.length > 4 ? nm.slice(0, 3).join(', ') + ' and ' + (nm.length - 3) + ' more' : nm.length > 1 ? nm.slice(0, -1).join(', ') + ' and ' + nm[nm.length - 1] : nm[0];
    return '<p class="s2-note">Not bought at ' + inr(amount()) + ': ' + l + '. One share costs more than ' + (c.length === 1 ? 'its' : 'each one’s') + ' part of the amount, so that money stays in cash until you add more.</p>';
  }
  function rebalHTML() {
    var p = plan(), sub = W._currentSub || {}, n = p.all.length;
    var when = '';
    try { var d = call('parseRebalanceDate', sub); if (d && !isNaN(d.getTime())) when = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).replace(/\bSept\b/, 'Sep'); } catch (e) {}
    var h = '<div class="s2-top"><h2 id="s2-rebal-h">Rebalance</h2><span class="s2-sub">' + (demo() ? 'Sample list' : when ? 'Model list of ' + esc(when) : 'The model’s list') + ' · ' + unit(stocks().length) + '</span></div>';
    if (!stocks().length) return h + '<p class="s2-p">The model’s list is loading…</p>';
    var pend = getPending();
    if (calm() || paperDue()) return '';       // the sample's calm days have nothing to place; a paper month asks its question first
    if (isPaper()) return paperHTML();
    if (isDone()) return doneHTML(when, n);
    if (fresh() && how() !== 'place') h = howHTML() + h;
    if (mode === 'record' && pend) return h + recordHTML(pend);
    // v1.4.1: an amount too small for one share of anything is not "your holdings match the model"
    if (!n && (p.cant || []).length && !Object.keys(holdings()).length) return h + '<p class="s2-done">Nothing to place yet.</p>' + cantHTML(p);
    if (!n) return h + '<p class="s2-done">Your holdings match the model. Nothing to place until the next list.</p>' + cantHTML(p) + tickHTML(true);
    var batch = nextBatch(p), side = batch[0].side, more = (side === 'SELL' ? p.sells : p.buys).length > batch.length;
    var what = cashHTML(p);
    if (!demo() && ret('EASE')) {               // v1.2.0 — D13: the month in one line, before the orders
      var nOut = p.sells.filter(function (o) { return o.out || o.to === 0; }).length, nIn = p.buys.filter(function (o) { return !o.from; }).length, nRe = n - nOut - nIn;
      h += '<p class="s2-p s2-sum"><b>' + ([nOut ? nOut + ' out' : '', nIn ? nIn + ' in' : '', nRe ? nRe + ' resized' : ''].filter(Boolean).join(', ') || n + ' resized') + '.</b> ' + minutes(n).replace(/^a/, 'A') + '.' + '</p>';
    }
    if (!demo() && ret('ADD') && !fresh() && !isPaper() && amount() > 0) h += addHTML();   // v1.2.0 — D7
    h += '<p class="s2-p"><b>' + n + ' order' + (n === 1 ? '' : 's') + '</b>' +
      (p.sells.length ? ' · ' + p.sells.length + ' to sell' : '') + (p.buys.length ? ' · ' + p.buys.length + ' to buy' : '') +
      (p.onTarget ? ' · ' + p.onTarget + ' already at the model’s quantity' : '') +
      '. The model’s quantity for ' + inr(amount()) + ', at the model’s price.</p>' + cantHTML(p);
    // the sample only: the first five orders, then "Show all 15" (CSS: mfc-simple.css)
    var fold = demo() && !openAll && n > 6, seen = 0;
    function grp(list, title) {
      if (!list.length) return '';
      var rows = orderRows(list).replace(/<tr data-t=/g, function () { seen++; return fold && seen > 5 ? '<tr class="s2-fx" data-t=' : '<tr data-t='; });
      return '<tr class="s2-grp' + (fold && seen - list.length >= 5 ? ' s2-fx' : '') + '"><th scope="rowgroup" colspan="4">' + title + '</th></tr>' + rows;
    }
    h += '<div class="s2-tw' + (fold ? ' s2-fold' : '') + '" id="s2-orders"><table class="s2-t s2-tl"><thead><tr><th scope="col">' + (isMA() ? 'ETF' : 'Stock') + '</th><th scope="col" class="s2-num">' + (view() === 'first' ? 'Shares' : 'You hold → model') + '</th><th scope="col">Order</th><th scope="col" class="s2-num">Price</th></tr></thead><tbody>' +
      grp(p.sells, 'Sell') + grp(p.buys, 'Buy' + (p.sells.length ? ', once the sales have gone through' : '')) +
      '</tbody></table></div>' +
      (fold ? '<button type="button" class="s2-btn s2-unfold" data-a="unfold" aria-controls="s2-orders" aria-expanded="false">Show all ' + n + ' orders <span aria-hidden="true">▾</span></button>' : '') +
      (demo() ? '<p class="s2-note">' + (sbook() === 'ma' ? 'MultiAsset’s ETFs at real prices, with sample weights.' : 'Well-known companies at real prices. Not our list.') + '</p>' : '');
    var label = (side === 'SELL' ? 'Sell ' : 'Buy ') + (more ? batch.length + ' of ' + (side === 'SELL' ? p.sells.length : p.buys.length) : unit(batch.length));
    h += '<div class="s2-act">' + brokerSelect() +
      (isKite() ? '<button type="button" class="s2-btn s2-pri" data-a="send">' + label + ' on Kite</button>'
                : '<button type="button" class="s2-btn s2-pri" data-a="list">' + label + ': show the list</button>') +
      (pend ? '<button type="button" class="s2-btn" data-a="record">Record what went through</button>' : '') + '</div>';
    if (more) what[0] += (what[0] ? ' ' : '') + 'Kite takes ten orders at a time.';
    if (what[0]) h += '<p class="s2-note">' + what[0] + what[1] + '</p>';
    if (mode === 'list' && pend) {
      var lines = pend.o.map(function (o) { return (o.side === 'SELL' ? 'SELL ' : 'BUY ') + o.t + ' ' + o.q; });
      h += '<div class="s2-list"><p class="s2-p">Place these on your broker’s order screen (NSE, delivery/CNC, market price), then record what went through.</p>' +
        '<ol>' + lines.map(function (l) { return '<li><code>' + esc(l) + '</code></li>'; }).join('') + '</ol>' +
        '<button type="button" class="s2-btn" data-a="copy" data-copy="' + esc(lines.join('\n')) + '">Copy the list</button></div>';
    }
    if (mode === 'sent' && pend) {
      h += '<p class="s2-note s2-sent">Sent to Kite. Once you have confirmed there, tap <b>Record what went through</b>.</p>';
    }
    if (demo()) h += '<p class="s2-note s2-tickline">Tick “Rebalance done” to see the rest of the month.</p>';
    h += tickHTML(false);
    if (fresh() && how() === 'place') h += '<p class="s2-note">Not ready to put money in? <button type="button" class="s2-in-l" data-a="paper">Watch this month on paper</button></p>';
    return h;
  }
  /* v1.4.5 — WHERE THE MONEY FOR THE BUYS COMES FROM. "Sales first: their money pays for the buys" was printed whatever the two came to: with
     far less held than the amount typed, one small sale stood over buys many times its size, and a buy without the cash behind it is
     refused by the broker. Within 1% the sales do pay for them. Prices move before the orders do, so each figure is "about".
     Returns the words, and the link that ends the line. */
  function cashHTML(p) {
    var val = function (L) { return Math.round(L.reduce(function (a, o) { return a + o.qty * (Number(o.price) || 0); }, 0)); }, buy = val(p.buys), sell = val(p.sells), more = buy - sell;
    var how = demo() ? '' : ' <a class="s2-more" href="/learn/first-demat/#money" target="_blank" rel="noopener">How to add funds</a>', nw = function (v) { return '<span class="s2-nw">' + inr(v) + '</span>'; };
    if (!p.buys.length) return ['', ''];
    if (p.sells.length) return p.sells.some(function (o) { return !(Number(o.price) > 0); }) ? ['Sales first: their money goes towards the buys.', '']
      : more > buy * 0.01 ? ['Sales first. They bring in about ' + nw(sell) + ' and the buys take about ' + nw(buy) + ', so <b>add about ' + nw(more) + ' to your trading account</b> before the buys.', how]
      : ['Sales first: their money pays for the buys.', ''];
    if (demo()) return ['', ''];
    var sold = led().some(function (r) { return r[2] === 'S' && r[6] !== 'x' && r[0] >= (call('_cycleDay', cycleId()) || istDay()); });
    return ['The buys take about <b>' + nw(buy) + '</b>. Have it in your trading account before you place them' + (sold ? ', the money from this month’s sales included.' : '.'), how];
  }
  /* v1.2.0 — D7: "Adding this month's savings?" One line on list day; it uses the amount's own Change, so the buys resize. */
  function addHTML() {
    return '<form class="s2-amt-f s2-add-f" data-f="add"><label for="s2-add-in"><b>Adding this month’s savings?</b></label><span class="s2-amt-box"><span aria-hidden="true">₹</span>' +
      '<input id="s2-add-in" inputmode="numeric" autocomplete="off" placeholder="0" aria-describedby="s2-add-h"></span><button type="submit" class="s2-btn">Add</button>' +
      '<span class="s2-sub" id="s2-add-h">The buys resize to the new amount.</span></form>';
  }
  /* v1.1.0 — W10. The two choices weigh the same, and the list is already open underneath. */
  function howHTML() {
    return '<div class="s2-how"><p class="s2-p"><b>Placing it, or watching first?</b> Watching costs nothing: this page follows the list with your ' + inr(amount()) + ' on paper, so you see it rise and fall with no money in.</p>' +
      '<div class="s2-act s2-two"><button type="button" class="s2-btn" data-a="paper">I’ll watch first</button><button type="button" class="s2-btn" data-a="place">I’m placing it</button></div></div>';
  }
  function paperHTML() {
    return '<div class="s2-top"><h2 id="s2-rebal-h">On paper</h2><span class="s2-sub">No money is in</span></div>' +
      '<p class="s2-p">You’re watching this list with ' + inr(amount()) + ', at the prices it was published at. ' + rest() + '</p>' +
      '<div class="s2-act"><button type="button" class="s2-btn" data-a="real">Place this list for real</button></div>';
  }
  /* v1.0.4 — the one control that switches the page between "doing the rebalance" and "just my portfolio" */
  function tickHTML(ready) {
    return '<label class="s2-tick' + (ready ? ' s2-tick-go' : '') + '"><input type="checkbox" data-a="done"' + (isDone() ? ' checked' : '') + '>' +
      '<span><b>Rebalance done for this month</b><span class="s2-tick-sub">' +
      (ready ? 'Tick it to keep just your portfolio and today’s market on this page.' : 'Tick it once your orders have gone through. The page then shows just your portfolio and today’s market.') +
      '</span></span></label>';
  }
  var NTH = ['', 'first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth', 'eleventh', 'twelfth'];
  function doneHTML(when, n) {
    var e = doneAll()[bookKey()] || {}, k = e.f && Array.isArray(e.l) ? e.l.length : 0, min = Math.max(1, Math.round(spent(0) / 60));
    return '<label class="s2-tick s2-tick-on"><input type="checkbox" data-a="done" checked>' +
      '<span><b id="s2-rebal-h">Done.' + (k ? ' That’s your ' + (NTH[k] || k + 'th') + ' list.' : '') + '</b> <span class="s2-until">' + rest() + '</span>' +
      '<span class="s2-tick-sub">Untick to change your amount, your holdings or the orders, then tick it again. A new month’s list unticks it by itself.' +
      (n ? ' ' + n + (n === 1 ? ' order still differs' : ' orders still differ') + ' from the model.' : '') + '</span></span></label>' +
      (k ? '<p class="s2-calm">' + k + ' list' + (k === 1 ? '' : 's') + ' placed · about ' + min + ' minute' + (min === 1 ? '' : 's') + ' on this page in total</p>' : '');
  }
  /* The next list: the 1st of the month after the list on the screen ("Fri 1 Jan"). A list comes out up to a few days
     before its month, so one dated from the 25th belongs to the month that follows. The sample goes by today. */
  function listFirst() {
    var d = null; try { d = demo() ? null : call('parseRebalanceDate', W._currentSub || {}); } catch (e) {}
    if (!d || isNaN(d.getTime())) return null;
    return new Date(d.getFullYear(), d.getMonth() + (d.getDate() >= 25 ? 1 : 0), 1);
  }
  function listMonth() { var d = listFirst(); return d ? MONTH[d.getMonth()] : ''; }
  /* v1.4.1: India's day, on any device's clock. A member in New York read December's dates for the first ten hours of a list day. */
  function istNow() { return call('mfIst', new Date()) || new Date(); }
  /* v1.4.1: the 1st has come and the new month's list is not on this page yet (it can be some hours late). "Nothing to do until
     Mon 1 Feb" then skipped a whole list. A one-month plan stays on its own list, so it waits for none. */
  function listDue() {
    var f = listFirst(), n = istNow();
    return f && !call('_subIsPinned', W._currentSub || {}) && new Date(f.getFullYear(), f.getMonth() + 1, 1) <= n ? MONTH[n.getMonth()] : '';
  }
  function until() { var m = listDue(); return m ? m + '’s list is out' : nextList(); }
  /* v1.4.7: a one-month plan stays on the list it bought. Once the next month has begun there is nothing more to do on this one, and
     the card above it says what is out: "Nothing to do until Mon 1 Feb" stood under "January’s list is out". */
  function listOver() {
    var f = listFirst(), d = f ? new Date(f.getFullYear(), f.getMonth() + 1, 1) : null;
    return d && call('_subIsPinned', W._currentSub || {}) && d <= istNow() ? MONTH[d.getMonth()] : '';
  }
  function rest() { return listOver() ? 'Nothing more to do on this list.' : 'Nothing to do until <b>' + esc(until()) + '</b>.'; }
  // v1.4.1: on the 1st itself, or after it, a list that isn't out yet "is due any time now"
  function comes(mo, iso, fmt) {
    var n = istNow(), t = n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2) + '-' + ('0' + n.getDate()).slice(-2);
    return mo + (/^\d{4}-\d\d-\d\d/.test(String(iso || '')) && String(iso).slice(0, 10) <= t ? '’s list is due any time now.' : '’s list comes out on ' + esc(fmt(iso)) + '.');
  }
  function nextList() {
    var n = istNow(), f = listFirst(), d = f ? new Date(f.getFullYear(), f.getMonth() + 1, 1) : null;
    if (!d || d <= n) d = new Date(n.getFullYear(), n.getMonth() + 1, 1);
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' ' + MON[d.getMonth()];
  }
  /* ── v1.1.0: W15, the renewal. Drawn on the dashboard once the next list is out, and on the "ended" page after. ── */
  /* v1.2.0 — P1–P7 (RET_RENEW). The member's month in facts (or their whole term), what changes, one default button,
     the longer plans in rupees under it, a free month from an invite, and a quiet
     "Not now" (a month off, MultiAsset, LargeMidcap where the flat fee costs more) beside "Stop here", one tap away.
     After "I've paid": the times the owner checks payments by hand (Q4, P3). Off: the v1.1.0 card, renewOld().
     v1.4.1: r.first is false once they have paid for a month: only a first paid month is refundable, so the line goes. */
  /* v1.3.8 — a member can have their own price (₹0 included) and any length from a day's look to 12 months, set by the owner in
     admin.html. r.price and r.plans are already theirs, r.months is what they had, and r.own says how the price is theirs. */
  function planNear(m) { m = m == null ? 1 : Number(m); return !(m > 1) ? 1 : m <= 4 ? 3 : m <= 8 ? 6 : 12; }      // the plan offered first: the one nearest what they had
  // v1.4.7: from the 26th the card is up before the list is, and it still said "It opens here as soon as the payment is in"
  function askedHTML(r, m, mo, back) {
    return Number(r.price) > 0
      ? '<p class="s2-lead">You’ve asked for it on WhatsApp. ' + (r.out === false ? 'It’s booked as soon as the payment is in, and it opens the day the list is out. The link comes by e\u2011mail.' : 'It opens as soon as the payment is in, and the link comes by e\u2011mail.') + '</p><div class="s2-act"><a class="s2-btn" target="_blank" rel="noopener" href="' + esc(renewWa(r, m)) + '">Open WhatsApp again</a></div>' + back
      : '<p class="s2-lead">You’ve asked for it, and there’s nothing to pay. I’ll open ' + mo + '’s list and e\u2011mail you. Sagar</p>' + back;
  }
  // v1.4.7: booked in Admin and waiting for its list. The card asked them to book, and pay for, what they had paid for already.
  function bookedLine(r) {
    var b = r.booked || {}, n = Number(b.months) || 1;
    return '<p class="s2-lead">You’re booked for ' + (n > 1 ? n + ' months from ' : '') + esc(b.month || r.month || 'the next month') + '’s list' + (b.paid ? ', and your payment is in' : '') + '. It opens by itself, and I’ll e\u2011mail you the link.' +
      (b.paid ? '' : Number(b.fee) > 0 ? ' Your fee is ' + inr(b.fee) + '.' : ' There’s nothing to pay.') + ' Sagar</p>';
  }
  function renewHTML(r) {
    if (!ret('RENEW')) return renewOld(r);
    var mo = esc(r.month || 'The next month'), amt = amount(), H = r.expired ? {} : holdings(), w = worth(H), a = String(r.answered || ''), pp = !!paper();
    var had = r.months == null ? 1 : Number(r.months), mine = planNear(had), P = r.plans || {}, free = !(Number(r.price) > 0);
    function pm(m) { return (P[m] && Number(P[m].price)) || (m === 1 ? Number(r.price) : 0); }
    function fee(m) { return free ? 'free' : inr(pm(m)); }
    function span(m) { return m === 12 ? 'a year' : m === 1 ? 'one month' : m + ' months'; }
    var ends = r.ends ? new Date(r.ends) : null, until = ends && !isNaN(ends) ? ends.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).replace(',', '').replace(/\bSept\b/, 'Sep') : '';
    var book = String(r.strategy || strat() || '').replace(/^MindForge /, '').replace(/\u00a0/g, ' ');
    var h = '<h2 class="s2-big">' + (had > 1 && !r.expired && until ? 'Your ' + (had === 12 ? 'year' : had + ' months') + ' with ' + esc(book).replace(/ (?=\d)/g, '&nbsp;') + (had === 12 ? ' ends on ' : ' end on ') + esc(until) + '.' :
      r.out === false ? comes(mo, r.date, wd) : mo + '’s list is out.') + '</h2>';
    if (a === 'booked') return h + bookedLine(r);
    if (a === 'paid') return h + '<p class="s2-lead">' + paidLine(r) + '</p>' + back('Not paid yet?');
    if (a === 'credit') return h + '<p class="s2-lead">Your free month from an invite is booked. I’ll open ' + mo + '’s list and e\u2011mail you. Sagar</p>' + back();
    if (a === 'ask') return h + askedHTML(r, rn.m || mine, mo, back());
    var till = !r.expired && until ? ' Your own list stays open until ' + esc(until) + '.' : '';      // v1.4.7: "Your holdings page stays open", and there is no such page once a plan has ended
    if (a === 'off') return h + '<p class="s2-lead">You’re taking ' + mo + ' off.' + till + ' Your amount and holdings are kept for when you’re back: any 1st, in one tap.</p>' + back('Changed your mind?');
    if (a === 'stop') return h + '<p class="s2-lead">Done. There’s nothing more to pay.' + till + ' We’ll send one note in 30 days about what changed in your names, then nothing.</p>' + kit(r) + back('Changed your mind?');
    if (a === 'free') return h + '<p class="s2-lead">You’ve moved to MultiAsset. It’s free, and open.</p><div class="s2-act"><button type="button" class="s2-btn s2-pri" data-a="rn-open">Open MultiAsset</button></div>' + back();
    if (rn.step === 'pay' && r.pay) {
      var m = rn.m || mine, pay = inr(pm(m));
      var upi = 'upi://pay?pa=' + encodeURIComponent(r.pay.upi) + '&pn=' + encodeURIComponent(r.pay.name) + '&am=' + Number(pm(m)).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent('MindForge ' + (r.month || '') + ' list' + (m > 1 ? ', ' + m + ' months' : ''));
      var qr = !touch() && typeof W.mfcQR === 'function' ? W.mfcQR(upi) : '';
      return h + '<p class="s2-lead">Pay ' + pay + (m > 1 ? ' for ' + span(m) : '') + ', once. Nothing is saved, and nothing repeats.</p>' +
        '<div class="s2-act"><a class="s2-btn s2-pri s2-upi" href="' + esc(upi) + '">Pay ' + pay + ' by UPI</a></div>' +
        (qr ? '<figure class="s2-qr">' + qr + '<figcaption>On a laptop? Scan this with any UPI app on your phone.</figcaption></figure>' : '') +
        '<p class="s2-note">Or send it to <b>' + esc(r.pay.upi) + '</b> (' + esc(r.pay.name) + ') from any UPI app. <button type="button" class="s2-in-l" data-a="copy" data-copy="' + esc(r.pay.upi) + '">Copy</button></p>' +
        '<form class="s2-amt-f s2-paid" data-f="paid"><label for="s2-ref">Last 4 digits of the payment’s reference <span class="s2-sub">(optional, so Sagar can match it quickly)</span></label><span class="s2-amt-box"><input id="s2-ref" inputmode="numeric" maxlength="4" autocomplete="off"></span><button type="submit" class="s2-btn">I’ve paid</button></form>' + back();
    }
    var li = [], e = doneAll()[bookKey()] || {}, k = e.f && Array.isArray(e.l) ? e.l.length : 0, min = Math.round(spent(0) / 60);
    var pi = MONTH.indexOf(String(r.month || '')), head = had > 1 ? 'Your ' + (had === 12 ? 'year' : had + ' months') : pi >= 0 ? 'Your ' + MONTH[(pi + 11) % 12] : 'Your month';
    if (w.live && Object.keys(H).length) li.push((pp ? 'On paper, you' : 'You') + ' put in ' + inr(w.cost) + '; ' + worthOn(w.val) + ' (' + pct(w.pc) + ').');
    if (!r.expired && (k || pp) && min >= 1) li.push(k ? '<b>' + k + ' list' + (k === 1 ? '' : 's') + '</b>, about ' + min + ' minute' + (min === 1 ? '' : 's') + ' in all.' : 'About ' + min + ' minute' + (min === 1 ? '' : 's') + ' on this page.');
    var facts = li.length;                       // v1.4.7: with only the fee to say (nothing placed, nothing on paper) there is no month to head
    var each = pm(mine) / mine;                  // v1.3.8: a month of the plan on the button, so the two figures agree
    if (amt > 0 && each > 0) li.push(inr(each) + (mine > 1 ? ' a month' : '') + ' is <b>' + (each / amt * 100).toFixed(each / amt < 0.0005 ? 3 : 2) + '%</b> of your ' + inr(amt) + '.');
    var gl = W.mfcRet && typeof W.mfcRet.goalLine === 'function' ? W.mfcRet.goalLine() : '';
    if (gl) li.push(gl);
    var next = r.changed != null && r.of ? (r.changed ? '<b>' + r.changed + ' of your ' + r.of + ' names ' + (r.changed === 1 ? 'changes' : 'change') + ' in ' + mo + '.</b> Without the list you won’t know which.' : 'None of your ' + r.of + ' names change in ' + mo + '.') :
      r.out === false ? mo + '’s list opens the moment it’s out.' : '';
    var go = '<div class="s2-act"><button type="button" class="s2-btn s2-pri" data-a="rn-go" data-m="' + mine + '">' + (r.out === false || mine > 1 ? 'Book ' : 'Continue: ') +
      (mine > 1 ? (mine === 12 ? 'another year' : (mine === had ? 'another ' : '') + mine + ' months') + ' from ' + mo + '’s list' : mo + '’s list') + ', ' + fee(mine) + '</button></div>' +
      (r.own && !free ? '<p class="s2-note s2-own">Your own price' + (/off$/.test(r.own) ? ', ' + esc(r.own) : '') + '.</p>' : '');
    var longer = [1, 3, 6, 12].filter(function (x) { return x !== mine && pm(x) > 0; }).map(function (x) {
      var s = P[x] && Number(P[x].save);
      return '<button type="button" class="s2-in-l" data-a="rn-go" data-m="' + x + '">' + span(x) + ' ' + inr(pm(x)) + (s > 0 ? ' (save ' + inr(s) + ')' : '') + '</button>';
    });
    var smLow = r.book === 'sm' && amt > 0 && pm(1) > 699 && pm(1) > amt * 0.0094 / 12 * 1.1;   // where what they pay a month passes a 0.94% fund by more than a tenth
    var not = rn.not
      ? '<div class="s2-three s2-not" id="s2-not"><button type="button" class="s2-btn" data-a="rn-off">Take a month off<small>Your holdings are kept</small></button>' +
        '<button type="button" class="s2-btn" data-a="rn-free">Move to MultiAsset<small>Free</small></button>' +
        (smLow ? '<button type="button" class="s2-btn" data-a="rn-lm">Switch to LargeMidcap<small>₹699: fits ' + inr(amt) + ' better</small></button>' : '') + '</div>'
      : '';
    return h + (li.length ? (facts || gl ? '<p class="s2-p s2-rh"><b>' + esc(head) + '</b></p>' : '') + '<ul class="s2-facts"><li>' + li.join('</li><li>') + '</li></ul>' : '') +
      (next ? '<p class="s2-lead">' + next + '</p>' : '') + go +
      (longer.length ? '<p class="s2-note s2-ahead s2-seps"><span>' + (mine === 1 ? 'Or pay ahead: ' : 'Or: ') + longer.join('</span><span>') + '</span></p>' : '') +
      (Number(r.credit) > 0 ? '<p class="s2-note s2-credit">You have <b>a free month</b> from an invite. <button type="button" class="s2-in-l" data-a="rn-credit">Use it for ' + mo + '</button></p>' : '') +
      '<p class="s2-note s2-quiet"><button type="button" class="s2-in-l" data-a="rn-not" aria-expanded="' + (rn.not ? 'true" aria-controls="s2-not' : 'false') + '">Not now ›</button> · <button type="button" class="s2-in-l" data-a="rn-stop">Stop here</button></p>' + not +
      '<p class="s2-note">' + (r.expired ? 'Your shares stay in your own account, whichever you choose.' : 'Your own list stays open below' + (until ? ' until ' + esc(until) : '') + '.') +
      (free || r.first === false ? '' : ' Your first paid month is <a href="/terms.html#refunds">refundable for ' + (r.refund_days || 7) + ' days</a>.') + '</p>';
    function back(q) { return '<p class="s2-note">' + (q ? q + ' ' : '') + '<button type="button" class="s2-in-l" data-a="rn-back">Choose again</button></p>'; }
  }
  function touch() { try { return W.matchMedia('(pointer: coarse)').matches; } catch (e) { return false; } }
  function kit(r) {
    var n = Object.keys(holdings()).length, on = paper() || !demo() && paperAll()[String(r.strategy || '').replace(/\u00a0/g, ' ').trim()];
    // v1.4.8: a member who only watched the list was told how to handle "the 15 stocks you hold"
    if (on && on.on) return '<p class="s2-note s2-kit"><b>You followed it on paper, so there’s nothing to sell.</b></p>';
    return '<p class="s2-note s2-kit"><b>' + (n > 1 ? 'The ' + n + ' stocks you hold are yours.' : 'Any shares you hold are yours.') + '</b> Three calm ways to handle them: keep them and look again in six months; move to the free MultiAsset from the next 1st; or sell over two months to spread the tax.</p>';
  }
  /* P3: the owner checks each payment by hand at fixed times (Script Property PAY_CHECK_TIMES, "9 am, 1 pm, 8 pm") */
  function paidLine(r) {
    var t = (r.pay_times || []).map(function (s) {
      var m = /^(\d{1,2})(?::(\d\d))?\s*(am|pm)$/i.exec(String(s).trim());
      return m ? { h: Number(m[1]) % 12 + (/pm/i.test(m[3]) ? 12 : 0) + (Number(m[2]) || 0) / 60, s: String(s).trim() } : null;
    }).filter(Boolean);
    if (!t.length) return r.out === false ? 'Thank you. It’s booked as soon as the payment shows up, and it opens the day the list is out. We’ll e\u2011mail you the link.' : 'Thank you. It opens as soon as the payment shows up, and we’ll e\u2011mail you the link.';
    var now = new Date(Date.now() + 330 * 60000), hr = now.getUTCHours() + now.getUTCMinutes() / 60, nx = t.filter(function (x) { return x.h > hr; })[0];
    var s = t.map(function (x) { return x.s; }), times = s.length > 1 ? s.slice(0, -1).join(', ') + ' and ' + s[s.length - 1] : s[0];
    return 'Thank you. I check payments by hand at ' + esc(times) + '. Yours ' + (r.out === false ? 'is booked by ' : 'opens by ') + esc(nx ? nx.s + ' today' : t[0].s + ' tomorrow') + (r.out === false ? ', and it opens the day the list is out. You’ll get an e\u2011mail each time. Sagar' : ', and you’ll get an e\u2011mail. Sagar');
  }
  function renewOld(r) {
    var mo = esc(r.month || 'The next month'), amt = amount(), H = r.expired ? {} : holdings(), w = worth(H), a = String(r.answered || ''), li = [], pp = !!paper();
    var free = !(Number(r.price) > 0), fee = free ? 'Free' : inr(r.price), ends = r.ends ? new Date(r.ends) : null, until = ends && !isNaN(ends) ? ends.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).replace(',', '').replace(/\bSept\b/, 'Sep') : '';
    var h = '<h2 class="s2-big">' + (r.out === false ? comes(mo, r.date, dm) : mo + '’s list is out.') + '</h2>';
    if (a === 'booked') return h + bookedLine(r);
    if (a === 'paid') return h + '<p class="s2-lead">' + paidLine(r) + '</p>' + back('Not paid yet?');
    if (a === 'ask') return h + askedHTML(r, 1, mo, back());
    if (a === 'stop') return h + '<p class="s2-lead">You’ve stopped here, and that’s fine. Your shares stay in your own account' + (until && !r.expired ? ', and your list stays open until ' + esc(until) : '') + '. We won’t ask again.</p>' + back('Changed your mind?');
    if (a === 'free') return h + '<p class="s2-lead">You’ve moved to MultiAsset. It’s free, and open.</p><div class="s2-act"><button type="button" class="s2-btn s2-pri" data-a="rn-open">Open MultiAsset</button></div>' + back();
    if (rn.step === 'pay' && r.pay) {
      var upi = 'upi://pay?pa=' + encodeURIComponent(r.pay.upi) + '&pn=' + encodeURIComponent(r.pay.name) + '&am=' + Number(r.price).toFixed(2) + '&cu=INR&tn=' + encodeURIComponent('MindForge ' + (r.month || '') + ' list');
      return h + '<p class="s2-lead">Pay ' + fee + ' once. Nothing is saved, and nothing repeats.</p>' +
        '<div class="s2-act"><a class="s2-btn s2-pri s2-upi" href="' + esc(upi) + '">Pay ' + fee + ' by UPI</a></div>' +
        '<p class="s2-note">Or send it to <b>' + esc(r.pay.upi) + '</b> (' + esc(r.pay.name) + ') from any UPI app. <button type="button" class="s2-in-l" data-a="copy" data-copy="' + esc(r.pay.upi) + '">Copy</button></p>' +
        '<form class="s2-amt-f s2-paid" data-f="paid"><label for="s2-ref">Last 4 digits of the payment’s reference <span class="s2-sub">(optional)</span></label><span class="s2-amt-box"><input id="s2-ref" inputmode="numeric" maxlength="4" autocomplete="off"></span><button type="submit" class="s2-btn">I’ve paid</button></form>' + back();
    }
    if (w.live && Object.keys(H).length) li.push((pp ? 'On paper, you' : 'You') + ' put in ' + inr(w.cost) + '. ' + worthOn(w.val, 1) + ' (' + pct(w.pc) + ').');
    if (r.changed != null && r.of) li.push(r.changed ? '<b>' + r.changed + ' of your ' + r.of + '</b> names changed. ' + r.stayed + ' stay.' : 'None of your ' + r.of + ' names changed.');
    var e = doneAll()[bookKey()] || {}, min = Math.round(spent(0) / 60);
    if (!r.expired && (e.f || pp) && min >= 1) li.push('You spent about <b>' + min + ' minute' + (min === 1 ? '' : 's') + '</b> on this page all month.');
    if (amt > 0 && !free) li.push(fee + ' is <b>' + (r.price / amt * 100).toFixed(r.price / amt < 0.0005 ? 3 : 2) + '%</b> of your ' + inr(amt) + '.');
    return h + (li.length ? '<ul class="s2-facts"><li>' + li.join('</li><li>') + '</li></ul>' : '') +
      '<div class="s2-three"><button type="button" class="s2-btn" data-a="rn-go">' + (r.out === false ? 'Book ' : 'Open ') + mo + '’s list<small>' + fee + '</small></button>' +
      '<button type="button" class="s2-btn" data-a="rn-free">Move to MultiAsset<small>Free</small></button>' +
      '<button type="button" class="s2-btn" data-a="rn-stop">Stop here<small>Nothing to pay</small></button></div>' +
      '<p class="s2-note">' + (r.expired ? 'Your shares stay in your own account, whichever you choose.' : 'Your own list stays open below' + (until ? ' until ' + esc(until) : '') + '.') + (free || r.first === false ? '' : ' Your first paid month is <a href="/terms.html#refunds">refundable for ' + (r.refund_days || 7) + ' days</a>.') + '</p>';
    function back(q) { return '<p class="s2-note">' + (q ? q + ' ' : '') + '<button type="button" class="s2-in-l" data-a="rn-back">Choose again</button></p>'; }
  }
  // no e-mail or name in the link: the owner already has this request, with the member's details, in their own queue
  function renewWa(r, m) {
    var P = r.plans || {}, n = Number(m) || 1, pr = n > 1 && P[n] ? P[n].price : r.price, b = (r.strategy || 'MindForge').replace(/^MindForge /, '').replace(/\u00a0/g, ' ');
    return 'https://wa.me/917601032082?text=' + encodeURIComponent('Hi Sagar, I’d like ' + (n > 1 ? n + ' months of ' + b + ' from ' + (r.month || 'the next month') + '’s list' : (r.month || 'the next month') + '’s ' + b + ' list') + ' (₹' + Number(pr).toLocaleString('en-IN') + '). How do I pay?');
  }
  function renewSend(choice, ref, months) {
    var r = W._mfRenew, was = r && r.answered; if (!r) return;
    var url = W.APPS_SCRIPT_URL || (typeof APPS_SCRIPT_URL !== 'undefined' ? APPS_SCRIPT_URL : '');
    r.answered = choice === 'back' ? '' : choice; rn.step = ''; redraw();
    track('renew', choice);
    fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, keepalive: true, body: JSON.stringify({ action: 'renew', token: tok(), choice: choice, ref: ref || '', months: months || 1 }) })
      .then(function (x) { return x.json(); })
      .then(function (d) {
        if (!d || d.status !== 'ok') { var said = d && (d.error || d.message), x = new Error(said || 'no'); x.said = !!said; throw x; }
        if (choice === 'free' && d.token) { r.go = d.token; r.goName = d.strategy; redraw(); }
      })
      .catch(function (e) { r.answered = was || ''; redraw(); toast(e && e.said ? e.message : 'That did not go through. Check your connection and try again.', 1); });   // v1.3.9: never a browser's own words ("Load failed" in Safari)
  }
  function renewOpen() {                       // the same hand-over a strategy switch uses
    var r = W._mfRenew || {}, t = r.go, reg = call('readStratRegistry') || {};
    if (!t) Object.keys(reg).forEach(function (n) { if (/multiasset/i.test(n)) t = reg[n]; });
    if (!t) { location.href = 'login.html'; return; }
    call('recordStrat', r.goName || 'MindForge MultiAsset', t);
    try { sessionStorage.setItem('mfc_dash_switch', t); } catch (e) { call('writeDashToken', t); }
    location.href = 'dashboard.html';
  }
  var endBox = null;                           // the "ended" page's own copy of the card
  function redraw() { if (endBox && W._mfRenew) endBox.innerHTML = renewHTML(W._mfRenew); else render(); }
  W.mfcRenewInto = function (el, r) {
    W._mfRenew = r; endBox = el; el.hidden = false; el.innerHTML = renewHTML(r); el.addEventListener('click', onClick); el.addEventListener('submit', function (e) { e.preventDefault(); onSubmit(e.target); });
    if (W.mfcRet && typeof W.mfcRet.ended === 'function') { try { W.mfcRet.ended(el, r); } catch (e) {} }   // v1.2.0 — P5
  };
  /* v1.0.4 — Today's market: four facts and one plain line, from the files the site already publishes */
  function mktHTML() {
    if (!mkt) { getMarket(); return ''; }
    var m = mkt.m || {}, f = mkt.f || {}, ix = m.indices || {}, items = [];
    function sgn(v) { return '<span class="' + (v < 0 ? 's2-neg' : 's2-pos') + '">' + pct(v) + '</span>'; }
    function cr(v) { var n = Math.round(Number(v) || 0); return '<span class="s2-nw">' + (n < 0 ? '−' : '+') + '₹' + Math.abs(n).toLocaleString('en-IN') + ' cr</span>'; }
    /* v1.2.0 — B1. On 16 Dec this card said "At the close of 14 Dec" over an 11 Dec Nifty: the file's own date moved on,
       the index feed had not. Each figure now carries its own date when it is older than the card's, and the card is
       not drawn when nothing on it is from the card's session, or the card's session is over a week old. */
    var top = String(m.as_of || ''), fresh = 0;
    function own(d) {                          // v1.3.9: a NEWER figure carries its date too: the 22 Dec flows stood under "At the close of 21 Dec"
      d = String(d || '');
      if (!d || !top || d === top) { if (d) fresh++; return ''; }
      if (d > top) fresh++;
      return ' <span class="s2-tk s2-nw">(' + esc(wd(d)) + ')</span>';
    }
    function fiiIso(s) { var x = /^(\d{1,2})-([A-Za-z]{3})-(\d{4})$/.exec(String(s || '')); if (!x) return ''; var mi = MON.indexOf(x[2].charAt(0).toUpperCase() + x[2].slice(1, 3).toLowerCase()); return mi < 0 ? '' : x[3] + '-' + ('0' + (mi + 1)).slice(-2) + '-' + ('0' + x[1]).slice(-2); }
    if (ix.nifty50 && ix.nifty50.last) items.push(['Nifty 50' + own(ix.nifty50.as_of), Number(ix.nifty50.last).toLocaleString('en-IN', { maximumFractionDigits: 0 }) + ' ' + sgn(Number(ix.nifty50.d1) || 0)]);
    if (ix.midcap150 && ix.smallcap250) items.push(['Mid / small caps' + own(ix.midcap150.as_of < ix.smallcap250.as_of ? ix.midcap150.as_of : ix.smallcap250.as_of), sgn(Number(ix.midcap150.d1) || 0) + '&nbsp;/ ' + sgn(Number(ix.smallcap250.d1) || 0)]);
    if (f.cash && f.cash.fii && f.cash.dii) items.push(['FII / DII cash' + own(fiiIso(f.cash.date || f.data_date)), '<span class="' + (f.cash.fii.net < 0 ? 's2-neg' : 's2-pos') + '">' + cr(f.cash.fii.net) + '</span>&nbsp;/ <span class="' + (f.cash.dii.net < 0 ? 's2-neg' : 's2-pos') + '">' + cr(f.cash.dii.net) + '</span>']);
    if (m.vix && m.vix.last) items.push(['India VIX' + own(m.vix.as_of), Number(m.vix.last).toFixed(1) + (m.vix.pctile_1y != null ? ' <span class="s2-tk">(' + (m.vix.pctile_1y >= 70 ? 'nervous' : m.vix.pctile_1y <= 30 ? 'very calm' : 'normal') + ')</span>' : '')]);
    if (!items.length || !fresh) return '';
    if (top && (Date.now() - new Date(top + 'T15:30:00+05:30').getTime()) / 864e5 > 7) return '';
    var line = [];
    if (m.regime && m.regime.label) line.push('Market mood: <b>' + esc(m.regime.label) + '</b>');
    if (m.breadth && m.breadth.above200 != null) line.push(Math.round(m.breadth.above200) + '% of NSE stocks are above their 200\u2011day average');
    return '<div class="s2-top"><h2 id="s2-mkt-h">Today’s market</h2><span class="s2-sub">' + (top ? 'At the close of ' + esc(wd(top)) : '') + '</span></div>' +
      '<dl class="s2-mk">' + items.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>' +
      (line.length ? '<p class="s2-note">' + line.join(' · ') + '. Information only, not a call to trade.</p>' : '') +
      (ret('EXPLORE') && !demo() ? '<p class="s2-note s2-more">More: <a href="/fii-dii/">FII/DII activity</a> · <a href="/factor-report/">Factor Report</a></p>' : '');
  }
  function recordHTML(pend) {
    return '<form class="s2-rec" data-f="record"><p class="s2-p"><b>Record what went through.</b> Each order is filled in with what was sent. ' +
      'Change only what went through differently: set shares to 0 for an order that didn’t go through.</p>' +
      '<div class="s2-tw"><table class="s2-t" style="--n:3"><thead><tr><th scope="col">' + (isMA() ? 'ETF' : 'Stock') + '</th><th scope="col">Order</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Price per share</th></tr></thead><tbody>' +
      pend.o.map(function (o, i) {
        return '<tr><td>' + stockLink(o.t, o.n || o.t, o.y) + '</td><td data-l="Order"><span class="s2-side ' + (o.side === 'SELL' ? 's2-sell' : 's2-buy') + '">' + (o.side === 'SELL' ? 'Sold' : 'Bought') + '</span></td>' +
          '<td class="s2-num" data-l="Shares"><input class="s2-in" inputmode="numeric" name="q' + i + '" value="' + o.q + '" aria-label="Shares ' + (o.side === 'SELL' ? 'sold' : 'bought') + ', ' + esc(o.t) + '"></td>' +
          '<td class="s2-num" data-l="Price per share"><input class="s2-in s2-in-p" inputmode="decimal" name="p' + i + '" value="' + (Number(o.p) > 0 ? (Math.round(o.p * 100) / 100) : '') + '" aria-label="Price per share, ' + esc(o.t) + '"></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="s2-act"><button type="submit" class="s2-btn s2-pri" data-sent="' + (ret('EASE') ? '1' : '') + '">' + (ret('EASE') ? 'All went through as sent' : 'Save to my holdings') + '</button><button type="button" class="s2-btn" data-a="cancel">Not now</button></div></form>';
  }
  /* v1.1.0 — the sample's portfolio: the same table, first five rows, nothing to edit, its real dates underneath */
  function sampleHold() {
    var H = holdings(), v = W._sampleView || {}, keys = Object.keys(H).sort(function (a, b) { return String(H[a].n).localeCompare(String(H[b].n)); }), w = worth(H), bad = view() === 'bad', ma = sbook() === 'ma';
    var fold = !openAll && keys.length > 6, others = ['sm', 'lm', 'ma'].filter(function (k) { return k !== sbook(); });
    return '<div class="s2-top"><h2 id="s2-hold-h">Your portfolio</h2><span class="s2-sub">' + w.up + ' up · ' + w.dn + ' down since ' + esc(dm(v.from)) + '</span></div>' +
      '<div class="s2-tw' + (fold ? ' s2-fold' : '') + '" id="s2-held"><table class="s2-t s2-tl"><thead><tr><th scope="col">' + (ma ? 'ETF' : 'Stock') + '</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">You paid</th><th scope="col" class="s2-num">' + (bad ? esc(dm(v.to)) : 'Today') + '</th><th scope="col" class="s2-num">Value</th></tr></thead><tbody>' +
      keys.map(function (t, i) {
        var x = H[t], l = live(x.y) || x.p;
        return '<tr' + (fold && i > 4 ? ' class="s2-fx"' : '') + '><td>' + stockLink(t, x.n, x.y) + '</td><td class="s2-num s2-c2" data-l="Shares">' + x.q.toLocaleString('en-IN') + '</td><td class="s2-num s2-c2" data-l="Paid">' + price(x.p) + '</td>' +
          '<td class="s2-num s2-c2" data-l="' + (bad ? esc(dm(v.to)) : 'Today') + '">' + price(l) + '</td><td class="s2-num s2-c1">' + inr(x.q * l) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      (fold ? '<button type="button" class="s2-btn s2-unfold" data-a="unfold" aria-controls="s2-held" aria-expanded="false">Show all ' + keys.length + ' <span aria-hidden="true">▾</span></button>' : '') +
      '<p class="s2-note">Real prices of ' + (ma ? 'MultiAsset’s ETFs, with sample weights' : 'well-known companies') + ', ' + esc(dm(v.from)) + ' to ' + esc(dm(v.to, true)) + '. ' + (ma ? 'Not our results.' : 'Not our list, not our results.') + '</p>' +
      '<p class="s2-note">This is ' + sname() + '’s sample. See <button type="button" class="s2-in-l" data-a="book-' + others[0] + '">' + sname(others[0]) + '</button> or <button type="button" class="s2-in-l" data-a="book-' + others[1] + '">' + sname(others[1]) + '</button>.</p>';
  }
  function holdHTML() {
    if (calm()) return sampleHold();
    if (demo() || paperDue()) return '';       // the sample's 1st: nothing is held yet, so there is nothing to list
    var pp = isPaper(), H = holdings(), keys = Object.keys(H).sort(function (a, b) { return String(H[a].n || a).localeCompare(String(H[b].n || b)); });
    var h = '<div class="s2-top"><h2 id="s2-hold-h">' + (pp ? 'Your portfolio, on paper' : isDone() ? 'Your portfolio' : 'Your holdings') + '</h2>' +
      (editing === 'hold' || folded() ? '' : '<button type="button" class="s2-lnk" data-a="edit">' + (keys.length ? 'Edit' : 'Add holdings') + '</button>') + '</div>';
    if (editing === 'hold') {
      return h + '<form data-f="hold"><p class="s2-p">The shares you hold in this portfolio and what you paid for each, as your broker shows them.</p>' +
        '<div class="s2-tw"><table class="s2-t" style="--n:3"><thead><tr><th scope="col">' + (isMA() ? 'ETF' : 'Stock') + '</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Average price</th><th scope="col"><span class="s2-sr">Remove</span></th></tr></thead><tbody>' +
        keys.map(function (t, i) {
          var x = H[t];
          return '<tr><td>' + stockLink(t, x.n || t, x.y) + '<input type="hidden" name="t' + i + '" value="' + esc(t) + '"></td>' +
            '<td class="s2-num" data-l="Shares"><input class="s2-in" inputmode="numeric" name="q' + i + '" value="' + (Number(x.q) || 0) + '" aria-label="Shares, ' + esc(t) + '"></td>' +
            '<td class="s2-num" data-l="Average price"><input class="s2-in s2-in-p" inputmode="decimal" name="p' + i + '" value="' + (Number(x.p) > 0 ? x.p : '') + '" aria-label="Average price, ' + esc(t) + '"></td>' +
            '<td><button type="button" class="s2-x" data-a="rm" data-t="' + esc(t) + '" aria-label="Remove ' + esc(t) + '">Remove</button></td></tr>';
        }).join('') +
        '<tr class="s2-add"><td><input class="s2-in s2-in-t" name="nt" placeholder="Symbol, e.g. ' + (isMA() ? 'GOLDBEES' : 'INFY') + '" autocapitalize="characters" autocomplete="off" aria-label="' + (isMA() ? 'Add an ETF' : 'Add a stock') + ': its NSE symbol"></td>' +
        '<td class="s2-num" data-l="Shares"><input class="s2-in" inputmode="numeric" name="nq" placeholder="Shares" aria-label="' + (isMA() ? 'Add an ETF' : 'Add a stock') + ': shares"></td>' +
        '<td class="s2-num" data-l="Average price"><input class="s2-in s2-in-p" inputmode="decimal" name="np" placeholder="Price" aria-label="' + (isMA() ? 'Add an ETF' : 'Add a stock') + ': average price"></td><td></td></tr>' +
        '</tbody></table></div><div class="s2-act"><button type="submit" class="s2-btn s2-pri">Save</button><button type="button" class="s2-btn" data-a="cancel">Cancel</button></div></form>';
    }
    // v1.0.4b — every name in the strategy's output is listed (the model's shares beside yours), then anything held
    // outside it. A member who has not recorded a buy sees it as 0, not as a missing row.
    var T = targets(), mk = Object.keys(T).sort(function (a, b) { return String(T[a].s.company_name || a).localeCompare(String(T[b].s.company_name || b)); });
    var extra = keys.filter(function (t) { return !T[t]; });
    if (!mk.length && !keys.length) return h + '<p class="s2-p">None recorded yet. They fill in as you record your orders, or add what you already hold.</p>';
    var tot = 0, inv = 0, nHeld = 0;
    function line(t, x, mq, out) {
      var q = Number(x.q) || 0, p = Number(x.p) || 0, l = live(x.y), v = q * (l || p);
      tot += v; inv += q * p; if (q > 0 && !out) nHeld++;   // 9 Dec 2026: a name outside the model is not one of its stocks held ("15 of the 15, plus 6 outside it" was 9 of the 15)
      var gap = mq != null && q !== mq;
      return '<tr' + (q > 0 ? '' : ' class="s2-zero"') + '><td>' + stockLink(t, x.n || t, x.y) + (out ? '<span class="s2-flag">Not in the model: sell</span>' : '') + '</td>' +
        '<td class="s2-num s2-c2" data-l="Shares">' + nq(q) + '</td>' +
        '<td class="s2-num s2-c2' + (gap ? ' s2-gap' : '') + '" data-l="Model">' + nq(mq) + '</td>' +
        '<td class="s2-num s2-c2" data-l="Avg">' + (p > 0 ? price(p) : '—') + '</td>' +
        '<td class="s2-num s2-c2" data-l="Today">' + (l ? price(l) : '—') + '</td><td class="s2-num s2-c1">' + inr(v) + '</td></tr>';
    }
    var rows = mk.map(function (t) {
      var x = H[t] || { q: 0, p: 0, n: T[t].s.company_name || t, y: T[t].s.yahoo_ticker || '' };
      return line(t, x, T[t].q, false);
    }).join('') + extra.map(function (t) { return line(t, H[t], null, true); }).join('');
    var sum = pp ? '<p class="s2-p">The whole list, bought on paper at its published prices.</p>' : mk.length ? '<p class="s2-p">You hold <b>' + nHeld + ' of the ' + mk.length + '</b> ' + (isMA() ? 'ETFs' : 'stocks') + ' in the model' + (extra.length ? ', plus ' + extra.length + ' outside it' : '') + '.</p>' : '';
    return h + sum + '<div class="s2-tw"><table class="s2-t s2-tl"><thead><tr><th scope="col">' + (isMA() ? 'ETF' : 'Stock') + '</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Model</th><th scope="col" class="s2-num">Average price</th><th scope="col" class="s2-num">Today</th><th scope="col" class="s2-num">Value</th></tr></thead><tbody>' +
      rows + '</tbody><tfoot>' + totalsHTML(inv, tot, pp) + '</tfoot></table></div>' +
      (demo() || isMA() ? '' : '<p class="s2-note">Tap a name to open it in the stock screener.</p>');
  }
  /* v1.0.4c — the owner's "add in the last row of total, total invested, total current": what was paid (shares x
     average price) and what it is worth now (today's price where known, else the price paid), and the difference. */
  function totalsHTML(inv, cur, pp) {
    var ri = Math.round(inv), g = Math.round(cur) - ri, pc = ri > 0 ? g / ri * 100 : 0;
    return '<tr class="s2-tot"><th scope="row" colspan="5">' + (pp ? 'Put in, on paper' : 'Total invested') + '</th><td class="s2-num">' + inr(inv) + '</td></tr>' +
      '<tr class="s2-tot"><th scope="row" colspan="5">' + (pp ? 'Worth now, on paper' : 'Total current') + '</th><td class="s2-num"><b>' + inr(cur) + '</b>' +
      (ri > 0 && g !== 0 ? '<span class="s2-totg ' + (g < 0 ? 's2-neg' : 's2-pos') + '">' + (g < 0 ? '−' : '+') + inr(Math.abs(g)) + ' (' + pct(pc) + ')</span>' : '') + '</td></tr>';
  }
  var _drawing = false;
  function render() {
    if (_drawing || !stocks().length) return;   // v1.3.7: the list first. An empty frame here told the Quant view's switch the page was ready, and it opened on an empty book
    var r = host();
    if (!r) return;
    _drawing = true;
    try {
      seed();
      fromSignup();
      var a = D.activeElement, aid = a && r.contains(a) ? (a.id || a.name || a.getAttribute('data-a')) : null;
      if (folded()) { if (editing !== 'amount' || isDone() && !demo()) editing = false; mode = ''; }
      var say = sayHTML(), sx = r.querySelector('#s2-say');
      if (sx.innerHTML !== say) sx.innerHTML = say;
      sx.setAttribute('data-k', view() || (W._mfRenew ? 'renew' : 'ask'));
      r.querySelector('#s2-head').innerHTML = headHTML();
      r.querySelector('#s2-rebal').innerHTML = rebalHTML();
      var dn = folded();
      var mk = r.querySelector('#s2-mkt'), ho = r.querySelector('#s2-hold');
      ho.innerHTML = holdHTML();
      if (ho.firstChild) ho.setAttribute('aria-labelledby', 's2-hold-h'); else ho.removeAttribute('aria-labelledby');      // v1.4.7: a new list still to place: no heading here, so nothing to point to
      mk.innerHTML = dn && view() !== 'bad' ? mktHTML() : '';
      if (demo()) { if (ho.nextElementSibling !== mk) r.insertBefore(ho, mk); }   // the sample's list is five rows, so it reads first
      else if (mk.nextElementSibling !== ho) r.insertBefore(mk, ho);   // done: the market reads before the long list
      tabs();
      r.classList.toggle('s2-is-done', dn);
      D.documentElement.setAttribute('data-s2-done', dn ? 'on' : 'off');
      if (aid) { var b = r.querySelector('#' + CSS.escape(aid)) || r.querySelector('[name="' + aid + '"]') || r.querySelector('[data-a="' + aid + '"]'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }
    } finally { _drawing = false; }
    if (!asked) { asked = true; pull(); }
    fillPx();
    if (W.mfcRet && typeof W.mfcRet.render === 'function') { try { W.mfcRet.render(); } catch (e) {} }   // v1.2.0
    // v1.3.7: the Quant view on screen follows a new list, amount or set of holdings (it compares first, and does nothing when they are the same)
    if (W.mfcQuant && W.mfcQuant.show && D.documentElement.classList.contains('q-on')) { try { W.mfcQuant.show(); } catch (e) {} }
  }
  /* ── v1.1.0: the sample's tabs (#smp-tabs, in the page) and the five real names under "The 1st" (#smp-five) ── */
  function tabs() {
    var v = view(), box = D.getElementById('smp-tabs'), f = D.getElementById('smp-five');
    if (!v) return;
    if (box) Array.prototype.forEach.call(box.querySelectorAll('a[data-day]'), function (a) {
      var k = a.getAttribute('data-day'), on = k === v || (k === 'first' && v === 'later');
      a.setAttribute('href', '?demo=' + k + '&book=' + sbook());
      if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
    if (f) {
      var show = (v === 'first' || v === 'later') && sbook() !== 'ma';
      if (show && f.hidden && W.mfcPlan && W.mfcPlan.five) W.mfcPlan.five(f.querySelector('.mp-five'), sbook());
      f.hidden = !show;
    }
  }
  function go(day, book) {
    mem = {}; editing = false; mode = ''; openAll = false;
    if (!call('mfcSampleGo', day === 'later' ? '1' : day, book)) return false;
    render();
    track('sample_tab', day);
    var t = D.getElementById('smp-tabs');
    if (t && t.getBoundingClientRect().top < 0) { try { t.scrollIntoView({ block: 'start' }); } catch (e) {} }
    return true;
  }
  D.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('#smp-tabs a[data-day]') : null;
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey || !demo()) return;
    if (go(a.getAttribute('data-day'))) e.preventDefault();
  });
  /* signed out: the e-mail or mobile typed here is handed to the sign-in page, which sends the code. Never in the address. */
  D.addEventListener('submit', function (e) {
    var f = e.target; if (!f || f.id !== 'smp-in') return;
    e.preventDefault();
    var i = f.querySelector('input'), v = String(i.value || '').trim(), err = D.getElementById('smp-err');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v) && String(v).replace(/\D/g, '').length < 10) { if (err) { err.hidden = false; err.textContent = 'Enter the e\u2011mail or mobile number you signed up with.'; } i.setAttribute('aria-invalid', 'true'); i.focus(); return; }
    try { sessionStorage.setItem('mfc_login_id', v); } catch (x) {}
    location.href = 'login.html';
  });
  function editAmount() { editing = 'amount'; render(); var i = D.getElementById('s2-amt-in'); if (i) { i.focus(); i.select(); } }

  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    var a = b.getAttribute('data-a');
    if (a === 'unfold') { openAll = true; var tw = D.getElementById(b.getAttribute('aria-controls')); if (tw) { tw.classList.remove('s2-fold'); tw.setAttribute('tabindex', '-1'); try { tw.focus({ preventScroll: true }); } catch (x) {} } b.hidden = true; }
    else if (a.indexOf('day-') === 0) go(a.slice(4));
    else if (a.indexOf('book-') === 0) go(view(), a.slice(5));
    else if (a === 'paper') { if (!ready()) return; if (!W._capEntered) { W._capEntered = true; call('saveCapital', strat(), amount()); } startPaper(); track('watch_first', 'dashboard'); render(); toTop(); toast('On paper. No money is in.'); }
    else if (a === 'place') { setHow('place'); render(); var rb = D.getElementById('s2-rebal'); if (rb) try { rb.scrollIntoView({ block: 'start' }); } catch (x) {} }
    else if (a === 'real') { endPaper(); render(); var r2 = D.getElementById('s2-rebal'); if (r2) try { r2.scrollIntoView({ block: 'start' }); } catch (x) {} toast('These are the orders for the list, for real.'); }
    else if (a === 'paper-on') { startPaper(paper()); render(); toTop(); toast('Following the new list, on paper.'); }
    else if (a === 'rn-go') {
      var ra = W._mfRenew || {}, rm = Number(b.getAttribute('data-m')) || planNear(ra.months);
      rn.m = rm; if (rm > planNear(ra.months)) track('plan_upgrade', String(rm));
      if (!(Number(ra.price) > 0)) renewSend('ask', '', rm);         // v1.3.8: nothing to pay, so no UPI and no WhatsApp: straight to the owner's queue
      else if (ra.pay) { rn.step = 'pay'; redraw(); track('renew', 'open'); } else { W.open(renewWa(ra, rm), '_blank', 'noopener'); renewSend('ask', '', rm); }
    }
    else if (a === 'rn-not') { rn.not = !rn.not; redraw(); var nb = D.querySelector('[data-a="rn-off"]'); if (rn.not && nb) try { nb.focus(); } catch (x) {} }
    else if (a === 'rn-off') { renewSend('off'); track('month_off'); }
    else if (a === 'rn-credit') renewSend('credit');
    else if (a === 'rn-lm') { var rl = W._mfRenew || {}; W.open('https://wa.me/917601032082?text=' + encodeURIComponent('Hi Sagar, I’d like to switch to LargeMidcap (₹699 a month) from ' + (rl.month || 'the next month') + '’s list. How do I pay?'), '_blank', 'noopener'); renewSend('ask'); }
    else if (a === 'rn-free') renewSend('free');
    else if (a === 'rn-stop') { renewSend('stop'); if (ret('RENEW')) track('exit_kit'); }
    else if (a === 'rn-open') renewOpen();
    else if (a === 'rn-back') { rn.not = false; if (rn.step) { rn.step = ''; redraw(); } else renewSend('back'); }
    else if (a === 'amount') editAmount();
    else if (a === 'reload') { b.disabled = true; b.textContent = 'Trying again…'; location.reload(); }
    else if (a === 'cancel') { editing = false; if (mode === 'record') mode = ''; render(); }
    else if (a === 'send') send();
    else if (a === 'list') showList();
    else if (a === 'record') { mode = 'record'; render(); var f = root.querySelector('.s2-rec input'); if (f) f.focus(); }
    else if (a === 'edit') { editing = 'hold'; render(); var g = root.querySelector('[data-f="hold"] input.s2-in'); if (g) g.focus(); }
    else if (a === 'rm') { var tr = b.closest('tr'); if (tr) { tr.querySelector('input[name^="q"]').value = '0'; tr.hidden = true; } }
    else if (a === 'copy') {
      var txt = b.getAttribute('data-copy') || '';
      try { navigator.clipboard.writeText(txt).then(function () { toast('Copied'); }, function () { toast('Select the list and copy it', 1); }); } catch (x) { toast('Select the list and copy it', 1); }
    }
  }
  function toTop() { try { W.scrollTo({ top: 0, behavior: 'auto' }); } catch (e) {} }
  root = null;
  D.addEventListener('change', function (e) {
    var s = e.target;
    if (s && s.matches && s.matches('#s2-root select[data-a="broker"]')) { call('setBroker', s.value); mode = ''; render(); }
    if (s && s.matches && s.matches('#s2-root input[data-a="done"]')) {
      if (demo()) { if (s.checked && go('day')) toast('Done. This is the rest of the month.'); return; }
      if (s.checked) matchModel();
      setDone(s.checked); editing = false; mode = '';
      render();
      var c = D.querySelector('#s2-root input[data-a="done"]'); if (c) try { c.focus({ preventScroll: true }); } catch (x) {}
      toast(s.checked ? 'Done. Showing your portfolio and today’s market.' : 'Open again. Tick the box when you have finished.');
    }
  });
  function num(v) { return Number(String(v == null ? '' : v).replace(/[,\s₹]/g, '')); }
  function onSubmit(f) {
    var k = f.getAttribute('data-f');
    if (k === 'paid') { renewSend('paid', String((f.querySelector('input') || {}).value || '').replace(/\D/g, '').slice(-4), rn.m || planNear((W._mfRenew || {}).months)); return; }
    if (k === 'add') {                         // v1.2.0 — D7
      var add = Math.floor(num(D.getElementById('s2-add-in').value));
      if (!(add > 0)) { toast('Enter the rupees you’re adding, such as 50,000', 1); return; }
      var nv = amount() + add, fee = W.mfcRet && typeof W.mfcRet.fee === 'function' ? W.mfcRet.fee() : 0;      // v1.3.8: what this member pays a month
      call('setCapital', nv); W._capEntered = true; call('_capPush', strat(), nv);
      render();
      toast(fee ? inr(fee) + ' a month is now ' + (fee / nv * 100).toFixed(2) + '% of your ' + inr(nv) + '.' : 'The buys are now sized to ' + inr(nv) + '.');
      return;
    }
    if (k === 'amount') {
      var v = Math.floor(num(D.getElementById('s2-amt-in').value));
      if (!(v > 0)) { toast('Enter an amount in rupees, such as 10,00,000', 1); return; }
      call('setCapital', v);
      if (!demo()) W._capEntered = true;
      call('_capPush', strat(), v);
      if (isPaper()) { var pe = paper(); save(modelBook({}), 'paper'); setPaper({ on: true, c: pe.c, t0: pe.t0, amt: amount() }); }
      if (demo() && W.mfcPlan) W.mfcPlan.sync();
      editing = false; render();
      toast('Quantities are now sized to ' + inr(amount()));
      return;
    }
    if (k === 'record') {
      var pend = getPending();
      if (!pend) { mode = ''; render(); return; }
      var rows = pend.o.map(function (o, i) {
        return { side: o.side, t: o.t, n: o.n, y: o.y, q: Math.floor(num(f.elements['q' + i].value)), p: num(f.elements['p' + i].value) };
      });
      if (rows.some(function (r) { return !(r.q >= 0) || (r.q > 0 && !(r.p > 0) && r.side !== 'SELL'); })) { toast('Check the shares and prices: each needs a number', 1); return; }
      apply(rows);
      clearPending(); mode = '';
      render();
      toast('Saved to your holdings');
      var h = D.getElementById('s2-rebal'); if (h) try { h.scrollIntoView({ block: 'start' }); } catch (x) {}
      return;
    }
    if (k === 'hold') {
      var H = {}, old = holdings(), bad = false;
      Array.prototype.forEach.call(f.querySelectorAll('input[name^="t"]'), function (inp) {
        var i = inp.name.slice(1), t = inp.value, q = Math.floor(num(f.elements['q' + i].value)), p = num(f.elements['p' + i].value);
        if (!(q >= 0)) { bad = true; return; }
        if (q > 0) H[t] = { q: q, p: p > 0 ? p : 0, n: (old[t] || {}).n || t, y: (old[t] || {}).y || '' };
      });
      var nt = String(f.elements.nt.value || '').trim().toUpperCase().replace(/\.NS$/, '');
      if (nt || String(f.elements.nq.value + f.elements.np.value).trim()) {      // v1.4.7: shares typed without a symbol were dropped, and the page said "Holdings saved"
        var nq = Math.floor(num(f.elements.nq.value)), np = num(f.elements.np.value);
        if (!/^[A-Z0-9&\-]{1,20}$/.test(nt) || !(nq > 0)) { toast((isMA() ? 'A new ETF' : 'A new stock') + ' needs its NSE symbol and a number of shares', 1); return; }
        var s = stocks().filter(function (x) { return String(x.ticker).toUpperCase() === nt; })[0], had = H[nt];
        // v1.4.7: more of a name already held joins it at the average of the two, by shares; with no price typed its average stays. The new price used to replace it.
        if (had) H[nt] = { q: had.q + nq, p: !(np > 0) ? had.p : had.p > 0 ? Math.round((had.q * had.p + nq * np) / (had.q + nq) * 100) / 100 : np, n: had.n, y: had.y };
        else H[nt] = { q: nq, p: np > 0 ? np : (s ? Number(s.recommended_price) : 0), n: s ? s.company_name : nt, y: s ? s.yahoo_ticker : nt + '.NS' };
      }
      if (bad) { toast('Shares must be a whole number', 1); return; }
      amend(old, H);
      save(H, 'edit');
      editing = false; render();
      toast('Holdings saved');
    }
  }

  /* ── when to draw ───────────────────────────────────────────────────────────────────────────────────── */
  function wrap(name) {
    var f = W[name];
    if (typeof f !== 'function' || f._s2) return;
    var g = function () { var r = f.apply(this, arguments); try { if (r && typeof r.then === 'function') r.then(render, render); else render(); } catch (e) {} return r; };
    g._s2 = true;
    W[name] = g;
  }
  function boot() {
    ['refreshKiteBasket', 'loadLiveProfit', 'paintLivePrices'].forEach(wrap);
    // back from Kite: the basket's orders are ready to record (checked once the book is known: the pending orders
    // are kept per book)
    // mfc-dash.js reads Kite's answer on DOMContentLoaded, after this deferred file has run, so this is asked again then
    function back() {
      try {
        var r = W._kbReturn;
        if (!r || r.status !== 'success' || r._s2 || !stocks().length || !getPending()) return;
        r._s2 = 1; mode = 'record'; render();
      } catch (e) {}
    }
    D.addEventListener('DOMContentLoaded', back);
    W.addEventListener('load', back);
    W.mfcSimple = { lastSes: lastSes, render: render, plan: plan, holdings: holdings, apply: apply, targets: targets, isDone: isDone, setDone: setDone, paper: paper, spent: spent,
      // v1.2.0 — read by assets/mfc-ret.js and assets/mfc-quant.js
      worth: worth, doneAll: doneAll, bookKey: bookKey, cycleId: cycleId, nextList: nextList, listDue: listDue, listOver: listOver, until: until, rest: rest, istNow: istNow, listMonth: listMonth, listFirst: listFirst, isPaper: isPaper,
      fresh: fresh, folded: folded, view: view, calm: calm, demo: demo, amount: amount, strat: strat, sbook: sbook, minutes: function () { return minutes(plan().all.length); }, live: live, inr: inr, esc: esc, pct: pct,
      // v1.3.7: splits that have gone ex after a given day, [[ex-date, new shares for each old one]], for closes that end on that day
      splitsAfter: function (t, iso) { var sp = splits()[t]; return sp && Number(sp.f) > 0 && sp.ex > iso && openMs(sp) <= Date.now() ? [[sp.ex, Number(sp.f)]] : []; },
      wd: wd, dm: dm, pushEntry: pushEntry, lsGet: lsGet, lsSet: lsSet, stocks: stocks, track: track, toast: toast, ret: ret, tok: tok, fig: fig,
      ledger: led, ledgerT: ledT, istDay: istDay, lost: function () { return lost; },
      ledgerFrom: ledFrom,
      // v1.4.5: whether a sale can have come before `day`. Not for someone still on their first list then
      soldBefore: function (day) {
        var e = doneAll()[bookKey()]; if (isPaper()) return false; if (!e) return !call('_isFirstMonth');
        return !e.f || (e.l || []).filter(function (c) { var d = call('_cycleDay', c); return !!d && d <= day; }).length > 1;
      } };
    startClock();
    var tries = 0;
    (function wait() {
      if (stocks().length) { render(); back(); return; }
      if (++tries < 600) setTimeout(wait, tries < 120 ? 250 : 1000);      // v1.4.9: a server slower than 30 seconds, as the Quant view's switch waits
    })();
    W.addEventListener('storage', function (e) { if (e.key === HOLD_KEY || e.key === PEND_KEY || e.key === DONE_KEY || e.key === PAPER_KEY || e.key === LED_KEY) render(); });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})();
