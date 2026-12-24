/*! mfc-chrome.js — shared page chrome, injected only where missing. V20.9.

   PRIMARY PURPOSE — the return-to-top control: a back-to-top button was present
   on only index.html & strategies.html; this brings it to every other long page
   (dashboard, the 5 strategy details, calculator, factor-report, fii-dii, scores
   + company scorecard, privacy, terms, 404, login, signup, recover) for site-wide
   consistency.

   SECONDARY — scroll-progress parity: the site-standard bar (.mf-scroll-prog v3.4)
   already ships on 15 of those pages, so this NEVER duplicates it. It injects a
   byte-identical .mf-scroll-prog ONLY on the two pages that lack one (404,
   scores/company.html), so every page ends up with exactly one.

   Design:
   • Each control is injected independently and ONLY if the page has none — guards
     cover the site-standard (.mf-scroll-prog / #mf-scroll-prog), the legacy
     index/strategies bar (#scroll-progress), and any back-to-top (.back-to-top).
     A page that already has both (index, strategies) is left untouched.
   • The injected progress bar reuses the exact .mf-scroll-prog look; the back-to-top
     is themed purely through existing tokens (--ink2/--border2/--accent…), which
     flip under html[data-theme="dark"], so it's correct in both themes.
   • Contextual placement clears the floating WhatsApp button + mobile sticky CTA.
   • Respects prefers-reduced-motion (no width tween, instant scroll-to-top). */

/* ── V36.6 — LOADER FOR THE FIRST-PARTY ANALYTICS MODULE ────────────────────
   This IIFE is FIRST in the file on purpose, and it must stay first. The chrome
   IIFE below returns early on two conditions — an already-injected style tag,
   and a page that already has both a progress bar and a back-to-top — and index
   and strategies.html hit the second one. Anything appended after that block
   never runs on the pages that matter most, which is a mistake this codebase has
   already made once (see the shared-asset reach note in the release history).

   WHY THE LOADER LIVES HERE AT ALL. mfc-track.js needs to be on every page. A
   <script> tag for it would be a 50-page edit, and a 50-page edit is exactly
   the fragility that has produced twelve hotfix releases in this repo. All 50
   pages already link THIS file, so one edit here reaches all of them — and
   because mfc-track.js's own ?v token is written in exactly one place (below),
   a future change to the tracker needs no page edits at all and cannot drift.

   The src is resolved against document.currentScript rather than hardcoded,
   because these 50 pages sit at four different depths (/, /scores/, /screener/,
   /screener/stocks/) and a relative literal would 404 on three of them. */
(function () {
  try {
    if (window.__mfcTrackLoaded) return;
    var me = document.currentScript;
    if (!me || !me.src) return;                     // nothing to resolve against
    window.__mfcTrackLoaded = 1;
    var s = document.createElement('script');
    s.src = new URL('mfc-track.js?v=19', me.src).href;
    s.defer = true;
    (document.head || document.documentElement).appendChild(s);
  } catch (e) { /* analytics must never break the chrome below */ }
})();

/* ── V42.3 — THE SIDE-DOOR RIBBON ────────────────────────────────────────────
   The calculators, the Scanner, the Integrity Score, the FII/DII tracker and the
   Factor Report draw most of the site's search traffic, and a reader who lands on
   one has no idea what MindForge is. One slim line under the nav says, and points
   to the two things worth a second visit: how the service works, and the Factor
   Report by e-mail. Deliberately not a sales banner: no price, no plan, no CTA
   button (markdowns/website_restructure.md §4.8).
   SECOND IN THE FILE, for the reason the loader above is first: the chrome IIFE
   below returns early on most of these pages. Fails silent.
   V44.3 — the ribbon is now in each page's own markup and its rules are in
   mfc-finish.css, because building it here pushed the page down after first paint.
   This stays as the fallback for a page that has not been given the markup. */
