/* ============================================================================
   MindForge Capital — site-wide strip (V9.0): since v1.3.6 it names the free portfolio
   v1.3.6 (the owner, 20 Dec 2026): the paid portfolios have no free month. The strip says "MultiAsset is
   free · a full portfolio, every month · no card", button "Start free →" (mfc-offer-sub hides at 560 px).
   ----------------------------------------------------------------------------
   Injects a slim, branded, dismissible announcement strip at the very top of the
   page (above the sticky nav, so it scrolls away while the nav stays pinned).
   Purely additive; reduced-motion safe; remembers dismissal for the session.
   One free portfolio, MultiAsset, and two paid ones.
   V24.4: the All-Access bundle is retired, so the exclusion it required is
   gone from the sub-copy and the strip no longer suppresses itself for it.
   V22.5: the strip gained a slow, infrequent "living glint" (a soft light band
   drifts across once every ~9s, then rests) — behind the copy, reduced-motion
   safe. Tasteful life on the site's topmost chrome without touching the copy.
   ========================================================================== */
(function () {
  "use strict";
  function ready(fn) {
    if (document.readyState !== "loading") fn();
    else document.addEventListener("DOMContentLoaded", fn);
  }
  /* v1.2.0 — S1/S2 (markdowns/member-retention-plan-2026-12-16.md): MEMBER MODE. A member (a dashboard token on this
     device, plus the strategy registry the dashboard writes) is never asked to sign up: the strip names their next list,
     the nav reads "My Account" and "My dashboard", every "Start … free" button opens the dashboard, and the sample's
     links go. On the homepage the welcome line and the closing section are theirs. The dashboard keeps first name,
     portfolio and done-or-not in mfc_member_v1 (no amounts, no e-mail). Off = RET_MEMBER_MODE false. */
  var RET_MEMBER_MODE = true;
  function cget(k) { try { var m = document.cookie.match(new RegExp("(?:^|;\\s*)" + k + "=([^;]*)")); return m ? decodeURIComponent(m[1]) : ""; } catch (e) { return ""; } }
  function lget(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
  function isMember() {
    if (!RET_MEMBER_MODE || !(cget("mfc_dash_token") || lget("mfc_dash_token"))) return false;
    var raw = cget("mfc_dash_strats") || lget("mfc_dash_strats"), o = {};
    try { o = JSON.parse(raw || "{}") || {}; } catch (e) {}
    return Object.keys(o).length > 0;
  }
  var MEMBER = isMember();
  function unveil() { var s = document.getElementById("mfc-mem-pre"); if (s) s.remove(); document.documentElement.setAttribute("data-member", MEMBER ? "on" : "off"); }
  if (!MEMBER) ready(unveil);
  else ready(function () {
    try {
      var D = document, W = window, M = {}; try { M = JSON.parse(lget("mfc_member_v1") || "{}") || {}; } catch (e) {}
      var MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
      // v1.4.1: India's calendar, on any device
      var DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], ist = new Date(Date.now() + 330 * 60000);
      var now = new Date(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()), nx = new Date(now.getFullYear(), now.getMonth() + 1, 1), nx2 = new Date(now.getFullYear(), now.getMonth() + 2, 1);
      function fmt(d) { return DAYS[d.getDay()] + " " + d.getDate() + " " + MON[d.getMonth()].slice(0, 3); }
      function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
      var thisMon = MON[now.getMonth()], nextMon = MON[nx.getMonth()], early = now.getDate() <= 7, late = now.getDate() >= 25;
      // what the dashboard last said was placed; a month's name alone would come back a year later
      var fresh = M.t && Date.now() - Date.parse(M.t) < 62 * 864e5, did = fresh ? M.d : "", shown = fresh ? M.l : "", one = Number(M.m) === 1;
      var exp = M.x ? new Date(M.x) : null, ended = !!exp && exp <= new Date(), endsSoon = one && exp && !ended && exp - Date.now() < 7 * 864e5;
      var inDays = Math.max(1, Math.round((nx - now) / 864e5));
      /* 1 · the strip, and on the homepage the welcome line (S2).
         v1.4.1: only list-news.json, written with each publish, knows whether a month's list is out. On the 1st it can be some
         hours late, and it can be up from about the 25th; the calendar alone said "January’s list is out" beside a dashboard
         that was still waiting for it. `news` is the newest month out ("2027-01"), or "" when it isn't known: then the
         calendar decides, as before. A one-month plan has the list it bought, so a new one is booked, not waiting. */
      function draw(news) {
        function ym(d) { return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2); }
        // the month whose list has just come out: the file says so, or this member's own dashboard has shown it
        var up = early && (!news || news >= ym(now) || shown === thisMon) ? thisMon : late && (news >= ym(nx) || shown === nextMon) ? nextMon : "";
        var got = fresh ? M.k : "";        // v1.4.7: the month whose list they have booked already: "Book it" stayed beside it
        var wait = early && !up && did !== thisMon, done = !!did && did === (up || thisMon), then = up === nextMon ? nx2 : nx, mine = !one || !shown || shown === up || (!!up && got === up);
        var dash = ["/dashboard.html", "Open my dashboard →"], book = ["/account/#plan", "Book it →"], txt, cta = dash;
        if (up && !done) { txt = "<strong>" + up + "’s list is out</strong>"; cta = mine || ended ? ["/dashboard.html", "Open it →"] : book; }
        else if (wait) { txt = "<strong>" + thisMon + "’s list is on its way</strong>"; if (one && !ended && got !== thisMon) cta = book; }
        else if (endsSoon && !up) { txt = "<strong>" + nextMon + "’s list comes out " + fmt(nx) + "</strong>"; if (got !== nextMon) cta = book; }
        else txt = "<strong>" + (ended ? "The" : "Your") + " next list: " + fmt(then) + "</strong><span class=\"mfc-offer-sub\"> · <a href=\"/account/#calendar\" style=\"color:inherit\">Add to calendar</a></span>";
        var bar = D.getElementById("mfc-offer-bar"), inner = bar && bar.querySelector(".mfc-offer-inner"), dismissed = false;
        try { dismissed = sessionStorage.getItem("mfc-offer-dismissed") === "1"; } catch (e) {}
        if (inner && !dismissed) {
          var g = inner.querySelector(".mfc-offer-gift"); if (g) g.textContent = "📅";
          var tx = inner.querySelector(".mfc-offer-text"); if (tx && tx.innerHTML !== txt) tx.innerHTML = txt;
          var a = inner.querySelector(".mfc-offer-cta"); if (a) { a.setAttribute("href", cta[0]); a.textContent = cta[1]; }
          bar.setAttribute("aria-label", "Your next list");
        }
        var back = D.getElementById("cv-back");
        if (!back) return;
        var hi = M.n ? "Welcome back, " + esc(M.n) + ". " : "Welcome back. ", bk = M.b ? esc(M.b) + " " : "", open = " <a href=\"/dashboard.html\">Open my dashboard&nbsp;&rarr;</a>";
        back.setAttribute("data-member", "1");
        back.innerHTML = done ? "Done for " + did + ". Nothing to do until <b>" + fmt(then) + "</b>." + open
          : up ? hi + up + "’s list is out." + (mine && !ended ? " It’s waiting on your dashboard: about 10 minutes. <a href=\"/dashboard.html\">Open it&nbsp;&rarr;</a>" : ended ? open : " <a href=\"/account/#plan\">Book it&nbsp;&rarr;</a>")
          : wait ? hi + thisMon + "’s list is on its way. Nothing to do until it’s out." + open
          : hi + nextMon + "’s " + bk + "list: <b>" + fmt(nx) + "</b>, in " + inDays + " day" + (inDays === 1 ? "" : "s") + "." + open;
        back.hidden = false;
      }
      draw("");
      if ((early || late) && W.fetch) {      // the only days it matters: the strip and the line keep their place, unread, until the answer (or 1.5 s)
        var hold = D.createElement("style"); hold.textContent = "#mfc-offer-bar .mfc-offer-inner,#cv-back{visibility:hidden}"; D.head.appendChild(hold);
        var show = function () { if (hold.parentNode) hold.parentNode.removeChild(hold); };
        setTimeout(show, 1500);
        fetch("/assets/list-news.json", { cache: "no-cache" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
          if (j && /^\d{4}-\d\d$/.test(j.month)) draw(j.month);
          show();
        }).catch(show);
      }
      // 2 · the nav
      Array.prototype.forEach.call(D.querySelectorAll("nav a, .footer-links a"), function (a) {
        var t = (a.textContent || "").trim(), h = a.getAttribute("href") || "";
        if (/login\.html/.test(h) && (t === "Sign In" || t === "Portfolio")) { a.setAttribute("href", "/account/"); a.textContent = "My Account"; }
        else if (a.classList.contains("nav-cta")) { a.setAttribute("href", "/dashboard.html"); a.textContent = "My dashboard"; }
      });
      // 3 · the buttons (again after load: the homepage's plan script re-points its own buttons once list-news.json arrives)
      function buttons() {
        // v1.3.9: the phone's bottom bars too: they sit outside <main> and still said "Get started" to a member
        Array.prototype.forEach.call(D.querySelectorAll("main a[href], section a[href], .mobile-cta-bar a[href], .mp-bar a[href]"), function (a) {
          if (a.closest("nav") || a.closest("#mfc-offer-bar") || a.closest(".hm2-end") || a.closest(".cv-quant-card")) return;
          var t = (a.textContent || "").replace(/\s+/g, " ").trim(), h = a.getAttribute("href") || "";
          if (a.getAttribute("data-member-cta") || (/signup\.html/.test(h) && /^(Start free|Get started|Try the routine free|Start (SmallMicro|LargeMidcap|MultiAsset|for ₹))/i.test(t))) {
            if (h !== "/dashboard.html") a.setAttribute("href", "/dashboard.html");
            if (t !== "Open my dashboard →") a.textContent = "Open my dashboard →";
            a.setAttribute("data-member-cta", "1");
          } else if (/dashboard\.html\?demo/.test(h)) {
            // v1.3.9: a link in the middle of a sentence keeps its words, and a tile that describes the dashboard keeps its text and
            // opens the member's own. (The FAQ read "can be seen on Open my Quant view → first"; two of three tiles vanished.)
            var after = a.nextSibling;
            if (after && after.nodeType === 3 && /[a-z]/i.test(after.data)) return;
            if (a.classList.contains("dp-tile")) {
              a.setAttribute("href", "/dashboard.html" + (/#quant/.test(h) ? "#quant" : "")); a.removeAttribute("data-track");
              var act = a.querySelector(".dp-ta"); if (act) act.textContent = "Open it on my dashboard →";
              return;
            }
            if (/#quant/.test(h)) { a.setAttribute("href", "/dashboard.html#quant"); a.textContent = "Open my Quant view →"; }
            else {
              a.hidden = true; a.style.setProperty("display", "none", "important");
              var li = a.parentElement;   // v1.3.9: a list item that held only this link goes too (an empty one still took its gap)
              if (li && li.tagName === "LI" && !(li.innerText || "").trim()) li.style.display = "none";
            }
          }
        });
      }
      buttons();
      Array.prototype.forEach.call(D.querySelectorAll("[data-sample-note]"), function (x) { x.hidden = true; x.style.display = "none"; });
      // v1.3.9: a portfolio page's own "Start for ₹…" buttons, when this member already holds that portfolio
      var held = {}, own = false; try { Object.keys(JSON.parse(cget("mfc_dash_strats") || lget("mfc_dash_strats") || "{}")).forEach(function (n) { held[n.replace(/\s+/g, " ").trim()] = 1; }); } catch (e) {}
      Array.prototype.forEach.call(D.querySelectorAll('button[onclick*="openRegModal("]'), function (b) {
        var nm = (/openRegModal\('([^']+)'/.exec(b.getAttribute("onclick")) || [])[1] || "";
        if (!held[nm.replace(/\s+/g, " ").trim()]) return;
        b.removeAttribute("onclick"); b.textContent = "Open my dashboard →"; own = true;
        b.addEventListener("click", function () { W.location.href = "/dashboard.html"; });
      });
      var go = D.getElementById("mctaGo"); if (go && own) go.textContent = "Open my dashboard →";
      W.addEventListener("load", function () { setTimeout(buttons, 600); setTimeout(buttons, 2500); });
      W.addEventListener("mfc-cv-change", function () { setTimeout(buttons, 0); });   // v1.4.1: the homepage's plan card is drawn again with each change
      // 4 · the homepage: the closing section (S2)
      var end = D.querySelector(".hm2-end");
      if (end) {
        var h2 = end.querySelector("h2"), lead = end.querySelector(".hm2-lead"), lab = end.querySelector(".section-label");
        if (lab) lab.textContent = "For members";
        if (h2) h2.textContent = "Your month, on one page.";
        if (lead) lead.textContent = "Your list, what you hold and your next 1st are on your dashboard. Your plan and receipts are on your account page.";
        Array.prototype.forEach.call(end.querySelectorAll(".cv2-nextw, .cv-free-link, .cv-nocard, .cv-next-line, .cv-net, noscript, [data-cv2-sample], .cv2-cal"), function (x) { x.hidden = true; x.style.display = "none"; });
        var m = end.querySelector("[data-cv-main]"); if (m) { m.setAttribute("href", "/dashboard.html"); m.textContent = "Open my dashboard →"; m.setAttribute("data-member-cta", "1"); }
      }
      document.documentElement.setAttribute("data-member", "on");
    } catch (e) {}
    unveil();
  });
  ready(function () {
    /* V44.3 — the bar is now in the page's own markup, styled by mfc-finish.css, and its ×
       carries its own onclick, so it works before this deferred file has arrived. A small
       inline script ahead of it hides it for a session that has dismissed it. All that is
       left to do here is remove it for good in that case, and build it on a page that has
       not been given the markup. */
    var existing = document.getElementById("mfc-offer-bar"), dismissed = false;
    try { dismissed = sessionStorage.getItem("mfc-offer-dismissed") === "1"; } catch (e) {}
    if (dismissed) { if (existing && existing.parentNode) existing.parentNode.removeChild(existing); return; }
    if (existing) return;
    if (MEMBER) return;   // v1.2.0 — a member is never shown the offer

    var onSignup = /signup\.html$/i.test(location.pathname);
    /* V37.7 — THE CTA WAS RELATIVE, AND FIVE SURFACES ARE NOT AT THE ROOT.
       `href="signup.html"` resolves against the CURRENT directory, so on every
       subdirectory page that carries this strip — /scores/, /screener/,
       /fii-dii/, /factor-report/ and the 28 stock-directory pages — the site's
       primary conversion CTA pointed at /<dir>/signup.html and returned 404.
       Verified against production before the change: /scores/signup.html and
       /screener/signup.html both 404. Root-absolute is the only form that is
       correct from every depth, and it is what the shared code already uses for
       /disclosures.html. */

    var bar = document.createElement("div");
    bar.id = "mfc-offer-bar";
    bar.setAttribute("role", "region");
    bar.setAttribute("aria-label", "Launch offer");
    bar.innerHTML =
      '<div class="mfc-offer-inner">' +
        '<span class="mfc-offer-gift" aria-hidden="true">🎁</span>' +
        '<span class="mfc-offer-text"><strong>MultiAsset is free</strong><span class="mfc-offer-sub"> · a full portfolio, every month · no card</span></span>' +
        (onSignup ? "" : '<a class="mfc-offer-cta" href="/signup.html?strategy=multiasset">Start free →</a>') +
        '<button class="mfc-offer-x" type="button" aria-label="Dismiss offer">×</button>' +
      "</div>";

    document.body.insertBefore(bar, document.body.firstChild);

    var x = bar.querySelector(".mfc-offer-x");
    if (x) x.addEventListener("click", function () {
      bar.parentNode && bar.parentNode.removeChild(bar);
      try { sessionStorage.setItem("mfc-offer-dismissed", "1"); } catch (e) {}
    });
  });

  // V21.0: reflect an active member session in the nav. When a dashboard token is
  // stored on this device, the public "Sign In" link becomes a direct "Portfolio"
  // link (→ dashboard.html) so a signed-in member is never bounced back through the
  // login page while browsing the marketing / tool pages. Runs independently of the
  // offer strip above. Text-scoped to the "Sign In" link only (the dashboard's own
  // nav has "My Account"/"Sign out" and never loads this script). Path-safe: it
  // rewrites only the "login.html" segment, preserving the href's prefix/domain, so
  // it works from both root pages (login.html) and the absolute-URL subdir tool
  // pages. Self-healing: a stale token is cleared by the dashboard on Access Denied,
  // so the label reverts to "Sign In" on the next load. Label is "Portfolio" (not
  // "Dashboard") — measured to render at the SAME width as "Sign In", so the tuned
  // one-line nav (V19.6) never overflows at its tightest desktop width (~1025px);
  // it also ties to the hero's "engineers your portfolio".
  ready(function () {
    // V21.2: check the cookie (the dashboard's primary session store) first, then
    // localStorage — so the nav reflects the session even when localStorage is blocked.
    var signedIn = false;
    try { signedIn = /(?:^|;\s*)mfc_dash_token=[^;]/.test(document.cookie); } catch (e) {}
    if (!signedIn) { try { signedIn = !!localStorage.getItem("mfc_dash_token"); } catch (e) {} }
    if (!signedIn || MEMBER) return;
    var links = document.querySelectorAll('nav a[href*="login.html"]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      if ((a.textContent || "").trim() === "Sign In") {
        a.setAttribute("href", (a.getAttribute("href") || "login.html").replace(/login\.html/, "dashboard.html"));
        a.textContent = "Portfolio";
      }
    }
  });
})();
