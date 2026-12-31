// The three calculators. The sums come first and know nothing about the page, so they can be tested alone.
var sums = {
  // "30,00,000", "30 lakh", "1.2 cr", "40k" → a number. Empty → 0. Anything else → NaN.
  read: function (s) {
    s = String(s == null ? '' : s).toLowerCase().replace(/[₹,\s]|rs\.?/g, '').replace(/−/g, '-');
    if (!s) return 0;
    var m = /^(-?(?:\d+\.?\d*|\.\d+))(k|thousand|l|lac|lacs|lakh|lakhs|c|cr|crore|crores)?$/.exec(s);
    if (!m) return NaN;
    var u = m[2] || '';
    return parseFloat(m[1]) * (/^(k|t)/.test(u) ? 1e3 : /^l/.test(u) ? 1e5 : /^c/.test(u) ? 1e7 : 1);
  },
  // ₹4.5 lakh, ₹1.2 crore, ₹900
  say: function (n) {
    var neg = n < 0 ? '−' : '', a = Math.abs(n), r = function (x) { var k = x >= 10 ? 10 : 100; return String(Math.round(x * k) / k); };
    if (a >= 9.995e6) return neg + '₹' + r(a / 1e7) + ' crore';
    if (Math.round(a) >= 1e5) return neg + '₹' + r(a / 1e5) + ' lakh';
    return neg + '₹' + sums.group(Math.round(a));
  },
  // 1234567 → 12,34,567
  group: function (n) {
    var s = String(Math.abs(n)), p = s.split('.'), h = p[0];
    if (h.length > 3) h = h.slice(0, -3).replace(/\B(?=(\d\d)+(?!\d))/g, ',') + ',' + h.slice(-3);
    return (n < 0 ? '−' : '') + h + (p[1] ? '.' + p[1] : '');
  },

  // o: cash, out, inc (a month), outUp, incUp (% a month), once (one bill), at (its month)
  runway: function (o) {
    var bal = [o.cash], out = o.out, inc = o.inc, end = null, even = null, low = o.cash, lowAt = 0;
    for (var m = 1; m <= 60; m++) {
      var before = bal[m - 1], lost = out - inc + (o.once && o.at === m ? o.once : 0), now = before - lost;
      if (even === null && inc >= out) even = m;
      if (end === null && now < -0.5) end = m - 1 + Math.max(0, before) / lost;
      bal.push(now);
      if (now < low) { low = now; lowAt = m; }
      out *= 1 + o.outUp / 100;
      inc *= 1 + o.incUp / 100;
    }
    return { bal: bal, end: end, even: even, low: low, lowAt: lowAt, need: end === null ? 0 : -low };
  },

  // people: [{name, pct}]; steps: [{kind: 'round'|'pool'|'note', money, pre, pct, cap, off}] in order
  dilution: function (people, steps) {
    var N = 1e7, hold = [], notes = [], total = 0, stages = [], price = null;
    var sum = people.reduce(function (a, p) { return a + p.pct; }, 0);
    people.forEach(function (p) { hold.push({ name: p.name, n: N * p.pct / sum, kind: 'founder' }); });
    function snap(label) {
      total = hold.reduce(function (a, h) { return a + h.n; }, 0);
      stages.push({ label: label, price: price, value: price === null ? null : price * total, parts: hold.map(function (h) { return { name: h.name, kind: h.kind, pct: 100 * h.n / total }; }) });
    }
    snap('Today');
    var rounds = 0, pools = 0, lent = 0;
    steps.forEach(function (s) {
      total = hold.reduce(function (a, h) { return a + h.n; }, 0);
      if (s.kind === 'pool') {
        var add = total * s.pct / (100 - s.pct), old = hold.filter(function (h) { return h.kind === 'pool'; })[0];
        if (old) old.n += add; else hold.push({ name: 'Employees', n: add, kind: 'pool' });
        pools++;
        snap(old ? 'Pool gets ' + s.pct + '% more' : 'Pool of ' + s.pct + '%');
      } else if (s.kind === 'note') {
        lent++;
        notes.push({ money: s.money, cap: s.cap, off: s.off, name: 'Note ' + lent });
      } else {
        rounds++;
        price = s.pre / total;
        var base = total;
        notes.forEach(function (x) {
          var p = price * (1 - (x.off || 0) / 100);
          if (x.cap) p = Math.min(p, x.cap / base);
          hold.push({ name: x.name, n: x.money / p, kind: 'note' });
        });
        notes = [];
        hold.push({ name: 'Round ' + rounds, n: s.money / price, kind: 'round' });
        snap('After round ' + rounds);
      }
    });
    return { stages: stages, waiting: notes.length };
  },

  // price and serve a month, win (once), leave (% a month)
  unit: function (o) {
    var left = o.price - o.serve, life = o.leave > 0 ? 100 / o.leave : Infinity, capped = life > 36;
    if (capped) life = 36;
    return {
      left: left, margin: o.price > 0 ? 100 * left / o.price : 0, months: left > 0 ? o.win / left : Infinity,
      life: life, capped: capped, worth: left * life, times: o.win > 0 ? left * life / o.win : Infinity
    };
  }
};

