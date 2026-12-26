/* assets/mfc-mine.js — v1.2.0 (markdowns/member-retention-plan-2026-12-16.md, S4): "Your companies".
   On the Scanner and the Integrity Score, a member who has recorded holdings on this device can see just their own
   names: ?mine=1 opens the panel, and a link offers it otherwise. The holdings are read from mfc_hold_v1 on the device,
   so nothing about them goes into the URL or to a server; each company's facts come from the public co/ files. */
(function () {
  'use strict';
  var D = document, W = window;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var BOOK = { sm: /smallmicro/i, lm: /largemidcap/i, ma: /multiasset/i };
  function mine(only) {
    var all = {}, out = {};
    try { all = JSON.parse(localStorage.getItem('mfc_hold_v1') || '{}') || {}; } catch (e) {}
    Object.keys(all).forEach(function (b) {
      if (/^demo::/.test(b) || BOOK.ma.test(b) || (only && BOOK[only] && !BOOK[only].test(b))) return;   // the sample's book is never "yours"; v1.4.3: nor are MultiAsset's funds companies (each was a row of dashes)
      var h = (all[b] && all[b].h) || {}; Object.keys(h).forEach(function (t) { if (Number(h[t] && h[t].q) > 0 && /^[A-Z0-9&\-]{1,20}$/.test(t)) out[t] = 1; }); });
    return Object.keys(out).sort();
  }
  function f(v, d) { d = d == null ? 1 : d; return v == null || isNaN(v) ? '—' : Number(v).toLocaleString('en-IN', { minimumFractionDigits: d, maximumFractionDigits: d }).replace(/^-/, '−'); }
  function ready(fn) { if (D.readyState !== 'loading') fn(); else D.addEventListener('DOMContentLoaded', fn); }
  ready(function () {
    var mp = new URLSearchParams(location.search).get('mine') || '', only = BOOK[mp] ? mp : '';
    var T = mine(only); if (!T.length) return;
    var here = /\/screener\//.test(location.pathname) ? 'screener' : 'scores';
    var anchor = D.querySelector('main h1'); if (!anchor) return;
    var host = anchor.closest('header, .content-header, section, div') || anchor.parentNode;
    var want = mp === '1' || !!only;
    var box = D.createElement('section'); box.className = 'mfc-mine'; box.id = 'mine';
    host.parentNode.insertBefore(box, host.nextSibling);
    if (!want) {
      box.innerHTML = '<p class="mfc-mine-l"><a href="?mine=1#mine">Show only my ' + T.length + ' compan' + (T.length === 1 ? 'y' : 'ies') + ' →</a></p>';
      return;
    }
    box.setAttribute('aria-labelledby', 'mine-h');      // v1.4.7: only here; the link alone has no heading to be named by
    box.innerHTML = '<h2 id="mine-h">Your companies <small>' + T.length + ', from the holdings on this device</small></h2><p class="mfc-mine-n">Loading…</p>';
    /* v1.4.3: the page is still filling when the browser goes to #mine, so go there again once the table is in, unless the reader has
       moved, or came Back or reloaded (the browser puts them where they were). The browser's own scroll must be a jump as well: on an
       iPhone a smooth one was still running and added its distance to this one, which left the heading above the screen */
    var root = D.documentElement, nav = (W.performance && performance.getEntriesByType && performance.getEntriesByType('navigation')[0]) || {};
    var go = location.hash === '#mine' && nav.type !== 'back_forward' && nav.type !== 'reload', moved = 0;
    if (go) root.style.scrollBehavior = 'auto';
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (e) { W.addEventListener(e, function () { moved = 1; }, { passive: true, once: true }); });
    try { if (W.mfcTrack) W.mfcTrack('mine_view', here); } catch (e) {}
    Promise.all(T.map(function (t) { return fetch('/screener/co/' + String(t).replace(/[^A-Za-z0-9._-]/g, '_') + '.json').then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; }); }))
      .then(function (rows) {
        var R = T.map(function (t, i) { return { t: t, c: rows[i] || {} }; }).sort(function (a, z) { return (Number(z.c._overall) || -1) - (Number(a.c._overall) || -1); });
        var link = here === 'screener' ? '/screener/company.html?symbol=' : '/scores/company.html?symbol=';
        box.innerHTML = '<h2 id="mine-h">Your companies <small>' + T.length + ', from the holdings on this device</small></h2>' +
          '<div class="mfc-mine-w"><table class="mfc-mine-t"><thead><tr><th scope="col">Company</th><th scope="col">Industry</th><th scope="col" class="n">Integrity Score</th><th scope="col" class="n">Quality</th><th scope="col" class="n">Value</th><th scope="col" class="n">Growth</th><th scope="col" class="n">P/E</th><th scope="col" class="n">ROE</th></tr></thead><tbody>' +
          R.map(function (r) {
            var c = r.c;
            return '<tr><th scope="row"><a href="' + link + encodeURIComponent(r.t) + '">' + esc(String(c.name || r.t).replace(/\s+(Limited|Ltd\.?)$/i, '')) + '</a><small>' + esc(r.t) + (c.industry ? '<span class="mfc-mine-i">' + esc(c.industry) + '</span>' : '') + '</small></th><td>' + esc(c.industry || '—') + '</td>' +
              '<td class="n"><b>' + f(c._overall, 0) + '</b></td><td class="n">' + f(c._q, 0) + '</td><td class="n">' + f(c._v, 0) + '</td><td class="n">' + f(c._g, 0) + '</td>' +
              '<td class="n">' + f(c.pe_ratio) + '</td><td class="n">' + (c.roe == null ? '—' : f(c.roe) + '%') + '</td></tr>';
          }).join('') + '</tbody></table></div><p class="mfc-mine-n">Scores are out of 100. <a href="' + location.pathname + '">Show all companies</a></p>';
        if (!go) return;
        if (!moved) box.scrollIntoView({ behavior: 'instant', block: 'start' });
        var back = function () { setTimeout(function () { root.style.scrollBehavior = ''; }, 500); };
        if (D.readyState === 'complete') back(); else W.addEventListener('load', back, { once: true });
      });
  });
})();
