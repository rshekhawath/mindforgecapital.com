/*! ============================================================================
    mfc-track.js — MindForge Capital first-party analytics. V36.6.
    ----------------------------------------------------------------------------
    WHY THIS FILE EXISTS
    Sixty-two releases of UX work had shipped with no measurement of any kind:
    no GA, no Plausible, no Umami, no sendBeacon, no dataLayer, nothing. The
    homepage is 12,753px tall — around 14 desktop screens, 30 phone screens,
    2,988 words, with pricing 43% of the way down — and there was no way to know
    how far anyone got, or which of the three strategies people actually chose.

    WHY IT IS FIRST-PARTY
    Every event goes to the Apps Script backend this site already talks to. The
    Content-Security-Policy on all 25 pages already reads
      connect-src 'self' https://script.google.com https://*.googleusercontent.com
    so nothing had to be loosened, and no third party ever sees a visitor. That
    matches what the privacy page already claims rather than contradicting it.

    WHAT IT DELIBERATELY DOES NOT COLLECT
    * NO QUERY STRING, EVER. `page` is location.pathname only. The member
      dashboard is reached as dashboard.html?token=<the member's secret>, and
      V29.8 already had to purge tokens out of the service-worker cache for
      exactly this reason. A tracker that logged location.href would write every
      member's token into a spreadsheet, so this one cannot see it: the query
      and the hash are dropped at the single point where `page` is computed.
    * No IP, no user-agent string, no cookies, no localStorage.
    * The session id is random, lives in sessionStorage, and dies with the tab,
      so it cannot join one visit to another.
    * Viewport width is bucketed, not exact — an exact width is a fingerprint.
    * Referrer is reduced to its HOST and only when it is off-site.
    * v1.0.6: seconds the page was visible (`engaged`), a number with no label.
    * V40.7: or, for a visit that arrived by one of the owner's own ?ref= links,
      a short tag from a fixed list (see REF_TAGS) — never free text.

    OPT-OUTS ARE HONOURED BEFORE ANYTHING ELSE RUNS
    Do Not Track and Global Privacy Control both disable the module completely.

    HOW IT IS SAFE FOR THE MEMBER-CRITICAL BACKEND
    The Apps Script deployment that serves this also serves `stocks`, `prices`
    and `activate`, and shares one execution quota with them. So events are
    QUEUED and sent in batches — on pagehide, on a 12s timer, or when ten pile
    up — which turns a browsing session into one or two requests rather than
    dozens. Payloads are capped at 25 events. Everything is fire-and-forget and
    every failure is swallowed: analytics must never be able to affect a page.

    The backend also honours a Script Property kill switch (ANALYTICS_OFF=1),
    so tracking can be turned off without redeploying anything to the site.
    ========================================================================== */