(function () {
  try {
    var P = location.pathname || '/';
    if (!/^\/(calculators\/|calculator\.html|screener\/|scores\/|fii-dii\/|factor-report\/)/.test(P)) return;
    var build = function () {
      if (document.getElementById('mf-ribbon')) return;
      var nav = document.querySelector('body > nav') || document.querySelector('nav');
      if (!nav || !nav.parentNode) return;
      var r = document.createElement('p');
      r.id = 'mf-ribbon';
      r.className = 'mf-ribbon';
      r.innerHTML = '<span>MindForge publishes a researched stock portfolio every month: about ten minutes on the 1st, in your own broker.</span>' +
        '<a href="/how-it-works/">How it works</a><a href="/learn/#fr-h-learn">The Factor Report by e\u2011mail</a>';
      nav.parentNode.insertBefore(r, nav.nextSibling);
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', build); else build();
  } catch (e) { /* a ribbon must never break the page */ }
})();

(function () {
  var D = document, W = window;
  if (D.getElementById('mfc-chrome-style')) return;                       // idempotent

  var hasProg = D.querySelector('.mf-scroll-prog, #mf-scroll-prog, #scroll-progress, .scroll-progress');
  // V21.3: also recognise the dashboard's own back-to-top (#mf-fab-top / .mf-fab-top),
  // which previously slipped past this guard → a SECOND injected .mfc-btt stacked on
  // top of it in the bottom-right corner. Detect every known variant so no page ends
  // up with two return-to-top controls.
  var hasTop  = D.querySelector('.back-to-top, #back-to-top, .mfc-btt, .mf-fab-top, #mf-fab-top');
  if (hasProg && hasTop) return;                                          // already fully equipped

  var reduce = W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // — scoped styles (only for what we actually inject) —
  var css = '';
  if (!hasProg) {
    // verbatim site-standard MF-SCROLL-PROG v3.4 look, so the two bar-less pages match
    css += '.mf-scroll-prog{position:fixed;top:0;left:0;height:3px;width:0;z-index:9999;pointer-events:none;'
        +  'background:linear-gradient(90deg,#1a50d8 0%,#2563eb 45%,#0891b2 80%,#2dd4bf 100%);'
        +  'box-shadow:0 1px 8px rgba(37,99,235,.35);' + (reduce ? '' : 'transition:width .08s linear;') + '}';
  }
  if (!hasTop) {
    css += [
      '.mfc-btt{position:fixed;right:24px;bottom:var(--mfc-btt-b,24px);width:44px;height:44px;border-radius:50%;',
        'background:var(--ink2,#fff);border:0.5px solid var(--border2,rgba(37,99,235,.2));color:var(--accent2,#2563eb);',
        'display:inline-flex;align-items:center;justify-content:center;cursor:pointer;z-index:89;opacity:0;',
        // V40.5 — hidden means hidden from the keyboard too: at opacity 0 it was
        // still a Tab stop, so focus vanished onto an invisible button on every
        // page too short to show it. visibility waits out the fade, then drops it.
        'pointer-events:none;transform:translateY(8px);visibility:hidden;',
        'transition:opacity .25s ease,transform .25s ease,background .25s ease,color .25s ease,border-color .25s ease,visibility 0s linear .25s;',
        'box-shadow:0 8px 24px -8px rgba(26,80,216,.20),inset 0 1px 0 rgba(255,255,255,.7);}',
      '.mfc-btt.visible{opacity:1;pointer-events:auto;transform:translateY(0);visibility:visible;transition-delay:0s;}',
      '.mfc-btt:hover{transform:translateY(-2px);background:var(--accent,#1a50d8);color:#fff;',
        'border-color:var(--accent,#1a50d8);box-shadow:0 12px 28px -8px rgba(26,80,216,.45);}',
      '.mfc-btt:focus-visible{outline:2px solid var(--accent2,#2563eb);outline-offset:3px;}',
      'html[data-theme="dark"] .mfc-btt{box-shadow:0 8px 24px -8px rgba(0,0,0,.5),inset 0 1px 0 rgba(255,255,255,.06);}',
      '@media(max-width:768px){.mfc-btt{right:16px;width:40px;height:40px;bottom:var(--mfc-btt-bm,24px);}}',
      /* V33.7 — keep this button off the page's last line. It is fixed to the
         viewport corner, so at the very end of the document there is no scroll
         left to move content out from under it: measured on recover/signup/login
         at 320-375, the 40px circle sat on the footer's centred "Terms" link and
         swallowed the tap. margin (not padding) so it ADDS to whatever the page
         already reserves and can never shrink it. Gated on a CLASS rather than a
         variable for two reasons: `margin-bottom:var(--x,0px)` still emits a
         declaration when the value is 0, which would have flattened the footer
         margins of pages that need no clearance; and `html.mfc-footclear footer`
         (0,1,1) outranks the page-level `.dir-foot` / `.scan-legal` / `.site-foot`
         rules (0,1,0) that swallowed the first attempt on four pages. */
      '@media(max-width:768px){html.mfc-footclear footer{margin-bottom:80px;}}'
    ].join('');
  }
  var st = D.createElement('style'); st.id = 'mfc-chrome-style'; st.textContent = css;
  D.head.appendChild(st);

  // — inject: scroll-progress bar (only where the site has none) —
  var bar = null;
  if (!hasProg) {
    bar = D.createElement('div');
    bar.className = 'mf-scroll-prog'; bar.id = 'mfc-sp';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-label', 'Page scroll progress');
    bar.setAttribute('aria-hidden', 'true');
    D.body.appendChild(bar);
  }

  // — inject: back-to-top button (everywhere it's missing) —
  var btn = null;
  if (!hasTop) {
    btn = D.createElement('button');
    btn.type = 'button'; btn.className = 'mfc-btt'; btn.setAttribute('aria-label', 'Back to top');
    btn.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<polyline points="18 15 12 9 6 15"/></svg>';
    btn.addEventListener('click', function () {
      W.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' }); btn.blur();
    });
    D.body.appendChild(btn);

    // contextual vertical placement: clear the WhatsApp FAB + mobile sticky CTA.
    // Mirrors the homepage's proven offsets (desktop 90px / mobile 150px) so the
    // control never lands on the WhatsApp button, but keeps the clean 24px corner
    // on pages that have neither obstacle.
    var place = function () {
      var fab  = D.querySelector('.fab-wa');
      var mcta = D.querySelector('.mobile-cta-bar');
      var mctaOn = !!(mcta && getComputedStyle(mcta).display !== 'none' &&
                      mcta.getBoundingClientRect().height > 4);
      var root = D.documentElement.style;
      root.setProperty('--mfc-btt-b',  fab ? '90px' : '24px');            // desktop
      // V27.8: 150px left only a 6px gap above a 56px FAB sitting at bottom:88px,
      // and that FAB's pulse ring expands 14px past its edge — so the ring washed
      // over this button. 162px gives a clean 18px gap. Pages with only the
      // sticky CTA bar (no FAB) keep the original clearance.
      root.setProperty('--mfc-btt-bm', fab ? '162px' : (mctaOn ? '150px' : '24px')); // mobile
      /* V33.7 — footer clearance for the injected button, mobile only.
         Only when this button is the ONLY thing in the corner: a page with a
         WhatsApp FAB or a sticky CTA bar already reserves its own bottom space,
         and stacking another 200px of blank on top of that would be worse than
         the overlap. 24px offset + 40px button + 16px gap = 80px. */
      D.documentElement.classList.toggle('mfc-footclear', !fab && !mctaOn);
    };
    place();
    W.addEventListener('resize', place, { passive: true });
  }

  // — scroll wiring (drive only the elements we own) —
  function onScroll() {
    var doc = D.documentElement, y = W.scrollY || W.pageYOffset || 0;
    if (bar) {
      var max = (doc.scrollHeight - doc.clientHeight) || 1;
      bar.style.width = Math.min(100, Math.max(0, (y / max) * 100)) + '%';
    }
    if (btn) btn.classList.toggle('visible', y > 600);
  }
  onScroll();
  W.addEventListener('scroll', onScroll, { passive: true });
  W.addEventListener('resize', onScroll, { passive: true });

  // — PWA install/offline (V22.4) —
  // The website IS the iOS/Android app now (installed via Add to Home Screen /
  // Install app), so it must register the service worker on every page — not just
  // the dashboard. This shared chrome loads on 17 pages, so registering here makes
  // the whole site installable + offline-capable in one place. register() de-dupes
  // by URL (idempotent), the scope is the whole origin, and it fails silently.
  if ('serviceWorker' in navigator) {
    W.addEventListener('load', function () {
      navigator.serviceWorker.register('/sw.js').catch(function () {});
    });
  }
})();

/* — Mobile nav drawer dismissal (V28.0) — deliberately its OWN IIFE.
   The block above returns early on any page that already ships both a
   scroll-progress bar and a back-to-top (dashboard, screener, …), so anything
   appended inside it silently never runs on exactly the busiest pages. This
   was caught by testing Escape on all eight surfaces rather than on one. */
(function () {
  var D = document;
  // — Mobile nav drawer: dismissal (V28.0) —
  // Every page ships its own hamburger IIFE and all of them wire exactly one
  // way to close the drawer: the hamburger itself (plus a click on a link).
  // The drawer is a fixed overlay covering most of the screen, so a visitor who
  // opens it and then wants the page back has to find the same small button
  // again — Escape does nothing and a tap on the page behind does nothing.
  // Added once here rather than in fifteen per-page copies. It drives the same
  // `.open` class and the same aria-expanded the page scripts use, so the two
  // stay in sync whichever one does the closing, and it no-ops on any page that
  // has no drawer.
  function mfcCloseNav() {
    var links = D.querySelector('.nav-links.open');
    if (!links) return false;
    var btn = D.querySelector('.nav-hamburger');
    /* V34.6 — read this BEFORE the class flips: once `.open` is gone the drawer
       is display:none, its focused child is blurred by the browser, and there is
       nothing left to ask. Only restore when focus was actually inside — the
       outside-click path closes the drawer as well, and pulling focus back from
       the control the visitor just tapped would be a second bug. */
    var hadFocus = !!(D.activeElement && links.contains(D.activeElement));
    links.classList.remove('open');
    if (btn) {
      btn.classList.remove('open');
      btn.setAttribute('aria-expanded', 'false');
      btn.setAttribute('aria-label', 'Open menu');
      if (hadFocus && typeof btn.focus === 'function') { try { btn.focus(); } catch (_) {} }
    }
    return true;
  }

  /* — V34.1: SIZE THE DRAWER TO THE SPACE THAT IS ACTUALLY BELOW IT —
     mfc-finish.css bounds the open drawer with `max-height: calc(100dvh -
     var(--mfc-navdrawer-top, 100px))`. 100px was picked in V28.0 as an upper
     bound on the drawer's own top, with a note that CSS cannot read the real
     one. It is not an upper bound: the offer bar is 60px tall, not 44, so the
     drawer starts at 116px on every width where that bar renders on one line
     and at 142px at 568, where its copy wraps. The box therefore ended 16px
     below the fold at 320x568 and 42px below at 568x320 — and a box that
     overflows the viewport cannot be scrolled back into it, so the last item
     ("Get Started") kept 15px of itself off-screen with the drawer already at
     its end.

     Script CAN read it. Measure the drawer's own top in viewport coordinates
     and publish it; the literal in the CSS stays as the fallback, so nothing
     moves if this never runs. Written on :root rather than the element so the
     value survives the class toggle and one read serves both max-height rules.

     Measured with the drawer OPEN — while it is display:none it has no box —
     so the sequence is: let the page's own handler flip .open, then measure on
     the next frame. Re-measured on resize and orientationchange because the
     offer bar's height changes with width, and on scroll because the nav is
     sticky and the drawer rides up with it as the bar leaves. */
  function mfcSizeNavDrawer() {
    try {
      var links = D.querySelector('.nav-links.open');
      if (!links) return;
      var r = links.getBoundingClientRect();
      if (!r.height && !r.width) return;                  // not laid out yet
      var top = Math.max(0, Math.round(r.top));
      D.documentElement.style.setProperty('--mfc-navdrawer-top', top + 'px');
    } catch (_) {}
  }
  // The per-page IIFEs flip `.open` inside their own click handler, so a frame
  // later the drawer is laid out and measurable. rAF twice: once for the class,
  // once for the layout it causes.
  function mfcSizeSoon() {
    if (typeof requestAnimationFrame !== 'function') { mfcSizeNavDrawer(); return; }
    requestAnimationFrame(function () { requestAnimationFrame(mfcSizeNavDrawer); });
  }
  D.addEventListener('click', function (e) {
    if (e.target.closest && e.target.closest('.nav-hamburger')) mfcSizeSoon();
  }, true);
  var _ndT;
  function mfcSizeDebounced() { clearTimeout(_ndT); _ndT = setTimeout(mfcSizeNavDrawer, 60); }
  addEventListener('resize', mfcSizeDebounced);
  addEventListener('orientationchange', mfcSizeDebounced);
  addEventListener('scroll', mfcSizeDebounced, { passive: true });

  // capture phase for both: a page-level keydown handler that calls
  // stopPropagation (the dashboard has one) would otherwise swallow Escape
  // before it ever reached a bubble-phase listener here.
  D.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    // return focus to the control that opened it, so the keyboard user is not
    // dropped back at the top of the document
    if (mfcCloseNav()) {
      var btn = D.querySelector('.nav-hamburger');
      if (btn && typeof btn.focus === 'function') btn.focus();
    }
  }, true);
  D.addEventListener('click', function (e) {
    var links = D.querySelector('.nav-links.open');
    if (!links) return;
    if (links.contains(e.target)) return;                 // inside the drawer
    if (e.target.closest && e.target.closest('.nav-hamburger')) return; // its own toggle
    mfcCloseNav();
  }, true);

  /* — V32.3: the drawer's OPEN half, for pages that never got one —
     The comment above says "every page ships its own hamburger IIFE". Twenty-
     eight of them do not. `/screener/stocks/*.html` are written by
     screener/export_static.py, and that template emits the button, the
     `#primary-nav` drawer and the whole `.nav-links.open{display:flex}` rule in
     mfc-dir.css — but no script binds the click. Measured at 390px: pressing it
     left aria-expanded at "false" and the drawer at display:none/height 0, while
     every other page opened a 446–505px drawer. So on the 28 pages that ARE the
     search-engine landing surface for 2,126 stocks, a phone visitor had no
     navigation at all beyond the logo.
     Binding it here rather than adding a 46th copy of the same IIFE also stops
     the next generated page inheriting the same hole. It cannot double-toggle:
     the per-page scripts flip `aria-expanded` synchronously inside their own
     click handler, so by the time this deferred check runs the attribute has
     already moved and we do nothing. Only a page where NOTHING handled the
     click falls through to the fallback. */
  function mfcOpenNav() {
    var btn = D.querySelector('.nav-hamburger');
    var links = D.querySelector('.nav-links');
    if (!btn || !links) return;
    var open = !links.classList.contains('open');
    links.classList.toggle('open', open);
    btn.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
    if (!links.__mfcNavLinks) {                 // close on navigation, once
      links.__mfcNavLinks = 1;
      Array.prototype.forEach.call(links.querySelectorAll('a'), function (a) {
        a.addEventListener('click', function () { mfcCloseNav(); });
      });
    }
  }
  // CAPTURE phase is load-bearing. The per-page IIFEs bind on the BUTTON, so a
  // bubble-phase listener on document reads `before` AFTER they have already
  // flipped aria-expanded — the check then compares "true" with "true", decides
  // nothing handled the click, and toggles the drawer straight back shut. That
  // is exactly what happened on the first cut: the 28 broken pages started
  // working and four working pages started closing on open. Capturing on
  // document runs before any target-phase handler, so `before` is the true pre-click
  // state on every page.
  D.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('.nav-hamburger');
    if (!btn) return;
    var before = btn.getAttribute('aria-expanded');
    setTimeout(function () {
      if (btn.getAttribute('aria-expanded') === before) mfcOpenNav();
    }, 0);
  }, true);

  /* ══ V34.6 — THE DRAWER TOOK NO FOCUS, SO TAB WALKED STRAIGHT PAST IT ══
     V28.0 gave the drawer Escape and a tap-outside; V34.1 sized it to the space
     below it. What neither did is move FOCUS, and the markup makes that fatal:
     on all 21 pages that carry it, `.nav-links` is written BEFORE
     `.nav-hamburger` in the DOM. So the visitor who reaches the button, presses
     Enter and gets a full-screen overlay is standing at a tab stop that comes
     AFTER every one of the nine links inside it. The next Tab therefore leaves
     the drawer entirely and lands on page content the drawer is covering.

     Measured on fifteen surfaces at 390x844, opening with a real Enter
     (keyDown carrying text:'\r' — Chrome synthesises the activation from the
     text, not the key) and then one Tab:

       home        -> a.btn-primary  "Get Started"        (hero, behind the drawer)
       login       -> input          the email field      (behind the drawer)
       signup      -> input          the email field      (behind the drawer)
       dash1       -> div.meta-pill  "Strategy: ..."      (behind the drawer)
       scanner     -> button.btn     "Columns"            (behind the drawer)
       ...15 of 15, `firstTabInDrawer:false` on every one.

     Typing into a field you cannot see is the worst of those: on a phone the
     open drawer covers the login form completely. The nine links were reachable
     only by Shift+Tab, which is not a discoverable interaction.

     Three behaviours, the standard disclosure pattern:
       1. opening moves focus to the first item in the drawer;
       2. Tab cycles inside it — the links, then the hamburger (which reads
          "Close menu" while open), then back to the first link;
       3. closing returns focus to the hamburger, but ONLY when focus is still
          inside the drawer — a tap on page content dismisses the drawer too,
          and stealing focus back from whatever was just clicked would be a
          second bug.

     Gated on the hamburger being VISIBLE, not on a width: the drawer is only an
     overlay while the button is shown, and a phone rotated to a tablet width
     keeps a stale `.open` class that must NOT trap anything. Everything is
     read live, so no state can go stale. */
  var MFC_FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),' +
                      'select:not([disabled]),textarea:not([disabled]),' +
                      '[tabindex]:not([tabindex="-1"])';

  function mfcNavBtn() {
    var b = D.querySelector('.nav-hamburger');
    return (b && b.getClientRects().length) ? b : null;      // shown => overlay mode
  }
  /* Links first, then the button: DOM order, and it puts "Close menu" at the
     end of the cycle where a reader expects the way out. */
  function mfcDrawerRing() {
    var links = D.querySelector('.nav-links.open');
    var btn = mfcNavBtn();
    if (!links || !btn) return null;
    var ring = Array.prototype.filter.call(
      links.querySelectorAll(MFC_FOCUSABLE),
      function (el) { return el.getClientRects().length; });
    ring.push(btn);
    return ring.length > 1 ? ring : null;
  }
  function mfcFocusFirstInDrawer() {
    var ring = mfcDrawerRing();
    if (!ring) return;
    try { ring[0].focus(); } catch (_) {}
  }
  D.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab' && e.keyCode !== 9) return;
    var ring = mfcDrawerRing();
    if (!ring) return;
    var i = ring.indexOf(D.activeElement);
    var next;
    if (i === -1) next = e.shiftKey ? ring[ring.length - 1] : ring[0];
    else next = ring[(i + (e.shiftKey ? -1 : 1) + ring.length) % ring.length];
    e.preventDefault();
    try { next.focus(); } catch (_) {}
  }, true);
  /* Same two frames the sizer waits for — the page's own handler flips `.open`
     inside its click listener, and a display:none drawer has nothing to focus. */
  D.addEventListener('click', function (e) {
    if (!(e.target.closest && e.target.closest('.nav-hamburger'))) return;
    if (typeof requestAnimationFrame !== 'function') { mfcFocusFirstInDrawer(); return; }
    requestAnimationFrame(function () {
      requestAnimationFrame(mfcFocusFirstInDrawer);
    });
  }, true);

  /* — V32.3: a region that scrolls must be reachable from the keyboard —
     WCAG 2.1.1. Two containers on this site scroll horizontally with no
     focusable descendant at all, so there is no way to reach their hidden
     columns without a pointer: `.tbl-scroll` on /fii-dii/ (the cash-market and
     participant tables — 870px of content in a 664px box at 768, 708 in 310 at
     390) and `.disc-scroll` on /disclosures.html (401 in 290 at 320). The
     Scanner's own `.tbl-scroll` is exempt and stays untouched, because every row
     holds a link and Tab already lands inside it.
     Applied here rather than as a static attribute because a tab stop that
     leads nowhere is its own defect: the container only becomes focusable while
     it actually overflows, and loses it again when the viewport is wide enough
     that it does not. Re-evaluated on resize. */
  function mfcScrollRegions() {
    var els = D.querySelectorAll('.tbl-scroll, .disc-scroll, .scn-scroll, [data-scroll-region]');
    Array.prototype.forEach.call(els, function (el) {
      var overflows = el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2;
      var reachable = el.querySelector('a[href],button,input:not([type=hidden]),select,textarea,summary,[tabindex]:not([tabindex="-1"])');
      if (overflows && !reachable) {
        if (el.getAttribute('data-mfc-sr') === '1') return;
        el.setAttribute('data-mfc-sr', '1');
        el.setAttribute('tabindex', '0');
        el.setAttribute('role', 'group');
        if (!el.getAttribute('aria-label')) {
          var t = el.querySelector('caption');
          var label = t && t.textContent.trim();
          if (!label) {                                   // nearest heading above
            var n = el.previousElementSibling, hops = 0;
            while (n && hops++ < 6) {
              if (/^H[1-6]$/.test(n.tagName)) { label = n.textContent.trim(); break; }
              var h = n.querySelector && n.querySelector('h1,h2,h3,h4');
              if (h) { label = h.textContent.trim(); break; }
              n = n.previousElementSibling;
            }
          }
          if (!label) {                                   // else the section it lives in
            var sec = el.closest('section,.card,.panel,.sec,article');
            var sh = sec && sec.querySelector('h1,h2,h3,h4');
            if (sh) label = sh.textContent.trim();
          }
          el.setAttribute('aria-label', (label ? label.slice(0, 60) + ' — ' : '') + 'scrollable table');
        }
      } else if (el.getAttribute('data-mfc-sr') === '1') {
        el.removeAttribute('data-mfc-sr');
        el.removeAttribute('tabindex');
        el.removeAttribute('role');
      }
    });
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', mfcScrollRegions);
  else mfcScrollRegions();
  var _srT;
  addEventListener('resize', function () {
    clearTimeout(_srT); _srT = setTimeout(mfcScrollRegions, 150);
  });
  // the FII/DII and disclosures tables are painted by script after load
  setTimeout(mfcScrollRegions, 900);
  setTimeout(mfcScrollRegions, 2600);
})();

