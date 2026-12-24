#!/usr/bin/env python3
"""
export_static.py
================
Exports the screener SQLite cache (screener.db) into a single static JSON
bundle consumed by the always-live, server-less screener at
docs/screener/ (mindforgecapital.com/screener).

The static screener loads this one file and does all filtering / sorting /
search / company lookups client-side — no Flask, no local PC required.

Usage
-----
    python3 export_static.py

Output
------
    ../docs/screener/stocks.json   (single bundle: {generated_at, count, sectors, stocks:[...]})

Refresh workflow
----------------
    1. (optional) run the Flask server once and click "Fetch / Refresh Data"
       to repopulate screener.db from Yahoo Finance, OR run a bulk fetch.
    2. python3 export_static.py
    3. commit docs/screener/stocks.json and push  ->  GitHub Pages serves the
       refreshed snapshot.
"""

import sqlite3, json, os, math
from datetime import datetime, timedelta, timezone
from urllib.parse import quote

HERE      = os.path.dirname(os.path.abspath(__file__))
DB_PATH   = os.path.join(HERE, "data", "screener.db")
OUT_DIR   = os.path.normpath(os.path.join(HERE, "..", "docs", "screener"))
OUT_PATH  = os.path.join(OUT_DIR, "stocks.json")


def sanitize(obj):
    """Recursively convert non-finite floats (NaN / Infinity) to None.
    Python's json module emits the literals NaN/Infinity, which are INVALID
    JSON and make browser JSON.parse() reject the whole file."""
    if isinstance(obj, float):
        return None if (math.isnan(obj) or math.isinf(obj)) else obj
    if isinstance(obj, dict):
        return {k: sanitize(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [sanitize(v) for v in obj]
    return obj


# ─────────────────────────────────────────────────────────────────────────────
# V25.7 — STOCK DIRECTORY
#
# The problem this solves: the ~4,250 per-stock URLs had no crawlable inbound
# link anywhere on the site. The only <a href="company.html?symbol=..."> on
# either lister lives INSIDE a JS template literal, rendered into a paginated
# table after a multi-MB fetch. So every company page was sitemap-only: Google
# would crawl it, but no internal link meant no internal PageRank reaching it,
# which is why deep pages with real content still rank like orphans.
#
# These pages fix that with plain <a> tags in the served HTML — a hub at
# /screener/stocks/ linking 27 letter pages, each linking its companies. Both
# per-stock surfaces (the research report and the Integrity scorecard) get a
# link, so equity flows to both. Generated here rather than hand-written so a
# newly listed company appears in the directory on the next data refresh
# instead of whenever someone remembers to edit 27 files.
# ─────────────────────────────────────────────────────────────────────────────

BUCKETS = ["0-9"] + [chr(c) for c in range(ord("A"), ord("Z") + 1)]


def _shown(b: str) -> str:
    """A bucket's name as it is printed: a range takes an en dash; the file name keeps its hyphen."""
    return b.replace("-", "\u2013")


def _bucket_of(sym: str) -> str:
    """First character of the ticker, folded into one of the 27 buckets."""
    c = (sym or "").strip().upper()[:1]
    return c if "A" <= c <= "Z" else "0-9"


def _esc(s) -> str:
    """Escape for HTML text/attribute context."""
    return (str(s if s is not None else "")
            .replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
            .replace('"', "&quot;"))


def _cr(v) -> str:
    """Market cap in crore → a short Indian-format label."""
    if not isinstance(v, (int, float)) or v <= 0:
        return ""
    if v >= 100000:
        return f"₹{v/100000:.2f}L Cr"
    if v >= 1000:
        return f"₹{v/1000:.2f}K Cr"
    return f"₹{v:,.0f} Cr"


def _px(v) -> str:
    """Last traded price → a compact rupee label. Sub-₹100 names (a large slice
    of the small-cap tail) keep two decimals; above that the paise are noise in
    a directory column."""
    if not isinstance(v, (int, float)) or v <= 0:
        return ""
    return f"₹{v:,.2f}" if v < 100 else f"₹{v:,.0f}"


def _chg(v):
    """Day change % → (label, direction-class). Direction drives the ink, so a
    flat/unknown day must NOT borrow the up colour: it gets its own muted class."""
    if not isinstance(v, (int, float)):
        return "", ""
    if v > 0.049:
        return f"+{v:.2f}%", "up"
    if v < -0.049:
        return f"−{-v:.2f}%", "dn"   # v1.3.9: a true minus, as wide as the plus above it
    # v1.3.9: a flat day still shows its own number (the Scanner and the Integrity Score do); it read "0.00%" for −0.04%
    return (f"{'+' if v > 0 else '−'}{abs(v):.2f}%" if round(abs(v), 2) else "0.00%"), "fl"


# ── V33.1 — THE STYLESHEET TOKEN IS NO LONGER A LITERAL IN THIS FILE ─────────
# These 28 pages carried `mfc-finish.css?v=NNNN` as a hardcoded string. That is
# the same file the other 21 hand-maintained pages link, and every release that
# touches it bumps the token on those 21 — so each release this generator was
# one refresh away from silently reverting the 28 back to the previous token.
# It has now happened at least three times:
#   V29.2  pinned at 2850 while the site was on 2910 — the 44px hamburger fix
#          never reached the pages Google actually lands on, for weeks
#   V31.4  reverted mid-session by the scheduled refresh
#   V33.1  found live: the site was on 3300, these 28 were back on 3120, so the
#          release's reduced-motion blanket and touch-target block were absent
#          from every stock-directory page
# Editing the literal fixes the symptom for exactly one release. Reading the
# token from a hand-maintained page makes drift impossible: whatever the rest of
# the site asks for, these pages ask for too. The literal below is only a
# fallback for the case where index.html cannot be read at all.
#
# V33.7: mfc-chrome.js had exactly the same literal, and it bit the same way —
# the 28 pages were bumped by hand this release while line 300 still said
# `?v=7`, so the next refresh would have reverted them. Reading BOTH tokens from
# index.html is the same fix applied to the second asset, so the helper below is
# now generic rather than mfc-finish-specific.
# (mfc-dir.css deliberately keeps its literal: index.html does not link it, and
# this generator is the ONLY writer of the 28 pages that do, so there is no
# second maintainer for it to drift away from.)
# V34.1 — READING FROM index.html CANNOT WORK FOR AN ASSET index.html DOES NOT
# LINK. The V33.7 fix above closed the drift for mfc-finish.css, which index.html
# does link, and left it wide open for mfc-chrome.js, which it does NOT: the page
# only mentions that script in two comments ("This page doesn't load
# mfc-chrome.js, so it registers inline"), the regex found no `?v=`, and every
# generation silently took the hardcoded fallback. Caught in V34.1 by diffing a
# generated page against disk after a bump: disk said 3380, the generator said
# 3370, and the next data refresh would have reverted all 28 pages — the exact
# failure V33.7 set out to end, one asset over.
#
# So read each asset from a page that actually REFERENCES it, trying several in
# order rather than trusting one. The fallbacks stay as a last resort for the
# case where none of the sources can be read at all.
_ASSET_SOURCES = ("index.html", "login.html", "scores/index.html")
_ASSET_FALLBACK = {"mfc-finish.css": "3400", "mfc-chrome.js": "3390", "mfc-offer.js": "4435"}


def _asset_ver(name: str) -> str:
    """The ?v token the rest of the site is currently using for a shared asset.

    Read from a hand-maintained page at generation time so these 28 generated
    pages can never ask for an older build of a shared asset than the 20
    hand-maintained pages do. Several sources are tried in order because no
    single page links every shared asset — index.html does not load
    mfc-chrome.js at all, which is how that one drifted. The fallback is only
    for the case where none of the sources can be read.
    """
    import re as _re
    for src in _ASSET_SOURCES:
        try:
            path = os.path.normpath(os.path.join(HERE, "..", "docs", src))
            with open(path, encoding="utf-8") as fh:
                m = _re.search(_re.escape(name) + r"\?v=(\d+)", fh.read())
            if m:
                return m.group(1)
        except Exception:
            continue
    return _ASSET_FALLBACK.get(name, "1")


# ── V36.6 — COLUMNAR WAS BUILT, MEASURED, AND REJECTED. DO NOT RE-ATTEMPT IT
#    WITHOUT RE-MEASURING THE CPU SIDE. ────────────────────────────────────────
# The plan for this release proposed re-shaping these bundles into one array per
# field — {"fields":[...],"data":{"symbol":[...],...}} — for "a 70% cut in bytes
# AND in parse time". The bytes claim is true. The parse-time claim is exactly
# backwards, and it is the half that decides the question.
#
# Built it, shipped it behind a decoder in both readers, and benchmarked the
# whole path to usable rows on the 2026-09-08 snapshot (2,126 rows, 97 fields):
#
#                       wire (gzip)   raw     JSON.parse   rehydrate   CPU total
#     row-per-object      0.757 MB   4.316 MB   24.8 ms       0 ms       24.8 ms
#     columnar            0.419 MB   1.387 MB   18.7 ms      64.0 ms     82.7 ms
#
# Adding the percentile-pool pass the Integrity Score page pays either way
# (69.8 ms for 30 factors over 2,126 rows), the totals are 94.6 ms against
# 152.5 ms — columnar costs +57.9 ms of main-thread CPU, a 61% increase in the
# work done before anything renders, to save 330 KB. On stocks.json the trade is
# the same shape: -477 KB for a comparable penalty.
#
# The reason is simple in hindsight: the row objects both readers need are built
# by C++ inside JSON.parse in the row shape, and by a JavaScript loop doing
# ~206,000 property assignments in the columnar shape. Two rehydrators were
# tried (column-major and row-major) and always-assign vs skip-nulls; all four
# land between 50 and 78 ms. Round-tripping is exact — 203,895 key/value pairs
# compared, 0 differences — so this is purely a performance question, and the
# answer is no.
#
# WHAT IS ACTUALLY WORTH DOING, and is deferred rather than dismissed: the
# per-stock company pages (2,126 of them, the largest surface Google lands
# strangers on) download the full 6.44 MB universe to render ONE row. They need
# that row plus the percentile pools. A precomputed screener/scored/<SYM>.json
# alongside one small pools file takes that page from 6.66 MB to well under
# 100 KB — a 60x cut, not 30% — and it removes the rehydration question instead
# of trading against it. The build already emits per-symbol files under
# screener/fin/ and screener/hist/, so the pattern exists.


def _finish_ver() -> str:
    """Back-compat alias — mfc-finish.css's token."""
    return _asset_ver("mfc-finish.css")


def _dir_page(title, desc, canon, h1, lede, body, crumb, day, extra_ld=None):
    """One directory page. The head mirrors the hand-maintained pages: same CSP,
    same PWA metadata, same FOUC-free theme boot, same nav — so the directory is
    indistinguishable from the rest of the site rather than an SEO annex."""
    ld = {
        "@context": "https://schema.org",
        "@graph": [
            {"@type": "BreadcrumbList", "itemListElement": crumb},
            {"@type": "CollectionPage", "@id": canon, "url": canon, "name": title,
             "description": desc, "inLanguage": "en-IN",
             "isPartOf": {"@type": "WebSite", "name": "MindForge Capital",
                          "url": "https://mindforgecapital.com/"}},
        ],
    }
    if extra_ld:
        ld["@graph"].append(extra_ld)
    return f"""<!DOCTYPE html>
<html lang="en-IN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'self'; object-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self' https://script.google.com https://*.googleusercontent.com; form-action 'self' https://script.google.com; frame-src 'none'; media-src 'none'; worker-src 'self'; manifest-src 'self'; upgrade-insecure-requests">
<meta name="referrer" content="strict-origin-when-cross-origin">
<meta http-equiv="X-Content-Type-Options" content="nosniff">
<meta http-equiv="Cross-Origin-Opener-Policy" content="same-origin">
<!-- V28.7 clickjacking guard: every hand-written page on this site has carried this
     since V11.4, and the 28 pages this generator writes never did. Dropping the
     inert meta frame-ancestors directive is what made that visible: these pages were
     relying on a directive no browser honours, so their framing protection was the
     empty set. Byte-identical to the copy in index.html. -->
<script>/* V11.4 clickjacking guard: refuse cross-origin framing */(function(){{try{{if(window.self===window.top)return;var s=false;try{{s=window.top.location.origin===window.location.origin;}}catch(e){{s=false;}}if(!s){{try{{window.top.location.replace(window.location.href);}}catch(e){{document.documentElement.style.visibility="hidden";}}}}}}catch(e){{}}}})();</script>
<meta name="color-scheme" content="light">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="MindForge Capital">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png">
<link rel="manifest" href="/manifest.json">
<link rel="icon" href="/assets/favicon-32.png" type="image/png">
<title>{_esc(title)}</title>
<meta name="description" content="{_esc(desc)}">
<link rel="canonical" href="{_esc(canon)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="MindForge Capital">
<meta property="og:locale" content="en_IN">
<meta property="og:title" content="{_esc(title)}">
<meta property="og:description" content="{_esc(desc)}">
<meta property="og:url" content="{_esc(canon)}">
<meta property="og:image" content="https://mindforgecapital.com/assets/og-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="MindForge Capital — systematic, factor-based investing for India">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:site" content="@MindForgeCap">
<meta name="twitter:title" content="{_esc(title)}">
<meta name="twitter:description" content="{_esc(desc)}">
<meta name="twitter:image" content="https://mindforgecapital.com/assets/og-card.png">
<meta name="theme-color" content="#1a50d8">
<!-- V29.2: mfc-finish.css was pinned here at ?v=2850 while the other 21 pages had
     moved to 2910, so these 28 pages asked for a SECOND cache entry of the same
     file — and sw.js serves assets cache-first keyed by the exact URL, so anyone
     who had visited a directory page before V29.0 kept being served the copy
     frozen at 2850. The V29.1 fix that pins the hamburger to a 44px tap target
     therefore never reached the one part of the site where it was measured
     smallest. Both stylesheets now move together with the rest of the site.
     (The standing audit greps this tree for the stylesheet-plus-version string
     and expects exactly one distinct value, so this note deliberately does not
     spell that pattern out — 28 copies of it would be 28 false hits.)
     V33.1: the token is no longer written here as a literal. It is read from
     the site's own index.html at generation time, so a refresh can no longer
     revert these pages to a stylesheet the rest of the site has moved past. -->
<link rel="stylesheet" href="/assets/mfc-dir.css?v=3560">
<link rel="stylesheet" href="/assets/mfc-finish.css?v={_finish_ver()}">
<script>getComputedStyle(document.documentElement).opacity</script>
<!-- V29.2: this was the apply-only half of the site's theme script — it READ the
     saved preference but never built the nav toggle, so these 28 pages were the
     only ones on the site with no way to change theme. A visitor who arrived here
     from search (which is how this directory is reached) got whatever they had
     set elsewhere and no control. Now byte-identical to the copy every
     hand-maintained page carries; .mfc-theme-toggle is already styled in
     mfc-finish.css, which is linked above. -->
<script>/* MFC theme (V17.5): FOUC-free apply + injected nav toggle. Default LIGHT; dark is explicit opt-in. Self-contained, no deps. */
(function(){{var D=document,R=D.documentElement;
function get(){{try{{return localStorage.getItem('mfc-theme')==='dark'?'dark':'light';}}catch(e){{return'light';}}}}
function apply(t){{var _d=t==='dark';R.setAttribute('data-theme',_d?'dark':'light');try{{var _m=D.querySelector('meta[name="theme-color"]');if(_m)_m.setAttribute('content',_d?'#080d1a':'#1a50d8');}}catch(e){{}}}}
apply(get());try{{if(/(?:^|;\\s*)mfc_dash_token=[^;]/.test(D.cookie)||localStorage.getItem('mfc_dash_token')){{var _s=D.createElement('style');_s.id='mfc-mem-pre';_s.textContent='#mfc-offer-bar .mfc-offer-inner,nav .nav-cta,#cv-back{{visibility:hidden}}';D.head.appendChild(_s);setTimeout(function(){{if(_s.parentNode)_s.remove();}},2500);}}}}catch(e){{}}
var SUN='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
var MOON='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';
function build(){{if(D.getElementById('mfc-theme-toggle'))return;
var inner=D.querySelector('nav .nav-inner')||D.querySelector('nav');if(!inner)return;
var b=D.createElement('button');b.id='mfc-theme-toggle';b.className='mfc-theme-toggle';b.type='button';
b.setAttribute('aria-label','Toggle dark mode');b.title='Toggle light / dark';
function sync(){{var t=R.getAttribute('data-theme');b.innerHTML=t==='dark'?SUN:MOON;b.setAttribute('aria-pressed',t==='dark'?'true':'false');}}
sync();b.addEventListener('click',function(){{var t=R.getAttribute('data-theme')==='dark'?'light':'dark';try{{R.classList.add('mfc-theming');clearTimeout(R._thmT);R._thmT=setTimeout(function(){{R.classList.remove('mfc-theming');}},560);}}catch(e){{}}apply(t);try{{localStorage.setItem('mfc-theme',t);}}catch(e){{}}sync();}});
var ham=inner.querySelector('.nav-hamburger');if(ham)inner.insertBefore(b,ham);else{{var lk=inner.querySelector('.nav-links');(lk||inner).appendChild(b);}}}}
if(D.readyState==='loading')D.addEventListener('DOMContentLoaded',build);else build();}})();</script>
<script type="application/ld+json">{json.dumps(ld, ensure_ascii=False, separators=(",", ":"))}</script>
<style id="mf-v317-skip">
/* V31.7 — WCAG 2.4.1 (Bypass Blocks). These 28 directory pages put the 9-item
   masthead in front of every listing and had no way past it; the rest of the
   site has shipped this link for many releases. Same rule as the hand-written
   pages carry. Braces are doubled because this template is an f-string. */
.skip-link{{position:absolute;top:-100px;left:16px;background:var(--accent);color:#fff;
  padding:14px 22px;font-size:14px;font-weight:600;text-decoration:none;z-index:1000;
  border-radius:0 0 10px 10px;box-shadow:0 8px 20px -8px rgba(26,80,216,0.55);transition:top .2s ease;}}
.skip-link:focus{{top:0;outline:none;}}
@media (prefers-reduced-motion: reduce){{.skip-link{{transition:none;}}}}
</style>
</head>
<body>
<a href="#main-content" class="skip-link">Skip to main content</a>
<nav>
  <div class="nav-inner">
    <a href="/" class="logo" aria-label="MindForge Capital — Home">
      <img src="/assets/LogoNav.png?v=5e1b77" alt="MindForge Capital" decoding="async" width="44" height="36">
    </a>
    <div class="nav-links" id="primary-nav">
      <a href="/how-it-works/">How it works</a>
      <a href="/strategies.html">Strategies</a>
      <a href="/performance/">Performance</a>
      <details class="nav-group"><summary>Learn</summary><div class="nav-group-menu"><a href="/start/">Start here</a><a href="/learn/">Learn hub</a><a href="/faq/">FAQ &amp; team</a><a href="/methodology/">How a portfolio is built</a><a href="/risk/">Risks</a><a href="/compare/">Compare</a><a href="/fees-and-tax/">Fees and tax</a></div></details>
      <details class="nav-group has-active"><summary>Tools</summary><div class="nav-group-menu"><a href="/factor-report/">Factor Report</a><a href="/fii-dii/">FII/DII activity</a><a href="/screener/" class="active">Stock Scanner</a><a href="/scores/">Integrity Score</a><a href="/calculators/">Calculators</a></div></details>
      <a href="/login.html">Sign In</a>
      <a href="/signup.html" class="nav-cta">Get started</a>
    </div>
    <button class="nav-hamburger" aria-label="Open menu" aria-expanded="false" aria-controls="primary-nav"><span></span><span></span><span></span></button>
  </div>
</nav>
<p id="mf-ribbon" class="mf-ribbon"><span>MindForge publishes a researched stock portfolio every month: about ten minutes on the 1st, in your own broker.</span><a href="/how-it-works/">How it works</a><a href="/learn/#fr-h-learn">The Factor Report by e&#8209;mail</a></p>

<!-- V32.0: these 28 pages carried a skip link to #main-content and no <main>
     landmark, so the keyboard bypass worked and the screen-reader one did not.
     Same id, same position, real landmark. -->
<main class="dir-wrap" id="main-content">
  <nav class="dir-crumb" aria-label="Breadcrumb">
    <a href="/">Home</a> <span aria-hidden="true">›</span>
    <a href="/screener/">Stock Scanner</a> <span aria-hidden="true">›</span>
    {crumb[-1]["name"] if len(crumb) > 2 else "Stock Directory"}
  </nav>
  <header class="dir-head">
    <h1>{_esc(h1)}</h1>
    <p class="dir-lede">{lede}</p>
  </header>
{body}
</main>

<footer class="dir-foot">
  Stock data is sourced from public filings for research and education only — <b>not investment advice</b> or a buy/sell recommendation. <b>Investment in securities market are subject to market risks. Read all the related documents carefully before investing.</b> Registration granted by SEBI, enlistment with BSE and certification from NISM in no way guarantee performance of the intermediary or provide any assurance of returns to investors.<br>
  SEBI-Registered Research&nbsp;Analyst&nbsp;· <span style="white-space:nowrap">Reg.&nbsp;No.&nbsp;INH000032179</span>&nbsp;· <span style="white-space:nowrap">BSE&nbsp;Enlistment&nbsp;No.&nbsp;7719</span>&nbsp;· Sagar&nbsp;Shekhawath&nbsp;· <a href="/disclosures.html">Disclosures &amp; Investor&nbsp;Charter</a><br><span class="mfc-ra-addr" style="display:inline-block;margin-top:6px;">Address: IIIrd Floor, Shri Building, Sairam Nagar Colony, Karmanghat, Hyderabad-500079&nbsp;· Phone:&nbsp;<a href="tel:+917601032082" style="color:inherit;">+91-7601032082</a></span><br>
  <span style="color:var(--text3)">Directory regenerated {day}.</span>
</footer>

<script>document.documentElement.classList.add('mfc-offer-off')</script>
<script src="/assets/mfc-offer.js?v={_asset_ver('mfc-offer.js')}" defer></script>
<script defer src="/assets/mfc-chrome.js?v={_asset_ver('mfc-chrome.js')}"></script>
</body>
</html>
"""


def write_directory(stocks, out_dir, day):
    """Write /screener/stocks/index.html + the 27 per-letter pages.
    Returns the list of canonical URLs written, for the sitemap."""
    dir_out = os.path.join(out_dir, "stocks")
    os.makedirs(dir_out, exist_ok=True)

    listed = [s for s in stocks if s.get("symbol")]
    groups = {b: [] for b in BUCKETS}
    for s in listed:
        groups[_bucket_of(s["symbol"])].append(s)
    for b in groups:
        groups[b].sort(key=lambda s: (s.get("name") or s["symbol"]).upper())

    def az_rail(here=None):
        out = ['<nav class="dir-az" aria-label="Browse stocks by first letter">']
        for b in BUCKETS:
            n = len(groups[b])
            if not n:
                out.append(f'<span aria-disabled="true" title="No listings">{_shown(b)}</span>')
            elif b == here:
                out.append(f'<a class="here" href="{b.lower()}.html" aria-current="page">{_shown(b)}</a>')
            else:
                # Hub and letter pages share a directory, so the relative href is the same for both.
                out.append(f'<a href="{b.lower()}.html" title="{n} companies starting with {_shown(b)}">{_shown(b)}</a>')
        out.append("</nav>")
        return "\n".join(out)

    def card(s):
        sym = _esc(s["symbol"])
        nm = _esc(s.get("name") or s["symbol"])
        sec = _esc(s.get("sector") or "")
        mc = _cr(s.get("market_cap_cr"))
        bits = [f'<span class="sym">{sym}</span>']
        if sec and sec != "N/A":
            bits.append(f'<span class="dot">·</span><span class="sec">{sec}</span>')
        if mc:
            # .mc-d is the desktop copy; below 480px CSS hides it and reveals the
            # .mc-p copy inside the price column instead — see mfc-dir.css.
            bits.append(f'<span class="dot mc-d">·</span><span class="mc mc-d">{mc}</span>')
        # V28.0: .nm and .sec are ellipsis-clipped ("Cholamandalam Investment and
        # Finance Company Limited" needs 394px in a 313px box on a phone;
        # "Communication Services" 135px in 73px on desktop) and nothing on the
        # card carried the full strings, so a clipped name was unrecoverable.
        # One title on the anchor makes every field readable again.
        # V29.2: every letter page's own <meta description> has promised
        # "Share price, sector, market cap" since V25.7, and the card rendered
        # only the last two — the one field a visitor arriving from that search
        # result came for was the one field missing. current_price is 99%
        # populated and day_change 98%, so the promise is now kept. The pair
        # also gives a 215-row directory the only vertical rhythm it has: a
        # right-hand column of prices with the day's direction in the ink.
        px = _px(s.get("current_price"))
        chg, dirn = _chg(s.get("day_change"))
        raw_sec = s.get("sector") or ""
        meta_txt = " · ".join(
            [str(s["symbol"])]
            + ([raw_sec] if raw_sec and raw_sec != "N/A" else [])
            + ([mc] if mc else []))
        # The price belongs in the tooltip too — .nm and .sec are ellipsis-clipped
        # and below 480px there is no hover, so the title is the only full record.
        tip = _esc(f"{s.get('name') or s['symbol']} · {meta_txt}"
                   + (f" · {px}" if px else "")
                   + (f" ({chg} today)" if chg else ""))
        pxblock = ""
        if px:
            # aria-hidden on the arrow: it is redundant with the signed number
            # a screen reader already reads out, and "▲ +1.20%" announces as
            # "up pointing triangle plus one point two zero percent".
            arrow = {"up": "▲", "dn": "▼"}.get(dirn, "")
            pxblock = (f'<span class="di-px"><b class="pv">{px}</b>'
                       + (f'<i class="ch {dirn}">'
                          + (f'<span class="arw" aria-hidden="true">{arrow}</span>' if arrow else "")
                          + f'{chg}</i>' if chg else "")
                       + (f'<span class="mc-p">{mc}</span>' if mc else "")
                       + "</span>")
        return (f'<a class="dir-item" href="/scores/company.html?symbol={sym}" title="{tip}">'
                f'<span class="di-main"><span class="nm">{nm}</span>'
                f'<span class="mt">{"".join(bits)}</span></span>'
                f'{pxblock}</a>')

    written = []
    total = len(listed)

    # ── Hub ──────────────────────────────────────────────────────────────────
    top = sorted([s for s in listed if isinstance(s.get("market_cap_cr"), (int, float))],
                 key=lambda s: -s["market_cap_cr"])[:60]
    hub_body = [
        az_rail(),
        '<section class="dir-sec">',
        f'<h2>India\'s largest listed companies <span class="n">{len(top)} by market capitalisation</span></h2>',
        '<div class="dir-grid">',
        *[card(s) for s in top],
        "</div></section>",
        '<section class="dir-sec"><h2>Every letter</h2><div class="dir-cards">',
    ]
    for b in BUCKETS:
        n = len(groups[b])
        if not n:
            continue
        first = ", ".join(_esc((s.get("name") or s["symbol"])) for s in groups[b][:3])
        hub_body.append(
            f'<a class="dir-card" href="{b.lower()}.html"><h3>{_shown(b)} — {n} companies</h3>'
            f'<p>{first}{" and more" if n > 3 else ""}</p></a>')
    hub_body.append("</div></section>")

    hub_canon = "https://mindforgecapital.com/screener/stocks/"
    # Title and description are both kept inside what Google actually renders
    # (~60 chars / ~155 chars); the long forms were being truncated mid-phrase.
    hub_desc = (f"Browse all {total:,} NSE-listed companies A to Z. Every stock links to a full "
                "research report — valuation, profitability, growth and an Integrity Score.")
    written.append(hub_canon)
    with open(os.path.join(dir_out, "index.html"), "w", encoding="utf-8") as f:
        f.write(_dir_page(
            title=f"All NSE Stocks A–Z — {total:,} Listed Companies | MindForge",
            desc=hub_desc, canon=hub_canon,
            h1="Every NSE-listed company, A to Z",
            lede=(f"A complete directory of the {total:,} companies listed on India's National Stock "
                  "Exchange. Each one links to a full research report — price, valuation, "
                  "profitability, growth, balance-sheet health and a 0\u2060–\u2060100 "
                  '<a href="/scores/">Integrity Score</a> — rebuilt daily from public filings. '
                  'Prefer to filter rather than browse? Use the '
                  '<a href="/screener/">Stock Scanner</a>.'),
            body="\n".join(hub_body),
            crumb=[
                {"@type": "ListItem", "position": 1, "name": "Home",
                 "item": "https://mindforgecapital.com/"},
                {"@type": "ListItem", "position": 2, "name": "Stock Scanner",
                 "item": "https://mindforgecapital.com/screener/"},
                {"@type": "ListItem", "position": 3, "name": "Stock Directory",
                 "item": hub_canon},
            ],
            day=day,
        ))

    # ── Letter pages ─────────────────────────────────────────────────────────
    for b in BUCKETS:
        rows = groups[b]
        if not rows:
            continue
        canon = f"https://mindforgecapital.com/screener/stocks/{b.lower()}.html"
        label = "a digit" if b == "0-9" else f"the letter {b}"
        body = [
            az_rail(here=b),
            '<section class="dir-sec">',
            f'<h2>{len(rows)} companies</h2>',
            '<div class="dir-grid">',
            *[card(s) for s in rows],
            "</div></section>",
        ]
        written.append(canon)
        with open(os.path.join(dir_out, f"{b.lower()}.html"), "w", encoding="utf-8") as f:
            f.write(_dir_page(
                title=f"NSE Stocks Starting With {_shown(b)} — {len(rows)} Companies | MindForge Capital",
                desc=(f"All {len(rows)} NSE-listed companies whose ticker starts with {_shown(b)}. "
                      "Share price, sector, market cap and a full research report for each, "
                      "refreshed daily."),
                canon=canon,
                h1=f"NSE stocks starting with {_shown(b)}",
                lede=(f"{len(rows)} companies listed on the National Stock Exchange of India with a "
                      f"ticker beginning with {label}. Every name links to its research report — "
                      "valuation, profitability, growth, balance sheet and Integrity Score. "
                      'Back to the <a href="./">full directory</a>.'),
                body="\n".join(body),
                crumb=[
                    {"@type": "ListItem", "position": 1, "name": "Home",
                     "item": "https://mindforgecapital.com/"},
                    {"@type": "ListItem", "position": 2, "name": "Stock Directory",
                     "item": "https://mindforgecapital.com/screener/stocks/"},
                    {"@type": "ListItem", "position": 3, "name": f"Stocks starting with {_shown(b)}",
                     "item": canon},
                ],
                day=day,
                extra_ld={
                    "@type": "ItemList", "name": f"NSE stocks starting with {_shown(b)}",
                    "numberOfItems": len(rows),
                    "itemListElement": [
                        {"@type": "ListItem", "position": i + 1,
                         "name": s.get("name") or s["symbol"],
                         "url": "https://mindforgecapital.com/scores/company.html?symbol="
                                + quote(str(s["symbol"]))}
                        for i, s in enumerate(rows[:100])
                    ],
                },
            ))

    return written


# ── V36.6 — THE REDUCED UNIVERSE FOR THE PER-STOCK PAGES ──────────────────────
# V44.3 — stocks-universe.json itself is retired; these fields are now what each stock's own
# co/<SYM>.json carries. See _write_company_files() below. The history stays because it
# explains which fields a company page reads and why.
# docs/scores/company.html loaded the FULL 6.5 MB stocks.json — 1.64 MB over the
# wire — and it did so for exactly TWO fields: `description` and `website`, the
# only two the lite bundle drops. Everything else it needs is the 39 fields its
# seven universe-backed renderers (fillCap, renderScale, renderPeers,
# renderSectorContext, renderImplied, renderMarketPct, renderReRate) and the
# scorer actually read, out of 96 in the row.
#
# Those 2,126 pages are the largest surface Google lands strangers on and the
# slowest on the site. Measured on the 2026-09-09 snapshot:
#
#                                     raw        gzipped
#     stocks.json (before)          6.510 MB     1.644 MB
#     stocks-universe.json          1.780 MB     0.348 MB
#     prose/<SYM>.json                4.2 KB       2.0 KB
#     ------------------------------------------------------
#     after                         1.784 MB     0.350 MB   -79% wire, -73% parse
#
# This is strictly better than the columnar reshape rejected above, and for the
# opposite reason: it removes data the page never reads instead of re-encoding
# data it does, so BOTH bytes and parse time fall and there is no rehydration
# cost. The row shape is unchanged, so none of the seven renderers change.
#
# V37.8 — THE AUDIT COVERED SEVEN RENDERERS AND MISSED TEN. "seven
# universe-backed renderers" above names the functions inside the SHARED
# assets/mfc-company.js. company.html's OWN inline script has ten more —
# render, renderHero, renderScorecard, renderKPIs, renderPriceTrend,
# renderOverview, renderRatios, renderShareholding, renderAbout,
# renderHistTrend — and between them they read 40 more fields the reduced
# bundle never carried: day_change (the hero's price-change arrow, so it
# always showed "—"), the whole Financials card (market_cap, revenue,
# net_profit, ebitda, enterprise_value, net_debt, gross_profit,
# free_cashflow, operating_cf, total_cash, total_debt, book_value,
# cash_per_share, working_capital_cr, revenue_per_share and their _margin
# siblings), most of Ratios (quick_ratio, peg_ratio, price_to_fcf, ps_ratio,
# ev_revenue, beta, dividend_rate, eps_forward, pe_forward, payout_ratio,
# payable_days), Shareholding (institutional_holding, promoter_holding), the
# SMA-crossover flags (above_sma50, above_sma200), the 52-week range
# (52w_high, 52w_low, 52w_from_low_pct), and the per-listing provenance trio
# (country, currency, exchange). Confirmed on the live page before this fix:
# "Market Cap—", "Net Profit—", "EBITDA—", "Quick Ratio—", "52W High—" —
# silently blank on all 2,126 pages, in production, since V36.6 shipped.
# None of the 40 are near-zero-coverage placeholders (checked against the
# 2026-09-15 snapshot: the lowest is peg_ratio at 3.8%, which is intrinsically
# sparse — most companies have no positive growth rate to divide by — and the
# rest run 50-100%), and none collide with the fields V31.5's memory calls out
# as genuinely dead. Adding them restores parity with what the FULL bundle
# always served this page; nothing in the rendering code changes.
#
# THE RE-DERIVATION ITSELF HAS A BLIND SPOT: `grep -oP "D\.\w+"` finds every
# DOT-notation read (`D.beta`) but not BRACKET notation (`D["52w_high"]`) —
# needed here because a field name starting with a digit cannot follow a dot.
# The first pass at this widening (still this release) caught 37 fields this
# way and missed exactly the three spelled with brackets; re-derive with BOTH
# patterns (`D\.\w+` and `D\["[\w]+"\]`) or the same gap reopens silently.
#
# THE FACTOR KEYS ARE READ OUT OF scores-engine.js RATHER THAN LISTED HERE.
# Adding a factor to that file must widen this bundle or the new factor silently
# scores null for every stock on the company page while working fine on the list
# page — a two-surfaces-disagree bug of exactly the kind this codebase keeps
# finding. Same principle as _asset_ver(): read it from the source of truth.
_ENGINE_JS = os.path.join(HERE, "..", "docs", "scores", "scores-engine.js")

# Fields the company-page renderers read from the universe array, which are
# NOT factor keys. Derived by walking each function body across BOTH
# assets/mfc-company.js and company.html's own inline script (V37.8 widened
# this from the original seven-renderer sweep) — re-derive if a renderer
# starts reading something new.
_COMPANY_FIELDS = (
    "symbol", "name", "sector", "industry", "market_cap_cr",
    "enterprise_value_cr", "revenue_cr", "net_profit_cr", "current_price",
    "shares_outstanding", "float_pct", "employees", "eps", "pe_ratio",
    "pb_ratio", "sma_50", "sma_200", "52w_from_high_pct",
    # V37.8 — read via bracket notation (D["52w_high"]) since the key starts
    # with a digit, which is why the original grep-based re-derivation of this
    # list (and this same session's first pass at widening it) missed all
    # three: 52W High/Low on the Shareholding "Market Position" card and the
    # Ratios card both showed "—" until these were added.
    "52w_high", "52w_low", "52w_from_low_pct",
    # V36.7 — provenance: set only for a listing whose statements are reported
    # in a different currency from its quote (INFY, HCLTECH). The company page
    # says so rather than printing a translated figure silently.
    "financial_currency",
    # V37.8 — the hero's day-over-day price change.
    "day_change",
    # V37.8 — the Financials card (absolute-rupee figures, distinct from the
    # already-included _cr crore figures other cards use) and its margins.
    "market_cap", "revenue", "net_profit", "ebitda", "enterprise_value",
    "net_debt", "gross_profit", "free_cashflow", "operating_cf",
    "total_cash", "total_debt", "book_value", "cash_per_share",
    "working_capital_cr", "revenue_per_share", "opcf_margin",
    "ebitda_margin", "gross_margin",
    # V37.8 — the Ratios card.
    "quick_ratio", "peg_ratio", "price_to_fcf", "ps_ratio", "ev_revenue",
    "beta", "beta_months", "dividend_rate", "eps_forward", "pe_forward", "payout_ratio",
    "payable_days",
    # V37.8 — Shareholding.
    "institutional_holding", "promoter_holding",
    # V37.8 — the SMA-crossover flags (price vs its 50/200-day average).
    "above_sma50", "above_sma200",
    # V37.8 — per-listing provenance (always India/INR/NSE on this screener,
    # but the page states it rather than assuming it).
    "country", "currency", "exchange",
)

# The two the LITE bundle drops and the detail page exists to show.
_PROSE_FIELDS = ("description", "website")


def _engine_factor_keys() -> set:
    """Every `key: "..."` in scores-engine.js — the factors it percentile-ranks."""
    try:
        with open(_ENGINE_JS, encoding="utf-8") as fh:
            js = fh.read()
        import re as _re2   # module-level `re` is not imported here; _asset_ver
                            # also imports it locally, so follow that pattern
        keys = set(_re2.findall(r'key:\s*"([A-Za-z0-9_]+)"', js))
        if keys:
            return keys
    except Exception as exc:
        print(f"  !! could not read factor keys from scores-engine.js ({exc})")
    return set()


# Factor keys scores-engine.js DERIVES at score time rather than reading from
# the snapshot (price vs its 50/200-day averages). They have no column behind
# them by design, so they must not be reported as missing — a warning that fires
# on every run is a warning nobody reads.
_ENGINE_DERIVED = ("_p2s50", "_p2s200")


def _universe_fields(rows: list) -> list:
    """The field set the reduced universe must carry, in row order."""
    want = (set(_COMPANY_FIELDS) | _engine_factor_keys()) - set(_ENGINE_DERIVED)
    # V36.7 — scan EVERY row, not a sample. This read rows[:200] and dropped
    # `financial_currency` from the bundle because only 2 of 2,126 rows carry
    # it: the field is set only for a listing whose statements are reported in
    # a foreign currency, and the rest of the snapshot came from a cache
    # populated before the field existed. A sample cannot see a rare field, and
    # rare is exactly when provenance matters. 2,126 key-set unions is free.
    present = set()
    for r in rows:
        present |= set(r.keys())
    missing = sorted(w for w in want if w not in present)
    if missing:
        # Loud, not silent: a factor key with no column behind it scores null
        # for the whole universe and the page shows a dash with no explanation.
        print(f"  !! reduced universe: {len(missing)} requested field(s) are not "
              f"in the snapshot and will be absent: {', '.join(missing)}")
    order = [k for k in rows[0].keys() if k in want] if rows else []
    for k in sorted(want):
        if k not in order and k in present:
            order.append(k)
    return order


# ── V44.3 — THE SCORES ARE WORKED OUT HERE, NOT IN EVERY VISITOR'S BROWSER ─────────
# Every score is a percentile against the whole market, so the Integrity Score list and all
# 2,120 company pages downloaded the whole market (0.77-0.92 MB gzipped) to show one number:
# 7.9 s to a score on a phone on slow 4G. The market's percentiles only change once a day,
# so the export now does that work once and publishes two kinds of file:
#
#   stocks-first.json   every stock, only the columns the Scanner's first table draws.
#                       (Every numeric column costs about the same 8-10 KB gzipped, so this
#                       one is kept to exactly what that table needs: 106 KB.)
#   scores-first.json   every stock with its scores, and the columns the Integrity Score list
#                       and the "peers" sections of the company pages read: about 210 KB.
#   co/<SYM>.json       one stock in full, plus its factor scores, for its company page and
#                       for the scorecard that opens on the list: about 1.4 KB.
#
# stocks-universe.json is gone: it existed only for the company pages. The browser's own
# engine still exists as the fallback when either file cannot be read, and it remains the
# definition: runner/verify_published_numbers.py runs it in headless Chrome and fails the
# publish if a single score here differs. So a change to the formulas in scores-engine.js
# must be mirrored in _score_universe() below, and that check is what says so.
#
# The factor table itself (keys, directions, guards, minimum counts) is READ FROM
# scores-engine.js, same principle as _engine_factor_keys() above. A factor that computes its
# value with fn() has to be in _ENGINE_FN; one that is not stops this and removes the scored
# files, so the pages fall back to the engine rather than publishing a wrong number.
#
# A NEW COLUMN IN EITHER TABLE BELONGS IN THESE LISTS. A field read from another stock's row and
# missing here renders as a dash. For the Scanner that is only until the full file arrives; it
# reads SCANNER_FIRST in screener-data.js, which must match _SCANNER_FIELDS.
_SCANNER_FIELDS = (
    "symbol", "name", "sector", "current_price", "day_change", "52w_high", "52w_low",
    "market_cap_cr", "pe_ratio", "pb_ratio", "roce", "dividend_yield",
)
_FIRST_FIELDS = (
    "symbol", "name", "sector", "industry", "current_price", "day_change",
    "52w_high", "52w_low", "market_cap_cr", "pe_ratio", "pb_ratio", "roe",
    "dividend_yield", "net_margin", "revenue_growth", "ev_ebitda", "ev_revenue",
    "cash_conv_cycle", "graham_number",
)
_SCORE_FIELDS = ("_q", "_v", "_g", "_m", "_e", "_overall")
_ENGINE_FN = {
    "debt_to_equity": lambda d, ok: d.get("debt_to_equity") / 100 if ok(d.get("debt_to_equity")) else None,
    "_p2s200": lambda d, ok: (d["current_price"] / d["sma_200"] - 1) * 100
        if ok(d.get("current_price")) and ok(d.get("sma_200")) and d["sma_200"] > 0 else None,
    "_p2s50": lambda d, ok: (d["current_price"] / d["sma_50"] - 1) * 100
        if ok(d.get("current_price")) and ok(d.get("sma_50")) and d["sma_50"] > 0 else None,
}


def _engine_model():
    """The five pillars and their minimum factor counts, parsed out of scores-engine.js."""
    import re as _re
    with open(_ENGINE_JS, encoding="utf-8") as fh:
        js = fh.read()
    js = _re.sub(r"/\*.*?\*/", "", js, flags=_re.S)
    js = _re.sub(r"(?m)^\s*//.*$", "", js)
    pillars = []
    for name, tag in (("QUALITY", "q"), ("VALUE", "v"), ("GROWTH", "g"), ("MOMENTUM", "m"), ("EFFICIENCY", "e")):
        m = _re.search(r"var %s = \[(.*?)\n\s*\];" % name, js, _re.S)
        if not m:
            raise ValueError("no %s list in scores-engine.js" % name)
        factors = []
        for part in _re.split(r"(?=\{\s*key:)", m.group(1)):
            km = _re.match(r'\{\s*key:\s*"([^"]+)"', part)
            if not km:
                continue
            factors.append({
                "key": km.group(1),
                "dir": _re.search(r'dir:\s*"(high|low)"', part).group(1),
                "posOnly": bool(_re.search(r"posOnly:\s*true", part)),
                "posBest": bool(_re.search(r"posBest:\s*true", part)),
                "zeroFill": bool(_re.search(r"zeroFill:\s*true", part)),
                "fn": bool(_re.search(r"\bfn:\s*function", part)),
            })
            if factors[-1]["fn"] and factors[-1]["key"] not in _ENGINE_FN:
                raise ValueError("factor %s computes with fn(), which _ENGINE_FN does not know" % factors[-1]["key"])
        if not factors:
            raise ValueError("empty %s list in scores-engine.js" % name)
        pillars.append((tag, factors))
    mins = {k.lower(): int(v) for k, v in _re.findall(r"MIN_([QVGME])\s*=\s*(\d+)", js)}
    if set(mins) != {"q", "v", "g", "m", "e"}:
        raise ValueError("could not read the MIN_ constants from scores-engine.js")
    return pillars, mins


def _score_universe(rows: list):
    """scoreAll() and computeRanks() from scores-engine.js, operation for operation."""
    import bisect
    pillars, mins = _engine_model()
    stocks = [d for d in rows if d and d.get("symbol") and not d.get("error")]

    def is_num(v):
        return isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v)

    def raw_for(d, f):
        v = _ENGINE_FN[f["key"]](d, is_num) if f["fn"] else d.get(f["key"])
        if not is_num(v):
            return 0 if f["zeroFill"] else None
        return v

    def round1(v):                     # Math.round(v * 10) / 10: ties go up
        if v is None:
            return None
        x = v * 10
        r = math.floor(x)
        if x - r >= 0.5:
            r += 1
        return r / 10

    def mean(xs):                      # the same running sum, not a compensated one
        total = 0
        for x in xs:
            total += x
        return total / len(xs)

    pools = {}
    for _, factors in pillars:
        for f in factors:
            pools[f["key"]] = sorted(v for v in (raw_for(d, f) for d in stocks) if v is not None)
    coverage = {k: (len(pool) / len(stocks) if stocks else None) for k, pool in pools.items()}

    def score_value(v, f):
        if v is None:
            return None
        if (f["posOnly"] and v <= 0) or (f["posBest"] and v < 0):
            return 0
        pool = pools[f["key"]]
        n = len(pool)
        if not n:
            return None
        lt = bisect.bisect_left(pool, v)
        le = bisect.bisect_right(pool, v)
        pct = (lt + 0.5 * (le - lt)) / n * 100
        return 100 - pct if f["dir"] == "low" else pct

    out = {}
    ranked = []
    for d in stocks:
        rec = {"_fs": {}}
        for tag, factors in pillars:
            got = []
            for f in factors:
                sc = round1(score_value(raw_for(d, f), f))
                if sc is not None:
                    rec["_fs"][f["key"]] = sc
                    got.append(sc)
            rec["_" + tag] = round1(mean(got)) if len(got) >= mins[tag] else None
            rec["_" + tag + "n"] = len(got)
        rec["_overall"] = round1((rec["_q"] + rec["_v"]) / 2) if rec["_q"] is not None and rec["_v"] is not None else None
        out[d["symbol"]] = rec
        if rec["_overall"] is not None:
            ranked.append((d, rec))
    ranked.sort(key=lambda t: -t[1]["_overall"])       # stable, like Array.prototype.sort
    sec_count, sec_total = {}, {}
    for d, rec in ranked:
        sec = (d.get("sector") or "").strip() or "Other"
        sec_total[sec] = sec_total.get(sec, 0) + 1
    for i, (d, rec) in enumerate(ranked):
        sec = (d.get("sector") or "").strip() or "Other"
        sec_count[sec] = sec_count.get(sec, 0) + 1
        rec.update({"_uniRank": i + 1, "_uniTotal": len(ranked), "_secRank": sec_count[sec], "_sec": sec, "_secSize": sec_total[sec]})
    return out, coverage, len(ranked)


def _write_company_files(bundle: dict, out_dir: str) -> None:
    rows = bundle.get("stocks") or []
    fields = _universe_fields(rows)

    # One tiny file per symbol carrying only what the reduced universe omits.
    prose_dir = os.path.join(out_dir, "prose")
    os.makedirs(prose_dir, exist_ok=True)
    kept = set()
    for s in rows:
        sym = s.get("symbol")
        if not sym:
            continue
        name = _safe_name(sym)
        kept.add(name + ".json")
        rec = {"symbol": sym}
        for k in _PROSE_FIELDS:
            if s.get(k):
                rec[k] = s[k]
        with open(os.path.join(prose_dir, name + ".json"), "w", encoding="utf-8") as f:
            json.dump(rec, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    # A delisted symbol must not leave a stale file behind for a URL that now 404s
    # everywhere else on the site.
    for stale in os.listdir(prose_dir):
        if stale.endswith(".json") and stale not in kept:
            try:
                os.remove(os.path.join(prose_dir, stale))
            except OSError:
                pass

    old_universe = os.path.join(out_dir, "stocks-universe.json")
    if os.path.exists(old_universe):
        os.remove(old_universe)

    # The Scanner's first file needs no scores, so nothing below can stop it being written.
    scanner = {
        "generated_at": bundle.get("generated_at") or "",
        "data_through": bundle.get("data_through") or "",
        "count": len(rows),
        "sectors": bundle.get("sectors") or [],
        "first_fields": list(_SCANNER_FIELDS),
        "stocks": [{k: s[k] for k in _SCANNER_FIELDS if s.get(k) is not None} for s in rows],
    }
    with open(os.path.join(out_dir, "stocks-first.json"), "w", encoding="utf-8") as f:
        json.dump(scanner, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)

    first_path = os.path.join(out_dir, "scores-first.json")
    co_dir = os.path.join(out_dir, "co")
    os.makedirs(co_dir, exist_ok=True)

    def drop_co(keep):
        for stale in os.listdir(co_dir):
            if stale.endswith(".json") and stale not in keep:
                try:
                    os.remove(os.path.join(co_dir, stale))
                except OSError:
                    pass

    try:
        scored, coverage, n_scored = _score_universe(rows)
    except Exception as exc:
        # Loud, and safe: with these files gone the pages score in the browser as they used to.
        print(f"  !! scores not precomputed ({exc}); removing scores-first.json and co/ so the "
              f"pages fall back to scores-engine.js")
        if os.path.exists(first_path):
            os.remove(first_path)
        drop_co(set())
        return

    meta = {
        "generated_at": bundle.get("generated_at") or "",
        "data_through": bundle.get("data_through") or "",
        "count": sum(1 for s in rows if s.get("symbol") and not s.get("error")),
        "scored": n_scored,
    }
    first_rows = []
    for s in rows:
        rec = scored.get(s.get("symbol"))
        row = {k: s[k] for k in _FIRST_FIELDS if s.get(k) is not None}
        if s.get("error"):
            row["error"] = s["error"]
        if rec:
            row.update({k: rec[k] for k in _SCORE_FIELDS if rec[k] is not None})
        first_rows.append(row)
    first = dict(meta, sectors=bundle.get("sectors") or [], coverage=coverage,
                 first_fields=list(_FIRST_FIELDS), stocks=first_rows)
    with open(first_path, "w", encoding="utf-8") as f:
        json.dump(first, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)

    kept_co = set()
    # v1.3.9: about 1,470 companies have no multi-year financials (fetch_financials.py covers the larger ones). Saying so
    # here saves each of their pages a request that can only fail. A file added later is picked up by the next export.
    fin_dir = os.path.join(out_dir, "fin")
    have_fin = set(os.listdir(fin_dir)) if os.path.isdir(fin_dir) else None
    for s in rows:
        sym = s.get("symbol")
        rec = scored.get(sym)
        if not rec:
            continue
        row = {k: s[k] for k in fields if k in s}
        row.update(rec)
        # the same file name as fetch_financials._safe_name
        if have_fin is not None and "".join(c if (c.isalnum() or c in "-_") else "_" for c in str(sym)).upper() + ".json" not in have_fin:
            row["no_fin"] = True
        row["_meta"] = dict(meta, coverage=coverage)
        name = _safe_name(sym) + ".json"
        kept_co.add(name)
        with open(os.path.join(co_dir, name), "w", encoding="utf-8") as f:
            json.dump(row, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)
    drop_co(kept_co)
    print(f"  First files: {len(first_rows)} rows ({os.path.getsize(first_path)/1e6:.2f} MB scored), "
          f"{len(kept_co)} company files, {len(kept)} prose files, {n_scored} stocks scored")


def _load_betas():
    """({symbol: [beta, months, ...]}, the last month it covers), from docs/screener/beta.json."""
    try:
        with open(os.path.join(OUT_DIR, "beta.json"), encoding="utf-8") as f:
            doc = json.load(f)
        return doc.get("rows") or {}, doc.get("window_end")
    except (OSError, ValueError) as e:
        print(f"  !! beta.json unreadable ({e}): every beta will be empty, and the coverage gate will say so")
        return {}, None


def main() -> int:
    if not os.path.exists(DB_PATH):
        print(f"ERROR: database not found at {DB_PATH}")
        return 1

    os.makedirs(OUT_DIR, exist_ok=True)

    # V37.9 — publish the UNIVERSE, not the whole cache. stock_cache keeps a row
    # for every symbol ever fetched, so a renamed or dropped listing (TATAMOTORS
    # after its demerger, GUJGASLTD after NSE renamed it) stayed on the site as a
    # blank or frozen-price company page indefinitely.
    from server import NIFTY_UNIVERSE
    universe = set(NIFTY_UNIVERSE)

    conn = sqlite3.connect(DB_PATH)
    rows = conn.execute(
        "SELECT data, updated_at FROM stock_cache ORDER BY symbol"
    ).fetchall()
    conn.close()

    stocks, sectors = [], set()
    skipped = 0
    dropped = []
    eps_dropped = []
    latest_update = ""
    betas, beta_to = _load_betas()
    import splits

    for data_json, updated_at in rows:
        try:
            d = json.loads(data_json)
        except Exception:
            skipped += 1
            continue
        if not d or "error" in d or not d.get("symbol"):
            skipped += 1
            continue
        if d["symbol"] not in universe:
            dropped.append(d["symbol"])
            continue
        # Fix the dividend-yield scaling: the cached value is the true yield x100
        # (yfinance fraction x 10000), so e.g. TCS shows 564 instead of 5.64%.
        # Prefer recomputing the trailing yield from the rupee dividend rate /
        # price; fall back to /100; otherwise leave (0 / None).
        def _fin(x):
            return isinstance(x, (int, float)) and not (math.isnan(x) or math.isinf(x))
        _dr, _px, _dy = d.get("dividend_rate"), d.get("current_price"), d.get("dividend_yield")
        if _fin(_dr) and _fin(_px) and _dr > 0 and _px > 0:
            d["dividend_yield"] = round(_dr / _px * 100, 2)
        elif _fin(_dy) and _dy > 0:
            d["dividend_yield"] = round(_dy / 100, 2)
        # Yahoo codes the National Stock Exchange as "NSI" — show the real name
        if d.get("exchange") in (None, "", "NSI"):
            d["exchange"] = "NSE"
        # v1.0.6 — an EPS that cannot be this company's. Yahoo sometimes serves a trailing EPS
        # that, times the share count, misses the reported net profit by more than 50x, the same
        # line verify_published_numbers.py section 6 draws (SUPREMEINF, Nov 2026: EPS 980 on a Rs -165 Cr loss gave P/E 0.06 and an
        # earnings yield of 1,667%). A row reporting in a foreign currency is server.py's to fix,
        # and verify_published_numbers.py section 6 still flags it. Everything derived from the
        # EPS goes with it, so no list or score ranks on it.
        _eps, _sh, _np = d.get("eps"), d.get("shares_outstanding"), d.get("net_profit_cr")
        if (not d.get("financial_currency") and _fin(_eps) and _fin(_sh) and _fin(_np)
                and _eps and _sh > 0 and abs(_np) >= 100):
            _ratio = (_eps * _sh / 1e7) / _np
            if abs(_ratio) > 50:
                for _k in ("eps", "pe_ratio", "earnings_yield", "graham_number", "graham_mos", "peg_ratio"):
                    d[_k] = None
                eps_dropped.append(d["symbol"])
        # V44.6 — beta is our own, one basis for every row (see beta_monthly.py). A row cached
        # before this release still holds Yahoo's figure, so it is overwritten either way.
        d.pop("beta_on", None)
        _b = betas.get(d["symbol"]) or [None, None]
        d["beta"], d["beta_months"] = (_b[0], _b[1]) if _b[0] is not None else (None, None)
        _nse_shareholding(d)
        # v1.4.0 — the 52-week range and the averages after a split, a bonus or a new symbol (splits.py says why).
        _moved = splits.fix_range(d)
        if _moved:
            print(f"  ↺ {d['symbol']}: {', '.join(_moved)}")
        stocks.append(sanitize(d))
        sec = d.get("sector")
        if sec and sec not in ("N/A", ""):
            sectors.add(sec)
        if updated_at and updated_at > latest_update:
            latest_update = updated_at

    if eps_dropped:
        print(f"  EPS dropped as inconsistent with net profit (>50x): {', '.join(eps_dropped)}")
    _n_beta = sum(1 for x in stocks if x.get("beta") is not None)
    print(f"  Beta: {_n_beta} with our own figure (months to {beta_to or 'none'}), {len(stocks) - _n_beta} with none.")

    bundle = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "data_through": latest_update,        # newest per-stock refresh timestamp
        "count": len(stocks),
        "sectors": sorted(sectors),
        "stocks": stocks,
    }

    # Compact separators keep the file small; gzip on the CDN shrinks it ~4x more.
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(bundle, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)

    # V36.6 — per-symbol prose. V44.3 — plus the small first file and the per-symbol
    # company files with their scores already worked out. See _write_company_files().
    _write_company_files(bundle, OUT_DIR)

    # ── V15.2 (1): LITE bundle — full minus the two heavy free-text fields the list
    #    views never render (description alone is ~31% of the file). Both listers
    #    (Scanner + Integrity Score) load this; only the per-stock company page loads
    #    the full stocks.json (for its About tab). Every numeric field is retained,
    #    so filters / columns / scoring / inline reports work unchanged on lite.
    # V36.6 — short_pct and short_ratio join the drop list. They are 0 of 2,126
    # populated in every snapshot in git history (Yahoo does not report short
    # interest for Indian listings at all), nothing in docs/ reads either one,
    # and they were still being serialised as `null` on every row of a bundle
    # the Scanner downloads to render 30.
    #
    # The other five fields MEMORY.md listed as permanently dead — total_assets,
    # total_assets_cr, debt_to_assets, equity_multiplier, asset_turnover — are
    # NOT dropped: they were dead only because server.py read totalAssets off
    # `.info`, and V36.6 derives it from the balance-sheet frame instead. They
    # measure 90-97% populated now. Re-check coverage before ever calling a
    # field dead; "Yahoo never returns it" was true of four of these for one
    # release and wrong for the next.
    LITE_DROP = ("description", "website", "short_pct", "short_ratio")
    lite_bundle = {
        "generated_at": bundle["generated_at"],
        "data_through": latest_update,
        "count": len(stocks),
        "sectors": sorted(sectors),
        "stocks": [{k: v for k, v in s.items() if k not in LITE_DROP} for s in stocks],
    }
    lite_path = os.path.join(OUT_DIR, "stocks-lite.json")
    with open(lite_path, "w", encoding="utf-8") as f:
        json.dump(lite_bundle, f, separators=(",", ":"), ensure_ascii=False, allow_nan=False)

    # ── V15.2 (2): rolling per-stock HISTORY (price + P/E) so the company page can
    #    draw a trend. One tiny file per symbol (lazy-loaded for just that stock),
    #    appended one trading-day per refresh, capped at 120 points. Self-building.
    hist_dir = os.path.join(OUT_DIR, "hist")
    os.makedirs(hist_dir, exist_ok=True)
    day = (latest_update or datetime.now(timezone.utc).isoformat())[:10]
    built = day   # v1.3.9: the day this refresh ran. `day` below becomes the last official close's own date, and the
    #               directory and the sitemap printed THAT as the day they were made: one to three days early since v1.2.0
    # v1.2.0 — DP6 (quant-view plan): a row used to be dated by the refresh (latest_update) while holding the
    # snapshot's price, which a morning refresh takes from the PREVIOUS session: 62% of rows were a session late.
    # Each row is now the official NSE close of the session it names, from the newest bhavcopy the refresh fetched.
    off_day, off_px = _official_closes()
    if off_day and off_day >= (datetime.fromisoformat(day) - timedelta(days=6)).date().isoformat():
        day = off_day
    else:
        off_px = None
    hwritten = restated = 0
    for s in stocks:
        sym = s.get("symbol")
        px = s.get("current_price")
        if off_px is not None:
            px = off_px.get(sym)                 # no trade that session: no row, rather than a stale price
        if not sym or not isinstance(px, (int, float)):
            continue
        pe = s.get("pe_ratio")
        pe = round(pe, 2) if isinstance(pe, (int, float)) else None
        fp = os.path.join(hist_dir, _safe_name(sym) + ".json")
        try:
            with open(fp, encoding="utf-8") as f:
                pts = json.load(f)
            if not isinstance(pts, list):
                pts = []
        except Exception:
            pts = []
        row = [day, round(px, 2), pe]
        if pts and pts[-1] and pts[-1][0] == day:
            pts[-1] = row          # same trading day → overwrite (idempotent re-runs)
        else:
            pts.append(row)
        # v1.4.0: one row a day, in date order, the later one kept (15 Dec 2026 was written twice, once after the 16th)
        pts = sorted({r[0]: r for r in pts}.values(), key=lambda r: r[0])
        pts = pts[-120:]
        restated += splits.restate_hist(sym, pts)   # v1.3.9 (split fix): older rows on today's share basis
        with open(fp, "w", encoding="utf-8") as f:
            json.dump(pts, f, separators=(",", ":"), allow_nan=False)
        hwritten += 1

    # Pruned by universe membership, never by "not exported this run": history
    # cannot be re-fetched, and a cold or rate-limited cache must not erase it.
    keep = {_safe_name(s) + ".json" for s in universe}
    hpruned = []
    for sub in ("hist", "fin"):
        sub_dir = os.path.join(OUT_DIR, sub)
        for name in (os.listdir(sub_dir) if os.path.isdir(sub_dir) else ()):
            if name.endswith(".json") and name not in keep:
                os.remove(os.path.join(sub_dir, name))
                hpruned.append(f"{sub}/{name}")

    # ── V15.2 (4): SEO sitemap of every stock's per-company pages. Referenced from
    #    robots.txt alongside the static sitemap.xml.
    #    V25.6: this used to emit ONLY the Integrity-Score URL, which left the OTHER
    #    per-stock page — /screener/company.html — in no sitemap at all, so BOTH were
    #    emitted, the screener one at the higher priority as "the richer of the two".
    #    V26.8 SUPERSEDES THAT: the two pages had converged. Once the shared deep-dive
    #    (assets/mfc-company.js) landed on both, /scores/company.html rendered every
    #    card the screener page did PLUS the Integrity-Score pillars and the P/E trend
    #    — a strict superset — so the site now has ONE canonical per-stock page and
    #    /screener/company.html is a redirect stub pointing at it. A sitemap must not
    #    advertise redirecting URLs, so only the canonical /scores/ URL is emitted
    #    now, inheriting the higher 0.6 priority. This halves the stock URL count
    #    (~4,250 → ~2,125) and concentrates the crawl budget on the real page.
    #    V25.7: the directory hub + letter pages are emitted first and listed at the
    #    TOP of this sitemap at the highest priority. They are the crawl entry point
    #    for the per-stock URLs below them — the only place on the site where those
    #    4,250 pages have a real <a href> pointing at them.
    dir_urls = write_directory(stocks, OUT_DIR, built)

    smap_path = os.path.join(OUT_DIR, "stocks-sitemap.xml")
    surfaces = [
        ("https://mindforgecapital.com/scores/company.html?symbol=", "0.6"),
    ]
    n_urls = 0
    with open(smap_path, "w", encoding="utf-8") as f:
        f.write('<?xml version="1.0" encoding="UTF-8"?>\n')
        f.write('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n')
        for u in dir_urls:
            f.write(f"  <url><loc>{u}</loc><lastmod>{built}</lastmod>"
                    f"<changefreq>daily</changefreq><priority>0.8</priority></url>\n")
            n_urls += 1
        for base, prio in surfaces:
            for s in stocks:
                sym = s.get("symbol")
                if not sym:
                    continue
                f.write(f"  <url><loc>{base}{quote(str(sym))}</loc>"
                        f"<lastmod>{built}</lastmod>"
                        f"<changefreq>daily</changefreq><priority>{prio}</priority></url>\n")
                n_urls += 1
        f.write("</urlset>\n")

    size_mb = os.path.getsize(OUT_PATH) / 1e6
    lite_mb = os.path.getsize(lite_path) / 1e6
    print(f"✓ Exported {len(stocks)} stocks ({len(sectors)} sectors), "
          f"skipped {skipped}.")
    if dropped:
        print(f"  Not published (cached, no longer in the universe): {', '.join(dropped)}")
    if hpruned:
        print(f"  Removed {len(hpruned)} leftover file(s): {', '.join(hpruned)}")
    print(f"  Data through: {latest_update or '(unknown)'}")
    print(f"  Wrote {OUT_PATH}  ({size_mb:.2f} MB)")
    print(f"  Wrote {lite_path}  ({lite_mb:.2f} MB, -{(1-lite_mb/size_mb)*100:.0f}%)")
    print(f"  History: {hwritten} per-symbol files (day {day}, cap 120)"
          + (f"; {restated} restated for a split or bonus" if restated else ""))
    print(f"  Directory: {len(dir_urls)} pages under {os.path.join(OUT_DIR, 'stocks')}")
    print(f"  Sitemap: {smap_path}  ({n_urls} URLs — directory + screener + scores)")
    return 0


def _nse_promoter(sym):
    """Promoter % in the company's last NSE shareholding filing, or None. quant_extra.py caches the
    filings under screener/data/shp/ (one file a company: [[date, promoter %, ...], ...], oldest first);
    the Quant view reads the same rows from qx-extra.json."""
    base = os.environ.get("MFC_CACHE") or os.path.join(HERE, "data")
    try:
        with open(os.path.join(base, "shp", _safe_name(sym) + ".json"), encoding="utf-8") as f:
            rows = json.load(f)
        v = rows[-1][1] if rows and isinstance(rows[-1], list) and len(rows[-1]) > 1 else None
    except Exception:
        return None
    return float(v) if isinstance(v, (int, float)) and math.isfinite(v) else None


def _nse_shareholding(d):
    """v1.3.1 — promoter holding from the last NSE shareholding filing, as in the Quant view. Yahoo's
    heldPercentInsiders, which server.py stores, is not the promoter group for most Indian listings
    (CESC 6.4% against NSE's 52.1%; 3i Infotech 23.5% against none): it was more than 2 points off on
    1,367 of 2,120 stocks. Yahoo's figure stays only where NSE has no filing. An institutions figure
    that would take the two past the whole company is left out rather than shown."""
    pn = _nse_promoter(d.get("symbol"))
    if pn is not None:
        d["promoter_holding"] = round(pn, 2)
    p, i = d.get("promoter_holding"), d.get("institutional_holding")
    if (isinstance(p, (int, float)) and isinstance(i, (int, float)) and math.isfinite(p) and math.isfinite(i)
            and p + i > 101):
        d["institutional_holding"] = None


def _official_closes():
    """(session iso, {symbol: official close}) from the newest cached NSE bhavcopy (market_data.py and
    quant_data.py write them under screener/data/), or (None, None)."""
    import glob
    base = os.environ.get("MFC_CACHE") or os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
    files = sorted(glob.glob(os.path.join(base, "bhav", "cm_*.csv")) + glob.glob(os.path.join(base, "bhavq", "cm_*.csv")),
                   key=lambda f: os.path.basename(f))
    if not files:
        return None, None
    f = files[-1]
    iso = os.path.basename(f)[3:11]
    iso = iso[:4] + "-" + iso[4:6] + "-" + iso[6:]
    out = {}
    try:
        import csv as _csv
        with open(f, encoding="utf-8") as fh:
            for row in _csv.DictReader(fh):
                try:
                    c = float(row.get("ClsPric") or 0)
                except Exception:
                    continue
                if c > 0 and (row["TckrSymb"] not in out or row.get("SctySrs") == "EQ"):
                    out[row["TckrSymb"]] = round(c, 2)
    except Exception:
        return None, None
    return iso, out


def _safe_name(sym):
    """Filesystem-safe symbol for a per-stock history filename (NSE symbols can
    contain & / etc. — e.g. M&M, J&KBANK)."""
    import re
    return re.sub(r"[^A-Za-z0-9._-]", "_", str(sym))


if __name__ == "__main__":
    raise SystemExit(main())
