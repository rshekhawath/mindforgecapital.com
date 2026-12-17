/* assets/mfc-gloss.js — v1.2.1 GLOSSARY (markdowns/persona-audit-2026-12-05-homepage-and-dashboard.md §6.12, §7.1.6)
   A term that explains itself. Markup at a term's first visible use on a page:
     <button type="button" class="gl" data-gl="backtest" aria-haspopup="dialog" aria-expanded="false">backtest</button>
   index.html writes it into its own markup; mfc-orders.js writes it into the orders card. Each page's flag block
   sets <html data-glossary="on|off">, and a page with the switch off never emits the buttons, so this file then
   has nothing to do. The term's look (.gl: same font, a dotted underline, a 44px touch pad) is in each page's CSS,
   so nothing shifts while this file loads.
   One shared popover (#gl-pop, popover="auto"): it closes on Esc, on a tap outside and on a second tap on its term,
   and focus goes back to the term. On a phone (600px or narrower) it is a bottom sheet; on a wider screen it sits
   under its term and moves with it as the page scrolls. Without the popover API, the term toggles a line of
   text after itself instead. Each open is counted: mfcTrack('gloss_open', term). */
(function () {
  'use strict';
  var D = document, W = window;
  // One definition per term, under 30 words each. Two names for one idea share a line.
  var BOTH_PRICES = ['Market price or today’s price', '“At market price” buys at the going price, so it goes through. “Only at today’s price” waits for that price, and may not go through if the price moves.'];
  var SALE_OK = ['DDPI and TPIN', 'Two ways to approve a sale from your demat. DDPI is a form you sign once; TPIN is a PIN you enter, with an OTP, each time you sell.'];
  var TERMS = {
    backtest: ['Backtest', 'Our rules run on past prices, as if they had been followed then. It shows how the rules behaved, not what you will earn.'],
    aftertax: ['After tax', 'What’s left after the tax you’d pay on the gains. The fees and tax page shows exactly how it is counted for us and for the funds.',
      ['/fees-and-tax/', 'How it is counted']],
    index: ['Index, TRI', 'The market average a portfolio is measured against, such as the Nifty 50. “TRI” (total return index) counts dividends as reinvested.'],
    demat: ['Demat account', 'The account where your shares are held in your name, opened with a broker such as Zerodha. We never have access to it.'],
    etf: ['ETF', 'A fund that trades on the exchange like a share and follows an index, or a commodity such as gold.'],
    expense: ['Expense ratio', 'The yearly fee a mutual fund takes, as a percentage of everything you hold in it. It comes out of the fund’s price, so you never see a bill.'],
    charges: ['Trading charges', 'Brokerage, STT, stamp duty, exchange and depository fees on each buy and sell. None of it comes to us.'],
    plans: ['Direct and regular plans', 'Two versions of the same fund. A regular plan pays a distributor’s commission out of your money every year; a direct plan doesn’t, so it costs less.'],
    fall: ['Deepest fall', 'The biggest drop from a high to the next low in the backtest, before it recovered.'],
    rebalance: ['Rebalance', 'The monthly update on the 1st: sell what left the list, buy what joined, and top up or trim the rest to their new amounts.'],
    // v1.0.8 — the homepage card's legend on phones (M2): the three-column header it stands in for, in full
    hvfcols: ['How to read this card', 'Each row is one MindForge portfolio. The first figure is its return a year in the backtest (our rules run on past prices), after tax and our fee; for SmallMicro and LargeMidcap, also after a trading-cost allowance. The second is the best of the three funds we compare in its category: what that fund actually returned a year over the same months, after tax. For MultiAsset, the second figure is its index, the Nifty 50 with dividends. Under each name: the fund type and the months compared.',
      ['/performance/#compare', 'How we compare']],
    ddpi: SALE_OK, tpin: SALE_OK,
    mktprice: BOTH_PRICES, todayprice: BOTH_PRICES
  };
  W.mfcGloss = { terms: TERMS };   // read-only, for the QA checks

  var HAS_POPOVER = typeof HTMLElement !== 'undefined' && HTMLElement.prototype.hasOwnProperty('popover');
  var pop = null, last = null, closedAt = 0;

  function css() {
    if (D.getElementById('gl-pop-css')) return;
    var st = D.createElement('style');
    st.id = 'gl-pop-css';
    st.textContent =
      '#gl-pop{position:fixed;inset:auto;margin:0;box-sizing:border-box;width:min(320px,calc(100vw - 24px));padding:14px 48px 14px 16px;' +
      'border-radius:14px;border:0.5px solid var(--border2,rgba(37,99,235,.2));background:var(--ink2,#fff);color:var(--text,#0c1831);' +
      'box-shadow:0 18px 40px -18px rgba(15,23,42,.45);font:inherit;font-size:14.5px;line-height:1.5;text-align:left;overflow:visible}' +
      '#gl-pop .gl-t{margin:0 0 4px;font-weight:750;color:var(--text,#0c1831)}' +
      '#gl-pop .gl-d{margin:0;color:var(--text2,#1e3a5f)}' +
      '#gl-pop .gl-a{display:flex;width:fit-content;align-items:center;min-height:44px;margin-top:2px;font-weight:700;color:var(--accent,#1a50d8);text-decoration:underline;text-underline-offset:3px}' +
      'html[data-theme="dark"] #gl-pop .gl-a{color:#9dbcff}' +
      '#gl-pop .gl-x{position:absolute;top:2px;right:2px;width:44px;height:44px;border:0;border-radius:10px;background:none;' +
      'font:inherit;font-size:22px;line-height:1;color:var(--text3,#475569);cursor:pointer}' +
      '#gl-pop .gl-x:focus-visible,#gl-pop .gl-a:focus-visible{outline:2px solid var(--accent3,#3b82f6);outline-offset:2px}' +
      '@media (max-width:600px){#gl-pop{left:0;right:0;bottom:0;top:auto;width:auto;max-width:none;border-radius:16px 16px 0 0;' +
      'padding:16px 52px calc(18px + env(safe-area-inset-bottom)) 18px;font-size:15px}}' +
      '.gl-inline{display:block;margin:4px 0;font-size:.95em;color:var(--text2,#1e3a5f)}';
    D.head.appendChild(st);
  }
  function make() {
    if (pop) return pop;
    css();
    pop = D.createElement('div');
    pop.id = 'gl-pop';
    pop.setAttribute('popover', 'auto');
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-labelledby', 'gl-pop-t');
    pop.setAttribute('tabindex', '-1');
    pop.innerHTML = '<p class="gl-t" id="gl-pop-t"></p><p class="gl-d"></p><button type="button" class="gl-x" aria-label="Close">&times;</button>';
    pop.querySelector('.gl-x').addEventListener('click', function () { try { pop.hidePopover(); } catch (e) {} });
    // 'beforetoggle' fires at once, as the tap that light-dismisses it lands; 'toggle' comes later, after that tap's
    // click has already run, so the time of closing is taken here
    pop.addEventListener('beforetoggle', function (e) { if (e.newState === 'closed') closedAt = Date.now(); });
    pop.addEventListener('toggle', function (e) {
      var open = e.newState === 'open';
      if (!open) closedAt = Date.now();
      if (last) last.setAttribute('aria-expanded', open ? 'true' : 'false');
      // back to the term, unless the tap that closed it landed on something else that took focus
      if (!open && last && (!D.activeElement || D.activeElement === D.body || pop.contains(D.activeElement))) {
        try { last.focus({ preventScroll: true }); } catch (x) {}
      }
    });
    D.body.appendChild(pop);
    // the desktop popover sits under its term: a scroll carries it along, and closes it once the term has left the screen
    var raf = 0;
    W.addEventListener('scroll', function () {
      if (raf || W.innerWidth <= 600 || !last || !pop.matches(':popover-open')) return;
      raf = W.requestAnimationFrame(function () {
        raf = 0;
        if (!pop.matches(':popover-open')) return;
        var r = last.getBoundingClientRect();
        if (r.bottom < 0 || r.top > W.innerHeight) { try { pop.hidePopover(); } catch (e) {} }
        else place(last);
      });
    }, { passive: true });
    return pop;
  }
  function place(btn) {
    if (W.innerWidth <= 600) { pop.style.left = pop.style.top = ''; return; }
    var r = btn.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    var x = Math.max(12, Math.min(r.left, W.innerWidth - w - 12));
    var y = r.bottom + 8;
    if (y + h > W.innerHeight - 12 && r.top - h - 8 > 12) y = r.top - h - 8;   // no room below: above the term
    pop.style.left = Math.round(x) + 'px';
    pop.style.top = Math.round(y) + 'px';
  }
  function fill(def) {
    pop.querySelector('.gl-t').textContent = def[0];
    var d = pop.querySelector('.gl-d');
    d.textContent = def[1];
    if (def[2]) {
      var a = D.createElement('a');
      a.className = 'gl-a'; a.href = def[2][0]; a.textContent = def[2][1] + ' →';
      d.appendChild(D.createTextNode(' '));
      d.appendChild(a);
    }
  }
  function track(term) { try { if (typeof W.mfcTrack === 'function') W.mfcTrack('gloss_open', term); } catch (e) {} }
  function openFor(btn) {
    var term = btn.getAttribute('data-gl'), def = TERMS[term];
    if (!def) return;
    if (!HAS_POPOVER) {                                    // the old-browser path: a line of text after the term
      var nx = btn.nextElementSibling;
      if (!nx || !nx.classList.contains('gl-inline')) {
        css();
        nx = D.createElement('span');
        nx.className = 'gl-inline'; nx.hidden = true;
        nx.textContent = def[1];
        btn.parentNode.insertBefore(nx, btn.nextSibling);
      }
      nx.hidden = !nx.hidden;
      btn.setAttribute('aria-expanded', nx.hidden ? 'false' : 'true');
      if (!nx.hidden) track(term);
      return;
    }
    make();
    // a second tap on the same term closes it. The tap itself light-dismisses the popover on pointerdown, before
    // this click, so "just closed by this tap" counts as open too.
    var same = last === btn && (pop.matches(':popover-open') || Date.now() - closedAt < 400);
    if (pop.matches(':popover-open')) { try { pop.hidePopover(); } catch (e) {} }
    if (same) return;
    if (last && last !== btn) last.setAttribute('aria-expanded', 'false');
    last = btn;
    fill(def);
    try { pop.showPopover(); } catch (e) { return; }
    place(btn);
    try { pop.focus({ preventScroll: true }); } catch (e) {}
    track(term);
  }
  D.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('button.gl[data-gl]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();   // a term inside a summary or a card link must not also toggle it
    openFor(b);
  }, true);
})();
