// Library search, glossary filter, and progress on the beginner's path.
(function () {
  'use strict';
  var d = document;
  function $(id) { return d.getElementById(id); }
  var plain = window.finder.plain;
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }

  // ── search ──
  var q = $('q');
  if (q) {
    var found = $('found'), note = $('found-n'), box = $('results'), rest = [$('topics'), $('begin'), $('all')], timer;
    var keep = function (text) { try { history.replaceState(history.state, '', location.pathname + (text ? '?q=' + encodeURIComponent(text) : '')); } catch (e) { } };
    var show = function () {
      var text = q.value.trim();
      if (!plain(text)) {
        found.hidden = box.hidden = true; note.textContent = '';
        rest.forEach(function (r) { r.hidden = false; });
        if (location.search) keep('');
        return;
      }
      box.hidden = false;
      if (!window.finder.ready()) {
        note.textContent = 'One moment…';
        window.finder.load().then(show, function () { note.textContent = 'The search could not be loaded. Please check your connection and try again.'; });
        return;
      }
      var hits = window.finder.find(text), top = hits.slice(0, 24);
      found.textContent = '';
      top.forEach(function (x) {
        var a = el('a', 'gcard');
        a.href = x.u;
        a.appendChild(el('span', 'tag', x.c)); a.appendChild(el('h3', '', x.t)); a.appendChild(el('p', '', x.s));
        a.appendChild(el('span', 'meta', x.m ? x.m + ' min' : 'One sentence'));
        found.appendChild(a);
      });
      found.hidden = !top.length;
      rest.forEach(function (r) { r.hidden = !!top.length; });
      if (text.length > 2 && window.countThis) window.countThis('search');
      note.textContent = hits.length > top.length ? 'The 24 best of ' + hits.length + ' results' : hits.length ? hits.length + (hits.length === 1 ? ' result' : ' results') : 'Nothing found for “' + text + '”. Try a shorter word, or look through the topics below.';
      keep(text);
    };
    q.addEventListener('focus', function () { window.finder.load().catch(function () { }); });
    q.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(show, 120); });
    q.addEventListener('search', show);
    var first = new URLSearchParams(location.search).get('q');
    if (first) { q.value = first; show(); }
  }

  // ── glossary ──
  var gq = $('gq');
  if (gq) {
    var terms = [].slice.call(d.querySelectorAll('#gloss .term')).map(function (t) { return { e: t, name: ' ' + plain(t.querySelector('dt').textContent), text: ' ' + plain(t.textContent) }; });
    var filter = function () {
      var w = plain(gq.value), n = 0, names = w && terms.some(function (t) { return t.name.indexOf(' ' + w) >= 0; });
      terms.forEach(function (t) { t.e.hidden = !!w && (names ? t.name : t.text).indexOf(' ' + w) < 0; if (!t.e.hidden) n++; });
      [].forEach.call(d.querySelectorAll('#gloss section'), function (s) { s.hidden = !s.querySelector('.term:not([hidden])'); });
      d.querySelector('.az').hidden = !!w; // the letters lead nowhere while most words are hidden
      $('gn').textContent = !w ? '' : n ? n + (n === 1 ? ' word' : ' words') : 'Not in the list yet. Try a shorter word.';
    };
    gq.addEventListener('input', filter);
    if (gq.value) filter();
  }

  // ── the path ──
  var steps = [].slice.call(d.querySelectorAll('.pstep'));
  if (steps.length) {
    var KEY = 'mf_path', done = {}, prog = $('path-prog');
    try { done = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { }
    var paint = function () {
      var n = 0;
      steps.forEach(function (s) {
        var on = !!done[s.dataset.step], b = s.querySelector('.tick');
        b.setAttribute('aria-pressed', String(on));
        if (on) n++;
      });
      prog.querySelector('i').style.width = 100 * n / steps.length + '%';
      prog.querySelector('b').textContent = n + ' of ' + steps.length;
    };
    steps.forEach(function (s) {
      s.querySelector('.tick').addEventListener('click', function () {
        var k = s.dataset.step;
        if (done[k]) delete done[k]; else done[k] = 1;
        try { localStorage.setItem(KEY, JSON.stringify(done)); } catch (e) { }
        paint();
        if (Object.keys(done).length === steps.length) window.toast('All read. Well done.');
      });
    });
    paint();
  }
})();
