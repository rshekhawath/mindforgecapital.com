/* assets/mfc-ret.js — v1.2.0 (16 Dec 2026). markdowns/member-retention-plan-2026-12-16.md, on the member's dashboard.

   The page stays what v1.2.2 made it (the amount, the rebalance, the holdings). This file adds the member's home for the
   rest of the month, drawn after mfc-simple.js's render() and never inside its sections:
     D1  the month rail           "Dec list ── placed 2 Dec ── holding ── Jan list, Fri 1 Jan"
     D2  where you stand          what the shares held now cost and are worth; the fee against a 0.94% fund (honest both ways)
     D3  against a fund           the member's own pick from the homepage, or the category's best; from 30 days in
     D4  the letter, and "Ask me something"
     D5  the red-month card       down 5% since the list, or 10% from the highest seen; nothing to do
     D6  a goal for the money     the rate the goal needs, two ways; no assumed return (Q10)
     D8  know what you own        one holding a week; what a new name does, during the rebalance
     D9  your record              one box a month, the year's minutes, the year's orders (CSV)
     D11 / S5 the 1st             the home-screen install and a monthly calendar file, once, after the first "Done"
     D12 the first visit          15 minutes with Sagar; demat and TPIN checks; "if it falls by a quarter, I will…"
     D13 the day before sells     a TPIN/DDPI reminder before a member's first month with sales
     P5  the ended page           the holdings, read only, at the last official closes
     P7  a longer plan            one dismissible line after the second list, at most once a quarter
   The sample (?demo) shows none of it: the sample never shows profit. Each part has its own switch (window.MFC_RET, set
   in dashboard.html's mf-ret-flags). Nothing here sends an amount or a name anywhere but the member's own record. */
