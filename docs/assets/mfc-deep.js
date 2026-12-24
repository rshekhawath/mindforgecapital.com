/* MindForge — the deep pages (V42.3)
   One small script for How it works · Risk · Methodology · Compare · Learn, and
   for the homepage's Factor Report form. Every block switches on only when its
   own element is on the page, and every one fails soft: no element, no data, or a
   failed request leaves the page exactly as its HTML wrote it.

   Data it reads is public and aggregate: /screener/market.json and /screener/backtest-months.json. The only request it
   SENDS is an e-mail address the reader typed into a Factor Report form (or an
   unsubscribe key from a link in one of those e-mails). */
(function (w, d) {
  'use strict';
  var GAS = 'https://script.google.com/macros/s/AKfycbxOAkgF6naSDlx8q4mt1n3vJvd1gywpYT_iiYvt94ddYeqaniNI4ggM7idJTJHhA6RH8w/exec';
  var MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  function ready(fn) { if (d.readyState !== 'loading') fn(); else d.addEventListener('DOMContentLoaded', fn); }
  function $(sel, root) { return (root || d).querySelector(sel); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function day(iso, withYear) {
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); if (!m) return '';
    return Number(m[3]) + ' ' + MONTHS[Number(m[2]) - 1] + (withYear ? ' ' + m[1] : '');
  }
  function sgn(v, dp, unit) {
    if (v == null || !isFinite(v)) return '—';
    dp = dp == null ? 2 : dp; unit = unit == null ? '%' : unit;
    var s = Math.abs(v).toFixed(dp);
    if (Number(s) === 0) return (0).toFixed(dp) + unit;
    return (v > 0 ? '+' : '−') + s + unit;
  }
  function tone(v) { return v > 0.05 ? 'dp-up' : (v < -0.05 ? 'dp-down' : ''); }
  function track(e, l) { try { if (typeof w.mfcTrack === 'function') w.mfcTrack(e, l); } catch (x) {} }
  var memo = {};
  function getJSON(p) {
    if (!memo[p]) memo[p] = fetch(p, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
    return memo[p];
  }
  function post(obj) {
    return fetch(GAS, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(obj) })
      .then(function (r) { return r.json(); });
  }

  // ── 1 · entrance reveal for the deep pages (the calculator family's idiom) ──
  function reveal() {
    if (!d.body || !d.body.classList.contains('dp-page')) return;
    var els = [].slice.call(d.querySelectorAll('.fade-up'));
    if (!els.length) return;
    function all() { els.forEach(function (e) { e.classList.add('in'); }); }
    var reduce = w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || !('IntersectionObserver' in w)) { all(); return; }
    var io = new IntersectionObserver(function (en) {
      en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in'); io.unobserve(x.target); } });
    }, { threshold: 0.08, rootMargin: '0px 0px -6% 0px' });
    els.forEach(function (e) { io.observe(e); });
    setTimeout(all, 2600);                       // nothing may stay invisible
  }

  // ── 2 · the Factor Report by e-mail ─────────────────────────────────────
  function frForms() {
    [].slice.call(d.querySelectorAll('form[data-fr]')).forEach(function (f) {
      f.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var inp = f.querySelector('input[type="email"]'), btn = f.querySelector('button'), msg = f.querySelector('.dp-fr-msg');
        var email = (inp && inp.value || '').trim();
        var say = function (t, cls) { if (msg) { msg.textContent = t; msg.className = 'dp-fr-msg' + (cls ? ' ' + cls : ''); } };
        if (!/^[^\s@<>"']+@[^\s@<>"']+\.[a-z]{2,}$/i.test(email)) { say('Please enter a valid e\u2011mail address.', 'is-err'); if (inp) inp.focus(); return; }
        if (btn) btn.disabled = true;
        say('Adding you…', '');
        post({ action: 'subscribe_fr', email: email, source: (location.pathname || '/').slice(0, 40) })
          .then(function (r) {
            if (r && r.status === 'ok') {
              say(r.already ? 'You are already on the list.' : 'Done. A short welcome e\u2011mail is on its way, with a one-click unsubscribe.', 'is-ok');
              if (inp) inp.value = '';
              track('fr_subscribe', location.pathname);
            } else say((r && r.error) || 'That did not go through. Please try again in a minute.', 'is-err');
          })
          .catch(function () { say('That did not go through. Please try again in a minute.', 'is-err'); })
          .then(function () { if (btn) btn.disabled = false; });
      });
    });
  }

  // ── 3 · one-click unsubscribe (the key arrives in the URL from an e-mail) ──
  function unsubscribe() {
    var box = $('#dp-unsub'); if (!box) return;
    var m = /[?&]unsub=([a-f0-9]{16,64})/i.exec(location.search || ''); if (!m) return;
    try { history.replaceState(null, '', location.pathname + location.hash); } catch (e) {}   // the key leaves the address bar at once
    box.hidden = false;
    box.textContent = 'Taking you off the Factor Report list…';
    post({ action: 'fr_unsubscribe', key: m[1] })
      .then(function (r) {
        box.textContent = (r && r.status === 'ok' && r.unsubscribed)
          ? 'Done: you are off the Factor Report list and nothing more will be sent.'
          : 'That unsubscribe link did not match a subscription. If e\u2011mails keep arriving, reply to one with “unsubscribe”.';
      })
      .catch(function () { box.textContent = 'That did not go through. Please open the link again in a minute, or reply to any of our e\u2011mails with “unsubscribe”.'; });
  }

  // ── 5 · market weather (Learn hub) ────────────────────────────────────────
  var LONG = {
    'rising-calm': 'Steady, rising markets are the conditions in which strategies that rank stocks on their recent trends have historically done best: leadership tends to persist from one month to the next.',
    'rising-nervous': 'Trends are still up, but daily swings are larger than usual and leadership can rotate quickly.',
    'falling': 'In a falling market most stocks fall together, and a book of recent leaders usually falls too; for such a book the useful number is the gap to its index, not the sign of the return.',
    'rebound': 'Sharp rebounds after a fall are the months in which strategies that rank on recent trends have historically lagged most: the previous quarter’s laggards often lead the bounce (Daniel & Moskowitz, “Momentum Crashes”, 2016).',
    'steadying': 'With the index below its long-run average but no longer falling, leadership is unsettled: trends are shorter and less reliable than in a steady rise.'
  };
  function crore(v) { return v == null || !isFinite(v) ? '—' : '<span style="white-space:nowrap">' + (v < 0 ? '−' : '+') + '₹' + Math.round(Math.abs(v)).toLocaleString('en-IN') + ' cr</span>'; }
  function weather() {
    var root = $('#dp-weather-root'); if (!root) return;
    getJSON('/screener/market.json').then(function (mk) {
      if (!mk || !mk.indices || !mk.indices.nifty50) return;
      var n = mk.indices.nifty50, rows = [];
      if (n.vs200 != null) rows.push(['Trend', 'The Nifty 50 is <b>' + Math.abs(n.vs200).toFixed(1) + '% ' + (n.vs200 >= 0 ? 'above' : 'below') + '</b> its 200\u2011day average.']);
      if (mk.breadth) rows.push(['Breadth', '<b>' + Math.round(mk.breadth.above200) + '%</b> of ' + Number(mk.breadth.n).toLocaleString('en-IN') + ' NSE stocks are above their 200\u2011day average, and ' + Math.round(mk.breadth.above50) + '% above their 50\u2011day.']);
      if (mk.vix && mk.vix.last != null) rows.push(['Volatility', 'India VIX <b>' + mk.vix.last.toFixed(1) + '</b>, higher than ' + mk.vix.pctile_1y + '% of the past year’s readings.']);
      if (mk.flows) rows.push(['Flows', 'Over the last ' + mk.flows.days + ' sessions on record, FIIs sold on <b>' + mk.flows.fii_sell_days + '</b> (net ' + crore(mk.flows.fii_net_cr) + ') and DIIs bought on <b>' + mk.flows.dii_buy_days + '</b> (net ' + crore(mk.flows.dii_net_cr) + ').']);
      var sc = mk.indices.smallcap250;
      if (sc && sc.m1 != null && n.m1 != null) rows.push(['Size', 'Over the last month the Nifty Smallcap 250 moved <span class="' + tone(sc.m1) + '">' + sgn(sc.m1, 1) + '</span> against <span class="' + tone(n.m1) + '">' + sgn(n.m1, 1) + '</span> for the Nifty 50.']);
      var ss = (mk.styles || []).filter(function (x) { return x.m1 != null; }).sort(function (a, b) { return b.m1 - a.m1; });
      if (ss.length) rows.push(['Style', ss.map(function (x) { return esc(x.short) + ' <span class="' + tone(x.m1) + '">' + sgn(x.m1, 1) + '</span>'; }).join(' · ') + ' over the last month, through ETFs that track NSE’s factor indices.']);
      var key = mk.regime && mk.regime.key;
      root.innerHTML = '<p>' + (mk.regime ? 'Today’s reading: <span class="dp-pill is-' + esc(key) + '">' + esc(mk.regime.label) + '</span> ' : '') + '<span class="dp-note">to the ' + day(mk.as_of, true) + ' close' + (n.as_of && n.as_of < mk.as_of ? ', index levels to ' + day(n.as_of, true) : '') + '</span></p>' +
        '<div class="dp-rows">' + rows.map(function (r) { return '<div class="dp-row"><span>' + r[0] + '</span><span>' + r[1] + '</span></div>'; }).join('') + '</div>' +
        (key && LONG[key] ? '<p>' + LONG[key] + ' <span class="dp-note">General research, not a forecast.</span></p>' : '') +
        '<p class="dp-note">Sources: NSE official closes and FII/DII provisional data; Yahoo Finance for index levels and India VIX; the MindForge stock snapshot for breadth. The label follows published rules: the trend is the Nifty 50 against its 200\u2011session average, “nervous” is India VIX at or above its 70th percentile of the past year, and a rebound is the index at least 5% off a 3-month low after a fall of 8% or more.</p>';
    });
  }

  // ── 6 · the backtest's monthly range (Risk page) ─────────────────────────
  function q(a, p) { var x = (a.length - 1) * p, lo = Math.floor(x), hi = Math.ceil(x); return a[lo] + (a[hi] - a[lo]) * (x - lo); }
  function ranges() {
    var els = [].slice.call(d.querySelectorAll('[data-dp-range]')); if (!els.length) return;
    getJSON('/screener/backtest-months.json').then(function (bm) {
      if (!bm || !bm.books) return;
      els.forEach(function (el) {
        var b = bm.books[el.getAttribute('data-dp-range')]; if (!b || !b.months || b.months.length < 12) return;
        var v = b.months.map(function (m) { return m[1]; }).sort(function (a, c) { return a - c; });
        var lo = v[0], hi = v[v.length - 1], p10 = q(v, 0.1), p50 = q(v, 0.5), p90 = q(v, 0.9), sp = (hi - lo) || 1;
        var neg = v.filter(function (x) { return x < 0; }).length;
        var pos = function (x) { return ((x - lo) / sp * 100).toFixed(2) + '%'; };
        el.innerHTML = '<p>' + b.n + ' backtest months' + (b.range ? ' (' + esc(b.range.replace(/\s*·.*$/, '')) + ')' : '') + ': <b>' + neg + '</b> ended negative; the middle 80% ended between ' + sgn(p10, 1) + ' and ' + sgn(p90, 1) + ', the median month was ' + sgn(p50, 1) + ', the worst <span class="dp-down">' + sgn(lo, 1) + '</span> and the best <span class="dp-up">' + sgn(hi, 1) + '</span>.</p>' +
          '<div class="dp-range" role="img" aria-label="' + esc('Monthly backtest returns from ' + sgn(lo, 1) + ' to ' + sgn(hi, 1) + ', middle 80% between ' + sgn(p10, 1) + ' and ' + sgn(p90, 1)) + '">' +
          '<span class="r-track"></span><span class="r-band" style="left:' + pos(p10) + ';width:' + ((p90 - p10) / sp * 100).toFixed(2) + '%"></span>' +
          '<span class="r-tick" style="left:' + pos(p50) + '"></span>' +
          '<span class="r-lbl" style="left:0">' + sgn(lo, 1) + '</span><span class="r-lbl" style="right:0">' + sgn(hi, 1) + '</span></div>' +
          '<p class="dp-note">Backtest, before tax: the same months the strategy page’s calendar prints. Shaded: the middle 80% of months; the tick is the median.</p>';
      });
    });
  }

  // ── 8 · hand-raise clicks (page name only, never a message) ───────────────
  function handRaise() {
    d.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a[data-track]');
      if (a) track(a.getAttribute('data-track'), location.pathname);
    });
  }

  ready(function () {
    [reveal, frForms, unsubscribe, weather, ranges, handRaise].forEach(function (f) { try { f(); } catch (e) {} });
  });
})(window, document);
