// Counts how the website is used, as totals of a day. This file is all there is to it:
// no cookie, no name, no number for you or your browser, no internet address. /privacy/ says the same in words.
(function () {
  'use strict';
  var d = document, n = navigator, page = d.body.getAttribute('data-page'), q = new URLSearchParams(location.search), HALF_HOUR = 18e5;
  var TAG = { li: 'linkedin.com', wa: 'whatsapp', x: 'x.com', ig: 'instagram.com', fb: 'facebook.com', yt: 'youtube.com', em: 'email', qr: 'qr-code' };
  var tag = (q.get('ref') || q.get('utm_source') || '').toLowerCase().replace(/[^a-z0-9.]+/g, '-').slice(0, 40);
  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function set(k, v) { try { localStorage.setItem(k, v); } catch (e) { } }

  // A link such as mindforgecapital.com/?ref=li says where it was posted. Once read, the address is made clean again,
  // also of the marks that Google, Facebook and Instagram add to recognise the person who clicked.
  var MARK = /^(ref|utm_\w+|gclid|fbclid|igsh|igshid)$/, extra = Array.from(q.keys()).filter(function (k) { return MARK.test(k); });
  if (extra.length) {
    extra.forEach(function (k) { q.delete(k); });
    history.replaceState(history.state, '', location.pathname + (String(q) ? '?' + q : '') + location.hash);
  }

  window.countThis = function () { };
  if (!window.MF_API || !page || page === '/admin/') return;
  if (n.doNotTrack === '1' || n.globalPrivacyControl || n.webdriver || /bot|crawl|spider|headless|lighthouse/i.test(n.userAgent)) return;
  if (get('mf_own') === '1') return; // the owner's own browser

  // A visit starts when nothing was opened here for half an hour. The time of the last page stays in this browser and is not sent.
  var last = +get('mf_last') || 0, came = '', inside = false, said = {}, timer, msg;
  try { came = new URL(d.referrer).hostname.replace(/^www\./, ''); inside = came === location.hostname.replace(/^www\./, ''); } catch (e) { }
  set('mf_last', Date.now());
  var keeps = get('mf_last') !== null, fresh = keeps ? Date.now() - last > HALF_HOUR : !inside; // some browsers keep nothing
  msg = { a: 'count', p: page, o: 1, e: [] };
  if (fresh) {
    msg.v = 1; msg.n = keeps && !last ? 1 : 0; msg.f = tag ? TAG[tag] || tag : inside ? '' : came;
    msg.d = !matchMedia('(pointer:coarse)').matches ? 'computer' : Math.min(screen.width, screen.height) < 600 ? 'phone' : 'tablet';
  }

  function send() {
    clearTimeout(timer);
    if (!msg || d.prerendering) return;
    var body = JSON.stringify(msg);
    msg = null;
    try { fetch(window.MF_API, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer', keepalive: true }).catch(function () { }); } catch (e) { }
  }
  /** Something worth counting happened on this page: a guide was read to its end, a file was downloaded. Once per page. */
  window.countThis = function (what) {
    if (said[what]) return;
    said[what] = 1;
    msg = msg || { a: 'count', p: page, e: [] };
    msg.e.push(what);
    clearTimeout(timer);
    timer = setTimeout(send, 4000);
  };
  timer = setTimeout(send, 2500);
  addEventListener('pagehide', function () { set('mf_last', Date.now()); send(); });
  d.addEventListener('visibilitychange', function () { if (d.visibilityState === 'hidden') send(); });
  d.addEventListener('prerenderingchange', function () { timer = setTimeout(send, 2500); });

  d.addEventListener('click', function (e) {
    var a = e.target.closest('a[href^="/downloads/"]');
    if (a) window.countThis('get-' + a.pathname.split('/').pop().replace(/\.\w+$/, ''));
    if (e.target.closest('[data-copy]')) window.countThis('copy');
  });
})();