/* ============================================================================
   V38.7 — the "Free tools" nav group's outside-click and Escape close.
   ----------------------------------------------------------------------------
   The group is a native <details>, so opening, closing, keyboard and AT
   behaviour all work with no script at all — this only adds the two things a
   dropdown in a nav bar needs and <details> does not give you: it closes when
   you click elsewhere, and it closes on Escape without also closing the mobile
   drawer around it.

   Appended at the END of this file on purpose. V28.0's note applies: an early
   `return` anywhere above would silently strip whatever follows it, so this is
   wrapped in its own IIFE and reaches the document directly rather than through
   any state the block above it may or may not have set up.
   ========================================================================== */
(function () {
  "use strict";
  var D = document;
  function closeGroups(except) {
    var open = D.querySelectorAll(".nav-group[open]");
    for (var i = 0; i < open.length; i++) {
      if (open[i] !== except) open[i].removeAttribute("open");
    }
  }
  // Only on the wide layout: inside the drawer the group is an inline section,
  // and collapsing it because the visitor tapped the drawer's own scroll area
  // would be the wrong behaviour entirely.
  function isBar() {
    try { return matchMedia("(min-width:1025px)").matches; } catch (_) { return true; }
  }
  D.addEventListener("click", function (e) {
    if (!isBar()) return;
    var inside = e.target.closest && e.target.closest(".nav-group");
    closeGroups(inside);
  }, true);
  D.addEventListener("keydown", function (e) {
    if (e.key !== "Escape" && e.key !== "Esc") return;
    var open = D.querySelector(".nav-group[open]");
    if (!open) return;                       // let the drawer's own handler run
    var s = open.querySelector("summary");
    open.removeAttribute("open");
    if (s && typeof s.focus === "function") { try { s.focus(); } catch (_) {} }
    e.stopPropagation();                     // do not also close the drawer
  }, true);
})();

