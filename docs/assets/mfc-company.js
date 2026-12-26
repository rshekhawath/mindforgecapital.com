/* ============================================================================
   MFC Company Deep-Dive — shared enrichment (V23.5)
   ----------------------------------------------------------------------------
   The stock detail page — /scores/company.html — was thin: an Overview / Ratios /
   Shareholding / About set of tabs where "About" was one description paragraph
   plus a 7-row fact grid. This module turns the detail page into a proper
   company profile without duplicating logic in the big HTML file.

   V26.8: this used to be mounted on TWO detail pages, /screener/company.html and
   /scores/company.html. Mounting this deep-dive on both is precisely what made
   them converge — the Scanner page ended up rendering everything the Integrity
   Score page did, minus the score pillars, so it was a strict subset. The site
   now has ONE canonical per-stock page (/scores/company.html) and
   /screener/company.html is a redirect stub, so this module has a single host.

   It renders, purely client-side from the SAME snapshot both pages already load
   (screener/stocks.json, ~98 fields/stock, full universe in memory):

     1. an always-visible "what this company does" business strip under the KPIs
     2. a rebuilt Company tab:
          • full business description
          • V23.5 "business by the numbers" — scale & footprint tiles
          • expanded key-facts grid (incl. a market-cap category)
          • dividend + ownership + volatility snapshot
          • V23.5 "how the money flows" — a revenue→net-profit waterfall
          • V23.5 balance-sheet & solvency panel (cash vs debt, coverage)
          • V23.5 cash conversion cycle (working-capital days)
          • V23.5 "what the numbers show" — derived strengths / watch-outs
          • PEER comparison table (largest names in the same industry)
          • "how it compares within its sector" percentile context

   Design rules:
     • Reuse the pages' existing CSS variables + card/grid classes so light &
       dark themes (var-flip via mfc-finish.css) are handled automatically.
     • Everything is wrapped in try/catch and degrades gracefully — if the
       universe can't be read, the description + facts + dividend still render.
     • Page-agnostic: reads the universe from whichever global is present
       (window.MFCScores on the scores page, window.MFCScreenerData on the
       scanner page).
     • SANITY GUARDS matter (V23.5): the upstream snapshot carries genuine junk
       for a minority of names — negative revenue, gross_margin 0 on banks whose
       gross profit equals revenue, |operating_margin| of 186%, 21,250-day cash
       cycles. Every derived panel validates its inputs and hides itself rather
       than render a nonsense number. Panels are computed from the values they
       actually display, so a card never contradicts its own bars.
     • Observations are factual read-outs of the snapshot, never advice.

   Entry point: window.MFCCompany.render(D)  — call it once, after the page has
   its stock object D (i.e. right after renderAbout()).
   ========================================================================== */
