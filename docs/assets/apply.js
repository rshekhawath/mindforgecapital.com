// The application form: six parts, saved in this browser while typing, sent once the email address is confirmed.
(function () {
  'use strict';
  var el = mf.el, $ = function (id) { return document.getElementById(id); };
  var form = $('form'), steps = [].slice.call(form.querySelectorAll('[data-step]')), at = 0;
  var edit = null, KEY = 'mf_draft', timer, sent = false, reach = 0;
  try { if (location.hash === '#edit') edit = JSON.parse(sessionStorage.getItem('mf_edit')); } catch (e) { }

  // ── founders ──────────────────────────────────────────────────────────────
  var people = $('people'), n = 0;
  function person(p) {
    var i = ++n, first = !people.children.length;
    p = p || {};
    function f(key, label, attrs, hint) {
      var id = 'p' + i + '-' + key;
      return el('div', { class: 'field' }, el('label', { for: id }, label), hint ? el('span', { class: 'hint' }, hint) : null, el('input', Object.assign({ id: id, 'data-p': key, value: p[key] || '' }, attrs)));
    }
    function tick(key, label) {
      var c = el('input', { type: 'checkbox', 'data-p': key });
      c.checked = p[key] === 'y';
      return el('label', {}, c, el('span', {}, label));
    }
    var box = el('div', { class: 'person', role: 'group', 'aria-label': first ? 'You' : 'Co-founder' },
      el('div', { class: 'person-h' }, el('h3', {}, first ? 'You' : 'Co-founder'), first ? null : el('button', { type: 'button', class: 'lnk', onclick: function () { box.remove(); limit(); save(); $('addp').focus(); } }, 'Remove')),
      el('div', { class: 'row' }, f('name', 'Full name', { maxlength: 80, autocapitalize: 'words', autocomplete: first ? 'name' : 'off', 'data-need': 'Please give the full name.' }), f('role', 'What they do in the company'.replace('they do', first ? 'you do' : 'they do'), { maxlength: 60, placeholder: 'For example: sales' })),
      el('div', { class: 'row' }, f('email', 'Email', { type: 'email', maxlength: 120, inputmode: 'email', autocomplete: first ? 'email' : 'off', 'data-need': first ? 'Please give your email address. You sign in with it later.' : null, 'data-mail': true }), f('phone', first ? 'Phone' : 'Phone (if they agree)', { type: 'tel', maxlength: 20, inputmode: 'tel', autocomplete: first ? 'tel' : 'off' })),
      f('link', 'LinkedIn or personal page', { maxlength: 300, inputmode: 'url', autocapitalize: 'none', autocorrect: 'off', spellcheck: 'false', 'data-url': true, autocomplete: 'off' }),
      el('div', { class: 'opts two' }, tick('code', 'Builds the product'), tick('full', 'Works on it full time')));
    people.appendChild(box);
    if (edit && first) { var m = box.querySelector('[data-p=email]'); m.readOnly = true; m.title = 'This is the address you sign in with.'; }
    limit();
    return box;
  }
  function limit() { $('addp').hidden = people.children.length >= 5; }
  $('addp').addEventListener('click', function () { person().querySelector('input').focus(); save(); });

  // ── reading and filling ───────────────────────────────────────────────────
  function read() {
    var d = {};
    [].forEach.call(form.querySelectorAll('[name]'), function (x) {
      if (x.type === 'radio') { if (x.checked) d[x.name] = x.value; else if (!(x.name in d)) d[x.name] = ''; } else d[x.name] = x.value.trim();
    });
    d.founders = [].map.call(people.children, function (b) {
      var p = {};
      [].forEach.call(b.querySelectorAll('[data-p]'), function (x) { p[x.getAttribute('data-p')] = x.type === 'checkbox' ? (x.checked ? 'y' : 'n') : x.value.trim(); });
      return p;
    });
    return d;
  }
  function fill(d) {
    Object.keys(d).forEach(function (k) {
      if (k === 'founders') return;
      [].forEach.call(form.querySelectorAll('[name="' + k + '"]'), function (x) {
        if (x.type === 'radio') x.checked = x.value === d[k];
        else {
          if (x.tagName === 'SELECT' && d[k] && ![].some.call(x.options, function (o) { return o.value === d[k]; })) x.appendChild(el('option', {}, d[k]));
          x.value = x.hasAttribute('data-num') ? tidy(d[k]) : d[k];
        }
      });
    });
    people.textContent = '';
    (d.founders && d.founders.length ? d.founders : [{}]).forEach(person);
    [].forEach.call(form.querySelectorAll('input,textarea'), aid);
    fit();
  }

  var NOTNUM = 'Please write a number, such as 40,000 or 4 lakh.';

  // ── small helps next to the fields ────────────────────────────────────────
  // "15 lakh", "1.2 cr" and "40,000" are numbers. Empty stays empty, anything else is NaN.
  function amount(s) {
    s = String(s == null ? '' : s).toLowerCase().replace(/[₹,\s]|rs\.?/g, '');
    if (!s) return '';
    var m = /^(\d+\.?\d*|\.\d+)(k|thousand|l|lac|lacs|lakh|lakhs|c|cr|crore|crores)?$/.exec(s), u = m && m[2] ? m[2].charAt(0) : '';
    return m ? Math.round(parseFloat(m[1]) * (!u ? 1 : u === 'l' ? 1e5 : u === 'c' ? 1e7 : 1e3)) : NaN;
  }
  function tidy(s) { var v = amount(s); return v === '' ? '' : isNaN(v) ? String(s) : group(String(v)); }
  function group(s) {
    s = s.replace(/[^\d]/g, '').replace(/^0+(?=\d)/, '');
    return s.length > 3 ? s.slice(0, -3).replace(/\B(?=(\d\d)+$)/g, ',') + ',' + s.slice(-3) : s;
  }
  function aid(x) {
    var f = x.closest('.field');
    if (!f) return;
    if (x.hasAttribute('data-count')) {
      var c = f.querySelector('.count') || f.appendChild(el('span', { class: 'count', 'aria-hidden': 'true' })), left = x.maxLength - x.value.length;
      c.textContent = left <= Math.max(40, x.maxLength / 5) ? left + ' characters left' : '';
    }
    if (x.getAttribute('data-num') === 'money') {
      var w = f.querySelector('.words') || f.appendChild(el('span', { class: 'hint words', style: 'margin:6px 0 0' })), v = amount(x.value);
      w.textContent = v >= 1e5 ? mf.show.rupees(v) : '';
    }
  }
  form.addEventListener('input', function (e) {
    var x = e.target;
    if (!$('verify').hidden) { $('verify').hidden = true; form.querySelector('.formfoot').hidden = false; label(); }
    if (x.hasAttribute && x.hasAttribute('data-num') && /^[\d,\s]*$/.test(x.value)) {
      var end = x.value.length - x.selectionEnd, g = group(x.value);
      if (g !== x.value) { x.value = g; var p = Math.max(0, g.length - end); x.setSelectionRange(p, p); }
    }
    aid(x);
    clear(x.closest('.field,fieldset'));
    if (x.name === 'stage') { fit(); if (/idea|late/.test(x.value)) window.countThis(x.value === 'idea' ? 'apply-early' : 'apply-late'); }
    save();
  });

  form.addEventListener('focusout', function (e) {
    var x = e.target;
    if (!x.hasAttribute || !x.hasAttribute('data-num') || !x.value.trim()) return;
    x.value = tidy(x.value); aid(x); save();
    if (isNaN(amount(x.value))) mark(x.closest('.field'), x, NOTNUM);
  });

  function stage() { var c = form.querySelector('[name=stage]:checked'); return c ? c.value : ''; }
  function fit() {
    var s = stage(), stop = s === 'idea' || s === 'late';
    $('no-idea').hidden = s !== 'idea';
    $('no-late').hidden = s !== 'late';
    $('fit-more').hidden = stop;
    if (at === 0) $('next').hidden = stop;
  }

  // ── keeping the draft ─────────────────────────────────────────────────────
  function save() {
    if (edit || sent) return;
    clearTimeout(timer);
    timer = setTimeout(keep, 400);
  }
  function keep() {
    timer = 0;
    try {
      localStorage.setItem(KEY, JSON.stringify({ t: Date.now(), at: at, reach: reach, d: read() }));
      $('saved').textContent = 'Saved on this device';
    } catch (e) { $('saved').textContent = 'Your browser does not let me save a draft'; }
  }
  addEventListener('pagehide', function () { if (timer) { clearTimeout(timer); keep(); } });

  // ── checking ──────────────────────────────────────────────────────────────
  function clear(f) { if (f) { f.classList.remove('bad'); var m = f.querySelector('.msg'); if (m) m.remove(); [].forEach.call(f.querySelectorAll('[aria-invalid]'), function (x) { x.removeAttribute('aria-invalid'); x.removeAttribute('aria-describedby'); }); } }
  function mark(f, x, text) {
    clear(f);
    var id = (x.id || x.name) + '-m';
    f.classList.add('bad');
    f.appendChild(el('span', { class: 'msg', id: id }, text));
    x.setAttribute('aria-invalid', 'true');
    x.setAttribute('aria-describedby', id);
  }
  function problems(step) {
    var bad = [];
    [].forEach.call(step.querySelectorAll('fieldset[data-need]'), function (f) { if (!stage()) bad.push([f, f.querySelector('input'), f.getAttribute('data-need')]); });
    [].forEach.call(step.querySelectorAll('input,textarea,select'), function (x) {
      var f = x.closest('.field'), v = x.value.trim(), need = x.getAttribute('data-need');
      if (!f) return;
      if (need && !v) bad.push([f, x, need]);
      else if (v && x.hasAttribute('data-num') && isNaN(amount(v))) bad.push([f, x, NOTNUM]);
      else if (v && x.hasAttribute('data-mail') && !/^\S+@\S+\.\S{2,}$/.test(v)) bad.push([f, x, 'This does not look like an email address.']);
      else if (v && x.hasAttribute('data-url') && !/^(https?:\/\/)?[^\s"'<>\\/]+\.[^\s"'<>\\]{2,}$/i.test(v)) bad.push([f, x, 'This does not look like a link. It should read like example.com.']);
    });
    return bad;
  }
  function check(i) {
    [].forEach.call(steps[i].querySelectorAll('.bad'), clear);
    var bad = problems(steps[i]);
    bad.forEach(function (b) { mark(b[0], b[1], b[2]); });
    if (bad.length) {
      bad[0][1].focus();
      // an iPhone goes to a text field by itself, but not to a round button or a menu; and the question and the message must both be readable
      var r = bad[0][0].getBoundingClientRect();
      if (r.top < 76 || r.bottom > innerHeight) bad[0][0].scrollIntoView();
    }
    return !bad.length;
  }

  // ── moving between the parts ──────────────────────────────────────────────
  var bar = $('stepper');
  steps.forEach(function (s, i) {
    bar.appendChild(el('li', {}, el('button', { type: 'button', onclick: function () { if (i !== at) go(i); } }, s.getAttribute('data-step'))));
  });
  function go(i, quiet) {
    at = i;
    if (i > reach && !edit) window.countThis('apply-' + (i + 1)); // how far people get, not what they write
    reach = Math.max(reach, i);
    steps.forEach(function (s, k) { s.hidden = k !== i; });
    [].forEach.call(bar.children, function (li, k) {
      li.className = k === i ? 'now' : k <= reach ? 'done' : '';
      li.firstChild.disabled = k > reach && !edit;
      if (k === i) li.firstChild.setAttribute('aria-current', 'step'); else li.firstChild.removeAttribute('aria-current');
      li.firstChild.setAttribute('aria-label', 'Part ' + (k + 1) + ' of ' + steps.length + ': ' + steps[k].getAttribute('data-step'));
    });
    $('part').textContent = 'Part ' + (i + 1) + ' of ' + steps.length + ': ' + steps[i].getAttribute('data-step');
    $('back').hidden = i === 0;
    $('next').hidden = false;
    $('form-m').textContent = '';
    $('verify').hidden = true;
    form.querySelector('.formfoot').hidden = false;
    label();
    if (i === 0) fit();
    if (i === steps.length - 1) { var r = $('review'); r.textContent = ''; r.appendChild(mf.answers(numbers(read()))); }
    if (!quiet) {
      steps[i].querySelector('h2').focus({ preventScroll: true });
      form.scrollIntoView({ block: 'start', behavior: 'auto' });
      save();
    }
  }
  function label() {
    var last = at === steps.length - 1, s = mf.session.get();
    $('next').textContent = !last ? 'Continue' : edit ? 'Save my changes' : s && s.email === mail() ? 'Send my application' : 'Confirm my email and send';
  }
  function mail() { var x = people.querySelector('[data-p=email]'); return x ? x.value.trim().toLowerCase() : ''; }
  function numbers(d) {
    ['users', 'paying', 'revenue', 'raising', 'committed', 'raised', 'cash', 'burn'].forEach(function (k) { var v = amount(d[k]); d[k] = isNaN(v) ? '' : v; });
    return d;
  }

  $('back').addEventListener('click', function () { go(at - 1); });
  $('agree').addEventListener('change', function () { $('agree-m').textContent = ''; });
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (!check(at)) return;
    if (at < steps.length - 1) { go(at + 1); return; }
    for (var i = 0; i < steps.length - 1; i++) if (problems(steps[i]).length) { go(i); check(i); return; }
    if (stage() !== 'proto' && stage() !== 'revenue') { go(0); return; }
    if (edit) { change(); return; }
    if (!$('agree').checked) { $('agree-m').textContent = 'Please tick this box so that I may read your answers.'; mf.wrong($('agree')); return; }
    var s = mf.session.get();
    if (s && s.email === mail()) { send(); return; }
    $('verify').hidden = false;
    form.querySelector('.formfoot').hidden = true;
    mf.signIn($('verify'), { why: 'apply', email: mail(), button: 'Send my application', done: function () { return post(); } });
    $('verify').scrollIntoView({ block: 'center' });
  });

  function post() {
    return mf.call('submit', { app: numbers(read()), agree: true }).then(thanks);
  }
  function send() {
    mf.busy($('next'), 'Sending…', post).catch(function (x) {
      if (x.code === 'auth') { label(); form.requestSubmit ? form.requestSubmit() : $('next').click(); return; }
      $('form-m').textContent = x.message;
    });
  }
  function change() {
    mf.busy($('next'), 'Saving…', function () { return mf.call('save', { id: edit.id, app: numbers(read()) }); }).then(function () {
      try { sessionStorage.removeItem('mf_edit'); } catch (e) { }
      location.href = '/dashboard/';
    }, function (x) { $('form-m').textContent = x.message; });
  }
  function thanks(r) {
    sent = true;
    if (!r.again) window.countThis('apply-sent');
    clearTimeout(timer); timer = 0;
    try { localStorage.removeItem(KEY); } catch (e) { }
    form.hidden = true; $('intro').hidden = true; $('draft').hidden = true; $('verify').hidden = true;
    var d = $('done');
    d.hidden = false;
    d.appendChild(el('h2', {}, r.again ? 'Your answers are updated' : 'It has arrived. Thank you'));
    d.appendChild(el('p', { style: 'margin-top:12px' }, 'I will read it myself. Your application’s number is ', el('b', {}, r.id), '. A confirmation is on its way to ' + mail() + '.'));
    d.appendChild(el('ul', { class: 'ticks' }, el('li', {}, 'Your own page shows where it stands, and any question I have'), el('li', {}, 'You can still correct an answer there'), el('li', {}, 'If I invite you to a call, you pick the time there too')));
    d.appendChild(el('div', { class: 'acts' }, el('a', { class: 'btn', href: '/dashboard/' }, 'Go to my page'), el('a', { class: 'btn btn-o', href: '/interview/' }, 'See how the call works')));
    d.focus();
    scrollTo(0, 0);
  }

  // ── start ─────────────────────────────────────────────────────────────────
  form.hidden = false;
  if (edit) {
    fill(edit.app);
    $('intro').textContent = 'You are changing the application you already sent. Nothing changes until you save.';
    $('agree-l').hidden = true;
    $('last-p').textContent = 'Look over your answers, then save.';
    go(0, true);
  } else {
    var old = null, name = ''; // the name was written on the cheque on the homepage
    try { name = sessionStorage.getItem('mf_name') || ''; old = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    if (old && old.d) {
      old.d.company = old.d.company || name;
      fill(old.d);
      reach = Math.min(old.reach || 0, steps.length - 1);
      go(Math.min(old.at || 0, steps.length - 1), true);
      var box = $('draft');
      box.hidden = false;
      box.append('Your draft from ' + mf.show.date(old.t) + ' is back. ', el('button', {
        type: 'button', class: 'lnk', onclick: function () { try { localStorage.removeItem(KEY); } catch (e) { } form.reset(); fill({}); reach = 0; go(0, true); box.hidden = true; }
      }, 'Start again from an empty form'));
    } else {
      fill(name ? { company: name } : {});
      go(0, true);
    }
  }
})();
