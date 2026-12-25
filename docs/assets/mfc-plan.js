/* MindForge — one visitor, one plan, on every page they open next (v1.1.0).
   A visitor from an ad reads the site inside Instagram's own browser, which keeps its own memory: what they chose there is gone
   the moment they open the site in Chrome or Safari. So the plan travels in the link.

   1  THE PLAN       an amount and a portfolio, kept in this browser (mfc_cv_amt, mfc_cv_pick) and carried by links as
                     ?p=sm.15 (SmallMicro, Rs 15 lakh) and &amt=1500000. Nothing personal ever goes in a link.
   2  KEEPING IT     [data-mp="wa-self"], [data-mp="wa-friend"], [data-mp="gcal"]: WhatsApp and Google Calendar, filled in here
   3  THE CHECK      [data-mp="check"]: the registration number, a Copy button, the row to look for, then SEBI's own list
   4  WHAT HAPPENED  [data-mp-burn]: "Which of these happened to you?", one answer at a time, remembered on this device
   5  THE LIST       .mp-five [data-mp-list]: five real names, open to everyone; [data-mp-news]: what changed since last month,
                     from assets/list-news.json (written at each publish by runner/list_news.py)
   6  THE SAMPLE     a[data-mp-sample]: the sample dashboard, on the view that answers what happened to them

   Every figure is read off the page's machine-written markers (MFSTAT, MFRISK). Linked by /, /start/, signup.html and
   dashboard.html. No dependencies; every part stands down by itself when its markup is missing. */
