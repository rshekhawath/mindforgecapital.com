/* mfc-orders.js — v1.2.0 (5 Dec 2026). Loaded after mfc-dash.js, whose functions it calls and never replaces.

   The owner's brief, in their words:
     "Orders are not executing from the iPad"                    -> mfc-dash.js _kbSameTab(); KR below
     "Groww broker and other broker dashboard integration"        -> BROKER_KIT below, and MO reads every broker's file
     "match the actual order in the broker account to the one being displayed in the user dashboard
      to be able setup exact count and order price"              -> MO, "Match my orders"
     "Make the user dashboard and the rebalancing activity a lot simpler ... first see what is taking
      time, then try to simplify it"                              -> SX, "This month, step by step"

   What was taking the time (measured 5 Dec 2026 on the live dashboard, a LargeMidcap 250 member, 16 orders):
     - This month's orders was 5.3 screens long at 766 px with 85 controls on it, and the one thing a member
       came to do (send the orders) sat in the fourth card, under the set-up checklist, the change card (24
       rows), the costs, the amount, the restricted list, the holdings table and the four-step guide.
     - A first question ("Do you still hold last month's book?") had to be answered before any order could go.
     - Every placed order was ticked by hand, one box per order, after the basket had already said what went in.
     - The real fills never came back: a quantity changed on Kite's screen, a partial fill or a rejection left
       the dashboard believing the model's numbers, and next month's sales were sized from them.
   What this file does about it:
     SX  One card at the top of This month's orders that is the month's whole job: amount and broker, sell what
         left, buy what joined, match with the broker. One button per step, each step's state in words. The rest
         of the orders view folds under "All tools and details" (remembered per device), unchanged inside.
     MO  "Match my orders": the broker's own record of what filled (a trade book or order book file, or the
         Orders screen copied as text) read against this cycle's orders. Each order gets its filled shares and
         average price; what is still open, what was rejected and anything the broker shows that this cycle did
         not ask for are listed. Applying it ticks what filled, records the price paid and the shares actually
         held, so "You and the model" uses the real price and next cycle's sales are sized from the real holding.
         A partial fill offers the rest as one exact order. Kite, Groww, Upstox, Angel One, Dhan, ICICI Direct,
         HDFC Securities, Kotak and any other broker whose file has a symbol (or company name), a side, a
         quantity and a price.
     KR  The return from Kite: mfc-dash.js keeps what each basket sent (_kbPendingSet). When Kite brings the
         member back with status=success, the buys in that basket are marked placed at once, with Undo; sales
         keep their "My sales have filled" step, because a sale's money pays for the buys only once it fills.
   Switches: SIMPLE, MATCH, KITE_RETURN. All three false = the dashboard exactly as v1.1.0 drew it.
   v1.2.1 (markdowns/persona-audit-2026-12-05-homepage-and-dashboard.md, the career-first newbie):
     ORDER_NAMES  an order leads with the company's name; the ticker the broker needs follows, small.
     LIMIT_LATER  market price by default, with no question; "More choices" opens the price choice.
     PLAIN_ORDERS (dashboard.html's mf-v121-dash-flags, read from <html data-plain-orders>) the card's words:
                  "went through" for "filled", "Check what was bought" for "Match", "Everything else".
     GLOSSARY     (the same flag block) DDPI, TPIN and the two prices explain themselves on a tap.
   All four off = v1.2.0. */
