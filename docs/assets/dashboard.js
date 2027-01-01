// A founder's own page: where the application stands, questions, booking the call, changing and deleting.
(function () {
  'use strict';
  var el = mf.el, show = mf.show, box = document.getElementById('dash'), H = document.getElementById('dh'), L = document.getElementById('dl');

  function head(t, l) { H.textContent = t; L.textContent = l || ''; L.hidden = !l; }
  function fail(x, again) {
    if (x.code === 'auth') { start(); return; }
    box.textContent = '';
    box.appendChild(el('p', { class: 'note bad-n', role: 'alert' }, x.message));
    box.appendChild(el('div', { class: 'acts' }, el('button', { class: 'btn', type: 'button', onclick: again }, 'Try again')));
  }

  function start() {
    head('Sign in', 'See where your application stands, answer a question or pick a time for our call.');
    box.textContent = '';
    var card = el('div', { class: 'card formcard' }), part = el('div');
    card.appendChild(part);
    box.appendChild(card);
    box.appendChild(el('p', { class: 'meta', style: 'margin-top:16px' }, 'No password: you get a six-digit code by email each time. Not applied yet? ', el('a', { href: '/apply/' }, 'Apply here'), '.'));
    mf.signIn(part, { hint: 'The one you applied with.', done: function () { return load(true); } });
  }

  function load(quiet) {
    if (!quiet) { box.textContent = ''; box.appendChild(el('p', { class: 'note', role: 'status' }, 'Loading your application…')); }
    return mf.call('me').then(function (r) {
      render(r);
      if (quiet) { scrollTo(0, 0); H.setAttribute('tabindex', '-1'); H.focus({ preventScroll: true }); } // after a booking or an answer: show what is true now
    }, function (x) { fail(x, function () { load(); }); });
  }

  // ── where it stands ───────────────────────────────────────────────────────
  var STAGE = { 'new': 1, asked: 1, answered: 1, invited: 2, booked: 2, met: 3, yes: 4, closed: 4, no: 4 };
  function track(a) {
    var at = STAGE[a.status], steps = ['Sent', 'Reading', 'Call', 'Decision'];
    if (at === 4 && !a.log.some(function (l) { return l.k === 'booked'; })) { steps.splice(2, 1); at = 3; } // decided without a call
    return el('ol', { class: 'track', 'aria-label': 'Where your application stands' }, steps.map(function (t, i) {
      return el('li', { class: i < at ? 'done' : i === at ? 'now' : '', 'aria-current': i === at ? 'step' : null }, t);
    }));
  }

  function message(a) {
    var q = a.log.filter(function (l) { return l.k === 'asked'; }).pop();
    switch (a.status) {
      case 'new': return ['I have your application', 'I read every one myself. If I have a question, you get an email and it appears here.'];
      case 'asked': return ['I have a question for you', null, question(a, q)];
      case 'answered': return ['Thank you for your answer', 'I am reading it. You will hear from me by email.'];
      case 'invited':
        var l = a.log[a.log.length - 1];
        if (l && l.k === 'cancelled' && l.w === 'me') return ['Please pick another time', 'I am sorry, I had to cancel our call on ' + l.x + '. Below are my next free times, also in Indian time.', booking(a)];
        return ['Let’s talk. Pick a time', 'Thirty minutes on Google Meet. All times are Indian time.', booking(a)];
      case 'booked': return ['We are talking on ' + show.day(a.interview), null, booked(a)];
      case 'met': return ['Thank you for the call', 'I am thinking it over and will write to you.'];
      case 'yes': return ['It is a yes', 'You have an email from me with the next step. Please answer there.'];
      case 'closed': return ['We are partners now', 'Everything else goes by email and phone. A short monthly update helps me help you: there is a template for it.', el('div', { class: 'acts' }, el('a', { class: 'btn btn-o', href: '/templates/' }, 'Open the template'))];
      case 'no': return ['Not this time', 'I wrote to you with my reason. If something important changes, you are welcome to apply again.', el('div', { class: 'acts' }, el('a', { class: 'btn btn-o', href: '/apply/' }, 'Apply again'), el('a', { class: 'btn btn-o', href: '/library/' }, 'Open the library'))];
    }
    return ['Your application', ''];
  }

  // My emails end with the way to this page. Here that line is of no use.
  function said(x) { return x.split('\n\n').filter(function (p) { return p.indexOf('/dashboard/') < 0; }).join('\n\n'); }
  function question(a, q) {
    var t = el('textarea', { id: 'ans', rows: 6, maxlength: 3000 }), m = el('p', { class: 'msg', role: 'alert' });
    var b = el('button', { class: 'btn', type: 'submit' }, 'Send my answer');
    return el('div', {}, q ? el('div', { class: 'note', style: 'white-space:pre-wrap;margin:14px 0 20px' }, said(q.x)) : null,
      el('form', {
        novalidate: true, onsubmit: function (e) {
          e.preventDefault(); m.textContent = '';
          if (t.value.trim().length < 2) { m.textContent = 'Please write an answer first.'; mf.wrong(t); return; }
          mf.busy(b, 'Sending…', function () { return mf.call('reply', { id: a.id, text: t.value }); }).then(function () { window.toast('Your answer is sent.'); load(true); }, function (x) { m.textContent = x.message; });
        }
      }, el('div', { class: 'field' }, el('label', { for: 'ans' }, 'Your answer'), t), m, b));
  }

  // ── booking ───────────────────────────────────────────────────────────────
  function zoneNote() {
    var z; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { }
    if (!z || new Date().getTimezoneOffset() === -330) return null;
    return function (t) { return new Intl.DateTimeFormat('en-GB', { weekday: 'short', hour: 'numeric', minute: '2-digit', hour12: true, timeZone: z }).format(new Date(t)) + ' where you are'; };
  }
  function booking(a, back) {
    var w = el('div', {}, el('p', { class: 'note', role: 'status' }, 'Looking for free times…'));
    mf.call('slots', { id: a.id }).then(function (r) { choose(w, a, r.slots, back); }, function (x) {
      w.textContent = '';
      w.appendChild(el('p', { class: 'note bad-n', role: 'alert' }, x.message));
      w.appendChild(el('div', { class: 'acts' }, el('button', { class: 'btn btn-o', type: 'button', onclick: function () { w.replaceWith(booking(a, back)); } }, 'Try again')));
    });
    return w;
  }
  function choose(w, a, slots, back) {
    w.textContent = '';
    if (!slots.length) {
      w.appendChild(el('p', { class: 'note' }, 'There is no free time in my calendar just now. Please look again tomorrow, or answer my email and we will find one.'));
      if (back) w.appendChild(el('div', { class: 'acts' }, el('button', { class: 'btn btn-o', type: 'button', onclick: back }, 'Keep my time')));
      return;
    }
    var days = {}, order = [], local = zoneNote(), picked = null;
    slots.forEach(function (s) { var k = show.key(s); if (!days[k]) { days[k] = []; order.push(k); } days[k].push(s); });
    var dayRow = el('div', { class: 'days', role: 'group', 'aria-label': 'Day' }), grid = el('div', { class: 'slots', role: 'group', 'aria-label': 'Time' });
    var m = el('p', { class: 'msg', role: 'alert' }), go = el('button', { class: 'btn', type: 'button', disabled: true }, 'Choose a time');
    function press(row, b) { [].forEach.call(row.children, function (x) { x.setAttribute('aria-pressed', String(x === b)); }); }
    function day(k, b) {
      press(dayRow, b); picked = null; go.disabled = true; go.textContent = 'Choose a time';
      grid.textContent = '';
      days[k].forEach(function (s) {
        var t = el('button', { class: 'slot', type: 'button', 'aria-pressed': 'false', onclick: function () { press(grid, t); picked = s; go.disabled = false; go.textContent = 'Book ' + show.day(s) + ', ' + show.time(s); lz.textContent = local ? 'That is ' + local(s) + '.' : ''; } }, show.time(s));
        grid.appendChild(t);
      });
    }
    var lz = el('p', { class: 'meta', role: 'status' });
    order.forEach(function (k) {
      var s = days[k][0], b = el('button', { class: 'day', type: 'button', 'aria-pressed': 'false', 'aria-label': show.day(s) + ', ' + days[k].length + ' free times', onclick: function () { day(k, b); } }, fmtShort(s, { weekday: 'short' }), el('b', {}, fmtShort(s, { day: 'numeric', month: 'short' })));
      dayRow.appendChild(b);
    });
    go.addEventListener('click', function () {
      m.textContent = '';
      mf.busy(go, 'Booking…', function () { return mf.call('book', { id: a.id, slot: picked }); }).then(function () { window.toast('Booked. The invitation is in your email.'); load(true); }, function (x) {
        m.textContent = x.message;
        if (x.code === 'taken') { var n = booking(a, back); w.replaceWith(n); n.before(el('p', { class: 'note bad-n', role: 'alert' }, x.message)); }
      });
    });
    w.appendChild(dayRow); w.appendChild(grid); w.appendChild(lz); w.appendChild(m);
    w.appendChild(el('div', { class: 'acts', style: 'margin-top:16px' }, go, back ? el('button', { class: 'btn btn-o', type: 'button', onclick: back }, 'Keep my time') : null));
    day(order[0], dayRow.firstChild);
  }
  function fmtShort(t, o) { return new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Kolkata' }, o)).format(new Date(t)); }

  function booked(a) {
    var w = el('div'), local = zoneNote();
    function normal() {
      w.textContent = '';
      w.appendChild(el('div', { class: 'ticket' },
        el('div', {}, el('span', { class: 'mo' }, fmtShort(a.interview, { weekday: 'long' })), ' ', el('b', { class: 'dy' }, fmtShort(a.interview, { day: 'numeric' })), ' ', el('span', { class: 'mo' }, fmtShort(a.interview, { month: 'long' }))),
        el('div', {}, el('p', { class: 'tm' }, show.time(a.interview) + ' to ' + show.time(Date.parse(a.interview) + 18e5)),
          el('p', {}, 'Indian time.' + (local ? ' That is ' + local(a.interview) + '.' : '')),
          a.meet ? el('p', {}, 'Google Meet: ', mf.link(a.meet)) : null)));
      w.appendChild(el('p', {}, 'Both of us have a calendar invitation by email.'));
      w.appendChild(el('div', { class: 'acts' }, el('a', { class: 'btn', href: '/interview/' }, 'How to prepare'), el('button', { class: 'btn btn-o', type: 'button', onclick: move }, 'Move the call'), el('button', { class: 'btn btn-x', type: 'button', onclick: cancel }, 'Cancel it')));
    }
    function move() { w.textContent = ''; w.appendChild(el('p', {}, 'Pick a new time. Until you do, the old one stays booked.')); w.appendChild(booking(a, normal)); }
    function cancel() {
      ask(w, 'Cancel the call? You can pick another time afterwards.', 'Yes, cancel it', 'Keep it', function () { return mf.call('cancel', { id: a.id }).then(function () { window.toast('The call is cancelled.'); return load(true); }); }, normal);
    }
    normal();
    return w;
  }

  function ask(w, text, yes, no, f, back) {
    w.textContent = '';
    var m = el('p', { class: 'msg', role: 'alert' }), b = el('button', { class: 'btn btn-x', type: 'button' }, yes);
    b.addEventListener('click', function () { m.textContent = ''; mf.busy(b, 'One moment…', f).catch(function (x) { m.textContent = x.message; }); });
    w.appendChild(el('p', { style: 'margin-top:10px' }, text)); w.appendChild(m);
    w.appendChild(el('div', { class: 'acts' }, b, el('button', { class: 'btn btn-o', type: 'button', onclick: back }, no)));
    b.focus();
  }

  // ── the page ──────────────────────────────────────────────────────────────
  function one(a, latest) {
    var msg = message(a), talk = a.log.filter(function (l) { return l.k === 'asked' || l.k === 'answered'; });
    var gone = el('div'), closed = a.status === 'yes' || a.status === 'closed';
    function plain() {
      gone.textContent = '';
      gone.appendChild(el('div', { class: 'acts', style: 'margin-top:14px' },
        a.canEdit ? el('button', {
          class: 'btn btn-o', type: 'button', onclick: function () { try { sessionStorage.setItem('mf_edit', JSON.stringify({ id: a.id, app: a.app })); } catch (e) { } location.href = '/apply/#edit'; }
        }, 'Change my answers') : null,
        closed ? null : el('button', { class: 'btn btn-x', type: 'button', onclick: function () { ask(gone, 'Delete the application of ' + a.app.company + ' and all its answers? This cannot be undone.' + (a.status === 'booked' ? ' The booked call is cancelled too.' : ''), 'Delete everything', 'Keep it', function () { return mf.call('erase', { id: a.id }).then(function () { window.toast('Deleted.'); return load(true); }); }, plain); } }, 'Withdraw and delete')));
    }
    plain();
    return el('article', { class: 'card formcard' },
      el('p', { class: 'meta' }, a.app.company + ', number ' + a.id + ', sent on ' + show.date(a.received).replace(/ /g, '\u00a0')),
      latest ? el('div', { style: 'margin:22px 0 28px' }, track(a)) : null,
      el('h2', {}, msg[0]), msg[1] ? el('p', { style: 'margin-top:8px;color:var(--t2)' }, msg[1]) : null, msg[2] || null,
      talk.length && a.status !== 'asked' ? el('details', { class: 'fold', style: 'margin-top:22px' }, el('summary', {}, 'Questions and answers so far'), el('ul', { class: 'log' }, talk.map(function (l) { return el('li', {}, el('time', {}, show.date(l.t)), l.w === 'me' ? 'Sagar: ' : 'You: ', said(l.x)); }))) : null,
      el('details', { class: 'fold', style: 'margin-top:22px' }, el('summary', {}, 'Your answers'), mf.answers(a.app), gone));
  }

  function render(r) {
    var s = mf.session.get();
    box.textContent = '';
    if (!r.apps.length) {
      head(r.admin ? 'Welcome, Sagar' : 'Nothing here yet', '');
      box.appendChild(el('div', { class: 'card formcard' }, r.admin
        ? [el('p', {}, 'This page is what founders see. Yours shows the numbers of the website and the applications.'), el('div', { class: 'acts' }, el('a', { class: 'btn', href: '/admin/' }, 'Go to my page'))]
        : [el('p', {}, 'There is no application for ' + r.email + '. If you applied with another address, sign out below and sign in with that one.'), el('div', { class: 'acts' }, el('a', { class: 'btn', href: '/apply/' }, 'Apply now'), el('a', { class: 'btn btn-o', href: '/library/' }, 'Open the library'))]));
    } else {
      head(r.apps[0].app.company, '');
      r.apps.forEach(function (a, i) { box.appendChild(one(a, i === 0)); });
    }
    box.appendChild(el('p', { class: 'meta', style: 'margin-top:22px' }, 'Signed in as ' + (s ? s.email : r.email) + '. ', el('button', { class: 'lnk', type: 'button', onclick: function () { mf.session.clear(); start(); scrollTo(0, 0); } }, 'Sign out')));
  }

  if (mf.session.get()) load(); else start();
})();