/* ============================================================================
   V38.7 — keep the floating buttons off the data. See the matching block in
   mfc-finish.css for what was measured and why hiding beats dimming.
   Its own IIFE, for the reason V28.0 gives: the first block in this file returns
   early on the busiest pages, and those are exactly the pages with wide tables.
   ========================================================================== */
(function () {
  "use strict";
  var D = document, W = window, root = D.documentElement;
  var HOLD_AT = 0.40;                     // fraction of the page scrolled
  var regions = [];
  // V43.7 — and off the footer, on a phone. At the very end of 17 page states the
  // buttons sat over the footer's last lines (the credential line, the market-risk
  // disclaimer); with nowhere further to scroll, that text could not be read at all.
  // v1.3.9 — and, at any width, off the one footer whose centred text runs out to that corner (.scan-legal: Scanner,
  // Scores, FII/DII, the company page). On iPads and small laptops the buttons sat on its market-risk line.
  var legal = [], wideLegal = [];
  var NARROW = W.matchMedia ? W.matchMedia("(max-width: 768px)") : null;

  function collect() {
    regions = [];
    var all = D.querySelectorAll("div, section, figure, aside");
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (!el.querySelector("table")) continue;
      var ox;
      try { ox = getComputedStyle(el).overflowX; } catch (_) { continue; }
      if (ox !== "auto" && ox !== "scroll") continue;
      regions.push(el);
    }
    legal = D.querySelectorAll("footer");
    wideLegal = D.querySelectorAll("footer.scan-legal");
  }

  function fabs() {
    return D.querySelectorAll(".fab-wa, .back-to-top, .mfc-btt, .mf-fab-top");
  }

  function hit(a, b) {
    return !(a.right < b.left || a.left > b.right || a.bottom < b.top || a.top > b.bottom);
  }

  function update() {
    // hold: only while the reader is still at the top of a long page
    var y = W.scrollY || W.pageYOffset || 0;
    var max = (root.scrollHeight - root.clientHeight) || 1;
    // A page too short to scroll has nothing to earn — never hold there.
    root.classList.toggle("mfc-fab-hold", max > 400 && (y / max) < HOLD_AT);

    // tuck: measure against the buttons' own boxes, so this follows whatever
    // offsets the page gives them rather than assuming a corner.
    var tuck = false;
    var feet = NARROW && NARROW.matches ? legal : wideLegal;
    var onFoot = feet.length > 0;
    if (regions.length || onFoot) {
      var boxes = [], f = fabs();
      for (var i = 0; i < f.length; i++) {
        var r = f[i].getBoundingClientRect();
        if (r.width && r.height) boxes.push(r);
      }
      for (var m = 0; onFoot && m < feet.length && !tuck; m++) {
        var fr = feet[m].getBoundingClientRect();
        if (!fr.width || !fr.height || fr.bottom < 0 || fr.top > (W.innerHeight || 0)) continue;
        for (var n = 0; n < boxes.length; n++) {
          if (hit(fr, boxes[n])) { tuck = true; break; }
        }
      }
      for (var j = 0; j < regions.length && !tuck; j++) {
        var rr = regions[j].getBoundingClientRect();
        if (!rr.width || !rr.height) continue;
        if (rr.bottom < 0 || rr.top > (W.innerHeight || 0)) continue;
        // only a region that actually scrolls sideways is worth hiding for
        if (regions[j].scrollWidth <= regions[j].clientWidth + 1) continue;
        for (var k = 0; k < boxes.length; k++) {
          if (hit(rr, boxes[k])) { tuck = true; break; }
        }
      }
    }
    root.classList.toggle("mfc-fab-tuck", tuck);
  }

  var queued = false;
  function soon() {
    if (queued) return;
    queued = true;
    var run = function () { queued = false; update(); };
    // NOT `(W.requestAnimationFrame || setTimeout)(run)` — pulling rAF off the
    // window object and calling it bare drops its receiver and throws Illegal
    // invocation, which kills the scroll handler on its first tick.
    if (typeof W.requestAnimationFrame === "function") W.requestAnimationFrame(run);
    else setTimeout(run, 16);
  }

  function boot() {
    collect();
    update();
    W.addEventListener("scroll", soon, { passive: true });
    W.addEventListener("resize", function () { collect(); soon(); }, { passive: true });
    // Tables are frequently written by script after load; re-collect once things
    // have settled rather than only at DOMContentLoaded.
    setTimeout(function () { collect(); update(); }, 1200);
    setTimeout(function () { collect(); update(); }, 3000);
  }

  if (D.readyState !== "loading") boot();
  else D.addEventListener("DOMContentLoaded", boot);
})();

