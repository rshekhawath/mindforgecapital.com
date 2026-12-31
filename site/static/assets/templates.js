// The list of documents: ticks are kept in this browser only.
(function () {
  'use strict';
  var d = document, KEY = 'mf_docs', boxes = [].slice.call(d.querySelectorAll('#docs input')), prog = d.getElementById('doc-prog'), clear = d.getElementById('doc-clear'), have = {};
  try { have = JSON.parse(localStorage.getItem(KEY)) || {}; } catch (e) { }
  function show() {
    var n = boxes.filter(function (b) { return b.checked; }).length;
    prog.querySelector('i').style.width = 100 * n / boxes.length + '%';
    prog.querySelector('b').textContent = n + ' of ' + boxes.length;
    clear.hidden = !n;
  }
  function save() {
    var o = {};
    boxes.forEach(function (b) { if (b.checked) o[b.dataset.k] = 1; });
    try { localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { window.toast('Your browser does not keep the ticks. They are gone when you close this page.'); }
    show();
  }
  boxes.forEach(function (b) { b.checked = !!have[b.dataset.k]; b.addEventListener('change', save); });
  clear.addEventListener('click', function () { boxes.forEach(function (b) { b.checked = false; }); save(); boxes[0].focus(); window.toast('All ticks cleared.'); });
  show();
})();
