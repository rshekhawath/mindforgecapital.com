/* MindForge Capital — minimal service worker (v2)
 * Strategy: network-first for HTML, cache-first for assets.
 * Deliberately stays out of the way of the live data path: nothing under
 * /script.google.com is cached. Apps Script responses change per-second so
 * a stale cache would mislead subscribers.
 * v2 (V12.0): cache bumped so the old HTML fallback is purged on activate and
 * returning visitors land on the V12.0 interactive hero even when offline.
 * v3 (V14.3): JS added to the cache-first asset list (was css/img only, so the
 * shared scripts re-fetched every navigation); cache bumped to re-install.
 * v4 (V22.4): the website is now the installed iOS/Android app (Add to Home
 * Screen), so the app SHELL is precached at install — the two entry documents
 * (login = the app's start_url, and the homepage the navigation fallback serves)
 * — so the installed app opens even on a cold offline launch. Cache bumped to
 * re-install and purge the v3 entries.
 * v5 (V22.5): the smooth theme-transition release touches the two precached
 * shell documents (index.html + login.html carry the toggle gate) and the
 * cache-first shared asset mfc-finish.css. Cache bumped so activate purges the
 * v4 entries and the offline shell re-installs with the current HTML.
 * v6 (V23.7): the tap-target pass edits the precached shell document index.html
 * (the .hv-tab min-height). The shared assets it also touches ride their own
 * ?v= bumps, but a precached document has no query to bust — so the cache is
 * bumped to purge v5 and re-install the offline shell with the current HTML.
 * v7 (V24.0): index.html changed twice since v6 was cut — the V23.9 republish
 * (hero title/period + the corrected figures) and the V24.0 data-count fix that
 * stops count-ups animating BACK to the old numbers. An installed app serving
 * the v6 offline shell would replay exactly that bug, so the cache is bumped.
 * v8 (V24.1): the MultiAsset window redefinition (full Feb-2023 span for both
 * legs) changes index.html's MFSTAT values + data-count targets again — same
 * precached-shell rationale as v6/v7.
 * v9 (V24.2): the live-portfolio pivot restructures the precached index.html
 * hero (live strip + demoted backtest pair). live-perf.json itself is NOT
 * cached here — it must always come from the network so the LIVE figure is
 * never a stale offline copy.
 * v10 (V24.3): the deeper pivot adds live metrics to index.html's strategy
 * cards (precached shell doc changed again — same rationale chain).
 * v11 (V24.4): Multicap and S&P 500 are retired. index.html (a precached shell
 * doc) loses two hero tabs, two strategy cards and the All-Access band, and
 * login.html — the installed app's start_url, also precached — changed too. An
 * installed app on the v10 shell would keep offering both dead strategies and
 * link to pages that now 404, so the cache is bumped to purge and re-install.
 * v12 (V24.5): the dashboard's dual-currency path is gone (every book is NSE/₹),
 * and index.html — a precached shell doc — carries new ?v= query strings for the
 * two shared scripts that changed with it. A precached document has no query to
 * bust, so the cache name is again the version.
 * v13 (V24.6): the simulated "+32.01% annual alpha · LIVE" claim is off the
 * precached index.html proof bar, and its strategy cards now label the headline
 * figure "5Y Backtest CAGR". An installed app serving the v12 shell would keep
 * presenting a backtested number as a live one, so the cache is bumped.
 * v14 (V24.7): responsive fixes to the precached index.html shell — the 4-item
 * proof bar no longer strands a cell on tablets/phones, the hero alpha chip no
 * longer truncates its "· backtest" label, and stacked strategy cards are capped
 * instead of stretching full-bleed. Bumped so installed apps re-install the shell.
 * v15 (V24.8): index.html (precached shell) carries the new mfc-live.js ?v, whose
 * live figures now count up and whose live containers rise in.
 * v16 (V25.1): index.html (precached shell) now counts the hero's LIVE cycle
 * figure up on a strategy switch too — the backtest CAGR/bench beside it always
 * animated, the live value snapped. An installed app serving the v15 shell would
 * keep snapping it, so the cache is bumped to re-install the current shell.
 * v17 (V25.3): BOTH precached shell documents (index.html and login.html) now
 * reference mfc-finish.css?v=1790, which carries the site-wide fix for the
 * theme toggle being stranded in the middle of the mobile nav. A precached
 * document has no query to bust, so an installed app serving the v16 shell
 * would keep requesting ?v=1780 and keep the broken nav indefinitely — the
 * cache name is the only version these two documents have.
 */