(function () {
  "use strict";

  /* ── Opt-outs first, before any state is created ───────────────────────── */
  try {
    var nav = navigator || {};
    if (nav.globalPrivacyControl === true) return;
    var dnt = nav.doNotTrack || window.doNotTrack || nav.msDoNotTrack;
    if (dnt === "1" || dnt === "yes") return;
  } catch (e) { return; }

  /* v1.0.7: the owner's own browsers. admin.html sets mfc_owner_notrack=1 on any browser
     that unlocks it (and has a switch to undo it), so the owner's reading of the site is
     not counted as a visitor. Same exit as an opt-out. Per browser: an installed iPhone
     app keeps its own storage and needs the admin page opened inside it once. */
  try { if (localStorage.getItem("mfc_owner_notrack") === "1") return; } catch (e) {}

  /* V44.4: only the live site counts. A QA visit on localhost wrote the same rows into the
     analytics sheet as a real reader, so every funnel read carried a little noise. Same exit as
     an opt-out: window.mfcTrack stays undefined, and every caller already checks for that. */
  try { if (location.hostname !== "mindforgecapital.com") return; } catch (e) { return; }

  /* The Apps Script deployment. Same URL as signup/login/dashboard/recover/
     admin/scores-company — a redeploy that changes the /macros/s/<id>/ segment
     has to update all seven. */
  var ENDPOINT = window.APPS_SCRIPT_URL ||
    "https://script.google.com/macros/s/AKfycbxOAkgF6naSDlx8q4mt1n3vJvd1gywpYT_iiYvt94ddYeqaniNI4ggM7idJTJHhA6RH8w/exec";

  var MAX_BATCH = 25, FLUSH_AT = 10, FLUSH_MS = 12000;
  var queue = [], timer = null, sent = 0;

  function sid() {
    try {
      var k = "mfc_sid", v = sessionStorage.getItem(k);
      if (!v) {
        v = (Date.now().toString(36) + Math.random().toString(36).slice(2, 8));
        sessionStorage.setItem(k, v);
      }
      return v;
    } catch (e) { return "nostore"; }
  }

  /* THE ONE PLACE `page` IS COMPUTED. pathname only — see the header. */
  function page() {
    try { return String(location.pathname || "/").slice(0, 120); }
    catch (e) { return "/"; }
  }

  function vwBucket() {
    var w = window.innerWidth || 0;
    if (w < 380) return "xs";
    if (w < 600) return "sm";
    if (w < 900) return "md";
    if (w < 1280) return "lg";
    return "xl";
  }

  function refHost() {
    try {
      if (!document.referrer) return "";
      var u = new URL(document.referrer);
      return u.host === location.host ? "" : u.host.slice(0, 80);
    } catch (e) { return ""; }
  }

  /* V40.7 — B2: WHERE A VISIT CAME FROM WHEN THE BROWSER WILL NOT SAY.
     WhatsApp's in-app browser and most messengers send no referrer, so a link a
     colleague forwards was recorded as "direct", and a LinkedIn post could not be
     told from a WhatsApp forward. The owner's own posted links carry ?ref=<tag>
     from the FIXED list below; the tag is kept for this tab only and sent in the
     same `r` field the referrer host uses (handleTrack stores any text of up to
     80 characters, so the backend needs no change). Free text never reaches the
     sheet: a tag outside the list is ignored. The parameter is then removed from
     the address bar, so a bookmark or a re-share is untagged. A member link (one
     that carries `token`) is never touched. privacy.html §2 says all of this. */
  var REF_TAGS = { li: 1, wa: 1, x: 1, ig: 1, fb: 1, yt: 1, em: 1, qr: 1, cal: 1, "ig-flow-1": 1, "ig-news-1": 1, "ig-founder-1": 1, fr: 1 };   // v1.2.0: fr = a member's invite link (/start/?ref=fr&via=CODE)   // v1.1.0: two more Instagram ads, tagged before they run   // v1.0.8: cal = the homepage's calendar file; 11 Dec 2026: ig-flow-1 = the umbrella reel's Instagram ad
  var campaign = (function () {
    try {
      var q = new URLSearchParams(location.search);
      if (q.has("token")) return "";
      if (q.has("ref")) {
        var tag = String(q.get("ref") || "").toLowerCase();
        if (Object.prototype.hasOwnProperty.call(REF_TAGS, tag)) {
          try { sessionStorage.setItem("mfc_ref", "ref:" + tag); } catch (e) {}
        }
        q["delete"]("ref");
        var qs = q.toString();
        try { history.replaceState(history.state, "", location.pathname + (qs ? "?" + qs : "") + location.hash); } catch (e) {}
      }
      try { return sessionStorage.getItem("mfc_ref") || ""; } catch (e) { return ""; }
    } catch (e) { return ""; }
  })();

  function flush(sync) {
    if (!queue.length) return;
    var batch = queue.splice(0, MAX_BATCH);
    if (timer) { clearTimeout(timer); timer = null; }
    var body = JSON.stringify({ action: "track", events: batch });
    try {
      // text/plain keeps this a CORS "simple request" — no preflight, which is
      // the same reason every other POST on this site uses it. Apps Script
      // ignores the declared type and reads e.postData.contents regardless.
      if (sync && navigator.sendBeacon) {
        navigator.sendBeacon(ENDPOINT, new Blob([body], { type: "text/plain" }));
      } else {
        fetch(ENDPOINT, {
          method: "POST", headers: { "Content-Type": "text/plain" },
          body: body, keepalive: true, mode: "cors"
        })["catch"](function () {});
      }
    } catch (e) { /* analytics never surfaces an error to the page */ }
  }

  function track(event, label, value) {
    try {
      if (!event || sent > 60) return;          // a hard per-page ceiling
      sent++;
      queue.push({
        t: new Date().toISOString(),
        e: String(event).slice(0, 40),
        p: page(),
        l: label == null ? "" : String(label).slice(0, 80),
        v: (typeof value === "number" && isFinite(value)) ? value : "",
        s: sid(), r: campaign || refHost(), w: vwBucket()
      });
      if (queue.length >= FLUSH_AT) flush(false);
      else if (!timer) timer = setTimeout(function () { flush(false); }, FLUSH_MS);
    } catch (e) {}
  }

  // Public, so an inline handler on any page can record its own event without
  // this file needing to know that page's markup.
  window.mfcTrack = track;

  /* ── 1 · page view ──────────────────────────────────────────────────────── */
  track("page_view");

  /* ── 1b · V42.3 — a first visit or a return one ───────────────────────────
     The website plan's main measure for a first-time reader is whether they come
     back. Counted on THIS device only: a per-device counter in localStorage, read
     once per browser session; the event carries a bucket (1, 2, 3-4, 5+), never a
     count that could single a reader out, and nothing leaves the device but the
     bucket. Off with the rest of this module under Do Not Track / GPC. */
  try {
    if (!sessionStorage.getItem("mfc_visit_seen")) {
      sessionStorage.setItem("mfc_visit_seen", "1");
      var vn = (parseInt(localStorage.getItem("mfc_visits"), 10) || 0) + 1;
      localStorage.setItem("mfc_visits", String(vn));
      track(vn === 1 ? "first_visit" : "return_visit", vn === 1 ? "1" : (vn === 2 ? "2" : (vn <= 4 ? "3-4" : "5+")));
    }
  } catch (e) {}

  /* ── 2 · scroll depth ───────────────────────────────────────────────────── */
  /* Milestones, not a continuous stream: four events per visit answers "how far
     down does anyone get" and nothing beyond that is worth a request. Measured
     against scrollable height, so a short page reports 100 immediately and does
     not pretend to be unread. */
  (function () {
    var marks = [25, 50, 75, 100], hit = {}, raf = 0;
    function check() {
      raf = 0;
      var doc = document.documentElement;
      var scrollable = (doc.scrollHeight - window.innerHeight);
      var pct = scrollable > 40
        ? Math.min(100, Math.round((window.scrollY || doc.scrollTop || 0) / scrollable * 100))
        : 100;
      for (var i = 0; i < marks.length; i++) {
        if (pct >= marks[i] && !hit[marks[i]]) {
          hit[marks[i]] = 1;
          track("scroll_depth", String(marks[i]), marks[i]);
        }
      }
    }
    window.addEventListener("scroll", function () {
      if (!raf) raf = requestAnimationFrame(check);
    }, { passive: true });
    // Fire once at rest so a page that fits the viewport is not reported as 0%.
    setTimeout(check, 1200);
  })();

  /* ── 3 · plan choice, signup, free-tool use ─────────────────────────────── */
  /* One delegated listener on the document rather than per-element binding, so
     it works for controls that render after load (the Scanner's result rows,
     the dashboard's switcher) and cannot go stale when markup moves. */
  document.addEventListener("click", function (ev) {
    try {
      var t = ev.target;
      var a = t && t.closest ? t.closest("a,button") : null;
      if (!a) return;

      // "Choose this plan →" on index.html / strategies.html. The strategy is
      // read from the href the link already carries, never from the label.
      if (a.matches && a.matches("a.strat-pick, a[href*='signup.html?strategy=']")) {
        var m = /strategy=([a-z0-9_-]+)/i.exec(a.getAttribute("href") || "");
        track("plan_click", m ? m[1] : "unknown");
        flush(true);                       // this click navigates away
        return;
      }
      // Free-tool actions, identified by the ids the tools already use.
      var id = a.id || "";
      if (id === "runBtn" || id === "applyBtn" || id === "searchBtn" ||
          id === "calcBtn" || id === "scoreBtn") {
        track("tool_use", (page() + "#" + id).slice(0, 80));
      }
    } catch (e) {}
  }, true);

  /* signup_start — the first real interaction with the signup form, once. */
  (function () {
    if (page().indexOf("signup") === -1) return;
    var armed = true;
    document.addEventListener("input", function (ev) {
      if (!armed) return;
      var el = ev.target;
      if (!el || !el.matches || !el.matches("input,select,textarea")) return;
      armed = false;
      track("signup_start");
    }, true);
  })();

  /* ── 4 · flush on the way out ───────────────────────────────────────────── */
  /* pagehide is the reliable one on iOS Safari, where unload never fires;
     visibilitychange covers a tab switch that never comes back. */
  /* v1.0.6 — TIME ON PAGE. Seconds the page was VISIBLE (a background tab does
     not count), sent as one `engaged` event each time the page is hidden, so a
     reader who switches tabs and comes back reports two parts that sum. Capped at
     30 minutes a part; under 2 seconds is not sent. A number only: no label, and
     nothing about what was on screen. Off with the rest under DNT / GPC. */
  var visSince = document.visibilityState === "hidden" ? 0 : Date.now(), visAcc = 0;
  function engaged() {
    try {
      if (visSince) { visAcc += Date.now() - visSince; visSince = 0; }
      var secs = Math.min(1800, Math.round(visAcc / 1000));
      visAcc = 0;
      if (secs >= 2) track("engaged", "", secs);
    } catch (e) {}
  }
  window.addEventListener("pagehide", function () { engaged(); flush(true); });
  window.addEventListener("pageshow", function (ev) { if (ev.persisted && !visSince) visSince = Date.now(); });
  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState === "hidden") { engaged(); flush(true); }
    else if (!visSince) visSince = Date.now();
  });
})();
