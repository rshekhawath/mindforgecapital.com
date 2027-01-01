// Shared by every page: menu, light and dark, copy buttons, reading position, search window.
(function () {
  'use strict';
  var d = document, root = d.documentElement;
  function onScroll(f) { // at most once for every picture the screen shows
    var due = false;
    addEventListener('scroll', function () { if (!due) { due = true; requestAnimationFrame(function () { due = false; f(); }); } }, { passive: true });
  }
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; }
  // The address of the program behind the site: a Google Apps Script web app that belongs to the owner.
  // Only the site itself and a local test copy use it, so a copy of these pages elsewhere sends nothing.
  window.MF_API = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? '/api' : /(^|\.)mindforgecapital\.com$/.test(location.hostname) ? 'https://script.google.com/macros/s/AKfycbxqsopVfNmKaV6UE6khkIblKRXMbs4z53Q0fAufT19mYsP2RvfGWrUSd0skMurMv3yx/exec' : '';
  window.countThis = function () { }; // visits.js puts the real one here. Without it, everything else still works

  // A script that got lost on a bad connection would leave half a page: say so, with a button
  addEventListener('error', function (e) {
    var t = e.target;
    if (!t || t.tagName !== 'SCRIPT' || /visits\.js/.test(t.src) || d.getElementById('lost')) return;
    var first = d.querySelector('main>*:not(.crumbs)'), b = d.createElement('div');
    b.id = 'lost'; b.className = 'wrap'; b.setAttribute('role', 'alert'); b.style.paddingTop = '34px';
    b.innerHTML = '<p class="note bad-n">Part of this page did not arrive. <button type="button" class="lnk">Load it again</button></p>';
    b.querySelector('button').addEventListener('click', function () { location.reload(); });
    if (first) first[first.matches('.hero') ? 'prepend' : 'after'](b);
  }, true);

  // Somebody who comes "back" to a page finds it as it was. Safari would empty every field marked autocomplete="off" at that moment, so the mark is off while the page is away
  var marked = [];
  addEventListener('pagehide', function () { marked = [].slice.call(d.querySelectorAll('[autocomplete=off]')); marked.forEach(function (f) { f.setAttribute('autocomplete', 'on'); }); });
  addEventListener('pageshow', function () { marked.forEach(function (f) { f.setAttribute('autocomplete', 'off'); }); marked = []; });

  var burger = d.getElementById('burger'), menu = d.getElementById('menu'), narrow = matchMedia('(max-width:1024px)');

  function setMenu(open) {
    menu.classList.toggle('open', open);
    root.classList.toggle('menu-open', open);
    menu.closest('.nav').classList.toggle('open', open);
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Close the menu' : 'Menu');
    topBar();
  }
  burger.addEventListener('click', function (e) {
    var open = !menu.classList.contains('open');
    setMenu(open);
    if (open && e.detail === 0) menu.querySelector('a').focus(); // opened with the keyboard: go on inside it
  });
  d.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && menu.classList.contains('open')) { setMenu(false); burger.focus(); }
  });
  d.addEventListener('click', function (e) {
    if (menu.classList.contains('open') && !e.target.closest('.nav')) setMenu(false);
  });

  d.querySelectorAll('[data-theme-switch]').forEach(function (b) {
    b.addEventListener('click', function () {
      var dark = root.getAttribute('data-theme') !== 'dark';
      if (dark) root.setAttribute('data-theme', 'dark'); else root.removeAttribute('data-theme');
      topBar();
      try { localStorage.setItem('mf_theme', dark ? 'dark' : 'light'); } catch (e) { }
    });
  });

  var toastEl, toastT;
  window.toast = function (msg) {
    if (!toastEl) {
      toastEl = d.createElement('div');
      toastEl.className = 'toast';
      toastEl.setAttribute('role', 'status');
      d.body.appendChild(toastEl);
      toastEl.offsetWidth; // lets the first message slide in like the rest
    }
    toastEl.textContent = msg;
    toastEl.classList.add('on');
    clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('on'); }, 3600);
  };

  window.copyText = function (text) {
    function old() {
      var t = d.createElement('textarea');
      t.value = text; t.className = 'hp'; d.body.appendChild(t); t.select();
      var ok = false;
      try { ok = d.execCommand('copy'); } catch (e) { }
      t.remove();
      return ok ? Promise.resolve() : Promise.reject();
    }
    return navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(text).catch(old) : old();
  };
  d.addEventListener('click', function (e) {
    var b = e.target.closest('[data-copy]');
    if (!b) return;
    window.copyText(b.closest('.copybox').querySelector('pre').textContent).then(function () {
      b.textContent = 'Copied';
      setTimeout(function () { b.textContent = 'Copy'; }, 1800);
    }, function () { window.toast('Copying is blocked here. Select the text and copy it yourself.'); });
  });

  // Somebody who is signed in finds their own page in the menu instead of "Sign in"
  function mine() {
    var s = null;
    try { s = JSON.parse(localStorage.getItem('mf_session')); } catch (e) { }
    if (s && !(s.x > Date.now())) s = null;
    d.querySelectorAll('[data-me]').forEach(function (a) {
      a.firstChild.nodeValue = s ? 'Your page' : 'Sign in'; // the menu has a line of explanation after it
      a.setAttribute('href', s && s.admin ? '/admin/' : '/dashboard/');
      if (menu.contains(a) && a.pathname === location.pathname) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
    });
  }
  mine();
  addEventListener('pageshow', mine);
  addEventListener('mf-session', mine);

  // Contents list: mark the part being read. On a small screen the list opens and closes, and starts closed
  var toc = d.querySelector('.toc');
  if (toc) {
    var links = [].slice.call(toc.querySelectorAll('a')), heads = links.map(function (a) { return d.getElementById(a.hash.slice(1)); }), knob = toc.querySelector('.toc-t');
    var openToc = function (open) {
      toc.classList.toggle('open', open);
      knob.disabled = !narrow.matches;
      if (narrow.matches) knob.setAttribute('aria-expanded', String(open)); else knob.removeAttribute('aria-expanded');
    };
    knob.addEventListener('click', function () { openToc(!toc.classList.contains('open')); });
    toc.addEventListener('click', function (e) { if (e.target.closest('a')) openToc(false); });
    narrow.addEventListener('change', function () { openToc(false); });
    openToc(false);
    var mark = function () {
      var now = 0;
      heads.forEach(function (h, i) { if (h && h.getBoundingClientRect().top < 160) now = i; });
      links.forEach(function (a, i) { a.classList.toggle('on', i === now); });
    };
    onScroll(mark);
    mark();
  }
  narrow.addEventListener('change', function () { setMenu(false); });

  // The place that the address names ("/glossary/#gst"). If it is a question, its answer opens
  function named() {
    try { return location.hash.length > 1 && d.getElementById(decodeURIComponent(location.hash.slice(1))); } catch (e) { return null; } // not every address is well formed
  }
  function openNamed() {
    var t = named();
    if (t && t.tagName === 'DETAILS') t.open = true;
  }
  addEventListener('hashchange', openNamed);
  openNamed();

  // While a page is still arriving, a browser may move it once more, for example because its scroll bar comes a moment late. The place named
  // in the address would end up under the bar at the top. So it is put back at once, until somebody moves by themself or the page is complete
  (function () {
    var place = named(), visit = performance.getEntriesByType('navigation')[0], HANDS = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
    if (!place || !visit || visit.type !== 'navigate') return; // "back" leads to where somebody was reading
    function put() { place.scrollIntoView(); }
    function stop() {
      removeEventListener('scroll', put);
      HANDS.forEach(function (n) { removeEventListener(n, stop, true); });
    }
    addEventListener('scroll', put);
    HANDS.forEach(function (n) { addEventListener(n, stop, { capture: true, passive: true }); });
    addEventListener('load', function () { setTimeout(stop, 1000); });
  })();

  // The button at the end of a guide on the beginner's path ticks that guide off
  d.addEventListener('click', function (e) {
    var b = e.target.closest('[data-done]'), done = {};
    if (!b) return;
    try { done = JSON.parse(localStorage.getItem('mf_path')) || {}; } catch (x) { }
    done[b.dataset.done] = 1;
    try { localStorage.setItem('mf_path', JSON.stringify(done)); } catch (x) { }
  });

  // A thin line under the menu shows how much of a guide is read
  var text = d.querySelector('.guide .prose');
  if (text) {
    var line = d.createElement('div');
    line.className = 'read';
    d.body.appendChild(line);
    var measure = function () {
      var r = text.getBoundingClientRect(), way = r.height - innerHeight * .7;
      line.style.transform = 'scaleX(' + Math.max(0, Math.min(1, way > 0 ? (140 - r.top) / way : 1)) + ')';
    };
    onScroll(measure);
    addEventListener('resize', measure);
    measure();
  }
  // Counts a guide as read when its end has been on the screen, and not before half a minute has gone by
  if (text && 'IntersectionObserver' in window) {
    var began = Date.now(), end = text.lastElementChild;
    var seen = new IntersectionObserver(function (es) {
      if (!es.some(function (e) { return e.isIntersecting; })) return;
      seen.disconnect();
      setTimeout(function () { window.countThis('read'); }, Math.max(0, 3e4 - (Date.now() - began)));
    });
    if (end) seen.observe(end);
  }

  // Back to the top, on long pages only
  if (root.scrollHeight > innerHeight * 3) {
    var up = d.createElement('button');
    up.type = 'button'; up.className = 'top'; up.setAttribute('aria-label', 'Back to the top');
    up.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';
    up.addEventListener('click', function () {
      scrollTo({ top: 0, behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' });
      d.querySelector('.logo').focus({ preventScroll: true });
    });
    d.body.appendChild(up);
    // It stays away while somebody reads on, and comes when they scroll back up or reach the end
    var was = scrollY;
    onScroll(function () {
      var y = scrollY, end = y + innerHeight > root.scrollHeight - 240;
      if (y < 900) up.classList.remove('on'); else if (end || Math.abs(y - was) > 4) up.classList.toggle('on', end || y < was);
      was = y;
    });
  }

  // ── search: one engine for the library page and for the window that every page can open ──
  function plain(s) { return s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[’']/g, '').replace(/[^a-z0-9₹%]+/g, ' ').trim(); }
  // Endings do not matter: "hiring" finds "hire", "customers" finds "customer".
  function stem(w) { return w.length > 4 ? w.replace(/(ies|ied)$/, 'y').replace(/(ations?|ing|ers?|ed|es|s|e)$/, '') : w; }
  var SKIP = /^(a|an|and|are|be|can|do|does|for|from|get|give|have|how|i|if|in|is|it|me|much|many|my|need|of|on|or|our|should|startup|startups|the|to|we|what|when|where|which|who|why|with|you|your)$/;
  var list = null, loading = null;
  window.finder = {
    plain: plain,
    ready: function () { return !!list; },
    load: function () {
      if (!loading) loading = fetch('/assets/library.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); }).then(function (a) {
        a.forEach(function (x) { x.tt = ' ' + plain(x.t); x.ss = ' ' + plain(x.s); x.kk = ' ' + plain(x.k + ' ' + x.c) + (/ co founder/.test(x.tt + x.ss) ? ' cofounder' : ''); }); // people write it both ways
        list = a;
      }).catch(function (e) { loading = null; throw e; });
      return loading;
    },
    /** The best first. everything: also pages, calculators, files and questions, not only the library */
    find: function (text, everything) {
      var all = plain(text).split(' ').filter(Boolean), words = all.filter(function (w) { return !SKIP.test(w); }), out = [];
      if (!words.length) words = all;
      list.forEach(function (x) {
        if (x.p && !everything) return;
        var score = 0, ok = words.every(function (w) {
          var s = ' ' + stem(w), hit = x.tt.indexOf(' ' + w) >= 0 ? 12 : x.tt.indexOf(s) >= 0 ? 9 : x.kk.indexOf(s) >= 0 ? 6 : x.ss.indexOf(s) >= 0 ? 3 : 0;
          score += hit;
          return hit;
        });
        if (ok) out.push({ x: x, n: score + (x.m ? 2 : 0) + (x.tt === ' ' + words.join(' ') ? 20 : 0) });
      });
      return out.sort(function (a, b) { return b.n - a.n; }).map(function (o) { return o.x; });
    }
  };

  var win, field, hits, START = [['/apply/', 'Apply for a cheque', 'One form, about 20 minutes'], ['/library/path/', 'Beginner’s path', 'Twelve guides in the right order'], ['/tools/', 'Calculators', 'Runway, dilution and one customer'], ['/templates/', 'Templates', 'Pitch deck, plan, update and checklist'], ['/faq/', 'Questions founders ask', 'Short answers before you apply']];
  function hit(u, t, s, c) {
    var a = el('a'); a.href = u;
    a.appendChild(el('b', '', t)); a.appendChild(el('span', '', s));
    if (c) a.appendChild(el('span', 'tag', c));
    return a;
  }
  function look() {
    var text = field.value.trim(), say = el('p'), found;
    say.setAttribute('role', 'status');
    hits.textContent = '';
    hits.appendChild(say);
    hits.scrollTop = 0;
    if (!plain(text)) {
      say.textContent = 'Where many people start';
      START.forEach(function (x) { hits.appendChild(hit(x[0], x[1], x[2])); });
      return;
    }
    if (!list) {
      say.textContent = 'One moment…';
      window.finder.load().then(look, function () { say.textContent = 'The search could not be loaded. Please check your connection and try again.'; });
      return;
    }
    found = window.finder.find(text, true);
    say.textContent = !found.length ? 'Nothing found for “' + text + '”. Try a shorter word.' : found.length > 20 ? 'The 20 best of ' + found.length + ' results' : found.length + (found.length === 1 ? ' result' : ' results');
    found.slice(0, 20).forEach(function (x) { hits.appendChild(hit(x.u, x.t, x.s, x.c)); });
    var first = hits.querySelector('a');
    if (first) first.classList.add('on'); // the one that the Enter key opens
    if (text.length > 2) window.countThis('search');
  }
  function build() {
    win = el('dialog', 'find');
    win.setAttribute('aria-label', 'Search the site');
    win.innerHTML = '<form class="find-h" role="search"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>'
      + '<input type="search" aria-label="Search the site" placeholder="Guides, words, tools" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go">'
      + '<button type="button" class="ico" aria-label="Close the search"><svg class="i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button></form><div class="find-l"></div>';
    d.body.appendChild(win);
    field = win.querySelector('input'); hits = win.querySelector('.find-l');
    var timer;
    field.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(look, 90); });
    win.querySelector('button').addEventListener('click', function () { win.close(); });
    win.querySelector('form').addEventListener('submit', function (e) {
      e.preventDefault(); clearTimeout(timer); look();
      var a = plain(field.value) && hits.querySelector('a');
      if (a) a.click();
    });
    win.addEventListener('click', function (e) {
      if (e.target === win || e.target.closest('a')) win.close(); // beside the window, or a result, which may be on this very page
    });
    win.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { e.preventDefault(); win.close(); return; } // at the first press, also when something is typed
      var step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0, as = [].slice.call(hits.querySelectorAll('a'));
      if (!step || !as.length) return;
      e.preventDefault();
      var i = as.indexOf(d.activeElement) + step;
      if (i < 0) field.focus(); else as[Math.min(i, as.length - 1)].focus();
    });
  }
  // a keyboard on the screen covers the lower part of the page: the window ends above it, so that every result can be reached
  function fit() {
    var v = window.visualViewport;
    if (v && win && win.open) win.style.setProperty('--seen', Math.round(v.height * v.scale) + 'px');
  }
  if (window.visualViewport) visualViewport.addEventListener('resize', fit);
  function search() {
    if (!window.HTMLDialogElement) { location.href = '/library/'; return; }
    setMenu(false);
    if (!win) build();
    if (win.open) return;
    win.showModal();
    fit();
    field.focus(); field.select();
    look();
    window.finder.load().catch(function () { });
  }
  d.querySelectorAll('[data-find]').forEach(function (b) { b.addEventListener('click', search); });
  d.addEventListener('keydown', function (e) {
    var typing = /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName);
    if ((e.key === 'k' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) || (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey)) { e.preventDefault(); search(); }
  });

  // Pages are always read fresh: remove every helper and every copy that this browser may hold
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.getRegistrations().then(function (rs) { rs.forEach(function (r) { r.unregister(); }); }).catch(function () { });
    if ('caches' in window) caches.keys().then(function (ks) { ks.forEach(function (k) { caches.delete(k); }); }).catch(function () { });
  }
})();