(function () {
  'use strict';
  var D = document, W = window;
  if (D.documentElement.getAttribute('data-simple2') !== 'on') return;

  var WA = 'https://wa.me/917601032082', FUND_PCT = 0.94, FEE = { sm: 1199, lm: 699, ma: 0 };
  var OWN = { sm: '₹15 lakh', lm: '₹10 lakh' };              // the founder's own money, placed on each list
  var BOOK = { sm: 'SmallMicro', lm: 'LargeMidcap', ma: 'MultiAsset' };
  var CAT = { sm: 'Small Cap', lm: 'Large & Mid Cap' };      // active-funds.json categories
  var MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  var GOALS = [['home', 'Home'], ['edu', 'Children’s education'], ['ret', 'Retirement'], ['free', 'Freedom fund'], ['grow', 'Just growing']];

  function on(k) { return !!(W.MFC_RET || {})[k]; }
  function S() { return W.mfcSimple || null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inr(v) { var n = Math.round(Number(v) || 0); return (n < 0 ? '−' : '') + '₹' + Math.abs(n).toLocaleString('en-IN'); }
  function trim(s) { return s.indexOf('.') < 0 ? s : s.replace(/0+$/, '').replace(/\.$/, ''); }   // only after a decimal point: "10.00" -> "10", never "100" -> "1"
  function lakh(v) {
    var n = Math.abs(Number(v) || 0), s;
    if (n >= 9995000) s = trim((n / 1e7).toFixed(2)) + ' crore'; else if (n >= 1e5) s = trim((n / 1e5).toFixed(1)) + ' lakh'; else return inr(v);
    return (v < 0 ? '−' : '') + '₹' + s;
  }
  function pc(v, d) { return (v < 0 ? '−' : '+') + Math.abs(v).toFixed(d == null ? 1 : d) + '%'; }
  function signed(g) { return '<span class="' + (g < 0 ? 's2-neg' : 's2-pos') + ' s2-nw">' + (g < 0 ? '−' : '+') + inr(Math.abs(g)) + '</span>'; }
  function dayMon(iso, yr) { var d = new Date(iso); if (isNaN(d)) return ''; var x = new Date(d.getTime() + 330 * 60000); return x.getUTCDate() + ' ' + MON[x.getUTCMonth()] + (yr ? ' ' + x.getUTCFullYear() : ''); }
  function ist() { return new Date(Date.now() + 330 * 60000); }
  function jget(k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } }
  function jset(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function mine(k) { var o = jget(k) || {}, s = S(); return s ? o[s.bookKey()] : null; }
  function setMine(k, v) { var o = jget(k) || {}, s = S(); if (!s) return; o[s.bookKey()] = v; jset(k, o); }
  function track(e, l, v) { var s = S(); if (s) s.track(e, l, v); }
  function toast(m, no) { var s = S(); if (s) s.toast(m, no); }
  function apiUrl() { try { return W.APPS_SCRIPT_URL || (typeof APPS_SCRIPT_URL !== 'undefined' ? APPS_SCRIPT_URL : ''); } catch (e) { return ''; } }
  function book() { var s = S(), n = s ? s.strat() : ''; return /smallmicro/i.test(n) ? 'sm' : /largemidcap/i.test(n) ? 'lm' : /multiasset/i.test(n) ? 'ma' : ''; }
  /* "dismissed" choices, per book, with the day they were made: a quarter is 91 days */
  function gone(k, days) { var d = (mine('mfc_ret_seen_v1') || {})[k]; if (!d) return false; return days == null || (Date.now() - new Date(d).getTime()) / 864e5 < days; }
  function dismiss(k) { var o = mine('mfc_ret_seen_v1') || {}; o[k] = new Date().toISOString(); setMine('mfc_ret_seen_v1', o); }

  /* ── what the cards read, once a visit ───────────────────────────────────────────────────────────────── */
  var data = {}, asked = {}, once = {};
  function need(k, u) {
    if (asked[k]) return data[k];
    asked[k] = 1;
    fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; })
      .then(function (j) { data[k] = j || false; redraw(); });
    return undefined;
  }
  // the account (get_account): the first start, the plan length. Nothing personal is kept on the device.
  function acct() {
    if (asked.acct) return data.acct || null;
    asked.acct = 1;
    var s = S(), t = s && s.tok(), u = apiUrl();
    if (!t || !u) { data.acct = false; return null; }
    fetch(u, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'get_account', token: t }) })
      .then(function (r) { return r.json(); })
      .then(function (d) { data.acct = d && d.status === 'ok' && d.account ? d.account : false; redraw(); })
      .catch(function () { data.acct = false; });
    return null;
  }
  /* v1.3.8 — what this plan costs the member a month: their own price where the owner set one, and a longer plan's discount.
     0 = nothing to pay. null = not known (the account has not answered), and then no fee is shown rather than a wrong one.
     v1.4.6: `fee` is what this plan cost when it began (planCost_ in the backend) and what a month of the next one will. It was worked
     out from today's price list, so every new price rewrote the fee of everyone who had joined before it. */
  function feeNow() {
    var k = book(); if (!FEE[k]) return 0;
    var a = acct(); if (!a || a.book !== k) return null;
    if (a.fee && typeof a.fee.month === 'number') return a.fee.month;
    return typeof a.total === 'number' ? (a.months > 0 ? Math.round(a.total / a.months) : 0) : FEE[k];
  }
  function feeNext() {                           // a month when they renew for as long, only where it is not what they pay now
    var a = acct(), f = a && a.book === book() && a.fee;
    return f && typeof f.next === 'number' && Math.abs(f.next - f.month) > 1 ? f.next : null;
  }
  // the goal and the "if it falls" answer from another device, when newer (the same capital:: key as the holdings)
  function pullServer() {
    if (asked.prog) return; asked.prog = 1;
    if (typeof _getProgress !== 'function' || typeof _capServerKey !== 'function') return;
    _getProgress().then(function (d) {
      var key = _capServerKey(S().strat()), ent = (d && d.progress && d.progress[key]) || {};
      ['goal', 'fit'].forEach(function (n) {
        var e = ent[n], m = mine('mfc_ret_' + n + '_v1');
        if (!e || !e.d) return;
        if (!m || String(e.t || '') > String(m.t || '')) { try { var v = JSON.parse(e.d); v.t = e.t; setMine('mfc_ret_' + n + '_v1', v); } catch (x) {} }
      });
      redraw();
    }).catch(function () {});
  }
  function pushMine(name, v) {
    v.t = new Date().toISOString();
    setMine('mfc_ret_' + name + '_v1', v);
    var s = S(); if (s) s.pushEntry(name, { t: v.t, d: JSON.stringify(v) });
  }

  /* ── the month ───────────────────────────────────────────────────────────────────────────────────────── */
  function now() { var s = S(); return s && s.istNow ? s.istNow() : new Date(); }      // v1.4.1: India's clock, on any device
  function nextFirst() {
    var s = S(), lf = s && s.listFirst(), n = now();
    var d = lf ? new Date(lf.getFullYear(), lf.getMonth() + 1, 1) : null;
    if (!d || d <= n) d = new Date(n.getFullYear(), n.getMonth() + 1, 1);
    return d;
  }
  function daysTo(d) { return W.mfDays ? W.mfDays(now(), d) : Math.ceil((d.getTime() - now().getTime()) / 864e5); }
  function listOf(id) {                          // a list's id (its run, 20261127_0900, or d2026-12-01) -> its month, 2026-12
    var m = /(\d{4})-?(\d\d)-?(\d\d)/.exec(String(id || ''));
    if (!m) return '';
    var y = +m[1], mo = +m[2] - 1 + (+m[3] >= 25 ? 1 : 0);
    if (mo > 11) { mo = 0; y++; }
    return y + '-' + ('0' + (mo + 1)).slice(-2);
  }
  function state() {
    var s = S();
    if (!s || s.demo() || !s.stocks().length) return null;
    var H = s.holdings(), w = s.worth(H), e = s.doneAll()[s.bookKey()] || {};
    var l = Array.isArray(e.l) ? e.l : [];
    return { s: s, H: H, w: w, e: e, k: book(), done: s.isDone(), paper: s.isPaper(), fresh: s.fresh(), lists: l.length, counted: !!e.f, l: l,
             min: Math.round(s.spent(0) / 60), renew: !!W._mfRenew, amt: s.amount() };
  }
  /* the highest value seen on this device, for "10% from the highest" (D5) */
  function highWater(v) {
    var o = mine('mfc_ret_hi_v1') || { v: 0 };
    if (v > (Number(o.v) || 0)) { o = { v: Math.round(v), t: new Date().toISOString() }; setMine('mfc_ret_hi_v1', o); }
    return Number(o.v) || 0;
  }
  function risk(k, f) { var n = D.querySelector('#mfrisk [data-k="' + k + ':' + f + '"]'); return n ? n.textContent.trim().replace(/^-/, '−') : ''; }

  /* ── D1 · the month rail ─────────────────────────────────────────────────────────────────────────────── */
  function railHTML(x) {
    if (!on('RAIL') || x.paper || x.fresh) return '';
    var s = x.s, mo = s.listMonth(), nx = s.nextList(), nm = String(nx).split(' ')[2] || 'next', due = s.listDue(), over = s.listOver();   // v1.4.1: due = the 1st has come, its list hasn't. v1.4.7: over = it has come, and this plan's one list is the last
    var li = x.done
      ? [(mo ? mo.slice(0, 3) : 'This') + ' list', 'placed' + (x.e.t ? ' ' + dayMon(x.e.t) : '') + (x.lists === 1 && x.counted && x.min ? ', ' + x.min + ' min' : ''), 'holding', over && !(W._mfRenew && W._mfRenew.out === false) ? over.slice(0, 3) + ' list is out' : due || over ? (due || over).slice(0, 3) + ' list, any time now' : nm + ' list, ' + nx]
      : [(mo ? mo.slice(0, 3) : 'This') + ' list is out', s.minutes ? s.minutes() : 'about 10 minutes', over ? 'then nothing more on this list' : 'then nothing until ' + s.until()];
    return '<ol class="ret-rail" aria-label="Your month">' + li.map(function (t, i) { return '<li' + (x.done && i < 3 ? ' class="ret-past"' : !x.done && i === 0 ? ' class="ret-now"' : '') + '>' + esc(t) + '</li>'; }).join('') + '</ol>';
  }

  /* ── D5 · the red-month card ─────────────────────────────────────────────────────────────────────────── */
  function benchMonth(k) {                       // the benchmark since the rebalance, from market.json (cyc, in %)
    var m = need('mkt', '/screener/market.json'), ix = m && m.indices;
    if (!ix) return null;
    function c(q) { var i = ix[q]; return i && typeof i.cyc === 'number' && !i.stale ? i.cyc : null; }
    if (k === 'sm') return c('smallcap250') == null ? null : { v: c('smallcap250'), n: 'the Smallcap 250' };
    if (k === 'lm') { var a = c('nifty100'), b = c('midcap150'); return a == null || b == null ? null : { v: (a + b) / 2, n: 'its index' }; }
    return c('nifty50') == null ? null : { v: c('nifty50'), n: 'the Nifty 50' };
  }
  function redHTML(x) {
    if (!on('RED') || !x.done || !x.w.live || !x.k) return '';
    var s = x.s, T = s.targets(), v0 = 0, v1 = 0;
    Object.keys(x.H).forEach(function (t) {
      var h = x.H[t], q = Number(h.q) || 0; if (!(q > 0)) return;
      var p0 = T[t] && T[t].price > 0 ? T[t].price : Number(h.p) || 0, l = s.live(h.y) || p0;
      v0 += q * p0; v1 += q * l;
    });
    var ch = v0 > 0 ? (v1 / v0 - 1) * 100 : 0, hi = highWater(x.w.val), dd = hi > 0 ? (x.w.val / hi - 1) * 100 : 0;
    if (!(ch <= -5 || dd <= -10)) return '';
    var b = benchMonth(x.k), neg = risk(x.k, 'neg'), months = risk(x.k, 'months'), worst = risk(x.k, 'max_dd'), uw = risk(x.k, 'uw');
    var wv = parseFloat(String(worst).replace('−', '-')), amt = x.amt || x.w.val;
    var fit = (mine('mfc_ret_fit_v1') || {}).a || '';
    try { if (!fit) fit = (localStorage.getItem('mfc_cv_fit') || '').split('|')[2] || ''; } catch (e) {}   // the homepage's fit finder, third answer
    if (!once.red) { once.red = 1; track('red_card_view', x.k); }
    var head = ch <= -5 ? BOOK[x.k] + ' is down ' + Math.abs(ch).toFixed(1) + '% this month.' : 'Your holdings are ' + Math.abs(dd).toFixed(1) + '% below their highest.';
    return '<h2 class="s2-big ret-red-h">' + esc(head) + (b ? ' <span class="ret-sub">' + esc(b.n.charAt(0).toUpperCase() + b.n.slice(1)) + ' is ' + (b.v < 0 ? 'down ' : 'up ') + Math.abs(b.v).toFixed(1) + '%.</span>' : '') + '</h2>' +
      '<p class="s2-p">Months like this come' + (neg && months ? ': in the ' + esc(months) + '-month test, ' + esc(neg) + ' were red' : '') + '.' +
      (worst ? ' The worst stretch was <b class="s2-nw">' + esc(worst) + '</b>' + (isFinite(wv) && amt ? ' (' + lakh(amt * wv / 100) + ' on ' + lakh(amt) + ')' : '') + (uw ? ' and took ' + esc(uw) + ' months to get back' : '') + '.' : '') + ' <span class="s2-sub">Backtest.</span></p>' +
      (fit === 'hold' || fit === 'add' ? '<p class="s2-p"><b>When you joined, you said you’d ' + (fit === 'add' ? 'add more' : 'hold') + '.</b></p>' : '') +
      (OWN[x.k] ? '<p class="s2-p">My own ' + OWN[x.k] + ' is in the same list. I’m holding it.</p>' : '') +
      '<p class="s2-p"><b>' + x.s.rest().replace(/<\/?b>/g, '') + '</b> · <a href="' + WA + '?text=' + encodeURIComponent('Hi Sagar, a question about this month:') + '" target="_blank" rel="noopener">Talk to me on WhatsApp ↗</a></p>';
  }

  /* ── D2 + D3 · where you stand, and against the fund you'd otherwise hold ────────────────────────────────
     v1.4.3: this was headed "Since you started" with the joining date beside it, over figures that cover only the shares
     held now: anything sold since then, at a gain or a loss, is in neither the cost nor the worth. The heading, the date
     and the first line now say what they are. (The Quant view's "Since you started" is the recorded orders, sales too.) */
  function sinceHTML(x) {
    if (!on('SINCE') || !x.done || !x.w.live || !(x.w.cost > 0)) return '';
    var a = acct(), started = a && a.started ? a.started : '', fee = feeNow(), val = x.w.val, fund = Math.round(val * FUND_PCT / 100 / 12), li = [];
    var sold = x.lists > 1 || (started && (Date.now() - new Date(started).getTime()) / 864e5 > 31) || x.s.ledger().some(function (r) { return r[2] === 'S'; });      // a first month has sold nothing yet
    var on1 = x.s.lastSes ? x.s.lastSes() : 'today';      // v1.4.6: on a holiday "is worth ₹… today" was the last session's price
    li.push('What you hold now cost <b>' + inr(x.w.cost) + '</b> and ' + (on1 === 'today' ? 'is' : 'was') + ' worth <b>' + inr(val) + '</b> ' + on1 + ': ' + signed(x.w.g) + '.' + (sold ? ' <span class="s2-sub">Anything already sold isn’t counted.</span>' : ''));
    var next = feeNext(), then = next == null ? '' : ' When you renew, ' + (next ? 'it becomes <b>' + inr(next) + '</b> a month.' : 'it is free.'), dear = (next == null ? fee : next) > fund * 1.1;
    if (fee === 0) li.push('Your plan is free. A ' + FUND_PCT + '% fund would take about <b>' + inr(fund) + '</b> from the same money this month.' + then);
    else if (fee == null) {}                     // still loading, or it did not answer
    else if (fee <= fund) li.push('The plan’s fee: <b>' + inr(fee) + '</b> a month. A ' + FUND_PCT + '% fund would take about <b>' + inr(fund) + '</b> from the same money each month.' + then);
    else if (fee <= fund * 1.1) li.push('The plan’s fee: <b>' + inr(fee) + '</b> a month, slightly more than the <b>' + inr(fund) + '</b> a ' + FUND_PCT + '% fund would take from the same money. ' + (then ? then.slice(1) : 'It stays the same as your money grows.'));
    // v1.4.6: whether another portfolio fits the amount better turns on what they would pay from here, not on an old price
    else li.push('On ' + lakh(val) + ', ' + BOOK[x.k] + '’s ' + inr(fee) + ' a month costs more than a ' + FUND_PCT + '% fund’s ' + inr(fund) + '.' + then + (!dear ? '' : x.k === 'sm' && (next == null ? fee : next) > FEE.lm ? ' LargeMidcap (₹699) or MultiAsset (free) fit this amount better.' : ' MultiAsset (free) fits this amount better.'));
    if (x.lists && x.counted) li.push('Time so far: <b>' + x.lists + ' list' + (x.lists === 1 ? '' : 's') + ', ' + Math.max(1, x.min) + ' minute' + (x.min <= 1 ? '' : 's') + '</b>.');
    return '<div class="s2-top"><h2 id="ret-since-h">Where you stand</h2><span class="s2-sub">' + (started ? 'member since ' + esc(dayMon(started, true)) : '') + '</span></div>' +
      '<ul class="s2-facts">' + li.map(function (t) { return '<li>' + t + '</li>'; }).join('') + '</ul>' + vsFund(x, started);
  }
  function vsFund(x, started) {
    if (!on('VS_FUND') || !CAT[x.k] || !started) return '';
    var t0 = new Date(started), days = (Date.now() - t0.getTime()) / 864e5;
    if (isNaN(days)) return '';
    var P = need('peer', '/screener/peer-nav.json'), F = need('funds', '/assets/active-funds.json');
    var pick = pickFund(x.k, P, F);
    if (days < 30) return '<p class="s2-note">' + (pick ? 'Against ' + esc(pick.n) + ' (direct): ' : 'Against a fund: ') + 'shows from ' + esc(dayMon(new Date(t0.getTime() + 30 * 864e5).toISOString())) + ', 30 days in.</p>';
    if (!pick || !P || !P.dates) return '';
    var iso = new Date(t0.getTime() + 198e5).toISOString().slice(0, 10), i0 = -1, i1 = -1;   // India's day
    for (var i = 0; i < P.dates.length; i++) if (P.dates[i] >= iso && pick.v[i] != null) { i0 = i; break; }
    for (i = P.dates.length - 1; i >= 0; i--) if (pick.v[i] != null) { i1 = i; break; }
    if (i0 < 0 || i1 <= i0) return '';
    var fee = feeNow(), fr = (pick.v[i1] / pick.v[i0] - 1) * 100, me = (x.w.g - (fee || 0)) / x.w.cost * 100;
    return '<p class="s2-p ret-vs">Your shares: <b class="' + (me < 0 ? 's2-neg' : 's2-pos') + '">' + pc(me) + '</b> on what they cost' + (fee > 0 ? ', after a month’s fee' : '') + '. ' +
      esc(pick.n) + ' (direct): <b class="' + (fr < 0 ? 's2-neg' : 's2-pos') + '">' + pc(fr) + '</b> since ' + esc(dayMon(P.dates[i0] + 'T12:00:00+05:30')) + '.</p>' +
      '<p class="s2-note">Your figure counts from what each holding cost; names already sold aren’t in it yet. The fund’s is its NAV, to ' + esc(dayMon(P.dates[i1] + 'T12:00:00+05:30')) + '.</p>';
  }
  function pickFund(k, P, F) {
    if (!P || !P.funds) return null;
    var want = ''; try { want = localStorage.getItem('mfc_cv_fund') || ''; } catch (e) {}
    var norm = function (s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').replace(/\b(fund|direct|plan|growth)\b/g, '').trim(); };
    var f = want ? P.funds.filter(function (r) { return norm(r.n) === norm(want) && r.cat === CAT[k]; })[0] : null;
    if (f) return f;
    if (!F) return null;
    var rows = (Array.isArray(F) ? F : F.funds || []).filter(function (r) { return r[1] === CAT[k]; }).sort(function (a, b) { return (b[2] || 0) - (a[2] || 0); }).slice(0, 3);
    for (var i = 0; i < rows.length; i++) { var m = P.funds.filter(function (r) { return norm(r.n) === norm(rows[i][0]); })[0]; if (m) return m; }
    return null;
  }

  /* ── D6 · a goal for the money ───────────────────────────────────────────────────────────────────────── */
  var ui = {};
  function monthsTo(yr) { var n = ist(); return Math.max(1, (Number(yr) - n.getUTCFullYear()) * 12 + (11 - n.getUTCMonth())); }
  function rateFor(pv, pmt, fv, n) {             // the yearly rate that takes pv (and pmt a month) to fv in n months
    function f(i) { var g = Math.pow(1 + i, n); return pv * g + (Math.abs(i) < 1e-9 ? pmt * n : pmt * (g - 1) / i) - fv; }
    if (f(0) >= 0) return 0;
    var lo = 0, hi = 0.25;
    if (f(hi) < 0) return null;
    for (var k = 0; k < 80; k++) { var mid = (lo + hi) / 2; if (f(mid) < 0) lo = mid; else hi = mid; }
    return (Math.pow(1 + hi, 12) - 1) * 100;
  }
  function goalName(g) { for (var i = 0; i < GOALS.length; i++) if (GOALS[i][0] === g.k) return GOALS[i][1]; return 'Your goal'; }
  function goalHTML(x) {
    if (!on('GOAL') || !x.done || !x.lists) return '';
    var g = mine('mfc_ret_goal_v1');
    if (ui.goal || (!g && !gone('goal'))) return goalForm(g || {});
    if (!g) return '';
    var val = x.w.live ? x.w.val : x.w.cost;
    var edit = ' <button type="button" class="s2-lnk" data-r="goal-edit">Change</button>';
    if (g.k === 'grow' || !(g.amt > 0)) return '<div class="s2-top"><h2>Just growing</h2>' + edit + '</div><p class="s2-p">' + lakh(val) + ' today. Set an amount and a year any time to see what it needs.</p>';
    var share = Math.min(100, val / g.amt * 100), n = monthsTo(g.yr), add = Number(g.add) > 0 ? Number(g.add) : 10000;
    var r1 = rateFor(val, 0, g.amt, n), r2 = rateFor(val, add, g.amt, n);
    function rt(r) { return r == null ? 'more than any market gives' : r <= 0 ? 'nothing: you’re there at today’s value' : 'about ' + Math.round(r) + '% a year'; }
    return '<div class="s2-top"><h2>' + esc(goalName(g)) + '</h2>' + edit + '</div>' +
      '<p class="s2-p"><b>' + lakh(val) + ' of ' + lakh(g.amt) + '</b> · ' + Math.round(share) + '% · by Dec ' + esc(g.yr) + '</p>' +
      '<div class="ret-bar" role="img" aria-label="' + Math.round(share) + '% of the way"><span style="width:' + share.toFixed(1) + '%"></span></div>' +
      '<p class="s2-p">To get there by Dec ' + esc(g.yr) + ': ' + rt(r1) + ' on what you have, or ' + rt(r2) + ' if you add ' + inr(add) + ' a month.</p>' +
      '<p class="s2-note">What the goal needs, not a forecast. <a href="/calculators/time-to-goal-calculator.html">Try other amounts and years →</a></p>';
  }
  function goalForm(g) {
    var y0 = ist().getUTCFullYear(), yrs = '';
    for (var y = y0 + 1; y <= y0 + 35; y++) yrs += '<option' + (Number(g.yr || y0 + 7) === y ? ' selected' : '') + '>' + y + '</option>';
    return '<form class="ret-goal" data-rf="goal"><fieldset><legend class="ret-leg"><b>What is this money for?</b></legend><div class="ret-chips">' +
      GOALS.map(function (o) { return '<label><input type="radio" name="gk" value="' + o[0] + '"' + (g.k === o[0] ? ' checked' : '') + '><span>' + esc(o[1]) + '</span></label>'; }).join('') + '</div></fieldset>' +
      '<div class="ret-row ret-gwrap"><label>Amount<span class="s2-amt-box"><span aria-hidden="true">₹</span><input name="amt" inputmode="numeric" autocomplete="off" value="' + (g.amt ? Number(g.amt).toLocaleString('en-IN') : '') + '" placeholder="50,00,000"></span></label>' +
      '<label>By<select name="yr">' + yrs + '</select></label>' +
      '<label><span>Adding each month <span class="s2-sub">(optional)</span></span><span class="s2-amt-box"><span aria-hidden="true">₹</span><input name="add" inputmode="numeric" autocomplete="off" value="' + (g.add ? Number(g.add).toLocaleString('en-IN') : '') + '" placeholder="10,000"></span></label></div>' +
      '<div class="s2-act"><button type="submit" class="s2-btn s2-pri">Save</button><button type="button" class="s2-btn" data-r="goal-x">Not now</button></div>' +
      '<p class="s2-note">Kept with your holdings. It shows what the goal needs; it assumes no return.</p></form>';
  }
  function goalLine() {
    var s = S(), g = mine('mfc_ret_goal_v1');
    if (!on('GOAL') || !s || s.demo() || !g || !(g.amt > 0) || g.k === 'grow') return '';
    var w = s.worth(s.holdings()), v = w.live ? w.val : w.cost;
    var nm = { home: 'home fund', edu: 'education fund', ret: 'retirement fund', free: 'freedom fund' }[g.k] || 'goal';
    return v > 0 ? 'You’re <b>' + Math.round(Math.min(100, v / g.amt * 100)) + '%</b> of the way to the ' + nm + '.' : '';
  }

  /* ── D4 · the letter, and "Ask me something" ─────────────────────────────────────────────────────────── */
  function letterHTML(x) {
    if (!on('LETTER') || !x.done) return '';
    var j = need('letters', '/letters.json'), L = j && Array.isArray(j.letters) ? j.letters[0] : null, h = '';
    if (L && /^\/[\w\-\/.]+$/.test(String(L.url || ''))) {
      h += '<p class="ret-letter"><a href="' + esc(L.url) + '" data-r="letter">' + esc(L.title || (L.month + '’s letter from Sagar')) + ' · ' + (Number(L.minutes) || 3) + ' minutes →</a></p>' +
        (L.summary ? '<p class="s2-note">' + esc(L.summary) + '</p>' : '');
    }
    if (ui.asked) return h + '<p class="s2-p ret-sent">Sent. I’ll reply by e\u2011mail within a working day. Sagar</p>';
    return h + '<form class="ret-ask" data-rf="ask"><label for="ret-ask-in"><b>Ask me something</b> <span class="s2-sub">I reply within a working day. Sagar</span></label>' +
      '<div class="ret-row"><textarea id="ret-ask-in" name="q" rows="2" maxlength="1200" placeholder="About the list, a holding, taxes, anything"></textarea><button type="submit" class="s2-btn">Send</button></div></form>';
  }

  /* ── D11 / S5 · the 1st, in one tap ──────────────────────────────────────────────────────────────────── */
  function standalone() { try { return W.matchMedia('(display-mode: standalone)').matches || W.navigator.standalone === true; } catch (e) { return false; } }
  function ios() { var u = navigator.userAgent || ''; return /iphone|ipad|ipod/i.test(u) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1); }
  var SHARE_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12"/><path d="M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>';
  var PLUS_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M12 8v8M8 12h8"/></svg>';
  function cueHTML(x) {
    if (!(on('CUE') || on('INSTALL')) || !x.done || !x.lists || gone('cue')) return '';
    var inst = on('INSTALL') && !standalone(), h = '';
    if (inst && W._mfcBip) h += '<div class="s2-act"><button type="button" class="s2-btn s2-pri" data-r="install">Add MindForge to your home screen</button></div>';
    else if (inst && ios()) h += '<ol class="ret-steps"><li><span class="ret-ico">' + SHARE_SVG + '</span>In Safari, tap <b>Share</b></li><li><span class="ret-ico">' + PLUS_SVG + '</span>Choose <b>Add to Home Screen</b></li></ol>';
    if (on('CUE')) h += calForm('cue');
    if (!h) return '';
    return '<div class="s2-top"><h2>Open MindForge in one tap on the 1st</h2><button type="button" class="ret-x" data-r="cue-x" aria-label="Close this card">×</button></div>' + h;
  }
  function calForm(id) {
    return '<form class="ret-cal" data-rf="cal"><label for="ret-cal-' + id + '"><b>Put the 1st in your calendar, every month</b></label><div class="ret-row">' +
      '<select id="ret-cal-' + id + '" name="when"><option value="1-0930">The 1st, 9:30 am</option><option value="1-1900">The 1st, 7 pm</option><option value="sat-1000">The first Saturday, 10 am</option></select>' +
      '<button type="submit" class="s2-btn">Get the calendar file</button></div></form>';
  }
  function calFile(when) {
    var n = now(), d0;
    if (/^sat/.test(when)) {                    // the next first Saturday
      for (var k = 0; k < 3 && !d0; k++) { var f = new Date(n.getFullYear(), n.getMonth() + k, 1); while (f.getDay() !== 6) f.setDate(f.getDate() + 1); if (f > n) d0 = f; }
    } else d0 = new Date(n.getFullYear(), n.getMonth() + 1, 1);
    var ymd = function (d) { return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2); };
    var d1 = new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + 1), hm = when.split('-')[1] || '0930';
    var alarm = 'PT' + Number(hm.slice(0, 2)) + 'H' + (Number(hm.slice(2)) ? Number(hm.slice(2)) + 'M' : '');
    return [{ uid: 'mfc-monthly-' + ymd(d0) + '-' + when + '@mindforgecapital.com', d0: ymd(d0), d1: ymd(d1), alarm: alarm,
              rrule: /^sat/.test(when) ? 'FREQ=MONTHLY;BYDAY=1SA' : 'FREQ=MONTHLY;BYMONTHDAY=1',
              title: 'MindForge: this month’s list (about 10 minutes)',
              desc: 'The month’s list is on your dashboard. Open it, send the orders and tick it done: https://mindforgecapital.com/dashboard.html' }];
  }

  /* ── D12 · the first visit; D13 · the day before a month with sells ──────────────────────────────────── */
  function firstHTML(x) {
    if (!on('FIRST') || !x.fresh) return '';
    var f = (mine('mfc_ret_fit_v1') || {}).a || '';
    return '<p class="s2-p"><b>New to placing orders?</b> Book 15 minutes with me before you start. <a href="' + WA + '?text=' + encodeURIComponent('Hi Sagar, I’d like to book 15 minutes before I place my first MindForge orders.') + '" target="_blank" rel="noopener" data-r="book15">Book it on WhatsApp\u00a0↗</a> <span class="s2-sub">Sagar</span></p>' +
      '<ul class="ret-checks"><li><b>Is your demat ready?</b> Your broker’s Holdings page opens without asking for anything.</li>' +
      '<li><b>Can it approve a sale (TPIN or DDPI)?</b> Next month’s list will have sells. <a href="/learn/members/#sells">How, in 2 minutes →</a></li></ul>' +
      '<form class="ret-fit" data-rf="fit"><fieldset><legend class="ret-leg"><b>If it falls by a quarter, I will…</b></legend><div class="ret-chips">' +
      [['hold', 'Hold'], ['add', 'Add more'], ['sell', 'Sell']].map(function (o) { return '<label><input type="radio" name="fit" value="' + o[0] + '"' + (f === o[0] ? ' checked' : '') + '><span>' + o[1] + '</span></label>'; }).join('') +
      '</div></fieldset>' + (f ? '<p class="s2-note">Saved. If a hard month comes, this page will remind you what you decided calmly.</p>' : '') + '</form>';
  }
  function tpinHTML(x) {
    if (!on('EASE') || !x.done || x.lists !== 1 || x.k === 'ma') return '';
    var nf = nextFirst(), d = daysTo(nf);
    if (d > 3 || d < 0) return '';
    return '<p class="s2-p"><b>' + MONTH[nf.getMonth()] + '’s list will have sells.</b> Check your TPIN or DDPI now: it takes 2 minutes. <a href="/learn/members/#sells">How →</a></p>';
  }
  /* ── P7 · a longer plan, at the right moment ─────────────────────────────────────────────────────────── */
  function upHTML(x) {
    if (!on('RENEW') || !x.done || x.lists < 2 || x.red || x.renew || !FEE[x.k] || gone('up', 91)) return '';
    var a = acct(); if (!a || Number(a.months) !== 1 || !a.plans || !a.plans[12] || !(a.plans[12].save > 0)) return '';
    return '<p class="s2-p ret-up">You’ve done this ' + (x.lists === 2 ? 'twice' : x.lists + ' times') + (x.min ? ' in ' + x.min + ' minutes' : '') + '. <a href="/account/#plan" data-r="up-go">Make it a year and save ' + inr(a.plans[12].save) + ' →</a> <button type="button" class="ret-x ret-x-in" data-r="up-x" aria-label="Not now">×</button></p>';
  }

  /* ── D8 · know what you own ──────────────────────────────────────────────────────────────────────────── */
  function isoWeek(d) { var t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); var day = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - day); var y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return Math.ceil(((t - y0) / 864e5 + 1) / 7); }
  function knowHTML(x) {
    if (!on('KNOW') || !x.done) return '';
    var keys = Object.keys(x.H).filter(function (t) { return Number(x.H[t].q) > 0 && /^[A-Z0-9&\-]+$/.test(t); }).sort();
    if (!keys.length || x.k === 'ma') return '';
    var t = keys[isoWeek(new Date()) % keys.length], c = need('co:' + t, '/screener/co/' + String(t).replace(/[^A-Za-z0-9._-]/g, '_') + '.json');
    if (!c) return '';
    var ind = String(c.industry || '').trim(), sec = String(c.sector || '').trim(), facts = [];
    if (c.market_cap_cr) facts.push(['Market value', '₹' + Math.round(c.market_cap_cr).toLocaleString('en-IN') + ' crore']);
    /* v1.4.4: the score with its place among all the NSE's companies (_uniRank of _uniTotal, screener/export_static.py). "35 of 100"
       alone read as a warning about something we had picked; well below the middle, the note says why a pick can stand there. */
    var rk = Number(c._uniRank), of = Number(c._uniTotal), kn = rk > 0 && of > 1, hi = kn ? Math.min(99, Math.round((of - rk) / (of - 1) * 100)) : 0, low = kn && hi < 40;
    if (c._overall != null) facts.push(['Integrity Score', Number(c._overall).toFixed(0) + ' of 100', !kn ? '' : hi < 1 ? 'among the lowest on the NSE' : 'higher than ' + hi + '% of NSE companies']);
    if (c.revenue_cr) facts.push(['Revenue, last year', '₹' + Math.round(c.revenue_cr).toLocaleString('en-IN') + ' crore']);
    if (c.employees) facts.push(['People', Number(c.employees).toLocaleString('en-IN')]);
    return '<div class="s2-top"><h2 id="ret-know-h">This week, meet one of yours</h2></div>' +
      '<p class="s2-p"><b>' + esc(c.name || x.H[t].n || t) + '</b> <span class="s2-tk">' + esc(t) + '</span>' + (ind ? ' · ' + esc(ind) + (sec && sec !== ind ? ' <span class="s2-sub">(' + esc(sec) + ')</span>' : '') : '') + '</p>' +
      (facts.length ? '<dl class="s2-mk ret-dl">' + facts.map(function (f) { return '<div><dt>' + f[0] + '</dt><dd>' + esc(f[1]) + (f[2] ? '<span class="s2-tk ret-rank">' + esc(f[2]) + '</span>' : '') + '</dd></div>'; }).join('') + '</dl>' : '') +
      '<p class="s2-note"><a href="/screener/company.html?symbol=' + encodeURIComponent(t) + '" target="_blank" rel="noopener">Open in the Scanner →</a> · Business facts only, not a reason it was picked.' + (low ? ' The model picks by its own rules, so a pick can have a low Integrity Score.' : '') + '</p>';
  }
  function newNames(x) {                         // during the rebalance: what each new name does, from the list itself
    if (!on('KNOW') || x.done) return;
    var by = {}; x.s.stocks().forEach(function (s) { by[String(s.ticker).toUpperCase()] = s; });
    Array.prototype.forEach.call(D.querySelectorAll('#s2-orders tr[data-new="1"]'), function (tr) {
      if (tr.querySelector('.ret-what')) return;
      var s = by[tr.getAttribute('data-t')], ind = s && (s.industry || s.sector);
      if (!ind || ind === 'ETF') return;
      var td = tr.querySelector('td'); if (!td) return;
      var sp = D.createElement('span'); sp.className = 'ret-what'; sp.textContent = 'New · ' + String(ind);
      td.appendChild(sp);
    });
  }

  /* ── D9 · your record ────────────────────────────────────────────────────────────────────────────────── */
  function recHTML(x) {
    if (!on('RECORD') || !x.done || !x.lists) return '';
    var y = ist().getUTCFullYear(), got = {}, n = 0;
    x.l.forEach(function (id) { var m = listOf(id); if (m) got[m] = 1; if (m && m.slice(0, 4) === String(y)) n++; });
    var cur = ist().getUTCMonth(), boxes = MON.map(function (m, i) {
      var k = y + '-' + ('0' + (i + 1)).slice(-2), f = !!got[k];
      return '<li class="' + (f ? 'ret-on' : i > cur ? 'ret-later' : '') + '" title="' + MONTH[i] + (f ? ': placed' : '') + '"><span>' + m + '</span></li>';
    }).join('');
    var L = yearRows(x, y), est = L.some(function (r) { return r[6]; });
    return '<div class="s2-top"><h2 id="ret-rec-h">Your record</h2><span class="s2-sub">' + y + '</span></div>' +
      '<ol class="ret-year" aria-label="Lists placed in ' + y + '">' + boxes + '</ol>' +
      '<p class="s2-p"><b>' + n + ' list' + (n === 1 ? '' : 's') + '</b>' + (x.counted && x.min ? ' · ' + x.min + ' minutes' : '') + ' in ' + y + '.</p>' +
      (L.length ? '<p class="s2-note"><button type="button" class="s2-in-l" data-r="csv">Your ' + y + ' orders (CSV)</button> · for your broker’s tax P&amp;L (on Kite: Console → Reports → Tax P&amp;L).' + (est ? ' Orders you didn’t record one by one are marked as estimates.' : '') + '</p>' : '');
  }
  // v1.4.5: the orders themselves. The shares held before the record began, and a change made with Edit, are not orders
  function yearRows(x, y) { return x.s.ledger().filter(function (r) { return String(r[0]).slice(0, 4) === String(y) && r[6] !== 'o' && r[6] !== 'x'; }); }
  function csv(x) {
    var y = String(ist().getUTCFullYear()), rows = [['Date', 'Symbol', 'Side', 'Shares', 'Price', 'List price', 'How it is known']].concat(yearRows(x, y).map(function (r) { return [r[0], r[1], r[2] === 'S' ? 'Sell' : 'Buy', r[3], r[4] || '', r[5] || '', r[6] ? 'Estimate from the Rebalance done tick' : 'Recorded by you']; }));
    var b = new Blob([rows.map(function (r) { return r.join(','); }).join('\r\n') + '\r\n'], { type: 'text/csv;charset=utf-8' }), a = D.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'mindforge-orders-' + y + '.csv'; D.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
    toast('CSV ready');      // v1.4.7: as the other sheets' buttons say
  }

  /* ── P5 · the ended page: the holdings, read only, at the last official closes ──────────────────────── */
  function px(v) { return v > 0 ? '₹' + Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'; }
  function ended(el, r) {
    if (!on('KEEP') || !el || !r) return;
    var all = jget('mfc_hold_v1') || {}, want = String(r.strategy || '').replace(/ /g, ' ').trim(), H = null, at = NaN;
    Object.keys(all).forEach(function (k) { if (k.indexOf('demo::') !== 0 && k.replace(/ /g, ' ').trim() === want) { H = (all[k] || {}).h; at = Date.parse((all[k] || {}).t || ''); } });
    var keys = H ? Object.keys(H).filter(function (t) { return Number(H[t].q) > 0; }).sort() : [], funds = /multiasset/i.test(want);
    if (!keys.length) return;
    var box = D.getElementById('ret-ended');
    if (!box) { box = D.createElement('section'); box.id = 'ret-ended'; box.className = 's2-card ret-card ret-ended'; box.setAttribute('aria-labelledby', 'ret-ended-h'); el.parentNode.insertBefore(box, el.nextSibling); }
    box.innerHTML = '<div class="s2-top"><h2 id="ret-ended-h">Your holdings</h2><span class="s2-sub">Read only</span></div><p class="s2-p">Loading the last closes…</p>';
    // v1.3.7: the date of those closes is in the shared base file; it was looked for in each stock's own, which has none, so it never showed
    Promise.all(['quant-base'].concat(keys.map(function (t) { return 'qx/' + t.replace(/[^A-Za-z0-9._-]/g, '_'); })).map(function (f) {
      return fetch('/screener/' + f + '.json').then(function (x) { return x.ok ? x.json() : null; }).catch(function () { return null; });
    })).then(function (all) {
      var qs = all.slice(1), day = ((all[0] || {}).sessions || []).slice(-1)[0] || '', tot = 0, inv = 0, rows = keys.map(function (t, i) {
        var h = H[t], q = Number(h.q) || 0, p = Number(h.p) || 0, c = qs[i] && qs[i].c, last = 0;
        if (c) for (var j = c.length - 1; j >= 0; j--) if (c[j] != null) { last = c[j]; break; }
        ((qs[i] && qs[i].x) || []).forEach(function (z) {                 // v1.3.7: the closes are in today's shares, so a holding saved before a split or bonus is too
          if (h.sp && h.sp >= z[0] || !(z[1] > 0)) return;
          var old = p > 0 && last > 0 && Math.abs(Math.log(p / (last * z[1]))) < Math.abs(Math.log(p / last));
          if (at < Date.parse(z[0] + 'T09:15:00+05:30') || !at && old) { q = Math.floor(q * z[1] + 1e-6); p = p / z[1]; }
        });
        var v = q * (last || p); tot += v; inv += q * p;
        var lab = '<span class="s2-nm">' + esc(h.n || t) + '</span><span class="s2-tk">' + esc(t) + '</span>';      // v1.4.3: MultiAsset's are funds: no company page
        return '<tr><td>' + (funds ? '<span class="s2-co">' + lab + '</span>' : '<a class="s2-co" href="/screener/company.html?symbol=' + encodeURIComponent(t) + '" target="_blank" rel="noopener">' + lab + '</a>') + '</td>' +
          '<td class="s2-num s2-c2" data-l="Shares">' + q.toLocaleString('en-IN') + '</td><td class="s2-num s2-c2" data-l="Paid">' + px(p) + '</td><td class="s2-num s2-c2" data-l="' + (day ? esc(dayMon(day + 'T12:00:00+05:30')) : 'Last close') + '">' + px(last) + '</td><td class="s2-num s2-c1">' + inr(v) + '</td></tr>';
      }).join(''), g = Math.round(tot) - Math.round(inv);
      box.innerHTML = '<div class="s2-top"><h2 id="ret-ended-h">Your holdings</h2><span class="s2-sub">Read only' + (day ? ' · closes to ' + esc(dayMon(day + 'T12:00:00+05:30')) : '') + '</span></div>' +
        '<p class="s2-p">This page stays open: your ' + keys.length + ' names at the last official closes.' + (inv > 0 ? ' Worth <b>' + inr(tot) + '</b> on the ' + inr(inv) + ' they cost: ' + signed(g) + '.' : '') + '</p>' +
        '<div class="s2-tw"><table class="s2-t s2-tl"><thead><tr><th scope="col">Stock</th><th scope="col" class="s2-num">Shares</th><th scope="col" class="s2-num">Average price</th><th scope="col" class="s2-num">Last close</th><th scope="col" class="s2-num">Value</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    });
  }

  /* ── drawing ─────────────────────────────────────────────────────────────────────────────────────────── */
  var raf = 0;
  function redraw() { if (raf) return; raf = setTimeout(function () { raf = 0; render(); }, 30); }
  function card(id, label) {
    var el = D.getElementById(id);
    if (el) return el;
    el = D.createElement('section'); el.id = id; el.className = 's2-card ret-card'; el.hidden = true;
    if (label) el.setAttribute('aria-label', label);
    el.addEventListener('click', onClick); el.addEventListener('submit', onSubmit); el.addEventListener('change', onChange);
    return el;
  }
  var force = 0;
  function fill(el, html) {
    if (!force && el.contains(D.activeElement) && el.innerHTML && html) return;   // never under someone's typing
    if (el._h !== html) { el.innerHTML = html; el._h = html; }
    el.hidden = !html;
  }
  function act(fn) { force = 1; try { fn(); } finally { force = 0; } }
  function after(ref, el) { if (ref && ref.parentNode && ref.nextSibling !== el) ref.parentNode.insertBefore(el, ref.nextSibling); return el; }
  function before(ref, el) { if (ref && ref.parentNode && ref.previousSibling !== el) ref.parentNode.insertBefore(el, ref); return el; }
  var IDS = ['ret-first', 'ret-rail', 'ret-red', 'ret-tpin', 'ret-since', 'ret-goal', 'ret-letter', 'ret-cue', 'ret-up', 'ret-know', 'ret-rec'];
  // S1/S2: what the public pages need to greet a member, kept on this device: first name, portfolio, done or not, the month of
  // the list on the dashboard (v1.4.1), the next list, and the month they have booked (v1.4.7).
  // No amounts, no e-mail, no token. assets/mfc-offer.js reads it.
  function keepMember(x) {
    try {
      var s = S(); if (!s || s.demo()) return;
      var a = data.acct || {}, o = {}; try { o = JSON.parse(localStorage.getItem('mfc_member_v1') || '{}') || {}; } catch (e) {}
      var v = { n: a.name || o.n || '', b: String(s.strat() || '').replace(/^MindForge\s+/, '').replace(/\u00a0/g, ' '), d: x.done ? (s.listMonth() || '') : '',
                l: s.listMonth() || '', nx: s.nextList() || '', m: a.months || o.m || 0, x: a.expires_at || o.x || '', k: a.expires_at ? (a.booked && a.booked.month) || '' : o.k || '', t: new Date().toISOString().slice(0, 10) };
      localStorage.setItem('mfc_member_v1', JSON.stringify(v));
    } catch (e) {}
  }
  // S4: one link under the holdings to the member's own names in the Scanner (read there from this device). v1.4.3: not for
  // MultiAsset, whose eight are funds: the Scanner holds companies, and showed a row of dashes for each
  function mineLink() {
    var s = S(), hold = D.getElementById('s2-hold'), l = D.getElementById('ret-mine');
    var n = 0; try { if (!s.demo()) n = Object.keys(s.holdings() || {}).filter(function (k) { var h = s.holdings()[k]; return h && Number(h.q) > 0; }).length; } catch (e) {}
    if (!hold || !n || !on('EXPLORE')) { if (l) l.remove(); return; }
    if (!l || l.parentNode !== hold) { if (l) l.remove(); l = D.createElement('p'); l.id = 'ret-mine'; l.className = 's2-note ret-mine'; hold.appendChild(l); }
    var bk = /smallmicro/i.test(s.strat()) ? 'sm' : /largemidcap/i.test(s.strat()) ? 'lm' : /multiasset/i.test(s.strat()) ? 'ma' : '1';
    l.innerHTML = (bk === 'ma' ? '' : '<a href="/screener/?mine=' + bk + '#mine">See your ' + n + ' in the Scanner →</a> · ') + '<a href="/learn/members/">The members’ guide</a>';
  }
  function render() {
    var root = D.getElementById('s2-root'), x = state();
    if (!root) return;
    if (!x) { IDS.forEach(function (id) { var e = D.getElementById(id); if (e) e.hidden = true; }); return; }
    acct(); pullServer(); keepMember(x); mineLink();
    var rebal = D.getElementById('s2-rebal'), hold = D.getElementById('s2-hold');
    var red = redHTML(x); x.red = !!red;
    var html = { 'ret-first': firstHTML(x), 'ret-rail': railHTML(x), 'ret-red': red, 'ret-tpin': tpinHTML(x), 'ret-since': sinceHTML(x), 'ret-goal': goalHTML(x),
                 'ret-letter': letterHTML(x), 'ret-cue': cueHTML(x), 'ret-up': upHTML(x), 'ret-know': knowHTML(x), 'ret-rec': recHTML(x) };
    var labels = { 'ret-first': 'Before your first orders', 'ret-rail': 'Your month', 'ret-red': 'A red month', 'ret-tpin': 'Before the next list', 'ret-since': 'Where you stand',
                   'ret-goal': 'Your goal', 'ret-letter': 'The letter', 'ret-cue': 'The 1st, in one tap', 'ret-up': 'A longer plan', 'ret-know': 'One of your holdings',
                   'ret-rec': 'Your record' };
    var el = {}; IDS.forEach(function (id) { el[id] = card(id, labels[id]); });
    if (x.done) {
      var prev = rebal;
      ['ret-rail', 'ret-red', 'ret-tpin', 'ret-since', 'ret-goal', 'ret-letter', 'ret-cue', 'ret-up'].forEach(function (id) { prev = after(prev, el[id]); });
      before(rebal, el['ret-first']);
    } else {
      before(rebal, el['ret-first']); after(el['ret-first'], el['ret-rail']);
      var p2 = rebal;
      ['ret-red', 'ret-tpin', 'ret-since', 'ret-goal', 'ret-letter', 'ret-cue', 'ret-up'].forEach(function (id) { p2 = after(p2, el[id]); });
    }
    after(hold, el['ret-know']);
    if (root.lastElementChild !== el['ret-rec']) root.appendChild(el['ret-rec']);
    IDS.forEach(function (id) { fill(el[id], html[id]); });
    el['ret-red'].classList.add('ret-redcard'); el['ret-rail'].classList.add('ret-railcard');
    newNames(x);
    if (x.done && !once.home) { once.home = 1; track('member_home', x.k); }
  }

  /* ── what the cards do ───────────────────────────────────────────────────────────────────────────────── */
  function onClick(e) {
    var b = e.target.closest && e.target.closest('[data-r]'); if (!b) return;
    var r = b.getAttribute('data-r'), x = state(); if (!x) return;
    if (r === 'goal-edit') { ui.goal = 1; act(render); var gi = D.querySelector('#ret-goal input'); if (gi) gi.focus(); }
    else if (r === 'goal-x') { ui.goal = 0; dismiss('goal'); act(render); }
    else if (r === 'cue-x') { dismiss('cue'); act(render); }
    else if (r === 'up-x') { dismiss('up'); act(render); }
    else if (r === 'up-go') { dismiss('up'); track('plan_upgrade', 'dashboard'); }
    else if (r === 'letter') track('letter_open', 'dashboard');
    else if (r === 'book15') track('book15');
    else if (r === 'csv') csv(x);
    else if (r === 'install' && W._mfcBip) {
      var ev = W._mfcBip; W._mfcBip = null;
      try { ev.prompt(); (ev.userChoice || Promise.resolve({})).then(function (c) { track('install', c && c.outcome || ''); if (c && c.outcome === 'accepted') dismiss('cue'); render(); }); } catch (x2) {}
    }
  }
  function copy(t) { try { navigator.clipboard.writeText(t || '').then(function () { toast('Copied'); }, function () { toast('Select the text and copy it', 1); }); } catch (e) { toast('Select the text and copy it', 1); } }
  function num(v) { return Number(String(v == null ? '' : v).replace(/[,\s₹]/g, '')); }
  function onChange(e) {
    var i = e.target;
    if (i && i.name === 'fit' && i.closest('[data-rf="fit"]')) {
      pushMine('fit', { a: i.value }); track('fit_answer', i.value); act(render);
      var c = D.querySelector('#ret-first input[name="fit"]:checked'); if (c) try { c.focus(); } catch (e2) {}
    }
  }
  function onSubmit(e) {
    var f = e.target, k = f && f.getAttribute('data-rf'); if (!k) return;
    e.preventDefault();
    if (k === 'goal') {
      var gk = (f.querySelector('input[name="gk"]:checked') || {}).value, amt = Math.floor(num(f.elements.amt.value)), yr = Number(f.elements.yr.value), add = Math.floor(num(f.elements.add.value));
      if (!gk) { toast('Choose what the money is for', 1); return; }
      if (gk !== 'grow' && !(amt > 0)) { toast('Enter the amount you’re aiming for', 1); f.elements.amt.focus(); return; }
      pushMine('goal', { k: gk, amt: gk === 'grow' ? 0 : amt, yr: yr, add: add > 0 ? add : 0 });
      ui.goal = 0; track('goal_set', gk); act(render); toast('Saved with your holdings');
    } else if (k === 'ask') {
      var q = String(f.elements.q.value || '').trim(), s = S(), btn = f.querySelector('button[type="submit"]');
      if (q.length < 3) { toast('Type your question first', 1); return; }
      btn.disabled = true;
      fetch(apiUrl(), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ action: 'ask', token: s.tok(), q: q }) })
        .then(function (r) { return r.json(); })
        .then(function (d) { if (!d || d.status !== 'ok') { var said = d && (d.error || d.message), x = new Error(said || 'no'); x.said = !!said; throw x; } ui.asked = 1; track('ask_sent'); act(render); })
        .catch(function (er) { btn.disabled = false; toast(er && er.said && !/invalid action/i.test(er.message) ? er.message : 'That didn’t go through. Reply to any e\u2011mail from me instead, and it reaches me the same way.', 1); });
    } else if (k === 'cal') {
      var w = f.elements.when.value;
      if (typeof _downloadIcs === 'function') { _downloadIcs(calFile(w), 'monthly', 'reminder'); track('calendar_add', w); }
    }
  }

  /* ── a QR code for the UPI string, on a laptop (P3): byte mode, level M, versions 1–10 ───────────────── */
  var QR = (function () {
    var EXP = [], LOG = [], x = 1, i;
    for (i = 0; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
    for (i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
    function mul(a, b) { return a && b ? EXP[LOG[a] + LOG[b]] : 0; }
    function gen(n) { var g = [1]; for (var i = 0; i < n; i++) { var ng = []; for (var j = 0; j <= g.length; j++) ng.push(0); for (j = 0; j < g.length; j++) { ng[j] ^= g[j]; ng[j + 1] ^= mul(g[j], EXP[i]); } g = ng; } return g; }
    function rs(data, n) { var g = gen(n), r = []; for (var i = 0; i < n; i++) r.push(0); data.forEach(function (d) { var f = d ^ r.shift(); r.push(0); for (var j = 0; j < n; j++) r[j] ^= mul(g[j + 1], f); }); return r; }
    // [ec codewords per block, blocks in group 1, data codewords each, blocks in group 2, data codewords each]
    var VM = [null, [10, 1, 16, 0, 0], [16, 1, 28, 0, 0], [26, 1, 44, 0, 0], [18, 2, 32, 0, 0], [24, 2, 43, 0, 0], [16, 4, 27, 0, 0], [18, 4, 31, 0, 0], [22, 2, 38, 2, 39], [22, 3, 36, 2, 37], [26, 4, 43, 1, 44]];
    var AP = [null, [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34], [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50]];
    function make(text) {
      var bytes = unescape(encodeURIComponent(String(text))).split('').map(function (c) { return c.charCodeAt(0); }), v, t, dc;
      for (v = 1; v <= 10; v++) { t = VM[v]; dc = t[1] * t[2] + t[3] * t[4]; if (bytes.length <= dc - (v < 10 ? 2 : 3)) break; }
      if (v > 10) return null;
      var bits = [];
      function put(val, len) { for (var i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); }
      put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(function (b) { put(b, 8); });
      put(0, Math.min(4, dc * 8 - bits.length)); while (bits.length % 8) bits.push(0);
      var data = []; for (var i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
      for (var pad = 0xEC; data.length < dc; pad ^= 0xEC ^ 0x11) data.push(pad);
      var blocks = [], ecs = [], k = 0;
      for (var b = 0; b < t[1] + t[3]; b++) { var len = b < t[1] ? t[2] : t[4]; blocks.push(data.slice(k, k + len)); k += len; ecs.push(rs(blocks[b], t[0])); }
      var cw = [];
      for (i = 0; i < Math.max(t[2], t[4]); i++) blocks.forEach(function (bl) { if (i < bl.length) cw.push(bl[i]); });
      for (i = 0; i < t[0]; i++) ecs.forEach(function (e) { cw.push(e[i]); });
      var n = 17 + 4 * v, M = [], F = [];
      for (i = 0; i < n; i++) { M.push([]); F.push([]); for (var j = 0; j < n; j++) { M[i].push(false); F[i].push(false); } }
      function set(x, y, d) { M[y][x] = d; F[y][x] = true; }
      function finder(cx, cy) {
        for (var dy = -4; dy <= 4; dy++) for (var dx = -4; dx <= 4; dx++) {
          var xx = cx + dx, yy = cy + dy, d = Math.max(Math.abs(dx), Math.abs(dy));
          if (xx >= 0 && xx < n && yy >= 0 && yy < n) set(xx, yy, d !== 2 && d !== 4);
        }
      }
      for (i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
      finder(3, 3); finder(n - 4, 3); finder(3, n - 4);
      var ap = AP[v], last = ap.length - 1;
      ap.forEach(function (ay, ii) { ap.forEach(function (ax, jj) {
        if ((ii === 0 && jj === 0) || (ii === 0 && jj === last) || (ii === last && jj === 0)) return;
        for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
      }); });
      function fmt(mask) {
        var d = mask, rem = d;               // level M = 00
        for (var i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
        var bits = ((d << 10) | rem) ^ 0x5412, bit = function (i) { return ((bits >>> i) & 1) !== 0; };
        for (i = 0; i <= 5; i++) set(8, i, bit(i));
        set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
        for (i = 9; i < 15; i++) set(14 - i, 8, bit(i));
        for (i = 0; i < 8; i++) set(n - 1 - i, 8, bit(i));
        for (i = 8; i < 15; i++) set(8, n - 15 + i, bit(i));
        set(8, n - 8, true);
      }
      fmt(0);
      if (v >= 7) {
        var rem = v; for (i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1F25);
        var vb = (v << 12) | rem;
        for (i = 0; i < 18; i++) { var bt = ((vb >>> i) & 1) !== 0, a = n - 11 + i % 3, c = Math.floor(i / 3); set(a, c, bt); set(c, a, bt); }
      }
      var allBits = []; cw.forEach(function (byte) { for (var i = 7; i >= 0; i--) allBits.push((byte >>> i) & 1); });
      var bi = 0;
      for (var right = n - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5;
        for (var vert = 0; vert < n; vert++) for (var jx = 0; jx < 2; jx++) {
          var xx = right - jx, up = ((right + 1) & 2) === 0, yy = up ? n - 1 - vert : vert;
          if (!F[yy][xx]) { M[yy][xx] = bi < allBits.length ? allBits[bi] === 1 : false; bi++; }
        }
      }
      var MASK = [function (x, y) { return (x + y) % 2 === 0; }, function (x, y) { return y % 2 === 0; }, function (x) { return x % 3 === 0; }, function (x, y) { return (x + y) % 3 === 0; },
                  function (x, y) { return (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0; }, function (x, y) { return x * y % 2 + x * y % 3 === 0; },
                  function (x, y) { return (x * y % 2 + x * y % 3) % 2 === 0; }, function (x, y) { return ((x + y) % 2 + x * y % 3) % 2 === 0; }];
      function apply(m) { for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (!F[y][x] && MASK[m](x, y)) M[y][x] = !M[y][x]; }
      function score() {
        var s = 0, y, x, dark = 0;
        for (var pass = 0; pass < 2; pass++) for (y = 0; y < n; y++) {
          var run = 1, line = [];
          for (x = 0; x < n; x++) line.push(pass ? M[x][y] : M[y][x]);
          for (x = 1; x < n; x++) { if (line[x] === line[x - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } }
          if (run >= 5) s += run - 2;
          var str = line.map(function (b) { return b ? '1' : '0'; }).join(''), at = -1;
          while ((at = str.indexOf('10111010000', at + 1)) >= 0) s += 40;
          at = -1; while ((at = str.indexOf('00001011101', at + 1)) >= 0) s += 40;
        }
        for (y = 0; y < n - 1; y++) for (x = 0; x < n - 1; x++) { var c = M[y][x]; if (c === M[y][x + 1] && c === M[y + 1][x] && c === M[y + 1][x + 1]) s += 3; }
        for (y = 0; y < n; y++) for (x = 0; x < n; x++) if (M[y][x]) dark++;
        return s + Math.floor(Math.abs(dark * 100 / (n * n) - 50) / 5) * 10;
      }
      var best = 0, bs = Infinity;
      for (var m = 0; m < 8; m++) { apply(m); fmt(m); var sc = score(); if (sc < bs) { bs = sc; best = m; } apply(m); }
      apply(best); fmt(best);
      return M;
    }
    return function (text) {
      var M = make(text); if (!M) return '';
      var n = M.length, q = 4, p = '';
      for (var y = 0; y < n; y++) for (var x = 0; x < n; x++) if (M[y][x]) p += 'M' + (x + q) + ' ' + (y + q) + 'h1v1h-1z';
      return '<svg class="ret-qr" viewBox="0 0 ' + (n + 2 * q) + ' ' + (n + 2 * q) + '" width="184" height="184" role="img" aria-label="QR code for the UPI payment" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#fff"/><path d="' + p + '" fill="#000"/></svg>';
    };
  })();

  W.mfcQR = QR;
  W.mfcRet = { render: render, ended: ended, goalLine: goalLine, calFile: calFile, fee: feeNow };
})();