/* ============================================================================
   V40.5 — A FOCUSED CONTROL IS NEVER LEFT UNDER THE PAGE'S OWN CHROME.
   Tab and Shift+Tab scroll the next control just into view — to the very edge —
   where the sticky masthead (top) or the dashboard's action bar and the WhatsApp
   invite (bottom) then cover it. Measured: the fee page's presets, the Integrity
   Score rows, the calculators' FAQ and the dashboard's controls, all focused
   behind the nav or the bar. After the browser's own scroll, if what is painted
   at the control's centre is a fixed or sticky box and not the control, the page
   moves just far enough to clear that box. Keyboard only: a click or a tap is
   never second-guessed. A full-screen layer (a gate, an open sheet) is left alone.
   Its own IIFE, for the reason V28.0 gives.
   ========================================================================== */
(function () {
  "use strict";
  var D = document, W = window, kb = false;
  // A scroller that itself takes focus drops its edge fade while focused: the fade
  // is a mask, and a mask hides everything outside the box — the focus ring with
  // it (measured: the FII/DII participant table showed 0px of its ring).
  try {
    var st = D.createElement('style'); st.id = 'mfc-focus-clear';
    st.textContent = 'html .mfx-more-r:focus-visible{-webkit-mask-image:none;mask-image:none}';
    (D.head || D.documentElement).appendChild(st);
  } catch (e) {}
  D.addEventListener('keydown', function (e) { if (e.key === 'Tab') kb = true; }, true);
  D.addEventListener('pointerdown', function () { kb = false; }, true);
  function scrollerX(el) {
    for (var p = el.parentElement; p && p !== D.body && p !== D.documentElement; p = p.parentElement) {
      var ox = getComputedStyle(p).overflowX;
      if ((ox === 'auto' || ox === 'scroll') && p.scrollWidth > p.clientWidth + 1) return p;
    }
    return null;
  }
  function clear(el, pass) {
    if (D.activeElement !== el || !el.getBoundingClientRect) return;
    var r = el.getBoundingClientRect(), vw = W.innerWidth, vh = W.innerHeight;
    if (r.width < 2 || r.height < 2 || r.bottom <= 0 || r.top >= vh) return;
    // Sideways first: in a wide table (or any row that scrolls sideways) the browser
    // leaves a half-visible control where it is, and a frozen column can sit on it
    // — measured on the Integrity Score headers. Scroll that row, not the page;
    // a second pass then clears a frozen column the first scroll uncovered.
    var sc = scrollerX(el), lo = 0, hi = 0;
    // A row with scroll snapping scrolls a focused child in and snaps on its own; a
    // second scroll from here only fights the snap (measured: the Integrity Score's
    // phone sort chips ended half past the edge). Leave its sideways scroll alone.
    var snap = sc ? getComputedStyle(sc).scrollSnapType : 'none';
    var side = !(snap && snap !== 'none');
    if (sc && side) {
      var sr = sc.getBoundingClientRect(); lo = sr.left + sc.clientLeft; hi = lo + sc.clientWidth;
      if (r.left < lo - 1 || r.right > hi + 1) {
        var before = sc.scrollLeft;
        sc.scrollLeft += r.left < lo ? r.left - lo - 8 : r.right - hi + 8;
        if (sc.scrollLeft !== before && !pass) clear(el, 1);
        return;
      }
    }
    var x = Math.min(Math.max(r.left + r.width / 2, 1), vw - 1),
        y = Math.min(Math.max(r.top + Math.min(r.height / 2, 20), 1), vh - 1);
    var hit = D.elementFromPoint(x, y);
    if (!hit || hit === el || el.contains(hit) || hit.contains(el)) return;
    if (sc && side && hit !== sc && sc.contains(hit)) {   // that row's own frozen column
      for (var b = hit; b && b !== sc; b = b.parentElement) {
        if (getComputedStyle(b).position !== 'sticky') continue;
        var fb = b.getBoundingClientRect(), was = sc.scrollLeft;
        sc.scrollLeft += (fb.left + fb.width / 2 <= r.left + r.width / 2) ? r.left - fb.right - 8 : r.right - fb.left + 8;
        if (sc.scrollLeft !== was && !pass) clear(el, 1);
        return;
      }
    }
    for (var a = hit; a && a !== D.body && a !== D.documentElement; a = a.parentElement) {
      var pos = getComputedStyle(a).position;
      if (pos !== 'fixed' && pos !== 'sticky') continue;
      if (a.contains(el) || (sc && sc.contains(a))) return;   // inside that chrome, or the row's own frozen cells
      var c = a.getBoundingClientRect();
      if (c.height > vh * 0.6) return;                // a full-screen layer, not a bar
      var dy = (c.top + c.height / 2 < vh / 2) ? r.top - c.bottom - 12 : r.bottom - c.top + 12;
      if (Math.abs(dy) > 1) W.scrollBy(0, dy);
      return;
    }
  }
  D.addEventListener('focusin', function (e) {
    if (!kb || !e.target || e.target === D.body) return;
    var el = e.target;
    setTimeout(function () { clear(el); }, 0);        // after the browser's own scroll
  }, true);
})();