(function () {
  'use strict';
  var W = window, D = document, R = D.documentElement;
  if (W.mfcPlan) return;
  var P = W.mfcPlan = {}, UA = navigator.userAgent || '', AMT = 'mfc_cv_amt', PICK = 'mfc_cv_pick', SITE = 'https://mindforgecapital.com';
  P.inApp = /Instagram/.test(UA) ? 'Instagram' : /FBAN|FBAV|FB_IAB/.test(UA) ? 'Facebook' : '';
  P.NAME = { sm: 'SmallMicro 500', lm: 'LargeMidcap 250', ma: 'MultiAsset', both: 'SmallMicro 500 and LargeMidcap 250' };
  P.SLUG = { sm: 'smallmicro', lm: 'largemidcap', ma: 'multiasset' };

  function $$(q, r) { return [].slice.call((r || D).querySelectorAll(q)); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) {} return null; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function T(e, l, v) {                        // an event raised before mfc-track.js has arrived waits for the load event
    try {
      if (W.mfcTrack) W.mfcTrack(e, l, v);
      else if (D.readyState !== 'complete') W.addEventListener('load', function () { try { if (W.mfcTrack) W.mfcTrack(e, l, v); } catch (_) {} }, { once: true });
    } catch (_) {}
  }
  P.ls = ls; P.esc = esc; P.track = T;

  /* ── 1 · the plan ─────────────────────────────────────────────────────────────────────────────── */
  function okAmt(a) { return a >= 50000 && a <= 1e10; }
  P.amt = function () { var a = parseInt(ls(AMT), 10); return okAmt(a) ? a : 0; };
  P.pick = function () { var k = ls(PICK); return P.NAME[k] ? k : ''; };
  P.set = function (o) {
    if (o.amt != null && okAmt(+o.amt)) ls(AMT, String(Math.round(+o.amt)));
    if (o.pick && P.NAME[o.pick]) ls(PICK, o.pick);
    P.sync();
  };
  P.code = function (k, a) {                   // 'sm.15', 'lm.2.5'
    k = k || P.pick() || 'sm'; a = a || P.amt() || 1500000;
    return k + '.' + String(Math.round(a / 1000) / 100).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
  };
  P.parse = function (s) {
    var m = /^(sm|lm|ma|both)\.(\d{1,5}(?:\.\d{1,2})?)$/.exec(String(s || '')), a = m ? Math.round(parseFloat(m[2]) * 1e5) : 0;
    return m && okAmt(a) ? { pick: m[1], amt: a } : null;
  };
  P.lakh = function (x) {
    if (x >= 1e7) return '₹' + String(Math.round(x / 1e5) / 100) + ' crore';
    if (x < 1e5) return P.inr(Math.round(x / 100) * 100);      // v1.4.6: a fall of ₹12,100 read "₹0.12 lakh"
    return '₹' + (Math.round(x / 1e3) / 100).toFixed(2).replace(/\.?0+$/, '') + ' lakh';
  };
  P.inr = function (x) { x = Math.round(x); var s = String(Math.abs(x)), l = s.slice(-3), r = s.slice(0, -3); return (x < 0 ? '−' : '') + '₹' + (r ? r.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' + l : l); };

  /* the next list: the 1st of next month, by India's calendar (v1.4.1: it was this phone's) */
  function ist() { var t = new Date(Date.now() + 330 * 60000); return new Date(t.getUTCFullYear(), t.getUTCMonth(), t.getUTCDate(), t.getUTCHours(), t.getUTCMinutes()); }
  P.next = (function () {
    var n = ist(), d = new Date(n.getFullYear(), n.getMonth() + 1, 1), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate());
    var MO = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
    var DY = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'], SH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    var days = Math.round((d - t0) / 864e5);
    return { date: d, days: days, soon: days <= 4, late: n.getDate() >= 25, month: MO[d.getMonth()], now: MO[n.getMonth()], day: DY[d.getDay()],
             text: DY[d.getDay()].slice(0, 3) + ' 1 ' + SH[d.getMonth()], long: DY[d.getDay()] + ' 1 ' + MO[d.getMonth()], dom: n.getDate() };
  })();

  var FIRST = P.next.text.replace(/ /g, '\u00a0');   // 'Fri 1 Jan' on one line, whatever turn() makes of P.next.text below

  /* the page's own machine-written falls: { dd: 24.2, uw: 16 } */
  var FIG = {};
  P.fig = function (k) {
    if (FIG[k]) return FIG[k];
    var H = R.innerHTML, g = function (re) { var m = H.match(re); return m ? parseFloat(String(m[1]).replace(/[^0-9.]/g, '')) : null; };
    return (FIG[k] = { dd: g(new RegExp('<!--MFSTAT:' + k + ':max_dd-->([^<]*)<!--')), uw: g(new RegExp('<!--MFRISK:' + k + ':underwater-->([^<]*)<!--')) });
  };

  /* ── 2 · keeping it ───────────────────────────────────────────────────────────────────────────── */
  P.selfText = function () {
    var k = P.pick() || 'sm', a = P.amt() || 1500000, f = k === 'both' ? {} : P.fig(k);
    return 'My MindForge plan, to look at later: ' + P.NAME[k] + ' on ' + P.lakh(a) + '. Next list: ' + P.next.text + '.' +
      (f.dd ? ' Worst fall in the test: −' + P.lakh(a * f.dd / 100) + (f.uw ? ', ' + f.uw + ' months to get back.' : '.') : '') +
      '\n\n' + SITE + '/?p=' + P.code() + '&ref=wa';
  };
  P.friendText = function () {
    return 'Can you look at this before I decide? It’s a monthly list of stocks you buy in your own account, from a SEBI-registered analyst, for a flat fee. ' +
      'The worst fall in their test is on the page too. What do you think?\n\n' + SITE + '/start/?p=' + P.code() + '&ref=wa';
  };
  P.waUrl = function (kind) { return 'https://wa.me/?text=' + encodeURIComponent(kind === 'friend' ? P.friendText() : P.selfText()); };
  P.gcalUrl = function () {                    // 7:00 to 7:15 pm in India on the next 1st, in Google's own page: it works inside Instagram, a file may not
    var d = P.next.date, ymd = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + '01';
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('MindForge list day: about 10 minutes') +
      '&dates=' + ymd + 'T133000Z/' + ymd + 'T134500Z&details=' +
      encodeURIComponent('A new MindForge list comes out today. If your plan includes it, open your dashboard and place it. If not, today is the day to start or renew. ' + SITE + '/?p=' + P.code() + '&ref=cal');
  };
  var TURN = '';                               // 'early' | 'late' | '': turn(), below
  P.sync = function () {
    $$('a[data-mp="wa-self"]').forEach(function (a) { a.href = P.waUrl('self'); });
    $$('a[data-mp="wa-friend"]').forEach(function (a) { a.href = P.waUrl('friend'); });
    $$('a[data-mp="gcal"]').forEach(function (a) { a.href = P.gcalUrl(); });
    /* from the 25th a 1-month paid plan starts with the next list (signup.html, nextOne()) */
    $$('[data-mp-startline]').forEach(function (e) { e.textContent = TURN === 'early' ? 'Start now and you get ' + P.next.month + '’s list, just out.' : P.next.late ? 'Start now and a 1\u2011month plan begins with ' + P.next.month + '’s list, on ' + P.next.text + '.' : 'Start now and you get the current one too.'; });
    /* v1.4.5: and so say the paid cards, the steps at the foot of the page and /start/. They promised every paid plan "within 24 hours", all month */
    var wait = P.next.late && TURN !== 'early';
    $$('[data-mp-opens]').forEach(function (e) {
      if (e._mp == null) e._mp = e.textContent;
      e.textContent = !wait ? e._mp : e.getAttribute('data-mp-opens') === 'card' ? 'a 1\u2011month plan opens ' + FIRST : '; a 1\u2011month plan bought now, with ' + P.next.month + '’s list on ' + FIRST;
    });
    /* links that should carry the amount to the next page */
    var amt = P.amt(), A = amt || 1500000, k = P.pick(), kk = k === 'both' ? 'sm' : k;
    $$('[data-mp-amt]').forEach(function (e) { var b = e.closest && e.closest('[data-k]'); e.textContent = P.lakh(amtFor(b ? b.getAttribute('data-k') : 'sm')); });
    $$('[data-mp-amtset]').forEach(function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-mp-amtset') === A)); });
    $$('[data-mp-fall]').forEach(function (e) { var f = P.fig(e.getAttribute('data-mp-fall')); if (f.dd) e.textContent = P.inr(-A * f.dd / 100); });
    $$('a[data-mp-start]').forEach(function (a) {
      if (a.getAttribute('data-member-cta')) return;      // v1.4.1: a member's "Open my dashboard" keeps leading there (mfc-offer.js)
      var w = a.getAttribute('data-mp-start') === 'watch', q = a.getAttribute('data-mp-k') || kk;
      a.href = '/signup.html?strategy=' + (w ? 'multiasset&watch=1' : P.SLUG[q || 'sm']);
    });
    $$('a[data-mp-sample]').forEach(function (a) { a.href = '/dashboard.html?demo=' + (a.getAttribute('data-mp-sample') || P.sampleView()) + '&book=' + (kk === 'lm' ? 'lm' : 'sm'); });
    /* inside Instagram, the address itself keeps the plan: "Open in browser" then opens the same plan in Chrome or Safari */
    if (P.inApp && k && amt && /^\/(start\/)?(index\.html)?$/.test(location.pathname)) {
      try { var q = new URLSearchParams(location.search); q.set('p', P.code()); history.replaceState(history.state, '', location.pathname + '?' + q + location.hash); } catch (e) {}
    }
  };
  (function () {                               // a link that carries a plan restores it here (the homepage does this itself, before it draws)
    try {
      var q = new URLSearchParams(location.search), p = P.parse(q.get('p')), a = parseInt(q.get('amt'), 10), hit = false;
      if (p) { ls(PICK, p.pick); ls(AMT, String(p.amt)); hit = true; if (!P.inApp) q['delete']('p'); }
      if (okAmt(a)) { ls(AMT, String(a)); hit = true; q['delete']('amt'); }
      if (hit) { q = q.toString(); history.replaceState(history.state, '', location.pathname + (q ? '?' + q : '') + location.hash); }
    } catch (e) {}
  })();
  W.addEventListener('mfc-cv-change', function () { P.sync(); });   // the homepage's own controls

  /* ── 3 · the check ────────────────────────────────────────────────────────────────────────────── */
  var REG = 'INH000032179', SEBI = 'https://www.sebi.gov.in/sebiweb/other/OtherAction.do?doRecognisedFpi=yes&intmId=14', dlg = null, back = null;
  P.check = function (from) {
    if (!dlg) {
      dlg = D.createElement('dialog'); dlg.className = 'mp-sheet'; dlg.setAttribute('aria-labelledby', 'mp-check-h');
      dlg.innerHTML = '<div class="mp-sheet-in"><button type="button" class="mp-x" aria-label="Close">&times;</button>' +
        '<h2 id="mp-check-h">Check it yourself</h2>' +
        '<p class="mp-num"><span>SEBI registration number</span><b>' + REG + '</b><button type="button" class="mp-copy">Copy</button></p>' +
        '<ol class="mp-ol"><li>Open SEBI’s list. It’s long, and made for a computer.</li><li>Paste the number into the box marked <b>Registration No.</b>, then tap <b>Go</b>.</li><li>You should see this row:</li></ol>' +
        '<div class="mp-row" role="img" aria-label="The row on SEBI’s list: name Sagar Shekhawath, registration number ' + REG + ', valid from 13 November 2026, perpetual">' +
        '<span><i>Name</i><b>Sagar Shekhawath</b></span><span><i>Registration No.</i><b>' + REG + '</b></span><span><i>Validity</i><b>Nov 13, 2026 - Perpetual</b></span></div>' +
        '<a class="mp-btn is-main" href="' + SEBI + '" target="_blank" rel="noopener noreferrer" data-mp-sebi>Open SEBI’s list&nbsp;&#8599;</a>' +
        '<p class="mp-fine">If the number or the name is different, don’t trust the page that sent you there. That goes for ours too.</p></div>';
      D.body.appendChild(dlg);
      var close = function () { try { dlg.close(); } catch (e) { dlg.removeAttribute('open'); } };
      dlg.addEventListener('click', function (e) { if (e.target === dlg || (e.target.closest && e.target.closest('.mp-x'))) close(); });
      dlg.addEventListener('close', function () { if (back) try { back.focus(); } catch (e) {} });
      var cp = dlg.querySelector('.mp-copy');
      cp.addEventListener('click', function () {
        var done = function () { cp.textContent = 'Copied'; setTimeout(function () { cp.textContent = 'Copy'; }, 2000); };
        var old = function () { var t = D.createElement('textarea'); t.value = REG; t.style.cssText = 'position:fixed;left:-99px;top:0'; dlg.appendChild(t); t.select(); try { D.execCommand('copy'); done(); } catch (e) {} t.remove(); };
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(REG).then(done, old); else old();
      });
    }
    back = from || D.activeElement;
    try { dlg.showModal(); } catch (e) { dlg.setAttribute('open', ''); }
    T('cta_click', 'check_sebi');
  };

  /* ── 4 · "Which of these happened to you?" ────────────────────────────────────────────────────── */
  var BURN = ['tips', 'fno', 'course', 'fund', 'top', 'none'];
  function burn(box, k, quiet) {
    $$('[data-mp-burn]', box).forEach(function (b) { b.setAttribute('aria-expanded', b.getAttribute('data-mp-burn') === k ? 'true' : 'false'); });
    $$('[data-mp-burn-a]', box).forEach(function (a) { a.hidden = a.getAttribute('data-mp-burn-a') !== k; });
    if (k) { ls('mfc_burn', k); P.sync(); }
    if (k && !quiet) T('burn_chip', k);
  }
  P.burn = function () { var b = ls('mfc_burn'); return BURN.indexOf(b) < 0 ? '' : b; };
  /* which view of the sample answers that memory: the list day, the bad month, or the calm one */
  P.sampleView = function () { return { tips: 'first', course: 'first', fno: 'bad', top: 'bad' }[P.burn()] || 'day'; };

  /* ── 5 · this month's list, in one line ───────────────────────────────────────────────────────── */
  var newsP = null;
  P.news = function () {
    if (!newsP) newsP = fetch('/assets/list-news.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    return newsP;
  };

  /* v1.4.1: the list after the one that is out ("Mon 1 Feb" once January's is up, even on 28 Dec). '' when this month's own list
     has not come yet, so no page names a day it is not coming on. */
  P.after = function (j) {
    var m = /^(\d{4})-(\d\d)$/.exec((j && j.month) || ''); if (!m) return P.next.text;
    var d = new Date(+m[1], +m[2], 1);
    return d <= ist() ? '' : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getDay()] + ' 1 ' + MON[d.getMonth()].slice(0, 3);
  };

  /* five real names from the list in force, and what became of last month's five. The names are in the page (MFTOP markers);
     the counts are in list-news.json, and a count that isn't known yet is left out, never guessed */
  var WORD = ['none', 'one', 'two', 'three', 'four', 'five'], MON = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  P.month = function (j) { var m = /^\d{4}-(\d\d)$/.exec((j && j.month) || ''); return m ? MON[+m[1] - 1] || '' : ''; };
  /* v1.3.9: the reader's own amount, else the size recommended for the list shown (it said ₹15 lakh beside the ₹10 lakh LargeMidcap sample) */
  function amtFor(k) { return P.amt() || (k === 'lm' ? 1000000 : 1500000); }
  function five(box, k) {
    $$('[data-mp-list]', box).forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mp-list') === k)); });
    $$('[data-mp-names]', box).forEach(function (o) { o.hidden = o.getAttribute('data-mp-names') !== k; });
    $$('[data-mp-listname]', box).forEach(function (e) { e.textContent = P.NAME[k].replace(' ', '\u00a0'); });
    $$('a[data-mp-start]', box).forEach(function (a) { a.setAttribute('data-mp-k', k); });
    box.setAttribute('data-k', k);
    $$('[data-mp-amt]', box).forEach(function (e) { e.textContent = P.lakh(amtFor(k)); });
    P.news().then(function (j) {
      if (box.getAttribute('data-k') !== k) return;
      var f = (j[k] && j[k].five) || {}, mo = P.month(j), line = $$('[data-mp-news]', box)[0];
      if (mo) $$('[data-mp-month]', box).forEach(function (e) { e.textContent = mo + '’s'; });
      if (line && f.stayed != null && f.left != null) line.textContent = 'Last month’s five: ' + (f.left === 0 ? 'all five stayed' : f.stayed === 0 ? 'all five left' : WORD[f.stayed] + ' stayed, ' + WORD[f.left] + ' left') + '. ' + (P.after(j) ? 'The next list comes out on ' + P.after(j) + '.' : 'The next list is due any day now.');
      else if (line) line.textContent = (P.after(j) ? 'The next list comes out on ' + P.after(j) : 'The next list is due any day now') + '. Come back and see which of these five are still in it.';
    }).catch(function () {});
    P.sync();
  }

  P.five = five;                               // the sample dashboard shows the portfolio it is on

  /* W13 — the week a list comes out (from seven days before its 1st to the 7th): "January's list is out: 6 changed, 9 stayed."
     Only with both counts in list-news.json; before January's publish there are none, and nothing is shown. */
  P.newsLine = function (j, k) {
    var x = j && j[k === 'both' ? 'sm' : k || 'sm'], mo = P.month(j), m = /^(\d{4})-(\d\d)$/.exec((j && j.month) || '');
    if (!x || !mo || !m || x.changed == null || x.stayed == null) return '';
    var d = (ist().getTime() - new Date(+m[1], +m[2] - 1, 1).getTime()) / 864e5;
    return d >= -7 && d < 7 ? mo + '’s list is out: ' + x.changed + ' changed, ' + x.stayed + ' stayed.' : '';
  };
  /* v1.4.1: list-news.json against the calendar, for the homepage's "Next list". 'early': next month's list is out already, so the
     next is the one after it. 'late': this month's isn't out yet, so the next is this one, whatever day it is. */
  function turn(j) {
    var n = ist(), t0 = new Date(n.getFullYear(), n.getMonth(), n.getDate()), d = P.next.date, X = W.mfcCvNext, a, days;
    TURN = !P.month(j) ? '' : j.month >= d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) ? 'early' : P.after(j) ? '' : 'late';
    if (!TURN) return;
    if (TURN === 'early') {
      a = new Date(d.getFullYear(), d.getMonth() + 1, 1); days = Math.round((a - t0) / 864e5);
      P.next.date = a; P.next.text = P.after(j); P.next.days = days;        // the calendar links and the WhatsApp note follow
      if (X) { X.date = a; X.text = P.next.text; X.days = days; X.out = true; X.then = MON[a.getMonth()]; }
    } else {                               // the plan card, the bar, the note to oneself and the demo name the list that is due, not the one after it
      P.next.text = MON[n.getMonth()] + '’s, any time now';
      if (X) { X.soon = true; X.month = MON[n.getMonth()]; X.after = X.text; X.text = P.next.text; }
      $$('[data-cv2-month]').forEach(function (e) { e.textContent = MON[n.getMonth()]; });
    }
    $$('[data-cv-next]').forEach(function (e) { e.textContent = TURN === 'early' ? P.next.text : MON[n.getMonth()] + '’s'; });
    $$('[data-cv-next-in]').forEach(function (e) { e.textContent = TURN === 'early' ? '(in ' + days + ' days)' : '(any time now)'; });
    try { W.dispatchEvent(new CustomEvent('mfc-cv-change')); } catch (_) { P.sync(); }
  }
  function since(j) {
    turn(j);
    var k = P.pick() || 'sm', line = P.newsLine(j, k), f = (j[k === 'both' ? 'sm' : k] || {}).five || {};
    if (!line) {                             // v1.4.1: in the first week, that the list is out is said only when it is
      var n = ist();
      if (j && n.getDate() <= 7 && j.month === n.getFullYear() + '-' + ('0' + (n.getMonth() + 1)).slice(-2)) $$('#cv-back [data-mp-since]').forEach(function (e) { e.textContent = 'The ' + P.month(j) + ' list is out; members are placing it this week.'; });
      return;
    }
    $$('[data-mp-newsline]').forEach(function (e) { e.textContent = line; e.hidden = false; });
    $$('[data-mp-newsline-off]').forEach(function (e) { e.hidden = true; });
    $$('#cv-back [data-mp-since]').forEach(function (e) {    // the returning visitor: what changed since they were here
      e.textContent = 'Since you were here: ' + line + (f.stayed != null && f.left != null ? ' Of last month’s five open names, ' + WORD[f.stayed] + ' stayed. ' : ' ');
    });
  }

  /* ── one listener for all of it ───────────────────────────────────────────────────────────────── */
  function where(e) {
    if (e.closest('.mobile-cta-bar,.mp-bar')) return 'bar';
    if (e.closest('.cv2-sheet')) return 'sheet';
    if (e.closest('nav')) return 'nav';
    if (e.closest('.hero,.chero,.ms-top')) return 'top';
    var s = e.closest('section[id],aside[id],[data-mp-at]'); return s ? (s.getAttribute('data-mp-at') || s.id) : 'page';
  }
  D.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-mp],[data-mp-burn],[data-mp-list],[data-mp-amtset],a[href*="signup.html"],a[href*="demo="]') : null; if (!t) return;
    var m = t.getAttribute('data-mp'), b = t.getAttribute('data-mp-burn'), l = t.getAttribute('data-mp-list'), am = t.getAttribute('data-mp-amtset');
    if (l) { var bx = t.closest('.mp-five'); if (bx) five(bx, l); return; }
    if (am) { P.set({ amt: am }); try { D.dispatchEvent(new CustomEvent('mfc-plan-amt')); } catch (_) {} return; }
    if (m === 'check') { e.preventDefault(); P.check(t); return; }
    if (m === 'wa-self' || m === 'wa-friend') { if (t.tagName === 'A') t.href = P.waUrl(m === 'wa-self' ? 'self' : 'friend'); T('wa_send', m === 'wa-self' ? 'self' : 'friend'); return; }
    if (m === 'gcal') { T('cal_add', where(t)); return; }
    if (b) { var box = t.closest('[data-mp-burns]'); if (box) burn(box, t.getAttribute('aria-expanded') === 'true' ? '' : b); return; }
    var h = t.getAttribute('href') || '';
    if (/signup\.html/.test(h)) T('start_tap', where(t) + (/watch=1/.test(h) ? ':watch' : ''));
    else if (/demo=/.test(h) && !t.closest('#smp-tabs') && !D.getElementById('cv-fit') && !R.classList.contains('cv-js')) T('sample_open', where(t));   // the homepage reports its own; the sample's tabs report sample_tab
  }, true);

  function init() {
    $$('[data-mp-burns]').forEach(function (box) { var k = P.burn(); if (k && box.hasAttribute('data-mp-keep')) burn(box, k, true); });
    $$('.mp-five').forEach(function (box) {
      var line = $$('[data-mp-news]', box)[0]; if (line) line.textContent = 'The next list comes out on ' + P.next.text + '. Come back and see which of these five are still in it.';
      five(box, P.pick() === 'lm' ? 'lm' : 'sm');
    });
    if (D.querySelector('[data-mp-newsline],[data-mp-since]' + (P.next.late ? ',[data-mp-opens]' : ''))) P.news().then(since).catch(function () {});
    P.sync();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', init); else init();
})();
