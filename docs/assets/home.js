// The cheque on the homepage: write a name on it, move the amount, and the cheque follows.
(function () {
  'use strict';
  var d = document, amt = d.getElementById('amt'), name = d.getElementById('cq-name'), KEY = 'mf_name';
  var WORDS = 'Five Six Seven Eight Nine Ten Eleven Twelve Thirteen Fourteen Fifteen Sixteen Seventeen Eighteen Nineteen Twenty Twenty-one Twenty-two Twenty-three Twenty-four Twenty-five'.split(' ');
  function draw() {
    var n = +amt.value, months = n / 2;
    d.getElementById('cq-w').textContent = WORDS[n - 5] + ' lakh only';
    d.getElementById('cq-n').textContent = n + ',00,000';
    d.getElementById('amt-o').textContent = '₹' + n + '\u00a0lakh';
    d.getElementById('amt-p').textContent = 'If you spend ₹2\u00a0lakh a month, that is ' + Math.floor(months) + (months % 1 ? '½' : '') + '\u00a0months of work.';
    amt.setAttribute('aria-valuetext', n + ' lakh rupees');
    amt.style.setProperty('--v', 100 * (n - 5) / 20 + '%');
  }
  amt.addEventListener('input', draw);
  draw();

  // The name is kept until the tab is closed, and the application form begins with it. A long one is written smaller
  function write() {
    var n = name.value.length;
    name.style.setProperty('--fit', n > 40 ? .58 : n > 30 ? .72 : n > 22 ? .86 : 1);
    try { if (name.value.trim()) sessionStorage.setItem(KEY, name.value.trim()); else sessionStorage.removeItem(KEY); } catch (e) { }
  }
  try { name.value = name.value || sessionStorage.getItem(KEY) || ''; } catch (e) { }
  name.addEventListener('input', write);
  write();
  d.getElementById('cheque').addEventListener('submit', function (e) { e.preventDefault(); location.href = '/apply/'; });

  // Under a mouse the cheque leans a little towards the pointer, and light runs over the paper
  var hero = d.querySelector('.hero'), cq = d.querySelector('.cq'), frame = cq.parentNode;
  if (!matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches) return;
  function part(v) { return Math.max(-1, Math.min(1, v)); }
  hero.addEventListener('pointermove', function (e) {
    var r = frame.getBoundingClientRect(), x = part((e.clientX - r.left) / r.width * 2 - 1), y = part((e.clientY - r.top) / cq.offsetHeight * 2 - 1);
    cq.style.setProperty('--ry', (x * 5).toFixed(1) + 'deg');
    cq.style.setProperty('--rx', (y * -5).toFixed(1) + 'deg');
    cq.style.setProperty('--sx', (50 - x * 50).toFixed(0) + '%');
    cq.style.setProperty('--sy', (30 + y * 30).toFixed(0) + '%');
  });
  hero.addEventListener('pointerleave', function () { ['--rx', '--ry', '--sx', '--sy'].forEach(function (k) { cq.style.removeProperty(k); }); });
})();