/* ============================================================================
   V44.9 — ON A PHONE OR TABLET, THE BACK-TO-TOP BUTTON STEPS ASIDE ONCE YOU STOP
   SCROLLING, AND THE STICKY ORDER BAR STEPS ASIDE FOR THE OPEN MENU.
   ----------------------------------------------------------------------------
   The dashboard's own button has faded 1.4 s after the last scroll since V37.3.
   Every other page's (#back-to-top on the homepage and Strategies, the injected
   .mfc-btt on the rest) stayed on top of whatever sat under the bottom-right
   corner at every width without a gutter: "-9.02 pts" on the track record, the
   last digit of the calculator's amount box, the fee section's bars on the
   homepage, a pricing card's lines. Same rule now: shown while the page moves,
   gone 1.4 s after the last scroll, back with the next one, always shown to the
   keyboard. Below 1440px only; wider, the button sits in the page's gutter.
   The open menu panel ended a few pixels into the homepage's sticky
   "New? Start here / Get started" bar, so both sets of buttons showed at once.
   ============================================================================ */
(function () {
  var D = document, W = window;
  if (D.getElementById('mfc-btt-idle-style')) return;
  var st = D.createElement('style');
  st.id = 'mfc-btt-idle-style';
  st.textContent =
    '@media (max-width:1439px){' +
      'html .back-to-top.visible.is-idle,html .mfc-btt.visible.is-idle{opacity:0 !important;pointer-events:none !important}' +
      'html .back-to-top.visible.is-idle:focus-visible,html .mfc-btt.visible.is-idle:focus-visible{opacity:1 !important;pointer-events:auto !important}' +
    '}' +
    'html:has(.nav-links.open) .mobile-cta-bar{visibility:hidden !important}';
  (D.head || D.documentElement).appendChild(st);
  var SEL = '.back-to-top, .mfc-btt', T = 0;
  function idle() {
    D.querySelectorAll(SEL).forEach(function (b) { if (D.activeElement !== b) b.classList.add('is-idle'); });
  }
  function wake() {
    D.querySelectorAll(SEL).forEach(function (b) { b.classList.remove('is-idle'); });
    clearTimeout(T); T = setTimeout(idle, 1400);
  }
  W.addEventListener('scroll', wake, { passive: true });
  D.addEventListener('focusin', function (e) {
    var b = e.target;
    if (b && b.matches && b.matches(SEL)) { clearTimeout(T); b.classList.remove('is-idle'); }
  });
  // a restored scroll position shows the button without a scroll event
  T = setTimeout(idle, 1400);
})();

