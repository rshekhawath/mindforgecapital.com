// Talks to the backend, signs people in with a code sent by email, and builds page parts safely.
(function () {
  'use strict';
  var URL_ = window.MF_API, KEY = 'mf_session', local = URL_ === '/api'; // the address stands in site.js

  /** el('p', {class:'x', onclick:f}, 'text', otherElement). Text is always text, never HTML. */
  function el(tag, attrs) {
    var e = document.createElement(tag), i;
    for (var k in attrs || {}) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
      else if (k === 'value') e.value = v;
      else e.setAttribute(k, v === true ? '' : v);
    }
    for (i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(e, x); });
    else e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }

  var session = {
    get: function () {
      try { var s = JSON.parse(localStorage.getItem(KEY)); return s && s.x > Date.now() ? s : null; } catch (e) { return null; }
    },
    set: function (r) {
      var s = { token: r.token, email: r.email, admin: r.admin, x: Date.now() + (r.admin ? 12 * 36e5 : 30 * 864e5) - 6e4 };
      try { localStorage.setItem(KEY, JSON.stringify(s)); if (r.admin && !localStorage.getItem('mf_own')) localStorage.setItem('mf_own', '1'); } catch (e) { } // my own visits are not counted
      dispatchEvent(new Event('mf-session'));
      return s;
    },
    clear: function () { try { localStorage.removeItem(KEY); } catch (e) { } dispatchEvent(new Event('mf-session')); }
  };

  function call(action, data) {
    if (!URL_) return Promise.reject({ code: 'closed', message: 'Applications open in a few days. Please come back soon.' });
    var s = session.get(), ctl = 'AbortController' in window ? new AbortController() : null;
    var t = setTimeout(function () { if (ctl) ctl.abort(); }, 45000);
    var body = Object.assign({ token: s ? s.token : '' }, data, { a: action });
    // text/plain keeps this a simple request, which is the only kind Google's service answers
    return fetch(URL_, { method: 'POST', body: JSON.stringify(body), headers: { 'Content-Type': 'text/plain;charset=utf-8' }, credentials: 'omit', signal: ctl ? ctl.signal : undefined })
      .then(function (r) { return r.json(); })
      .catch(function () {
        throw { code: 'net', message: navigator.onLine === false ? 'You are offline. Your answers are safe; please try again when you are connected.' : 'I could not reach the server. Please try again in a moment.' };
      })
      .then(function (r) {
        clearTimeout(t);
        if (r.ok) return r;
        if (r.code === 'auth') session.clear();
        throw { code: r.code, message: r.error };
      }, function (e) { clearTimeout(t); throw e; });
  }

  /** Runs a step behind a button: shows that it is working and prevents a second click. */
  function busy(btn, text, f) {
    var old = btn.textContent;
    btn.disabled = true;
    btn.textContent = text;
    return f().then(function (r) { btn.disabled = false; btn.textContent = old; return r; }, function (e) { btn.disabled = false; btn.textContent = old; throw e; });
  }

  /** Marks a field as wrong, in red and for screen readers, until something else is entered. */
  function wrong(x) {
    x.setAttribute('aria-invalid', 'true');
    x.addEventListener('input', function () { x.removeAttribute('aria-invalid'); }, { once: true });
    x.focus();
  }

  /**
   * The two sign-in steps. o: {why:'apply'|'', email: fixed address or '', button: text, done: function(session)}
   */
  function signIn(box, o) {
    var msg = el('p', { class: 'msg', role: 'alert' });
    function say(t, field) {
      [].forEach.call(box.querySelectorAll('[aria-invalid]'), function (x) { x.removeAttribute('aria-invalid'); });
      msg.textContent = t || '';
      if (field) wrong(field);
    }

    function askMail(prefill) {
      box.textContent = '';
      var inp = el('input', { type: 'email', id: 'si-mail', autocomplete: 'email', inputmode: 'email', required: true, value: prefill || '' });
      var btn = el('button', { class: 'btn', type: 'submit' }, 'Send me a code');
      box.appendChild(el('form', {
        novalidate: true, onsubmit: function (e) {
          e.preventDefault(); say('');
          var mail = inp.value.trim();
          if (!/^\S+@\S+\.\S{2,}$/.test(mail)) { say('Please type your email address.', inp); return; }
          busy(btn, 'Sending…', function () { return call('code', { email: mail, why: o.why || '' }); }).then(function () { askCode(mail); }, function (x) { x.code === 'wait' ? askCode(mail, x.message) : say(x.message, x.code === 'email' && inp); });
        }
      }, el('div', { class: 'field' }, el('label', { for: 'si-mail' }, 'Your email address'), o.hint ? el('span', { class: 'hint' }, o.hint) : null, inp), msg, btn));
      if (prefill) { inp.focus(); inp.select(); } // back from the code: type the other address straight away
    }

    function askCode(mail, note) {
      box.textContent = ''; say(note);
      var inp = el('input', { class: 'code', id: 'si-code', type: 'text', inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: 7, 'aria-describedby': 'si-hint' });
      var btn = el('button', { class: 'btn', type: 'submit' }, o.button || 'Sign in');
      var again = el('button', {
        class: 'lnk', type: 'button', onclick: function () {
          say('');
          busy(again, 'Sending…', function () { return call('code', { email: mail, why: o.why || '' }); }).then(function () { window.toast('A new code is on its way.'); }, function (x) { say(x.message); });
        }
      }, 'Send a new code');
      var form = el('form', {
        novalidate: true, onsubmit: function (e) {
          e.preventDefault(); say('');
          var c = inp.value.replace(/\D/g, '');
          if (c.length !== 6) { say('The code has six digits.', inp); return; }
          busy(btn, 'Checking…', function () { return call('verify', { email: mail, code: c }).then(function (r) { return o.done(session.set(r)); }); }).catch(function (x) { say(x.message, /^(code|expired)$/.test(x.code) && inp); inp.select(); });
        }
      },
        el('div', { class: 'field' }, el('label', { for: 'si-code' }, 'Six-digit code'),
          el('span', { class: 'hint', id: 'si-hint' }, o.why === 'apply' ? 'Sent to ' + mail + '. It can take a minute; please look in the spam folder too.' : 'If ' + mail + ' has an application, a code is on its way. Please look in the spam folder too.'), inp),
        msg, el('div', { class: 'acts', style: 'margin-top:0;align-items:center' }, btn, again, o.email ? null : el('button', { class: 'lnk', type: 'button', onclick: function () { say(''); askMail(mail); } }, 'Use another address')));
      box.appendChild(form);
      inp.focus();
    }

    if (o.email) {
      box.textContent = '';
      box.appendChild(el('p', { class: 'note' }, 'Sending a code to ' + o.email + '…'));
      call('code', { email: o.email, why: o.why || '' }).then(function () { askCode(o.email); }, function (x) {
        if (x.code === 'wait') { askCode(o.email, x.message); return; }
        box.textContent = ''; say(x.message); box.appendChild(msg);
        box.appendChild(el('button', { class: 'btn', type: 'button', onclick: function () { signIn(box, o); } }, 'Try again'));
      });
    } else askMail('');
  }

  // ── words for dates and amounts ───────────────────────────────────────────
  function fmt(t, o) { return new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Kolkata' }, o)).format(new Date(t)); }
  var show = {
    day: function (t) { return fmt(t, { weekday: 'long', day: 'numeric', month: 'long' }).replace(/(\d) /, '$1\u00a0'); }, // the day and the month stay on one line
    date: function (t) { return fmt(t, { day: 'numeric', month: 'long', year: 'numeric' }).replace(/(\d) /, '$1\u00a0'); },
    time: function (t) { return fmt(t, { hour: 'numeric', minute: '2-digit', hour12: true }).replace(/\s?([ap])\.?m\.?$/i, function (m, x) { return '\u00a0' + x.toLowerCase() + 'm'; }); }, // the hour and am or pm stay on one line
    key: function (t) { return fmt(t, { year: 'numeric', month: '2-digit', day: '2-digit' }).split('/').reverse().join('-'); },
    rupees: function (n) {
      if (n === '' || n == null) return '';
      n = Number(n);
      function r(x) { return String(Math.round(x * 100) / 100); }
      return n >= 1e7 ? '₹' + r(n / 1e7) + ' crore' : n >= 1e5 ? '₹' + r(n / 1e5) + ' lakh' : '₹' + n.toLocaleString('en-IN');
    }
  };

  // Every question of the form, in order: used by the summary, the founder's page, the owner's page and the owner's list
  var QUESTIONS = [
    ['stage', 'Where you are', function (v) { return v === 'revenue' ? 'First revenue' : 'Prototype or first users'; }], ['line', 'In one line'], ['sector', 'Field'], ['url', 'Link'],
    ['what', 'What you make, and for whom'], ['since', 'Working on it for'], ['instead', 'What people use today, and why they would switch'], ['edge', 'What is hard to copy'], ['learned', 'What surprised you'],
    ['users', 'People who used it in the last seven days'], ['paying', 'Paying customers'], ['revenue', 'Revenue last month', show.rupees], ['usage', 'Who uses it, and how'],
    ['story', 'How you know each other, and the split of shares'], ['why', 'Why you'], ['city', 'City'], ['reg', 'Registered as'],
    ['raising', 'Raising now', show.rupees], ['committed', 'Already promised by others', show.rupees], ['raised', 'Raised so far', show.rupees], ['cash', 'Cash in the bank', show.rupees], ['burn', 'Spent each month', show.rupees],
    ['use', 'What the money will change in twelve months'], ['deck', 'Pitch deck'], ['heard', 'Heard about MindForge through'], ['more', 'Anything else']
  ];
  function answers(app) {
    var dl = el('dl', { class: 'answers' });
    function row(t, d) { dl.appendChild(el('div', {}, el('dt', {}, t), el('dd', {}, d))); }
    QUESTIONS.forEach(function (q) {
      var v = app[q[0]];
      if (v === '' || v == null) return;
      if (q[0] === 'story') (app.founders || []).forEach(function (f, i) {
        row(i ? 'Co-founder' : 'Founder', [el('b', {}, f.name), f.role ? ', ' + f.role : '', el('br'), [f.code === 'y' ? 'builds the product' : 'does not write code', f.full === 'y' ? 'full time' : 'not full time yet'].join(', '), f.email ? [el('br'), f.email] : null, f.phone ? [el('br'), f.phone] : null, f.link ? [el('br'), link(f.link)] : null]);
      });
      row(q[1], q[0] === 'url' || q[0] === 'deck' ? link(v) : q[2] ? q[2](v) : typeof v === 'number' ? v.toLocaleString('en-IN') : v);
    });
    return dl;
  }
  function link(u) { return /^https?:\/\//i.test(u) ? el('a', { href: u, target: '_blank', rel: 'noopener noreferrer nofollow' }, u.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '')) : u; }

  window.mf = { el: el, call: call, busy: busy, wrong: wrong, session: session, signIn: signIn, show: show, questions: QUESTIONS, answers: answers, link: link, local: local };
})();