// V25.8: bumped because index.html — precached below as the offline navigation
// fallback — changed its FAQ answers (SEBI registration attribution). Online
// visitors get fresh HTML (navigations are network-first), but the offline copy
// would otherwise keep serving the pre-V25.8 text.
// v20 (V26.7): index.html (precached shell) carries the dark-mode legibility pass —
// the Market-Pulse sentiment verdict/score and the science-timeline year now lift
// to the dark palette instead of sitting at ~3.5–3.9:1. A precached document has no
// ?v to bust, so the cache name is bumped to re-install the current offline shell.
// v21 (V26.9): BOTH precached shell documents (index.html and login.html) now
// reference mfc-finish.css?v=2696, which ships the site-wide dark-mode data-ink
// scale (grading colours, factor pillars, semantic reds/greens that had collapsed
// to 2.5–3.5:1 on the dark theme) plus the horizontal-scroll edge-fade affordance.
// A precached document has no ?v to bust, so the cache is bumped to re-install the
// current offline shell and pull the new stylesheet.
// v23 (V27.3): the July rebalance republished every backtest figure, and
// index.html — precached below as the offline navigation fallback — carries
// three of them (the LargeMidcap / SmallMicro / MultiAsset CAGR + benchmark
// tiles, now 35.6/14.01, 46.9/16.88, 21.7/10.56). The 30 chart files under
// /assets/charts/ do NOT need the cache name: inject_site_stats.py re-stamps
// each one's ?v= from the new PNG's content hash, and a new ?v is a new cache
// key under the cache-first asset rule below. A precached document has no ?v,
// so the cache name is its only version — bumped here so an offline visitor
// cannot be served last month's figures. Same reasoning as v20 and v22.
// v24 (V27.4): the light-mode small-text contrast pass changed index.html again —
// the strategy-card metrics moved off the hard-coded #00b894 (2.54:1 on white,
// below even the 3:1 large-text bar), and the team-role / save-badge / hero
// live-badge / WhatsApp-eyebrow inks moved onto the --data-* token family so they
// flip with the theme instead of being baked light. index.html is precached below
// as the offline navigation fallback, so the cache name is the only version it
// has. No shared docs/assets/ file changed this release — every edit is page-local
// CSS — so nothing needed a ?v= bump.
// v25 (V27.5): index.html (precached below as the offline navigation fallback)
// gains the strategy-card backtest-vs-benchmark comparison bars. No shared
// docs/assets/ file changed — the CSS and JS are page-local, and dashboard.html
// is not precached — so the cache name is again the only version that moves.
// v26 (V27.6): the phone-only density pass touches BOTH precached shell
// documents — index.html (offline navigation fallback) and login.html (the
// installed app's start_url). Everything in it is scoped to max-width:600px, so
// tablets and desktop are unaffected, but a precached document has no ?v to
// bust and an installed app would otherwise keep the old loose mobile layout.
// v27 (V27.7): index.html (precached offline fallback) gains the phone-only
// section accordions, and both shell documents carry the second phone polish
// pass. All of it is scoped to max-width:600px — the accordion script returns
// before touching the DOM above that width — so tablets and desktop are
// unaffected, but a precached document has no ?v to bust.
// v28 (V27.8): the cross-viewport chrome corrections ship as new ?v on
// mfc-finish.css and mfc-chrome.js, and BOTH precached shell documents
// (index.html — the offline navigation fallback, login.html — the installed
// app's start_url) carry those references. A precached document has no ?v of
// its own to bust, so an installed app would keep serving the old markup with
// the old asset URLs and never see the fixes.
// v29 (V27.9): the on-tint ink tier lands in mfc-finish.css, the live-vs-
// benchmark line in mfc-live.js and the dismiss-button hit area in
// mfc-offer.js — all three shared assets get a new ?v, and BOTH precached
// shell documents reference all three. index.html additionally carries the
// footer tap-target and proof-link changes in its own markup, which a
// precached copy has no ?v of its own to bust.
// v30 (V28.0): mfc-finish.css (the dark market-pulse sign inversion, the
// site-wide footer tap-target rule and the scrollable mobile nav drawer),
// mfc-live.js (the live-vs separator ink and the .ls-cta hit area) and
// mfc-chrome.js (Escape / outside-click dismissal for that drawer) all change,
// and BOTH precached shell documents reference all three.
// (superseded note kept for the record) mfc-finish.css (the dark market-pulse sign inversion + the
// site-wide footer tap-target rule) and mfc-live.js (the live-vs separator ink
// and the .ls-cta hit area) both change, and BOTH precached shell documents
// reference both. index.html additionally carries the net-flow rail and the
// strategy-card / why-card layout corrections in its own markup, and a
// precached document has no ?v of its own to bust. This bump also unifies the
// mfc-finish.css query across the whole site: the 28 generated stock-directory
// pages had been pinned at ?v=2782 while everything else moved to 2790, so they
// were fetching and caching a second, separate copy of the same file.
// v31 (V28.1): index.html — precached below as the offline navigation fallback —
// changes again (the hero's aria-busy quieting, the WhatsApp auto-hide timer now
// armed when the bubble appears rather than at load, and the price-pop keyframe
// rewritten to animate the gradient that actually paints those glyphs). No file
// under docs/assets/ changed this release, so nothing needed a ?v= bump; the
// cache name is the only version a precached document has.
// v32 (V28.2): index.html — precached below as the offline navigation fallback —
// changes again: the strategy cards gain the risk ladder (max drawdown on one
// shared axis + Sharpe), and their backtest labels stop dating MultiAsset's
// 2023–2026 window as "5Y". No file under docs/assets/ changed this release, so
// nothing needed a ?v= bump; the cache name is the only version a precached
// document has. (dashboard.html is not precached — it is network-first — so its
// cycle rail and portfolio-map changes reach members without this bump.)
// v33 (V28.3): index.html — precached below as the offline navigation fallback —
// gains the "what each rung of return costs" trade-off strip (return vs drawdown
// on diverging axes, read from the strategy cards). Both precached shell
// documents (index.html, login.html) also carry the new mfc-finish.css?v=2830,
// which adds the site-wide 24px pointer-target pads for the small links WCAG
// 2.5.8 had never covered. A precached document has no ?v of its own to bust, so
// the cache name is the version that moves. (dashboard.html is network-first —
// its new "what moved your number" return-attribution card reaches members
// without this bump.)
// v34 (V28.4): both precached shell documents (index.html, login.html) change —
// not in body copy this time but in the asset query they point at. mfc-finish.css
// moves 2830 -> 2840 (the pointer-target pads for the fee-calculator disclosure
// toggle and the two SEBI grievance mailto links), and mfc-chrome.js is unified at
// ?v=6 across the whole site — the 28 generated stock-directory pages had been
// pinned at ?v=4 since V27.8 and were serving returning visitors a chrome script
// two releases old from a second, duplicate cache entry. A precached document has
// no ?v of its own, so the cache name is what makes the offline fallback point at
// the same asset versions the live pages do. (The month-by-month calendar lands on
// smallmicro/largemidcap and the capital-coverage card on dashboard.html; none of
// those three are precached — HTML is network-first — so they need no bump.)
// v35 (V28.5): index.html — precached below as the offline navigation fallback —
// changes twice over. Its body gains the measurement-window rail under the
// trade-off strip (three backtest spans on one shared axis, so "windows differ per
// strategy" stops being a footnote the reader has to carry), and its asset query
// moves mfc-finish.css 2840 -> 2850, which adds the 24px pointer-target pad for the
// .tip-icon tooltip trigger — the one control the V28.4 sweep could not see,
// because its hit-test never scrolled and elementFromPoint answers null outside the
// viewport. login.html carries the same asset bump. A precached document has no ?v
// of its own to bust, so the cache name is the only version that can move it.
// (dashboard.html is network-first — the whole-share weight-drift strip, the ticker
// cell that no longer wraps its broker chip, and the broker link the phone card was
// missing all reach members without this bump.)
//
// V28.6 -> mfc-v36. index.html is precached as the offline navigation fallback and
// its BODY changed: the new "Your month" section (a month track per strategy, built
// at parse time from the strategy cards) plus the corrected rebalance FAQ answer,
// which is also the FAQPage answer text. No shared asset in /assets/ changed this
// release, so no page needed a ?v bump — the cache name is the only thing that can
// move a precached document. login.html is unchanged but shares the cache.
// (dashboard.html stays network-first: the half-placed-book strip, the company cell
// that no longer widows its link glyph and the wrapped sector labels reach members
// with no cache move at all.)
//
// V28.7 -> mfc-v37. index.html is precached as the offline navigation fallback and
// its BODY changed: the new fee ladder under "Why MindForge" (drag per strategy on
// one axis against the 2–2.5% AUM band, derived from STRAT_MONTHLY and each card's
// recommended investment) plus the two hand-written fee figures in the "Honest
// pricing" card, which now read from the same computation. Its HEAD changed too —
// the inert frame-ancestors directive is gone from the meta CSP on all 52 pages.
// No shared asset in /assets/ changed this release, so no page needed a ?v bump;
// the cache name is the only thing that can move a precached document.
// (dashboard.html stays network-first: the capital ladder, the corrected drift
// sentence and the phone card's untangled hit pads reach members with no cache
// move at all.)
//
// V28.8 -> mfc-v38. index.html is precached as the offline navigation fallback and
// its BODY changed: the new narrowing rail under "The process" (universe → scored
// → survives the ≤3-per-industry cap → held, per equity strategy on one shared
// axis, from MFFUN markers the monthly run rewrites) plus stage 01's chip, which
// said "Up to 750 stocks" — LargeMidcap's 250-name universe added to SmallMicro's
// 500, a field no pipeline has ever started from. No shared asset in /assets/
// changed this release, so no page needed a ?v bump; the cache name is the only
// thing that can move a precached document.
// (dashboard.html stays network-first: the four "How to invest" steps now report
// the member's own session — capital, broker, orders placed, days to rebalance —
// and reach members with no cache move at all.)
//
// V28.9 -> mfc-v39. index.html is precached as the offline navigation fallback
// and its BODY changed in three places, all of them corrections rather than
// additions: the MultiAsset card no longer claims "Weekly signals" (no model has
// a weekly leg — STRATEGY_CADENCE is "monthly" for all three), the "Your month"
// track now draws the same twice-a-month portfolio review on all three rows
// instead of four weekly touch points on one, and the pipeline stage that said
// stocks are scored on "value, quality" now names the factors the models
// actually use. No shared asset in /assets/ changed, so no page needed a ?v
// bump; the cache name is the only thing that can move a precached document.
// (dashboard.html stays network-first: the new "Why these 25" factor-mix card
// reaches members with no cache move at all.)
//
// V29.0 -> mfc-v40. index.html is unchanged this release; the work is all in
// dashboard.html, which is network-first and reaches members without any cache
// move. The bump is here so no installed PWA can keep serving a shell whose
// precached assets predate the strategy-switcher fix, and to keep the cache
// name monotonic with the release it belongs to.
// V29.2 -> mfc-v42. This one MUST move: every page's mfc-finish.css reference
// steps 2910 -> 2920, and mfc-dir.css 2571 -> 2920. Assets are served
// cache-first keyed by the exact URL including ?v, so without a new cache name
// an installed PWA would hold both the old and the new copy of each file.
// It is also the release that retires the ?v=2850 pin on the 28 generated
// directory pages — the mismatch that kept V29.1's 44px hamburger away from
// them for anyone who had visited one before.
// V29.5 -> mfc-v43. This one MUST move too: every page's mfc-finish.css
// reference steps 2920 -> 2950 for the shared phone layer (iOS text autosizing +
// the toast/WhatsApp de-collision), and assets are served cache-first keyed by
// the exact URL including ?v, so an installed PWA would otherwise hold both
// copies. login.html — the manifest start_url and a PRECACHED document, which
// no query string can bust — is one of the eight pages that gained the 16px
// touch rule, so the shell has to be re-installed for a member signing in on a
// phone to stop being zoomed into the email field.
// V29.6 -> mfc-v44. login.html — the manifest start_url and a PRECACHED
// document, which no query string can bust — changed this release: arriving with
// ?from=switcher (the dashboard's new "Find my other strategies" row) now
// retitles the page and suppresses the "Continue to your dashboard" shortcut,
// which is the one action that cannot help a member who came here precisely
// BECAUSE their dashboard only knows one strategy. An installed PWA holding the
// v43 shell would keep offering that shortcut and the switcher fix would not
// reach it. index.html is unchanged this release and no shared asset moved — the
// rest of the work is inline in strategies.html and dashboard.html, both
// network-first — but the shell has to be re-installed for the above.
// V29.7 -> mfc-v45. dashboard.html is network-first and needs no cache move, but
// the token-cookie fix changes how a session is READ, and an installed PWA that
// kept a v44 shell would keep pairing the old login.html with it. Bumped to keep
// the cache name monotonic with the release and force one clean re-install.
// V29.8 -> mfc-v46. THIS ONE MUST MOVE, and it is a purge, not a refresh: the
// v45 cache holds `/dashboard.html?token=MFC…` entries — real member access
// tokens written to disk by the HTML branch's blanket put(), one per emailed
// link and one per V29.7 strategy switch. activate() deletes every cache whose
// name is not CACHE, so bumping the name is what actually removes them from a
// browser that already has them. The exclusion added to the fetch handler stops
// new ones; this bump clears the ones already there.
// V29.8c -> mfc-v47. dashboard.html gains the stale-tab notice, which only ever
// fires on `controllerchange` — i.e. when a NEWER worker takes over an open tab.
// Bumping the cache name is what makes that transition happen for everyone
// currently holding v46, so the notice ships and is exercised in the same move.
// V29.9 -> mfc-v48. dashboard.html changes again (the open menu now tracks the
// pill, and the attention nudge stops when the menu opens). dashboard.html is
// network-first and excluded from the cache since v46, so this bump is not what
// delivers it — but it IS what makes `controllerchange` fire, which is how an
// already-open tab learns to offer the reload that picks the change up. Keeping
// the name monotonic with the release is the point.
// V30.0 -> mfc-v49. THIS ONE MUST MOVE for two independent reasons. index.html is
// precached as the offline navigation fallback and it changed substantively: the
// "Popular" and "Free" ribbons are recoloured (both failed AA against white), the
// WhatsApp bubble's dismiss gains the 28px hit pad the rest of the site got in
// V28.0, and the FAQ answers now animate open. Separately, BOTH shared assets moved
// — mfc-finish.css and mfc-offer.js are cached first-party keyed by exact URL, so a
// returning visitor holding v48 would keep the old copies of each. The ?v strings
// were bumped to 3000 on all 49 / 19 referencing pages (and in export_static.py, so
// the 28 generated directory pages do not drift back), and the cache name moves with
// them so nothing is served from a stale entry.
// V30.1 -> mfc-v50. Load-bearing twice. (1) mfc-finish.css moved: it gains the
// site-wide @media print block that stops every page painting its floating screen
// chrome onto paper. That file is cached first-party keyed by the EXACT url, so a
// returning visitor holding v49 would keep the old copy — its ?v went 3000 -> 3010
// on all 49 referencing pages AND in screener/export_static.py, so the 28
// generated directory pages do not drift back to the old pin the next time the
// data refresh regenerates them. (2) index.html is precached as the offline
// navigation fallback and changed: the four numbered step chips in "Ten minutes on
// the 1st" carry a brighter ink in dark mode (--accent2 measured 4.0:1 on that
// tinted chip, under AA). The bump is also what makes `controllerchange` fire, so
// an already-open tab learns to offer the reload that picks this up.
// V30.6 -> mfc-v51. mfc-finish.css moves again — the print block gains the two
// controls the V30.1 and V30.4 passes could not see: `.nav-hamburger` (not fixed,
// not floating, and shown on paper because the ≤1024px query resolves against the
// PAGE BOX) and `#mfcScrollProg` (minted by mfc-enhance.js, so it matched none of
// the three scroll-prog names the guard already listed). That file is cached
// first-party keyed by the EXACT url, so a returning visitor holding v50 would
// keep the old copy: its ?v went 3040 -> 3050 on all 49 referencing pages AND in
// screener/export_static.py — which was still pinned at 3010 and would have
// dragged the 28 generated directory pages back two releases on the next data
// refresh. index.html is precached as the offline navigation fallback and carries
// the new ?v, so the shell has to be refetched regardless.
// V30.8 -> mfc-v52. THIS ONE IS A PRICE CHANGE, which makes the precached shell a
// commercial liability rather than a cosmetic one: index.html is cached below as
// the offline navigation fallback and now carries ₹999 / ₹1,499 (was ₹1,499 /
// ₹2,499), the three new recommended-investment figures, the two broker-verified
// Zerodha P&L links in the proof bar, and a new FAQ answer. Online visitors are
// safe — navigations are network-first — but an INSTALLED app opening cold would
// quote a price we no longer charge, straight off disk, with no ?v of its own to
// bust. No shared docs/assets/ file changed this release (every rule is page-local
// inline CSS), so nothing is owed a ?v bump; the cache name is again the only
// version these documents have.
// V31.0 -> mfc-v53. index.html is precached below as the offline navigation
// fallback and gains a whole new block: the two-account verified strip under the
// strategy grid, with both broker links and two live model figures. An installed
// app opening cold on the v52 shell would show the pricing it was given in V30.8
// and none of the proof that now sits directly beneath it — and a precached
// document has no ?v of its own to bust. No shared docs/assets/ file changed this
// release (every rule is page-local inline CSS), so nothing else is owed a bump.
// V31.2 -> mfc-v54. index.html is precached as the offline navigation fallback
// and it changed this release (the Market-Pulse sentiment glyph and the SEBI
// shield both move off hardcoded light inks, and two criterion icons gain a dark
// tier). A precached document has no ?v of its own to bust, so an installed app
// opening cold on v53 would keep serving the V31.1 homepage. mfc-finish.css also
// changed — it is cache-FIRST here, keyed by exact URL including ?v — and its
// ?v moved 3050 -> 3060 on all 49 referencing pages plus the generator that
// rewrites the 28 stock-directory pages, so returning visitors get the toast fix.
// V31.3 -> mfc-v55. index.html is precached as the offline navigation fallback
// and it changed twice this release: the hero chart's value readout stops being
// mouse-only (it now works on touch and from the keyboard, which is the whole
// point of the change on the device an installed app runs on), and the
// "Multi-Asset" category pill moves to teal-800. A precached document has no ?v
// of its own to bust, so an installed app opening cold on v54 would keep serving
// a homepage whose flagship chart a phone cannot read. No file under
// docs/assets/ changed this release — every rule and script here is page-local —
// so no ?v bump is owed anywhere and export_static.py needs no edit.
// V31.4 -> mfc-v56. index.html is precached as the offline navigation fallback
// and it changed twice this release: the Market Pulse card gains a 20-session
// combined-net strip (drawn from cash_history the card was already fetching and
// never using), and the Nifty driver chip stops calling a flat day an up day.
// A precached document has no ?v of its own to bust, so an installed app opening
// cold on v55 would keep showing the homepage without either. dashboard.html is
// NOT precached — it is network-first — so the portfolio map's return-by-default
// ranking and its spread strip reach members with no cache step at all, and the
// three strategy pages and the Scanner are network-first for the same reason.
// No file under docs/assets/ changed this release — every rule and script added
// here is page-local — so no ?v bump is owed anywhere and export_static.py needs
// no edit.
//
// V31.5 -> mfc-v57. THREE shared assets moved this release and all three are
// served cache-first keyed by the exact URL:
//   • LogoNav.png and LogoNav-dark.png were re-cut. The 256x256 canvas carried
//     34% transparent margin, so the mark painted at 24x20 inside the 44px box
//     the CSS reserves and the baked "MindForge CAPITAL" wordmark rendered ~5px
//     tall — illegible on every page of the site. Cropped to the artwork's own
//     alpha bounds (142x116); the artwork itself is untouched. Every <img src>
//     gains ?v=b1f0c2 (49 pages, incl. the 34 generated directory pages and
//     export_static.py, whose tag also had no width attribute at all), and the
//     DARK file — referenced only from mfc-finish.css's content:url() where
//     there is no per-page src — gains the same token there.
//   • mfc-finish.css 3060 -> 3070 for that url() change, on all 49 pages AND in
//     export_static.py, which regenerates 28 of them and has reverted this bump
//     before (V31.4) when the scheduled refresh ran mid-session.
//   • index.html is a PRECACHED document with no ?v of its own and it changed,
//     so an installed app opening cold on v56 would keep serving the old shell.
// The <img> aspect hints moved with the file: width/height were 80x80 for the
// square canvas and are now 98x80 (same 142:116 ratio), because a stale hint is
// a layout shift, not a cosmetic detail.
// V31.7 -> mfc-v58. ONE shared asset moved: assets/mfc-live.js 2910 -> 2920,
// whose injected `.live-vs-a` rule gained `white-space:nowrap` so the rounded
// live-alpha pill on the homepage stops breaking in half across a line (it did,
// at 360px and at 1024px, on two of the three strategy cards). FIVE pages load
// the file — index, strategies and the three strategy pages. dashboard.html was
// bumped too and should not have been: its only mention of mfc-live.js is inside
// a comment, so it has no <script src> to version. Caught by the live check,
// which found neither token in the served dashboard bytes once comments were
// stripped; the stale version has been taken out of that comment rather than
// kept in lockstep for a file the page never fetches.
// index.html is a PRECACHED document with no ?v of its own, and
// carrying that new token is a change to its bytes, so an installed app opening
// cold on v57 would keep serving the shell that points at 2910. Same reason as
// the V31.5 entry above; the rest of this release is page-local CSS/JS on
// calculator, dashboard and the three legal pages, which are network-first and
// owe no bump.
// V31.8 -> mfc-v59. assets/mfc-live.js 2920 -> 2930: the stat-card live value's
// size ladder gained a step under 300px, where 25px was 2.4px wider than the box
// it centres in. FIVE pages carry the token — index, strategies and the three
// strategy pages — and index.html is a PRECACHED document with no ?v of its own,
// so its new bytes are the reason this constant moves at all. The rest of the
// release is page-local: a pinned header and a scroll-edge cue on the Scanner, a
// frozen identity pair and the same cue on the Integrity Score, and 24 rewritten
// weight values on strategies.html. All of those are network-first HTML.
// V32.8 -> mfc-v67. index.html is the offline navigation fallback, carries no ?v
// of its own, and this release cuts two blocks out of it: the verified-P&L item
// leaves the proof bar (the broker-verified strip below already carries both
// links in full) and the after-tax band leaves the page entirely for
// strategies.html. An offline shell still serving the old copy would show a
// duplicated claim and a band that no longer exists anywhere on this page.
// No shared asset changed — every rule removed was page-local — so no ?v token
// steps. One dead selector is knowingly left behind in assets/mfc-finish.css
// (`.sp-wt-fill`, in its print-colour block): removing it would cost a ?v bump on
// all 49 pages to delete a print rule with no element to apply to.
// V32.7 -> mfc-v66. index.html is the offline navigation fallback, carries no ?v
// of its own, and this release rewrites it again: the after-tax bar gained a
// caption that names both shares of the split and now grows when the card is seen
// rather than at load. Online visitors get the new page anyway (HTML is
// network-first); what goes stale without this constant is the offline shell.
// No shared asset changed — the caption, the comparison-row emphasis and the
// dashboard's weight gauge are all page-local — so no ?v token steps.
// V32.6 -> mfc-v65. index.html is the offline navigation fallback, carries no ?v
// of its own, and this release rewrites every backtest figure on it: the site now
// publishes POST-TAX returns, so the homepage's hero card, strategy cards, FAQ and
// the new after-tax band all changed bytes. Online visitors get the new page
// anyway (HTML is network-first); what goes stale without this constant is the
// offline shell, which would keep serving GROSS figures under labels that no
// longer exist elsewhere on the site — the worst possible thing for it to cache.
// No shared asset changed again this release: the after-tax band and the rebuilt
// comparison blocks carry page-local CSS, so no ?v token steps.
// V32.3 -> mfc-v64. index.html is the offline navigation fallback and carries no
// ?v of its own, and this release rewrites it: the broker-verified strip moves
// from under the pricing grid to the top of the page and grows a backtest row.
// HTML is network-first, so an ONLINE visitor already gets the new bytes without
// this constant moving — what goes stale without it is the offline shell, which
// would keep serving a V32.3 homepage (verified P&L 3,000px down, no backtest row)
// to an installed app with no connection. No shared asset changed this release —
// the strip's CSS is page-local on both pages that use it — so no ?v token steps
// and strategies.html, which is not precached, needs nothing at all.
// V32.1 -> mfc-v63. THIS ONE MUST MOVE. The release adds a print block to the
// shared assets/mfc-finish.css — the one that stops nine pages printing their
// proportion bars as empty grey tracks — so its ?v token steps 3090 -> 3100 on
// all 50 pages that link it. BOTH precached documents are in that set:
// index.html is the offline navigation fallback and login.html is the manifest
// start_url, and neither carries a ?v of its own, so an installed app would
// keep serving the old bytes (and therefore the old stylesheet URL) until this
// constant moves. The stylesheet itself needs no help — a new ?v is a new URL
// and cache-first fetches it — but the DOCUMENTS pointing at it do.
// Everything else this release is page-local network-first HTML: the dark-mode
// symbol ink on the per-stock not-found panel, filter-select focus parity on
// the Scanner, slider press feedback on the calculator, and the 404 page's
// strategy links rebuilt as route cards.
// V32.9 -> mfc-v68. THIS ONE MUST MOVE. index.html is precached as the offline
// navigation fallback and carries no ?v of its own, and this release rewrites its
// text: the &nbsp; bindings that stop "after tax", a number and its unit, or a
// fund name being torn across a line, plus the page-local mf-v329-linebreak style
// block. An installed app would keep printing the old breaks until this constant
// moves. login.html is untouched this release but rides the same bump — the
// precache is written whole, not per-file. Everything else changed here is
// network-first HTML (strategies, the three strategy pages, Scanner, Integrity
// Score, FII/DII, factor report, calculator, recover, dashboard) and needs no bump.
// V33.3 -> mfc-v71. THIS ONE MUST MOVE, for the reason the V33.1 note above
// spells out: mfc-finish.css goes 3310 -> 3320 on all 49 pages, and both
// PRECACHED documents point at it while carrying no ?v of their own. index.html
// is the offline navigation fallback and also changed in its own right (the hero
// alpha chip may now wrap instead of being clipped at 320); login.html is
// untouched but rides the bump because the precache is written whole.
// Everything else this release is network-first HTML — the three strategy pages
// (dark-theme charts, zoom-pill layout), Integrity Score (card-mode specificity,
// the fifth lens, the SVG icons), the Scanner, FII/DII (the rebuilt trend chart)
// and the three legal pages.
// V33.7 -> mfc-v74. THIS ONE MUST MOVE, same mechanic as V33.3 above, and this
// time for TWO cache-first assets rather than one: mfc-finish.css goes
// 3350 -> 3370 on all 49 pages (it gains the line-breaking block) and
// mfc-chrome.js goes 7 -> 3370 on all 45 that load it (it gains the footer
// clearance that keeps the injected back-to-top button off the page's last
// line). Both PRECACHED documents link mfc-finish.css and login.html links
// mfc-chrome.js too — index.html registers the SW inline and does NOT load that
// script, only mentions it in a comment — and neither document carries a ?v of
// its own, so a returning installed-app user would otherwise keep the old
// assets indefinitely. login.html is otherwise untouched but rides the bump
// because the precache is written whole, not per-file.
// mfc-dir.css also moved (2920 -> 3370), but none of its 28 generated pages is
// precached, so that one alone would not have required a bump.
// Everything else this release is network-first HTML — the Integrity Score
// table (its rows now carry a full aria-label), the per-stock company template
// (the two financial columns are rebalanced) and the three auth pages.
// V33.8 -> mfc-v75. THIS ONE MUST MOVE for the PRECACHED DOCUMENT itself, not
// for an asset it links: index.html is in ASSET_PATHS as the offline navigation
// fallback, and this release rewrites its body text. The whole "25 stocks /
// 3-per-industry" vocabulary is retired across the site — the two equity books
// now hold 10 and 15 names capped at 2 per industry — and index.html carries
// that copy in its hero pipeline heading, both strategy cards, the funnel rail
// and the FAQ (plus its FAQPage JSON-LD twin). Every published figure moved too
// (the fresh Aug-2026 backtest: SmallMicro 30.6% -> 39.6% post-tax, LargeMidcap
// 24.0% -> 29.8%). A returning installed-app user opening offline would
// otherwise be served a shell still promising 25 equal-weighted picks and last
// month's CAGRs. login.html is unchanged this release but shares the cache, so
// it is simply re-installed alongside.
// V34.1 -> mfc-v76. THIS ONE MUST MOVE on both counts at once. (1) The
// PRECACHED DOCUMENT itself: index.html gains the drawer-sizing measurement in
// its own nav IIFE (it does not load mfc-chrome.js), so an installed-app user
// opening the offline shell would otherwise keep the drawer that runs past the
// bottom of the screen. (2) Two cache-first ASSETS both go 3370 -> 3380 —
// mfc-finish.css on all 50 pages (the drawer's max-height becomes a custom
// property, and the sticky CTA bar gains its short-viewport rule) and
// mfc-chrome.js on all 46 that load it (it publishes the measured drawer top).
// Both precached documents link the stylesheet and login.html links the script,
// and neither document carries a ?v of its own. login.html is otherwise
// untouched but rides the bump because the precache is written whole.
// mfc-dir.css did NOT change and deliberately stays at 3370; its 28 generated
// pages did (they gain the "Recover Access" nav link every other page has), but
// they are network-first HTML and none of them is precached.
// V34.5 -> mfc-v77. THIS ONE MUST MOVE for a PRECACHED DOCUMENT: login.html is
// in ASSET_PATHS as the manifest start_url — the installed app's entry point —
// and this release changes it. Its first field loses the `autofocus` attribute
// (re-applied by script only where there is a real mouse, so an Android visitor
// no longer has the keyboard opened for them and the <h1> scrolled away), the
// email and one-time-code fields gain enterkeyhint, and both gain a keydown
// binding so the phone keyboard's Go key activates the page's own button instead
// of doing nothing. The precache is only rewritten when the cache NAME changes —
// the service worker runs addAll on install, not on activation — so without this
// bump an installed-app user would keep the old login shell indefinitely and
// never get any of it. index.html is unchanged this release but shares the cache
// and is simply re-installed alongside.
// No shared asset moved, so the ?v tokens stay put: mfc-finish.css and
// mfc-chrome.js at 3380, mfc-dir.css at 3370. signup.html, recover.html and
// scores/company.html also changed but none of them is precached — they are
// network-first HTML and need nothing here.
// V34.6 -> mfc-v78. index.html — the PRECACHED offline navigation fallback —
// gains a <script src> for mfc-chrome.js, which it had never loaded. That file
// carries this release's nav-drawer focus management, and the page was one of
// exactly three where opening the mobile menu and pressing Tab walked out of the
// drawer into the content behind it. addAll runs on INSTALL and not on
// activation, so the precache is only rewritten when this NAME changes: left at
// v77, an installed-app user opening offline would keep an index.html with no
// such script tag indefinitely and never receive the fix. login.html is
// unchanged this release but shares the cache and is re-installed alongside.
// The cache-first ASSET is handled by its own token rather than by this name —
// mfc-chrome.js goes 3380 -> 3390 on all 49 pages that now load it (46 before,
// plus index, strategies and screener), and caches.match() keys on the full URL
// including the query, so the new token is simply a miss and fetches fresh.
// mfc-finish.css stays at 3380 and mfc-dir.css at 3370: neither file changed.
// The other seven edited pages — calculator, strategies, smallmicro,
// largemidcap, fii-dii, disclosures, screener — are network-first HTML and need
// nothing here.
// V34.7 -> mfc-v79. Routine on its face and REQUIRED underneath: this release
// moves mfc-finish.css 3380 -> 3400 on all 50 pages, and two of those pages —
// login.html (the manifest start_url) and index.html (the offline navigation
// fallback) — are PRECACHED DOCUMENTS. Their bytes therefore change, because the
// ?v in their <link> changes, and addAll runs on INSTALL and not on activation:
// left at v78 an installed-app user opening offline would keep a shell asking
// for mfc-finish.css?v=3380 forever, which offline is a cache hit on the OLD
// stylesheet and so never receives this release's overscroll containment.
// The stylesheet itself is a cache-first ASSET and is handled by its own token
// rather than by this name — caches.match() keys on the full URL including the
// query, so ?v=3400 is simply a miss and fetches fresh.
// mfc-chrome.js stays at 3390 and mfc-dir.css at 3370: neither file changed.
// The other four edited pages — scores/index, scores/company, screener/index and
// signup — are network-first HTML and need nothing here beyond the token they
// already carry.
// V34.8 -> mfc-v80. index.html is a PRECACHED DOCUMENT — the offline navigation
// fallback — and this release rewrites a large part of it: a new free-tools
// section ahead of the pricing, the pricing ladder reordered to descend from
// ₹1,499, a fee-anchor panel above the cards, a ten-year cost line inside each
// card, the first `?strategy=` links this site has ever shipped, and the
// "Honest pricing" card reframed. addAll runs on INSTALL and not on activation,
// so the precache is only rewritten when this NAME changes: left at v79 an
// installed-app user opening offline would keep a shell with the old ascending
// ladder, no free-tools section, and CTAs that cannot pre-select a strategy —
// which is also the state that makes signup's 33% step unreachable.
// login.html is unchanged this release but shares the cache and is simply
// re-installed alongside.
// No shared asset moved, so the ?v tokens stay put: mfc-finish.css and
// mfc-chrome.js at 3400/3390, mfc-dir.css at 3370. calculator.html and
// signup.html also changed and are network-first HTML — they need nothing here.
// V34.9 -> mfc-v81. index.html is the PRECACHED offline navigation fallback and
// changes again this release: the fee-anchor panel gains two proportional bars,
// a count-up and the aurora hairline; the free-tools cards gain the page's own
// reveal-stagger and the magnetic shine; the section rejoins the site's padding
// ladder; and .strat-card's radius is unified at 18px. addAll runs on INSTALL
// and not on activation, so left at v80 an installed-app user opening offline
// would keep a shell with none of it.
// No shared asset moved: mfc-finish.css stays at 3400, mfc-chrome.js at 3390,
// mfc-dir.css at 3370. calculator.html, signup.html, dashboard.html and
// screener/index.html also changed and are network-first HTML — they need
// nothing here.
// V35.0 -> mfc-v82. index.html is the PRECACHED offline navigation fallback and
// its bytes change again this release — two internal comments that quoted the
// SmallMicro card's meta as "25 stocks" now read "15 stocks" (the card itself
// always rendered 15; the comments were stale and had propagated the count the
// strategy pages were corrected for this release). No rendered pixel of the
// offline shell moves, but the precache must match the served bytes, and addAll
// runs on INSTALL not activation — so left at v81 an installed-app user would
// keep the older copy. The release's real work — the strategy pages' holdings
// count/cap corrected to 10 & 15 / cap 2, and the equal-weight pip strip added
// to their hero tiles — is on network-first HTML and needs nothing here. No
// shared asset moved.
// V35.1 -> mfc-v83. index.html's mfc-finish.css token moved (3400 -> 3410).
// V35.2 -> mfc-v84. BOTH precached documents change this release, and both change
// visibly: index.html gains the "Pricing" nav item (a 10th link, on every page)
// and login.html gains the standalone-launch redirect plus the resume-state
// heading — i.e. the very file the installed app opens. Their shared
// mfc-finish.css token also moves 3410 -> 3420 for the nav-fit band that keeps
// ten links on one row between 1025 and 1099px. addAll() runs on INSTALL, not on
// activation, so left at v83 an installed member would keep the old shell and,
// worse, keep the login page WITHOUT the redirect this release exists to add.
// V35.8 -> mfc-v85. index.html is a precached shell document and this release
// rewrites the three strategy-card sparklines from the published figures. They
// were hand-authored beziers whose strategy-vs-benchmark gap was the exact
// INVERSE of the published alpha — MultiAsset (+6.40%) drawn with the widest
// lead and SmallMicro (+26.15%) the narrowest — so an installed member left on
// the v84 shell would keep being shown the wrong one on the site's own
// conversion cards. addAll() runs on INSTALL, not activation. The other four
// edited pages are network-first HTML and need nothing here; no shared asset
// moved, so no ?v token changes with this release.
// V35.9 -> mfc-v86. index.html is a precached shell document and this release
// replaces the LargeMidcap 250 "Verified live P&L" link on it. The previous
// target (console.zerodha.com/verified/10d5f408) had EXPIRED and rendered "Data
// doesnt exist" — verified by rendering it, because the page is a SPA and every
// id returns an identical 6,440-byte JS shell to curl. That link is the site's
// single strongest trust signal, so an installed member left on the v85 shell
// would keep being sent to a dead page from the one CTA that says the record is
// not ours to write. addAll() runs on INSTALL, not activation.
// V36.0 -> mfc-v87. Two reasons, and either alone would need it. mfc-finish.css
// is a CACHE-FIRST shared asset and this release rewrites the top bar and the
// mobile section rhythm in it; its ?v moves 3420 -> 3430 on all 50 pages, which
// busts the asset itself, but index.html and login.html are PRECACHED DOCUMENTS
// and a precached document has no query to bust — an installed member would keep
// a shell pointing at the old token. addAll() runs on INSTALL, not activation.
// V36.1 -> mfc-v88. Same two reasons as V36.0 and either alone would need it.
// mfc-finish.css is CACHE-FIRST and carries this release's whole phone pass —
// the heading ramp, the 36px section rhythm and the coarse-pointer animation
// and backdrop-filter stand-down; its ?v moves 3430 -> 3610 on all 50 pages,
// which busts the asset but NOT the two precached DOCUMENTS, which have no
// query to bust. And both of those documents changed in their own right:
// index.html carries the dark-theme fix for the month timeline's action cell
// (it was rendering at 1.00:1 against an empty day) and login.html carries the
// corrected .mps-scale selector. addAll() runs on INSTALL, not activation, so
// an installed member left on v87 would keep the old shell and both defects.
// V36.2 -> mfc-v89. mfc-finish.css is CACHE-FIRST and carries this release's
// pointer-scoped guard for the auto-popping WhatsApp invite; its ?v moves
// 3610 -> 3620 on all 50 pages, which busts the asset but not the two
// PRECACHED documents, which have no query to bust. index.html changed in its
// own right (the phone footer rhythm), and it is the offline navigation
// fallback, so an installed member left on v88 would keep the old shell.
// addAll() runs on INSTALL, not activation.
// V36.3 -> mfc-v90. mfc-finish.css is CACHE-FIRST and carries this release's
// measure block — the 70ch cap on 28 blocks of small-type running prose across
// twelve pages — plus the corrected V36.2 comment that was swallowing whatever
// followed it in that file. Its ?v moves 3620 -> 3630 on all 50 pages, which
// busts the ASSET but not the two PRECACHED documents: index.html and
// login.html have no query to bust and both carry the new token, so an
// installed member left on v89 would keep a shell asking for 3620 and would
// never see any of it. addAll() runs on INSTALL, not activation.
// V36.4 -> mfc-v91. NO shared asset moves this release, so there is no ?v to
// bump — but index.html is a PRECACHED document and changed in its own right
// (the month-timeline legend now carries the height ladder and the definition
// edge). A precached document has no query to bust, and index.html is also the
// offline navigation fallback, so an installed member left on v90 would keep
// the old shell indefinitely. dashboard.html is network-first and needs
// nothing. addAll() runs on INSTALL, not activation.
// V36.5 -> mfc-v92. mfc-finish.css is CACHE-FIRST and carries this release's
// --field-edge token and the site-wide resting-boundary rule for every text
// input and select; its ?v moves 3630 -> 3640 on all 50 pages, which busts the
// ASSET. It does not bust the two PRECACHED documents: index.html and
// login.html have no query to bust, and BOTH changed in their own right this
// release — index.html's "Why MindForge" row (the trimmed card and the two new
// continuation links) and login.html's raised :hover edge — as well as both
// carrying the new token. index.html is also the offline navigation fallback, so
// an installed member left on v91 would keep a shell asking for 3640 with a v91
// body and would never see any of it. dashboard.html is network-first and needs
// nothing. addAll() runs on INSTALL, not activation.
// V36.6 — mfc-v93. index.html changed in its own right: the .proof-num count-up
// block no longer hands the restoration of the six headline CAGR/benchmark
// figures to an IntersectionObserver with no fallback, so a v92 shell served
// from the cache would keep showing 0.0% / 0.00% wherever that observer does
// not fire. index.html is precached AND the offline navigation fallback, so it
// has no query string to bust and an installed member would sit on the old copy
// indefinitely. (mfc-countup.js also changed and carries ?v=2460, but it is
// not in ASSET_PATHS — the three strategy pages that load it are network-first.)
// V36.6b — mfc-v94. BOTH precached documents changed again in this release:
// index.html and login.html now request mfc-chrome.js?v=3400, which is the file
// that loads the new first-party analytics module. A member still holding the
// v93 shell would keep asking for ?v=3390 forever — index.html has no query to
// bust and is the offline navigation fallback — so the page would render
// correctly and simply never measure anything.
// V36.6d — mfc-v95. login.html is one of the 17 pages whose inline phone-rhythm
// <style> became a <link> to assets/mfc-chrome.css. A v94 shell would still
// carry the inline copy, which is harmless, but it would also never fetch the
// shared stylesheet — so the next change to that block would not reach an
// installed member at all. index.html is untouched by that extraction (it keeps
// its own two larger variants) but shares this cache name.
// V36.9 — mfc-v96. mfc-finish.css moved 3640 -> 3650 (the dark CTA ramp that
// V30.0's family never reached, and the main footer's 40px social taps), and
// BOTH precached documents changed in their own right: index.html carries the
// new token, and login.html carries it too. A precached document has no query
// to bust and index.html is the offline navigation fallback, so an installed
// member left on v95 would keep a v95 shell asking for ?v=3640 and would see
// none of this release.
// V37.0 — mfc-v97. index.html (the precached offline navigation fallback) changed
// twice over: it carries mfc-live.js?v=3620, whose date formatter now binds a
// date with non-breaking spaces so "31 Aug 2026" can no longer break into
// "31 Aug" / "2026" in the hero's live line, and its SmallMicro card no longer
// splits "15 stocks" across two lines. A precached document has no query to
// bust, so an installed member left on v96 would keep a v96 shell asking for
// ?v=3610 and would see neither.
// V37.5 — mfc-v98. index.html (precached, and the offline navigation fallback)
// changed in its own right: the "Ten minutes on the 1st" section gained a link to
// the bannered sample dashboard, and its no-JS "Orders in month one" fallback now
// reads 15 (the largest book since V33.1) instead of 25. A precached document has
// no query to bust, so an installed visitor left on v97 would keep the old shell.
// dashboard.html changed far more, but it is network-first and owes no bump.
// V37.7 — mfc-v99. BOTH precached documents changed: every page's nav dropped
// the Pricing tab and renamed "Fee Calculator" to "Calculators" (login.html
// included), both reference mfc-offer.js?v=3370, whose "Get started" link is
// now root-absolute (it 404'd from every subdirectory page), and index.html
// also lost the duplicate broker-verified strip and got the rebuilt footer
// credential block. A precached document has no query to bust, so an installed
// visitor left on v98 would keep the old nav and the old footer.
// V38.4 — mfc-v100. Both precached documents changed: index.html and login.html
// each carry the new mfc-finish.css?v=3670 link (the footer touch-target rule
// now covers the calculators' .cfoot-nav) and login.html's footer credential
// block gained the non-breaking spaces + the nowrap guard around the INH number
// that the rest of the site already had — at 320px it was breaking as
// "…· INH-" / "XXXXXXXXXXX ·" and splitting "Sagar / Shekhawath". A precached
// document has no query string to bust, so an installed visitor left on v99
// would keep both the old footer and the old stylesheet link.
// V38.7 — mfc-v101. Both precached documents changed, and this one MUST move:
// index.html and login.html each carry the restructured nav (five research tools
// folded into a "Free tools" <details> group, new "How it works" / "Pricing" /
// "Sample dashboard" tabs) and the new mfc-finish.css?v=3680 + mfc-chrome.js?v=3410
// links that style and drive it. index.html also carries the rewritten hero.
// A precached document has no query string to bust, so an installed visitor left
// on v100 would keep the old nav AND request the old stylesheet by its old URL,
// which is a cache hit on the file without the nav-group rules — i.e. an unstyled
// <details> in the middle of the nav bar.
// V38.7a — mfc-v102. Both precached documents changed again: the nav's "How it
// works" tab pointed at #how, which is the section headed "The science" — a
// label landing on the wrong content. It now points at #your-month, the
// month-by-month explanation, which is what the question actually means.
// V38.8 — mfc-v103. index.html is precached and its inline CSS changed twice:
// the "Where this fits" field stopped being hard-coded white (it was
// var(--bg,#fff), and --bg is defined nowhere on this site, so dark mode drew
// near-white value text on a white field) and its 4-column table got its own
// scroller so a 320px phone no longer scrolls sideways by 59px. A precached
// document has no query string to bust, so an installed visitor left on v102
// would keep both.
// V38.9 -> mfc-v104. index.html is in ASSET_PATHS, and this release rewrites it:
// the "Where this fits" ladder re-anchors from ₹10L–₹1Cr to ₹2L–₹25L and grows a
// monthly-addition field and a fee-at-your-size readout, the pricing cards grow a
// "Works from" figure, a "What this is not" block lands under the hero, and the
// fee anchor publishes the case where the flat fee LOSES. One shared asset moved
// with it: assets/mfc-live.js 3620 -> 3890 (the record:phrase slot, which prints
// how many live cycles the figure beside it is drawn from). A precached document
// has no query string to bust, so an installed visitor left on v103 would keep
// the old homepage and none of it.
// V39.0 -> mfc-v105. index.html is in ASSET_PATHS and changed again since v104
// shipped: the "What this is not" card's second grid track was `auto`, which
// sizes to max-content, so from 901px up the sidebar took 768px and the message
// itself was left 111px with its five pills stacked. An installed visitor left
// on v104 would keep exactly that. Two shared assets moved with it —
// assets/mfc-live.js 3890 -> 3900 (a record:countword slot, because "1 cycles
// published" had a hand-typed plural beside a machine-written count) and
// assets/mfc-calc.css 7 -> 390 (the 4px range track now carries a 44px hit box
// with the background clipped to its content, so it still paints 4px).
// V39.1 -> mfc-v106. index.html is precached and this release rewrites it (the
// fee comparison folded into one disclosure, five new FAQs, the plan note under
// the duration toggle); the activate handler purges every cache != CACHE.
// V39.2 -> mfc-v107. index.html is precached and changed again (the hero's verb
// cycle no longer rewrites the V38.7 headline; the process heading rule; the
// footer logo's touch height). One shared asset moved with it: mfc-calc.css
// 390 -> 392 on all eight calculator pages.
// V39.3 -> mfc-v108. index.html is precached and this release rewrites it (the
// eyebrow names the reader, a live cycle count replaces "5Y backtested track
// record", the verified-P&L copy says only what Zerodha's page shows, a Start-free
// button in the free-book section). One shared asset moved with it:
// assets/mfc-live.js 3900 -> 3910 (the record line names the close it runs to, and
// the owner-supplied dedicated-since dates, empty for now, render nothing).
// V39.4 -> mfc-v109. index.html is precached and changed (the pricing cards'
// backtest pair is paired at 601–900 and loses its dangling divider at 901–1100).
// Two shared assets moved with it: assets/mfc-live.js 3910 -> 3940 (the record
// line breaks only after its dot) and assets/mfc-finish.css 3680 -> 3940 on all 58
// pages that link it (the "Free tools" summary at 44px on touch, and the
// calculator footer's short links padded to 44px wide).
// V39.5 -> mfc-v110. index.html is precached and changed (the ten-minute promise
// names Zerodha, "Your month" gives the other brokers' count, an employer-rules FAQ
// and its pointer, the advance-tax lines in the tax FAQ, FAQ deep links open their
// answer, and the backtest window rail is machine-stamped at both ends). No shared
// asset moved.
// V39.6 -> mfc-v111. index.html is precached and changed (the "See the member
// dashboard (sample)" link keeps its arrow on the same line at 360). One page
// asset moved: scores/scores-engine.js 3360 -> 3960 on both pages that load it
// (a symbol outside the universe no longer asks for a prose file).
// V40.0 -> mfc-v112. index.html is precached and changed (the September 2026
// republish rewrote every backtest figure on it, and LargeMidcap 250 is now a
// fifteen-stock book). No shared asset moved.
// V40.1 -> mfc-v113. index.html is precached and changed (same-window fund
// figures, the new-book state in the hero, the fee on the slice, the MultiAsset
// slab note, three new FAQs). One shared asset moved: assets/mfc-live.js
// 3940 -> 4010 on the seven pages that load it (a cycle with no completed
// session prints no +0.00%).
// V40.2 -> mfc-v114. index.html is precached and changed (the hero's live box
// now shows the last sealed cycle's figure in the new-book gap instead of a
// sentence; the MultiAsset slab link's tap target). Two shared assets moved:
// assets/mfc-live.js 4010 -> 4020 on the seven pages that load it, and
// assets/mfc-calc.js 399 -> 402 on the sixteen calculator pages (whole-year
// fields round to whole years; a book switch keeps the reader's own amounts).
// V40.3 -> mfc-v115. Both precached documents changed: index.html (Your month
// above the prices, the two accounts after the free book, the cards without
// their sparklines and repeated bars, one-slice "Where this fits", the FAQ in
// four groups, three trust cards) and login.html (an expired free book starts
// again at ₹0 instead of a WhatsApp renewal). No shared asset moved.
// V40.7 -> mfc-v118. index.html is precached and changed (its head, share card
// and footer line in the reader's words, the "Getting started" phone showing the
// first-month-free steps, "Model portfolios" in the proof strip, a tips-group
// FAQ). Three shared assets moved: assets/mfc-track.js 10 -> 11 (whitelisted
// ?ref= campaign tags), so assets/mfc-chrome.js 4050 -> 4060 on every page that
// loads it and in the strategy-page template; and assets/mfc-calc.css 405 -> 406
// on the sixteen calculator pages (the bridge's "How a month works" link).
// V40.8 -> mfc-v119. index.html is precached and changed (the MultiAsset card and
// "Getting started" step 02 say the free book's link comes in minutes — FREE_INSTANT
// is on; the hidden placeholder icon is gone from the footer, and WhatsApp's
// hover follows it to the 4th slot). No shared asset moved.
// V40.9 -> mfc-v120. index.html is precached and changed (the pricing cards' "Learn
// more →" keeps its space on a phone and an iPad; "Start it free tonight" centres
// under the free-book card on a desktop). One shared asset moved:
// assets/mfc-calc.css 406 -> 407 on the sixteen calculator pages (the "How a month
// works →" link's arrow runs on after its last word instead of standing alone).
// V41.0 -> mfc-v121 (logged here afterwards). index.html is precached and changed
// ("Recommended ₹X" became "Close to the model from ₹X"; the sample dashboard's nav
// speaks to visitors). No shared asset moved.
// V41.1 -> mfc-v122. index.html is precached and changed (device QA pass: step-number
// and free-tag contrast, separators and units bound to their words, disclosure
// summaries balance their lines). Two shared assets moved: assets/mfc-calc.css
// 407 -> 408 on the sixteen calculator pages (the result pill's label wraps instead
// of clipping its horizon) and scores/scores-engine.js 3960 -> 3970 on both pages
// that load it ("200-DMA" uses a non-breaking hyphen).
// V41.2 -> mfc-v123. index.html and login.html are precached and changed (the hero's
// button opens the free book's form; monthly savings on the homepage and a new FAQ;
// the account page offers the stock books to a free-only member). No shared asset moved.
// V41.3 -> mfc-v124. index.html and login.html are precached and changed (device QA pass:
// the strategy cards' labels no longer tear below 360px; the account page's ended rows drop
// their opacity for a checked ink). No shared asset moved.
// V41.4 -> mfc-v125. index.html is precached and changed (the "Getting started" phone:
// the site's logo in its app bar, a hand that taps, screens that push, the keyboard's
// email suggestion). Two assets moved, both loaded only by index.html:
// assets/mfc-walk.css 1 -> 2 and assets/mfc-walk.js 1 -> 2.
// V41.6 -> mfc-v126. index.html is precached and changed (its title, FAQ 7 and FAQ 14,
// and the verified-accounts section without the figures the pricing cards repeat).
// No shared asset moved.
// V41.7 -> mfc-v127. Device QA pass: two shared assets moved (assets/mfc-finish.css
// 3940 -> 3950, the opaque open-menu panel; assets/mfc-calc.css 408 -> 409, the
// stacked bridge links on touch), and the precached index.html changed with them.
// V41.9 -> mfc-v128. The precached index.html changed (the hero card opens on
// LargeMidcap 250); dashboard.html, strategies.html and multiasset.html changed too.
// No shared asset moved.
// V42.0 -> mfc-v129. Device QA pass: the precached index.html changed (the corpus
// table's losses take the loss ink; two footer columns at 601-900px), and so did
// dashboard.html, strategies.html and calculators/mindforge-vs-fund.html.
// No shared asset moved.
// V42.1 -> mfc-v130. The precached login.html and index.html changed (a signed-in
// member's books on My Account; the risk box and the calculator's window line), and
// so did dashboard.html, strategies.html and the three strategy pages.
// No shared asset moved.
// V42.2 -> mfc-v131. Device QA fixes in strategies.html, the three strategy pages, fii-dii,
// scores and screener. No precached document and no shared asset changed; the bump clears an
// installed app's runtime copies of those pages.
// V42.3 -> mfc-v132. The website and dashboard restructure: the precached index.html and
// login.html changed (the homepage's new order and the site-wide nav), shared assets moved
// (mfc-chrome.js 4070 with the tool-page ribbon, mfc-track.js 12 with visit events) and four
// new ones arrived (mfc-insight.js/css for the dashboard, mfc-deep.js/css for the six new pages).
// V42.4 -> mfc-v133. A seventh deep page, /fees-and-tax/, and a "Fees and tax" link in the Learn
// menu of every page: the precached index.html and login.html changed with it. No shared asset
// moved; the bump re-installs the offline shell with the new menu.
// V42.7 -> mfc-v134. The precached index.html changed: the hero leads with the three books' live
// and backtested figures, and a "why this, not a fund or an index" table sits under it. No shared
// asset moved.
// V42.8 -> mfc-v135. Device QA fixes: mfc-deep.css 2 (tables become cards up to 900px; the weather
// pill's ink and dark colours) and mfc-insight.css 4 (the same pill on the dashboard); the precached
// index.html changed (two bound labels in the "why this" table).
// V42.8, second push -> mfc-v136. The precached index.html changed again: the "why this" table's
// fund names wrap evenly (text-wrap:balance). No shared asset moved.
// V43.0 -> mfc-v137. The precached index.html changed: the hero's three-books card and the "why
// this" table draw their figures as bars on a shared scale. No shared asset moved.
// V43.0, second push -> mfc-v138. The precached index.html changed again: the table's key line
// wraps without a stranded last word, and the hero key's copied text keeps its spaces.
// V43.1 -> mfc-v139. The precached index.html changed: FAQ 4 says how a sale is approved (DDPI or
// TPIN), the free book's "start here" lines say what it is for, the FII/DII tile drops "futures",
// and the WhatsApp button's text is plain words on every page. No shared asset moved
// (mfc-insight.js/css are the dashboard's own and carry their own ?v).
// V43.2 -> mfc-v140. Device QA fixes: the precached index.html's "how to read it" note states each
// book's own trading cost (10 bps LargeMidcap, 20 bps SmallMicro, none in MultiAsset's simulation),
// as Disclosures does. mfc-finish.css 3950 -> 3960 on every page: on desktop the Learn label is the size of
// the links beside it, and "Start free" is 600 everywhere (15px in the drawer).
// V43.3 -> mfc-v141. The precached index.html changed: "Already own a lot? Start with a map." after
// the walkthrough, the repeated "What lands on your dashboard" band hidden, the free book pitched
// fewer times, and the page ends on the map instead of four market feeds. New: /map/ with
// assets/mfc-map.js (?v=1), /learn/how-many-holdings/, calculators/sip-vs-index.html.
// V43.4 -> mfc-v142. Device QA fixes: the precached index.html's "Already own a lot?" tiles are
// shorter; mfc-deep.css 2 -> 3 on 11 pages (fold summaries 44px on touch); mfc-map.js 1 -> 2 (dates
// as the site writes them).
// V43.5 -> mfc-v143. The October 2026 publish: the precached index.html carries the re-run backtest
// figures, the funds measured over the new window (Oct 2021 -> Oct 2026) and the rolled-forward
// window attributes. The fifteen charts carry new ?v= tokens from their content. No shared asset moved.
// V43.7 -> mfc-v144. Mobile pass: the precached login.html starts its form near the top on a phone and
// hands a tapped book to the dashboard without a token in the URL; the precached index.html carries
// mfc-chrome.js 4080 (ribbon links 44px on touch, floating buttons step aside at the footer) and
// mfc-finish.css 3970. New: the strategy charts' 1200px -m.webp copies for phone screens.
// V44.2 -> mfc-v145. The precached index.html's hero live column is the current cycle, and it carries
// mfc-live.js 4420 (hands the file to the hero; the last-cycle stand-in is off); mfc-deep.css 3 -> 4
// on 12 pages (link lists a full target on touch).
// V44.3 -> mfc-v146. The offline fallback is now /offline.html, a page with no figures on it,
// instead of a precached copy of the whole home page. That copy cost every first-time visitor
// 191 KB gzipped, whichever page they had landed on, and it is why index.html has needed this
// constant moved on nearly every release above: from here only login.html (the installed app's
// start_url) is a precached document that can go stale. The logo's bytes changed too (23 KB to
// 7 KB, same pixels to the eye) and it is in the list below with no ?v of its own.
// V44.4 -> mfc-v147. Four new pages (/start/, /learn/lump-sum/, /learn/first-demat/, /learn/reels/), none precached,
// mfc-dash.js and mfc-insight.js 5 (their tokens moved), mfc-track.js 13 behind the same mfc-chrome.js token, so the
// cache name has to move for a returning browser to fetch the new tracker.
// V44.5 -> mfc-v148. One new page (/learn/first-orders/), not precached; five new share cards, not precached;
// mfc-dash.js's token moved, so the cache name has to move too.
// V44.6 -> mfc-v149. Our own beta: mfc-company.js 4460 and screener-data.js 155; mfc-deep.css 6 on 17 pages, mfc-insight.js 6 and
// mfc-dash.js's token moved; the cache name moves with them.
// V44.7 -> mfc-v150. The precached index.html: a calmer hero card (neutral "points behind", the days the live
// figure covers, a line to the two Zerodha-verified accounts), "What a percentage fee costs" and "How the list is made"
// under the numbers table, and the chat bubble no longer pops up on its own. mfc-insight.js 7 and mfc-dash.js carry their own ?v.
// V44.8 -> mfc-v151. The precached index.html: the owner's new headline, sized to keep the hero's height, and the
// fee section's amount box reading "15 lakh" or "1.5 cr". mfc-insight.js 8 ("Since you joined" in words for one list).
// V44.9 -> mfc-v152. mfc-chrome.js 4490 (the back-to-top fades once scrolling stops below 1440px; the sticky bar
// steps aside for the open menu) and the precached index.html (hero pill, live card's day count).
// V45.0 -> mfc-v153. The career-first audit: mfc-insight.js 9 / .css 7 and mfc-dash.js's token moved (the glance
// card, the folded day card, one figure per cycle), plus a new calculator page (Time to Goal), not precached.
// V45.1 -> mfc-v154. Two precached documents changed: index.html (the hero button's arrow keeps its space on
// phones and iPads) and offline.html (follows the site's light/dark switch). mfc-dash.js's token moved (the
// action bar's Capital and amount buttons work from "How it's going").
// V45.2 -> mfc-v155. New prices (Rs 199 / Rs 499 a month) in the precached index.html, which also gains the fund map
// and a fee section a reader can drive (assets/active-funds.json, fetched, not precached); mfc-insight.js 10.
// V45.3 -> mfc-v156. New prices again (Rs 499 / Rs 999 a month) in the precached index.html; mfc-insight.js 11.
// V45.4 -> mfc-v157. iPhone pass: the precached index.html's in-sentence links get touch pads instead of 44px boxes.
// v1.0.0 -> mfc-v158. SEBI registration INH000032179 in every footer: the precached login.html changed.
// v1.0.1 -> mfc-v159. Address and phone in every footer, and sign-in by e-mail or mobile: the precached login.html changed.
// v1.0.3 -> mfc-v160. Device QA: the precached login.html (a mobile sign-in's no-subscription message), mfc-dash.js's
// token and mfc-insight.js 12 (gaps from the printed figures, the record's real start date).
// v1.0.4 -> mfc-v161. The calm compounder: mfc-dash.js's token and mfc-insight.js 13 (the "Your money" card, the month
// and settings folds, names and plain labels on the orders, the cycle's charges at Zerodha's rates).
// v1.0.5 -> mfc-v162. Device QA: the precached index.html (the walkthrough phone back on phones, touch pads on the five
// rules' links, the fee notes name the comparison they mean), mfc-dash.js's token and mfc-insight.js 14 (the chart key).
// v1.0.6 -> mfc-v163. BSE enlistment no. 7719 in every footer: the precached index.html and login.html changed.
// v1.1.0 -> mfc-v164. Device QA: a cycle that closed with no trading session is no longer a closed month (the
// precached index.html), Safari's "Sep" reads "Sept" (the precached login.html and mfc-live.js, whose ?v stays because
// the strategy-page generator owns it), mfc-dash.js's token, mfc-insight.js 16, mfc-deep.js 2 and mfc-deep.css 7.
// v1.2.0 -> mfc-v165. The dashboard's orders work (iPad basket in the same tab, "This month, step by step", Match my
// orders, the broker list, Market or Limit): mfc-dash.js's token, and two new cache-first assets with their own ?v
// (mfc-orders.js 1, mfc-orders.css 1). No precached document changed.
// v1.2.1 -> mfc-v166. The career-first newbie (markdowns/persona-audit-2026-12-05-homepage-and-dashboard.md): plainer
// words and switches on the homepage and the dashboard, the fee in rupees, the one order count everywhere (ONE_COUNT).
// mfc-dash.js's token, mfc-insight.js 17, mfc-insight.css 10, mfc-orders.js 2, mfc-orders.css 2, and one new
// cache-first asset with its own ?v, mfc-gloss.js 1, like v1.2.0's two (not precached: no script is). No precached
// document changed.
// v1.2.1 (second commit) -> mfc-v167. A glossary term and the punctuation that touches it stay on one line ("(TPIN).",
// "DDPI)", "trading charges,"): mfc-insight.js 18, mfc-orders.js 3; index.html and dashboard.html carry the span's rule.
// v1.2.2 -> mfc-v168. SIMPLE2 (the owner's "simplify further"): the member dashboard is the amount, a smallcase-style
// rebalance and the member's own holdings; two new cache-first assets with their own ?v, mfc-simple.js 1 and
// mfc-simple.css 1 (not precached). Public pages that named the removed tools are reworded (index.html among them).
// v1.0.3 (12-06, the re-baselined numbering) -> mfc-v172. Device QA on desktop, iPhone and iPad: mfc-deep.css 8
// (an anchor lands below the sticky header) and mfc-calc.css 410 (the calculators' bars share one baseline); the
// Performance tabs, edge cue and dark charts, the FAQ's deep links, sign-up's nav button, the 404's order and the
// homepage (no longer loads the retired walkthrough's files) changed.
// v1.0.8 -> mfc-v179. The homepage stickiness plan (markdowns/homepage-stickiness-plan-2026-12-09.md): index.html, and the
// sample on dashboard.html (mfc-dash.js's token, mfc-simple.js 6, mfc-simple.css 5); mfc-gloss.js 2 (one term);
// mfc-track.js 16 (the cal tag) behind mfc-chrome.js 4493 on every page; six new images in assets/home/ (not precached).
// v1.0.9 -> mfc-v180. The founder's reason for starting MindForge (index.html); "Try the ten minutes." plays the
// sample month like a screen recording (six live-*.webp in assets/home/, not precached; the six demo-*.webp are gone);
// the launch-offer strip says what the homepage's says on every page (its markup on 49 pages, mfc-offer.js 4431 on 55).
// 11 Dec 2026 -> mfc-v181. mfc-track.js 17 (the ig-flow-1 tag, one Instagram ad's link) behind mfc-chrome.js 4494 on
// every page; precached documents point at it.
// v1.1.0 -> mfc-v182. The Instagram plan (markdowns/instagram-conversion-plan-2026-12-11.md, W1-W17): index.html, start/,
// signup.html, dashboard.html (the sample opens on a normal day; mfc-dash.js's token, mfc-simple.js 7 / .css 6),
// mfc-plan.js 1 / .css 1 (new), login.html (the sample's sign-in hand-over), terms, privacy, admin, the strategy pages;
// mfc-track.js 18 (two more Instagram tags) behind mfc-chrome.js 4495 on every page; "book" says portfolio.
// v1.1.0 device QA (mfc-v183): mfc-finish.css 4431 (the offer button on touch tablets), the homepage chip card,
// the sample's tabs no longer stick over the header. One short September, "Sep" (Chrome printed "Sept", and
// mfc-simple.js "Septt"): mfc-dash.js's token, mfc-insight.js 20, mfc-simple.js 8, mfc-plan.js 2, mfc-deep.js 4, screener-data.js 156.
// v1.1.0 device QA, second pass (mfc-v184): the precached index.html's plan bar keeps its spaces on touch screens.
// v1.1.0 device QA, third pass (mfc-v186): mfc-simple.js?v=9, the dashboard's paper and holdings lines count from one base.
// v1.1.2 (mfc-v187): wider calculator ranges.
// v1.2.0 (mfc-v188): the Quant view (mfc-quant.js/.css 1), member cards (mfc-ret.js/.css 1, mfc-simple.js 10),
// My Account (mfc-account.js 1), the members' guide, Scanner "Your companies" (mfc-mine.js 1), member mode in
// mfc-offer.js 4432 and mfc-track.js 19 behind mfc-chrome.js 4496 on every page.
// v1.2.0 phone pass (mfc-v189): mfc-quant.js/.css 2 (wide tables stack on phones, the tear sheet's × top-right), mfc-ret.css 2
// (the month rail as a timeline, card × beside its title), mfc-ret.js 2; My Account's sections as cards.
// v1.3.0 (mfc-v190): Quant view 2 — mfc-quant.js/.css 3 and mfc-quant2.js 3 (the stock dossier, monitor, calendar, risk
// model, market temperature); the homepage's routine shows the broker step (Zerodha's Kite basket or another broker's ticket).
// v1.3.0 follow-up (mfc-v191): the risk model's tilt labels fit on one line (mfc-quant.js/.css and mfc-quant2.js 4).
// v1.3.1 device QA (mfc-v192): mfc-quant.js and mfc-quant2.js 5 (prices to two decimals, NSE dates, the promoter figure
// from the last NSE filing); mfc-deep.css 9 on 21 pages (links in a lede and in the e-mail box's fine print look like links,
// the e-mail box's field lines up with its text); mfc-gloss.js 3 (a term's link on its own line, not a 44px-tall line inside the text);
// My Account's Sign in button, dark-mode links and the hero card's touch pads in the pages.
// v1.3.1 follow-up (mfc-v193): promoter holding from the last NSE shareholding filing on the Scanner and the company
// pages (stocks.json, stocks-lite.json, co/), the company page's shareholding note and labels, the Scanner's glossary line.
// v1.3.2 visual pass (mfc-v194): the Quant view restyled (mfc-quant.css 5, mfc-quant.js and mfc-quant2.js 6: a segmented
// lens switch, a section bar that sticks under the nav and follows the scroll, tiles, the calendar as a timeline, the monthly
// returns as a heat grid and joined fact lists on phones); the homepage routine's round pause button, even step pills and
// broker chips (index.html); the members' guide jump links as pills (learn/members/).
// v1.3.3 (mfc-v195): the Quant view's Fundamentals filled for the index and the market on every row (bench-attr.json
// fund/market), the stress test's worst backtest month against the index (quant-base.json mback), the calendar with the
// market's own dates (events.json macro) and company dates only for this month's list; seven sections redrawn; the
// section bar marks the section on screen by its place on the page (mfc-quant.css 6, mfc-quant.js and mfc-quant2.js 7).
// v1.3.3 (follow-up, mfc-v196): on phones the liquidity table says "<0.01%" and "<0.01", so the names keep their width
// (mfc-quant.css 7, mfc-quant.js 8).
// v1.3.3 (layout pass, mfc-v197): tile rows line up whatever a label's length, the quality chart's words sit outside its
// frame with the red flags beside the table, no line ends on a dot or splits "small-cap", signed tiles are green or red,
// and 320-360 px phones keep two industries to a line (mfc-quant.css 8, mfc-quant.js 9, mfc-quant2.js 8).
// v1.3.4 (mfc-v198): the Quant report (PDF) is its own A4 report (new assets/mfc-quant-report.js 1): a cover with the key
// figures and contents, numbered sections, vector charts with axes, page numbers, notes and disclosures; 6 to 14 pages
// against 10 to 26. Cmd/Ctrl+P in the Quant view gives the same (mfc-quant.css 9, mfc-quant.js 10, mfc-quant2.js 9).
// v1.3.4 (follow-up, mfc-v199): the report's tax table fits its page (mfc-quant-report.js 2, mfc-quant.js 11).
// v1.3.5 (mfc-v200): SmallMicro Rs 1,199 and LargeMidcap Rs 699 a month; minimums Rs 1.5 lakh, Rs 1 lakh and Rs 50,000 beside
// the recommended amounts; attribution against NSE's own index return; "today" names the last session when the market is
// shut (mfc-simple.js 11, mfc-quant.js 12, mfc-quant2.js 10, mfc-quant-report.js 3, mfc-ret.js 3, mfc-insight.js 21,
// mfc-account.js 2, mfc-perf.js 2).
// v1.3.6 (mfc-v201): the sign-up page is three plain steps (portfolio, months, your details); no free month on SmallMicro or
// LargeMidcap and no invite reward; MultiAsset stays free. index.html and login.html are precached.
// v1.3.7 (mfc-v202): the Quant report prints from an iPhone or iPad with no blank page after each page; MultiAsset's Quant view
// has its asset mix, risk by class, market and tax cards, and a page of its own in the PDF; a bonus or split inside a list
// is restated instead of reading as a loss; risk figures count NSE's Sunday sessions; phone tables, pickers and symbols
// tidied (mfc-quant.js 14, mfc-quant2.js 11, mfc-quant.css 10, mfc-quant-report.js 4, mfc-simple.js 12, mfc-simple.css 7,
// mfc-ret.js 5, mfc-ret.css 3, mfc-orders.js 4, mfc-orders.css 3, mfc-mine.js 2, mfc-ambient.css 143, mfc-dash.js 010177ce).
// v1.3.7 (follow-up, mfc-v203): the Quant view's rupee risk is worked out on what the holdings are worth, not on the amount typed
// under "Investing"; turnover leaves out money added (mfc-quant.js 15, mfc-quant2.js 12, mfc-quant-report.js 5).
// v1.3.7 (follow-up 2, mfc-v204): the report's cover on an iPhone keeps every point there is room for (mfc-quant-report.js 6).
// v1.3.8 (mfc-v205): the owner can give a member their own price (₹0, a discount or an amount) and any plan length from 0 to 12
// months; the dashboard and the account page show that price and length everywhere (mfc-dash.js 0d28faba, mfc-simple.js 13,
// mfc-simple.css 8, mfc-ret.js 6, mfc-account.js 4).
// v1.3.9 (mfc-v206): a full test of the site, the dashboard and the Admin page on phones, iPads and desktops, light and dark, and
// the repairs from it: one Sharpe and Sortino definition for the backtest, one fee formula for the homepage chart, index changes
// against the official previous close, readable error boxes and check lists in dark mode, one menu button, one back-to-top button,
// one number style; an address that carries a key is never stored (above). No new pages.
// (mfc-finish.css 4432, mfc-chrome.css 11, mfc-chrome.js 4497, mfc-deep.css 10, mfc-calc.css 412, mfc-simple.js 14, mfc-simple.css 9,
// mfc-quant.js 17, mfc-quant2.js 13, mfc-quant.css 11, mfc-quant-report.js 7, mfc-company.js 4461, mfc-offer.js 4434.)
// v1.3.9 (follow-up, mfc-v207): for a signed-in member, How it works keeps its three tiles and the FAQ's sentence about the sample
// dashboard reads whole; the homepage's "Your strategy" label is a small chip again (mfc-offer.js 4435, mfc-member.js 2). The FAQ's
// team cards have the homepage's sizes, two lists line up with their sections, and My Account's three links share one touch height.
// v1.4.0 (mfc-v208): splits and bonuses reach members' dashboards by themselves, from NSE's list; the notice words any ratio
// ("Every 3 shares became 4") and no share is lost to rounding (mfc-dash.js 85b67170).
// v1.4.1 (mfc-v209): a full test of the site, the dashboard and the Admin page on phones, iPads and desktops, on every kind of day
// (month end, a list that is late or early, New Year) and in other time zones, and the repairs from it: every date and day count is
// India's, "January’s list is out" is said only once it is (list-news.json), the footer's year follows the calendar, sign-out leaves
// no link behind, hover colours read in both themes, and a page prints whole (sections that fade in were blank sheets).
// (mfc-chrome.js 4498, mfc-offer.js 4436, mfc-plan.js 6, mfc-simple.js 15,
// mfc-ret.js 8, mfc-insight.js 23, mfc-deep.js 6, mfc-quant.js 18, mfc-quant2.js 14, mfc-account.js 6, mfc-company.js 4462,
// mfc-quant.css 12, mfc-finish.css 4433, mfc-countup.js 2461, mfc-dash.js e5b9e021.)
// v1.4.2 (mfc-v210): the same full test on an iPad Pro (and at the 13-inch model's widths), and the repairs from it: captions,
// chips, legends and menu rows that stood too close or out of line at those widths; in the Quant view a "?" note closes on a tap
// anywhere, no longer cuts its sentence in two, and floats under a table's row; the reminder on the 28th is named on My Account.
// (mfc-finish.css 4434, mfc-quant.js 19, mfc-quant.css 13, mfc-perf.js 5, mfc-ret.css 4, mfc-account.js 7.)
// v1.4.3 (mfc-v211): the repairs from a review of the live homepage and dashboard. Homepage: the hero's bars share one length, so
// 18.7% is longer than 16.6% again; "Which one is yours?" follows the amount, and its "Not this, for now." no longer leads to a paid
// sign-up; the backtest's year is headed as the backtest's. Dashboard: "Where you stand" says it is the shares held now; MultiAsset's
// funds have no Scanner links; the P/E and ROE chart keeps a far-out holding at its edge instead of flattening the rest.
// (mfc-ret.js 9, mfc-simple.js 16, mfc-mine.js 3, mfc-quant.js 20, mfc-quant2.js 15, mfc-quant-report.js 8, mfc-quant.css 14.)
// v1.4.4 (mfc-v212): the six smaller things left over from that review. Quant view: one set of style tilts, the risk model's, in
// "Factors and style"; the risk card says what the risk against the index is made of. Dashboard: "today" once on the holdings line;
// the Integrity Score says where it stands among NSE companies. Homepage: the backtest's calendar reads the 2 KB months file, not a
// whole strategy page; "Which of these happened to you?" is as wide as the cards around it. The market card's Midcap 150, Smallcap
// 250 and India VIX come from NSE's own evening file, so they are no longer a session behind.
// (mfc-quant.js 21, mfc-quant2.js 16, mfc-quant-report.js 9, mfc-quant.css 15, mfc-ret.js 10, mfc-ret.css 5, mfc-simple.js 17.)
// v1.4.5 (mfc-v213): eight repairs from the live review of 25 Dec. Dashboard: the "Rebalance done" tick and Edit are written to the
// orders on record, so the Tax card and "Since you started" count them; the line under the orders says how much money to add;
// the advance-tax link opens. Homepage: the hero's returns follow the amount, "What's the catch?" has its own answer, the
// demo's pictures and its drawn broker agree, and from the 25th every page says when a 1-month plan opens.
// mfc-simple.js?v=18, mfc-simple.css?v=10, mfc-quant.js?v=22, mfc-quant-report.js?v=10, mfc-ret.js?v=11, mfc-plan.js?v=7, mfc-dash.js by its hash.
// v1.4.6 (mfc-v214): the second review of 25 Dec. A plan's fee is the one it began with, and a renewal at another price says so
// ("Where you stand", the account page, the Admin page and the anniversary e-mail; Apps Script Version 53). Homepage: the pricing
// cards stand on the visitor's amount, as the card at the top does, and the amount box says what it takes. Quant view: a date
// taken from the lists starts from a day the market was open and says "about", Attribution says where it ends, MCX and CDSL are
// not lenders, a holiday's prices carry their day, and an upright tablet's risk bars are long enough to read.
// mfc-simple.js?v=19, mfc-quant.js?v=23, mfc-quant2.js?v=17, mfc-quant.css?v=16, mfc-quant-report.js?v=11, mfc-ret.js?v=12, mfc-plan.js?v=8, mfc-account.js?v=8.
// v1.4.7 (mfc-v215): a full test of the site, the dashboard and the Admin page in Chrome and in Safari on an iPhone and iPads. The link from
// before a renewal says it has been replaced; more of a stock already held joins it at the average price; the messages at the foot of the
// screen stand in the middle, with no tick when they turn something down; the Quant sheet's gain is on the average cost it prints; day counts
// are India's calendar days; the Scanner's P/B and EV/EBITDA ceilings leave loss-makers out; captions keep the rate as typed. Someone who has
// booked the next list is told so on every page, and not asked to book it. Needs Apps Script Version 54 for the e-mails, the replaced link and
// the bookings; an older backend's answers are still read.
// mfc-simple.js?v=20, mfc-simple.css?v=11, mfc-quant.js?v=24, mfc-quant2.js?v=18, mfc-quant.css?v=17, mfc-quant-report.js?v=12, mfc-ret.js?v=13, mfc-ret.css?v=6, mfc-orders.js?v=5,
// mfc-account.js?v=9, mfc-calc.js?v=407, mfc-company.js?v=4463, mfc-countup.js?v=2462, screener-data.js?v=157, mfc-mine.js?v=4, mfc-offer.js?v=4437, mfc-dash.js by its hash.
// v1.4.8 (mfc-v216): the weekly e-mail is rewritten in the backend (Apps Script Version 55): how a member's own holdings moved, which names moved
// them, and what's coming up, one e-mail a person. The account page and the privacy page say what it holds and that it is on from 2 January
// 2027 unless turned off; the dashboard no longer asks. A member who followed on paper is told there is nothing to sell. With larger text the
// Scanner's count and the Score page's bar, legend and cards are whole, and a class's list share on the Quant view's phone table keeps its
// separator.
// mfc-simple.js?v=21, mfc-quant.js?v=25, mfc-quant.css?v=18, mfc-account.js?v=10, mfc-dash.js by its hash.
// v1.4.9 (mfc-v217): the Quant view reviewed as a fund manager would, every figure in it checked, and the site and dashboard tested again in Chrome
// and in Safari on an iPhone and an iPad. New in the Quant view and its PDF: all of a member's portfolios as one, a stress test on sliders, how long
// a holding period the backtest needed, the year's five worst days, risk through the year, the trend of the holdings, and the months behind the
// gain. ROE is earnings over book value on both sides; NSE's 2027 holidays are in the Calendar and in the wording of after-hours orders. The
// dashboard: on a new device the saved holdings are read whichever answer comes first (it could say "You hold 0 of the 15"), two open tabs no
// longer overwrite each other, last month's list is not taken for holdings nobody recorded, and a record that cannot be read is said to be so.
// mfc-quant.js?v=26, mfc-quant2.js?v=19, mfc-quant.css?v=19, mfc-quant-report.js?v=13, mfc-simple.js?v=22, mfc-dash.js by its hash.
// v1.4.9, second part (mfc-v218): in "Since you started" the parts of the gap to the index add up to it (the smaller styles were in neither the list
// nor the rest); the risk by holding says what the names after the eighth carry; a stock with more than two warnings says so in the Holdings sheet,
// and its own sheet shows them all, with the tabs under the title as it scrolls; "1 analysts" and its like are gone.
// mfc-quant.js?v=27, mfc-quant2.js?v=20, mfc-quant.css?v=20, mfc-quant-report.js?v=14, mfc-simple.js?v=23.
// v1.4.9, third part (mfc-v219): the figures of the stock sheets checked by a second method. A company whose equity is below zero has no ROE (one read
// 1,151.8% and headed the Scanner's High ROE list) and is a red flag; the volatility of a new listing no longer counts windows of two or three prices;
// a place in the top or the bottom tenth of an industry is named, not guessed at.
// mfc-quant.js?v=28, mfc-quant2.js?v=21; the snapshot, the scores and the risk model rebuilt with that ROE left out.
const CACHE = 'mfc-v219';
const ASSET_PATHS = [
  '/login.html',                    // manifest start_url — the installed app's entry
  '/offline.html',                  // offline navigation fallback (see fetch handler)
  '/assets/LogoNav.png',
  '/assets/favicon-32.png',
  '/assets/favicon-192.png',
  '/assets/apple-touch-icon.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSET_PATHS)).catch(() => {}));
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);

  // Never touch live API calls (Apps Script, Yahoo, etc.) or non-GET
  if (req.method !== 'GET') return;
  if (url.origin !== self.location.origin) return;

  // V29.8 — NEVER cache the member dashboard, under any query string.
  // The HTML branch below is network-first, but it still PUTs every navigation
  // response into the cache keyed by the full request url. dashboard.html is
  // reached with ?token=<access token> — from every emailed access link, and
  // (V29.7 only) from every strategy switch — so that put wrote entries literally
  // named `/dashboard.html?token=MFC…` into CacheStorage on disk, along with the
  // member's rendered dashboard. Three were found in one live session.
  // Nothing is lost by excluding it: the page is token-gated, so an offline copy
  // is useless to anyone who should see it and a liability to everyone else.
  // A failed fetch falls back to the offline shell rather than to a stale book.
  if (url.pathname === '/dashboard.html' || url.pathname.endsWith('/dashboard.html')) {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }
  // V42.3 — the same rule for the Factor Report's one-click unsubscribe link
  // (/learn/?unsub=<key>, from every report e-mail): the key must never become a
  // cache key, so that navigation goes to the network only.
  // v1.3.9 — and for every other address that carries a key, on any page: the member
  // notes' stop link (/learn/?notes_stop=<key>) had been stored under its key.
  if (['unsub', 'notes_stop', 'wunsub', 'token', 'request_token'].some((k) => url.searchParams.has(k))) {
    e.respondWith(fetch(req).catch(() => caches.match('/offline.html')));
    return;
  }

  // HTML: network-first (so subscribers see the latest dashboard)
  if (req.mode === 'navigate' || req.destination === 'document') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => caches.match(req).then((cached) => cached || caches.match('/offline.html')))
    );
    return;
  }

  // Assets (images, css, js, fonts): cache-first. ?v= query versioning keeps
  // these fresh — a new ?v is a new cache key, so bumping it ships new code.
  if (/\.(?:png|jpg|jpeg|webp|svg|ico|css|js|woff2)$/i.test(url.pathname)) {
    e.respondWith(
      caches.match(req).then((cached) => cached || fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        return res;
      }).catch(() => cached))
    );
  }
});