(function () {
  'use strict';
  var SIMPLE = true, MATCH = true, KITE_RETURN = true;
  var ORDER_NAMES = true, LIMIT_LATER = true;
  var D = document, W = window;
  function v121(name) { return D.documentElement.getAttribute('data-' + name) === 'on'; }
  // a glossary term (assets/mfc-gloss.js); without the switch or the script, the plain word. A button is an atomic box,
  // so a line may break on either side of it: punctuation that touches the term (pre, post) goes into one no-wrap span
  // with it, or "(TPIN)" can end a line on "(" and start the next on ")".
  function gl(term, label, pre, post) {
    pre = pre || ''; post = post || '';
    return v121('glossary') ? '<span class="gl-nw">' + pre + '<button type="button" class="gl" data-gl="' + term + '" aria-haspopup="dialog" aria-expanded="false">' + label + '</button>' + post + '</span>' : pre + label + post;
  }

  /* ── reading mfc-dash.js's state. Its top-level let/const live in the shared script scope, so they are read
        by name, guarded, never through window. ─────────────────────────────────────────────────────────── */
  function stocks() { try { return (typeof stocksData !== 'undefined' && stocksData) || []; } catch (e) { return []; } }
  function strat() { try { return (typeof currentStrategy !== 'undefined' && currentStrategy) || ''; } catch (e) { return ''; } }
  function cap() { try { return Number(typeof currentCapital !== 'undefined' ? currentCapital : 0) || 0; } catch (e) { return 0; } }
  function demo() { try { return typeof isDemo !== 'undefined' && !!isDemo; } catch (e) { return false; } }
  function fn(name) { return typeof W[name] === 'function' ? W[name] : null; }
  function call(name) { var f = fn(name); if (!f) return undefined; try { return f.apply(null, [].slice.call(arguments, 1)); } catch (e) { return undefined; } }
  function esc(s) { var f = fn('escapeHtml'); return f ? f(s) : String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function money(v) { var f = fn('fmtMoney'); return f ? f(Math.round(v)) : '₹' + Math.round(v).toLocaleString('en-IN'); }
  function px(v) { return '₹' + (Math.round(Number(v) * 100) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); }
  function toast(m, no) { var f = fn('showToast'); if (f) f(m, no); }
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function orders() { var o = call('cycleOrders'); return (o && Array.isArray(o.all)) ? o : { all: [], buys: [], sells: [], holdBack: [] }; }
  function okey(o) { return call('orderKey', o) || ((o.rw ? 'RW:' : o.side === 'SELL' ? 'SELL:' : '') + o.ticker); }
  function placedMap() { return call('loadBought', strat()) || {}; }
  function brokerKey() { return call('getBroker') || 'kite'; }
  function brokerName() { var B = W.BROKERS || {}; return (B[brokerKey()] || {}).name || 'your broker'; }
  function isKite() { return brokerKey() === 'kite'; }
  function cycleSlotKey() {
    try { var k = W._kbSentStoreKey ? W._kbSentStoreKey() : ''; return String(k || strat()).replace(/^mfc_kbsent_/, ''); } catch (e) { return strat(); }
  }
  function refreshAll() {
    call('applySort');
    try { if (W._bookDiff && fn('renderBookChange')) W.renderBookChange(W._bookDiff, stocks()); } catch (e) {}
    call('refreshBoughtProgress');          // ends in refreshKiteBasket(), the order sheet and the sticky bar
    try { if (W.mfcInsight) W.mfcInsight.refresh('ticks'); } catch (e) {}
    renderSX();
  }

  /* ── BROKER_KIT: what each broker can do from this page, and where its record of fills lives. Groww,
        Angel One, Dhan, ICICI Direct, HDFC Securities and Kotak have no public basket a website can fill (checked
        5 Dec 2026: Groww's Trade API is a per-user paid key with no hand-off screen; Dhan's own FAQ says it has
        no basket API), so their step is the numbered order sheet with exact quantities, and MO reads their files.
        Upstox Uplink Business and smallcase Gateway are the two routes to a one-tap basket on those brokers; both
        need the owner's business registration first (Upstox: a developer app and an OAuth code exchange on Apps Script;
        smallcase: partner onboarding for a gateway name and secrets). ─────────────────────────────────────────── */
  var BROKER_KIT = {
    kite:   { file: 'Kite: <b>Orders</b> (select the rows, copy, paste here), or Console: <b>Reports &rarr; Tradebook</b> (download CSV and upload it).' },
    groww:  { file: 'Groww: <b>Stocks &rarr; Orders</b>, copy the executed orders and paste them here; or <b>Reports &rarr; Stocks &rarr; Order history</b> (download and upload).' },
    upstox: { file: 'Upstox: <b>Orders &rarr; Trades</b> (copy and paste), or <b>Reports &rarr; Trade book</b> (download CSV and upload).' },
    angelone: { file: 'Angel One: <b>Orders &rarr; Trade book</b> (copy and paste), or the trade report from <b>Reports</b> (download and upload).' },
    dhan:   { file: 'Dhan: <b>Orders &rarr; Trade book</b> (copy and paste), or <b>Reports &rarr; Trade history</b> (download and upload).' },
    icici:  { file: 'ICICI Direct: <b>Equity &rarr; Trade book</b> (download and upload, or copy and paste).' },
    hdfc:   { file: 'HDFC Securities / HDFC Sky: <b>Trade book</b> (download and upload, or copy and paste).' },
    kotak:  { file: 'Kotak Neo / Kotak Securities: <b>Orders &rarr; Trade book</b> (copy and paste, or download and upload).' },
    other:  { file: 'Your broker&rsquo;s <b>trade book</b> or <b>executed orders</b>, as a file or copied as text. One order per line also works: <code>BUY LENSKART 92 718.35</code>.' }
  };

  /* ════════════════════════════════════════════════════════════════════════════════════════════════════════
     MO · MATCH MY ORDERS
     ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  var STOP = /^(BUY|SELL|B|S|NSE|BSE|NFO|EQ|BE|BZ|SM|ST|CNC|MIS|NRML|MTF|CO|BO|MKT|MARKET|LMT|LIMIT|SL|SLM|SL-M|AMO|REGULAR|DAY|IOC|DELIVERY|INTRADAY|COMPLETE|COMPLETED|EXECUTED|TRADED|FILLED|OPEN|PENDING|REJECTED|CANCELLED|CANCELED|FAILED|EXPIRED|SUCCESS|REQ|RECEIVED|PUT|ORDER|TRIGGER|QTY|PRICE|AVG|LTP|STATUS|TIME|TYPE|INR|RS|ISIN|NA|TOTAL)$/;
  function num(s) {
    var t = String(s == null ? '' : s).replace(/[₹,\s]/g, '').replace(/^Rs\.?/i, '');
    if (!/^-?\d+(\.\d+)?$/.test(t)) return NaN;
    return Number(t);
  }
  function normSym(s) {
    var t = String(s == null ? '' : s).trim().toUpperCase();
    t = t.replace(/^(NSE|BSE)\s*[:_|]\s*/, '').replace(/^NSE_EQ\|/, '');
    t = t.replace(/\.(NS|BO)$/, '').replace(/-(EQ|BE|BZ|SM|ST|IL)$/, '').replace(/\s+(NSE|BSE|EQ)$/, '');
    t = t.replace(/\s+/g, '');
    return /^[A-Z0-9][A-Z0-9&\-]{0,19}$/.test(t) && /[A-Z]/.test(t) ? t : '';
  }
  function normName(s) {
    return String(s == null ? '' : s).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ')
      .replace(/\b(ltd|limited|the|co|company|corp|corporation|inc|pvt|private|india|ind)\b/g, ' ').replace(/\s+/g, ' ').trim();
  }
  function sideOf(v) {
    var t = String(v == null ? '' : v).trim().toUpperCase();
    if (/^(BUY|B|BOUGHT|PURCHASE)$/.test(t)) return 'BUY';
    if (/^(SELL|S|SOLD|SALE)$/.test(t)) return 'SELL';
    return '';
  }
  function statusOf(v) {
    var t = String(v == null ? '' : v).toUpperCase();
    if (!t.trim()) return '';
    if (/REJECT|CANCEL|FAIL|EXPIRE|LAPSE/.test(t)) return 'failed';
    if (/COMPLETE|EXECUT|TRADED|FILLED|SUCCESS/.test(t) && !/PART/.test(t)) return 'filled';
    if (/PART/.test(t)) return 'part';
    if (/OPEN|PEND|TRIGGER|AMO|RECEIVED|VALIDATION|MODIF|QUEUE|PLACED/.test(t)) return 'open';
    return '';
  }
  function splitRow(line, d) {
    if (d === ' ') return line.split(/\s{2,}/).map(function (x) { return x.trim(); });
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var ch = line[i];
      if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
      else if (ch === d && !q) { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out.map(function (x) { return x.trim(); });
  }
  function pickCol(h, res) {
    for (var r = 0; r < res.length; r++) for (var i = 0; i < h.length; i++) if (res[r].test(h[i])) return i;
    return -1;
  }
  var H_SYM  = [/^(symbol|trading ?symbol|tradingsymbol|instrument|ticker|scrip ?(code|symbol)?|nse ?symbol|stock ?symbol|security ?(symbol|code)?|trading symbol)$/];
  var H_NAME = [/^(stock ?name|scrip ?name|security ?name|company ?name|company|name|stock|instrument ?name)$/];
  var H_SIDE = [/^(trade ?type|transaction ?type|txn ?type|buy ?\/ ?sell|b ?\/ ?s|side|action|buy or sell|transaction)$/, /^type$/];
  var H_QTY  = [/^(filled ?qty|filled ?quantity|traded ?qty|traded ?quantity|executed ?qty|executed ?quantity|exec ?qty|fill ?qty|trade ?qty|trade ?quantity)$/,
                /^(qty|quantity|shares|units|no of shares|total ?qty|order ?qty|order ?quantity)$/];
  var H_PX   = [/^(avg ?price|average ?price|avg ?trade ?price|average ?trade ?price|trade ?price|traded ?price|execution ?price|exec ?price|fill ?price|avg ?cost|avg ?rate|rate|net ?rate|market ?rate)$/,
                /^(price)$/];
  var H_VAL  = [/^(value|trade ?value|traded ?value|amount|net ?amount|total ?value|turnover|consideration|gross ?amount|order ?value)$/];
  var H_ST   = [/^(status|order ?status|trade ?status)$/];

  /* One fill line -> {sym, name, side, qty, open, price, status, raw}. Returns null for a line that says nothing. */
  function lineTokens(l) {
    var row = { sym: '', name: '', side: '', qty: NaN, open: 0, price: NaN, status: '', raw: l.slice(0, 90) };
    var s = l.replace(/[₹]/g, ' ').replace(/\bRs\.?/gi, ' ');
    var st = statusOf((s.match(/\b(COMPLETE[D]?|EXECUTED|TRADED|FILLED|OPEN|PENDING|REJECTED|CANCELL?ED|FAILED|EXPIRED|AMO REQ RECEIVED|TRIGGER PENDING|PARTIALLY FILLED)\b/i) || [''])[0]);
    row.status = st;
    var slash = s.match(/(\d[\d,]*)\s*\/\s*(\d[\d,]*)/);            // Kite's "Qty." column: filled / ordered
    // Cells by tab when the line has them, else by spaces; inside a cell "4,530.00" and "1,00,000" are one number,
    // and any other comma or semicolon separates ("PNB,455,146.55").
    var rest = s.replace(/(\d[\d,]*)\s*\/\s*(\d[\d,]*)/, ' ');
    var toks = [];
    (rest.indexOf('\t') > -1 ? rest.split('\t') : [rest]).forEach(function (cell) {
      cell.split(/[\s|]+/).forEach(function (t) {
        if (!t) return;
        if (/^\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(t)) { toks.push(t.replace(/,/g, '')); return; }
        t.split(/[,;]+/).forEach(function (u) { if (u) toks.push(u); });
      });
    });
    var nums = [];
    toks.forEach(function (t) {
      if (!row.side && sideOf(t)) { row.side = sideOf(t); return; }
      if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t) || /^\d{4}-\d{2}-\d{2}/.test(t) || /^\d{1,2}[-\/][A-Za-z0-9]{2,3}[-\/]\d{2,4}$/.test(t)) return;   // times and dates
      var at = t.replace(/^@/, '');
      if (/^\d+(\.\d+)?$/.test(at)) { nums.push({ v: Number(at), dec: at.indexOf('.') > -1, at: t.charAt(0) === '@' }); return; }
      var cand = normSym(t);
      if (!row.sym && cand && !STOP.test(cand) && !/^\d+$/.test(cand)) row.sym = cand;
    });
    if (slash) {
      var f = num(slash[1]), o = num(slash[2]);
      if (f >= 0 && o > 0) { row.qty = f; row.open = st === 'failed' ? 0 : Math.max(0, o - f); }
    }
    if (!(row.qty >= 0)) {
      var q = nums.filter(function (n) { return !n.dec && !n.at && n.v >= 1 && n.v < 1e7; })[0];
      if (q) { row.qty = q.v; nums.splice(nums.indexOf(q), 1); }
    }
    var p = nums.filter(function (n) { return n.at; })[0] || nums.filter(function (n) { return n.dec; })[0] || nums[0];
    if (p && p.v > 0) row.price = p.v;
    if (!row.sym || !(row.qty >= 0)) return null;
    if (row.status === 'open' && !slash) { row.open = row.qty; row.qty = 0; }
    if (row.status === 'failed' && !slash) { row.qty = 0; }
    return row;
  }

  function moParse(text) {
    var res = { rows: [], bad: [], table: false };
    var lines = String(text || '').replace(/^﻿/, '').replace(/\r/g, '').split('\n')
      .map(function (l) { return l.replace(/\s+$/, ''); }).filter(function (l) { return l.trim().length; });
    if (!lines.length) return res;
    // A table: the first of the opening lines that names a symbol-or-name column and a quantity column.
    var head = -1, d = null, cols = null;
    for (var i = 0; i < Math.min(lines.length, 25) && head < 0; i++) {
      var l = lines[i];
      var cands = l.indexOf('\t') > -1 ? ['\t'] : [',', ';', '|', ' '];
      for (var c = 0; c < cands.length; c++) {
        var h = splitRow(l, cands[c]).map(function (x) { return x.toLowerCase().replace(/[_]/g, ' ').replace(/[.()#*:]/g, '').replace(/\s+/g, ' ').trim(); });
        if (h.length < 2) continue;
        var sc = pickCol(h, H_SYM), nc = pickCol(h, H_NAME), qc = pickCol(h, H_QTY);
        if ((sc > -1 || nc > -1) && qc > -1) {
          head = i; d = cands[c];
          cols = { sym: sc, name: nc === sc ? -1 : nc, qty: qc, side: pickCol(h, H_SIDE), px: pickCol(h, H_PX), val: pickCol(h, H_VAL), st: pickCol(h, H_ST) };
          // "Qty." beside "Filled qty": take the filled one
          var fq = pickCol(h, [H_QTY[0]]); if (fq > -1) cols.qty = fq;
          break;
        }
      }
    }
    if (head > -1) {
      res.table = true;
      for (var r = head + 1; r < lines.length; r++) {
        var cell = splitRow(lines[r], d);
        if (cell.length < 2) { res.bad.push(lines[r].slice(0, 60)); continue; }
        var symRaw = cols.sym > -1 ? cell[cols.sym] : '';
        var row = { sym: normSym(symRaw), name: cols.name > -1 ? cell[cols.name] : (cols.sym > -1 && !normSym(symRaw) ? symRaw : ''),
                    side: cols.side > -1 ? sideOf(cell[cols.side]) : '', qty: NaN, open: 0, price: NaN,
                    status: cols.st > -1 ? statusOf(cell[cols.st]) : '', raw: lines[r].slice(0, 90) };
        if (!row.side) cell.some(function (x) { var sd = sideOf(x); if (sd) row.side = sd; return !!sd; });
        var qraw = String(cell[cols.qty] || ''), sl = qraw.match(/^\s*(\d[\d,]*)\s*\/\s*(\d[\d,]*)\s*$/);
        if (sl) { row.qty = num(sl[1]); row.open = row.status === 'failed' ? 0 : Math.max(0, num(sl[2]) - row.qty); }
        else row.qty = Math.abs(num(qraw));
        if (cols.px > -1) row.price = num(cell[cols.px]);
        if (!(row.price > 0) && cols.val > -1 && row.qty > 0) { var v = Math.abs(num(cell[cols.val])); if (v > 0) row.price = v / row.qty; }
        if (/^(total|grand total|net)/i.test(String(cell[0] || '')) || (!row.sym && !row.name)) { if (!/^(total|grand total|net)/i.test(String(cell[0] || ''))) res.bad.push(lines[r].slice(0, 60)); continue; }
        if (!(row.qty >= 0)) { res.bad.push(lines[r].slice(0, 60)); continue; }
        if (row.status === 'open' && !sl) { row.open = row.qty; row.qty = 0; }
        if (row.status === 'failed' && !sl) row.qty = 0;
        res.rows.push(row);
      }
      return res;
    }
    lines.forEach(function (l) { var row = lineTokens(l); if (row) res.rows.push(row); else res.bad.push(l.slice(0, 60)); });
    return res;
  }

  /* The cycle's orders as the targets a fill can land on: every order of the month, ticked or not. */
  function targets() {
    var oc = orders(), list = stocks(), byName = {}, bySym = {};
    var add = function (t, n) {
      if (!t) return;
      bySym[t] = 1;
      var k = normName(n); if (k && !byName[k]) byName[k] = t;
    };
    list.forEach(function (s) { add(String(s.ticker || '').toUpperCase(), s.company_name); });
    (oc.all || []).forEach(function (o) { add(o.ticker, o.name); });
    try { var pp = (W._bookDiff && W._bookDiff.prevPos) || {}; Object.keys(pp).forEach(function (t) { add(String(t).toUpperCase(), (pp[t] || {}).n); }); } catch (e) {}
    return { oc: oc, byName: byName, bySym: bySym };
  }
  function resolveSym(row, T) {
    if (row.sym && T.bySym[row.sym]) return row.sym;
    var n = normName(row.name || ''), key;
    if (n && T.byName[n]) return T.byName[n];
    if (n && n.length >= 4) {
      for (key in T.byName) if (key.indexOf(n) === 0 || n.indexOf(key) === 0) return T.byName[key];
    }
    if (!row.sym && row.raw) {                                     // a name in a free line: "Lenskart Solutions 92 718.35"
      var rn = normName(row.raw.replace(/[\d.,\/@₹]+/g, ' '));
      for (key in T.byName) if (key.length >= 4 && rn.indexOf(key) > -1) return T.byName[key];
    }
    return row.sym || '';
  }

  /* Fills summed per side and symbol: shares, the average price they filled at, what is still open, rejections. */
  function moAggregate(parsed, T) {
    var agg = {}, unknown = [];
    parsed.rows.forEach(function (r) {
      var sym = resolveSym(r, T);
      if (!sym) { unknown.push(r.raw); return; }
      var k = (r.side || '?') + ':' + sym, a = agg[k] || (agg[k] = { sym: sym, side: r.side || '', qty: 0, val: 0, open: 0, failed: 0, nopx: 0 });
      if (r.qty > 0) { a.qty += r.qty; if (r.price > 0) a.val += r.qty * r.price; else a.nopx += r.qty; }
      a.open += r.open || 0;
      if (r.status === 'failed' && !(r.qty > 0)) a.failed++;
    });
    Object.keys(agg).forEach(function (k) { var a = agg[k], priced = a.qty - a.nopx; a.avg = priced > 0 ? a.val / priced : 0; });
    return { agg: agg, unknown: unknown };
  }

  /* Each of the cycle's orders against the broker's record. */
  function moReconcile(parsed) {
    var T = targets(), A = moAggregate(parsed, T), used = {}, out = { rows: [], extra: [], unknown: A.unknown, bad: parsed.bad };
    var placed = placedMap();
    (T.oc.all || []).forEach(function (o) {
      var k1 = o.side + ':' + o.ticker, k2 = '?:' + o.ticker, a = A.agg[k1] || (A.agg[k2] && !used[k2] ? A.agg[k2] : null);
      if (a) used[A.agg[k1] ? k1 : k2] = 1;
      var r = { o: o, key: okey(o), want: Number(o.qty) || 0, got: a ? a.qty : 0, avg: a ? a.avg : 0, open: a ? a.open : 0,
                failed: a ? a.failed : 0, was: !!placed[okey(o)] };
      r.state = !a ? 'none'
              : r.got > 0 && r.want > 0 && r.got === r.want ? 'exact'
              : r.got > 0 && !(r.want > 0) ? 'exact'
              : r.got > r.want ? 'more'
              : r.got > 0 ? 'part'
              : r.open > 0 ? 'open'
              : r.failed ? 'failed' : 'none';
      out.rows.push(r);
    });
    Object.keys(A.agg).forEach(function (k) { if (!used[k]) out.extra.push(A.agg[k]); });
    out.counts = out.rows.reduce(function (c, r) { c[r.state] = (c[r.state] || 0) + 1; return c; }, {});
    return out;
  }

  /* Apply: ticks, the price paid, and the shares actually held in this cycle's record. */
  function moApply(rec) {
    var map = placedMap(), now = new Date().toISOString(), n = 0;
    var hist = call('_loadBookHist') || {}, sk = call('_bookHistStrat', (W._currentSub || {}).strategy), slot = hist[sk];
    var pos = slot && slot.cur && slot.cur.pos, posDirty = false;
    rec.rows.forEach(function (r) {
      var o = r.o, t = o.ticker;
      if (r.state === 'open' && o.side !== 'SELL' && !o.rw) {            // placed, waiting to fill (an AMO before the open)
        if (!map[r.key]) { map[r.key] = { p: Number(o.price) || 0, q: r.open || r.want, t: now, src: 'broker-open' }; n++; }
        return;
      }
      if (r.state === 'failed' && map[r.key]) {                         // the broker rejected it: open it again
        delete map[r.key]; n++;
        if (o.rw) call('_rwSyncTicks', r.key, false);
        return;
      }
      if (!(r.got > 0)) return;
      if (o.rw || o.side === 'SELL') map[r.key] = true;
      else map[r.key] = { p: Math.round((r.avg || Number(o.price) || 0) * 100) / 100, q: r.got, t: now, src: 'broker' };
      n++;
      if (pos && pos[t] && !(o.side === 'SELL' && !o.rw)) {
        var held = o.rw ? (o.side === 'SELL' ? Math.max(0, (Number(o.from) || 0) - r.got) : (Number(o.from) || 0) + r.got) : r.got;
        if (held > 0 && pos[t].held !== held) { pos[t].held = held; pos[t].qty = held; posDirty = true; }
      }
      if (o.rw) call('_rwSyncTicks', r.key, true);
    });
    call('saveBought', strat(), map);
    if (posDirty) { call('_saveBookHist', hist); call('bookHistPush', sk, slot); }
    lsSet('mfc_match_' + cycleSlotKey(), JSON.stringify({ t: Date.now(), exact: rec.counts.exact || 0, part: (rec.counts.part || 0) + (rec.counts.more || 0),
      none: (rec.counts.none || 0) + (rec.counts.failed || 0), open: rec.counts.open || 0, n: rec.rows.length }));
    refreshAll();
    return n;
  }

  /* The rest of a partial fill, as one exact order: a one-order Kite basket, or a line to copy for any other broker. */
  function sendRest(side, ticker, qty, price) {
    if (!(qty > 0)) return;
    if (fn('_mfOrdersPaused') && W._mfOrdersPaused()) return;
    var o = { side: side, ticker: ticker, qty: qty, price: price };
    if (isKite() && fn('_kbRow') && fn('_kbSubmit')) {
      call('_kbPendingSet', [o]);
      if (!W._kbSubmit([W._kbRow(o)])) { try { localStorage.removeItem('mfc_kb_pending'); } catch (e) {} return; }
      toast('Opening ' + side.toLowerCase() + ' ' + qty + ' ' + ticker + ' on Kite');
      return;
    }
    var line = side + ' ' + ticker + ' ' + qty;
    var cp = fn('copyText');
    if (cp) cp(line).then(function () { toast('Copied ' + line); });
  }

  // ── the sheet ────────────────────────────────────────────────────────────────────────────────────────
  var lastRec = null;
  function sheet() {
    var sh = D.getElementById('mo-sheet');
    if (sh) return sh;
    sh = D.createElement('div');
    sh.id = 'mo-sheet'; sh.className = 'mo-sheet'; sh.hidden = true;
    sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-labelledby', 'mo-h');
    sh.innerHTML =
      '<div class="mo-panel">' +
        '<div class="mo-top"><h2 id="mo-h">Match my orders</h2><button type="button" class="mo-x" aria-label="Close">&times;</button></div>' +
        '<p class="mo-lead">Set this month&rsquo;s exact shares and prices from what your broker actually filled. Nothing leaves this page.</p>' +
        '<p class="mo-how" id="mo-how"></p>' +
        '<textarea id="mo-text" class="mo-text" rows="6" spellcheck="false" autocapitalize="off" autocomplete="off" ' +
          'placeholder="Paste your broker&rsquo;s executed orders or trade book here&#10;BUY LENSKART 92 718.35&#10;SELL PAYTM 40 1,012.50"></textarea>' +
        '<div class="mo-acts">' +
          '<label class="mo-file"><input type="file" id="mo-file" accept=".csv,.txt,.tsv,text/csv,text/plain"><span>Upload a CSV file</span></label>' +
          '<button type="button" class="mo-go" id="mo-read">Check against this month</button>' +
        '</div>' +
        '<div id="mo-out" class="mo-out" aria-live="polite"></div>' +
      '</div>';
    D.body.appendChild(sh);
    sh.addEventListener('click', function (e) {
      if (e.target === sh) return close();
      var b = e.target.closest && e.target.closest('button');
      if (!b) return;
      if (b.classList.contains('mo-x')) return close();
      if (b.id === 'mo-read') return read();
      if (b.id === 'mo-apply' && lastRec) {
        var n = moApply(lastRec);
        toast(n ? 'Matched: ' + n + ' order' + (n === 1 ? '' : 's') + ' set from ' + brokerName() + '’s record' : 'Nothing to set');
        drawResult(lastRec, true);
        return;
      }
      if (b.hasAttribute('data-rest')) {
        var p = b.getAttribute('data-rest').split('|');
        sendRest(p[0], p[1], Number(p[2]), Number(p[3]) || 0);
      }
    });
    sh.querySelector('#mo-file').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      if (/\.xlsx?$/i.test(f.name)) { out('<p class="mo-warn">That is an Excel file. Open it and save it as CSV, or copy the rows and paste them above.</p>'); return; }
      var rd = new FileReader();
      rd.onload = function () { D.getElementById('mo-text').value = String(rd.result || ''); read(); };
      rd.readAsText(f);
    });
    D.addEventListener('keydown', function (e) {
      var s = D.getElementById('mo-sheet');
      if (s && !s.hidden && e.key === 'Escape') { e.preventDefault(); close(); }
    });
    return sh;
  }
  function out(html) { var o = D.getElementById('mo-out'); if (o) o.innerHTML = html; }
  function open(prefill) {
    if (!MATCH) return;
    var sh = sheet();
    var how = D.getElementById('mo-how');
    if (how) how.innerHTML = (BROKER_KIT[brokerKey()] || BROKER_KIT.other).file;
    if (prefill != null) D.getElementById('mo-text').value = prefill;
    sh._opener = D.activeElement;
    sh.hidden = false;
    D.documentElement.classList.add('mo-open');
    if (prefill) read(); else { out(''); setTimeout(function () { try { D.getElementById('mo-text').focus({ preventScroll: true }); } catch (e) {} }, 40); }
  }
  function close() {
    var sh = D.getElementById('mo-sheet');
    if (!sh || sh.hidden) return;
    sh.hidden = true;
    D.documentElement.classList.remove('mo-open');
    try { if (sh._opener && sh._opener.focus) sh._opener.focus(); } catch (e) {}
  }
  function read() {
    var txt = (D.getElementById('mo-text') || {}).value || '';
    var parsed = moParse(txt);
    if (!parsed.rows.length) { out('<p class="mo-warn">No orders could be read. Paste the executed orders or the trade book, with a symbol (or company name), the shares and the price on each line.</p>'); lastRec = null; return; }
    lastRec = moReconcile(parsed);
    drawResult(lastRec, false);
  }
  var LABEL = { exact: 'Filled exactly', more: 'More than asked', part: 'Part filled', open: 'Placed, not filled yet', failed: 'Rejected or cancelled', none: 'Not in your broker’s list' };
  function drawResult(rec, applied) {
    var c = rec.counts, nOk = (c.exact || 0);
    var rows = rec.rows.map(function (r) {
      var o = r.o, diff = r.want - r.got;
      var rest = (r.state === 'part' && diff > 0)
        ? '<button type="button" class="mo-rest" data-rest="' + esc(o.side + '|' + o.ticker + '|' + diff + '|' + (r.avg || o.price || 0)) + '">' +
            (isKite() ? (o.side === 'SELL' ? 'Sell' : 'Buy') + ' the other ' + diff + ' on Kite' : 'Copy the other ' + diff) + '</button>' : '';
      return '<tr class="mo-s-' + r.state + '"><td><span class="mo-side ' + (o.side === 'SELL' ? 'is-sell' : 'is-buy') + '">' + esc(o.rw ? (o.side === 'SELL' ? 'TRIM' : 'ADD') : o.side) + '</span> <b>' + esc(o.ticker) + '</b></td>' +
        '<td class="mo-n mo-ask">' + (r.want || '—') + '</td>' +
        '<td class="mo-n">' + (r.got || (r.open ? '0 <small>(' + r.open + ' open)</small>' : '—')) + '</td>' +
        '<td class="mo-n">' + (r.avg > 0 ? px(r.avg) : '—') + '</td>' +
        '<td class="mo-stc"><span class="mo-st">' + esc(LABEL[r.state]) + '</span>' + rest + '</td></tr>';
    }).join('');
    var extra = rec.extra.length ? '<p class="mo-note"><b>Also in your broker&rsquo;s list, not in this month&rsquo;s orders:</b> ' +
      rec.extra.map(function (a) { return esc((a.side || '') + ' ' + a.sym + ' ' + a.qty); }).join(', ') + '. Left as they are.</p>' : '';
    var nn = (c.none || 0);
    var none = nn ? '<p class="mo-note">' + nn + ' order' + (nn === 1 ? ' is' : 's are') + ' not in what you pasted, so ' + (nn === 1 ? 'it keeps its' : 'they keep their') + ' tick as it is. A rejected one is opened again so you can re-send it.</p>' : '';
    var unk = rec.unknown.length + rec.bad.length;
    var skipped = unk ? '<p class="mo-note">' + unk + ' line' + (unk === 1 ? '' : 's') + ' could not be matched to a stock and ' + (unk === 1 ? 'was' : 'were') + ' left out.</p>' : '';
    var head = '<p class="mo-sum"><b>' + nOk + ' of ' + rec.rows.length + '</b> filled exactly' +
      ((c.part || 0) + (c.more || 0) ? ' · <b>' + ((c.part || 0) + (c.more || 0)) + '</b> filled differently' : '') +
      (c.open ? ' · <b>' + c.open + '</b> waiting to fill' : '') +
      ((c.none || 0) + (c.failed || 0) ? ' · <b>' + ((c.none || 0) + (c.failed || 0)) + '</b> not filled' : '') + '</p>';
    var act = applied
      ? '<p class="mo-done">Done. Ticks, prices and the shares you hold now follow ' + esc(brokerName()) + '&rsquo;s record; next month&rsquo;s sales are sized from them.</p>'
      : '<button type="button" class="mo-go" id="mo-apply">Use these numbers</button>' +
        '<p class="mo-fine">Ticks what filled, records the average price you paid and the shares you hold. You can still change any tick by hand.</p>';
    out(head + '<div class="mo-tw"><table class="mo-t"><thead><tr><th>Order</th><th class="mo-n mo-ask">Asked</th><th class="mo-n">Filled</th><th class="mo-n">Avg price</th><th></th></tr></thead><tbody>' +
      rows + '</tbody></table></div>' + extra + none + skipped + act);
  }

  /* ════════════════════════════════════════════════════════════════════════════════════════════════════════
     KR · THE RETURN FROM KITE
     ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  var krDone = false;
  function kiteReturn() {
    if (!KITE_RETURN || krDone) return;
    var R = W._kbReturn;
    if (!R || !R.pending || R.status !== 'success' || !stocks().length) return;
    if (R.pending.s && fn('_kbSentStoreKey') && R.pending.s !== W._kbSentStoreKey()) { krDone = true; return; }
    krDone = true;
    var map = placedMap(), now = new Date().toISOString(), buys = [], sells = 0, undo = {};
    R.pending.o.forEach(function (o) {
      if (o.side === 'SELL') { sells++; return; }
      if (map[o.k]) return;
      undo[o.k] = 1;
      map[o.k] = o.rw ? true : { p: Number(o.p) || 0, q: Number(o.q) || 0, t: now, src: 'kite-basket' };
      buys.push(o);
      if (o.rw) call('_rwSyncTicks', o.k, true);
    });
    if (buys.length) call('saveBought', strat(), map);
    refreshAll();
    banner(buys, sells, undo);
    // the member came back to finish the month: open the orders view if anything is left to do there
    try {
      var left = (orders().all || []).filter(function (o) { return !placedMap()[okey(o)]; }).length;
      var ob = D.querySelector('#mi-modes button[data-m="orders"]');
      if ((left || sells) && ob && D.documentElement.getAttribute('data-dmode') !== 'orders') ob.click();
    } catch (e) {}
  }
  function banner(buys, sells, undo) {
    var host = D.getElementById('sx-card');
    var b = D.getElementById('kr-banner') || D.createElement('div');
    b.id = 'kr-banner'; b.className = 'kr-banner'; b.setAttribute('role', 'status');
    var msg = buys.length
      ? '<b>Back from Kite.</b> ' + buys.length + ' buy' + (buys.length === 1 ? '' : 's') + ' marked as placed.'
      : v121('plain-orders')
        ? '<b>Back from Kite.</b> Your ' + sells + ' sale' + (sells === 1 ? ' is' : 's are') + ' with Zerodha. Once ' + (sells === 1 ? 'it has' : 'they have') + ' gone through, press <b>My sales went through</b> and the buys open.'
        : '<b>Back from Kite.</b> Your ' + sells + ' sale' + (sells === 1 ? ' is' : 's are') + ' with Zerodha. Once ' + (sells === 1 ? 'it has' : 'they have') + ' filled, press <b>My sales have filled</b> and the buys open.';
    b.innerHTML = '<span>' + msg + '</span>' +
      (buys.length ? '<button type="button" data-kr="undo">Undo</button>' : '') +
      (MATCH ? '<button type="button" data-kr="match">Match exact fills</button>' : '') +
      '<button type="button" data-kr="x" aria-label="Dismiss">&times;</button>';
    b.onclick = function (e) {
      var t = e.target.closest && e.target.closest('button[data-kr]');
      if (!t) return;
      var a = t.getAttribute('data-kr');
      if (a === 'undo') {
        var m = placedMap();
        Object.keys(undo).forEach(function (k) { delete m[k]; call('_rwSyncTicks', k, false); });
        call('saveBought', strat(), m);
        refreshAll();
        toast('Undone: those orders are open again');
      }
      if (a === 'match') open();
      b.remove();
    };
    if (host && host.parentNode) host.parentNode.insertBefore(b, host);
    else { var root = D.querySelector('#state-dashboard .container'); if (root) root.insertBefore(b, root.firstChild); }
  }

  /* ════════════════════════════════════════════════════════════════════════════════════════════════════════
     SX · THIS MONTH, STEP BY STEP
     ════════════════════════════════════════════════════════════════════════════════════════════════════════ */
  var FOLD_KEY = 'mfc_sx_all', amtEdit = false, otMore = false;   // otMore: v1.2.1 LIMIT_LATER, "More choices" pressed
  function foldOpen() { return lsGet(FOLD_KEY) === '1'; }
  function setFold(on) {
    lsSet(FOLD_KEY, on ? '1' : '0');
    D.documentElement.setAttribute('data-sx-all', on ? 'on' : 'off');
    var t = D.getElementById('sx-all'); if (t) t.setAttribute('aria-expanded', String(on));
    renderSX();
  }
  function limitOn() { return fn('kbOrderType') && W.kbOrderType() === 'LIMIT'; }
  function limitOf(o) { var p = fn('kbLimitPrice') ? W.kbLimitPrice(o) : 0; return p > 0 ? p : 0; }
  /* v1.2.1 ORDER_NAMES — the company's short name: the order's own, else last month's position (_bookPos writes
     `n`), else the list. Labels only: every key, tick, copy line and quantity still reads the ticker. */
  function coName(o) {
    if (!ORDER_NAMES || !o) return '';
    var t = String(o.ticker || ''), nm = o.name ? String(o.name) : '';
    if (!nm) { try { nm = ((((W._bookDiff && W._bookDiff.prevPos) || {})[t]) || {}).n || ''; } catch (e) {} }
    if (!nm) {
      var s = stocks().filter(function (x) { return String(x.ticker || '').toUpperCase() === t.toUpperCase(); })[0];
      nm = (s && s.company_name) || '';
    }
    nm = String(nm).replace(/\s+/g, ' ').trim().replace(/[\s,]+(?:Ltd\.?|Limited)$/i, '');
    return nm && /[a-z]/.test(nm) && nm.toUpperCase() !== t.toUpperCase() ? nm : '';
  }
  function shares(n) { return Number(n).toLocaleString('en-IN') + ' share' + (n === 1 ? '' : 's'); }
  function chip(o, placed) {
    var lp = limitOn() ? limitOf(o) : 0, nm = coName(o);
    if (nm) return '<li class="sx-o sx-o-nm' + (placed ? ' is-done' : '') + '"><b title="' + esc(nm) + '">' + esc(nm) + '</b> <span>' +
      (o.qty > 0 ? shares(o.qty) : '?') + (lp ? ' @ ' + esc(px(lp)) : '') + '</span> <small class="sx-tk">' + esc(o.ticker) + '</small></li>';
    return '<li class="sx-o' + (placed ? ' is-done' : '') + '"><b>' + esc(o.ticker) + '</b> <span>' + (o.qty > 0 ? Number(o.qty).toLocaleString('en-IN') : '?') +
      (lp ? ' @ ' + esc(px(lp)) : '') + '</span></li>';
  }
  /* A broker without a basket (Groww, Upstox, a bank's broker, any other): each order is a line with its exact
     quantity, the broker's own link or a Copy, and the same tick the order sheet and the picks table write. */
  function rowHtml(o, placed) {
    var lp = limitOn() ? limitOf(o) : 0;
    var k = okey(o), line = o.ticker + (o.qty > 0 ? ' ' + o.qty : '') + (lp ? ' @ ' + lp.toFixed(2) : '');
    var ctl = fn('_osRowControl') ? W._osRowControl(o, line) : '';
    var nm = coName(o);
    return '<li class="sx-r' + (placed ? ' is-done' : '') + '"><span class="sx-r-t"><b' + (nm ? ' title="' + esc(nm) + '">' + esc(nm) : '>' + esc(o.ticker)) + '</b> <span>' +
      (o.qty > 0 ? shares(o.qty) : 'the shares you hold') + (lp ? ' &middot; limit ' + esc(px(lp)) : '') + '</span>' +
      (nm ? ' <small class="sx-tk">' + esc(o.ticker) + '</small>' : '') + '</span>' + ctl +
      '<label class="sx-tick"><input type="checkbox" data-okey="' + esc(k) + '"' + (placed ? ' checked' : '') +
      ' onchange="toggleSheetOrder(this)" aria-label="' + esc((o.side === 'SELL' ? 'Sold: ' : 'Placed: ') + line) + '"><span>' +
      (o.side === 'SELL' ? 'Sold' : 'Placed') + '</span></label></li>';
  }
  function stepHtml(n, title, sub, list, state, action) {
    return '<li class="sx-step is-' + state + '">' +
      '<span class="sx-num" aria-hidden="true">' + (state === 'done' ? '&#10003;' : n) + '</span>' +
      '<div class="sx-body"><div class="sx-h">' + title + '</div>' + (sub ? '<p class="sx-sub">' + sub + '</p>' : '') +
      (list ? '<ul class="sx-list' + (/class="sx-r/.test(list) ? ' is-rows' : '') + '">' + list + '</ul>' : '') + (action || '') + '</div></li>';
  }
  function renderSX() {
    if (!SIMPLE) return;
    var root = D.querySelector('#state-dashboard .container');
    if (!root || !stocks().length) return;
    var card = D.getElementById('sx-card');
    if (!card) {
      card = D.createElement('section');
      card.id = 'sx-card'; card.className = 'sx-card'; card.setAttribute('data-mfm', 'orders');
      card.setAttribute('aria-labelledby', 'sx-title');
      var modes = D.getElementById('mi-modes'), hero = root.querySelector('.dash-hero');
      var ref = modes || hero;
      if (ref && ref.parentNode) ref.parentNode.insertBefore(card, ref.nextSibling); else root.insertBefore(card, root.firstChild);
      card.addEventListener('click', onSX);
      card.addEventListener('change', onSXChange);
    } else {
      // keep it straight under the view switch (mfc-insight.js may add the switch after this card), a Kite line between
      var mm = D.getElementById('mi-modes'), kr = D.getElementById('kr-banner'), prev = card.previousElementSibling;
      if (mm && prev !== mm && !(kr && prev === kr && kr.previousElementSibling === mm)) {
        mm.parentNode.insertBefore(card, mm.nextSibling);
        if (kr) mm.parentNode.insertBefore(kr, card);
      }
    }
    D.documentElement.setAttribute('data-sx', 'on');
    D.documentElement.setAttribute('data-sx-all', foldOpen() ? 'on' : 'off');

    var oc = orders(), placed = placedMap(), plan = call('kiteBasketPlan') || { live: [], buysWait: false, openN: 0 };
    var B = W.BROKERS || {}, bk = brokerKey(), entered = !!W._capEntered || demo();
    var sells = (oc.all || []).filter(function (o) { return o.side === 'SELL'; });
    var buys = (oc.all || []).filter(function (o) { return o.side !== 'SELL'; });
    var sellsLeft = sells.filter(function (o) { return !placed[okey(o)]; });
    var buysLeft = buys.filter(function (o) { return !placed[okey(o)] && o.qty >= 1; });
    var buyVal = buysLeft.reduce(function (s, o) { return s + o.qty * (Number(o.price) || 0); }, 0);
    var sellBaskets = (plan.live || []).filter(function (x) { return x.kind === 'sell'; });
    var sellSent = sells.length > 0 && ((plan.waitFor && plan.waitFor !== 'send') ||
      (sellBaskets.length > 0 && sellBaskets.every(function (x) { return x.state === 'sent'; })));
    var needMode = !!call('needsOrderChoice');
    var match = null; try { match = JSON.parse(lsGet('mfc_match_' + cycleSlotKey()) || 'null'); } catch (e) {}
    var month = new Date().toLocaleDateString('en-GB', { month: 'long', timeZone: 'Asia/Kolkata' });
    var keep = 0; try { keep = (W._bookDiff && W._bookDiff.known) ? (W._bookDiff.held || []).length : 0; } catch (e) {}

    var opts = Object.keys(B).map(function (k) { return '<option value="' + esc(k) + '"' + (k === bk ? ' selected' : '') + '>' + esc(B[k].name) + '</option>'; }).join('');
    var P = v121('plain-orders');   // v1.2.1 PLAIN_ORDERS
    // v1.2.1 LIMIT_LATER: no price question until the member asks for one, or has already chosen a limit
    var otShut = LIMIT_LATER && !limitOn() && !otMore;
    var head =
      '<div class="sx-head"><h2 id="sx-title">This month, step by step</h2>' +
      '<p class="sx-lead">' + (oc.all.length
        ? (sells.length
          ? (P ? 'Sell the ' + sells.length + ' that left the list, then buy the ' + buys.length + ' that joined.' + (keep ? ' The other ' + keep + ' stay as they are: nothing to do.' : '')
               : 'Sell ' + sells.length + ' that left, then buy ' + buys.length + (keep ? '. The other ' + keep + ' stay as they are.' : '.'))
          : 'Buy ' + buys.length + ' at your amount.')
        : 'Nothing to place this month.') + '</p></div>' +
      '<div class="sx-meta">' +
        (entered && !amtEdit
          ? '<div class="sx-f"><span>Amount</span><span class="sx-amt"><b>' + esc(money(cap())) + '</b>' +
              '<button type="button" class="sx-link" data-sx="amt-edit">Change</button></span></div>'
          : '<div class="sx-f"><label for="sx-amt-in">Amount</label><span class="sx-amt"><span class="sx-rs" aria-hidden="true">₹</span>' +
              '<input id="sx-amt-in" class="sx-amt-in" type="text" inputmode="numeric" autocomplete="off" value="' + esc((fn('fmtNum') ? W.fmtNum(cap()) : String(cap()))) + '">' +
              '<button type="button" class="sx-go sx-amt-go" data-sx="amt-set">' + (entered ? 'Save' : 'Use this amount') + '</button></span></div>') +
        '<div class="sx-f"><label for="sx-broker">Broker</label><select id="sx-broker" class="sx-sel" data-sx="broker">' + opts + '</select></div>' +
        (!fn('kbOrderType') ? ''
          : otShut
          ? '<div class="sx-f sx-ot sx-ot-later"><span>Price</span><span class="sx-ot-v">' + gl('mktprice', 'At market price') + '</span>' +
            '<button type="button" class="sx-link" data-sx="ot-more" aria-expanded="false">More choices</button></div>'
          : '<div class="sx-f sx-ot"><span>Price</span><span class="sx-seg" role="group" aria-label="Order price">' +
          '<button type="button" data-sx="ot-MARKET" aria-pressed="' + String(!limitOn()) + '">' + (P ? 'At market price' : 'Market') + '</button>' +
          '<button type="button" data-sx="ot-LIMIT" aria-pressed="' + String(limitOn()) + '">' + (P ? 'Only at today&rsquo;s price' : 'Limit at today&rsquo;s price') + '</button></span>' +
          '<small class="sx-ot-n">' + (P
            ? (limitOn() ? 'Each order waits for today&rsquo;s price. If the price moves away, it may not go through, and you place it again.' : 'Each order buys or sells the exact number of shares at the going price.')
            : (limitOn() ? 'Each order carries its exact count and price; one may not fill if the price moves.' : 'Each order carries its exact count and fills at the market price.')) + '</small></div>') +
      '</div>';

    var steps = [];
    var n = 1;
    if (needMode) {
      steps.push(stepHtml(n++, 'Do you still hold last month&rsquo;s stocks?', 'Your orders depend on it.', '', 'now',
        '<div class="sx-btns"><button type="button" class="sx-go" data-sx="mode-rebal">Yes, just the changes</button>' +
        '<button type="button" class="sx-alt" data-sx="mode-fresh">No, buy the whole list</button>' +
        '<button type="button" class="sx-alt" data-sx="all">Only some</button></div>'));
    }
    var kite = bk === 'kite';
    if (sells.length) {
      var sState = !sellsLeft.length ? 'done' : (needMode ? 'later' : 'now');
      var sSub = !sellsLeft.length ? 'Sold.'
        : sellSent ? (P
          ? 'Sent to Zerodha.' + (plan.waitFor === 'amo' ? ' They go through when the market next opens; once they have, the buys open.' : ' Once they have gone through, the buys open.')
          : 'Sent to Zerodha' + (plan.waitFor === 'amo' ? ' as after-market orders: they reach the exchange at the next open.' : '.') + ' Once they have filled, the buys open.')
        : P ? 'Sell first: that money pays for the buys. Your demat has to approve each sale, either once for good (a form called ' + gl('ddpi', 'DDPI', '', ')') + ' or on the day with a PIN and an OTP ' + gl('tpin', 'TPIN', '(', ').')
        : 'Sell first: their money pays for the buys. A sale needs your demat&rsquo;s OK: a DDPI given once, or the TPIN and an OTP on the day.';
      var sAct = !sellsLeft.length ? ''
        : sellSent ? '<div class="sx-btns"><button type="button" class="sx-go" data-sx="filled">' + (P ? 'My sales went through' : 'My sales have filled') + '</button>' + (kite ? '<button type="button" class="sx-alt" data-sx="sell">Send again</button>' : '') + '</div>'
        : kite ? '<div class="sx-btns"><button type="button" class="sx-go" data-sx="sell"' + (needMode ? ' disabled' : '') + '>Sell ' + sellsLeft.length + ' on Kite</button></div>'
        : '<div class="sx-btns"><button type="button" class="sx-alt" data-sx="copy">Copy the list</button></div>';
      steps.push(stepHtml(n++, 'Sell ' + sells.length, sSub, sells.map(function (o) { return kite || needMode || !sellsLeft.length ? chip(o, !!placed[okey(o)]) : rowHtml(o, !!placed[okey(o)]); }).join(''), sState, sAct));
    }
    if (buys.length) {
      var wait = sellsLeft.length > 0;
      var bState = !buysLeft.length ? 'done' : (wait || needMode) ? 'later' : 'now';
      var bSub = !buysLeft.length ? 'Placed.'
        : wait ? (P ? 'Opens once your sales go through.' : 'Opens once your sales have filled.')
        : 'About ' + esc(money(buyVal)) + (sells.length ? ', paid for by the sales.' : '. It has to be in your trading account first.');
      var bAct = !buysLeft.length ? ''
        : kite ? '<div class="sx-btns"><button type="button" class="sx-go" data-sx="buy"' + (wait || needMode ? ' disabled' : '') + '>Buy ' + buysLeft.length + ' on Kite</button></div>'
        : (wait || needMode) ? '' : '<div class="sx-btns"><button type="button" class="sx-alt" data-sx="copy">Copy the list</button></div>';
      steps.push(stepHtml(n++, 'Buy ' + buys.length, bSub, buys.map(function (o) { return kite || wait || needMode || !buysLeft.length ? chip(o, !!placed[okey(o)]) : rowHtml(o, !!placed[okey(o)]); }).join(''), bState, bAct));
    }
    if (MATCH && oc.all.length) {
      var allDone = !sellsLeft.length && !buysLeft.length;
      var mState = match && match.n && match.exact === match.n ? 'done' : allDone ? 'now' : 'later';
      var mSub = match && match.n
        ? (P
          ? (match.exact === match.n ? 'Checked against ' + esc(brokerName()) + ': all ' + match.n + ' went through exactly.' : 'Checked: ' + match.exact + ' of ' + match.n + ' exact' + (match.part ? ', ' + match.part + ' different' : '') + (match.none ? ', ' + match.none + ' did not go through' : '') + (match.open ? ', ' + match.open + ' waiting' : '') + '.')
          : (match.exact === match.n ? 'Matched with ' + esc(brokerName()) + ': all ' + match.n + ' filled exactly.' : 'Matched: ' + match.exact + ' of ' + match.n + ' exact' + (match.part ? ', ' + match.part + ' different' : '') + (match.none ? ', ' + match.none + ' not filled' : '') + (match.open ? ', ' + match.open + ' waiting' : '') + '.'))
        : P ? 'Paste or upload the order list from ' + esc(brokerName()) + '. The dashboard then uses the shares and prices you actually got.'
        : 'Paste or upload ' + esc(brokerName()) + '&rsquo;s list of executed orders. The dashboard then uses your real shares and prices.';
      steps.push(stepHtml(n++, P ? 'Check what was bought' : 'Match with ' + esc(brokerName()), mSub, '', mState,
        '<div class="sx-btns"><button type="button" class="' + (mState === 'now' ? 'sx-go' : 'sx-alt') + '" data-sx="match">' + (P ? 'Check my orders' : 'Match my orders') + '</button></div>'));
    }
    card.innerHTML = head + '<ol class="sx-steps">' + steps.join('') + '</ol>' +
      '<button type="button" class="sx-all" id="sx-all" data-sx="fold" aria-expanded="' + String(foldOpen()) + '">' +
        (v121('plain-orders')
          ? (foldOpen() ? 'Hide everything else' : 'Everything else') + ' <small>' + (foldOpen() ? '' : 'the full list, costs, set-up, adding or taking out money. Most months you won&rsquo;t need it.')
          : (foldOpen() ? 'Hide tools and details' : 'All tools and details') + '<small>' + (foldOpen() ? '' : 'the picks table, costs, set-up, add or take out money, holdings')) + '</small></button>';
    card.hidden = false;
  }
  function onSXChange(e) {
    var t = e.target;
    if (t && t.getAttribute('data-sx') === 'broker') { call('setBroker', t.value); renderSX(); }
  }
  function onSX(e) {
    var b = e.target.closest && e.target.closest('button[data-sx]');
    if (!b || b.disabled) return;
    var a = b.getAttribute('data-sx');
    if (a === 'fold') return setFold(!foldOpen());
    if (a === 'amount') { if (!foldOpen()) setFold(true); return call('abarEditCapital'); }
    if (a === 'ot-MARKET' || a === 'ot-LIMIT') { call('setKbOrderType', a.slice(3)); return renderSX(); }
    if (a === 'ot-more') {   // v1.2.1 LIMIT_LATER: open the price choice, keep focus on it
      otMore = true; renderSX();
      var sg = D.querySelector('#sx-card [data-sx="ot-MARKET"]'); if (sg) { try { sg.focus(); } catch (x) {} }
      return;
    }
    if (a === 'amt-edit') { amtEdit = true; renderSX(); var i = D.getElementById('sx-amt-in'); if (i) { try { i.focus(); i.select(); } catch (x) {} } return; }
    if (a === 'amt-set') {
      var inp = D.getElementById('sx-amt-in'), v = fn('parseINR') ? W.parseINR(inp && inp.value) : Number(String(inp && inp.value).replace(/\D/g, ''));
      if (!(v > 0)) { toast('Enter the amount you are putting into this book', 1); return; }
      amtEdit = false;
      call('setCapital', v, null, false);
      call('refreshBoughtProgress');
      toast('Every order is now sized to ' + money(cap()));
      return renderSX();
    }
    if (a === 'mode-rebal') { call('setOrderMode', 'rebal'); return renderSX(); }
    if (a === 'mode-fresh') { call('setOrderMode', 'fresh'); return renderSX(); }
    if (a === 'all') { if (!foldOpen()) setFold(true); return call('abarGoToOrderMode'); }
    if (a === 'filled') { call('markSalesFilled'); return renderSX(); }
    if (a === 'match') return open();
    if (a === 'sheet') { if (!foldOpen()) setFold(true); return call('abarGoToSheet'); }
    if (a === 'copy') return call('copyOrderSheet');
    if (a === 'sell' || a === 'buy') {
      // the Kite band's own sender: every rule (amount entered, sales first, ten per basket) lives in sendKiteBasket()
      var plan = call('kiteBasketPlan') || { live: [] };
      var bk = plan.live.filter(function (x) { return a === 'sell' ? x.kind === 'sell' : x.kind === 'buy'; });
      var nx = bk.filter(function (x) { return x.state === 'ready' || x.state === 'stale'; })[0] || bk[0];
      if (fn('sendKiteBasket')) W.sendKiteBasket(nx ? nx.pos : undefined);
      setTimeout(renderSX, 60);
    }
  }

  // ── wiring: draw after every refresh mfc-dash.js already makes ───────────────────────────────────────
  function wrap(name, after) {
    var f = W[name];
    if (typeof f !== 'function' || f._mo) return;
    var g = function () { var r = f.apply(this, arguments); try { after(); } catch (e) {} return r; };
    g._mo = true;
    W[name] = g;
  }
  function wrapBefore(name, before) {
    var f = W[name];
    if (typeof f !== 'function' || f._moB) return;
    var g = function () { try { before(); } catch (e) {} return f.apply(this, arguments); };
    g._moB = true;
    W[name] = g;
  }
  function unfold() { if (SIMPLE && D.documentElement.getAttribute('data-sx') === 'on' && !foldOpen()) setFold(true); }
  function boot() {
    if (!SIMPLE && !MATCH && !KITE_RETURN) return;
    ['abarEditCapital', 'abarGoToPicks', 'abarGoToSheet', 'abarGoToOrderMode', 'abarGoToBand', '_rwOpenMatch'].forEach(function (n) { wrapBefore(n, unfold); });
    wrap('refreshKiteBasket', function () { renderSX(); kiteReturn(); });
    wrap('setBroker', renderSX);
    W.mfcOrders = { open: open, parse: moParse, reconcile: moReconcile, apply: moApply, render: renderSX, _normName: normName };
    if (stocks().length) { renderSX(); kiteReturn(); }
    // v1.2.1 ONE_COUNT backstop: the insight layer re-counts once more after the orders card has drawn
    try { if (W.mfcInsight && typeof W.mfcInsight.refresh === 'function') W.mfcInsight.refresh('ticks'); } catch (e) {}
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', boot); else boot();
  // printing prints the whole orders view, as before the fold
  var printFold = false;
  W.addEventListener('beforeprint', function () {
    if (D.documentElement.getAttribute('data-sx-all') === 'off') { printFold = true; D.documentElement.setAttribute('data-sx-all', 'on'); }
  });
  W.addEventListener('afterprint', function () {
    if (printFold) { printFold = false; D.documentElement.setAttribute('data-sx-all', foldOpen() ? 'on' : 'off'); }
  });
  // another tab (desktop: the one Kite returned to) changed this cycle's ticks
  W.addEventListener('storage', function (e) {
    if (!e.key || e.key.indexOf('mfc_bought_') !== 0) return;
    try { call('applySort'); call('refreshBoughtProgress'); } catch (x) {}
  });
})();
