// The owner's page. Three parts: the numbers of the website, the applications, the settings.
// Every email is shown before it is sent.
(function () {
  'use strict';
  var el = mf.el, show = mf.show, $ = function (id) { return document.getElementById(id); }, box = $('adm'), bar = $('at'), range = $('ar'), data = null, tab = 'mine', find = '', openId = null, view = '';
  var NAME = { 'new': 'New', asked: 'Question sent', answered: 'Answered', invited: 'Invited', booked: 'Call booked', met: 'Call done', yes: 'Yes sent', closed: 'Invested', no: 'Declined' };
  var TONE = { 'new': 'w', answered: 'w', met: 'w', booked: 'g', yes: 'g', closed: 'g', no: 'n' };
  var MINE = ['new', 'answered', 'met'], THEIRS = ['asked', 'invited', 'booked'], DONE = ['yes', 'closed', 'no'];
  function inTab(a, t) { return t === 'mine' ? MINE.indexOf(a.status) >= 0 : t === 'theirs' ? THEIRS.indexOf(a.status) >= 0 : t === 'done' ? DONE.indexOf(a.status) >= 0 : true; }
  function tag(s) { return el('span', { class: 'tag ' + (TONE[s] || '') }, NAME[s] || s); }
  function ago(t) { var d = Math.floor((Date.now() - Date.parse(t)) / 864e5); return d < 1 ? 'today' : d === 1 ? 'yesterday' : d + ' days ago'; }


  function head(title, lead) {
    $('ah').textContent = title;
    var l = $('al'); l.textContent = ''; l.hidden = !lead;
    [].concat(lead || []).forEach(function (x) { l.append(x); });
  }
  function start() {
    head('Sign in', 'This page is for the owner.');
    bar.parentNode.hidden = true;
    box.className = 'wrap lift slim';
    box.textContent = '';
    var c = el('div', { class: 'card formcard' }), p = el('div');
    c.appendChild(p); box.appendChild(c);
    mf.signIn(p, { done: function (s) { if (!s.admin) { location.href = '/dashboard/'; return; } return load(); } });
  }
  function oops(x) { if (x.code === 'auth') start(); else window.toast(x.message); }
  function trouble(into, x, again) {
    if (x.code === 'auth') { start(); return; }
    into.textContent = '';
    into.appendChild(el('p', { class: 'note bad-n', role: 'alert' }, x.message));
    into.appendChild(el('div', { class: 'acts' }, el('button', { class: 'btn', type: 'button', onclick: again }, 'Try again')));
  }
  function load() {
    if (!data) { head('Overview', 'One moment…'); box.className = 'wrap'; box.textContent = ''; }
    return mf.call('a_list').then(function (r) { data = r; route(); }, function (x) { trouble(box, x, load); });
  }

  // ── which part is open stands in the address, so that "back" works: #applications, #settings, or the number of one application
  var VIEWS = [['', 'Overview'], ['applications', 'Applications'], ['settings', 'Settings']];
  function go(to) { if (location.hash !== (to ? '#' + to : '')) history.pushState(null, '', to ? '#' + to : location.pathname); route(); }
  function count(t) { return data.apps.filter(function (a) { return inTab(a, t); }).length; }
  function route() {
    if (!data) return;
    var h = location.hash.slice(1), id = /^MF-/.test(h) ? h : null, was = view;
    view = id || h === 'applications' ? 'applications' : h === 'settings' ? h : '';
    var fresh = was !== view || !box.firstChild || !data.drawn;
    data.drawn = true;
    parts();
    if (view === 'applications') { openId = id; if (fresh) apps(true); else { list(); one(); } }
    else if (view === 'settings') { if (fresh) settings(); }
    else if (fresh) overview();
  }
  function parts() {
    bar.parentNode.hidden = false;
    range.hidden = view !== '';
    bar.textContent = '';
    VIEWS.forEach(function (v) {
      var n = v[0] === 'applications' ? count('mine') : 0;
      bar.appendChild(el('button', { class: 'tab', type: 'button', 'aria-pressed': String(view === v[0]), onclick: function () { go(v[0]); } }, v[1], n ? el('b', {}, n, el('span', { class: 'vh' }, ' waiting for your answer')) : null));
    });
  }
  addEventListener('popstate', route);

  // ── the overview ──────────────────────────────────────────────────────────
  function overview() {
    var wait = data.apps.filter(function (a) { return inTab(a, 'mine'); }).sort(function (x, y) { return x.since < y.since ? -1 : 1; }), n = wait.length, lead = [];
    var d = n ? Math.floor((Date.now() - Date.parse(wait[0].since)) / 864e5) : 0, time = d < 1 ? 'less than a day' : d === 1 ? 'one day' : d + ' days';
    var next = data.apps.filter(function (a) { return a.status === 'booked' && Date.parse(a.interview) > Date.now() - 36e5; }).sort(function (x, y) { return x.interview < y.interview ? -1 : 1; })[0];
    lead.push(n ? el('button', { class: 'lnk', type: 'button', onclick: function () { tab = 'mine'; go('applications'); } }, n === 1 ? 'One application waits for your answer' : n + ' applications wait for your answer') : 'No application waits for your answer', n ? (n > 1 ? ', the oldest for ' : ', for ') + time + '.' : '.');
    if (next) lead.push(' Next call: ', el('button', { class: 'lnk', type: 'button', onclick: function () { go(next.id); } }, next.company), ' on ' + show.day(next.interview) + ', ' + show.time(next.interview) + '.');
    head('Overview', lead);
    box.className = 'wrap lift';
    box.textContent = '';
    var w = el('div', { class: 'numbers' });
    box.appendChild(w);
    window.mfNumbers(w, range, data.apps, function (x, again) { trouble(w, x, again); });
    box.appendChild(foot());
  }
  function foot() { return el('p', { class: 'meta', style: 'margin-top:30px' }, 'Signed in as ' + mf.session.get().email + '. ', el('button', { class: 'lnk', type: 'button', onclick: function () { mf.session.clear(); data = null; view = ''; start(); scrollTo(0, 0); } }, 'Sign out')); }

  // ── the applications ──────────────────────────────────────────────────────
  var listBox, detBox, grid;
  function apps(direct) {
    head('Applications', 'Read, ask, invite, decide. Each email is shown to you before it goes out.');
    box.className = 'wrap roomy';
    box.textContent = '';
    if (!openId && !count(tab)) tab = 'all';
    if (direct && openId && !data.apps.some(function (a) { return a.id === openId && inTab(a, tab); })) tab = 'all';
    var tabs = [['mine', 'Waiting for me'], ['theirs', 'Waiting for them'], ['done', 'Decided'], ['all', 'All']];
    box.appendChild(el('div', { class: 'tabs', role: 'group', 'aria-label': 'Show' }, tabs.map(function (t) {
      return el('button', { class: 'tab', type: 'button', 'aria-pressed': String(tab === t[0]), onclick: function () { tab = t[0]; openId = null; history.replaceState(null, '', '#applications'); apps(); } }, t[1] + ' (' + count(t[0]) + ')');
    }), data.apps.length ? el('button', { class: 'tab first', type: 'button', onclick: csv }, 'Download the list') : null));
    var s = el('input', { type: 'text', placeholder: 'Find a company, person or city', 'aria-label': 'Find', value: find, oninput: function () { find = s.value; list(); } });
    listBox = el('div', { class: 'apps' });
    detBox = el('div', { id: 'det' });
    grid = el('div', { class: 'adm' }, el('div', { class: 'adm-l' }, el('div', { style: 'margin-bottom:12px' }, s), listBox), detBox);
    box.appendChild(grid);
    box.appendChild(foot());
    list(); one();
  }
  function list() {
    var q = find.trim().toLowerCase();
    listBox.textContent = '';
    var hits = data.apps.filter(function (a) { return inTab(a, tab) && (!q || [a.company, a.line, a.founder, a.city, a.email, a.sector, a.id].join(' ').toLowerCase().indexOf(q) >= 0); });
    hits.forEach(function (a) {
      listBox.appendChild(el('button', { class: 'app', type: 'button', 'data-id': a.id, 'aria-pressed': String(a.id === openId), onclick: function () { go(a.id); } },
        el('span', { class: 'app-t' }, el('b', {}, a.company), tag(a.status)), el('span', { class: 'app-l' }, a.line),
        el('span', { class: 'meta' }, [a.stage === 'revenue' ? 'First revenue' : 'Prototype', a.city, show.rupees(a.raising), ago(a.received)].filter(Boolean).join(', '))));
    });
    if (!hits.length) listBox.appendChild(el('p', { class: 'meta' }, data.apps.length ? 'Nothing here.' : 'Nothing here yet.'));
  }

  // ── one application ───────────────────────────────────────────────────────
  function one() {
    var id = openId;
    grid.classList.toggle('one', !!id); // on a small screen the list makes room
    detBox.textContent = '';
    if (!id) { detBox.appendChild(el('div', { class: 'card' }, el('p', {}, data.apps.length ? 'Choose an application from the list.' : 'No applications yet. They appear here as soon as someone applies, and you get an email each time.'))); return; }
    detBox.appendChild(el('p', { class: 'note', role: 'status' }, 'Opening…'));
    mf.call('a_get', { id: id }).then(function (r) { if (openId === id && view === 'applications') { detail(r.app); if (innerWidth <= 1024) scrollTo(0, Math.max(0, grid.getBoundingClientRect().top + scrollY - 90)); } }, function (x) { if (openId !== id) return; if (x.code === 'gone') { window.toast(x.message); go('applications'); } else trouble(detBox, x, one); });
  }
  function changed(app, text) {
    if (text) window.toast(text);
    return mf.call('a_list').then(function (r) { data = r; data.drawn = true; parts(); if (view === 'applications') apps(); }, oops);
  }
  var WORD = { received: 'Applied', edited: 'Changed the answers', asked: 'Your question', answered: 'Their answer', invited: 'Invited to a call', booked: 'Booked', moved: 'Moved to', cancelled: 'Cancelled', met: 'Call took place', yes: 'You said yes', no: 'You said no', closed: 'Invested', reopened: 'Put back to new' };


  function detail(a) {
    var p = a.app.founders[0], act = el('div'), st = a.status, n = el('textarea', { rows: 4, id: 'nt', maxlength: 8000, value: a.notes }), nb = el('button', { class: 'btn btn-o btn-s', type: 'button' }, 'Save my notes');
    nb.addEventListener('click', function () { mf.busy(nb, 'Saving…', function () { return mf.call('a_note', { id: a.id, notes: n.value }); }).then(function () { window.toast('Notes saved. Only you can see them.'); }, oops); });
    function b(text, kind, main) { return el('button', { class: 'btn btn-s' + (main ? '' : kind === 'no' ? ' btn-x' : ' btn-o'), type: 'button', onclick: function () { write(a, kind, act); } }, text); }
    function m(text, to) { var x = el('button', { class: 'btn btn-s btn-o', type: 'button', onclick: function () { mf.busy(x, 'Saving…', function () { return mf.call('a_mark', { id: a.id, to: to }); }).then(function (r) { changed(r.app, 'Saved.'); }, oops); } }, text); return x; }
    var can = [];
    if (st === 'new' || st === 'answered') can = [b('Invite to a call', 'invite', true), b('Ask a question', 'ask'), b('Decline', 'no')];
    if (st === 'answered') can.splice(2, 0, b('Say yes', 'yes'));
    if (st === 'asked') can = [b('Invite to a call', 'invite', true), b('Ask again', 'ask'), b('Decline', 'no')];
    if (st === 'invited') can = [m('We already talked', 'met'), b('Decline', 'no')];
    if (st === 'booked') can = [m('The call took place', 'met'), b('Say yes', 'yes'), b('Decline', 'no')];
    if (st === 'met') can = [b('Say yes', 'yes', true), b('Another call', 'invite'), b('Ask a question', 'ask'), b('Decline', 'no')];
    if (st === 'yes') can = [m('Papers signed, money sent', 'closed')];
    if (st === 'no') can = [m('Put back to new', 'new')];
    detBox.textContent = '';
    detBox.appendChild(el('button', { class: 'lnk back', type: 'button', onclick: function () { go('applications'); } }, 'Back to the list'));
    detBox.appendChild(el('article', { class: 'card' },
      el('div', { class: 'app-t' }, el('h2', { class: 'small' }, a.app.company), tag(st)), el('p', { style: 'margin-top:6px' }, a.app.line),
      el('p', { class: 'meta', style: 'margin-top:8px' }, a.id + ', applied ' + ago(a.received) + '. ', el('a', { href: 'mailto:' + a.email }, a.email), p.phone ? [', ', el('a', { href: 'tel:' + p.phone.replace(/[^\d+]/g, '') }, p.phone)] : null),
      a.status === 'booked' ? el('p', { class: 'note good', style: 'margin-top:14px' }, show.day(a.interview) + ', ' + show.time(a.interview) + '. ', a.meet ? mf.link(a.meet) : 'The link is in your calendar.') : null,
      can.length ? el('div', { class: 'acts', style: 'margin-top:18px' }, can) : null, act,
      el('div', { class: 'field', style: 'margin:26px 0 0' }, el('label', { for: 'nt' }, 'My notes'), el('span', { class: 'hint' }, 'Only you see these.'), n, el('div', { style: 'margin-top:10px' }, nb)),
      el('h3', { style: 'margin:28px 0 4px' }, 'Answers'), mf.answers(a.app),
      el('h3', { style: 'margin:28px 0 4px' }, 'What happened'), el('ul', { class: 'log' }, a.log.slice().reverse().map(function (l) { return el('li', {}, el('time', {}, show.date(l.t) + ', ' + show.time(l.t)), WORD[l.k] || l.k, l.x ? ': ' + l.x : ''); })),
      el('div', { class: 'acts' }, wipe(a))));
  }
  function wipe(a) {
    var w = el('div'), first = el('button', { class: 'lnk', type: 'button', style: 'color:var(--red)', onclick: function () { w.textContent = ''; w.appendChild(el('span', {}, 'Delete ' + a.app.company + ' for good? ')); w.appendChild(yes); w.appendChild(el('button', { class: 'lnk', type: 'button', style: 'margin-left:14px', onclick: function () { w.textContent = ''; w.appendChild(first); } }, 'Keep it')); } }, 'Delete this application');
    var yes = el('button', { class: 'btn btn-s btn-x', type: 'button', onclick: function () { mf.busy(yes, 'Deleting…', function () { return mf.call('a_delete', { id: a.id }); }).then(function () { openId = null; history.replaceState(null, '', '#applications'); changed(null, 'Deleted.'); }, oops); } }, 'Yes, delete');
    w.appendChild(first);
    return w;
  }

  // ── writing to a founder ──────────────────────────────────────────────────
  function write(a, kind, w) {
    w.textContent = '';
    w.appendChild(el('p', { class: 'note', style: 'margin-top:16px' }, 'Preparing a draft…'));
    mf.call('a_draft', { id: a.id, kind: kind }).then(function (d) {
      w.textContent = '';
      var s = el('input', { id: 'ms', type: 'text', maxlength: 150, value: d.subject }), t = el('textarea', { id: 'mt', rows: 13, maxlength: 6000, value: d.body }), m = el('p', { class: 'msg', role: 'alert' });
      var go = el('button', { class: 'btn', type: 'submit' }, 'Send to ' + d.to);
      w.appendChild(el('form', {
        class: 'mailbox', novalidate: true, onsubmit: function (e) {
          e.preventDefault(); m.textContent = '';
          var gap = t.value.match(/\[(Your|Amount)[^\]]*\]/);
          if (gap) { m.textContent = 'Please replace the text in square brackets first.'; t.focus(); t.setSelectionRange(gap.index, gap.index + gap[0].length); return; }
          mf.busy(go, 'Sending…', function () { return mf.call('a_send', { id: a.id, kind: kind, subject: s.value, body: t.value }); }).then(function (r) { changed(r.app, 'Sent to ' + d.to + '.'); }, function (x) { m.textContent = x.message; });
        }
      }, el('p', { class: 'meta', style: 'margin-bottom:12px' }, { ask: 'They answer on their own page, and you get an email.', invite: 'They can then pick any free time in your calendar.', no: a.status === 'booked' ? 'This also cancels the booked call.' : 'Their page will show “Not this time”.', yes: 'Their page will show “It is a yes”.' }[kind]),
        el('div', { class: 'field' }, el('label', { for: 'ms' }, 'Subject'), s), el('div', { class: 'field' }, el('label', { for: 'mt' }, 'Email'), t), m,
        el('div', { class: 'acts', style: 'margin-top:0' }, go, el('button', { class: 'btn btn-o', type: 'button', onclick: function () { w.textContent = ''; } }, 'Not now'))));
      var gap = t.value.match(/\[(Your|Amount)[^\]]*\]/);
      t.focus();
      if (gap) t.setSelectionRange(gap.index, gap.index + gap[0].length); else t.setSelectionRange(0, 0);
      w.scrollIntoView({ block: 'nearest' });
    }, function (x) { w.textContent = ''; oops(x); });
  }

  // ── settings ──────────────────────────────────────────────────────────────
  function settings() {
    head('Settings', 'When founders may book a call, and whether everything is connected.');
    box.className = 'wrap lift slim';
    box.textContent = '';
    box.appendChild(times());
    var c = el('div', { class: 'card', style: 'margin-top:22px' }, el('h2', { class: 'small' }, 'Connections'), el('p', { class: 'meta', role: 'status', style: 'margin-top:10px' }, 'Looking…'));
    box.appendChild(c);
    check(c);
    box.appendChild(el('div', { class: 'card', style: 'margin-top:22px' }, el('h2', { class: 'small' }, 'Old applications'), el('p', { style: 'margin:8px 0 14px;color:var(--t2)' }, 'The privacy page promises that declined applications are deleted after twelve months.'), el('button', { class: 'btn btn-o btn-s', type: 'button', onclick: old }, 'Delete those older than a year')));
    box.appendChild(foot());
  }
  function times() {
    var s = JSON.parse(JSON.stringify(data.settings)), D = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    function clock(m) { return show.time(Date.UTC(2027, 0, 4) - 198e5 + m * 6e4); }
    function sel(id, from, to, step, val, word) { var x = el('select', { id: id }); for (var i = from; i <= to; i += step) x.appendChild(el('option', { value: i, selected: i === val }, word(i))); return x; }
    var f = sel('tf', 0, 1410, 30, s.from, clock), t = sel('tt', 30, 1440, 30, s.to, function (m) { return m === 1440 ? 'midnight' : clock(m); });
    var no = sel('tn', 0, 0, 1, 0, String), ah = sel('ta', 0, 0, 1, 0, String), mo = sel('tm', 0, 10, 1, s.most, function (i) { return i ? 'At most ' + i : 'No limit'; });
    no.textContent = ''; [2, 6, 12, 24, 48, 72].forEach(function (h) { no.appendChild(el('option', { value: h, selected: h === s.notice }, h < 48 ? h + ' hours' : h / 24 + ' days')); });
    ah.textContent = ''; [7, 14, 21, 30, 45, 60].forEach(function (d) { ah.appendChild(el('option', { value: d, selected: d === s.ahead }, d + ' days')); });
    var days = [1, 2, 3, 4, 5, 6, 0].map(function (d) { var c = el('input', { type: 'checkbox', value: d }); c.checked = s.days.indexOf(d) >= 0; return el('label', {}, c, D[d]); });
    var offBox = el('div', { class: 'chips', style: 'margin-top:10px' }), date = el('input', { type: 'date', id: 'td', style: 'max-width:200px' });
    function offs() { offBox.textContent = ''; s.off.forEach(function (d) { offBox.appendChild(el('button', { class: 'chip', type: 'button', 'aria-label': 'Remove ' + d, onclick: function () { s.off = s.off.filter(function (x) { return x !== d; }); offs(); } }, show.date(d + 'T06:00:00Z'), el('span', {}, '✕'))); }); }
    offs();
    var opn = el('input', { type: 'checkbox' }), cnt = el('input', { type: 'checkbox' }); opn.checked = s.open; cnt.checked = s.count !== false;
    var m = el('p', { class: 'msg', role: 'alert' }), go = el('button', { class: 'btn', type: 'submit' }, 'Save');
    function field(id, label, x, hint) { return el('div', { class: 'field' }, el('label', { for: id }, label), hint ? el('span', { class: 'hint' }, hint) : null, x); }
    return el('form', {
      class: 'card formcard', novalidate: true, onsubmit: function (e) {
        e.preventDefault(); m.textContent = '';
        var v = { days: days.filter(function (l) { return l.firstChild.checked; }).map(function (l) { return Number(l.firstChild.value); }), from: +f.value, to: +t.value, notice: +no.value, ahead: +ah.value, most: +mo.value, off: s.off, open: opn.checked, count: cnt.checked };
        mf.busy(go, 'Saving…', function () { return mf.call('a_settings', { settings: v }); }).then(function (r) { data.settings = r.settings; window.toast('Saved. ' + r.free + ' half hours can be booked now.'); }, function (x) { m.textContent = x.message; });
      }
    }, el('h2', { class: 'small' }, 'Call times'), el('p', { style: 'margin:8px 0 20px' }, 'Anything already in your Google Calendar is blocked by itself, as long as the entry is marked “Busy”.'),
      el('div', { class: 'field' }, el('span', { class: 'lb' }, 'Days'), el('div', { class: 'wk' }, days)), el('div', { class: 'row' }, field('tf', 'From', f), field('tt', 'Until', t)), el('div', { class: 'row' }, field('tn', 'Shortest notice', no), field('ta', 'How far ahead', ah)), field('tm', 'Calls in one day', mo),
      el('div', { class: 'field' }, el('label', { for: 'td' }, 'Days off'), el('span', { class: 'hint' }, 'Holidays and travel. Click a date below to remove it.'), el('div', { style: 'display:flex;gap:10px' }, date, el('button', { class: 'btn btn-o btn-s', type: 'button', onclick: function () { if (date.value && s.off.indexOf(date.value) < 0) { s.off.push(date.value); s.off.sort(); offs(); date.value = ''; } } }, 'Add')), offBox),
      el('label', { class: 'agree' }, opn, el('span', {}, 'Founders I invite may book calls. Untick this to pause.')), el('label', { class: 'agree', style: 'margin:12px 0 22px' }, cnt, el('span', {}, 'Count visits to the website, as totals of a day.')), m, go);
  }

  function check(c) {
    mf.call('a_check').then(function (r) {
      var fine = r.checks.every(function (x) { return x.ok; });
      c.textContent = '';
      c.appendChild(el('h2', { class: 'small' }, fine ? 'Everything is connected' : 'Something needs attention'));
      c.appendChild(el('ul', { class: 'log', style: 'margin-top:14px' }, r.checks.map(function (x) { return el('li', {}, el('span', { class: 'tag ' + (x.ok ? 'g' : 'w'), style: 'margin-right:10px' }, x.ok ? 'Fine' : 'Problem'), x.name + ': ' + x.text); })));
      c.appendChild(el('p', { class: 'meta', style: 'margin-top:12px' }, 'Version ' + r.version + '. ', el('button', { class: 'lnk', type: 'button', onclick: function (e) { mf.busy(e.currentTarget, 'Looking…', function () { return Promise.resolve(check(c)); }); } }, 'Look again')));
    }, function (x) { trouble(c, x, function () { c.textContent = 'Looking…'; check(c); }); });
  }
  function old(e) {
    var b = e.currentTarget;
    if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'Click again to delete them for good'; return; }
    mf.busy(b, 'Deleting…', function () { return mf.call('a_delete', { old: true }); }).then(function (r) { b.dataset.sure = ''; b.textContent = 'Delete those older than a year'; changed(null, r.deleted ? r.deleted + ' deleted.' : 'There were none.'); }, oops);
  }

  /** A file that opens in Excel. A text that starts like a formula gets a leading apostrophe, so it stays text. */
  function csv(e) {
    var b = e.currentTarget;
    mf.busy(b, 'Preparing…', function () { return mf.call('a_list', { full: true }); }).then(function (r) {
      var K = ['company', 'line', 'sector', 'stage', 'url', 'city', 'reg', 'since', 'what', 'instead', 'edge', 'learned', 'users', 'paying', 'revenue', 'usage', 'story', 'why', 'raising', 'committed', 'raised', 'cash', 'burn', 'use', 'deck', 'heard', 'more'];
      function q(v) { v = String(v == null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return '"' + v.replace(/"/g, '""') + '"'; }
      var rows = [['Number', 'Applied', 'Status', 'Call', 'Founders', 'Email', 'Phone', 'My notes'].concat(K)].concat(r.full.map(function (a) {
        return [a.id, show.date(a.received), NAME[a.status] || a.status, a.interview ? show.date(a.interview) + ' ' + show.time(a.interview) : '', a.app.founders.map(function (f) { return f.name; }).join(', '), a.email, a.app.founders[0].phone, a.notes].concat(K.map(function (k) { return a.app[k]; }));
      }));
      var u = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (x) { return x.map(q).join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
      el('a', { href: u, download: 'MindForge applications ' + show.key(Date.now()) + '.csv' }).click();
      setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
    }, oops);
  }

  var s = mf.session.get();
  if (s && s.admin) load(); else start();
})();