(function () {
  'use strict';
  if (typeof document === 'undefined' || !document.getElementById('runway')) return;
  var d = document, NS = 'http://www.w3.org/2000/svg', say = sums.say;
  function $(id) { return d.getElementById(id); }
  function el(tag, cls, text) { var e = d.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function put(box, kids) { box.textContent = ''; kids.forEach(function (k) { if (k) box.appendChild(k); }); }
  function big(text, small) { var p = el('p', 'big', text); if (small) { p.appendChild(d.createTextNode(' ')); p.appendChild(el('small', '', small)); } return p; }
  function months(n) { n = Math.floor(n * 10 + 1e-6) / 10; return n >= 10 || n % 1 === 0 ? String(Math.floor(n)) : String(n); }
  function plural(n, w) { return n + ' ' + w + (Number(n) === 1 ? '' : 's'); }
  function when(n) { // the calendar month n months from now
    var t = new Date(); t.setDate(1); t.setMonth(t.getMonth() + Math.floor(n + 1e-6));
    return t.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
  }

  // A number field. Shows a message instead of a wrong sum.
  function num(input, min, max) {
    var v = sums.read(input.value), bad = isNaN(v) || v < min || v > max, f = input.closest('.field'), m = f.querySelector('.msg');
    f.classList.toggle('bad', bad);
    if (!m) { m = el('span', 'msg'); m.id = input.id + '-m'; f.appendChild(m); input.setAttribute('aria-describedby', m.id); }
    m.textContent = !bad ? '' : isNaN(v) ? 'Please write a number, such as 40,000 or 4 lakh.' : v < min ? 'This cannot be below ' + min + '.' : 'This can be at most ' + sums.group(max) + '.';
    if (bad) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
    return bad ? null : v;
  }
  function tidy(input) {
    var v = sums.read(input.value);
    if (input.value.trim() && !isNaN(v)) input.value = sums.group(Math.round(v * 100) / 100);
  }
  function fields(ids, ranges) {
    var o = {}, ok = true;
    ids.forEach(function (id) {
      var k = id.split('-')[1], r = ranges[k] || [0, 1e12], v = num($(id), r[0], r[1]);
      if (v === null) ok = false;
      o[k] = v;
    });
    return ok ? o : null;
  }
  var wait = 'Please check the field marked in red.';

  // ── runway ──
  function chart(bal, end, wide) {
    var n = end === null ? 24 : Math.min(60, Math.max(6, Math.ceil(end) + 2)), w = Math.max(180, Math.min(620, wide || 520)), h = 210, L = 58, R = 10, T = 14, B = 30;
    var ys = bal.slice(0, n + 1), hi = Math.max.apply(null, ys), raw = hi / 4;
    if (!(hi > 0)) return null; // nothing in the bank, nothing to draw
    var p10 = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    var step = [1, 2, 5, 10].map(function (x) { return x * p10; }).filter(function (x) { return x >= raw; })[0];
    hi = Math.ceil(hi / step - 1e-9) * step;
    function X(i) { return L + (w - L - R) * i / n; }
    function Y(v) { return T + (h - T - B) * (1 - v / hi); }
    var s = d.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 ' + w + ' ' + h); s.setAttribute('class', 'chart'); s.setAttribute('role', 'img');
    s.setAttribute('aria-label', 'Your bank balance over ' + n + ' months');
    function add(t, a, text) { var e = d.createElementNS(NS, t); for (var k in a) e.setAttribute(k, a[k]); if (text != null) e.textContent = text; s.appendChild(e); }
    for (var v = 0; v <= hi + step / 2; v += step) {
      var zero = !v;
      add('line', { x1: L, x2: w - R, y1: Y(v), y2: Y(v), 'class': zero ? 'ax0' : 'gr' });
      add('text', { x: L - 8, y: Y(v) + 4, 'text-anchor': 'end', 'class': 'ax' }, zero ? '₹0' : say(v).replace(' lakh', 'L').replace(' crore', 'Cr'));
    }
    var every = (n <= 12 ? [2, 3, 4, 6] : [6, 12, 24]).filter(function (k) { return (w - L - R) * k / n >= 50; })[0] || n; // room for "Today" and the next number
    for (var i = 0; i <= n; i += every) if (n % every === 0 || X(i) < w - R - 58) add('text', { x: X(i), y: h - 8, 'text-anchor': i ? 'middle' : 'start', 'class': 'ax' }, i ? String(i) : 'Today');
    add('text', { x: w - R, y: h - 8, 'text-anchor': 'end', 'class': 'ax' }, n % every ? 'months' : '');
    var pts = ys.map(function (y, i) { return [X(i), Y(y)]; });
    if (end !== null) { pts = pts.slice(0, Math.floor(end) + 1); pts.push([X(end), Y(0)]); }
    add('path', { d: 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L'), 'class': 'ln l1' });
    if (end !== null) add('circle', { cx: X(end), cy: Y(0), r: 5, 'class': 'dot' });
    return s;
  }
  function doRunway() {
    var o = fields(['r-cash', 'r-out', 'r-inc', 'r-outUp', 'r-incUp', 'r-once', 'r-at'], { outUp: [0, 50], incUp: [-50, 100], at: [0, 60] }), box = $('runway-res');
    if (!o) return put(box, [el('p', '', wait)]);
    if (!o.cash && !o.out) return put(box, [el('p', '', 'Enter what is in the bank and what goes out each month.')]);
    o.at = Math.max(1, Math.round(o.at || 1));
    var r = sums.runway(o), kids = [], t;
    if (r.end === null) {
      kids.push(big(r.even !== null && r.even <= 1 ? 'You carry yourself' : 'The money lasts'));
      t = r.even !== null && r.even <= 1 ? 'More comes in than goes out.' : r.even !== null ? 'From month ' + r.even + ' on, more comes in than goes out.' : 'It lasts longer than five years at this speed.';
      if (r.lowAt > 0 && r.low < o.cash) t += ' The lowest point is ' + say(r.low) + ' after ' + plural(r.lowAt, 'month') + '.';
      kids.push(el('p', '', t));
    } else {
      kids.push(big(plural(months(r.end), 'month'), 'until ' + when(r.end)));
      kids.push(el('p', '', r.even !== null && r.even > r.end
        ? 'Income would cover costs from month ' + r.even + '. To get there you need about ' + say(r.need) + ' more.'
        : r.end < 6 ? 'Below six months: act now. Lower costs, collect open bills, talk to your investors.'
          : r.end < 9 ? 'Below nine months: decide now whether you raise money or lower costs.'
            : r.end < 12 ? 'Raising money often takes half a year. Now is a good time to prepare it.'
              : 'More than a year. Look at this number once a month.'));
    }
    kids.push(chart(r.bal, r.end, box.clientWidth - 46));
    put(box, kids);
  }

  // ── dilution ──
  var KIND = { round: 'Investors buy shares', pool: 'Shares for employees', note: 'Convertible note' }, uid = 0;
  function stepRow(s) {
    var id = 's' + (++uid), li = el('li', 'person'), h = el('div', 'person-h'), sel = el('select'), rm = el('button', 'lnk', 'Remove'), box = el('div', 'row');
    var lab = el('label', 'vh', 'What happens'); lab.htmlFor = id; sel.id = id;
    Object.keys(KIND).forEach(function (k) { var op = el('option', '', KIND[k]); op.value = k; sel.appendChild(op); });
    sel.value = s.kind; rm.type = 'button';
    h.appendChild(lab); h.appendChild(sel); h.appendChild(rm); li.appendChild(h); li.appendChild(box);
    function field(key, label, value, sign, post) {
      var f = el('div', 'field'), l = el('label', '', label), i = el('input'), wrap = el('div', 'pre');
      i.id = id + '-' + key; l.htmlFor = i.id; i.inputMode = 'decimal'; i.autocomplete = 'off'; i.value = value; i.setAttribute('data-k', key);
      wrap.appendChild(el('span', '', sign)); wrap.appendChild(i); f.appendChild(l); f.appendChild(wrap); box.appendChild(f);
    }
    function draw(v) {
      box.textContent = '';
      if (sel.value === 'round') { field('money', 'New money', v.money || '40,00,000', '₹'); field('pre', 'Value before the money', v.pre || '3,60,00,000', '₹'); }
      else if (sel.value === 'pool') field('pct', 'Size of the pool', v.pct || '10', '%');
      else { field('money', 'Money lent', v.money || '25,00,000', '₹'); field('cap', 'Cap (0 = none)', v.cap || '5,00,00,000', '₹'); field('off', 'Discount', v.off || '20', '%'); }
    }
    draw(s);
    sel.addEventListener('change', function () { draw({}); doDilution(); });
    rm.addEventListener('click', function () { li.remove(); doDilution(); $('d-add').focus(); });
    return li;
  }
  function doDilution() {
    var box = $('dilution-res'), a = num($('d-a'), 1, 100), rows = [].slice.call($('d-steps').children), ok = a !== null, steps = [];
    $('d-b').textContent = ok ? (100 - a ? Math.round((100 - a) * 100) / 100 + '%' : 'nobody') : '';
    rows.forEach(function (li) {
      var o = { kind: li.querySelector('select').value };
      li.querySelectorAll('input').forEach(function (i) {
        var k = i.getAttribute('data-k'), v = num(i, k === 'pct' ? 0.1 : k === 'cap' || k === 'off' ? 0 : 1, k === 'pct' ? 50 : k === 'off' ? 60 : 1e12);
        if (v === null) ok = false;
        o[k] = v;
      });
      steps.push(o);
    });
    $('d-add').hidden = rows.length >= 6;
    if (!ok) return put(box, [el('p', '', wait)]);
    var people = a < 100 ? [{ name: 'Founder A', pct: a }, { name: 'Other founders', pct: 100 - a }] : [{ name: 'Founder A', pct: 100 }];
    var r = sums.dilution(people, steps), last = r.stages[r.stages.length - 1], mine = last.parts.filter(function (p) { return p.kind === 'founder'; });
    var one = function (x) { return (Math.round(x * 10) / 10).toFixed(1) + '%'; }, kids = [];
    kids.push(big(one(mine[0].pct), 'left for founder A'));
    var worth = last.value ? 'On paper that is ' + say(last.value * mine[0].pct / 100) + ' of a company worth ' + say(last.value) + ' after the last round.' : '';
    if (mine.length > 1) worth = 'All founders together: ' + one(mine[0].pct + mine[1].pct) + '. ' + worth;
    if (worth) kids.push(el('p', '', worth));
    var stks = el('div', 'stks'), tone = {}, tones = ['c1', 'c2', 'c3', 'c4', 'c5'];
    last.parts.forEach(function (p) { tone[p.name] = p.kind === 'pool' ? 'c4' : null; });
    var free = tones.filter(function (t) { return t !== 'c4' || !last.parts.some(function (p) { return p.kind === 'pool'; }); }), k = 0;
    last.parts.forEach(function (p) { if (!tone[p.name]) tone[p.name] = free[k++ % free.length]; });
    r.stages.forEach(function (st) {
      var row = el('div', 'stk'), b = el('div', 'stk-b');
      row.appendChild(el('span', 'stk-l', st.label));
      st.parts.forEach(function (p) {
        var g = el('span', 'seg ' + tone[p.name]); g.style.width = p.pct + '%'; g.title = p.name + ' ' + one(p.pct);
        g.appendChild(el('b', '', Math.round(p.pct) + '%'));
        b.appendChild(g);
      });
      b.setAttribute('role', 'img'); b.setAttribute('aria-label', st.parts.map(function (p) { return p.name + ' ' + one(p.pct); }).join(', '));
      row.appendChild(b); stks.appendChild(row);
    });
    kids.push(stks);
    var t = el('table'), tb = el('tbody');
    t.appendChild(el('caption', 'vh', 'Who owns what at the end'));
    last.parts.forEach(function (p) {
      var tr = el('tr'), n = el('td'), i = el('i', 'dotk ' + tone[p.name]);
      n.appendChild(i); n.appendChild(d.createTextNode(p.name)); tr.appendChild(n); tr.appendChild(el('td', 'num', one(p.pct)));
      tb.appendChild(tr);
    });
    t.appendChild(tb); kids.push(t);
    if (r.waiting) kids.push(el('p', 'msg', 'A note turns into shares at the next round. Add a round after it to see the effect.'));
    put(box, kids);
    // a figure only where it fits into its part of the bar
    [].slice.call(box.querySelectorAll('.seg b')).forEach(function (b) { if (b.offsetWidth > b.parentNode.offsetWidth - 3) b.remove(); });
  }

  // ── one customer ──
  function doUnit() {
    var o = fields(['u-price', 'u-serve', 'u-win', 'u-leave'], { leave: [0, 100] }), box = $('unit-res');
    if (!o) return put(box, [el('p', '', wait)]);
    var r = sums.unit(o), kids = [], t = el('table'), tb = el('tbody');
    if (!o.price) return put(box, [el('p', '', 'Enter what a customer pays each month.')]);
    if (r.left <= 0) {
      put(box, [big(say(r.left), 'left each month'), el('p', '', 'Each customer costs you more than they pay. Raise the price or lower the cost first. More customers would only make it worse.')]);
      return;
    }
    var x = r.times === Infinity ? '' : r.times >= 10 ? String(Math.round(r.times)) : (Math.round(r.times * 10) / 10).toFixed(1);
    kids.push(x ? big(x + '×', 'what it cost to win them') : big(say(r.worth), 'per customer'));
    kids.push(el('p', '', !x ? 'Winning a customer costs you nothing yet. Count your own hours too, then look again.'
      : r.times < 1 ? 'You spend more to win a customer than they ever bring back. Stop paid advertising until this is above 3.'
        : r.times < 3 ? 'It works, but it is tight. Many investors look for 3 or more. The price is usually the first thing to change.'
          : r.months > 12 ? 'Healthy over the years, but it takes ' + Math.ceil(r.months) + ' months to come back. Yearly payment in advance would help.'
            : 'Healthy. If these numbers are measured and not hoped for, you can carefully spend more on winning customers.'));
    [['Left each month', say(r.left) + ' (' + Math.round(r.margin) + '%)'],
      ['Cost to win them is back after', r.months < 1 ? 'less than a month' : plural(months(Math.ceil(r.months * 10 - 1e-6) / 10), 'month')],
      ['How long they stay', r.capped ? 'counted as 36 months' : plural(months(r.life), 'month') + ' on average'],
      ['What they bring altogether', say(r.worth)]].forEach(function (a) {
      var tr = el('tr'); tr.appendChild(el('td', '', a[0])); tr.appendChild(el('td', 'num', a[1])); tb.appendChild(tr);
    });
    t.appendChild(tb); kids.push(t);
    if (r.capped) kids.push(el('p', 'hint', 'With so few leaving, the sum would run for many years. Nobody knows that far, so it stops at three.'));
    put(box, kids);
  }

  function wire(id, run) {
    var c = $(id);
    c.addEventListener('input', function () { run(); window.countThis('calc-' + id); });
    c.addEventListener('focusout', function (e) { if (e.target.matches('input[inputmode]')) tidy(e.target); });
    run();
  }
  var first = $('d-steps');
  [{ kind: 'pool', pct: '10' }, { kind: 'round', money: '40,00,000', pre: '3,60,00,000' }, { kind: 'round', money: '2,00,00,000', pre: '10,00,00,000' }].forEach(function (s) { first.appendChild(stepRow(s)); });
  $('d-add').addEventListener('click', function () { var li = stepRow({ kind: 'round' }); first.appendChild(li); doDilution(); li.querySelector('select').focus(); });
  wire('runway', doRunway); wire('dilution', doDilution); wire('unit', doUnit);
  // Chart and bars are drawn for the width they have, so that their text never shrinks. The width can still
  // change afterwards: a turned phone, a resized window, or styles that arrive after this script.
  var frame = $('runway-res'), seen = frame.clientWidth;
  function fit() { if (frame.clientWidth !== seen) { seen = frame.clientWidth; doRunway(); doDilution(); } }
  if (window.ResizeObserver) new ResizeObserver(function () { requestAnimationFrame(fit); }).observe(frame); else window.addEventListener('resize', fit);
})();
