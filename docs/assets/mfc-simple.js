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
     - unticked: everything is as before (orders, Change amount, Edit holdings). Tick it again when finished. */
(function () {
  'use strict';
  var D = document, W = window;
  if (D.documentElement.getAttribute('data-simple2') !== 'on') return;

  var HOLD_KEY = 'mfc_hold_v1', PEND_KEY = 'mfc_s2_pending', DONE_KEY = 'mfc_s2_done_v1', KB_MAX = 10;

  /* ── mfc-dash.js state, read by name and guarded ─────────────────────────────────────────────────────── */
  function fn(n) { return typeof W[n] === 'function' ? W[n] : null; }
  function call(n) { var f = fn(n); if (!f) return undefined; try { return f.apply(null, [].slice.call(arguments, 1)); } catch (e) { return undefined; } }
  function stocks() { try { return (typeof stocksData !== 'undefined' && stocksData) || []; } catch (e) { return []; } }
  function strat() { try { return (typeof currentStrategy !== 'undefined' && currentStrategy) || ''; } catch (e) { return ''; } }
  function amount() { try { return Number(typeof currentCapital !== 'undefined' ? currentCapital : 0) || 0; } catch (e) { return 0; } }
  function demo() { try { return typeof isDemo !== 'undefined' && !!isDemo; } catch (e) { return false; } }
  function tok() { try { return (typeof token !== 'undefined' && token) || ''; } catch (e) { return ''; } }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inr(v) { var n = Math.round(Number(v) || 0); return (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN'); }
  function price(v) { return '₹' + (Math.round(Number(v) * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function toast(m) { call('showToast', m); }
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
  function prevClose(y) { var q = y ? (W._livePx || {})[y] : null; return (q && Number(q.prev) > 0) ? Number(q.prev) : 0; }
  function pct(v) { return (v < 0 ? '−' : '+') + Math.abs(v).toFixed(2) + '%'; }
  function live(y) { var q = y ? (W._livePx || {})[y] : null; return (q && Number(q.price) > 0) ? Number(q.price) : 0; }

  /* ── the holdings ────────────────────────────────────────────────────────────────────────────────────── */
  function loadAll() { try { var o = JSON.parse(lsGet(HOLD_KEY) || '{}'); return (o && typeof o === 'object') ? o : {}; } catch (e) { return {}; } }
  function slot() { return loadAll()[bookKey()] || null; }
  function holdings() { var s = slot(); return (s && s.h) || {}; }
  function save(h, why) {
    var all = loadAll(), t = new Date().toISOString();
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
  // another device's holdings, when they are newer than this one's
  function pull() {
    if (demo() || !tok() || typeof _getProgress !== 'function') return;
    _getProgress().then(function (d) {
      if (!d || d.status !== 'ok' || !d.progress) return;
      var ent = d.progress[call('_capServerKey', strat())] || {}, e = ent.hold, changed = false;
      // v1.0.4: the "Rebalance done" tick from another device, when it is newer
      try {
        var dn = ent.done && ent.done.d ? JSON.parse(ent.done.d) : null, mineD = doneAll()[bookKey()];
        if (dn && (!mineD || String(dn.t || '') > String(mineD.t || ''))) { var da = doneAll(); da[bookKey()] = dn; lsSet(DONE_KEY, JSON.stringify(da)); changed = true; }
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
      if (changed) render();
    }).catch(function () {});
  }
  /* The first visit with this layer: what the dashboard already knew. Last cycle's positions (the quantities its sells
     are sized from), then this cycle's placed orders on top: a placed sale empties its name, a placed buy sets its
     shares and price. A member with neither starts with no holdings, and the rebalance is the whole book to buy. */
  function seed() {
    if (slot()) return;
    var h = {};
    try {
      var hist = call('_loadBookHist') || {}, sl = hist[call('_bookHistStrat', strat())] || {};
      var pos = (sl.prev && sl.prev.pos) || null;
      // a cycle that has not rolled over yet: the book on record is still the one held
      if (!pos && sl.cur && sl.cur.pos && sl.cur.key && sl.cur.key !== call('_cycleKey', W._currentSub)) pos = sl.cur.pos;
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
    var all = loadAll();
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
  function isDone() { var e = doneAll()[bookKey()]; return !!(e && e.on && e.c === cycleId()); }
  function setDone(on) {
    var all = doneAll(), t = new Date().toISOString(), e = { on: !!on, c: cycleId(), t: t };
    all[bookKey()] = e;
    lsSet(DONE_KEY, JSON.stringify(all));
    pushEntry('done', { t: t, d: JSON.stringify(e) });
  }

  /* v1.0.4b — "Rebalance done" means the orders went through: the holdings become the model's book (its shares; a
     name already held at the model's count keeps its own average price, a changed one is priced at the model's price,
     names outside the model go). A fill that differed is corrected by unticking and editing. */
  function matchModel() {
    var T = targets(), H = holdings(), out = {};
    Object.keys(T).forEach(function (t) {
      var x = T[t], h = H[t], q = x.q;
      if (!(q > 0)) return;
      var have = h ? Math.floor(Number(h.q) || 0) : 0, p = h && Number(h.p) > 0 ? Number(h.p) : x.price;
      if (have < q) p = have > 0 ? Math.round((have * p + (q - have) * x.price) / q * 100) / 100 : x.price;
      out[t] = { q: q, p: p, n: x.s.company_name || t, y: x.s.yahoo_ticker || '' };
    });
    save(out, 'done');
    clearPending();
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
    var list = stocks(), cap = amount(), tw = 0, out = {};
    list.forEach(function (s) { var w = Number(s.weight_pct) || 0; if (w > 0) tw += w; });
    list.forEach(function (s) {
      var pr = Number(s.recommended_price) || 0, w = Number(s.weight_pct) || 0;
      var budget = tw > 0 ? cap * w / tw : cap / (list.length || 1);
      out[String(s.ticker).toUpperCase()] = { s: s, price: pr, q: pr > 0 ? Math.floor(budget / pr) : 0 };
    });
    return out;
  }
  function plan() {
    var T = targets(), H = holdings(), sells = [], buys = [], held = 0;
    Object.keys(H).forEach(function (t) {
      if (T[t]) return;
      var h = H[t], q = Math.floor(Number(h.q) || 0);
      if (q > 0) sells.push({ side: 'SELL', ticker: t, name: h.n || t, y: h.y || '', from: q, to: 0, qty: q, price: live(h.y) || Number(h.p) || 0, out: true });
    });
    Object.keys(T).forEach(function (t) {
      var x = T[t], have = Math.floor(Number((H[t] || {}).q) || 0), d = x.q - have;
      var o = { ticker: t, name: x.s.company_name || t, y: x.s.yahoo_ticker || '', from: have, to: x.q, qty: Math.abs(d), price: x.price, stock: x.s };
      if (d < 0) { o.side = 'SELL'; sells.push(o); } else if (d > 0) { o.side = 'BUY'; buys.push(o); } else held++;
    });
    var byName = function (a, b) { return String(a.name).localeCompare(String(b.name)); };
    sells.sort(byName); buys.sort(byName);
    return { sells: sells, buys: buys, all: sells.concat(buys), onTarget: held, T: T, H: H };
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
    return side.slice(0, KB_MAX);
  }
  function setPending(orders) { lsSet(PEND_KEY, JSON.stringify({ t: Date.now(), k: bookKey(), o: orders.map(function (o) { return { side: o.side, t: o.ticker, q: o.qty, p: o.price, n: o.name, y: o.y }; }) })); }
  function getPending() {
    try {
      var p = JSON.parse(lsGet(PEND_KEY) || 'null');
      if (!p || p.k !== bookKey() || !Array.isArray(p.o) || !(Date.now() - p.t < 3 * 864e5)) return null;
      return p;
    } catch (e) { return null; }
  }
  function clearPending() { lsDel(PEND_KEY); }
  function ready() {
    if (call('_mfOrdersPaused')) { toast('Still checking the latest list. Try again in a moment.'); return false; }
    if (!(amount() > 0)) { editAmount(); toast('Enter the amount you are investing first.'); return false; }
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
  function apply(rows) {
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
  var mode = '', editing = false, root = null;
  function host() {
    if (root && D.body.contains(root)) return root;
    var c = D.querySelector('#state-dashboard .container');
    if (!c) return null;
    root = D.createElement('div');
    root.id = 's2-root';
    root.innerHTML = '<section class="s2-card s2-head" id="s2-head" aria-label="Your amount"></section>' +
      '<section class="s2-card" id="s2-rebal" aria-labelledby="s2-rebal-h"></section>' +
      '<section class="s2-card" id="s2-hold" aria-labelledby="s2-hold-h"></section>' +
      '<section class="s2-card" id="s2-mkt" aria-labelledby="s2-mkt-h"></section>';
    var hero = c.querySelector('.dash-hero');
    if (hero && hero.nextSibling) c.insertBefore(root, hero.nextSibling); else c.appendChild(root);
    root.addEventListener('click', onClick);
    root.addEventListener('submit', function (e) { e.preventDefault(); onSubmit(e.target); });
    return root;
  }
  function stockLink(t, name, y) {
    var nse = /\.NS$/i.test(y || '') || !y;
    var etf = stocks().some(function (s) { return String(s.ticker).toUpperCase() === t && s.industry === 'ETF'; });
    var label = '<span class="s2-nm">' + esc(name) + '</span><span class="s2-tk">' + esc(t) + '</span>';
    if (!nse || etf || demo()) return '<span class="s2-co">' + label + '</span>';
    return '<a class="s2-co" href="/screener/company.html?symbol=' + encodeURIComponent(t) + '" target="_blank" rel="noopener" ' +
      'aria-label="' + esc(name) + ' (' + esc(t) + ') in the stock screener, in a new tab">' + label + '</a>';
  }
  function headHTML() {
    var H = holdings(), keys = Object.keys(H), cap = amount();
    var dn = isDone();
    var amt = editing === 'amount' && !dn
      ? '<form class="s2-amt-f" data-f="amount"><label for="s2-amt-in">Amount you are investing</label><span class="s2-amt-box"><span aria-hidden="true">₹</span>' +
        '<input id="s2-amt-in" inputmode="numeric" autocomplete="off" value="' + (cap ? Number(cap).toLocaleString('en-IN') : '') + '"></span>' +
        '<button type="submit" class="s2-btn s2-pri">Save</button><button type="button" class="s2-btn" data-a="cancel">Cancel</button></form>'
      : '<p class="s2-amt">Investing <b>' + (cap ? inr(cap) : 'no amount yet') + '</b>' + (dn ? '' : ' <button type="button" class="s2-lnk" data-a="amount">Change</button>') + '</p>';
    var pl = '';
    if (keys.length && !demo()) {
      var cost = 0, val = 0, anyLive = false, pv = 0, nv = 0;
      keys.forEach(function (t) {
        var h = H[t], q = Number(h.q) || 0, p = Number(h.p) || 0, l = live(h.y), pr = prevClose(h.y);
        if (l) anyLive = true; cost += q * p; val += q * (l || p);
        if (l && pr) { pv += q * pr; nv += q * l; }
      });
      var g = val - cost, pc = cost > 0 ? g / cost * 100 : 0, dp = pv > 0 ? (nv - pv) / pv * 100 : null;
      pl = '<p class="s2-pl">Your holdings: <b>' + inr(val) + '</b> ' + (anyLive ? 'today' : 'at the prices you paid') +
        (dn && dp != null ? ' · <span class="' + (dp < 0 ? 's2-neg' : 's2-pos') + '">' + pct(dp) + '</span> today' : '') +
        (anyLive && cost > 0 ? ' · <span class="' + (g < 0 ? 's2-neg' : 's2-pos') + '">' + (g < 0 ? '−' : '+') + inr(Math.abs(g)).replace('−', '') + ' (' + pct(pc) + ')</span> on what you paid' : '') + '</p>';
    }
    return amt + pl;
  }
  function orderRows(list, withSide) {
    return list.map(function (o) {
      return '<tr><td>' + stockLink(o.ticker, o.name, o.y) + '</td>' +
        '<td class="s2-num s2-c2" data-l="Shares">' + o.from + ' <span aria-hidden="true">→</span><span class="s2-sr"> to </span> ' + o.to + '</td>' +
        '<td class="s2-c1"><span class="s2-side ' + (o.side === 'SELL' ? 's2-sell' : 's2-buy') + '">' + (o.side === 'SELL' ? 'Sell' : 'Buy') + ' ' + o.qty + '</span></td>' +
        '<td class="s2-num s2-c2" data-l="Price">' + (o.price > 0 ? price(o.price) : '—') + '</td></tr>';
    }).join('');
  }
  function brokerSelect() {
    var B = (typeof BROKERS !== 'undefined' && BROKERS) || { kite: { name: 'Kite' } }, cur = broker();
    return '<label class="s2-brk"><span>Broker</span><select data-a="broker">' + Object.keys(B).map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === cur ? ' selected' : '') + '>' + esc(B[k].name) + '</option>';
    }).join('') + '</select></label>';
  }
  function rebalHTML() {
    var p = plan(), sub = W._currentSub || {}, n = p.all.length;
    var when = '';
    try { var d = call('parseRebalanceDate', sub); if (d && !isNaN(d.getTime())) when = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).replace('Sep', 'Sept'); } catch (e) {}
    var h = '<div class="s2-top"><h2 id="s2-rebal-h">Rebalance</h2><span class="s2-sub">' + (when ? 'Model list of ' + esc(when) : 'The model’s list') + ' · ' + stocks().length + ' stocks</span></div>';
    if (!stocks().length) return h + '<p class="s2-p">The model’s list is loading…</p>';
    var pend = getPending();
    if (isDone()) return doneHTML(when, n);
    if (mode === 'record' && pend) return h + recordHTML(pend);
    if (!n) return h + '<p class="s2-done">Your holdings match the model. Nothing to place until the next list.</p>' + tickHTML(true);
    var batch = nextBatch(p), side = batch[0].side, more = (side === 'SELL' ? p.sells : p.buys).length > batch.length;
    var what = side === 'SELL' ? (p.buys.length ? 'Sales first: their money pays for the buys.' : '') : '';
    h += '<p class="s2-p"><b>' + n + ' order' + (n === 1 ? '' : 's') + '</b>' +
      (p.sells.length ? ' · ' + p.sells.length + ' to sell' : '') + (p.buys.length ? ' · ' + p.buys.length + ' to buy' : '') +
      (p.onTarget ? ' · ' + p.onTarget + ' already at the model’s quantity' : '') +
      '. The model’s quantity for ' + inr(amount()) + ', at the model’s price.</p>';
    // v1.0.8 — M3, the sample only: on a phone, the first five orders and a fold for the rest (CSS: mfc-simple.css)
    var fold = sampleCv2() && n > 5, seen = 0;
    function grp(list, title) {
      if (!list.length) return '';
      var rows = orderRows(list).replace(/<tr>/g, function () { seen++; return fold && seen > 5 ? '<tr class="s2-fx">' : '<tr>'; });
      return '<tr class="s2-grp' + (fold && seen - list.length >= 5 ? ' s2-fx' : '') + '"><th scope="rowgroup" colspan="4">' + title + '</th></tr>' + rows;
    }
    h += '<div class="s2-tw' + (fold ? ' s2-fold' : '') + '" id="s2-orders"><table class="s2-t s2-tl"><thead><tr><th scope="col">Stock</th><th scope="col" class="s2-num">You hold → model</th><th scope="col">Order</th><th scope="col" class="s2-num">Price</th></tr></thead><tbody>' +
      grp(p.sells, 'Sell') + grp(p.buys, 'Buy' + (p.sells.length ? ', once the sales have gone through' : '')) +
      '</tbody></table></div>' +
      (fold ? '<button type="button" class="s2-btn s2-unfold" data-a="unfold" aria-controls="s2-orders" aria-expanded="false">' + (n - 5) + ' more order' + (n - 5 === 1 ? '' : 's') + ' <span aria-hidden="true">▾</span></button>' : '');
    var label = (side === 'SELL' ? 'Sell ' : 'Buy ') + (more ? batch.length + ' of ' + (side === 'SELL' ? p.sells.length : p.buys.length) : (batch.length === 1 ? '1 stock' : batch.length + ' stocks'));
    h += '<div class="s2-act">' + brokerSelect() +
      (isKite() ? '<button type="button" class="s2-btn s2-pri" data-a="send">' + label + ' on Kite</button>'
                : '<button type="button" class="s2-btn s2-pri" data-a="list">' + label + ': show the list</button>') +
      (pend ? '<button type="button" class="s2-btn" data-a="record">Record what went through</button>' : '') + '</div>';
    if (what) h += '<p class="s2-note">' + what + (more ? ' Kite takes ten orders at a time.' : '') + '</p>';
    else if (more) h += '<p class="s2-note">Kite takes ten orders at a time.</p>';
    if (mode === 'list' && pend) {
      var lines = pend.o.map(function (o) { return (o.side === 'SELL' ? 'SELL ' : 'BUY ') + o.t + ' ' + o.q; });
      h += '<div class="s2-list"><p class="s2-p">Place these on your broker’s order screen (NSE, delivery/CNC, market price), then record what went through.</p>' +
        '<ol>' + lines.map(function (l) { return '<li><code>' + esc(l) + '</code></li>'; }).join('') + '</ol>' +
        '<button type="button" class="s2-btn" data-a="copy" data-copy="' + esc(lines.join('\n')) + '">Copy the list</button></div>';
    }
    if (mode === 'sent' && pend) {
      h += '<p class="s2-note s2-sent">Sent to Kite. Once you have confirmed there, tap <b>Record what went through</b>.</p>';
    }
    if (sampleCv2()) h += '<p class="s2-note s2-tickline">Tick “Rebalance done” to see the rest of the month.</p>';
    return h + tickHTML(false);
  }
  /* v1.0.4 — the one control that switches the page between "doing the rebalance" and "just my portfolio" */
  function tickHTML(ready) {
    return '<label class="s2-tick' + (ready ? ' s2-tick-go' : '') + '"><input type="checkbox" data-a="done"' + (isDone() ? ' checked' : '') + '>' +
      '<span><b>Rebalance done for this month</b><span class="s2-tick-sub">' +
      (ready ? 'Tick it to keep just your portfolio and today’s market on this page.' : 'Tick it once your orders have gone through. The page then shows just your portfolio and today’s market.') +
      '</span></span></label>';
  }
  function doneHTML(when, n) {
    return '<label class="s2-tick s2-tick-on"><input type="checkbox" data-a="done" checked>' +
      '<span><b>Rebalance done' + (when ? ' for the list of ' + esc(when) : ' for this month') + '</b><span class="s2-tick-sub">' +
      'Untick to change your amount, your holdings or the orders, then tick it again. A new month’s list unticks it by itself.' +
      (n ? ' ' + n + ' order' + (n === 1 ? '' : 's') + ' still differ from the model.' : '') + '</span></span></label>' +
      (sampleCv2() ? '<p class="s2-calm">That’s the month. Nothing to do until <b>' + esc(nextList()) + '</b>.</p>' : '');
  }
  /* v1.0.8 — M3: the sample's own words, under its switch in dashboard.html (SAMPLE_CV2) */
  function sampleCv2() { return demo() && W.SAMPLE_CV2 !== false; }
  // the next list, the 1st of next month, written the way the homepage writes it ("Fri 1 Jan")
  function nextList() {
    var n = new Date(), d = new Date(n.getFullYear(), n.getMonth() + 1, 1);
    return ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' ' + d.getDate() + ' ' + ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sept', 'Oct', 'Nov', 'Dec'][d.getMonth()];
  }
  /* v1.0.4 — Today's market: four facts and one plain line, from the files the site already publishes */
  function mktHTML() {
    if (!mkt) { getMarket(); return ''; }
    var m = mkt.m || {}, f = mkt.f || {}, ix = m.indices || {}, items = [];
    function sgn(v) { return '<span class="' + (v < 0 ? 's2-neg' : 's2-pos') + '">' + pct(v) + '</span>'; }
    function cr(v) { var n = Math.round(Number(v) || 0); return '<span class="s2-nw">' + (n < 0 ? '−' : '+') + '₹' + Math.abs(n).toLocaleString('en-IN') + ' cr</span>'; }
    if (ix.nifty50 && ix.nifty50.last) items.push(['Nifty 50', Number(ix.nifty50.last).toLocaleString('en-IN', { maximumFractionDigits: 0 }) + ' ' + sgn(Number(ix.nifty50.d1) || 0)]);
    if (ix.midcap150 && ix.smallcap250) items.push(['Mid / small caps', sgn(Number(ix.midcap150.d1) || 0) + ' / ' + sgn(Number(ix.smallcap250.d1) || 0)]);
    if (f.cash && f.cash.fii && f.cash.dii) items.push(['FII / DII cash', '<span class="' + (f.cash.fii.net < 0 ? 's2-neg' : 's2-pos') + '">' + cr(f.cash.fii.net) + '</span> / <span class="' + (f.cash.dii.net < 0 ? 's2-neg' : 's2-pos') + '">' + cr(f.cash.dii.net) + '</span>']);
    if (m.vix && m.vix.last) items.push(['India VIX', Number(m.vix.last).toFixed(1) + (m.vix.pctile_1y != null ? ' <span class="s2-tk">(' + (m.vix.pctile_1y >= 70 ? 'nervous' : m.vix.pctile_1y <= 30 ? 'very calm' : 'normal') + ')</span>' : '')]);
    if (!items.length) return '';
    var line = [];
    if (m.regime && m.regime.label) line.push('Market mood: <b>' + esc(m.regime.label) + '</b>');
    if (m.breadth && m.breadth.above200 != null) line.push(Math.round(m.breadth.above200) + '% of NSE stocks are above their 200-day average');
    var asOf = '';
    try { var d = new Date(String(m.as_of || ix.nifty50.as_of) + 'T00:00:00+05:30'); if (!isNaN(d)) asOf = d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).replace('Sep', 'Sept'); } catch (e) {}
    return '<div class="s2-top"><h2 id="s2-mkt-h">Today’s market</h2><span class="s2-sub">' + (asOf ? 'At the close of ' + esc(asOf) : '') + '</span></div>' +
      '<dl class="s2-mk">' + items.map(function (x) { return '<div><dt>' + x[0] + '</dt><dd>' + x[1] + '</dd></div>'; }).join('') + '</dl>' +
      (line.length ? '<p class="s2-note">' + line.join(' · ') + '. Information only, not a call to trade.</p>' : '');
  }
  function recordHTML(pend) {
    return '<form class="s2-rec" data-f="record"><p class="s2-p"><b>Record what went through.</b> Each order is filled in with what was sent. ' +
      'Change only what went through differently: set shares to 0 for an order that didn’t go through.</p>' +
      '<div class="s2-tw"><table class="s2-t" style="--n:3"><thead><tr><th scope="col">Stock</th><th scope="col">Order</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Price per share</th></tr></thead><tbody>' +
      pend.o.map(function (o, i) {
        return '<tr><td>' + stockLink(o.t, o.n || o.t, o.y) + '</td><td data-l="Order"><span class="s2-side ' + (o.side === 'SELL' ? 's2-sell' : 's2-buy') + '">' + (o.side === 'SELL' ? 'Sold' : 'Bought') + '</span></td>' +
          '<td class="s2-num" data-l="Shares"><input class="s2-in" inputmode="numeric" name="q' + i + '" value="' + o.q + '" aria-label="Shares ' + (o.side === 'SELL' ? 'sold' : 'bought') + ', ' + esc(o.t) + '"></td>' +
          '<td class="s2-num" data-l="Price per share"><input class="s2-in s2-in-p" inputmode="decimal" name="p' + i + '" value="' + (Number(o.p) > 0 ? (Math.round(o.p * 100) / 100) : '') + '" aria-label="Price per share, ' + esc(o.t) + '"></td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="s2-act"><button type="submit" class="s2-btn s2-pri">Save to my holdings</button><button type="button" class="s2-btn" data-a="cancel">Not now</button></div></form>';
  }
  function holdHTML() {
    var H = holdings(), keys = Object.keys(H).sort(function (a, b) { return String(H[a].n || a).localeCompare(String(H[b].n || b)); });
    var h = '<div class="s2-top"><h2 id="s2-hold-h">' + (isDone() ? 'Your portfolio' : 'Your holdings') + '</h2>' +
      (editing === 'hold' || isDone() ? '' : '<button type="button" class="s2-lnk" data-a="edit">' + (keys.length ? 'Edit' : 'Add holdings') + '</button>') + '</div>';
    if (editing === 'hold') {
      return h + '<form data-f="hold"><p class="s2-p">The shares you hold in this book and what you paid for each, as your broker shows them.</p>' +
        '<div class="s2-tw"><table class="s2-t" style="--n:3"><thead><tr><th scope="col">Stock</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Average price</th><th scope="col"><span class="s2-sr">Remove</span></th></tr></thead><tbody>' +
        keys.map(function (t, i) {
          var x = H[t];
          return '<tr><td>' + stockLink(t, x.n || t, x.y) + '<input type="hidden" name="t' + i + '" value="' + esc(t) + '"></td>' +
            '<td class="s2-num" data-l="Shares"><input class="s2-in" inputmode="numeric" name="q' + i + '" value="' + (Number(x.q) || 0) + '" aria-label="Shares, ' + esc(t) + '"></td>' +
            '<td class="s2-num" data-l="Average price"><input class="s2-in s2-in-p" inputmode="decimal" name="p' + i + '" value="' + (Number(x.p) > 0 ? x.p : '') + '" aria-label="Average price, ' + esc(t) + '"></td>' +
            '<td><button type="button" class="s2-x" data-a="rm" data-t="' + esc(t) + '" aria-label="Remove ' + esc(t) + '">Remove</button></td></tr>';
        }).join('') +
        '<tr class="s2-add"><td><input class="s2-in s2-in-t" name="nt" placeholder="Symbol, e.g. INFY" autocapitalize="characters" autocomplete="off" aria-label="Add a stock: its NSE symbol"></td>' +
        '<td class="s2-num" data-l="Shares"><input class="s2-in" inputmode="numeric" name="nq" placeholder="Shares" aria-label="Add a stock: shares"></td>' +
        '<td class="s2-num" data-l="Average price"><input class="s2-in s2-in-p" inputmode="decimal" name="np" placeholder="Price" aria-label="Add a stock: average price"></td><td></td></tr>' +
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
        '<td class="s2-num s2-c2" data-l="Shares">' + q + '</td>' +
        '<td class="s2-num s2-c2' + (gap ? ' s2-gap' : '') + '" data-l="Model">' + (mq != null ? mq : 0) + '</td>' +
        '<td class="s2-num s2-c2" data-l="Avg">' + (p > 0 ? price(p) : '—') + '</td>' +
        '<td class="s2-num s2-c2" data-l="Today">' + (l ? price(l) : '—') + '</td><td class="s2-num s2-c1">' + inr(v) + '</td></tr>';
    }
    var rows = mk.map(function (t) {
      var x = H[t] || { q: 0, p: 0, n: T[t].s.company_name || t, y: T[t].s.yahoo_ticker || '' };
      return line(t, x, T[t].q, false);
    }).join('') + extra.map(function (t) { return line(t, H[t], null, true); }).join('');
    var sum = mk.length ? '<p class="s2-p">You hold <b>' + nHeld + ' of the ' + mk.length + '</b> stocks in the model' + (extra.length ? ', plus ' + extra.length + ' outside it' : '') + '.</p>' : '';
    return h + sum + '<div class="s2-tw"><table class="s2-t s2-tl"><thead><tr><th scope="col">Stock</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Model</th><th scope="col" class="s2-num">Average price</th><th scope="col" class="s2-num">Today</th><th scope="col" class="s2-num">Value</th></tr></thead><tbody>' +
      rows + '</tbody><tfoot>' + totalsHTML(inv, tot) + '</tfoot></table></div>' +
      (demo() ? '' : '<p class="s2-note">Tap a name to open it in the stock screener.</p>');
  }
  /* v1.0.4c — the owner's "add in the last row of total, total invested, total current": what was paid (shares x
     average price) and what it is worth now (today's price where known, else the price paid), and the difference. */
  function totalsHTML(inv, cur) {
    var g = cur - inv, pc = inv > 0 ? g / inv * 100 : 0;
    return '<tr class="s2-tot"><th scope="row" colspan="5">Total invested</th><td class="s2-num">' + inr(inv) + '</td></tr>' +
      '<tr class="s2-tot"><th scope="row" colspan="5">Total current</th><td class="s2-num"><b>' + inr(cur) + '</b>' +
      (inv > 0 && Math.round(g) !== 0 ? '<span class="s2-totg ' + (g < 0 ? 's2-neg' : 's2-pos') + '">' + (g < 0 ? '−' : '+') + inr(Math.abs(g)) + ' (' + pct(pc) + ')</span>' : '') + '</td></tr>';
  }
  var _drawing = false;
  function render() {
    if (_drawing) return;
    var r = host();
    if (!r || !stocks().length) return;
    _drawing = true;
    try {
      seed();
      var a = D.activeElement, aid = a && r.contains(a) ? (a.id || a.name || a.getAttribute('data-a')) : null;
      r.querySelector('#s2-head').innerHTML = headHTML();
      r.querySelector('#s2-rebal').innerHTML = rebalHTML();
      r.querySelector('#s2-hold').innerHTML = holdHTML();
      var dn = isDone();
      if (dn) { editing = false; mode = ''; }
      var mk = r.querySelector('#s2-mkt'), ho = r.querySelector('#s2-hold');
      mk.innerHTML = dn ? mktHTML() : '';
      if (mk.nextElementSibling !== ho) r.insertBefore(mk, ho);   // done: the market reads before the long list
      r.classList.toggle('s2-is-done', dn);
      D.documentElement.setAttribute('data-s2-done', dn ? 'on' : 'off');
      if (aid) { var b = r.querySelector('#' + CSS.escape(aid)) || r.querySelector('[name="' + aid + '"]') || r.querySelector('[data-a="' + aid + '"]'); if (b) try { b.focus({ preventScroll: true }); } catch (e) {} }
    } finally { _drawing = false; }
  }
  function editAmount() { editing = 'amount'; render(); var i = D.getElementById('s2-amt-in'); if (i) { i.focus(); i.select(); } }

  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-a]');
    if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    var a = b.getAttribute('data-a');
    if (a === 'unfold') { var tw = D.getElementById('s2-orders'); if (tw) tw.classList.remove('s2-fold'); b.setAttribute('aria-expanded', 'true'); b.hidden = true; }
    else if (a === 'amount') editAmount();
    else if (a === 'cancel') { editing = false; if (mode === 'record') mode = ''; render(); }
    else if (a === 'send') send();
    else if (a === 'list') showList();
    else if (a === 'record') { mode = 'record'; render(); var f = root.querySelector('.s2-rec input'); if (f) f.focus(); }
    else if (a === 'edit') { editing = 'hold'; render(); var g = root.querySelector('[data-f="hold"] input.s2-in'); if (g) g.focus(); }
    else if (a === 'rm') { var tr = b.closest('tr'); if (tr) { tr.querySelector('input[name^="q"]').value = '0'; tr.hidden = true; } }
    else if (a === 'copy') {
      var txt = b.getAttribute('data-copy') || '';
      try { navigator.clipboard.writeText(txt).then(function () { toast('Copied'); }, function () { toast('Select the list and copy it'); }); } catch (x) { toast('Select the list and copy it'); }
    }
  }
  root = null;
  D.addEventListener('change', function (e) {
    var s = e.target;
    if (s && s.matches && s.matches('#s2-root select[data-a="broker"]')) { call('setBroker', s.value); mode = ''; render(); }
    if (s && s.matches && s.matches('#s2-root input[data-a="done"]')) {
      if (s.checked) matchModel();
      setDone(s.checked); editing = false; mode = '';
      render();
      var c = D.querySelector('#s2-root input[data-a="done"]'); if (c) try { c.focus({ preventScroll: true }); } catch (x) {}
      toast(s.checked ? 'Rebalance done. Showing your portfolio and today’s market.' : 'Rebalance open again. Tick the box when you have finished.');
    }
  });
  function num(v) { return Number(String(v == null ? '' : v).replace(/[,\s₹]/g, '')); }
  function onSubmit(f) {
    var k = f.getAttribute('data-f');
    if (k === 'amount') {
      var v = Math.floor(num(D.getElementById('s2-amt-in').value));
      if (!(v > 0)) { toast('Enter an amount in rupees, such as 10,00,000'); return; }
      call('setCapital', v);
      if (!demo()) W._capEntered = true;
      call('_capPush', strat(), v);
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
      if (rows.some(function (r) { return !(r.q >= 0) || (r.q > 0 && !(r.p > 0) && r.side !== 'SELL'); })) { toast('Check the shares and prices: each needs a number'); return; }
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
      if (nt) {
        var nq = Math.floor(num(f.elements.nq.value)), np = num(f.elements.np.value);
        if (!/^[A-Z0-9&\-]{1,20}$/.test(nt) || !(nq > 0)) { toast('A new stock needs its NSE symbol and a number of shares'); return; }
        var s = stocks().filter(function (x) { return String(x.ticker).toUpperCase() === nt; })[0];
        H[nt] = { q: (H[nt] ? H[nt].q : 0) + nq, p: np > 0 ? np : (s ? Number(s.recommended_price) : 0), n: s ? s.company_name : nt, y: s ? s.yahoo_ticker : nt + '.NS' };
      }
      if (bad) { toast('Shares must be a whole number'); return; }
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
    W.mfcSimple = { render: render, plan: plan, holdings: holdings, apply: apply, targets: targets, isDone: isDone, setDone: setDone };
    var tries = 0;
    (function wait() {
      if (stocks().length) { render(); back(); pull(); return; }
      if (++tries < 120) setTimeout(wait, 250);
    })();
    W.addEventListener('storage', function (e) { if (e.key === HOLD_KEY || e.key === PEND_KEY || e.key === DONE_KEY) render(); });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
})();
