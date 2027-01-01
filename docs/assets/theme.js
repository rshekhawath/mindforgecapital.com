// Runs before the page is drawn: the chosen look, so that a dark page never flashes white, and the colour of the top bar.
// At the very top of a page the bar is clear and lies on the blue field; as soon as the page moves it gets a ground of its own.
(function () {
  var root = document.documentElement, meta = document.querySelector('meta[name="theme-color"]'), t = null;
  try { t = localStorage.getItem('mf_theme'); } catch (e) { }
  if (t === 'dark') root.setAttribute('data-theme', 'dark');
  root.classList.add('js');
  var FIELD = meta ? [meta.content, meta.getAttribute('data-dark')] : []; // the colour of this page's field, light and dark
  window.topBar = function () { // before there is a body, asking for scrollY would draw the page without its styles
    var dark = root.getAttribute('data-theme') === 'dark', top = !document.body || scrollY < 8, field = top && !document.querySelector('.nav.open');
    var c = field ? FIELD[dark ? 1 : 0] : dark ? '#070c1a' : '#ffffff';
    root.classList.toggle('at-top', top);
    if (meta && meta.content !== c) meta.content = c;
  };
  topBar();
  addEventListener('scroll', topBar, { passive: true });

  // one page fades into the next; a fade that is cut short, by a quick second click or by "back", is not an error
  ['pageswap', 'pagereveal'].forEach(function (n) { addEventListener(n, function (e) { var v = e.viewTransition; if (v) { v.ready.catch(function () { }); v.finished.catch(function () { }); } }); });
})();
