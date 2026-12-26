/* assets/mfc-account.js — v1.2.0 (markdowns/member-retention-plan-2026-12-16.md, S3): the My Account page.
   The member's token (cookie or this device's storage) is the authorisation, as on the dashboard. Nothing personal
   is written to the device; the account is fetched each visit (get_account, a POST, so no token in a URL that a
   cache keeps). Receipts come one PDF at a time (get_my_receipt), checked server-side against the token's e-mail. */
(function () {
  'use strict';
  var W = window, D = document;
  var API = 'https://script.google.com/macros/s/AKfycbxOAkgF6naSDlx8q4mt1n3vJvd1gywpYT_iiYvt94ddYeqaniNI4ggM7idJTJHhA6RH8w/exec';
  var root = D.getElementById('acc-root'); if (!root) return;
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function inr(n) { return '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN'); }
  function day(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).replace(/\bSept\b/, 'Sep'); }
  function on(v) { return v === true || v === 'on' || v === 1 || v === '1'; }
  function track(e, l) { try { if (W.mfcTrack) W.mfcTrack(e, l); } catch (x) {} }
  function cookie(n) { var m = D.cookie.match(new RegExp('(?:^|; )' + n + '=([^;]*)')); return m ? decodeURIComponent(m[1]) : ''; }
  function token() { var t = cookie('mfc_dash_token'); if (!t) { try { t = localStorage.getItem('mfc_dash_token') || ''; } catch (e) {} } return t; }
  // v1.3.9: a member only ever reads a sentence written for them (ours, or the backend's). A browser's own words are not:
  // a lost connection is "Load failed" in Safari, and a server's error page is "Unexpected token '<'".
  function said(m) { var e = new Error(m); e.said = 1; return e; }
  function why(e) { return e && e.said ? e.message : 'That did not go through. Please try again in a minute.'; }
  function post(body) {
    return fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); }, function () { throw said('Check your connection and try again.'); })
      .then(function (d) { if (!d || d.status !== 'ok') { var e = said((d && (d.error || d.message)) || 'That did not go through. Please try again in a minute.'); e.renewed = !!(d && d.renewed); throw e; } return d; });
  }
  function toast(msg) {
    var t = D.getElementById('acc-toast'); if (!t) return;
    t.textContent = msg; t.hidden = false; clearTimeout(t._h); t._h = setTimeout(function () { t.hidden = true; }, 3200);
  }
  var T = token(), A = null;
  if (!T) {
    root.innerHTML = '<section class="dp-sec acc-card"><h2>Sign in to see your account</h2><p>This page shows your plan, your receipts and your e\u2011mail switches once you’re signed in on this device.</p>' +
      '<p><a class="acc-btn acc-pri" href="/login.html">Sign in</a></p><p class="acc-note">Not a member yet? <a href="/start/">See how it works</a>.</p></section>';
    return;
  }
  root.innerHTML = '<section class="dp-sec acc-card" aria-busy="true"><p class="acc-note">Loading your account…</p></section>';
  post({ action: 'get_account', token: T }).then(function (d) { A = d.account || {}; draw(); track('account_view', A.book || ''); })
    .catch(function (e) {
      if (e && e.renewed) {   // v1.4.7: this device has the link from before they renewed, and it showed the old plan as ended
        D.cookie = 'mfc_dash_token=; path=/; max-age=0; SameSite=Lax'; try { localStorage.removeItem('mfc_dash_token'); } catch (x) {}
        root.innerHTML = '<section class="dp-sec acc-card"><h2>Your plan has a new link</h2><p>The one on this device stopped when your new plan opened. The new link is in the e\u2011mail I sent you that day. Or sign in with your e\u2011mail address: it takes a minute.</p>' +
          '<p><a class="acc-btn acc-pri" href="/login.html">Sign in</a></p></section>';
        return;
      }
      root.innerHTML = '<section class="dp-sec acc-card"><h2>Your account didn’t load</h2><p>' + esc(why(e)) +
        '</p><div class="acc-act"><button type="button" class="acc-btn" onclick="location.reload()">Try again</button><a class="acc-btn" href="/dashboard.html">Open my dashboard</a></div></section>';
    });

  /* the calendar: a monthly event at the time the member picks; the file is made on the device */
  var CAL = { '1-0930': ['the 1st, 9:30 am', 'BYMONTHDAY=1', 'T093000'], '1-1900': ['the 1st, 7:00 pm', 'BYMONTHDAY=1', 'T190000'], 'sat-1000': ['the first Saturday, 10:00 am', 'BYDAY=1SA', 'T100000'] };
  function ics(k) {
    var c = CAL[k], n = new Date(Date.now() + 330 * 60000), y = n.getUTCFullYear(), m = n.getUTCMonth() + 1; if (m > 11) { m = 0; y++; }      // India's month
    var d0 = new Date(y, m, 1);
    if (k === 'sat-1000') while (d0.getDay() !== 6) d0.setDate(d0.getDate() + 1);
    var ds = d0.getFullYear() + String(d0.getMonth() + 1).padStart(2, '0') + String(d0.getDate()).padStart(2, '0');
    var book = (A.strategy || 'MindForge').replace(/ /g, ' ');
    var L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//MindForge Capital//Account//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
      'UID:mfc-list-' + k + '@mindforgecapital.com', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
      'DTSTART;TZID=Asia/Kolkata:' + ds + c[2], 'DURATION:PT15M', 'RRULE:FREQ=MONTHLY;' + c[1],
      'SUMMARY:' + book + ': this month’s list', 'DESCRIPTION:Open your dashboard: https://mindforgecapital.com/dashboard.html',
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:This month’s list', 'TRIGGER:-PT0M', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'];
    var b = new Blob([L.join('\r\n') + '\r\n'], { type: 'text/calendar' }), a = D.createElement('a');
    a.href = URL.createObjectURL(b); a.download = 'mindforge-monthly-list.ics'; D.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    toast('Calendar file ready — open it to add 1 reminder');      // v1.4.7: the same words as the dashboard's; the three buttons said nothing
    track('account_cal', k);
  }

  function sw(key, label, sub, val) {
    return '<li class="acc-sw"><div><b>' + esc(label) + '</b><span>' + esc(sub) + '</span></div><button type="button" role="switch" class="acc-tog" data-k="' + key + '" aria-checked="' + (on(val) ? 'true' : 'false') + '" aria-label="' + esc(label) + '"><span aria-hidden="true"></span></button></li>';
  }
  function draw() {
    var paid = A.book === 'sm' || A.book === 'lm', P = A.plans || {}, exp = new Date(A.expires_at), dn = function (t) { return Math.floor((+t + 198e5) / 864e5); }, left = dn(exp) - dn(Date.now());   // India's calendar days, as the e-mails count them
    var book = esc((A.strategy || '').replace(/^MindForge\s+/, '')), mo = had(), free = paid && !(Number(A.price) > 0), nothing = paid && !!(A.deal && A.deal.free);
    var h = '', B = paid && A.booked;      // v1.4.7: the next list, booked and not out yet
    // 1 · the plan
    h += '<section class="dp-sec acc-card" id="plan" aria-labelledby="acc-plan-h"><h2 id="acc-plan-h">Your plan</h2><dl class="acc-dl">' +
      '<div><dt>Portfolio</dt><dd>' + book + '</dd></div>' +
      '<div><dt>Plan</dt><dd>' + (!paid ? 'Free' : !mo ? 'A one-day look' : mo > 1 ? mo + ' months' : 'One month at a time') + '</dd></div>' +
      '<div><dt>' + (A.active ? 'Active until' : 'Ended') + '</dt><dd>' + esc(day(A.expires_at)) + (A.active && left >= 0 ? ' <small>' + (left > 1 ? left + ' days left' : left ? 'ends tomorrow' : 'ends today') + '</small>' : '') + '</dd></div>' +
      (paid ? '<div><dt>Your price</dt><dd>' + priceRow() + '</dd></div>' : '') +
      (A.started ? '<div><dt>With us since</dt><dd>' + esc(day(A.started)) + '</dd></div>' : '') + '</dl>';
    if (B) {
      h += '<p class="acc-note">You’re booked for ' + (B.months > 1 ? B.months + ' months from ' : '') + esc(B.month) + '’s list' + (B.paid ? ', and your payment is in' : '') + '. It opens by itself, and you get an e\u2011mail with the link. ' +
        (B.paid ? '' : B.fee > 0 ? 'Your fee is ' + inr(B.fee) + '. ' : 'There’s nothing to pay. ') + 'To change it, just reply to the e\u2011mail that confirmed it.</p>';
    } else if (free) {
      var nm = near(mo);
      h += '<div class="acc-act"><button type="button" class="acc-btn acc-pri" data-a="renew" data-m="' + nm + '">Ask for ' + (nm === 1 ? 'another month' : nm === 12 ? 'another year' : nm + ' more months') + '<small>Free</small></button></div>' +
        '<p class="acc-note">There’s nothing to pay. Sagar opens it by hand, and you get an e\u2011mail.</p>';
    } else if (paid) {
      h += '<div class="acc-act">';
      [1, 3, 6, 12].forEach(function (m) {
        var p = P[m] || {}; if (!p.price) return;
        h += '<button type="button" class="acc-btn' + (m === 12 ? ' acc-pri' : '') + '" data-a="renew" data-m="' + m + '">' + (m === 1 ? (!A.active ? 'Renew: one month' : mo ? 'Renew early: one month' : 'Stay on: one month') : m === 12 ? (mo === 12 ? 'Another year' : 'Make it a year') : m + ' months') +
          '<small>' + inr(p.price) + (p.save ? ' · save ' + inr(p.save) : '') + '</small></button>';
      });
      h += '</div><p class="acc-note">Nothing auto\u2011debits. Choose one and Sagar sends the payment details on WhatsApp; payments are checked at ' + esc((A.pay_times || ['9 am', '1 pm', '8 pm']).join(', ').replace(/(\d) (?=[ap]m)/g, '$1\u00a0').replace(/, ([^,]*)$/, ' and $1')) + '. ' +
        // v1.4.1: that line is for someone who has not paid yet: a later month is not refunded (terms, section 9)
        ((A.receipts || []).some(function (r) { return Number(r.amount) > 0; }) ? '' : 'Your first paid month is <a href="/terms.html#refunds">refundable for ' + (A.refund_days || 7) + ' days</a>.') + '</p>' +
        (Number(A.credit) > 0 ? '<p class="acc-note acc-credit">You have <b>a free month</b> from an invite. <button type="button" class="acc-link" data-a="credit">Use it for the next list</button></p>' : '');
    }
    h += '<p class="acc-row"><a href="/dashboard.html">Change portfolio</a>' + (paid && A.active && !B ? ' · <button type="button" class="acc-link" data-a="off">Take a month off</button> · <button type="button" class="acc-link" data-a="stop">Stop</button>' : '') + '</p>' +
      '<div class="acc-confirm" id="acc-confirm" hidden></div></section>';
    // 2 · receipts
    var R = A.receipts || [];
    h += '<section class="dp-sec acc-card" id="receipts" aria-labelledby="acc-rc-h"><h2 id="acc-rc-h">Receipts</h2>' +
      (R.length ? '<div class="acc-tw"><table class="acc-t"><thead><tr><th scope="col">Receipt</th><th scope="col">Period</th><th scope="col" class="acc-n">Amount</th><th scope="col"><span class="sr-only">Download</span></th></tr></thead><tbody>' +
        R.map(function (r) {
          return '<tr><td>' + esc(r.no) + '<small>' + esc(day(r.issued_at)) + '</small></td><td><span class="acc-d">' + esc(day(r.from)) + ' –</span> <span class="acc-d">' + esc(day(r.to)) + '</span><small>' + (r.months > 1 ? r.months + ' months' : 'one month') + '</small></td>' +
            '<td class="acc-n">' + inr(r.amount) + '</td><td><button type="button" class="acc-link" data-a="pdf" data-no="' + esc(r.no) + '">PDF</button></td></tr>';
        }).join('') + '</tbody></table></div>'
        : '<p>No receipts yet. ' + (nothing ? 'Your plan has nothing to pay.' : paid ? 'One is made for each payment, and it shows here.' : 'The free plan has nothing to pay.') + '</p>') + '</section>';
    // 3 · notifications
    h += '<section class="dp-sec acc-card" id="notify" aria-labelledby="acc-nt-h"><h2 id="acc-nt-h">E-mails and messages</h2><ul class="acc-sws">' +
      sw('notify', 'When the list is out', 'An e\u2011mail on the 1st, with the orders' + (mo > 1 ? ', and a reminder on the 28th' : ''), A.notify) +   // v1.4.2: the reminder goes to plans longer than a month
      sw('letter', 'The founder’s letter', 'Once a month: what changed and why', A.letter) +
      sw('digest', 'The weekly e\u2011mail', 'On Saturday mornings: how your holdings moved, and what’s coming up', A.digest) +
      sw('wa', 'WhatsApp on the 1st', 'One message when the list is out', A.wa) + '</ul></section>';
    // 4 · calendar and tax
    h += '<section class="dp-sec acc-card" id="calendar" aria-labelledby="acc-cal-h"><h2 id="acc-cal-h">A reminder in your calendar</h2><p>A repeating event, made on this device. Pick the time that suits you:</p><div class="acc-act">' +
      Object.keys(CAL).map(function (k) { return '<button type="button" class="acc-btn" data-a="cal" data-k="' + k + '">' + esc(CAL[k][0]) + '</button>'; }).join('') + '</div>' +
      '<h3>Advance tax</h3><p>The advance-tax calculator works on your own gains. <a href="/dashboard.html#advance-tax">Open it on your dashboard →</a></p></section>';
    h += '<p class="acc-note acc-foot">Signed in as ' + esc(A.email || A.name || '') + ' · <a href="/privacy.html">What we keep</a> · <a href="https://wa.me/917601032082" target="_blank" rel="noopener noreferrer">Message Sagar</a></p>';
    root.innerHTML = h;
  }

  /* v1.3.8 — the price the owner gave them (₹0 included), and any length from a day's look to 12 months */
  function near(m) { return !(m > 1) ? 1 : m <= 4 ? 3 : m <= 8 ? 6 : 12; }                       // the plan nearest theirs
  function priceRow() {
    var m = had(), d = A.deal, small = function (t) { return ' <small>' + t + '</small>'; }, then = 'then ' + inr(A.price) + ' a month', F = A.fee;
    if (!m) return Number(A.price) > 0 ? inr(A.price) + ' a month' + small('if you stay on') : 'Free';
    if (d && d.free) return d.keep ? 'Free' : 'Free for this plan' + small(then);
    // v1.4.6: what this plan cost when it began (planCost_ in the backend), and what the same again will, where that is not the same
    if (F && typeof F.total === 'number') {
      var n = F.months, less = d && d.price === F.total ? (d.pct ? d.pct + '% off ' : 'instead of ') + inr(d.list) : '', bits = [];
      if (!F.total) return 'Free for this plan' + (F.next ? small('then ' + inr(F.next) + ' a month') : '');
      if (less) bits.push(less); else if (n > 1) bits.push(inr(F.month) + ' a month');
      if (Math.abs(F.next - F.month) > 1) bits.push(F.next ? 'then ' + inr(F.next) + ' a month' : 'then free');
      return inr(F.total) + (n > 1 ? ' for ' + n + ' months' : bits.length > (less ? 1 : 0) ? ' for this month' : ' a month') + (bits.length ? small(bits.join(', ')) : '');
    }
    var total = d ? d.price : typeof A.total === 'number' ? A.total : 0;
    if (!d) return m > 1 && total ? inr(total) + ' for ' + m + ' months' + small(inr(total / m) + ' a month') : inr(A.price) + ' a month';
    return inr(total) + (m > 1 ? ' for ' + m + ' months' : d.keep ? ' a month' : ' for this month') + small((d.pct ? d.pct + '% off ' : 'instead of ') + inr(d.list) + (d.keep ? '' : ', ' + then));
  }
  function had() { return A.months == null ? 1 : Number(A.months); }
  function setSwitch(b, val) { b.setAttribute('aria-checked', val ? 'true' : 'false'); }
  root.addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b || !A) return;
    var a = b.getAttribute('data-a'), k = b.getAttribute('data-k');
    if (b.classList.contains('acc-tog')) {
      var want = b.getAttribute('aria-checked') !== 'true'; setSwitch(b, want); b.disabled = true;
      var p = (k === 'notify' || k === 'digest')
        ? fetch(API + '?action=set_' + k + '&token=' + encodeURIComponent(T) + '&on=' + (want ? '1' : '0') + '&_=' + Date.now()).then(function (r) { return r.json(); }).then(function (d) { if (!d || d.status !== 'ok') throw new Error((d && d.error) || 'no'); })
        : post({ action: 'set_pref', token: T, key: k, on: want ? 'on' : 'off' });
      p.then(function () { A[k] = want ? 'on' : 'off'; toast(want ? 'Turned on.' : 'Turned off.'); track('account_switch', k + ':' + (want ? 'on' : 'off')); })
        .catch(function () { setSwitch(b, !want); toast('That did not go through. Try again.'); })
        .then(function () { b.disabled = false; });
      return;
    }
    if (a === 'cal') return ics(k);
    if (a === 'pdf') {
      var no = b.getAttribute('data-no'); b.disabled = true; b.textContent = '…';
      post({ action: 'get_my_receipt', token: T, no: no }).then(function (d) {
        var bin = atob(d.b64), u8 = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        var x = D.createElement('a'); x.href = URL.createObjectURL(new Blob([u8], { type: 'application/pdf' })); x.download = d.name || (no + '.pdf'); D.body.appendChild(x); x.click(); x.remove();
        track('receipt_pdf', 'account');
      }).catch(function (er) { toast(why(er)); }).then(function () { b.disabled = false; b.textContent = 'PDF'; });
      return;
    }
    var box = D.getElementById('acc-confirm');
    if (a === 'renew' || a === 'off' || a === 'stop' || a === 'credit') {
      var m = Number(b.getAttribute('data-m')) || 1, P = (A.plans || {})[m] || {};
      var none = a === 'renew' && !(Number(A.price) > 0);
      var q = none ? 'Ask Sagar to renew it? There’s nothing to pay.' : a === 'renew' ? 'Book ' + (m > 1 ? m + ' months' : 'the next month') + ' for ' + inr(P.price || A.price) + '?'
        : a === 'off' ? 'Take next month off? Your shares stay where they are.'
        : a === 'credit' ? 'Use your free month for the next list?'
        : 'Stop after this plan? Nothing is charged, and your shares stay in your own account.';
      box.hidden = false;
      box.innerHTML = '<p>' + esc(q) + '</p><div class="acc-act"><button type="button" class="acc-btn acc-pri" data-a="yes" data-c="' + (a === 'renew' ? 'ask' : a) + '" data-m="' + m + '">Yes</button><button type="button" class="acc-btn" data-a="no">Not now</button></div>';
      box.querySelector('[data-a="yes"]').focus();
      return;
    }
    if (a === 'no') { box.hidden = true; box.innerHTML = ''; return; }
    if (a === 'yes') {
      var c = b.getAttribute('data-c'), mm = Number(b.getAttribute('data-m')) || 1; b.disabled = true;
      post({ action: 'renew', token: T, choice: c, months: mm }).then(function () {
        track('renew', c + ':' + mm + ':account');
        box.innerHTML = c === 'ask' && !(Number(A.price) > 0)
          ? '<p><b>Done.</b> Sagar opens it by hand, and you’ll get an e\u2011mail. There’s nothing to pay.</p>'
          : c === 'ask'
          ? '<p><b>Booked.</b> Sagar will message you on WhatsApp with the payment details. <a href="https://wa.me/917601032082?text=' + encodeURIComponent('Hi Sagar, I’ve booked ' + (mm > 1 ? mm + ' months' : 'the next month') + ' of ' + (A.strategy || 'MindForge').replace(/ /g, ' ') + ' from my account page.') + '" target="_blank" rel="noopener noreferrer">Message him now</a></p>'
          : c === 'off' ? '<p><b>Done.</b> Next month is off.</p>'
          : c === 'credit' ? '<p><b>Done.</b> Your free month is booked for the next list.</p>'
          : '<p><b>Noted.</b> Your plan ends on ' + esc(day(A.expires_at)) + '. You can come back any month.</p>';
      }).catch(function (er) { b.disabled = false; toast(why(er)); });
    }
  });
})();
