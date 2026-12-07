/* assets/mfc-parrva.js — v1.0.4 (7 Dec 2026). The "Verified by PaRRVA" block on /performance/.
   Reads /parrva.json. Until PaRRVA's 90-day cool-off has passed (first_report) or while no figure is filled in, it
   says when verification started and when the first verified figures are due. After that it shows each portfolio's
   whole-period figures exactly as PaRRVA verified them, with the date and a link to PaRRVA's own reports. It never
   computes a figure itself and never names a stock. */
(function () {
  'use strict';
  var box = document.getElementById('pv-body');
  if (!box) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function day(iso) { var d = new Date(String(iso) + 'T00:00:00+05:30'); return isNaN(d) ? esc(iso) : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace('Sep ', 'Sept '); }
  function pc(v) { return v == null || !isFinite(v) ? '—' : (v < 0 ? '−' : '+') + Math.abs(Number(v)).toFixed(1) + '%'; }
  fetch('/parrva.json', { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
    if (!d) return;
    var link = '<a href="' + esc(d.reports_url || 'https://careparrva.com/reports') + '" target="_blank" rel="noopener noreferrer">PaRRVA&rsquo;s own reports</a>';
    var rows = (d.portfolios || []).filter(function (p) { return p.return_pct != null && isFinite(p.return_pct); });
    var due = new Date(String(d.first_report) + 'T00:00:00+05:30');
    if (!d.as_of || !rows.length || (isFinite(due) && Date.now() < due.getTime())) {
      box.innerHTML = '<p><b>Verification started on ' + day(d.submitted) + '.</b> All three portfolios are now reported to PaRRVA as they change. ' +
        'PaRRVA publishes nothing until its 90-day review period has passed, so the first verified figures are due from <b>' + day(d.first_report) + '</b>, and will appear here as PaRRVA issues them.</p>' +
        '<p class="dp-note">Until then, every figure on this page is a backtest. PaRRVA verifies only what happens after a portfolio is submitted; it cannot verify a backtest. See ' + link + '.</p>';
      return;
    }
    var hasAnn = rows.some(function (p) { return p.annualised_pct != null; });
    box.innerHTML = '<p>Each portfolio from the day it was first reported to PaRRVA, as PaRRVA verified it on <b>' + day(d.as_of) + '</b>.</p>' +
      '<div class="pf-cmp-w"><table class="pf-cmp"><thead><tr><th scope="col">Portfolio</th><th scope="col">Since</th><th scope="col">Return</th>' +
      (hasAnn ? '<th scope="col">A year</th>' : '') + '<th scope="col">Its benchmark</th><th scope="col">Deepest fall</th></tr></thead><tbody>' +
      rows.map(function (p) {
        return '<tr><th scope="row">' + esc(p.label) + '</th><td>' + day(p.since) + '</td><td>' + pc(p.return_pct) + '</td>' +
          (hasAnn ? '<td>' + pc(p.annualised_pct) + '</td>' : '') +
          '<td>' + (p.bench_pct != null ? pc(p.bench_pct) + (p.bench_name ? ' <small>' + esc(p.bench_name) + '</small>' : '') : '—') + '</td><td>' + pc(p.max_dd_pct) + '</td></tr>';
      }).join('') + '</tbody></table></div>' +
      '<p class="dp-note">Verified by PaRRVA (CareEdge Ratings, with NSE as its data centre). Past performance does not guarantee future returns. Check them yourself: ' + link + '.</p>';
  }).catch(function () {});
})();
