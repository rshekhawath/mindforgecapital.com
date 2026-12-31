// The first part of the owner's page: how the website is used and what became of the applications.
(function () {
  'use strict';
  var el = mf.el, show = mf.show, DAY = 864e5, NS = 'http://www.w3.org/2000/svg', titles = null, days = 30, last = null;
  var RANGE = [[7, '7 days'], [30, '30 days'], [90, '90 days'], [365, '12 months']];
  var PAGE = { '/': 'Homepage', '/apply/': 'Application form', '/dashboard/': 'Founder’s own page', '/library/': 'Library, first page', '/library/path/': 'Beginner’s path', '/glossary/': 'Glossary', '/tools/': 'Calculators', '/templates/': 'Templates', '/how-it-works/': 'How it works', '/about/': 'About', '/faq/': 'Questions', '/interview/': 'Interview guide', '/privacy/': 'Privacy', '/terms/': 'Terms', '/404.html': 'Page not found' };
  var DID = { 'get-pitch-deck-template': 'Pitch deck downloaded', 'get-18-month-plan': '18-month plan downloaded', 'get-investor-update-template': 'Investor update downloaded', 'get-document-checklist': 'Document checklist downloaded', 'calc-runway': 'Runway worked out', 'calc-dilution': 'Dilution worked out', 'calc-unit': 'One customer worked out', copy: 'Text copied from a guide', search: 'Library searched' };
  var FROM = [[/^direct$/, 'Typed in, saved or not known'], [/^(mail|webmail|outlook)\.|^email$|android\.gm$/, 'Email'], [/^gemini\.google\./, 'Gemini'], [/(^|\.)google\./, 'Google'], [/linkedin|^lnkd\.in$/, 'LinkedIn'], [/instagram/, 'Instagram'], [/facebook|^fb\./, 'Facebook'], [/^t\.co$|twitter\.com$|^x\.com$/, 'X'],
    [/whatsapp|^wa\.me$/, 'WhatsApp'], [/youtube|^youtu\.be$/, 'YouTube'], [/chatgpt|openai/, 'ChatGPT'], [/perplexity/, 'Perplexity'], [/^claude\.ai$/, 'Claude'], [/reddit/, 'Reddit'], [/bing\.com$|duckduckgo|yahoo|ecosia|brave\.com$/, 'Other search engines'], [/^qr-code$/, 'QR code'], [/^other$/, 'Many others']];
  try { days = +localStorage.getItem('mf_days') || 30; } catch (e) { }

  function n2(n) { return Number(n).toLocaleString('en-IN'); }
  function pct(a, b) { return b ? Math.round(100 * a / b) + '%' : ''; }
  function total(o) { return Object.keys(o).reduce(function (t, k) { return t + o[k]; }, 0); }
  function noon(key) { return Date.parse(key + 'T06:30:00Z'); }
  function f(t, o) { return new Intl.DateTimeFormat('en-GB', Object.assign({ timeZone: 'Asia/Kolkata' }, o)).format(new Date(t)); }
  function short(t) { return f(t, { day: 'numeric', month: 'short' }).replace('Sept', 'Sep'); }
  function long(t) { return f(t, { day: 'numeric', month: 'long' }); }
  function svg(tag, a, text) { var e = document.createElementNS(NS, tag); for (var k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; return e; }
  function span(n) { return n === 365 ? 'the 12 months' : 'the ' + n + ' days'; }

  /** The days of the period as columns: single days up to a month, then weeks, then months. */
  function group(r) {
    var by = {}, out = [], today = noon(r.to), i, t, c;
    r.list.forEach(function (d) { by[d[0]] = d; });
    function put(c, t) { var d = by[show.key(t)]; if (d) { c.v += d[1]; c.n += d[2]; c.o += d[3]; } }
    function col(label, name) { return { label: label, name: name, v: 0, n: 0, o: 0 }; }
    if (r.days <= 30) for (i = r.days - 1; i >= 0; i--) { t = today - i * DAY; c = col(short(t), i ? show.day(t) : 'Today so far'); put(c, t); out.push(c); }
    else if (r.days === 90) for (i = 12; i >= 0; i--) { t = today - i * 7 * DAY; c = col(short(t - 6 * DAY), long(t - 6 * DAY) + ' to ' + long(t)); for (var k = 6; k >= 0; k--) put(c, t - k * DAY); out.push(c); }
    else for (i = r.days - 1; i >= 0; i--) { t = today - i * DAY; var m = f(t, { month: 'long', year: 'numeric' }); if (!c || c.name !== m) out.push(c = col(f(t, { month: 'short' }).slice(0, 3), m)); put(c, t); }
    return out;
  }

  // ── columns, with the numbers behind each one on touch, hover and arrow keys ──
  function columns(pts, unit) {
    var box = el('div', { class: 'plot', tabindex: '0', role: 'group', 'aria-label': 'Visits, one column for each ' + unit + '. Use the arrow keys to read them one by one.' }), tip = el('div', { class: 'tip', role: 'status' }), at = -1, wide = 0, bars = [], X;
    function draw() {
      var w = box.clientWidth, h = 236, B = 28, T = 10, max = Math.max.apply(null, pts.map(function (p) { return p.v; })), raw = Math.max(max / 4, 1), p10 = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10 + 1e-9));
      if (!w || w === wide) return;
      wide = w;
      var step = [1, 2, 5, 10].map(function (x) { return x * p10; }).filter(function (x) { return x >= raw - 1e-9; })[0], top = Math.max(step, Math.ceil(max / step) * step), L = 16 + 8.5 * Math.max(2, n2(top).length), band = (w - L) / pts.length, bw = Math.min(24, Math.max(3, band * .66)), y0 = h - B;
      var s = svg('svg', { width: w, height: h, viewBox: '0 0 ' + w + ' ' + h, 'aria-hidden': 'true' }), v;
      for (v = 0; v <= top; v += step) { var y = y0 - (y0 - T) * v / top; s.appendChild(svg('line', { x1: L, x2: w, y1: y, y2: y, 'class': v ? 'gr' : 'ax0' })); s.appendChild(svg('text', { x: L - 10, y: y + 4, 'text-anchor': 'end', 'class': 'ax' }, n2(v))); }
      X = function (i) { return L + band * (i + .5); };
      var every = Math.ceil(pts.length * 68 / (w - L));
      bars = pts.map(function (p, i) {
        var x = X(i) - bw / 2, hh = (y0 - T) * p.v / top, r = Math.min(4, bw / 2, hh), a = y0 - hh;
        if ((pts.length - 1 - i) % every === 0) s.appendChild(svg('text', { x: i === pts.length - 1 && X(i) + 24 > w ? w : X(i), y: h - 6, 'text-anchor': i === pts.length - 1 && X(i) + 24 > w ? 'end' : 'middle', 'class': 'ax' }, p.label));
        var b = svg('path', { 'class': 'col', d: p.v ? 'M' + x + ' ' + y0 + 'V' + (a + r) + 'Q' + x + ' ' + a + ' ' + (x + r) + ' ' + a + 'H' + (x + bw - r) + 'Q' + (x + bw) + ' ' + a + ' ' + (x + bw) + ' ' + (a + r) + 'V' + y0 + 'Z' : '' });
        s.appendChild(b);
        return b;
      });
      box.textContent = ''; box.appendChild(s); box.appendChild(tip); point(-1);
      box.L = L; box.band = band;
    }
    function point(i) {
      at = i;
      box.classList.toggle('on', i >= 0);
      bars.forEach(function (b, k) { b.classList.toggle('hot', k === i); });
      if (i < 0) return;
      var p = pts[i];
      tip.textContent = '';
      tip.appendChild(el('b', {}, n2(p.v) + (p.v === 1 ? ' visit' : ' visits')));
      tip.appendChild(el('span', {}, p.name));
      tip.appendChild(el('span', {}, n2(p.n) + ' new, ' + n2(p.o) + (p.o === 1 ? ' page' : ' pages') + ' opened'));
      tip.style.left = Math.max(tip.offsetWidth / 2, Math.min(box.clientWidth - tip.offsetWidth / 2, X(i))) + 'px';
    }
    function find(e) { var i = Math.floor((e.clientX - box.getBoundingClientRect().left - box.L) / box.band); point(i < 0 || i >= pts.length ? -1 : i); }
    box.addEventListener('pointermove', find); box.addEventListener('pointerdown', find);
    box.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') point(-1); });
    box.addEventListener('blur', function () { point(-1); });
    box.addEventListener('keydown', function (e) {
      var k = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (k) { e.preventDefault(); point(at < 0 ? pts.length - 1 : Math.max(0, Math.min(pts.length - 1, at + k))); }
      if (e.key === 'Escape') point(-1);
    });
    if (window.ResizeObserver) new ResizeObserver(function () { requestAnimationFrame(draw); }).observe(box);
    requestAnimationFrame(draw);
    return box;
  }

  /** A list with a bar under each name. rows: [{name, note, n, href}] */
  function bars(rows, whole, few) {
    var top = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat(1)), ol = el('ol', { class: 'bars' });
    rows.forEach(function (r, i) {
      ol.appendChild(el('li', { hidden: i >= (few || 8), title: whole ? pct(r.n, whole) + ' of ' + n2(whole) : null },
        el('span', { class: 'bn' }, r.href ? el('a', { href: r.href }, r.name) : r.name, r.note ? el('small', {}, r.note) : null), el('b', {}, n2(r.n)), el('i', {}, el('i', { style: 'width:' + 100 * r.n / top + '%' }))));
    });
    if (rows.length <= (few || 8)) return ol;
    var more = el('button', { class: 'lnk', type: 'button', onclick: function () { [].forEach.call(ol.children, function (l) { l.hidden = false; }); more.remove(); } }, 'Show all ' + rows.length);
    return [ol, more];
  }
  function rank(o, name) { return Object.keys(o).map(function (k) { return { k: k, name: name ? name(k) : k, n: o[k] }; }).sort(function (a, b) { return b.n - a.n || (a.name < b.name ? -1 : 1); }); }
  function card(title, sub, inside) { return el('section', { class: 'card stat' }, el('h2', {}, title), sub ? el('p', { class: 'meta' }, sub) : null, inside); }
  function none(text) { return el('p', { class: 'meta' }, text); }
  function more(a, b, n) { var d = a - b; return (!d ? 'As many as' : n2(Math.abs(d)) + (d > 0 ? ' more than' : ' fewer than')) + ' in ' + span(n) + ' before'; }

  // ── the page ──────────────────────────────────────────────────────────────
  function paint(box, r, apps) {
    var a = apps.filter(function (x) { return show.key(x.received) >= r.from; }), old = apps.filter(function (x) { var k = show.key(x.received); return k >= r.before && k < r.from; });
    var full = r.began && r.began <= r.before, read = total(r.now.r), pts = group(r), unit = r.days <= 30 ? 'day' : r.days === 90 ? 'week' : 'month';
    function tile(name, n, was, note) { return el('div', {}, el('dt', {}, name), el('dd', {}, n2(n), el('span', {}, was == null ? note : more(n, was, r.days)))); }
    var since = r.began ? 'Counted since ' + long(noon(r.began)) : 'Counting starts with the first visitor';
    box.textContent = '';
    box.appendChild(el('dl', { class: 'kpi' }, tile('Visits', r.now.v, full ? r.was.v : null, since), tile('New visitors', r.now.n, full ? r.was.n : null, 'Never here before'), tile('Guides finished', read, full ? total(r.was.r) : null, read && r.now.v ? 'In ' + n2(r.now.v) + (r.now.v === 1 ? ' visit' : ' visits') : 'None yet in this time'), tile('Applications', a.length, old.length || a.length ? old.length : null, 'None yet in this time')));

    var table = el('table', {}, el('thead', {}, el('tr', {}, ['', 'Visits', 'New', 'Pages'].map(function (h, i) { return el('th', { class: i ? 'num' : null, scope: 'col' }, h || unit.charAt(0).toUpperCase() + unit.slice(1)); }))),
      el('tbody', {}, pts.slice().reverse().map(function (p) { return el('tr', {}, el('td', {}, p.name), el('td', { class: 'num' }, n2(p.v)), el('td', { class: 'num' }, n2(p.n)), el('td', { class: 'num' }, n2(p.o))); })));
    box.appendChild(card('Visits per ' + unit, long(noon(r.from)) + ' to ' + show.date(noon(r.to)), r.now.v ? [columns(pts, unit), el('details', { class: 'fold' }, el('summary', {}, 'Show the numbers as a table'), el('div', { class: 'table-wrap' }, table), el('p', { style: 'margin-top:14px' }, el('button', { class: 'lnk', type: 'button', onclick: function () { file(r); } }, 'Download them')))]
      : none(r.on ? 'No visits yet in this time.' : 'Counting is switched off. You can switch it on under Settings.')));

    // pages and sources
    var pages = rank(r.now.p, function (k) { return PAGE[k] || (titles || {})[k] || (k === 'other' ? 'Other pages' : k); });
    pages.forEach(function (p) { var e = r.now.r[p.k]; p.href = /^\/404|^other$/.test(p.k) ? null : p.k; p.note = e ? n2(e) + (e === 1 ? ' time' : ' times') + ' read to the end' : ''; });
    var src = {}; Object.keys(r.now.f).forEach(function (k) { var hit = FROM.filter(function (x) { return x[0].test(k); })[0], name = hit ? hit[1] : k; src[name] = (src[name] || 0) + r.now.f[k]; });
    var dev = { computer: 'Computer', phone: 'Phone', tablet: 'Tablet' };
    var did = rank(r.now.e, function (k) { return DID[k]; }).filter(function (x) { return x.name; });

    // the form, step by step, and what came after it
    var opened = r.now.p['/apply/'] || 0, e = r.now.e, early = e['apply-early'] || 0, late = e['apply-late'] || 0;
    var form = [['Form opened', opened], ['Product', e['apply-2']], ['Users', e['apply-3']], ['Team', e['apply-4']], ['Money', e['apply-5']], ['Look over and send', e['apply-6']], ['Sent', e['apply-sent']]].map(function (x, i) { return { name: x[0], n: x[1] || 0, note: i && opened && x[1] ? pct(x[1], opened) : '' }; });
    function was(k) { return a.filter(function (x) { return x.was.indexOf(k) >= 0; }).length; }
    var fate = [['Received', a.length], ['Invited to a call', was('invited')], ['Talked', was('met')], ['You said yes', was('yes')], ['Invested', was('closed')], ['You said no', was('no')]].map(function (x) { return { name: x[0], n: x[1] }; });
    var wait = a.filter(function (x) { return x.first; }).map(function (x) { return (Date.parse(x.first) - Date.parse(x.received)) / 36e5; }).sort(function (x, y) { return x - y; }), mid = wait.length ? (wait[wait.length - 1 >> 1] + wait[wait.length >> 1]) / 2 : 0;
    var asked = a.reduce(function (t, x) { return t + (Number(x.raising) || 0); }, 0), field = {}; a.forEach(function (x) { field[x.sector] = (field[x.sector] || 0) + 1; });

    box.appendChild(el('div', { class: 'nums' },
      card('What they open', 'Every page opened, ' + n2(r.now.o) + ' in all', pages.length ? bars(pages, r.now.o) : none('Nothing yet.')),
      card('Where they come from', 'The website or app before yours, for each visit', r.now.v ? bars(rank(src), r.now.v) : none('Nothing yet.')),
      card('How far they get with the form', 'Each part counts once for each person. The percentages are of those who opened it', opened ? [bars(form), early || late ? el('p', { class: 'meta', style: 'margin-top:16px' }, 'Turned away in part one: ' + [early ? n2(early) + ' still with an idea only' : '', late ? n2(late) + ' already growing fast' : ''].filter(Boolean).join(', ') + '.') : null] : none('Nobody has opened the form in this time.')),
      card('What became of the applications', a.length ? 'Those received in this time, asking for ' + show.rupees(asked) + ' together' : null, a.length ? [bars(fate), el('p', { class: 'meta', style: 'margin-top:16px' }, wait.length ? 'Your first answer took ' + (mid < 1.5 ? 'about an hour' : mid < 36 ? Math.round(mid) + ' hours' : Math.round(mid / 24) + ' days') + (wait.length > 1 ? ' (the middle of ' + wait.length + ')' : '') + '.' : 'You have not answered any of them yet.')] : none('No applications in this time.')),
      card('What they read on', null, r.now.v ? bars(rank(r.now.d, function (k) { return dev[k] || k; }), r.now.v) : none('Nothing yet.')),
      card('What they use', 'Once for each page opened', did.length ? bars(did) : none('No download, sum or search yet.')),
      a.length ? card('Fields of the applicants', null, bars(rank(field))) : null));

    var mine = own();
    box.appendChild(el('details', { class: 'fold', style: 'margin-top:26px' }, el('summary', {}, 'How this is counted'), el('div', { class: 'meta' },
      el('p', {}, 'A visit begins when somebody opens a page after at least half an hour without one. Only totals of a day are kept. Nothing is known about single people.'),
      el('p', {}, 'Search engines and people whose browser asks not to be tracked are left out, so the true numbers are a little higher.'),
      el('p', {}, 'To see where a post brings people from, end the link in it with ?ref=li (LinkedIn), ?ref=wa (WhatsApp), ?ref=x, ?ref=ig, ?ref=fb, ?ref=yt, ?ref=em (email) or ?ref=qr (QR code).'),
      el('p', {}, mine ? 'Your own visits in this browser are not counted. ' : 'Your own visits in this browser are counted. ', el('button', { class: 'lnk', type: 'button', onclick: function () { try { localStorage.setItem('mf_own', mine ? '0' : '1'); } catch (x) { } paint(box, r, apps); box.lastElementChild.open = true; } }, mine ? 'Count them' : 'Leave them out')))));
  }
  function own() { try { return localStorage.getItem('mf_own') === '1'; } catch (e) { return false; } }

  function file(r) {
    var rows = [['Day', 'Visits', 'New visitors', 'Pages opened']].concat(r.list), u = URL.createObjectURL(new Blob(['\ufeff' + rows.map(function (x) { return x.join(','); }).join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    el('a', { href: u, download: 'MindForge visits ' + r.from + ' to ' + r.to + '.csv' }).click();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }

  /** box: where the numbers go; range: where the choice of the period goes; apps: the list of applications; fail: what to do when it does not work. */
  window.mfNumbers = function (box, range, apps, fail) {
    function load() {
      [].forEach.call(range.children, function (b) { b.setAttribute('aria-pressed', String(+b.value === days)); });
      box.classList.add('wait');
      if (!last) { box.textContent = ''; box.appendChild(el('p', { class: 'note', role: 'status' }, 'Adding up…')); }
      var want = days, names = titles || fetch('/assets/library.json').then(function (r) { return r.json(); }).then(function (l) { titles = {}; l.forEach(function (x) { if (x.m) titles[x.u] = x.t; }); }).catch(function () { });
      return Promise.all([mf.call('a_stats', { days: days }), names]).then(function (r) { if (want !== days || !box.isConnected) return; last = r[0]; box.classList.remove('wait'); paint(box, last, apps); }, function (x) { box.classList.remove('wait'); fail(x, load); });
    }
    range.textContent = '';
    RANGE.forEach(function (x) { range.appendChild(el('button', { type: 'button', value: x[0], onclick: function () { days = x[0]; try { localStorage.setItem('mf_days', days); } catch (e) { } load(); } }, x[1])); });
    if (last && last.days === days) paint(box, last, apps);
    load();
  };
})();