(function () {
  "use strict";

  // ── tiny helpers ──────────────────────────────────────────────────────────
  function num(v) { if (v === null || v === undefined || v === "") return null; var n = Number(v); return isFinite(n) ? n : null; }
  // Treat "N/A" / blank as genuinely absent — the snapshot uses "N/A" as a
  // placeholder sector/industry (screener-data.js already filters it out).
  function clean(v) { if (v == null) return null; v = String(v).trim(); return (!v || v.toUpperCase() === "N/A" || v === "—") ? null : v; }
  /* v1.3.9: the site's number style, as on the Scanner: a comma in the thousands, a true minus, and no "−0.0" */
  function fx(v, dp) {
    v = num(v); if (v == null) return "—";
    dp = dp == null ? 2 : dp;
    return v.toLocaleString("en-IN", { minimumFractionDigits: dp, maximumFractionDigits: dp }).replace(/^-(?=[0.,]*$)/, "").replace("-", "\u2212");
  }
  function pctS(v, dp) { v = num(v); return v == null ? "—" : fx(v, dp == null ? 1 : dp) + "%"; }
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // Negative amounts (net cash, negative working capital, a loss at some line of
  // the waterfall) carry the sign OUTSIDE the currency — "−₹96 Cr", never
  // "₹-96 Cr" — and a value that rounds to zero never prints as "−₹0 Cr".
  function crStr(cr) {
    cr = num(cr); if (cr == null) return "—";
    var sign = cr < 0 ? "−" : "", a = Math.abs(cr);
    if (a >= 100000) return sign + "₹" + (a / 100000).toFixed(2) + " L Cr";
    var r = Math.round(a);
    if (r === 0) sign = "";
    return sign + "₹" + r.toLocaleString("en-IN") + " Cr";
  }
  function el(id) { return document.getElementById(id); }

  // ── V23.7: grow-on-reveal ──────────────────────────────────────────────────
  //    The V23.5 panels declared `transition:width .8s` on their bars but painted
  //    each bar at its FINAL width in the same frame it was inserted — a CSS
  //    transition only fires on a *change*, so nothing ever animated and the
  //    newest surfaces were the only bars on the site that snapped into place
  //    (the dashboard's .alloc-bar and the factor-report's .fr-bar both grow).
  //    Panels render their bars at the zero state carrying a data-grow-* target;
  //    this wires them to animate to it as each card scrolls into view — which
  //    also covers the Company tab being hidden at load, since an element inside
  //    display:none never intersects and so grows the moment the tab is opened.
  var REDUCED = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function applyGrow(node) {
    var w = node.getAttribute("data-grow-w"), l = node.getAttribute("data-grow-left");
    if (w != null) node.style.width = w;
    if (l != null) node.style.left = l;
    node.removeAttribute("data-grow-w");
    node.removeAttribute("data-grow-left");
  }
  function growOnReveal(root) {
    if (!root) return;
    var nodes = root.querySelectorAll("[data-grow-w],[data-grow-left]");
    if (!nodes.length) return;
    // No IO (or motion is unwelcome) → land on the final value immediately, so
    // a panel is never left stuck at its zero state.
    if (REDUCED || !("IntersectionObserver" in window)) {
      Array.prototype.forEach.call(nodes, applyGrow);
      return;
    }
    // Observe each bar's CARD, never the bar: at the zero state a bar is 0px
    // wide, and a zero-area target is exactly the case where intersection
    // ratios are least dependable. The card always has real area, and watching
    // it lets one card's bars cascade together in document order.
    var groups = [], byCard = [];
    Array.prototype.forEach.call(nodes, function (n) {
      var card = (n.closest && n.closest(".card")) || root;
      var i = byCard.indexOf(card);
      if (i < 0) { byCard.push(card); groups.push([n]); } else { groups[i].push(n); }
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        io.unobserve(en.target);
        var members = groups[byCard.indexOf(en.target)] || [];
        // Next frame: the zero state has to be painted once before the change,
        // or the browser coalesces both values and skips the transition.
        requestAnimationFrame(function () {
          members.forEach(function (n, i) {
            if (i === 0) return applyGrow(n);
            setTimeout(function () { applyGrow(n); }, i * 70); // cascade in order
          });
        });
      });
    // threshold 0 + a negative bottom margin, deliberately: a ratio-based
    // threshold is unreachable for any card taller than ~5x the viewport, and
    // these cards grow with the data. This fires once the card's top edge
    // crosses ~88% of the viewport, whatever its height.
    }, { threshold: 0, rootMargin: "0px 0px -12% 0px" });
    byCard.forEach(function (c) { io.observe(c); });
    window.addEventListener("beforeprint", function () {   // v1.4.1: on paper too, at full length at once
      Array.prototype.forEach.call(nodes, function (n) {
        if (n.hasAttribute("data-grow-w") || n.hasAttribute("data-grow-left")) { n.style.transition = "none"; applyGrow(n); }
      });
    });
  }

  function quantile(sorted, q) {
    if (!sorted.length) return null;
    var pos = (sorted.length - 1) * q, base = Math.floor(pos), rest = pos - base;
    return sorted[base + 1] !== undefined ? sorted[base] + rest * (sorted[base + 1] - sorted[base]) : sorted[base];
  }

  // ── read the full universe from whichever data layer the page loaded ──────
  function universe() {
    // Never rejects: a failed universe fetch must still leave the universe-
    // independent panels (scale tiles, facts) rendering off the stock itself.
    try {
      // V44.3 — the engine no longer holds the whole market on a company page; it fetches the
      // columns these panels read when asked, once the stock's own panels are on screen.
      if (window.MFCScores && typeof window.MFCScores.universe === "function")
        return window.MFCScores.universe().catch(function () { return []; });
      if (window.MFCScores && typeof window.MFCScores.all === "function") {
        var a = window.MFCScores.all();
        if (a && a.length) return Promise.resolve(a);
        if (typeof window.MFCScores.load === "function")
          return Promise.resolve(window.MFCScores.load())
            .then(function () { return window.MFCScores.all() || []; })
            .catch(function () { return []; });
      }
      if (window.MFCScreenerData && typeof window.MFCScreenerData.load === "function")
        return window.MFCScreenerData.load()
          .then(function (b) { return (b && b.stocks) || []; })
          .catch(function () { return []; });
    } catch (e) {}
    return Promise.resolve([]);
  }

  // ── one-time scoped stylesheet (all colours via the page's theme vars) ────
  function injectStyle() {
    if (el("mfx-style")) return;
    var css = `
    .mfx-strip{margin-bottom:16px}
    .mfx-strip .card-body{padding:16px 20px 18px}
    .mfx-eyebrow{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:var(--accent2);display:flex;align-items:center;gap:7px;margin-bottom:9px}
    .mfx-eyebrow::before{content:"";width:5px;height:5px;border-radius:50%;background:var(--accent2)}
    .mfx-desc{font-size:14px;line-height:1.75;color:var(--text2);margin:0}
    .mfx-clamp{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
    .mfx-more{appearance:none;-webkit-appearance:none;border:none;background:none;cursor:pointer;font:inherit;font-size:12.5px;font-weight:700;color:var(--accent2);padding:6px 0 0;display:inline-block}
    .mfx-more:hover{color:var(--ink-link,var(--accent));text-decoration:underline}
    .mfx-chips{display:flex;flex-wrap:wrap;gap:8px;margin-top:13px}
    .mfi{width:1.05em;height:1.05em;vertical-align:-0.17em;flex:none}
    .mfx-chip{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:600;color:var(--text2);background:var(--ink);border:0.5px solid var(--border2);border-radius:999px;padding:5px 12px;line-height:1.3}
    .mfx-chip b{color:var(--white);font-weight:700}
    .mfx-chip.accent{color:var(--accent2);background:rgba(37,99,235,.07);border-color:var(--border2)}
    .mfx-chip a{color:inherit;text-decoration:none}
    .mfx-chip a:hover{text-decoration:underline}
    .mfx-src{font-size:11px;color:var(--text3);font-weight:500}
    .mfx-facts .ii-value a{color:var(--accent2);text-decoration:none;word-break:break-word}
    .mfx-facts .ii-value a:hover{text-decoration:underline}
    /* dividend / ownership snapshot */
    .mfx-snap{display:flex;flex-direction:column;gap:14px}
    .mfx-line{font-size:12.5px;color:var(--text2);line-height:1.6}
    .mfx-line b{color:var(--white)}
    .mfx-own-bar{display:flex;height:12px;border-radius:6px;overflow:hidden;border:0.5px solid var(--border);margin:4px 0 6px}
    .mfx-own-seg{height:100%;transition:width .8s cubic-bezier(.22,1,.36,1)}
    .mfx-own-key{display:flex;gap:14px;flex-wrap:wrap;font-size:11.5px;color:var(--text3)}
    .mfx-own-key span{display:inline-flex;align-items:center;gap:5px}
    .mfx-sw{width:10px;height:10px;border-radius:2px;display:inline-block}
    .mfx-tag{display:inline-block;font-size:11px;font-weight:700;padding:2px 9px;border-radius:6px}
    .mfx-tag.good{color:var(--green);background:rgba(5,150,105,.12)}
    .mfx-tag.warn{color:var(--gold);background:rgba(217,119,6,.12)}
    .mfx-tag.mut{color:var(--text3);background:var(--ink)}
    /* peer table */
    .mfx-note{font-size:12px;color:var(--text3);margin:0 0 12px;line-height:1.6}
    .mfx-tablewrap{overflow-x:auto;-webkit-overflow-scrolling:touch;margin:0 -4px}
    .mfx-table{width:100%;border-collapse:collapse;font-size:12.5px;min-width:540px}
    .mfx-table th{text-align:right;font-size:10.5px;font-weight:700;color:var(--text3);text-transform:uppercase;letter-spacing:.04em;padding:0 12px 9px;border-bottom:0.5px solid var(--border2);white-space:nowrap}
    .mfx-table th:first-child,.mfx-table td:first-child{text-align:left}
    .mfx-table td{padding:10px 12px;border-bottom:0.5px solid var(--border);white-space:nowrap;color:var(--text2);font-variant-numeric:tabular-nums}
    .mfx-table tbody tr:last-child td{border-bottom:none}
    .mfx-table tbody tr{transition:background .15s}
    .mfx-table tbody tr:hover{background:rgba(37,99,235,.05)}
    .mfx-table a{color:var(--accent2);text-decoration:none;font-weight:600}
    .mfx-table a:hover{text-decoration:underline}
    .mfx-pname{color:var(--white);font-weight:600}
    .mfx-psym{color:var(--text3);font-size:11px;font-weight:500}
    .mfx-row-self{background:rgba(37,99,235,.07)!important}
    .mfx-row-self td:first-child{box-shadow:inset 3px 0 0 var(--accent)}
    .mfx-selftag{font-size:9.5px;font-weight:800;color:var(--accent2);background:rgba(37,99,235,.14);padding:1px 6px;border-radius:4px;margin-left:7px;vertical-align:middle;letter-spacing:.03em}
    .mfx-score{display:inline-block;min-width:30px;text-align:center;font-weight:800;padding:2px 7px;border-radius:6px;color:#fff}
    /* sector-percentile context */
    .mfx-ctx{display:flex;flex-direction:column;gap:17px}
    .mfx-ctx-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:8px}
    .mfx-ctx-label{font-size:12.5px;color:var(--text2);font-weight:600}
    .mfx-ctx-label small{color:var(--text3);font-weight:500}
    .mfx-ctx-val{font-size:13px;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums;white-space:nowrap}
    .mfx-track{position:relative;height:8px;border-radius:6px;background:linear-gradient(90deg,var(--ink) 0%,var(--ink3) 100%);border:0.5px solid var(--border)}
    .mfx-median{position:absolute;top:-4px;bottom:-4px;width:2px;background:var(--text3);border-radius:2px;opacity:.7}
    .mfx-dot{position:absolute;top:50%;width:14px;height:14px;border-radius:50%;transform:translate(-50%,-50%);border:2px solid var(--ink2);box-shadow:0 1px 4px rgba(8,15,30,.3);z-index:2;transition:left .9s cubic-bezier(.22,1,.36,1)}
    .mfx-ctx-foot{display:flex;justify-content:space-between;font-size:10.5px;color:var(--text3);margin-top:6px;font-variant-numeric:tabular-nums}
    .mfx-legend{display:flex;gap:16px;flex-wrap:wrap;font-size:11px;color:var(--text3);margin-top:2px}
    .mfx-legend span{display:inline-flex;align-items:center;gap:6px}
    /* ── V23.5: scale & footprint tiles ──
       Fixed column counts, not auto-fit: the card renders up to 8 tiles and
       auto-fit packed 7 across at desktop width, orphaning the 8th on its own
       row. 4/3/2 columns keep the grid balanced at every breakpoint. */
    .mfx-tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
    .mfx-tile{background:var(--ink);border:0.5px solid var(--border);border-radius:var(--r-sm,10px);padding:13px 14px}
    .mfx-tile-l{font-size:10.5px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--text3);margin-bottom:6px}
    .mfx-tile-v{font-size:17px;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums;line-height:1.25}
    .mfx-tile-s{font-size:11px;color:var(--text3);margin-top:4px;line-height:1.45}
    /* ── V23.5: money-flow waterfall ── */
    .mfx-flow{display:flex;flex-direction:column;gap:13px}
    .mfx-fl-head{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin-bottom:5px}
    .mfx-fl-label{font-size:12.5px;font-weight:600;color:var(--text2)}
    .mfx-fl-label small{display:block;font-weight:500;color:var(--text3);font-size:11px;margin-top:2px}
    .mfx-fl-val{font-size:13px;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums;white-space:nowrap;text-align:right}
    .mfx-fl-val small{display:block;font-weight:600;font-size:11px;margin-top:2px}
    .mfx-fl-track{height:10px;border-radius:6px;background:var(--ink);border:0.5px solid var(--border);overflow:hidden}
    .mfx-fl-bar{height:100%;border-radius:6px;transition:width .8s cubic-bezier(.22,1,.36,1)}
    .mfx-fl-neg{font-size:11px;font-weight:700;color:var(--red)}
    .mfx-foot{font-size:12.5px;color:var(--text2);line-height:1.65;margin:15px 0 0;padding-top:14px;border-top:0.5px solid var(--border)}
    .mfx-foot b{color:var(--white)}
    /* ── V23.5: balance sheet ── */
    .mfx-bs-bars{display:flex;flex-direction:column;gap:9px;margin-bottom:4px}
    .mfx-bs-row{display:grid;grid-template-columns:64px 1fr auto;align-items:center;gap:10px;font-size:12px}
    .mfx-bs-k{color:var(--text3);font-weight:600}
    .mfx-bs-t{height:9px;border-radius:5px;background:var(--ink);border:0.5px solid var(--border);overflow:hidden}
    .mfx-bs-b{height:100%;border-radius:5px;transition:width .8s cubic-bezier(.22,1,.36,1)}
    .mfx-bs-v{font-weight:700;color:var(--white);font-variant-numeric:tabular-nums;white-space:nowrap}
    .mfx-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(132px,1fr));gap:10px;margin-top:14px;padding-top:14px;border-top:0.5px solid var(--border)}
    .mfx-m{background:var(--ink);border:0.5px solid var(--border);border-radius:8px;padding:10px 11px}
    .mfx-m-l{font-size:10.5px;color:var(--text3);font-weight:600;margin-bottom:5px;line-height:1.35}
    .mfx-m-v{font-size:14px;font-weight:800;font-variant-numeric:tabular-nums;line-height:1.2}
    .mfx-m-s{font-size:10.5px;color:var(--text3);margin-top:3px}
    /* ── V23.5: cash conversion cycle ── */
    .mfx-cc{display:flex;flex-direction:column;gap:11px}
    .mfx-cc-row{display:grid;grid-template-columns:132px 1fr 64px;align-items:center;gap:11px;font-size:12px}
    .mfx-cc-k{color:var(--text2);font-weight:600;line-height:1.35}
    .mfx-cc-k small{display:block;color:var(--text3);font-weight:500;font-size:10.5px}
    .mfx-cc-t{height:9px;border-radius:5px;background:var(--ink);border:0.5px solid var(--border);overflow:hidden}
    .mfx-cc-b{height:100%;border-radius:5px;transition:width .8s cubic-bezier(.22,1,.36,1)}
    .mfx-cc-v{text-align:right;font-weight:700;color:var(--white);font-variant-numeric:tabular-nums}
    /* ── V23.5: strengths / watch-outs ── */
    .mfx-sig{display:grid;grid-template-columns:1fr 1fr;gap:22px}
    .mfx-sig-h{font-size:11.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;display:flex;align-items:center;gap:7px;margin-bottom:12px}
    .mfx-sig-h.up{color:var(--green)}
    .mfx-sig-h.dn{color:var(--gold)}
    .mfx-sig-c{font-size:10px;font-weight:800;padding:1px 7px;border-radius:999px;background:var(--ink);border:0.5px solid var(--border2);color:var(--text3)}
    .mfx-sig-l{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:10px}
    .mfx-sig-i{display:flex;gap:9px;font-size:12.5px;line-height:1.55;color:var(--text2)}
    .mfx-sig-i b{color:var(--white)}
    .mfx-sig-d{flex:0 0 auto;width:6px;height:6px;border-radius:50%;margin-top:6px}
    .mfx-sig-i.up .mfx-sig-d{background:var(--green)}
    .mfx-sig-i.dn .mfx-sig-d{background:var(--gold)}
    .mfx-sig-none{font-size:12.5px;color:var(--text3);line-height:1.6;font-style:italic}
    /* ══ V25.4: THE QUANT LENS ══════════════════════════════════════════════
       Report-grade valuation arithmetic, derived per stock from the snapshot.
       Every panel hides itself when its inputs are missing rather than
       printing a placeholder — see the coverage note above each render fn. */
    /* Tone colours live in CSS, not inline styles, so dark mode can lift them —
       the light-theme red/green are too dark to read on the dark ink. */
    .t-bad{color:var(--red)} .t-warn{color:var(--gold)} .t-good{color:var(--green)}
    [data-theme="dark"] .t-bad{color:#f87171} [data-theme="dark"] .t-good{color:#34d399}
    [data-theme="dark"] .t-warn{color:#fbbf24}
    .mfx-ql-lead{font-size:13px;color:var(--text2);line-height:1.6;margin:0 0 16px}
    .mfx-ql-lead b{color:var(--white)}
    .mfx-hero{display:flex;flex-wrap:wrap;align-items:baseline;gap:10px;padding:15px 17px;border-radius:12px;margin-bottom:16px;
      border:0.5px solid var(--border2);background:linear-gradient(135deg,rgba(37,99,235,.05),rgba(45,212,191,.035))}
    .mfx-hero-v{font-family:-apple-system,BlinkMacSystemFont,'SF Pro Display','Helvetica Neue',Arial,sans-serif;
      font-size:30px;font-weight:800;letter-spacing:-.02em;line-height:1;font-variant-numeric:tabular-nums}
    .mfx-hero-t{font-size:12.5px;color:var(--text2);line-height:1.5;flex:1 1 220px;min-width:0}
    .mfx-hero.warn{border-color:rgba(217,119,6,.35);background:linear-gradient(135deg,rgba(217,119,6,.07),rgba(217,119,6,.03))}
    .mfx-hero.bad{border-color:rgba(220,38,38,.32);background:linear-gradient(135deg,rgba(220,38,38,.07),rgba(220,38,38,.03))}
    .mfx-hero.good{border-color:rgba(5,150,105,.32);background:linear-gradient(135deg,rgba(5,150,105,.07),rgba(5,150,105,.03))}
    .mfx-ladder{width:100%;border-collapse:collapse;font-size:12.5px;font-variant-numeric:tabular-nums}
    .mfx-ladder th{text-align:right;font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text3);
      padding:0 0 9px;border-bottom:0.5px solid var(--border2)}
    .mfx-ladder th:first-child{text-align:left}
    .mfx-ladder td{text-align:right;padding:10px 0;border-bottom:0.5px solid var(--border);color:var(--text2)}
    .mfx-ladder td:first-child{text-align:left;color:var(--white);font-weight:600}
    .mfx-ladder tr:last-child td{border-bottom:none}
    .mfx-ladder tr.is-central td{background:rgba(37,99,235,.05)}
    .mfx-ladder tr.is-central td:first-child{box-shadow:inset 3px 0 0 0 var(--accent2);padding-left:10px}
    .mfx-ladder .req{font-weight:800;color:var(--white)}
    .mfx-ql-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:12px;margin-top:4px}
    .mfx-ql-cell{padding:13px 14px;border:0.5px solid var(--border);border-radius:11px;background:var(--ink)}
    .mfx-ql-cell-l{font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text3);margin-bottom:7px}
    .mfx-ql-cell-v{font-size:19px;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums;line-height:1.15}
    .mfx-ql-cell-s{font-size:11px;color:var(--text3);margin-top:5px;line-height:1.45}
    /* market-wide percentile strip */
    .mfx-pct-row{display:grid;grid-template-columns:150px 1fr 78px;align-items:center;gap:12px;margin-bottom:13px;font-size:12px}
    .mfx-pct-row:last-child{margin-bottom:0}
    .mfx-pct-k{color:var(--text2);font-weight:600;line-height:1.3}
    .mfx-pct-k small{display:block;font-size:10.5px;color:var(--text3);font-weight:500}
    .mfx-pct-t{position:relative;height:9px;border-radius:5px;overflow:hidden;
      background:linear-gradient(90deg,rgba(5,150,105,.20),rgba(217,119,6,.20) 55%,rgba(220,38,38,.24))}
    /* The marker's LEFT encodes the percentile, so it is set at first paint and
       never transitioned: a frozen/never-started animation clock would
       otherwise leave a 98th-percentile stock sitting at the median and read as
       fact. Only opacity reveals — the V25.2 rule that a decoration must never
       own the correctness of a number. */
    .mfx-pct-b{position:absolute;top:-3px;width:3px;height:15px;border-radius:2px;background:var(--white);
      box-shadow:0 0 0 2px var(--ink2);opacity:0;animation:mfx-pct-in .5s ease-out .15s forwards}
    @keyframes mfx-pct-in{to{opacity:1}}
    @media (prefers-reduced-motion:reduce){.mfx-pct-b{opacity:1;animation:none}}
    .mfx-pct-v{text-align:right;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums}
    .mfx-pct-scale{display:flex;justify-content:space-between;font-size:10px;color:var(--text3);margin-top:9px;letter-spacing:.03em}
    @media (max-width:640px){
      .mfx-hero-v{font-size:25px}
      .mfx-pct-row{grid-template-columns:104px 1fr 62px;gap:9px}
      .mfx-ladder{font-size:11.5px}
      .mfx-ql-grid{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @media (prefers-reduced-motion: reduce){.mfx-table tbody tr,.mfx-fl-bar,.mfx-bs-b,.mfx-cc-b,.mfx-own-seg,.mfx-dot{transition:none}}
    @media (max-width:1024px){.mfx-tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
    @media (max-width:860px){.mfx-sig{grid-template-columns:1fr;gap:20px}}
    @media (max-width:640px){
      .mfx-strip .card-body{padding:15px 16px 16px}
      .mfx-cc-row{grid-template-columns:108px 1fr 54px;gap:8px}
      .mfx-bs-row{grid-template-columns:56px 1fr auto;gap:8px}
      .mfx-tiles{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .mfx-tile-v{font-size:15.5px}
    }

    /* ══ V25.5 — COUNT-AWARE TILE GRIDS ═══════════════════════════════════
       Both tile grids render a VARIABLE number of tiles (each one is guarded
       by its own field-coverage check), and both were sized for the maximum
       count. Measured on the live page: .mfx-tiles renders 6 for MTARTECH and
       the fixed 4-column rule left 4+2 — two double-width orphans; .mfx-metrics
       used auto-fit/132px and packed 5 across at 820px, orphaning the 6th on a
       row of its own. The renderer knows the count, so it stamps data-n and the
       column count is chosen to divide it evenly. This is the standing
       count-coupled-CSS rule: a grid tuned for one item count is wrong for
       every other one.
       Two devices, applied at every breakpoint: pick a column count that
       DIVIDES the item count where one exists, and where none does (5 and 7),
       stretch the final tile across the remainder so the last row still ends
       flush. Note the specificity trap this walked into first time: an
       attribute selector (0,2,0) outranks the plain .mfx-tiles rule inside a
       narrower media query (0,1,0), so a 6-tile grid stayed 3-up on a 390px
       phone and clipped "Shares outstanding". Every narrower override below is
       therefore written at attribute specificity too. */
    .mfx-tiles[data-n="1"]{grid-template-columns:minmax(0,1fr)}
    .mfx-tiles[data-n="2"]{grid-template-columns:repeat(2,minmax(0,1fr))}
    .mfx-tiles[data-n="3"],.mfx-tiles[data-n="5"],.mfx-tiles[data-n="6"]{grid-template-columns:repeat(3,minmax(0,1fr))}
    .mfx-tiles[data-n="5"] > :last-child,
    .mfx-tiles[data-n="7"] > :last-child{grid-column:span 2}
    .mfx-metrics{grid-template-columns:repeat(3,minmax(0,1fr))}
    .mfx-metrics[data-n="1"]{grid-template-columns:minmax(0,1fr)}
    .mfx-metrics[data-n="2"],.mfx-metrics[data-n="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}
    .mfx-metrics[data-n="5"] > :last-child{grid-column:span 2}
    @media (max-width:1024px){
      .mfx-tiles[data-n="4"]{grid-template-columns:repeat(2,minmax(0,1fr))}
      /* the tablet base is 3 columns, which leaves 8 tiles at 3+3+2 */
      .mfx-tiles[data-n="8"]{grid-template-columns:repeat(4,minmax(0,1fr))}
      .mfx-tiles[data-n="7"] > :last-child{grid-column:span 3}
    }
    @media (max-width:640px){
      /* a phone holds two tiles per row and no more — three clipped the labels */
      .mfx-tiles[data-n]{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
      .mfx-tiles[data-n="1"]{grid-template-columns:minmax(0,1fr)}
      .mfx-tiles[data-n="3"] > :last-child,
      .mfx-tiles[data-n="5"] > :last-child,
      .mfx-tiles[data-n="7"] > :last-child{grid-column:span 2}
      .mfx-tiles[data-n="4"] > :last-child,
      .mfx-tiles[data-n="6"] > :last-child,
      .mfx-tiles[data-n="8"] > :last-child{grid-column:auto}
    }
    @media (max-width:520px){
      .mfx-metrics,.mfx-metrics[data-n]{grid-template-columns:repeat(2,minmax(0,1fr))}
      .mfx-metrics[data-n="1"]{grid-template-columns:minmax(0,1fr)}
      .mfx-metrics[data-n="3"] > :last-child,
      .mfx-metrics[data-n="5"] > :last-child{grid-column:span 2}
    }

    /* ══ V25.5 — THE REPORT SPINE ═════════════════════════════════════════
       V23.5 and V25.4 each appended their panels to the Company tab, and it
       had quietly become 15 stacked cards / ~5,400px of uninterrupted scroll
       with no headings and no way to reach anything — measured against 618px
       (Shareholding), 1,319px (Ratios) and 1,379px (Overview) for the other
       three tabs. The cards are now grouped into four titled sections fronted
       by a sticky, scroll-spying contents bar, so the tab reads as a report
       with a structure rather than a wall.
       The bar copies the V21.8 legal-page rail's mechanics — a setTimeout
       (never rAF) scroll throttle, so it also runs in a throttled/background
       tab — and bleeds to the container's own gutters so cards scroll UNDER
       an opaque bar rather than beside it. */
    .mfx-nav{
      position:sticky;top:var(--mfx-navh,58px);z-index:30;
      display:flex;gap:7px;align-items:center;
      margin:-6px -32px 20px;padding:10px 32px;
      overflow-x:auto;-webkit-overflow-scrolling:touch;scrollbar-width:none;
      background:var(--ink);border-bottom:0.5px solid var(--border);
    }
    .mfx-nav::-webkit-scrollbar{display:none}
    .mfx-nav-a{
      flex:0 0 auto;display:inline-flex;align-items:center;gap:7px;
      padding:7px 13px;border-radius:999px;text-decoration:none;cursor:pointer;
      font-size:12px;font-weight:600;white-space:nowrap;
      color:var(--text3);border:0.5px solid var(--border2);background:var(--ink2);
      transition:color .18s ease,border-color .18s ease,background .18s ease;
    }
    .mfx-nav-a:hover{color:var(--accent2);border-color:var(--accent3)}
    .mfx-nav-a.is-on{color:#fff;background:linear-gradient(135deg,var(--accent),var(--accent2));border-color:transparent}
    .mfx-nav-a.is-on .mfx-nav-n{opacity:.8}
    .mfx-nav-n{font-size:10px;font-weight:800;opacity:.6;font-variant-numeric:tabular-nums}
    /* the jump target must clear BOTH sticky bars (site nav + this one) */
    .mfx-sec{scroll-margin-top:calc(var(--mfx-navh,58px) + 66px)}
    .mfx-sec-h{display:flex;align-items:center;gap:11px;margin:30px 0 14px}
    .mfx-sec:first-child .mfx-sec-h{margin-top:2px}
    .mfx-sec-n{
      flex:0 0 auto;width:23px;height:23px;border-radius:8px;
      display:inline-flex;align-items:center;justify-content:center;
      font-size:11px;font-weight:800;color:#fff;
      background:linear-gradient(135deg,var(--accent),var(--teal));
      box-shadow:0 4px 12px -6px rgba(37,99,235,.55);
    }
    .mfx-sec-t{font-size:14.5px;font-weight:800;color:var(--white);letter-spacing:-.01em;white-space:nowrap}
    .mfx-sec-s{font-size:11.5px;color:var(--text3);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
    .mfx-sec-r{flex:1 1 auto;min-width:10px;height:1px;background:linear-gradient(90deg,var(--border2),transparent)}
    @media (max-width:760px){.mfx-sec-s{display:none}}
    @media (max-width:600px){
      .mfx-nav{margin:-4px -14px 16px;padding:9px 14px;gap:6px}
      .mfx-nav-a{padding:6px 11px;font-size:11.5px}
      .mfx-sec-h{margin:24px 0 12px}
    }
    @media (prefers-reduced-motion:reduce){.mfx-nav-a{transition:none}}
    /* ══ V26.6: MULTI-YEAR FINANCIALS (Qualtrim-style trend) ══════════════════ */
    .mfx-fin{display:flex;flex-direction:column;gap:20px}
    .mfx-cagr{display:flex;flex-wrap:wrap;gap:10px}
    .mfx-cagr-i{flex:1 1 128px;min-width:118px;background:var(--ink);border:0.5px solid var(--border2);border-radius:12px;padding:11px 14px}
    .mfx-cagr-l{font-size:10.5px;font-weight:700;letter-spacing:.05em;text-transform:uppercase;color:var(--text3);margin-bottom:5px}
    .mfx-cagr-v{font-size:21px;font-weight:800;letter-spacing:-.02em;color:var(--white);line-height:1.05;font-variant-numeric:tabular-nums}
    .mfx-cagr-s{font-size:11px;color:var(--text3);margin-top:3px}
    .mfx-fin-h{display:flex;align-items:baseline;justify-content:space-between;gap:10px;margin:2px 0 -2px}
    .mfx-fin-ht{font-size:12.5px;font-weight:700;color:var(--white)}
    .mfx-fin-hk{font-size:11px;color:var(--text3);display:flex;gap:13px;flex-wrap:wrap}
    .mfx-fin-hk span{display:inline-flex;align-items:center;gap:5px}
    .mfx-fin-hk i{width:10px;height:10px;border-radius:3px;display:inline-block;font-style:normal}
    .mfx-yr{display:grid;grid-template-columns:40px 1fr 132px;align-items:center;gap:11px}
    .mfx-yr-y{font-size:12px;font-weight:800;color:var(--text2);font-variant-numeric:tabular-nums}
    .mfx-yr-track{position:relative;height:26px;background:var(--ink);border:0.5px solid var(--border);border-radius:7px;overflow:hidden}
    .mfx-yr-rev{position:absolute;left:0;top:0;height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,rgba(96,165,250,.32),rgba(37,99,235,.42));transition:width .85s cubic-bezier(.22,1,.36,1)}
    .mfx-yr-net{position:absolute;left:0;top:0;height:100%;width:0;border-radius:6px;background:linear-gradient(90deg,var(--accent),var(--accent2));transition:width .85s cubic-bezier(.22,1,.36,1);box-shadow:0 0 0 0.5px rgba(255,255,255,.10) inset}
    .mfx-yr-net.neg{background:linear-gradient(90deg,#dc2626,#ef4444)}
    .mfx-yr-v{text-align:right;line-height:1.25}
    .mfx-yr-rv{font-size:12.5px;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums}
    .mfx-yr-nv{font-size:10.5px;color:var(--text3);font-variant-numeric:tabular-nums}
    .mfx-yr-g{font-size:10px;font-weight:800;padding:0 5px;border-radius:5px;margin-left:5px;vertical-align:middle}
    .mfx-yr-g.up{color:var(--green);background:rgba(5,150,105,.13)}
    .mfx-yr-g.dn{color:var(--red);background:rgba(220,38,38,.12)}
    [data-theme="dark"] .mfx-yr-g.up{color:#34d399} [data-theme="dark"] .mfx-yr-g.dn{color:#f87171}
    .mfx-fcf-row{display:grid;grid-template-columns:40px 1fr 86px;align-items:center;gap:11px;font-size:12px}
    .mfx-fcf-y{font-size:12px;font-weight:800;color:var(--text2);font-variant-numeric:tabular-nums}
    .mfx-fcf-t{position:relative;height:16px;background:var(--ink);border:0.5px solid var(--border);border-radius:5px;overflow:hidden}
    .mfx-fcf-mid{position:absolute;left:50%;top:0;bottom:0;width:1px;background:var(--border2)}
    .mfx-fcf-b{position:absolute;top:0;height:100%;width:0;border-radius:4px;transition:width .8s cubic-bezier(.22,1,.36,1),left .8s cubic-bezier(.22,1,.36,1)}
    .mfx-fcf-v{text-align:right;font-weight:700;font-variant-numeric:tabular-nums;color:var(--white)}
    .mfx-fin-tbl{width:100%;border-collapse:collapse;font-size:12px;min-width:420px}
    .mfx-fin-tbl th{text-align:right;font-size:10px;font-weight:800;color:var(--text3);text-transform:uppercase;letter-spacing:.03em;padding:0 10px 8px;border-bottom:0.5px solid var(--border2);white-space:nowrap;font-variant-numeric:tabular-nums}
    .mfx-fin-tbl th:first-child,.mfx-fin-tbl td:first-child{text-align:left;color:var(--text2)}
    .mfx-fin-tbl td{padding:8px 10px;border-bottom:0.5px solid var(--border);white-space:nowrap;color:var(--text2);font-variant-numeric:tabular-nums;text-align:right}
    .mfx-fin-tbl td:first-child{font-weight:600}
    .mfx-fin-tbl tbody tr:last-child td{border-bottom:none}
    .mfx-fin-tbl tbody tr:hover{background:rgba(37,99,235,.05)}
    /* ── analyst / street targets ── */
    .mfx-an{display:flex;flex-direction:column;gap:16px}
    .mfx-an-top{display:flex;flex-wrap:wrap;align-items:center;gap:10px 16px}
    .mfx-an-up{font-size:26px;font-weight:800;letter-spacing:-.02em;line-height:1;font-variant-numeric:tabular-nums}
    .mfx-an-up.up{color:var(--green)} .mfx-an-up.dn{color:var(--red)}
    [data-theme="dark"] .mfx-an-up.up{color:#34d399} [data-theme="dark"] .mfx-an-up.dn{color:#f87171}
    .mfx-an-upl{font-size:11.5px;color:var(--text3);line-height:1.4}
    .mfx-an-upl b{color:var(--white);font-weight:700}
    .mfx-an-rate{margin-left:auto;display:inline-flex;align-items:center;gap:7px;font-size:11px;font-weight:700;color:var(--text2);background:var(--ink);border:0.5px solid var(--border2);border-radius:999px;padding:5px 12px}
    .mfx-an-rate i{width:8px;height:8px;border-radius:50%;display:inline-block;font-style:normal}
    .mfx-an-scale{position:relative;height:40px;margin:6px 2px 2px}
    .mfx-an-track{position:absolute;left:0;right:0;top:17px;height:6px;border-radius:3px;background:var(--ink);border:0.5px solid var(--border)}
    .mfx-an-fill{position:absolute;top:17px;height:6px;left:0;width:0;border-radius:3px;background:linear-gradient(90deg,rgba(96,165,250,.5),var(--accent2));transition:width .85s cubic-bezier(.22,1,.36,1)}
    .mfx-an-mean{position:absolute;top:9px;width:2px;height:22px;background:var(--accent2);border-radius:2px;transform:translateX(-1px)}
    .mfx-an-cur{position:absolute;top:6px;width:12px;height:12px;border-radius:50%;background:var(--white);border:2.5px solid var(--gold);transform:translate(-6px,11px);box-shadow:0 1px 4px rgba(0,0,0,.25)}
    .mfx-an-lab{position:absolute;top:30px;font-size:10.5px;font-weight:700;color:var(--text3);white-space:nowrap;font-variant-numeric:tabular-nums}
    .mfx-an-lab.hi{right:0} .mfx-an-lab.mn{transform:translateX(-50%);color:var(--accent2)}
    .mfx-an-cur-lab{position:absolute;top:-2px;font-size:10px;font-weight:800;color:var(--gold);white-space:nowrap;transform:translateX(-50%)}
    [data-theme="dark"] .mfx-an-cur-lab{color:#f0a836}
    .mfx-an-grid{display:flex;flex-wrap:wrap;gap:9px}
    .mfx-an-cell{flex:1 1 96px;min-width:88px;background:var(--ink);border:0.5px solid var(--border2);border-radius:10px;padding:9px 12px}
    .mfx-an-cell .l{font-size:10px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:var(--text3);margin-bottom:3px}
    .mfx-an-cell .v{font-size:15px;font-weight:800;color:var(--white);font-variant-numeric:tabular-nums}
    @media (max-width:600px){
      .mfx-yr{grid-template-columns:34px 1fr 108px;gap:8px}
      .mfx-yr-v{line-height:1.2}
    }
    `;
    var s = document.createElement("style");
    s.id = "mfx-style";
    s.textContent = css;
    document.head.appendChild(s);
  }

  // ── market-cap category (SEBI-style: top 100 Large / next 150 Mid / rest
  //    Small; sub-₹500 Cr flagged Micro) computed against the live universe ──
  function capCategory(D, all) {
    var mc = num(D.market_cap_cr);
    if (mc == null) return null;
    var ranked = all.filter(function (s) { return s && !s.error && num(s.market_cap_cr) != null; });
    if (!ranked.length) return null;
    var rank = 1;
    for (var i = 0; i < ranked.length; i++) { if (num(ranked[i].market_cap_cr) > mc) rank++; }
    var cat;
    if (mc < 500) cat = "Micro-cap";
    else if (rank <= 100) cat = "Large-cap";
    else if (rank <= 250) cat = "Mid-cap";
    else cat = "Small-cap";
    return { cat: cat, rank: rank, total: ranked.length };
  }

  function scoreColor(v) { // 0..100 → red→amber→green
    v = num(v); if (v == null) return "var(--text3)";
    if (v >= 75) return "var(--green)";
    if (v >= 60) return "#16a34a";
    if (v >= 45) return "var(--gold)";
    if (v >= 30) return "#ea7317";
    return "var(--red)";
  }

  // ── the always-visible business strip (under the KPI grid) ────────────────
  function renderStrip(D) {
    if (el("mfx-strip")) return;
    var kpi = el("kpiGrid"); if (!kpi || !kpi.parentNode) return;
    var name = D.name || D.symbol || "This company";
    var strip = document.createElement("div");
    strip.className = "card mfx-strip";
    strip.id = "mfx-strip";
    var desc = D.description ? esc(D.description) : "A detailed business description isn’t available for this company in the current snapshot.";
    strip.innerHTML =
      '<div class="card-body">' +
        '<div class="mfx-eyebrow">What ' + esc(name) + ' does</div>' +
        '<p class="mfx-desc mfx-clamp" id="mfxStripDesc">' + desc + "</p>" +
        (D.description ? '<button class="mfx-more" id="mfxStripMore" type="button">Read full profile →</button>' : "") +
        '<div class="mfx-chips" id="mfxStripChips"></div>' +
      "</div>";
    kpi.parentNode.insertBefore(strip, kpi.nextSibling);

    var chips = [];
    var sector = clean(D.sector), industry = clean(D.industry);
    if (sector) chips.push('<span class="mfx-chip"><svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 21V5.5A1.5 1.5 0 0 1 5.5 4h7A1.5 1.5 0 0 1 14 5.5V21"/><path d="M14 10h4.5A1.5 1.5 0 0 1 20 11.5V21"/><path d="M2.5 21h19"/><path d="M7 8h4M7 12h4M7 16h4M17 14h1M17 18h1"/></svg> <b>' + esc(sector) + "</b></span>");
    if (industry && industry !== sector) chips.push('<span class="mfx-chip"><svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M20.5 7.8v8.4a1.6 1.6 0 0 1-.85 1.41l-6.9 3.72a1.6 1.6 0 0 1-1.5 0l-6.9-3.72A1.6 1.6 0 0 1 3.5 16.2V7.8a1.6 1.6 0 0 1 .85-1.41l6.9-3.72a1.6 1.6 0 0 1 1.5 0l6.9 3.72A1.6 1.6 0 0 1 20.5 7.8Z"/><path d="m3.8 6.9 8.2 4.4 8.2-4.4M12 21v-9.7"/></svg> ' + esc(industry) + "</span>");
    chips.push('<span class="mfx-chip" id="mfxCapChip" style="display:none"></span>');
    if (num(D.employees) != null) chips.push('<span class="mfx-chip"><svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M15.5 20v-1.8a3.6 3.6 0 0 0-3.6-3.6H6.6A3.6 3.6 0 0 0 3 18.2V20"/><circle cx="9.25" cy="7.6" r="3.6"/><path d="M21 20v-1.8a3.6 3.6 0 0 0-2.7-3.48M16.2 4.24a3.6 3.6 0 0 1 0 6.97"/></svg> <b>' + num(D.employees).toLocaleString("en-IN") + "</b> employees</span>");
    // V37.8: the anchor now WRAPS the whole chip (icon included) instead of
    // sitting inside a <span class="mfx-chip">. The pill's own padding
    // (5px 12px) reads as a generous, obviously-tappable target, but the old
    // markup only made the six-letter "Website" text clickable — 48x16, under
    // even this codebase's own documented 24x24 WCAG 2.5.8 minimum (see the
    // V32.6 comment on .cmp-crosslink). A tap on the icon or the padding did
    // nothing. Same class, so nothing about the visual chip changes.
    if (D.website) chips.push('<a class="mfx-chip accent" href="' + esc(D.website) + '" target="_blank" rel="noopener"><svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M10.2 13.8a4 4 0 0 0 5.66 0l2.83-2.83a4 4 0 0 0-5.66-5.66l-1.4 1.4"/><path d="M13.8 10.2a4 4 0 0 0-5.66 0l-2.83 2.83a4 4 0 1 0 5.66 5.66l1.4-1.4"/></svg> Website</a>');
    el("mfxStripChips").innerHTML = chips.join("");

    var more = el("mfxStripMore");
    if (more) more.addEventListener("click", function () {
      try {
        var tab = Array.prototype.filter.call(document.querySelectorAll(".tab"), function (t) { return /['"]about['"]/.test(t.getAttribute("onclick") || ""); })[0];
        if (tab && typeof window.switchTab === "function") { window.switchTab("about", tab); tab.scrollIntoView({ behavior: "smooth", block: "start" }); }
      } catch (e) {}
    });
  }

  // ── rebuild the About tab shell (description + facts + snapshot) ──────────
  function renderTabBase(D) {
    var tab = el("tab-about"); if (!tab) return;
    var name = D.name || D.symbol || "the company";
    var exch = D.exchange === "NSI" ? "NSE" : (D.exchange || "NSE");

    // facts (canonical) — cap category filled in async
    var facts = [
      ["Sector", esc(clean(D.sector) || "—")],
      ["Industry", esc(clean(D.industry) || "—")],
      ["Market-cap class", '<span id="mfxCapFact">—</span>'],
      ["Head office", esc(D.country || "India")],
      ["Employees", num(D.employees) != null ? num(D.employees).toLocaleString("en-IN") : "—"],
      ["Listed on", esc(exch) + (D.symbol ? " · " + esc(D.symbol) : "")],
      ["Reporting currency", esc(D.currency || "INR")],
      ["Website", D.website ? '<a href="' + esc(D.website) + '" target="_blank" rel="noopener">' + esc(D.website.replace(/^https?:\/\//, "")) + "</a>" : "—"],
      /* V36.7 — a translated figure has to say it was translated. Two NSE
         listings (Infosys, HCL Technologies) report their statements in US
         dollars while trading in rupees; server.py now converts the absolute
         money figures into rupees, preferring the statement's own translation
         where it exists. Ratios — ROE, the margins, the current ratio — divide
         two same-currency figures and were never affected. This row appears
         only for the handful of listings where it is true. */
      ...(D.financial_currency ? [["Reports in",
        esc(D.financial_currency) + ' — revenue, profit and balance-sheet figures on this page are converted to ₹ at the reporting date. Ratios are unaffected.']] : []),
    ];

    // V25.5 — each group of cards is wrapped in a titled section so the report
    // has a spine the sticky contents bar can navigate. A section whose cards
    // all hide themselves (missing fields) is hidden by buildReportNav().
    // V28.4: these four are the report's TOP-LEVEL sections and the only headings on
    // the page besides the company <h1> — as <h3> they made every one of the 2,126
    // stock pages read h1 → h3, a heading skip with no h2 anywhere to justify it.
    // Styled by class, so the level is the only thing that changes.
    function sec(id, n, title, subtitle, inner) {
      return '<section class="mfx-sec" id="mfxSec' + id + '" data-sec-title="' + esc(title) + '">' +
        '<div class="mfx-sec-h"><span class="mfx-sec-n">' + n + '</span>' +
        '<h2 class="mfx-sec-t">' + esc(title) + "</h2>" +
        '<span class="mfx-sec-s">' + esc(subtitle) + "</span>" +
        '<span class="mfx-sec-r"></span></div>' + inner + "</section>";
    }

    tab.innerHTML =
      sec("Business", 1, "The business", "what it does, how big it is, who owns it",
      '<div class="card">' +
        '<div class="card-header"><span class="card-title">Business — what ' + esc(name) + " does</span><span class=\"mfx-src\">Public filings · Yahoo Finance</span></div>" +
        '<div class="card-body"><p class="mfx-desc" id="mfxFullDesc">' + (D.description ? esc(D.description) : "No business description is available for this company in the current snapshot.") + "</p></div>" +
      "</div>" +
      '<div class="card" id="mfxScaleCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">The business by the numbers</span><span class="mfx-src">trailing twelve months</span></div>' +
        '<div class="card-body"><div class="mfx-tiles" id="mfxScaleBody"></div></div>' +
      "</div>" +
      '<div class="two-col">' +
        '<div class="card">' +
          '<div class="card-header"><span class="card-title">Company at a glance</span></div>' +
          '<div class="card-body"><div class="info-grid mfx-facts">' +
            facts.map(function (f) { return '<div class="info-item"><div class="ii-label">' + f[0] + '</div><div class="ii-value">' + f[1] + "</div></div>"; }).join("") +
          "</div></div>" +
        "</div>" +
        '<div class="card">' +
          '<div class="card-header"><span class="card-title">Dividend, ownership &amp; risk</span></div>' +
          '<div class="card-body"><div class="mfx-snap">' + snapshotHTML(D) + "</div></div>" +
        "</div>" +
      "</div>") +
      sec("Financials", 2, "The financials", "where the money goes and what is left",
      '<div class="card" id="mfxFinCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">Financials — the multi-year trend</span><span class="mfx-src" id="mfxFinSrc">annual · Yahoo Finance</span></div>' +
        '<div class="card-body"><div class="mfx-fin" id="mfxFinBody"></div></div>' +
      "</div>" +
      '<div class="two-col">' +
        '<div class="card" id="mfxFlowCard" style="display:none">' +
          '<div class="card-header"><span class="card-title">How the money flows</span><span class="mfx-src">% of revenue</span></div>' +
          '<div class="card-body"><div class="mfx-flow" id="mfxFlowBody"></div><p class="mfx-foot" id="mfxFlowFoot"></p></div>' +
        "</div>" +
        '<div class="card" id="mfxBsCard" style="display:none">' +
          '<div class="card-header"><span class="card-title">Balance sheet &amp; solvency</span><span class="mfx-src">latest reported</span></div>' +
          '<div class="card-body"><div class="mfx-bs-bars" id="mfxBsBars"></div><div class="mfx-metrics" id="mfxBsMetrics"></div><p class="mfx-foot" id="mfxBsFoot"></p></div>' +
        "</div>" +
      "</div>" +
      '<div class="card" id="mfxCcCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">Cash conversion cycle</span><span class="mfx-src">working-capital days</span></div>' +
        '<div class="card-body"><div class="mfx-cc" id="mfxCcBody"></div><p class="mfx-foot" id="mfxCcFoot"></p></div>' +
      "</div>" +
      '<div class="card" id="mfxSigCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">What the numbers show</span><span class="mfx-src">auto-derived from this snapshot</span></div>' +
        '<div class="card-body"><div class="mfx-sig" id="mfxSigBody"></div>' +
          '<p class="mfx-foot">These are <b>automated observations</b> computed from the latest snapshot against fixed thresholds — data points to research further, not recommendations or investment advice.</p>' +
        "</div>" +
      "</div>") +
      // ══ V25.4: the quant lens ══════════════════════════════════════════
      sec("Valuation", 3, "The valuation", "what today’s price is asking of the business",
      '<div class="card" id="mfxImpliedCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">What this price implies</span><span class="mfx-src">reverse-DCF · arithmetic, not a forecast</span></div>' +
        '<div class="card-body"><p class="mfx-ql-lead" id="mfxImpliedLead"></p><div id="mfxImpliedHero"></div>' +
          '<div class="mfx-tablewrap"><table class="mfx-ladder" id="mfxImpliedTable"></table></div>' +
          '<p class="mfx-foot" id="mfxImpliedFoot"></p></div>' +
      "</div>" +
      '<div class="card" id="mfxYieldCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">What you earn for the risk</span><span class="mfx-src">earnings yield vs the risk-free rate</span></div>' +
        '<div class="card-body"><div id="mfxYieldHero"></div><div class="mfx-ql-grid" id="mfxYieldGrid"></div>' +
          '<p class="mfx-foot" id="mfxYieldFoot"></p></div>' +
      "</div>" +
      '<div class="card" id="mfxPctCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">Where this sits in the whole market</span><span class="mfx-src" id="mfxPctSrc">percentile vs every listed stock</span></div>' +
        '<div class="card-body"><div id="mfxPctBody"></div>' +
          '<div class="mfx-pct-scale"><span>Cheapest / best</span><span>Median</span><span>Most expensive / worst</span></div>' +
          '<p class="mfx-foot" id="mfxPctFoot"></p></div>' +
      "</div>" +
      '<div class="card" id="mfxWcCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">What growth would cost</span><span class="mfx-src">working capital needed to fund it</span></div>' +
        '<div class="card-body"><p class="mfx-ql-lead" id="mfxWcLead"></p><div id="mfxWcHero"></div>' +
          '<div class="mfx-ql-grid" id="mfxWcGrid"></div><p class="mfx-foot" id="mfxWcFoot"></p></div>' +
      "</div>" +
      '<div class="card" id="mfxReRateCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">Multiple sensitivity</span><span class="mfx-src">same earnings, different multiple</span></div>' +
        '<div class="card-body"><p class="mfx-ql-lead" id="mfxReRateLead"></p>' +
          '<div class="mfx-tablewrap"><table class="mfx-ladder" id="mfxReRateTable"></table></div>' +
          '<p class="mfx-foot" id="mfxReRateFoot"></p></div>' +
      "</div>" +
      '<div class="card" id="mfxAnalystCard" style="display:none">' +
        '<div class="card-header"><span class="card-title">The street’s price targets</span><span class="mfx-src">third-party consensus · via Yahoo Finance</span></div>' +
        '<div class="card-body"><div class="mfx-an" id="mfxAnalystBody"></div>' +
          '<p class="mfx-foot">Aggregated <b>third-party</b> sell-side estimates published by Yahoo Finance — <b>not</b> MindForge Capital research, a price target, or investment advice. Coverage of Indian names is often thin; treat as one external data point.</p></div>' +
      "</div>") +
      // title is passed RAW — sec() escapes it for both the heading and the
      // data-sec-title the contents bar reads back, so pre-escaping it here
      // would double-encode and print a literal "&amp;".
      sec("Peers", 4, "Peers & sector", "how it reads next to comparable businesses",
      '<div class="card" id="mfxPeersCard" style="display:none">' +
        '<div class="card-header"><span class="card-title" id="mfxPeersTitle">Peers</span><span class="mfx-src">by market cap</span></div>' +
        '<div class="card-body"><p class="mfx-note" id="mfxPeersNote"></p><div class="mfx-tablewrap"><table class="mfx-table" id="mfxPeersTable"></table></div></div>' +
      "</div>" +
      '<div class="card" id="mfxSectorCard" style="display:none">' +
        '<div class="card-header"><span class="card-title" id="mfxSectorTitle">Sector context</span><span class="mfx-src">percentile vs sector</span></div>' +
        '<div class="card-body"><div class="mfx-ctx" id="mfxSectorBody"></div>' +
          '<div class="mfx-legend"><span><span class="mfx-dot" style="position:static;width:11px;height:11px;background:var(--accent)"></span>This company</span><span><span style="width:2px;height:12px;background:var(--text3);display:inline-block;border-radius:2px"></span>Sector median</span></div>' +
        "</div>" +
      "</div>");

    growOnReveal(tab); // ownership split bar (the later panels wire their own)
  }

  function snapshotHTML(D) {
    var out = [];

    // dividend
    var dy = num(D.dividend_yield), dr = num(D.dividend_rate), pr = num(D.payout_ratio);
    if (dy != null && dy > 0) {
      var dtag = pr != null && pr > 70 ? '<span class="mfx-tag warn">High payout</span>' : '<span class="mfx-tag good">Dividend payer</span>';
      out.push('<div><div class="mfx-line"><b>Dividend</b> &nbsp;' + dtag + "</div>" +
        '<div class="mfx-line" style="color:var(--text3);margin-top:4px">Yield <b>' + pctS(dy, 2) + "</b>" +
        (dr != null ? " · ₹<b>" + fx(dr, 2) + "</b>/share" : "") +
        (pr != null ? " · payout <b>" + pctS(pr, 0) + "</b> of earnings" : "") + "</div></div>");
    } else {
      out.push('<div><div class="mfx-line"><b>Dividend</b> &nbsp;<span class="mfx-tag mut">None currently</span></div>' +
        '<div class="mfx-line" style="color:var(--text3);margin-top:4px">Returns are reinvested rather than paid out.</div></div>');
    }

    // ownership
    var promo = num(D.promoter_holding), inst = num(D.institutional_holding);
    if (promo != null || inst != null) {
      var p = promo || 0, i = inst || 0, pub = Math.max(0, 100 - p - i);
      out.push('<div><div class="mfx-line" style="margin-bottom:2px"><b>Ownership</b></div>' +
        '<div class="mfx-own-bar">' +
          (p > 0 ? '<div class="mfx-own-seg" data-grow-w="' + p + '%" style="width:0;background:#1a50d8"></div>' : "") +
          (i > 0 ? '<div class="mfx-own-seg" data-grow-w="' + i + '%" style="width:0;background:#0891b2"></div>' : "") +
          '<div class="mfx-own-seg" data-grow-w="' + pub + '%" style="width:0;background:var(--ink3)"></div>' +
        "</div>" +
        '<div class="mfx-own-key">' +
          '<span><span class="mfx-sw" style="background:#1a50d8"></span>Promoter <b style="color:var(--white)">' + (promo != null ? fx(promo, 1) + "%" : "N/A") + "</b></span>" +
          '<span><span class="mfx-sw" style="background:#0891b2"></span>Institutions <b style="color:var(--white)">' + (inst != null ? fx(inst, 1) + "%" : "N/A") + "</b></span>" +
          '<span><span class="mfx-sw" style="background:var(--ink3);border:0.5px solid var(--border2)"></span>Public ~<b style="color:var(--white)">' + fx(pub, 1) + "%</b></span>" +
        "</div></div>");
    }

    // market sensitivity (beta). V44.6: our own figure against the Nifty 50. It says how much a
    // stock moves WITH the index, not how much it moves, so it wears no verdict. This card used
    // to say "Lower volatility than the market" on 87% of pages, and every stock sampled had in
    // fact moved more than the Nifty 50.
    var beta = num(D.beta), betaM = num(D.beta_months);
    if (beta != null) {
      var betaWin = betaM ? "last " + betaM + " months" : "up to five years";
      var betaSay = Math.abs(beta) < 0.05
        ? "Over the " + betaWin + " this stock has shown almost no link to the Nifty 50\u2019s monthly moves"
        : beta > 0
          ? "When the Nifty 50 moved 1% in a month, this stock has tended to move about " + fx(beta, 1) + "% (" + betaWin + ")"
          : "When the Nifty 50 rose 1% in a month, this stock has tended to fall about " + fx(-beta, 1) + "% (" + betaWin + ")";
      out.push('<div><div class="mfx-line"><b>Market sensitivity</b> &nbsp;<span class="mfx-tag mut">\u03b2 ' + fx(beta, 2) + "</span></div>" +
        '<div class="mfx-line" style="color:var(--text3);margin-top:4px">' + betaSay + ".</div></div>");
    }

    // 52-week performance context
    var fh = num(D["52w_from_high_pct"]), fl = num(D["52w_from_low_pct"]);
    if (fh != null || fl != null) {
      out.push('<div><div class="mfx-line"><b>52-week position</b></div>' +
        '<div class="mfx-line" style="color:var(--text3);margin-top:4px">' +
        (fh != null ? "<b style='color:var(--" + (fh < -0.01 ? "red" : "green") + ")'>" + (fh >= 0 ? "+" : "") + fx(fh, 1) + "%</b> from its 52-week high" : "") +
        (fh != null && fl != null ? " · " : "") +
        (fl != null ? "<b style='color:var(--green)'>+" + fx(fl, 1) + "%</b> from its low" : "") +
        "</div></div>");
    }
    return out.join("");
  }

  // ── fill cap category into the strip chip + the facts row ─────────────────
  function fillCap(D, all) {
    var cc = capCategory(D, all);
    if (!cc) return;
    var chip = el("mfxCapChip");
    if (chip) { chip.style.display = ""; chip.innerHTML = '<svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M4 20V12.5M10 20V5M16 20v-9M22 20H2"/></svg> <b>' + cc.cat + "</b>"; }
    var fact = el("mfxCapFact");
    if (fact) fact.innerHTML = '<b style="color:var(--white)">' + cc.cat + "</b> <span style='color:var(--text3);font-weight:500'>· #" + cc.rank + " of " + cc.total.toLocaleString("en-IN") + " by market cap</span>";
  }

  // ── peer comparison table (largest names in the same industry / sector) ───
  function renderPeers(D, all) {
    var card = el("mfxPeersCard"), table = el("mfxPeersTable"), note = el("mfxPeersNote"), title = el("mfxPeersTitle");
    if (!card || !table) return;
    var sym = String(D.symbol || "").toUpperCase();
    var indClean = clean(D.industry), secClean = clean(D.sector);

    function pool(keyName, want) {
      if (!want) return [];
      return all.filter(function (s) {
        return s && !s.error && clean(s[keyName]) === want && num(s.market_cap_cr) != null;
      });
    }
    var basis = "industry", peers = pool("industry", indClean);
    if (peers.length < 5) { basis = "sector"; peers = pool("sector", secClean); }
    if (peers.length < 2) { card.style.display = "none"; return; }

    peers.sort(function (a, b) { return num(b.market_cap_cr) - num(a.market_cap_cr); });
    var top = peers.slice(0, 10);
    var hasSelf = top.some(function (s) { return String(s.symbol || "").toUpperCase() === sym; });
    if (!hasSelf) { var self = peers.filter(function (s) { return String(s.symbol || "").toUpperCase() === sym; })[0]; if (self) { top = top.slice(0, 9).concat([self]); } }
    top.sort(function (a, b) { return num(b.market_cap_cr) - num(a.market_cap_cr); });

    var showScore = num(D._overall) != null && top.some(function (s) { return num(s._overall) != null; });
    var groupName = basis === "industry" ? (indClean || "the industry") : (secClean || "the sector");
    title.textContent = "Peers in " + groupName;
    note.innerHTML = "Largest listed companies in the same " + basis + ", ranked by market capitalisation. This gives quick context on where <b style='color:var(--white)'>" + esc(D.name || sym) + "</b> sits among comparable businesses. Click any peer to open its full report.";

    var head = "<thead><tr><th>Company</th><th>Mkt Cap</th><th>P/E</th><th>P/B</th><th>ROE</th><th>Net margin</th>" + (showScore ? "<th>MFC Score</th>" : "") + "</tr></thead>";
    var rows = top.map(function (s) {
      var isSelf = String(s.symbol || "").toUpperCase() === sym;
      var nameCell = isSelf
        ? '<span class="mfx-pname">' + esc(s.name || s.symbol) + '</span><span class="mfx-selftag">THIS</span><div class="mfx-psym">' + esc(s.symbol) + "</div>"
        : '<a href="/scores/company.html?symbol=' + encodeURIComponent(s.symbol) + '">' + esc(s.name || s.symbol) + '</a><div class="mfx-psym">' + esc(s.symbol) + "</div>";
      var scoreCell = "";
      if (showScore) {
        var sc = num(s._overall);
        scoreCell = "<td>" + (sc != null ? '<span class="mfx-score" style="background:' + scoreColor(sc) + '">' + Math.round(sc) + "</span>" : "—") + "</td>";
      }
      return '<tr class="' + (isSelf ? "mfx-row-self" : "") + '">' +
        "<td>" + nameCell + "</td>" +
        "<td>" + crStr(s.market_cap_cr) + "</td>" +
        "<td>" + fx(s.pe_ratio, 1) + "</td>" +
        "<td>" + fx(s.pb_ratio, 2) + "</td>" +
        "<td>" + pctS(s.roe, 1) + "</td>" +
        "<td>" + pctS(s.net_margin, 1) + "</td>" +
        scoreCell +
        "</tr>";
    }).join("");
    table.innerHTML = head + "<tbody>" + rows + "</tbody>";
    card.style.display = "";
  }

  // ── sector-percentile context bars ────────────────────────────────────────
  function renderSectorContext(D, all) {
    var card = el("mfxSectorCard"), body = el("mfxSectorBody"), title = el("mfxSectorTitle");
    var secClean = clean(D.sector);
    if (!card || !body || !secClean) { if (card) card.style.display = "none"; return; }
    var sectorPeers = all.filter(function (s) { return s && !s.error && clean(s.sector) === secClean; });
    if (sectorPeers.length < 8) { card.style.display = "none"; return; }

    // metric specs: better = direction that is "good"
    var specs = [
      { key: "pe_ratio", label: "P/E ratio", sub: "valuation", better: "low", fmt: function (v) { return fx(v, 1) + "×"; } },
      { key: "pb_ratio", label: "Price / Book", sub: "valuation", better: "low", fmt: function (v) { return fx(v, 2) + "×"; } },
      { key: "roe", label: "Return on equity", sub: "quality", better: "high", fmt: function (v) { return pctS(v, 1); } },
      { key: "net_margin", label: "Net margin", sub: "profitability", better: "high", fmt: function (v) { return pctS(v, 1); } },
      { key: "revenue_growth", label: "Revenue growth", sub: "YoY", better: "high", fmt: function (v) { return pctS(v, 1); } },
      { key: "dividend_yield", label: "Dividend yield", sub: "income", better: "high", fmt: function (v) { return pctS(v, 2); } },
    ];

    var out = [];
    specs.forEach(function (m) {
      var self = num(D[m.key]); if (self == null) return;
      var vals = sectorPeers.map(function (s) { return num(s[m.key]); }).filter(function (v) { return v != null; }).sort(function (a, b) { return a - b; });
      if (vals.length < 8) return;
      var p10 = quantile(vals, 0.1), p50 = quantile(vals, 0.5), p90 = quantile(vals, 0.9);
      var lo = Math.min(p10, self), hi = Math.max(p90, self);
      if (hi - lo < 1e-9) return;
      function posOf(v) { return Math.max(2, Math.min(98, (v - lo) / (hi - lo) * 100)); }
      var better = m.better === "high" ? self >= p50 : self <= p50;
      var dotColor = better ? "var(--green)" : "var(--gold)";
      var rank = vals.filter(function (v) { return v < self; }).length;
      var pctile = Math.round(rank / vals.length * 100);
      var verdict = m.better === "high"
        ? (pctile >= 50 ? "Top " + (100 - pctile) + "% of the sector" : "Below the sector median")
        : (pctile <= 50 ? "Cheaper than " + (100 - pctile) + "% of the sector" : "Pricier than the sector median");
      out.push(
        '<div class="mfx-ctx-row">' +
          '<div class="mfx-ctx-head"><div class="mfx-ctx-label">' + m.label + " <small>· " + m.sub + '</small></div><div class="mfx-ctx-val" style="color:' + dotColor + '">' + m.fmt(self) + "</div></div>" +
          // The dot departs FROM the sector median and travels to where this
          // company actually sits — the distance it covers is the story.
          '<div class="mfx-track"><div class="mfx-median" style="left:' + posOf(p50) + '%"></div><div class="mfx-dot" data-grow-left="' + posOf(self) + '%" style="left:' + posOf(p50) + "%;background:" + dotColor + '"></div></div>' +
          '<div class="mfx-ctx-foot"><span>' + m.fmt(p10) + "</span><span style='color:" + dotColor + ";font-weight:600'>" + verdict + "</span><span>" + m.fmt(p90) + "</span></div>" +
        "</div>"
      );
    });

    if (!out.length) { card.style.display = "none"; return; }
    title.textContent = "How " + (D.symbol || "it") + " compares within " + secClean;
    body.innerHTML = out.join("");
    card.style.display = "";
    growOnReveal(card);
  }

  // ══ V23.5 ═════════════════════════════════════════════════════════════════
  // "The business by the numbers" — scale & footprint tiles. Every tile is
  // conditional: `employees` is present for only ~22% of the universe, so
  // headcount-derived tiles simply don't appear for the rest.
  function renderScale(D, all) {
    var card = el("mfxScaleCard"), body = el("mfxScaleBody");
    if (!card || !body) return;
    var t = [];
    function tile(label, value, sub) { t.push('<div class="mfx-tile"><div class="mfx-tile-l">' + label + '</div><div class="mfx-tile-v">' + value + "</div>" + (sub ? '<div class="mfx-tile-s">' + sub + "</div>" : "") + "</div>"); }

    var rev = num(D.revenue_cr), np = num(D.net_profit_cr), emp = num(D.employees);
    // A handful of names report negative/zero revenue in the snapshot — "₹-17 Cr
    // of revenue" is meaningless, so skip the tile rather than print nonsense
    // (the money-flow waterfall hides itself on the same condition).
    if (rev != null && rev > 0) tile("Revenue", crStr(rev), "Total sales over the last 12 months");
    if (np != null) tile("Net profit", '<span style="color:' + (np >= 0 ? "var(--green)" : "var(--red)") + '">' + crStr(Math.abs(np)) + (np < 0 ? " loss" : "") + "</span>",
      num(D.net_margin) != null && rev != null && rev > 0 ? fx(np / rev * 100, 1) + "% of revenue" : "");

    var cc = capCategory(D, all);
    tile("Market cap", crStr(D.market_cap_cr), cc ? cc.cat + " · #" + cc.rank + " of " + cc.total.toLocaleString("en-IN") : "");
    if (num(D.enterprise_value_cr) != null) tile("Enterprise value", crStr(D.enterprise_value_cr), "Market cap plus net debt");

    if (emp != null && emp > 0) {
      tile("Employees", emp.toLocaleString("en-IN"), "Reported headcount");
      // Revenue per employee is only meaningful when both sides are real.
      if (rev != null && rev > 0) {
        var rpe = rev * 1e7 / emp; // ₹ Cr → ₹
        tile("Revenue / employee", "₹" + (rpe >= 9995000 ? (rpe / 1e7).toFixed(2) + " Cr" : (rpe / 1e5).toFixed(1) + " L"), "Output per head");
      }
    }
    var so = num(D.shares_outstanding);
    if (so != null && so > 0) tile("Shares outstanding", (so / 1e7).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " Cr", "Total shares issued");
    var fl = num(D.float_pct), mc = num(D.market_cap_cr);
    if (fl != null && mc != null && fl > 0) tile("Free-float market cap", crStr(mc * fl / 100), fx(fl, 1) + "% of shares trade freely");

    if (t.length < 3) { card.style.display = "none"; return; }
    body.innerHTML = t.join("");
    // V25.5 — the tile count is data-dependent (3–8); publish it so the CSS can
    // pick a column count that divides it evenly instead of orphaning a row.
    body.setAttribute("data-n", String(t.length));
    card.style.display = "";
  }

  // ── "How the money flows" — a revenue → net-profit waterfall ──────────────
  //    Margins are recomputed from the values actually plotted, so the bars and
  //    their labels can never disagree (the snapshot's own gross_margin is 0 on
  //    banks whose gross_profit equals revenue — we skip that degenerate step).
  function flowSteps(D) {
    var rev = num(D.revenue_cr);
    if (rev == null || rev <= 0) return null;          // negative/zero revenue → meaningless
    var steps = [{ label: "Revenue", sub: "Everything the company billed", v: rev, color: "var(--accent)" }];
    var gp = num(D.gross_profit_cr);
    if (gp != null && Math.abs(gp - rev) > rev * 0.005)
      steps.push({ label: "Gross profit", sub: "After the direct cost of goods &amp; services", v: gp, color: "#0891b2" });
    var eb = num(D.ebitda_cr);
    if (eb != null) steps.push({ label: "EBITDA", sub: "Before interest, tax &amp; depreciation", v: eb, color: "#0ea5e9" });
    var om = num(D.operating_margin);
    if (om != null && Math.abs(om) <= 100)             // |om| of 132% / −186% is junk
      steps.push({ label: "Operating profit", sub: "After running costs &amp; depreciation", v: rev * om / 100, color: "#6366f1" });
    var np = num(D.net_profit_cr);
    if (np != null) steps.push({ label: "Net profit", sub: "What is left for shareholders", v: np, color: np >= 0 ? "var(--green)" : "var(--red)" });
    return steps.length >= 3 ? { rev: rev, steps: steps } : null;
  }

  function renderMoneyFlow(D) {
    var card = el("mfxFlowCard"), body = el("mfxFlowBody"), foot = el("mfxFlowFoot");
    if (!card || !body) return;
    var f = flowSteps(D);
    if (!f) { card.style.display = "none"; return; }

    body.innerHTML = f.steps.map(function (s) {
      var pct = s.v / f.rev * 100;
      var w = Math.max(0, Math.min(100, pct));
      var neg = s.v < 0;
      return '<div class="mfx-fl-row">' +
        '<div class="mfx-fl-head">' +
          '<div class="mfx-fl-label">' + s.label + "<small>" + s.sub + "</small></div>" +
          '<div class="mfx-fl-val">' + (neg ? '<span style="color:var(--red)">' + crStr(s.v) + "</span>" : crStr(s.v)) +
            '<small style="color:' + (neg ? "var(--red)" : "var(--text3)") + '">' + fx(pct, 1) + "% of revenue</small></div>" +
        "</div>" +
        '<div class="mfx-fl-track">' + (neg ? "" : '<div class="mfx-fl-bar" data-grow-w="' + w.toFixed(1) + '%" style="width:0;background:' + s.color + '"></div>') + "</div>" +
        (neg ? '<div class="mfx-fl-neg">Negative — nothing remains at this line</div>' : "") +
      "</div>";
    }).join("");

    if (foot) {
      var np = num(D.net_profit_cr);
      foot.innerHTML = np == null ? "" : (np >= 0
        ? "For every <b>₹100</b> of revenue, <b>₹" + fx(np / f.rev * 100, 2) + "</b> is left as net profit after every cost, interest and tax."
        : "For every <b>₹100</b> of revenue, the company currently <b>loses ₹" + fx(Math.abs(np) / f.rev * 100, 2) + "</b> once every cost, interest and tax is counted.");
    }
    card.style.display = "";
    growOnReveal(card);
  }

  // ── Balance sheet & solvency ──────────────────────────────────────────────
  function renderBalanceSheet(D) {
    var card = el("mfxBsCard"), bars = el("mfxBsBars"), mets = el("mfxBsMetrics"), foot = el("mfxBsFoot");
    if (!card || !bars) return;
    var cash = num(D.total_cash_cr), debt = num(D.total_debt_cr), nd = num(D.net_debt_cr);
    if (cash == null && debt == null) { card.style.display = "none"; return; }

    var mx = Math.max(cash || 0, debt || 0);
    function bar(k, v, color) {
      if (v == null) return "";
      var w = mx > 0 ? Math.max(1.5, v / mx * 100) : 0;
      return '<div class="mfx-bs-row"><div class="mfx-bs-k">' + k + '</div>' +
        '<div class="mfx-bs-t"><div class="mfx-bs-b" data-grow-w="' + w.toFixed(1) + '%" style="width:0;background:' + color + '"></div></div>' +
        '<div class="mfx-bs-v">' + crStr(v) + "</div></div>";
    }
    bars.innerHTML = bar("Cash", cash, "linear-gradient(90deg,#0891b2,#22d3ee)") + bar("Debt", debt, "linear-gradient(90deg,#b45309,#f59e0b)");

    var m = [];
    function met(label, val, color, sub) { m.push('<div class="mfx-m"><div class="mfx-m-l">' + label + '</div><div class="mfx-m-v" style="color:' + (color || "var(--white)") + '">' + val + "</div>" + (sub ? '<div class="mfx-m-s">' + sub + "</div>" : "") + "</div>"); }

    if (nd != null) met("Net debt", nd < 0 ? crStr(Math.abs(nd)) + " net cash" : crStr(nd),
      nd < 0 ? "var(--green)" : "var(--white)", nd < 0 ? "More cash than debt" : "Debt minus cash");
    var nde = num(D.net_debt_ebitda);
    if (nde != null && Math.abs(nde) < 50) met("Net debt / EBITDA", fx(nde, 2) + "×",
      nde <= 1 ? "var(--green)" : nde <= 3 ? "var(--white)" : "var(--gold)",
      nde <= 1 ? "Comfortable" : nde <= 3 ? "Manageable" : "Elevated leverage");
    var ic = num(D.interest_coverage);
    if (ic != null && Math.abs(ic) < 1000) met("Interest coverage", fx(ic, 1) + "×",
      ic >= 5 ? "var(--green)" : ic >= 2 ? "var(--white)" : "var(--gold)",
      ic >= 5 ? "Interest easily covered" : ic >= 2 ? "Interest covered" : "Thin cushion");
    var cr = num(D.current_ratio);
    if (cr != null && cr < 100) met("Current ratio", fx(cr, 2),
      cr >= 1.5 ? "var(--green)" : cr >= 1 ? "var(--white)" : "var(--gold)",
      cr >= 1 ? "Short-term bills covered" : "Current liabilities exceed assets");
    var de = num(D.debt_to_equity);
    if (de != null) { var der = de / 100; met("Debt / equity", fx(der, 2) + "×", der <= 0.5 ? "var(--green)" : der <= 1 ? "var(--white)" : "var(--gold)", der <= 0.5 ? "Lightly geared" : der <= 1 ? "Moderately geared" : "Highly geared"); }
    var wc = num(D.working_capital_cr);
    if (wc != null) met("Working capital", crStr(wc), wc >= 0 ? "var(--white)" : "var(--gold)", "Current assets − liabilities");
    if (mets) { mets.innerHTML = m.join(""); mets.setAttribute("data-n", String(m.length)); }

    if (foot) {
      foot.innerHTML = nd == null ? "" : (nd < 0
        ? "<b>" + esc(D.name || D.symbol || "The company") + "</b> holds <b>" + crStr(Math.abs(nd)) + "</b> more cash than total debt — a net-cash balance sheet."
        : "Total debt exceeds cash by <b>" + crStr(nd) + "</b>" + (nde != null && Math.abs(nde) < 50 ? ", or about <b>" + fx(nde, 1) + " years</b> of EBITDA." : "."));
    }
    card.style.display = "";
    growOnReveal(card);
  }

  // ── Cash conversion cycle ─────────────────────────────────────────────────
  //    days = receivable + inventory − payable. Inventory days are derived as
  //    365 / inventory_turnover (reconciles with the snapshot's stored
  //    cash_conv_cycle for ~93% of names). Skipped entirely for lenders, where a
  //    working-capital cycle is not a meaningful concept, and for the handful of
  //    names carrying absurd inputs (e.g. 1,350 payable days → a 21,250-day CCC).
  function renderCashCycle(D) {
    var card = el("mfxCcCard"), body = el("mfxCcBody"), foot = el("mfxCcFoot");
    if (!card || !body) return;
    function hide() { card.style.display = "none"; }
    if (clean(D.sector) === "Financial Services") return hide();

    var rd = num(D.receivable_days), pd = num(D.payable_days), it = num(D.inventory_turnover);
    var invd = (it != null && it > 0) ? 365 / it : null;
    if (rd == null || pd == null || invd == null) return hide();
    var sane = function (v) { return v != null && v >= 0 && v <= 730; };
    if (!sane(rd) || !sane(pd) || !sane(invd)) return hide();

    var ccc = rd + invd - pd;
    var mx = Math.max(rd, invd, pd, 1);
    var rows = [
      ["Receivable days", "Time customers take to pay", rd, "linear-gradient(90deg,#1a50d8,#3b82f6)"],
      ["Inventory days", "Time stock sits before selling", invd, "linear-gradient(90deg,#0891b2,#22d3ee)"],
      ["Payable days", "Time taken to pay suppliers", pd, "linear-gradient(90deg,#059669,#34d399)"],
    ];
    body.innerHTML = rows.map(function (r) {
      return '<div class="mfx-cc-row"><div class="mfx-cc-k">' + r[0] + "<small>" + r[1] + "</small></div>" +
        '<div class="mfx-cc-t"><div class="mfx-cc-b" data-grow-w="' + (r[2] / mx * 100).toFixed(1) + '%" style="width:0;background:' + r[3] + '"></div></div>' +
        '<div class="mfx-cc-v">' + Math.round(r[2]) + "d</div></div>";
    }).join("");

    if (foot) {
      foot.innerHTML = ccc >= 0
        ? "Cash is tied up for roughly <b>" + Math.round(ccc) + " days</b> between paying suppliers and collecting from customers (receivable + inventory − payable). Shorter cycles free up working capital."
        : "The cycle is <b>negative (" + Math.round(ccc) + " days)</b> — suppliers are paid after customers pay, so the business is effectively funded by its own supply chain.";
    }
    card.style.display = "";
    growOnReveal(card);
  }

  // ── "What the numbers show" — derived strengths & watch-outs ──────────────
  //    Plain threshold read-outs of the snapshot. Deliberately factual: each
  //    line states the measured value, never a verdict on the stock itself.
  function renderSignals(D) {
    var card = el("mfxSigCard"), body = el("mfxSigBody");
    if (!card || !body) return;
    var up = [], dn = [];
    function U(t) { up.push(t); } function W(t) { dn.push(t); }

    var roe = num(D.roe), roce = num(D.roce), nm = num(D.net_margin), gm = num(D.gross_margin),
        rg = num(D.revenue_growth), eg = num(D.earnings_growth), de = num(D.debt_to_equity),
        nd = num(D.net_debt_cr), ic = num(D.interest_coverage), fcf = num(D.fcf_cr),
        fy = num(D.fcf_yield), dy = num(D.dividend_yield), gmos = num(D.graham_mos),
        ph = num(D.promoter_holding), cr = num(D.current_ratio), pe = num(D.pe_ratio),
        pr = num(D.payout_ratio), nde = num(D.net_debt_ebitda), beta = num(D.beta),
        fh = num(D["52w_from_high_pct"]), np = num(D.net_profit_cr);

    // strengths
    if (roe != null && roe >= 15) U("<b>Strong return on equity</b> — " + fx(roe, 1) + "% earned on shareholder capital.");
    if (roce != null && roce >= 15) U("<b>High return on capital employed</b> at " + fx(roce, 1) + "%.");
    if (nm != null && nm >= 10 && np != null && np > 0) U("<b>Healthy net margin</b> — " + fx(nm, 1) + "% of revenue converts to profit.");
    if (gm != null && gm >= 40) U("<b>Wide gross margin</b> of " + fx(gm, 1) + "%, pointing to pricing power.");
    if (rg != null && rg >= 10) U("<b>Revenue growing</b> " + fx(rg, 1) + "% year on year.");
    if (eg != null && eg >= 15) U("<b>Earnings growing</b> " + fx(eg, 1) + "% year on year.");
    if (nd != null && nd < 0) U("<b>Net cash</b> — " + crStr(Math.abs(nd)) + " more cash than debt.");
    else if (de != null && de / 100 <= 0.5) U("<b>Low debt</b> — debt/equity of just " + fx(de / 100, 2) + "×.");
    if (ic != null && ic >= 5 && ic < 1000) U("<b>Interest comfortably covered</b> " + fx(ic, 1) + "× by earnings.");
    if (fcf != null && fcf > 0 && fy != null && fy >= 5) U("<b>Strong free cash flow</b> — " + fx(fy, 1) + "% FCF yield.");
    else if (fcf != null && fcf > 0) U("<b>Free cash flow positive</b> at " + crStr(fcf) + ".");
    if (dy != null && dy >= 2) U("<b>Meaningful dividend</b> — " + fx(dy, 2) + "% yield.");
    if (gmos != null && gmos >= 20) U("<b>Below Graham fair value</b> — " + fx(gmos, 0) + "% margin of safety on that formula.");
    if (ph != null && ph >= 50) U("<b>High promoter holding</b> at " + fx(ph, 1) + "% — founders retain a large stake.");
    if (cr != null && cr >= 1.5 && cr < 100) U("<b>Comfortable liquidity</b> — current ratio of " + fx(cr, 2) + ".");
    if (pe != null && pe > 0 && pe <= 15) U("<b>Modest earnings multiple</b> — P/E of " + fx(pe, 1) + "×.");
    if (D.above_sma50 && D.above_sma200) U("<b>Above both moving averages</b> — trading over its 50- and 200\u2011day lines.");

    // watch-outs
    if (np != null && np < 0) W("<b>Loss-making</b> — " + crStr(Math.abs(np)) + " net loss over the last twelve months.");
    else if (nm != null && nm < 3 && nm >= 0) W("<b>Thin net margin</b> of " + fx(nm, 1) + "% leaves little room for error.");
    if (roe != null && roe < 8) W("<b>Low return on equity</b> — " + fx(roe, 1) + "% on shareholder capital.");
    if (rg != null && rg < 0) W("<b>Revenue shrinking</b> " + fx(Math.abs(rg), 1) + "% year on year.");
    if (eg != null && eg < 0) W("<b>Earnings falling</b> " + fx(Math.abs(eg), 1) + "% year on year.");
    if (de != null && de / 100 > 1.5) W("<b>High leverage</b> — debt/equity of " + fx(de / 100, 2) + "×.");
    if (nde != null && nde > 3 && nde < 50) W("<b>Debt is " + fx(nde, 1) + "× EBITDA</b> — it would take years of earnings to repay.");
    if (ic != null && ic < 2) W("<b>Interest barely covered</b> — earnings cover interest just " + fx(ic, 1) + "×.");
    if (cr != null && cr < 1) W("<b>Current liabilities exceed current assets</b> — ratio of " + fx(cr, 2) + ".");
    if (fcf != null && fcf < 0) W("<b>Negative free cash flow</b> — " + crStr(Math.abs(fcf)) + " burned after capex.");
    if (pr != null && pr > 80 && dy != null && dy > 0) W("<b>Payout ratio of " + fx(pr, 0) + "%</b> — most earnings are paid out, limiting reinvestment.");
    if (pe != null && pe > 60) W("<b>Rich earnings multiple</b> — P/E of " + fx(pe, 1) + "× prices in strong growth.");
    if (beta != null && beta > 2) W("<b>High market sensitivity</b> \u2014 beta of " + fx(beta, 2) + ": it has tended to move about " + fx(beta, 1) + "% when the Nifty 50 moved 1%.");
    if (fh != null && fh < -40) W("<b>Well off its highs</b> — " + fx(fh, 1) + "% from the 52-week peak.");
    if (ph != null && ph < 25) W("<b>Low promoter holding</b> at " + fx(ph, 1) + "%.");

    if (!up.length && !dn.length) { card.style.display = "none"; return; }
    up = up.slice(0, 7); dn = dn.slice(0, 7);

    function col(items, cls, head, empty) {
      return "<div><div class='mfx-sig-h " + cls + "'>" + head +
        "<span class='mfx-sig-c'>" + items.length + "</span></div>" +
        (items.length
          ? "<ul class='mfx-sig-l'>" + items.map(function (t) { return "<li class='mfx-sig-i " + cls + "'><span class='mfx-sig-d'></span><span>" + t + "</span></li>"; }).join("") + "</ul>"
          : "<p class='mfx-sig-none'>" + empty + "</p>") + "</div>";
    }
    body.innerHTML =
      col(up, "up", '<svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="m4.5 12.6 5 5 10-11"/></svg> Strengths', "No threshold-beating strengths in this snapshot.") +
      col(dn, "dn", '<svg class="mfi" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 4.5 2.9 20h18.2L12 4.5Z"/><path d="M12 10v4.4M12 17.3h.01"/></svg> Watch-outs', "Nothing tripped the watch-out thresholds in this snapshot.");
    card.style.display = "";
  }


  // ══ V25.4 — THE QUANT LENS ═════════════════════════════════════════════════
  // Report-grade valuation arithmetic, computed per stock from the snapshot.
  //
  // WHAT THIS DELIBERATELY IS NOT: none of these panels issues a rating, a
  // recommendation or a target price. Everything below is descriptive
  // arithmetic on figures already on the page — "at this price, these are the
  // numbers that have to be true" — because auto-generating buy/sell calls and
  // price targets across ~2,000 stocks is a research RECOMMENDATION under SEBI
  // RA rules, with per-call disclosure duties that a batch process cannot meet.
  // The framing (and the foot notes) keep this on the analysis side of that line.
  //
  // COVERAGE (measured over the 2,126-stock snapshot, not assumed):
  //   market_cap_cr 95.9 · net_profit_cr 99.1 · pe_ratio 85.1 · earnings_yield
  //   85.3 · cash_conv_cycle 85.5 · revenue_cr 99.0 · ebitda_cr 91.3 · eps 96.0
  // Fields below 50% (peg_ratio 3.8, employees 28.7) are never used here.

  var QL = {
    REQ_RETURN: 0.12,   // required annual return an equity investor is assumed to want
    HORIZON: 5,         // years
    // India 10-year G-Sec. Kept as a dated constant so the vintage is visible in
    // the UI rather than silently ageing — update this pair together.
    RF_PCT: 7.06,
    RF_ASOF: "Jul 2026"
  };

  function pctileOf(sortedVals, v) {
    if (!sortedVals.length) return null;
    var below = 0;
    for (var i = 0; i < sortedVals.length; i++) { if (sortedVals[i] < v) below++; else break; }
    return Math.round(below / sortedVals.length * 100);
  }
  function colOf(all, key, positiveOnly) {
    return all.map(function (s) { return num(s && s[key]); })
      .filter(function (v) { return v != null && (!positiveOnly || v > 0); })
      .sort(function (a, b) { return a - b; });
  }

  // ── (1) Reverse-DCF: the growth the price is asking for ───────────────────
  function renderImplied(D, all) {
    var card = el("mfxImpliedCard"); if (!card) return;
    var mcap = num(D.market_cap_cr), pat = num(D.net_profit_cr);
    // Needs a positive profit base — a reverse-DCF off a loss is meaningless.
    if (mcap == null || mcap <= 0 || pat == null || pat <= 0) { card.style.display = "none"; return; }

    var grow = Math.pow(1 + QL.REQ_RETURN, QL.HORIZON);
    var needCap = mcap * grow;                       // market cap required in 5 years
    function reqCagr(exitPe) {
      var needPat = needCap / exitPe;
      if (needPat <= 0) return null;
      return (Math.pow(needPat / pat, 1 / QL.HORIZON) - 1) * 100;
    }

    // Central exit multiple = this sector's median P/E, so the ladder is
    // calibrated to how the market actually prices these businesses rather
    // than to a number picked by hand.
    var sec = clean(D.sector), central = null;
    if (sec && all && all.length) {
      var peers = all.filter(function (x) { return x && !x.error && clean(x.sector) === sec; });
      var pes = colOf(peers, "pe_ratio", true);
      if (pes.length >= 8) central = quantile(pes, 0.5);
    }
    var ladder = [15, 25, 35, 50];
    if (central != null) { ladder.push(Math.round(central)); }
    ladder = ladder.filter(function (v, i, a) { return v > 0 && a.indexOf(v) === i; }).sort(function (a, b) { return a - b; });

    var rows = ladder.map(function (pe) {
      var need = needCap / pe, cg = reqCagr(pe);
      var isCentral = central != null && Math.round(central) === pe;
      return '<tr class="' + (isCentral ? "is-central" : "") + '"><td>' + fx(pe, 0) + "×" +
        (isCentral ? ' <small style="font-weight:500;color:var(--text3)">sector median</small>' : "") + "</td>" +
        "<td>" + crStr(need) + "</td>" +
        '<td class="req">' + (cg == null ? "—" : fx(cg, 1) + "%") + "</td></tr>";
    }).join("");

    el("mfxImpliedTable").innerHTML =
      "<thead><tr><th>Exit P/E in " + QL.HORIZON + " yrs</th><th>Profit needed then</th><th>Implied annual profit change</th></tr></thead><tbody>" + rows + "</tbody>";

    var centralCagr = central != null ? reqCagr(Math.round(central)) : reqCagr(25);
    var actual = num(D.earnings_growth);
    var tone = centralCagr == null ? "" : (centralCagr > 35 ? "bad" : centralCagr > 20 ? "warn" : "good");
    // A cheap enough stock produces a NEGATIVE required growth rate — profits
    // could shrink and the price would still clear the hurdle. That is the most
    // useful thing the panel can say about a value name, but it needs its own
    // sentence: "−14% of growth needed" is nonsense phrasing.
    var exitTxt = (central != null ? fx(central, 0) + "× (its sector median)" : "25×");
    // U+2212, matching the minus every other figure on the site uses.
    var lastTxt = (actual != null ? " Last reported year: <b>" + (actual >= 0 ? "+" : "\u2212") + fx(Math.abs(actual), 1) + "%</b>." : "");
    var negative = centralCagr != null && centralCagr < 0;
    el("mfxImpliedHero").innerHTML =
      '<div class="mfx-hero ' + tone + '">' +
        '<span class="mfx-hero-v t-' + (tone || "good") + '">' +
          (centralCagr == null ? "—" : (negative ? "−" + fx(Math.abs(centralCagr), 1) : fx(centralCagr, 1)) + "%") + "</span>" +
        '<span class="mfx-hero-t">' +
          (centralCagr == null ? "" : negative
            ? "a year is how fast profits could <b>fall</b> for " + QL.HORIZON + " years while this price still delivered a " +
              fx(QL.REQ_RETURN * 100, 0) + "% annual return, if it still trades at " + exitTxt + " by then." + lastTxt
            : "a year, for " + QL.HORIZON + " years — the profit growth this price needs to deliver a " +
              fx(QL.REQ_RETURN * 100, 0) + "% annual return, if it still trades at " + exitTxt + " by then." + lastTxt) +
        "</span>" +
      "</div>";

    el("mfxImpliedLead").innerHTML =
      "Rather than forecasting, this works backwards from what you pay today. At <b>" + crStr(mcap) +
      "</b> the market must be worth <b>" + crStr(needCap) + "</b> in " + QL.HORIZON + " years to return " +
      fx(QL.REQ_RETURN * 100, 0) + "% a year. Against a trailing profit of <b>" + crStr(pat) +
      "</b>, here is the growth each exit multiple would demand.";

    el("mfxImpliedFoot").innerHTML =
      "Assumes a " + fx(QL.REQ_RETURN * 100, 0) + "% required annual return over " + QL.HORIZON +
      " years and no change in share count. This is <b>arithmetic on the current price, not a forecast, rating or target</b> — " +
      "a high implied growth rate says the price is demanding a lot, not that the company will or will not deliver it.";
    card.style.display = "";
  }

  // ── (2) Earnings yield vs the risk-free rate ──────────────────────────────
  function renderYield(D) {
    var card = el("mfxYieldCard"); if (!card) return;
    var ey = num(D.earnings_yield);
    if (ey == null) { card.style.display = "none"; return; }
    var spread = ey - QL.RF_PCT;
    var tone = spread >= 2 ? "good" : spread >= 0 ? "warn" : "bad";
    var col = tone === "good" ? "var(--green)" : tone === "warn" ? "var(--gold)" : "var(--red)";

    el("mfxYieldHero").innerHTML =
      '<div class="mfx-hero ' + tone + '">' +
        '<span class="mfx-hero-v t-' + tone + '">' + (spread >= 0 ? "+" : "\u2212") + fx(Math.abs(spread), 2) + "%</span>" +
        '<span class="mfx-hero-t">' +
          (spread >= 0
            ? "more than a government bond pays. The company’s earnings yield of <b>" + fx(ey, 2) + "%</b> sits above the " + fx(QL.RF_PCT, 2) + "% 10-year G-Sec — you are being paid something for taking equity risk."
            : "<b>less</b> than a government bond pays. The company’s earnings yield of <b>" + fx(ey, 2) + "%</b> sits below the " + fx(QL.RF_PCT, 2) + "% 10-year G-Sec, so the price implies all of the return has to come from growth.") +
        "</span>" +
      "</div>";

    var cells = [];
    function cell(l, v, s, c) { cells.push('<div class="mfx-ql-cell"><div class="mfx-ql-cell-l">' + l + '</div><div class="mfx-ql-cell-v' + (c ? " t-" + c : "") + '">' + v + '</div><div class="mfx-ql-cell-s">' + s + "</div></div>"); }
    cell("Earnings yield", fx(ey, 2) + "%", "Trailing profit ÷ market cap", tone);
    cell("10-yr G-Sec", fx(QL.RF_PCT, 2) + "%", "Risk-free, as of " + QL.RF_ASOF);
    var fy = num(D.fcf_yield); if (fy != null) cell("Free-cash-flow yield", fx(fy, 2) + "%", "Cash left after capex", fy < 0 ? "bad" : "");
    var dy = num(D.dividend_yield); if (dy != null && dy > 0) cell("Dividend yield", fx(dy, 2) + "%", "Paid out in cash");
    el("mfxYieldGrid").innerHTML = cells.join("");
    el("mfxYieldFoot").innerHTML =
      "Earnings yield is the inverse of the P/E — what the business earns each year per rupee you pay. " +
      "Comparing it to the risk-free rate is a sanity check on how much of the return depends on growth, <b>not a valuation verdict</b>.";
    card.style.display = "";
  }

  // ── (3) Percentile vs the ENTIRE market (the sector card covers sector) ───
  function renderMarketPct(D, all) {
    var card = el("mfxPctCard"), body = el("mfxPctBody");
    if (!card || !body || !all || all.length < 200) { if (card) card.style.display = "none"; return; }
    var live = all.filter(function (x) { return x && !x.error; });

    // Enterprise value and EBITDA are not meaningful for lenders and insurers —
    // debt is raw material there, not financing — so those two rows are dropped
    // for financials rather than printed as if they compared to a manufacturer.
    var isFin = /financial/i.test(clean(D.sector) || "") ||
                /bank|insur|capital market|asset manage|financial|nbfc|housing finance/i.test(clean(D.industry) || "");
    var specs = [
      { key: "pe_ratio",   label: "P/E ratio",     sub: "earnings multiple", pos: true, hiIsExpensive: true,  fmt: function (v) { return fx(v, 1) + "×"; } },
      { key: "pb_ratio",   label: "Price / Book",  sub: "book multiple",     pos: true, hiIsExpensive: true,  fmt: function (v) { return fx(v, 2) + "×"; } },
      { key: "ev_ebitda",  label: "EV / EBITDA",   sub: "enterprise value",  pos: true, hiIsExpensive: true,  skipFin: true, fmt: function (v) { return fx(v, 1) + "×"; } },
      { key: "ev_revenue", label: "EV / Sales",    sub: "enterprise value",  pos: true, hiIsExpensive: true,  skipFin: true, fmt: function (v) { return fx(v, 2) + "×"; } },
      { key: "roe",        label: "Return on equity", sub: "quality",        pos: false, hiIsExpensive: false, fmt: function (v) { return pctS(v, 1); } },
      { key: "cash_conv_cycle", label: "Cash cycle", sub: "working capital", pos: false, hiIsExpensive: true, skipFin: true, fmt: function (v) { return fx(v, 0) + " days"; } }
    ];

    var out = [], n = 0;
    specs.forEach(function (m) {
      if (m.skipFin && isFin) return;
      var self = num(D[m.key]); if (self == null) return;
      if (m.pos && self <= 0) return;
      var vals = colOf(live, m.key, m.pos);
      if (vals.length < 200) return;
      var pc = pctileOf(vals, self); if (pc == null) return;
      n = Math.max(n, vals.length);
      // For "expensive is bad" metrics a high percentile is red; for quality
      // metrics a high percentile is green — the track gradient is fixed, so
      // flip the READING, not the bar.
      var bad = m.hiIsExpensive ? pc >= 80 : pc <= 20;
      var good = m.hiIsExpensive ? pc <= 20 : pc >= 80;
      var verdict = m.hiIsExpensive
        ? (pc >= 50 ? "pricier than " + pc + "%" : "cheaper than " + (100 - pc) + "%")
        : (pc >= 50 ? "better than " + pc + "%" : "below " + (100 - pc) + "%");
      out.push(
        '<div class="mfx-pct-row">' +
          '<div class="mfx-pct-k">' + m.label + "<small>" + verdict + "</small></div>" +
          '<div class="mfx-pct-t"><span class="mfx-pct-b" style="left:' + Math.max(1, Math.min(99, pc)) + '%"></span></div>' +
          '<div class="mfx-pct-v' + (bad ? " t-bad" : good ? " t-good" : "") + '">' + m.fmt(self) + "</div>" +
        "</div>"
      );
    });
    if (!out.length) { card.style.display = "none"; return; }
    body.innerHTML = out.join("");
    var src = el("mfxPctSrc"); if (src) src.textContent = "percentile vs " + n.toLocaleString("en-IN") + " listed stocks";
    el("mfxPctFoot").innerHTML =
      "Each marker is this company’s position across every listed stock that reports the metric. " +
      "For the multiples, further right means <b>more expensive</b>; for return on equity, further right means <b>higher quality</b>. " +
      "A cash cycle further right means <b>more days of working capital tied up</b>.";
    card.style.display = "";
  }

  // ── (4) What growth would cost — the working-capital drag ─────────────────
  function renderGrowthCost(D) {
    var card = el("mfxWcCard"); if (!card) return;
    var rev = num(D.revenue_cr), ccc = num(D.cash_conv_cycle), ebitda = num(D.ebitda_cr);
    if (rev == null || rev <= 0 || ccc == null || ccc <= 0) { card.style.display = "none"; return; }

    // Every extra rupee of sales has to be carried for `ccc` days before it
    // comes back as cash — so growth pre-funds itself out of the balance sheet.
    function needFor(growthPct) { return rev * (growthPct / 100) * (ccc / 365); }
    var scenarios = [25, 50, 80];
    var cells = [];
    scenarios.forEach(function (g) {
      var need = needFor(g);
      var share = (ebitda != null && ebitda > 0) ? (need / ebitda * 100) : null;
      cells.push('<div class="mfx-ql-cell"><div class="mfx-ql-cell-l">Grow sales ' + g + '%</div>' +
        '<div class="mfx-ql-cell-v' + (share != null && share > 100 ? " t-bad" : "") + '">' + crStr(need) + "</div>" +
        '<div class="mfx-ql-cell-s">' + (share != null ? fx(share, 0) + "% of a year’s EBITDA" : "of extra working capital") + "</div></div>");
    });
    el("mfxWcGrid").innerHTML = cells.join("");

    var need50 = needFor(50), share50 = (ebitda != null && ebitda > 0) ? (need50 / ebitda * 100) : null;
    var tone = share50 == null ? "" : share50 > 100 ? "bad" : share50 > 50 ? "warn" : "good";
    el("mfxWcHero").innerHTML =
      '<div class="mfx-hero ' + tone + '">' +
        '<span class="mfx-hero-v t-' + (tone || "good") + '">' +
          (share50 == null ? crStr(need50) : fx(share50, 0) + "%") + "</span>" +
        '<span class="mfx-hero-t">' +
          (share50 == null
            ? "of extra working capital would be tied up to grow sales by half, on a " + fx(ccc, 0) + "-day cash cycle."
            : "of a full year’s EBITDA would be swallowed by working capital just to grow sales <b>50%</b> — " +
              crStr(need50) + " locked up on a <b>" + fx(ccc, 0) + "-day</b> cash cycle" +
              (share50 > 100 ? ". Growth here consumes more than the business generates." : ".")) +
        "</span>" +
      "</div>";

    el("mfxWcLead").innerHTML =
      "Sales growth is not free. Money goes out for inventory and sits in receivables long before customers pay, so every extra rupee of revenue must be carried for the length of the cash cycle — <b>" +
      fx(ccc, 0) + " days</b> here.";
    el("mfxWcFoot").innerHTML =
      "Estimated as extra revenue × (cash cycle ÷ 365), before any capital spending. " +
      "It assumes the current cash cycle holds as the business scales — a company that collects faster as it grows would need less.";
    card.style.display = "";
  }

  // ── (5) Multiple sensitivity — same earnings, different multiple ──────────
  function renderReRate(D, all) {
    var card = el("mfxReRateCard"); if (!card) return;
    var eps = num(D.eps), px = num(D.current_price), pe = num(D.pe_ratio);
    if (eps == null || eps <= 0 || px == null || px <= 0) { card.style.display = "none"; return; }
    var sec = clean(D.sector);
    if (!sec || !all || !all.length) { card.style.display = "none"; return; }
    var peers = all.filter(function (x) { return x && !x.error && clean(x.sector) === sec; });
    var pes = colOf(peers, "pe_ratio", true);
    if (pes.length < 8) { card.style.display = "none"; return; }

    var marks = [
      ["Sector 25th percentile", quantile(pes, 0.25)],
      ["Sector median",          quantile(pes, 0.50)],
      ["Sector 75th percentile", quantile(pes, 0.75)]
    ];
    if (pe != null && pe > 0) marks.push(["Where it trades today", pe]);
    marks.sort(function (a, b) { return a[1] - b[1]; });

    var rows = marks.map(function (m) {
      var implied = eps * m[1];
      var delta = (implied / px - 1) * 100;
      var isNow = m[0] === "Where it trades today";
      var tcls = isNow ? "" : (delta >= 0 ? "t-good" : "t-bad");
      return '<tr class="' + (isNow ? "is-central" : "") + '"><td>' + m[0] + "</td>" +
        "<td>" + fx(m[1], 1) + "×</td>" +
        '<td class="req">₹' + Math.round(implied).toLocaleString("en-IN") + "</td>" +
        '<td class="' + tcls + '" style="font-weight:700">' + (isNow ? "—" : (delta >= 0 ? "+" : "\u2212") + fx(Math.abs(delta), 0) + "%") + "</td></tr>";
    }).join("");

    el("mfxReRateTable").innerHTML =
      "<thead><tr><th>If it were valued at</th><th>P/E</th><th>Price on today’s EPS</th><th>vs now</th></tr></thead><tbody>" + rows + "</tbody>";
    el("mfxReRateLead").innerHTML =
      "Holding earnings completely still at <b>₹" + fx(eps, 2) + "</b> per share, this is what the price would be at other points of the <b>" +
      esc(sec) + "</b> sector’s own P/E range. It isolates the multiple from the business.";
    el("mfxReRateFoot").innerHTML =
      "Today’s earnings × another company’s multiple. <b>Not a target price, forecast or recommendation</b> — " +
      "earnings move too, and a stock can deserve to trade away from its sector for a long time.";
    card.style.display = "";
  }

  // ── entry point ───────────────────────────────────────────────────────────
  // ── V25.5: the report contents bar ────────────────────────────────────────
  //    Built LAST, once every panel has decided whether it can render, so a
  //    section with no surviving cards (a loss-making company loses the
  //    reverse-DCF, a lender loses the cash-conversion cycle, a name outside
  //    the universe loses peers) is dropped from both the page and the bar
  //    rather than left as an empty heading. Idempotent: the universe promise
  //    can call it after the synchronous pass already did.
  function buildReportNav() {
    var tab = el("tab-about"); if (!tab) return;

    var secs = [].slice.call(tab.querySelectorAll(".mfx-sec"));
    if (!secs.length) return;

    var live = secs.filter(function (s) {
      s.style.display = "";
      var cards = s.querySelectorAll(".card");
      for (var i = 0; i < cards.length; i++) {
        // a card is live if it isn't explicitly hidden AND actually has a box
        if (cards[i].style.display !== "none") return true;
      }
      s.style.display = "none";
      return false;
    });

    var old = tab.querySelector(".mfx-nav");
    // One section left is not a table of contents — don't pretend otherwise.
    if (live.length < 2) { if (old) old.remove(); return; }

    var nav = old || document.createElement("div");
    if (!old) {
      nav.className = "mfx-nav";
      nav.setAttribute("role", "navigation");
      nav.setAttribute("aria-label", "Report contents");
    }
    nav.innerHTML = live.map(function (s, i) {
      return '<a class="mfx-nav-a" href="#' + s.id + '" data-t="' + s.id + '">' +
        '<span class="mfx-nav-n">' + (i + 1) + "</span>" +
        esc(s.getAttribute("data-sec-title") || "Section " + (i + 1)) + "</a>";
    }).join("");
    if (!old) tab.insertBefore(nav, tab.firstChild);

    var links = [].slice.call(nav.querySelectorAll(".mfx-nav-a"));

    // The site nav is position:sticky/top:0 and its height changes with the
    // breakpoint (57px phone, taller on desktop), so measure rather than
    // hard-code the offset this bar parks under.
    function syncNavH() {
      var n = document.querySelector("nav");
      var h = n ? Math.round(n.getBoundingClientRect().height) : 58;
      if (h > 0) document.documentElement.style.setProperty("--mfx-navh", h + "px");
    }
    syncNavH();

    var current = -1;
    function setActive(i) {
      if (i === current || i < 0) return;
      current = i;
      links.forEach(function (l, j) { l.classList.toggle("is-on", j === i); });
      // keep the active chip in view on a phone, where the bar itself scrolls
      var on = links[i];
      if (on && nav.scrollWidth > nav.clientWidth + 4) {
        nav.scrollTo({ left: Math.max(0, on.offsetLeft - nav.clientWidth / 2 + on.offsetWidth / 2), behavior: "smooth" });
      }
    }

    links.forEach(function (a, i) {
      a.addEventListener("click", function (ev) {
        // Scroll manually so the URL never picks up a hash the page doesn't own.
        ev.preventDefault();
        var t = document.getElementById(a.getAttribute("data-t"));
        if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
        setActive(i);
      });
    });

    // ── scroll-spy ────────────────────────────────────────────────────────
    // The active chip is derived from geometry by pick(), which needs no
    // events at all and is therefore also what gives the bar a correct state
    // on its very first paint. Two independent triggers re-run it:
    //   • an IntersectionObserver on a 1px trip line under the two sticky bars
    //     (exactly one section straddles it), and
    //   • a setTimeout-throttled window-scroll handler — the V21.8 legal-rail
    //     idiom, deliberately not rAF so it survives a throttled tab.
    // Either alone would do in a normal browser; keeping both means the bar
    // still tracks if one is unavailable, and pick() is idempotent so a double
    // trigger costs a no-op. (Neither callback can be exercised in the local
    // preview harness, which drives no frames — rAF, IO delivery and scroll
    // all stay silent there. pick() itself is verified directly instead.)
    function pick() {
      if (!tab.offsetParent) return;                  // Company tab isn't showing
      var navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--mfx-navh")) || 58;
      var line = navH + 96, idx = 0;
      for (var i = 0; i < live.length; i++) {
        if (live[i].getBoundingClientRect().top <= line) idx = i;
      }
      setActive(idx);
    }
    nav._pick = pick;                                  // exposed for verification

    var io = null;
    function wireSpy() {
      syncNavH();
      if (!("IntersectionObserver" in window)) return;
      if (io) io.disconnect();
      var navH = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--mfx-navh")) || 58;
      var top = Math.round(navH + 96);
      var bottom = Math.max(0, Math.round(window.innerHeight - top - 1));
      io = new IntersectionObserver(function () { pick(); },
        { rootMargin: "-" + top + "px 0px -" + bottom + "px 0px", threshold: 0 });
      live.forEach(function (s) { io.observe(s); });
    }
    wireSpy();
    setActive(0);
    pick();

    if (!nav._spyWired) {
      nav._spyWired = true;
      var pending = null, rz = null;
      window.addEventListener("scroll", function () {
        if (pending == null) pending = setTimeout(function () { pending = null; pick(); }, 90);
      }, { passive: true });
      // innerHeight feeds the trip line's bottom inset, and the site nav's
      // height changes at the hamburger breakpoint — re-measure both.
      window.addEventListener("resize", function () {
        clearTimeout(rz);
        rz = setTimeout(function () { wireSpy(); pick(); }, 140);
      }, { passive: true });
      // the tab strip swaps panels without scrolling — re-pick when ours appears
      document.addEventListener("click", function (e) {
        if (e.target && e.target.classList && e.target.classList.contains("tab")) setTimeout(pick, 60);
      }, true);
    }
  }

  // ══ V26.6: multi-year financials + street targets ══════════════════════════
  //    Powered by the additive /screener/fin/<SYMBOL>.json layer (screener/
  //    fetch_financials.py). Both modules are fail-soft: if the file is absent
  //    (a stock not yet covered) their cards stay hidden and nothing else
  //    changes. Bars carry data-grow-* and are wired via growOnReveal, so they
  //    animate in the same idiom as every other panel.
  function _safeFin(sym) { return String(sym == null ? "" : sym).replace(/[^A-Za-z0-9\-_]/g, "_").toUpperCase(); }
  function fetchFin(sym) {
    var s = _safeFin(sym);
    if (!s) return Promise.resolve(null);
    return fetch("/screener/fin/" + encodeURIComponent(s) + ".json", { credentials: "omit" })
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }
  function crAbbr(raw) { var v = num(raw); return v == null ? "—" : crStr(v / 1e7); }
  function cagrPct(first, last, years) {
    first = num(first); last = num(last);
    if (first == null || last == null || first <= 0 || last <= 0 || years <= 0) return null;
    return (Math.pow(last / first, 1 / years) - 1) * 100;
  }
  function fyLbl(y) { return "FY" + String(y).slice(-2); }

  function renderFinancials(D, fin) {
    var card = el("mfxFinCard"), body = el("mfxFinBody");
    if (!card || !body) return;
    var A = (fin && fin.annual) || [];
    A = A.filter(function (a) { return num(a.revenue) != null; });
    if (A.length < 2) return; // fail-soft: leave the card hidden

    var maxRev = 0, maxAbsFcf = 0, hasFcf = false, hasEps = false, hasGp = false, hasOcf = false, hasOpInc = false;
    A.forEach(function (a) {
      var r = num(a.revenue); if (r != null) maxRev = Math.max(maxRev, r);
      var f = num(a.fcf); if (f != null) { hasFcf = true; maxAbsFcf = Math.max(maxAbsFcf, Math.abs(f)); }
      if (num(a.eps) != null) hasEps = true;
      if (num(a.gross_profit) != null) hasGp = true;
      if (num(a.op_cashflow) != null) hasOcf = true;
      if (num(a.operating_income) != null) hasOpInc = true;
    });
    if (!(maxRev > 0)) return;

    var first = A[0], last = A[A.length - 1], yrs = A.length - 1, out = [];

    // headline chips
    var chips = [];
    var rc = cagrPct(first.revenue, last.revenue, yrs);
    if (rc != null) chips.push(["Revenue CAGR", (rc >= 0 ? "+" : "") + rc.toFixed(1) + "%", yrs + "-yr"]);
    var nc = cagrPct(first.net_income, last.net_income, yrs);
    if (nc != null) chips.push(["Net-profit CAGR", (nc >= 0 ? "+" : "") + nc.toFixed(1) + "%", yrs + "-yr"]);
    var lni = num(last.net_income), lrv = num(last.revenue);
    if (lni != null && lrv > 0) chips.push(["Net margin", (lni / lrv * 100).toFixed(1) + "%", fyLbl(last.year)]);
    if (num(last.fcf) != null) chips.push(["Free cash flow", crAbbr(last.fcf), fyLbl(last.year)]);
    if (chips.length) out.push('<div class="mfx-cagr">' + chips.map(function (c) {
      return '<div class="mfx-cagr-i"><div class="mfx-cagr-l">' + esc(c[0]) + '</div><div class="mfx-cagr-v">' + esc(c[1]) + '</div><div class="mfx-cagr-s">' + esc(c[2]) + '</div></div>';
    }).join("") + "</div>");

    // revenue + net-profit per-year bars
    out.push('<div><div class="mfx-fin-h"><span class="mfx-fin-ht">Revenue &amp; net profit</span>' +
      '<span class="mfx-fin-hk"><span><i style="background:linear-gradient(90deg,rgba(96,165,250,.4),rgba(37,99,235,.5))"></i>Revenue</span>' +
      '<span><i style="background:linear-gradient(90deg,var(--accent),var(--accent2))"></i>Net profit</span></span></div>');
    A.forEach(function (a, i) {
      var r = num(a.revenue), n = num(a.net_income);
      var revW = r != null ? Math.max(1.5, r / maxRev * 100) : 0;
      var netW = n != null ? Math.max(0, Math.abs(n) / maxRev * 100) : 0;
      var nm = (n != null && r > 0) ? (n / r * 100) : null, g = null;
      if (i > 0) { var pr = num(A[i - 1].revenue); if (pr && r != null && pr > 0) g = (r - pr) / pr * 100; }
      out.push('<div class="mfx-yr"><div class="mfx-yr-y">' + esc(fyLbl(a.year)) + '</div>' +
        '<div class="mfx-yr-track"><div class="mfx-yr-rev" data-grow-w="' + revW.toFixed(2) + '%"></div>' +
        '<div class="mfx-yr-net' + (n != null && n < 0 ? " neg" : "") + '" data-grow-w="' + netW.toFixed(2) + '%"></div></div>' +
        '<div class="mfx-yr-v"><div class="mfx-yr-rv">' + crAbbr(r) +
        (g != null ? '<span class="mfx-yr-g ' + (g >= 0 ? "up" : "dn") + '">' + (g >= 0 ? "▲" : "▼") + Math.abs(g).toFixed(0) + "%</span>" : "") +
        '</div><div class="mfx-yr-nv">net ' + crAbbr(n) + (nm != null ? " · " + nm.toFixed(1) + "%" : "") + "</div></div></div>");
    });
    out.push("</div>");

    // free cash flow diverging bars
    if (hasFcf && maxAbsFcf > 0) {
      out.push('<div><div class="mfx-fin-h"><span class="mfx-fin-ht">Free cash flow</span><span class="mfx-fin-hk">operating cash flow − capex</span></div>');
      A.forEach(function (a) {
        var f = num(a.fcf); if (f == null) return;
        var pos = f >= 0, w = Math.min(50, Math.abs(f) / maxAbsFcf * 50), left = pos ? 50 : 50 - w;
        var color = pos ? "linear-gradient(90deg,var(--green),#34d399)" : "linear-gradient(90deg,#ef4444,#dc2626)";
        out.push('<div class="mfx-fcf-row"><div class="mfx-fcf-y">' + esc(fyLbl(a.year)) + '</div>' +
          '<div class="mfx-fcf-t"><div class="mfx-fcf-mid"></div>' +
          '<div class="mfx-fcf-b" style="background:' + color + '" data-grow-w="' + w.toFixed(2) + '%" data-grow-left="' + left.toFixed(2) + '%"></div></div>' +
          '<div class="mfx-fcf-v" style="color:' + (pos ? "var(--green)" : "var(--red)") + '">' + crAbbr(f) + "</div></div>");
      });
      out.push("</div>");
    }

    // compact statement table
    var rowsDef = [["Revenue", "revenue", 1], ["Gross profit", "gross_profit", hasGp],
      ["Operating income", "operating_income", hasOpInc], ["Net profit", "net_income", 1],
      ["Net margin", "_nm", 1], ["Operating cash flow", "op_cashflow", hasOcf],
      ["Free cash flow", "fcf", hasFcf], ["EPS (₹)", "eps", hasEps]];
    var thh = "<th>Figure</th>" + A.map(function (a) { return "<th>" + esc(fyLbl(a.year)) + "</th>"; }).join("");
    var trs = rowsDef.filter(function (r) { return r[2]; }).map(function (rd) {
      var tds = A.map(function (a) {
        var v;
        if (rd[1] === "_nm") { var ni = num(a.net_income), rv = num(a.revenue); v = (ni != null && rv > 0) ? (ni / rv * 100).toFixed(1) + "%" : "—"; }
        else if (rd[1] === "eps") { var e = num(a.eps); v = e != null ? fx(e, 1) : "—"; }
        else v = crAbbr(a[rd[1]]);
        return "<td>" + v + "</td>";
      }).join("");
      return "<tr><td>" + rd[0] + "</td>" + tds + "</tr>";
    }).join("");
    out.push('<div class="mfx-tablewrap"><table class="mfx-fin-tbl"><thead><tr>' + thh + "</tr></thead><tbody>" + trs + "</tbody></table></div>");

    body.innerHTML = out.join("");
    var src = el("mfxFinSrc"); if (src) src.textContent = "annual · " + fyLbl(first.year) + "–" + fyLbl(last.year) + " · Yahoo Finance";
    card.style.display = "";
    growOnReveal(card);
  }

  function renderAnalyst(D, fin) {
    var card = el("mfxAnalystCard"), body = el("mfxAnalystBody");
    if (!card || !body) return;
    var an = fin && fin.analyst; if (!an) return;
    var cur = num(an.current) != null ? num(an.current) : num(D.current_price);
    var mean = num(an.target_mean), hi = num(an.target_high), lo = num(an.target_low), nA = num(an.n_analysts);
    if (mean == null || cur == null || cur <= 0) return; // need a mean target + a price to say anything

    var up = (mean - cur) / cur * 100;
    // Scale spans every value that is present (incl. the current price, which can
    // sit below the low target or above the high one) so no marker falls off the
    // bar, with a little breathing room at each end.
    var vals = [cur, mean]; if (lo != null) vals.push(lo); if (hi != null) vals.push(hi);
    var rLo = Math.min.apply(null, vals), rHi = Math.max.apply(null, vals);
    var pad = (rHi - rLo) * 0.06 || Math.max(1, mean * 0.03);
    rLo -= pad; rHi += pad;
    var span = (rHi - rLo) || 1;
    function pos(v) { return Math.max(0, Math.min(100, (v - rLo) / span * 100)); }
    // anchor a label so it never overflows the ends of the track
    function labStyle(p) { return "left:" + p.toFixed(1) + "%" + (p < 12 ? "" : p > 88 ? ";transform:translateX(-100%)" : ";transform:translateX(-50%)"); }
    var curP = pos(cur), meanP = pos(mean);
    var fillLeft = Math.min(curP, meanP), fillW = Math.abs(meanP - curP);

    var rec = String(an.recommendation || "").toLowerCase();
    var recMap = { strong_buy: ["Strong buy", "var(--green)"], buy: ["Buy", "var(--green)"], hold: ["Hold", "var(--gold)"], underperform: ["Underperform", "var(--red)"], sell: ["Sell", "var(--red)"] };
    var ri = recMap[rec], out = [];

    out.push('<div class="mfx-an-top"><div><div class="mfx-an-up ' + (up >= 0 ? "up" : "dn") + '">' +
      (up >= 0 ? "+" : "") + fx(up, 1) + '%</div><div class="mfx-an-upl">' + (up >= 0 ? "upside" : "downside") +
      ' to the <b>₹' + fx(mean, 0) + "</b> mean target<br>from <b>₹" + fx(cur, 0) + "</b> today</div></div>" +
      (ri ? '<span class="mfx-an-rate"><i style="background:' + ri[1] + '"></i>Consensus: ' + esc(ri[0]) + "</span>" : "") + "</div>");

    out.push('<div class="mfx-an-scale"><div class="mfx-an-track"></div>' +
      '<div class="mfx-an-fill" style="left:' + fillLeft.toFixed(1) + "%;background:" + (up >= 0 ? "linear-gradient(90deg,rgba(52,211,153,.5),var(--green))" : "linear-gradient(90deg,#ef4444,#dc2626)") + '" data-grow-w="' + fillW.toFixed(1) + '%"></div>' +
      '<div class="mfx-an-mean" style="left:' + meanP.toFixed(1) + '%"></div>' +
      '<div class="mfx-an-cur" style="left:' + curP.toFixed(1) + '%"></div>' +
      '<div class="mfx-an-cur-lab" style="' + labStyle(curP) + '">now</div>' +
      (lo != null ? '<div class="mfx-an-lab" style="' + labStyle(pos(lo)) + '">Low ₹' + fx(lo, 0) + "</div>" : "") +
      '<div class="mfx-an-lab mn" style="' + labStyle(meanP) + '">Avg ₹' + fx(mean, 0) + "</div>" +
      (hi != null ? '<div class="mfx-an-lab" style="' + labStyle(pos(hi)) + '">High ₹' + fx(hi, 0) + "</div>" : "") + "</div>");

    var cells = [];
    if (lo != null) cells.push(["Low target", "₹" + fx(lo, 0)]);
    cells.push(["Avg target", "₹" + fx(mean, 0)]);
    if (hi != null) cells.push(["High target", "₹" + fx(hi, 0)]);
    if (nA != null) cells.push(["Analysts", String(nA)]);
    out.push('<div class="mfx-an-grid">' + cells.map(function (c) {
      return '<div class="mfx-an-cell"><div class="l">' + esc(c[0]) + '</div><div class="v">' + esc(c[1]) + "</div></div>";
    }).join("") + "</div>");

    body.innerHTML = out.join("");
    card.style.display = "";
    growOnReveal(card);
  }

  function render(D) {
    if (!D) return;
    try { injectStyle(); } catch (e) {}
    try { renderStrip(D); } catch (e) {}
    try { renderTabBase(D); } catch (e) {}
    // These five need only the stock itself — render them immediately so the
    // tab is complete even if the universe fetch is slow or fails outright.
    try { renderMoneyFlow(D); } catch (e) {}
    try { renderBalanceSheet(D); } catch (e) {}
    try { renderCashCycle(D); } catch (e) {}
    try { renderSignals(D); } catch (e) {}
    try { renderYield(D); } catch (e) {}
    try { renderGrowthCost(D); } catch (e) {}
    // The contents bar is built ONCE, after the universe-dependent panels have
    // settled — never on the synchronous pass. Peers and sector context are
    // both universe-backed, so an early build would always show a 3-chip bar
    // that grew a 4th chip a moment later, on every stock. The timer is only a
    // hang guard: universe() itself never rejects.
    var navBuilt = false;
    function navOnce() { if (navBuilt) return; navBuilt = true; try { buildReportNav(); } catch (e) {} }
    setTimeout(navOnce, 5000);
    // V26.6: the additive financials layer is fetched in parallel; the contents
    // bar waits for BOTH it and the universe so the Financials/Valuation sections'
    // visibility is settled before the nav is built. The fin files are tiny static
    // JSON and the fetch is fail-soft (404 → null), so this adds no meaningful wait.
    // v1.3.9: the export marks a company that has no such file (no_fin), so its page does not ask for one.
    var finP = (D.no_fin ? Promise.resolve(null) : fetchFin(D.symbol)).then(function (fin) {
      try { renderFinancials(D, fin); } catch (e) {}
      try { renderAnalyst(D, fin); } catch (e) {}
    }).catch(function () {});
    var uniP = universe().then(function (all) {
      all = all || [];
      try { fillCap(D, all); } catch (e) {}
      try { renderScale(D, all); } catch (e) {}
      try { renderPeers(D, all); } catch (e) {}
      try { renderSectorContext(D, all); } catch (e) {}
      try { renderImplied(D, all); } catch (e) {}
      try { renderMarketPct(D, all); } catch (e) {}
      try { renderReRate(D, all); } catch (e) {}
    }).catch(function () {});
    Promise.all([uniP, finP]).catch(function () {}).then(navOnce);
  }

  window.MFCCompany = { render: render };
})();
