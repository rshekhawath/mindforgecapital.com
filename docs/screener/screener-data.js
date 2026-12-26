/* ============================================================================
   MFC Screener — static data layer
   ----------------------------------------------------------------------------
   Overrides window.fetch to serve the screener's /api/* endpoints from a single
   bundled JSON snapshot (stocks.json) plus browser localStorage. This lets the
   screener run fully client-side on GitHub Pages — no Flask backend, no local
   PC required ("always live").

   Drop-in: the existing page scripts keep calling fetch(`${API}/screen?…`) etc.
   and receive the same response shapes the Flask server returned.
   ========================================================================== */
(function () {
  "use strict";

  // (Responsive nav handled in-page via the hamburger menu — matches the
  //  main mindforgecapital.com nav. No JS-injected nav CSS needed here.)

  var origFetch = window.fetch ? window.fetch.bind(window) : null;

  var BUNDLE = null;                 // {generated_at, data_through, count, sectors, stocks}
  var BY_SYM = Object.create(null);
  var bundlePromise = null;
  // V15.2: the list view loads the LITE bundle (full minus description/website, ~33%
  // smaller). The per-stock company page sets window.MFC_USE_FULL=1 to load the full
  // file instead (it needs the business description for the About tab).
  var DATA_URL = (typeof window !== "undefined" && window.MFC_USE_FULL) ? "stocks.json" : "stocks-lite.json";
  /* V44.3 — THE FIRST TABLE COMES FROM A SMALL FILE. The first screen draws 12 of the 96 columns
     in stocks-lite.json, and a phone on slow 4G waited 8.6 s for all 96 before it drew anything.
     stocks-first.json carries every stock and only those 12 (106 KB against 917 KB, both
     gzipped), and answers everything that does not filter or sort on another column. Anything
     else, a filter, a preset, a shared screen link, another column, the watchlist, loads the full
     file first and waits for it, so no answer is ever computed from a partial row. The full file
     then replaces the first one and "mfc:full-ready" fires; the page uses that for the filter
     notes and histograms, which must be counted from all 96. FIRST_COLUMNS must match
     _SCANNER_FIELDS in screener/export_static.py. If the small file cannot be read, this simply
     falls back to the full one, as it always loaded. */
  var FIRST_ON = !(typeof window !== "undefined" && window.MFC_USE_FULL);
  var FIRST_URL = "stocks-first.json";
  var FIRST_COLUMNS = { symbol: 1, name: 1, sector: 1, current_price: 1, day_change: 1, "52w_high": 1, "52w_low": 1,
                        market_cap_cr: 1, pe_ratio: 1, pb_ratio: 1, roce: 1, dividend_yield: 1 };
  var firstPromise = null, IS_FULL = false;

  function fmtDate(s) {
    try {
      return new Date(s).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }).replace(/\bSept\b/, "Sep");
    } catch (e) { return ""; }
  }

  /* ── MFC_BUNDLE_DECODER (V36.6) ─────────────────────────────────────────────
     One of TWO copies. The other is in docs/scores/scores-engine.js — grep
     MFC_BUNDLE_DECODER to find both. These are the only two fetchers of the
     stock bundles (mfc-company.js reads whichever data layer its page already
     loaded), each is alone on its own page, and anything about the bundle's
     SHAPE has to change in both at once. A shared file would add a script-order
     dependency across four pages, which is the fragility this release is
     reducing rather than adding to.

     It exists as a named function because V36.6 tried to change that shape and
     decided not to. One array per field — {"fields":[...],"data":{...}} — was
     built, wired through here, and benchmarked end to end:

                          wire (gzip)   raw      JSON.parse  rehydrate  CPU
        row-per-object      0.757 MB   4.316 MB    24.8 ms      0 ms    24.8 ms
        columnar            0.419 MB   1.387 MB    18.7 ms     64.0 ms  82.7 ms

     Against the percentile-pool pass this page pays either way (69.8 ms), that
     is 94.6 ms versus 152.5 ms: +57.9 ms of main-thread CPU, a 61% increase in
     the work before first render, to save 330 KB. JSON.parse builds the row
     objects in C++; a columnar bundle makes JavaScript do ~206,000 property
     assignments instead. Round-tripping was exact (203,895 pairs, 0
     differences) — it is purely a performance question and the answer was no.

     So this stays a one-line accessor, and it is the single place to change if
     the shape is ever revisited. See the long note in screener/export_static.py
     before re-attempting it. */
  function bundleRows(b) {
    if (Array.isArray(b)) return b;
    if (!b || typeof b !== "object") return [];
    return b.stocks || [];
  }

  function loadFull() {
    if (bundlePromise) return bundlePromise;
    // V36.6 — the explicit "no-cache" is GONE. It forced a revalidation
    // round-trip on every single load of the Scanner. GitHub Pages already
    // serves this file with `cache-control: max-age=600` and a strong ETag
    // (verified against the live host), and the snapshot is republished once or
    // twice a day — so the default policy gives a repeat visitor the file from
    // cache with no network at all, and a conditional 304 after ten minutes.
    // A ten-minute staleness window on a once-daily dataset costs nothing; a
    // round trip before every render costs every visitor.
    bundlePromise = origFetch(DATA_URL)
      .then(function (r) {
        if (!r.ok) throw new Error("stocks.json HTTP " + r.status);
        return r.json();
      })
      .then(function (b) {
        var out = adopt(b);
        IS_FULL = true;
        try { document.dispatchEvent(new CustomEvent("mfc:full-ready")); } catch (e) {}
        return out;
      });
    return bundlePromise;
  }

  function adopt(b) {
        var arr = bundleRows(b);
        BUNDLE = Array.isArray(b)
          ? { stocks: arr, count: arr.length, sectors: [], generated_at: "", data_through: "" }
          : b;
        BUNDLE.stocks = arr;
        for (var i = 0; i < arr.length; i++) {
          if (arr[i] && arr[i].symbol) BY_SYM[arr[i].symbol] = arr[i];
        }
        if (!BUNDLE.sectors || !BUNDLE.sectors.length) {
          var set = {};
          arr.forEach(function (d) { if (d.sector && d.sector !== "N/A") set[d.sector] = 1; });
          BUNDLE.sectors = Object.keys(set).sort();
        }
        window.__SCREENER_META__ = {
          count: BUNDLE.count || arr.length,
          generated_at: BUNDLE.generated_at || "",
          data_through: BUNDLE.data_through || ""
        };
        // Optional UI hook: pages with a #snapNote element get a snapshot stamp.
        try {
          var sn = document.getElementById("snapNote");
          if (sn) {
            var dt = BUNDLE.data_through || BUNDLE.generated_at;
            sn.textContent = dt
              ? ("Snapshot: " + fmtDate(dt) + " · refreshed daily")
              : "Refreshed monthly";
          }
        } catch (e) {}
        try { document.dispatchEvent(new CustomEvent("mfc:data-ready", { detail: window.__SCREENER_META__ })); } catch (e) {}
        return BUNDLE;
  }

  /* The quickest answer to hand: the full file if it is here, otherwise the small one. */
  function loadBundle() {
    if (IS_FULL || !FIRST_ON) return loadFull();
    if (firstPromise) return firstPromise;
    firstPromise = origFetch(FIRST_URL)
      .then(function (r) {
        if (!r.ok) throw new Error("stocks-first.json HTTP " + r.status);
        return r.json();
      })
      .then(function (b) { return IS_FULL ? BUNDLE : adopt(b); })
      .catch(function () { return loadFull(); });
    return firstPromise;
  }

  window.MFCScreenerData = {
    load: loadBundle,
    loadFull: loadFull,
    isFull: function () { return IS_FULL; },
    rows: function () { return BUNDLE ? BUNDLE.stocks : []; },
    hasColumn: function (k) { return IS_FULL || !FIRST_ON || FIRST_COLUMNS[k] === 1; },
    bySym: function (s) { return BY_SYM[s]; }
  };

  function needsFull(pathname, params) {
    if (IS_FULL || !FIRST_ON) return false;
    var m = pathname.match(/\/api\/(.*)$/), route = m ? m[1] : "";
    if (route === "health" || route === "sectors" || route === "universe" || route === "search") return false;
    if (route !== "screen") return true;
    var need = false;
    params.forEach(function (v, k) {
      if (k === "limit" || k === "sort_dir" || k === "sector" || v === "") return;
      if (k === "sort_by") { if (FIRST_COLUMNS[v] !== 1) need = true; return; }
      need = true;                                     // any other parameter is a filter
    });
    return need;
  }

  // ---- helpers -------------------------------------------------------------
  function jsonResp(obj, status) {
    return new Response(JSON.stringify(obj), {
      status: status || 200,
      headers: { "Content-Type": "application/json" }
    });
  }
  function numOrNull(v) {
    if (v === null || v === undefined || v === "") return null;
    var n = Number(v); return isNaN(n) ? null : n;
  }
  function getURL(input) {
    var url = (typeof input === "string") ? input : (input && input.url) || "";
    try { return new URL(url, location.href); } catch (e) { return null; }
  }

  // ---- localStorage stores -------------------------------------------------
  var WL_KEY = "mfc_screener_watchlist";
  var PF_KEY = "mfc_screener_portfolio";
  function readStore(k) { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch (e) { return []; } }
  function writeStore(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function newId(existing) {
    var max = 0;
    (existing || []).forEach(function (x) { if (x.id > max) max = x.id; });
    return max + 1;
  }

  // ---- /api/screen ---------------------------------------------------------
  function doScreen(params) {
    var f = {};
    ["min_pe","max_pe","min_pb","max_pb","min_ps","max_ps","min_roe","max_roe",
     "min_roa","min_roce","min_mcap","max_mcap","min_div","min_net_margin",
     "max_de","min_current_ratio","min_rev_growth","min_earn_growth",
     "max_ev_ebitda","min_fcf_yield","min_graham_mos",
     "min_opm","max_peg","min_promoter","min_int_cov",
     "min_gross_margin","min_ebitda_margin",
     "max_price_to_fcf","max_ev_revenue","min_quick_ratio","max_net_debt_ebitda","min_earn_q_growth"].forEach(function (k) {
      f[k] = numOrNull(params.get(k));
    });
    var sector   = params.get("sector") || "";
    var aboveSma = params.get("above_sma200") || "";
    var limit    = params.get("limit"); limit = (limit === null) ? 500 : parseInt(limit, 10);
    var sortBy   = params.get("sort_by") || "market_cap_cr";
    var sortDir  = params.get("sort_dir") || "desc";

    function chk(d, key, mn, mx) {
      var v = d[key];
      if (mn !== null && (v === null || v === undefined || v < mn)) return false;
      if (mx !== null && (v === null || v === undefined || v > mx)) return false;
      return true;
    }

    var all = BUNDLE.stocks, out = [];
    for (var i = 0; i < all.length; i++) {
      var d = all[i];
      if (!d || d.error) continue;
      if (!chk(d, "pe_ratio",        f.min_pe,            f.max_pe)) continue;
      if (!chk(d, "pb_ratio",        f.min_pb,            f.max_pb)) continue;
      if (!chk(d, "ps_ratio",        f.min_ps,            f.max_ps)) continue;
      if (!chk(d, "roe",             f.min_roe,           f.max_roe)) continue;
      if (!chk(d, "roa",             f.min_roa,           null)) continue;
      if (!chk(d, "roce",            f.min_roce,          null)) continue;
      if (!chk(d, "market_cap_cr",   f.min_mcap,          f.max_mcap)) continue;
      if (!chk(d, "dividend_yield",  f.min_div,           null)) continue;
      if (!chk(d, "net_margin",      f.min_net_margin,    null)) continue;
      // debt_to_equity is stored as a PERCENT (e.g. 36.65 = 0.37x), but the UI input
      // and presets express the threshold as a ratio (0.3, 0.5, 1) — so scale the
      // threshold ×100 to compare on the same scale. Without this the Low Debt /
      // Compounders presets matched almost nothing.
      if (!chk(d, "debt_to_equity",  null,                f.max_de == null ? null : f.max_de * 100)) continue;
      if (!chk(d, "current_ratio",   f.min_current_ratio, null)) continue;
      if (!chk(d, "revenue_growth",  f.min_rev_growth,    null)) continue;
      if (!chk(d, "earnings_growth", f.min_earn_growth,   null)) continue;
      if (!chk(d, "ev_ebitda",       null,                f.max_ev_ebitda)) continue;
      if (!chk(d, "fcf_yield",       f.min_fcf_yield,     null)) continue;
      if (!chk(d, "graham_mos",      f.min_graham_mos,    null)) continue;
      if (!chk(d, "operating_margin",f.min_opm,           null)) continue;
      if (!chk(d, "peg_ratio",       null,                f.max_peg)) continue;
      if (!chk(d, "promoter_holding",f.min_promoter,      null)) continue;
      if (!chk(d, "interest_coverage",f.min_int_cov,      null)) continue;
      if (!chk(d, "gross_margin",    f.min_gross_margin,  null)) continue;
      if (!chk(d, "ebitda_margin",   f.min_ebitda_margin, null)) continue;
      if (!chk(d, "price_to_fcf",    null,                f.max_price_to_fcf)) continue;
      if (!chk(d, "ev_revenue",      null,                f.max_ev_revenue)) continue;
      if (!chk(d, "quick_ratio",     f.min_quick_ratio,   null)) continue;
      if (!chk(d, "net_debt_ebitda", null,                f.max_net_debt_ebitda)) continue;
      if (!chk(d, "earnings_q_growth",f.min_earn_q_growth, null)) continue;
      // v1.4.7: "at most" on P/B or EV/EBITDA asks for cheap companies. One that owes more than it owns (P/B below 0), or that
      // lost money at the EBITDA line, isn't cheap, and passed because its figure is below any ceiling. A company holding more
      // cash than it is worth (EV below 0 on a profit) stays.
      if (f.max_pb !== null && !(d.pb_ratio > 0)) continue;
      if (f.max_ev_ebitda !== null && d.ev_ebitda < 0 && !(d.ev_revenue < 0)) continue;
      if (aboveSma === "true" && !d.above_sma200) continue;
      if (sector && String(d.sector || "").toLowerCase() !== sector.toLowerCase()) continue;
      out.push(d);
    }
    out.sort(function (a, b) {
      var av = a[sortBy], bv = b[sortBy];
      // V44.6 — a stock with no figure goes last whichever way the list runs. It used to read
      // as 0, so "Low to High" opened on stocks with no figure at all.
      var an = (av === null || av === undefined), bn = (bv === null || bv === undefined);
      if (an || bn) return an === bn ? 0 : (an ? 1 : -1);
      return sortDir === "desc" ? (bv - av) : (av - bv);
    });
    var results = (limit > 0) ? out.slice(0, limit) : out;
    return { count: out.length, results: results, cached_total: all.length };
  }

  // ---- router --------------------------------------------------------------
  function handle(pathname, params, method, body) {
    var m = pathname.match(/\/api\/(.*)$/);
    if (!m) return null;
    var route = m[1];

    if (route === "health")
      return jsonResp({ status: "ok", static: true, universe: BUNDLE.count,
                        generated_at: BUNDLE.generated_at, data_through: BUNDLE.data_through });
    if (route === "sectors")  return jsonResp(BUNDLE.sectors);
    if (route === "universe")  return jsonResp(BUNDLE.stocks.map(function (d) { return d.symbol; }));
    if (route === "screen")    return jsonResp(doScreen(params));

    if (route === "search") {
      var q = (params.get("q") || "").toUpperCase().trim();
      if (q.length < 1) return jsonResp([]);
      var res = BUNDLE.stocks
        .filter(function (d) { return d.symbol.indexOf(q) !== -1; })
        .slice(0, 20)
        .map(function (d) { return { symbol: d.symbol, name: d.name || d.symbol, sector: d.sector || "", current_price: d.current_price }; });
      return jsonResp(res);
    }

    var cm = route.match(/^company\/(.+)$/);
    if (cm) {
      var sym = decodeURIComponent(cm[1]).toUpperCase();
      var d0 = BY_SYM[sym];
      if (!d0) return jsonResp({ error: "not found", symbol: sym }, 404);
      var copy = {};
      for (var k in d0) copy[k] = d0[k];
      copy.price_history = [];     // not bundled in the static snapshot
      copy.financials = {};        // not bundled in the static snapshot
      copy.static_snapshot = true;
      return jsonResp(copy);
    }

    if (route === "bulk-fetch")
      return jsonResp({ success: [], failed: [], total: 0, static: true });

    // ---- watchlist ----
    if (route === "watchlist" && method === "GET") {
      var wl = readStore(WL_KEY).map(function (it) {
        var s = BY_SYM[it.symbol] || {};
        return Object.assign({}, it, {
          name: it.name || s.name || it.symbol,
          current_price: s.current_price, day_change: s.day_change,
          sector: s.sector, market_cap: s.market_cap, market_cap_cr: s.market_cap_cr,
          pe_ratio: s.pe_ratio, roe: s.roe
        });
      });
      return jsonResp(wl);
    }
    if (route === "watchlist" && method === "POST") {
      var sym2 = (body.symbol || "").toUpperCase();
      if (!sym2) return jsonResp({ error: "symbol required" }, 400);
      var list = readStore(WL_KEY);
      if (list.some(function (x) { return x.symbol === sym2; }))
        return jsonResp({ error: "Already in watchlist" }, 409);
      var s2 = BY_SYM[sym2] || {};
      list.unshift({ id: newId(list), symbol: sym2, name: s2.name || sym2,
                     notes: body.notes || "", added_at: new Date().toISOString() });
      writeStore(WL_KEY, list);
      return jsonResp({ success: true, symbol: sym2, name: s2.name || sym2 });
    }
    var wdel = route.match(/^watchlist\/(\d+)$/);
    if (wdel && method === "DELETE") {
      var id = parseInt(wdel[1], 10);
      writeStore(WL_KEY, readStore(WL_KEY).filter(function (x) { return x.id !== id; }));
      return jsonResp({ success: true });
    }

    // ---- portfolio ----
    if (route === "portfolio" && method === "GET") {
      var pf = readStore(PF_KEY).map(function (it) {
        var s = BY_SYM[it.symbol] || {};
        var cp = s.current_price;
        var row = Object.assign({}, it, { current_price: cp, name: it.name || s.name || it.symbol });
        if (cp != null && it.buy_price) {
          row.pnl = (cp - it.buy_price) * it.quantity;
          row.pnl_pct = (cp - it.buy_price) / it.buy_price * 100;
          row.current_value = cp * it.quantity;
        }
        return row;
      });
      return jsonResp(pf);
    }
    if (route === "portfolio" && method === "POST") {
      var sym3 = (body.symbol || "").toUpperCase();
      if (!sym3 || !body.quantity || !body.buy_price)
        return jsonResp({ error: "symbol, quantity, buy_price required" }, 400);
      var plist = readStore(PF_KEY);
      var s3 = BY_SYM[sym3] || {};
      plist.unshift({ id: newId(plist), symbol: sym3, name: s3.name || sym3,
                      quantity: +body.quantity, buy_price: +body.buy_price,
                      buy_date: body.buy_date || "", notes: body.notes || "" });
      writeStore(PF_KEY, plist);
      return jsonResp({ success: true });
    }
    var pdel = route.match(/^portfolio\/(\d+)$/);
    if (pdel && method === "DELETE") {
      var id2 = parseInt(pdel[1], 10);
      writeStore(PF_KEY, readStore(PF_KEY).filter(function (x) { return x.id !== id2; }));
      return jsonResp({ success: true });
    }

    return jsonResp({ error: "unknown route", route: route }, 404);
  }

  // ---- fetch override ------------------------------------------------------
  window.fetch = function (input, init) {
    var u = getURL(input);
    if (!u || u.pathname.indexOf("/api/") === -1) {
      return origFetch ? origFetch(input, init) : Promise.reject(new Error("fetch unavailable"));
    }
    init = init || {};
    var method = (init.method || (typeof input !== "string" && input && input.method) || "GET").toUpperCase();
    var body = {};
    if (init.body) { try { body = JSON.parse(init.body); } catch (e) { body = {}; } }
    return (needsFull(u.pathname, u.searchParams) ? loadFull() : loadBundle()).then(function () {
      var resp = handle(u.pathname, u.searchParams, method, body);
      return resp || jsonResp({ error: "unhandled" }, 500);
    }).catch(function (e) {
      return jsonResp({ error: String((e && e.message) || e) }, 500);
    });
  };
})();