/* ── v1.3.9 — ONE MINUS SIGN ─────────────────────────────────────────────────
   The monthly publish writes the backtest falls with a hyphen ("-24.2%") and the numbers gate compares that text, so
   the page's source keeps it. Every other figure on the site has a true minus, sometimes in the same line ("Deepest
   fall -24.2% (−₹3.63 lakh on ₹15 lakh)"). Once the page's own scripts have read the figures, this changes what is
   SHOWN and nothing else. Figures there only for a script to read ([data-k], [data-src]) stay as written. */
(function () {
  var W = window, D = document;
  function run() {
    var w = D.createTreeWalker(D.body, NodeFilter.SHOW_COMMENT), c, t;
    while ((c = w.nextNode())) {
      if (!/^MF[A-Z]+:/.test(c.data)) continue;
      t = c.nextSibling;
      if (!t || t.nodeType !== 3 || !/^\s*-[\d₹]/.test(t.data)) continue;
      if (c.parentNode.matches('[data-k],[data-src]')) continue;
      t.data = t.data.replace('-', '\u2212');
    }
  }
  if (D.readyState === 'complete') run(); else W.addEventListener('load', run);
})();

/* ── THE YEAR IN THE FOOTER (v1.4.1) ───────────────────────────────────────────────────────────────────────
   Every footer has its year typed, so on 1 January they would all have been a year behind. A later year, India's,
   takes its place; the typed one stays for a browser without scripts. */
(function () {
  "use strict";
  function run() {
    var y = new Date(Date.now() + 330 * 60000).getUTCFullYear();
    [].forEach.call(document.querySelectorAll("footer"), function (f) {
      var w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT, null), n;
      while ((n = w.nextNode())) {
        var m = /©\s*(20\d\d)/.exec(n.data);
        if (m && +m[1] < y) n.data = n.data.replace(m[0], m[0].replace(m[1], y));
      }
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", run); else run();
})();
