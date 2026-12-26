/* assets/mfc-quant-report.js — v1.3.4 (18 Dec 2026): the Quant report, the PDF behind "Quant report (PDF)".

   The old PDF was the screen sent to the printer: 26 pages for a 15-name book, half of them mostly blank, tables cut in
   two, and no bars or heat colours at all (browsers drop backgrounds when they print). This draws a report made for
   paper instead: A4 sheets laid out here, a cover page with the key figures and the contents, numbered sections, every
   chart as a vector with its axes, page numbers, and the method and disclosures at the end.

   How it works
     - The sheets live in a shadow root (#q-report), so none of the dashboard's own print rules reach them, and none of
       theirs reach the dashboard. Off screen except while printing.
     - Every sheet is A4 where the browser prints on the paper it is asked for, and shorter where it does not (sheet()
       below). Blocks are added one by one and measured; what does not fit starts the next sheet. A long table is cut
       between rows and its header repeated.
     - The figures are the Quant view's own: the model M, the shared helpers (mfcQuant._h, mfcQuant2._r), and the tiles
       and readings already on the page, read from it, so the two can never disagree.
     - The button waits for everything; Cmd/Ctrl+P in the Quant view gives the same report from what has loaded.
   Loaded by mfc-quant.js once the view is drawn. Textbook measures on public data only, as in the view. */
(function () {
  'use strict';
  var W = window, D = document;
  if (W.mfcQuantReport) return;
  function Q() { return W.mfcQuant && W.mfcQuant._h; }
  function Q2() { return W.mfcQuant2 && W.mfcQuant2._r; }
  var h, m, r2, host = null, sheetCss = null, logo = '', oldTitle = null;

  /* ── the look: the site's own blue and ink, set for paper ─────────────────────────────────────────── */
  var CSS = ':host{all:initial;display:block}' +
    '*{box-sizing:border-box;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
    '.doc{width:210mm;margin:0 auto;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif;font-size:11px;line-height:1.45;color:#1e3a5f;background:#fff;-webkit-text-size-adjust:100%;text-size-adjust:100%;font-variant-numeric:tabular-nums;text-align:left}' +
    /* 296, not 297: Safari rounds a full-height sheet over the edge and prints a blank page after each one. --ph: sheet() */
    '.pg{position:relative;width:100%;height:var(--ph,296mm);overflow:hidden;background:#fff;break-after:page;page-break-after:always;break-inside:avoid;page-break-inside:avoid}' +
    '.pg:last-child{break-after:auto;page-break-after:auto}' +
    '.hd{position:absolute;left:13mm;right:13mm;top:9mm;height:6mm;display:flex;justify-content:space-between;align-items:center;font-size:9px;letter-spacing:.02em;color:#64748b;border-bottom:.75px solid #d5deee;padding-bottom:2mm}' +
    '.hd b{color:#1a50d8;font-weight:700;letter-spacing:.04em}' +
    '.ft{position:absolute;left:13mm;right:13mm;bottom:7mm;height:7mm;display:flex;justify-content:space-between;align-items:flex-end;font-size:8.5px;color:#64748b;border-top:.75px solid #d5deee;padding-top:2mm}' +
    '.ft b{color:#0c1831;font-weight:700}' +
    '.bd{position:absolute;left:13mm;right:13mm;top:20mm;bottom:18mm}' +
    '.blk{display:flow-root;break-inside:avoid;page-break-inside:avoid}' +
    'b{font-weight:700;color:#0c1831}.pos{color:#0b6b35!important}.neg{color:#b42318!important}.mut{color:#64748b}.nw{white-space:nowrap}' +
    /* section titles */
    '.sec{display:flex;align-items:baseline;gap:9px;margin:0 0 9px;padding:0 0 6px;border-bottom:1.5px solid #1a50d8}' +
    '.blk+.blk>.sec{margin-top:22px}' +
    '.sec i{font-style:normal;font-size:11px;font-weight:750;color:#1a50d8;letter-spacing:.04em;min-width:17px}' +
    '.sec h2{font-size:18px;line-height:1.2;font-weight:750;letter-spacing:-.012em;color:#0c1831;flex:0 0 auto}' +
    '.sec span{margin-left:auto;font-size:9px;color:#64748b;text-align:right;min-width:0}' +
    'h3{font-size:12px;line-height:1.3;font-weight:750;color:#0c1831;margin:13px 0 6px}h3 small{font-weight:500;font-size:9.5px;color:#64748b;margin-left:5px}' +
    '.col>h3:first-child{margin-top:0}' +
    '.read{margin:0 0 11px;padding:7px 11px;border-left:3px solid #1a50d8;border-radius:2px 7px 7px 2px;background:#f1f5fe;font-size:11.5px;line-height:1.5;color:#1e3a5f}' +
    '.note{margin:7px 0 0;font-size:9.5px;line-height:1.5;color:#55657d}.note b{color:#1e3a5f}' +
    '.two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 26px;margin-top:13px;align-items:start}.two.w{grid-template-columns:minmax(0,1.42fr) minmax(0,1fr)}.two.v{grid-template-columns:minmax(0,1fr) minmax(0,1.42fr)}' +
    '.sec+.two,.blk:first-child>.two,.bd>.blk:first-child>h3:first-child{margin-top:0}' +
    /* tiles */
    '.tiles{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin:0 0 4px}' +
    '.t{padding:9px 11px 8px;border:.75px solid #d5deee;border-top:2px solid #1a50d8;border-radius:3px 3px 7px 7px;background:#fff;min-width:0}' +
    '.t s{display:block;text-decoration:none;font-size:8.5px;font-weight:700;letter-spacing:.045em;text-transform:uppercase;color:#64748b;line-height:1.35}' +
    '.t strong{display:block;margin:3px 0 1px;font-size:18px;line-height:1.2;font-weight:750;letter-spacing:-.012em;color:#0c1831;white-space:nowrap}.t strong.sm{font-size:13.5px;line-height:1.35;white-space:normal}' +
    '.t em{display:block;font-style:normal;font-size:9px;line-height:1.4;color:#64748b}' +
    /* tables */
    'table{width:100%;border-collapse:collapse;font-size:10.5px;line-height:1.32}' +
    'th,td{padding:4.6px 6px;text-align:left;vertical-align:middle;border-bottom:.75px solid #e4eaf5;font-weight:400}' +
    'th:first-child,td:first-child{padding-left:4px}th:last-child,td:last-child{padding-right:4px}' +
    'thead th{font-size:8.5px;line-height:1.25;font-weight:700;letter-spacing:.035em;text-transform:uppercase;color:#475569;background:#f1f5fe;border-bottom:1px solid #b9c9ea;vertical-align:bottom;padding-top:5.5px;padding-bottom:5px}' +
    'tbody th{font-weight:650;color:#0c1831}.n{text-align:right;white-space:nowrap}thead .n{white-space:normal}' +
    'tr.tot>*{border-top:1px solid #8ea6d6;border-bottom:0;font-weight:700;color:#0c1831;background:#f8fafe}' +
    'tr.grp>*{padding-top:9px;font-size:8.5px;font-weight:750;letter-spacing:.06em;text-transform:uppercase;color:#1a50d8;border-bottom-color:#b9c9ea}' +
    '.you{font-weight:700;color:#0c1831;background:#f1f5fe}td small,th small{font-size:9px;font-weight:400;color:#64748b}td small.l,th small.l{display:block}' +
    '.dense th,.dense td{padding-top:3.4px;padding-bottom:3.4px;font-size:10px}.dense thead th{font-size:8.2px}.dense td .pill{margin-top:0;margin-bottom:0;line-height:1.3}' +
    /* facts */
    '.f{list-style:none}.f li{display:flex;justify-content:space-between;gap:14px;padding:4.3px 0;border-bottom:.75px solid #e4eaf5}.f li:last-child{border-bottom:0}.f li>:last-child{text-align:right}.f.p li{display:block}' +
    /* bars */
    '.bars{list-style:none}.bars li{display:grid;grid-template-columns:152px minmax(0,1fr) 46px;gap:8px;align-items:center;padding:2.5px 0;font-size:10.5px;line-height:1.3}.bars.x li{grid-template-columns:152px minmax(0,1fr) 80px}.bars.z li{grid-template-columns:152px minmax(0,1fr) 94px}.w .bars li{grid-template-columns:148px minmax(0,1fr) 38px}' +
    '.bars li>:last-child{text-align:right;font-weight:700;color:#0c1831;white-space:nowrap}.bars li>:last-child small{font-weight:400;font-size:9px;color:#64748b}' +
    '.b{position:relative;display:block;height:7px;border-radius:4px;background:#e9effb;overflow:hidden}.b u{position:absolute;left:0;top:0;bottom:0;border-radius:4px;background:#1a50d8}' +
    '.d{position:relative;display:block;height:8px;background:#f1f5fe;border-radius:2px}.d u{position:absolute;top:0;bottom:0;border-radius:1.5px;background:#1a50d8}.d u.m{background:#d97706}.d u.g{background:#0b6b35}.d u.r{background:#b42318}.d::after{content:"";position:absolute;left:50%;top:-2px;bottom:-2px;width:1px;background:#64748b}' +
    '.st{display:flex;height:19px;border-radius:4px;overflow:hidden}.st span{display:flex;align-items:center;justify-content:center;font-size:9px;font-weight:700;color:#fff;min-width:0;overflow:hidden;white-space:nowrap}' +
    '.c0{background:#0f3a9e}.c1{background:#2f6fe0}.c2{background:#a9c1f5}.st .c2{color:#0c1831}' +
    /* v1.3.7: the asset classes, in the view's own colours (mfc-quant.css .q-ac-*) */
    '.a-in{background:#1a50d8}.a-us{background:#a78bfa}.a-bd{background:#0c7f9e}.a-gd{background:#cf8a00}.a-sv{background:#7f8b9c}.a-cs{background:#cbd5e1}.st .a-us,.st .a-gd,.st .a-sv,.st .a-cs{color:#0c1831}.st.g{gap:1.5px}.ac i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:6px}' +
    '.lg{display:flex;flex-wrap:wrap;gap:2px 14px;margin:6px 0 0;font-size:9.5px;color:#55657d}.lg i{display:inline-block;width:8px;height:8px;border-radius:2px;margin-right:5px}.lg i.ln{height:2.5px;width:13px;vertical-align:2.5px}' +
    '.row{display:grid;grid-template-columns:44px minmax(0,1fr);align-items:center;gap:8px;margin:0 0 5px;font-weight:650}' +
    'svg{display:block;max-width:100%}svg text{font-family:inherit;font-size:8.5px;fill:#64748b}' +
    '.pill{display:inline-block;padding:1px 7px;border-radius:9px;font-size:9px;font-weight:650;line-height:1.45;margin:1px 4px 1px 0}.p3{background:#fbe9e7;color:#8f1d14}.p2{background:#fdf1df;color:#8a4b05}.p1{background:#eaf0fd;color:#1e3a5f}.pg1{background:#e5f3ea;color:#0b6b35}.pv{background:#efe9fd;color:#5b21b6}' +
    '.chips{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:4px}.chips div{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:baseline;column-gap:6px;padding:4.5px 8px;border-radius:4px;font-size:9px;line-height:1.35;color:#0c1831;min-width:0}.chips span{grid-column:1/-1}.chips b{font-size:11.5px}.chips small{font-size:8.5px;color:#334155}' +
    '.fl{list-style:none}.fl li{display:grid;grid-template-columns:20px minmax(0,1fr);gap:8px;padding:4.5px 0;border-bottom:.75px solid #e4eaf5}.fl li:last-child{border-bottom:0}.fl i{font-style:normal;display:block;width:20px;height:17px;border-radius:9px;text-align:center;font-size:9.5px;font-weight:750;line-height:17px;background:#e5f3ea;color:#0b6b35}.fl .on i{background:#fdeed5;color:#8a4b05}.fl small{display:block;font-size:9px;color:#64748b}' +
    '.cal td,.cal th{text-align:right;padding:4.4px 5px;border-bottom:1.5px solid #fff;border-right:1.5px solid #fff;font-size:9.5px;color:#0c1831}.cal th:first-child{text-align:left}.cal thead th{border-bottom:1px solid #b9c9ea}' +
    /* grids, not CSS columns: Safari lays columns out again for the printed page and throws them off the sheet */
    '.gl{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:0 26px;align-items:start;font-size:9.5px;line-height:1.5;color:#475569}.gl p{margin:0 0 6px}' +
    '.dis{padding:10px 13px;border:.75px solid #d5deee;border-radius:7px;background:#f8fafe;font-size:9.5px;line-height:1.55;color:#475569}.dis p+p{margin-top:6px}' +
    /* the cover */
    '.mast{position:absolute;left:0;top:0;width:100%;height:71mm;background:linear-gradient(118deg,#0a1633 0%,#10307f 58%,#1f62dc 100%);color:#fff;overflow:hidden}' +
    '.mast svg{position:absolute;right:0;bottom:0;width:100%;height:100%;max-width:none}' +
    '.mast .in{position:absolute;left:13mm;right:13mm;top:10mm;bottom:8mm;display:flex;flex-direction:column}' +
    '.mast .tp{display:flex;justify-content:space-between;align-items:flex-start}.mast img{width:22mm;height:auto;display:block}' +
    '.mast .tag{font-size:9.5px;font-weight:650;letter-spacing:.05em;color:#dbe7ff;text-align:right;line-height:1.6}.mast .tag b{color:#fff;font-size:11px;letter-spacing:.02em}' +
    '.mast .ey{margin-top:auto;font-size:10px;font-weight:750;letter-spacing:.16em;text-transform:uppercase;color:#a9c4ff}' +
    '.mast h1{margin:3px 0 12px;font-size:33px;line-height:1.1;font-weight:750;letter-spacing:-.022em;color:#fff}' +
    '.mast .mt{display:grid;grid-template-columns:repeat(4,auto);justify-content:space-between;gap:0 18px;padding-top:9px;border-top:.75px solid rgba(255,255,255,.28)}.mast .mt span{display:block;font-size:8.5px;letter-spacing:.05em;text-transform:uppercase;color:#a9c4ff}.mast .mt b{display:block;margin-top:1px;font-size:12px;color:#fff;font-weight:650}' +
    '.cv{top:79mm}.cv h3{margin-top:17px}.cv .two{margin-top:17px}.cv>h3:first-child,.cv .two h3{margin-top:0}.cv .two h3.rk{margin-top:15px}.bars.y li{grid-template-columns:78px minmax(0,1fr) 86px}.bars.y li>:last-child{display:grid;grid-template-columns:1fr 1fr}.bars.y li>:last-child small{font-size:10.5px;color:#46587a}.cv .toc li{padding:3.8px 0}' +
    '.so{list-style:none}.so li{padding:5.5px 0;border-bottom:.75px solid #e4eaf5;font-size:10.5px;line-height:1.45}.so li:last-child{border-bottom:0}.so s{display:block;text-decoration:none;font-size:8.5px;font-weight:750;letter-spacing:.05em;text-transform:uppercase;color:#1a50d8}' +
    '.tight .blk+.blk>.sec{margin-top:16px}.tight h3{margin-top:10px}.tight .note{margin-top:5px;line-height:1.42}.tight .gl{line-height:1.42}.tight .gl p{margin-bottom:4px}.tight .dis{padding:8px 12px;line-height:1.45}.tight .dis p+p{margin-top:4px}' +   // build()
    '.toc{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0 24px;align-items:start}.toc ol{list-style:none}.toc li{display:flex;align-items:baseline;gap:6px;padding:3px 0;font-size:10.5px;color:#0c1831}.toc i{font-style:normal;font-size:9px;font-weight:750;color:#1a50d8;min-width:13px}.toc u{flex:1;text-decoration:none;border-bottom:1px dotted #a8b6d0;transform:translateY(-2.5px)}.toc a{color:inherit;text-decoration:none}';

  /* v1.3.7 — THE SHEET FITS THE PAPER THE BROWSER REALLY USES. `@page{size:A4;margin:0}` is a request, and only desktop
     Chrome, Edge and Firefox honour all of it. A sheet a few millimetres too tall prints its last line on a page of its own,
     so every second page of the PDF came out blank. Measured, in CSS px a page holds at the sheet's own width:
       - Safari on iPhone and iPad (every browser there is Safari underneath) prints inside its own 14 mm margins, above its
         own address-and-date line: 1,082 px on A4 and 973 px on US Letter for a 794 px wide sheet; the old one was 1,119 px.
         So the sheet drops its own side margins there (the phone's are enough), which also prints the text 14% larger: 695 px
         wide, where a page holds 947 px on A4 and 852 px on Letter.
       - Safari on a Mac keeps the zero margin but not the paper size, and shrinks the page until the sheet's width fits:
         1,122 px on A4, 1,027 px on Letter. Android the same.
     A page cannot ask which paper was picked, so the sheet fits the shorter one. */
  function sheet() {
    var n = W.navigator || {}, ua = String(n.userAgent || '');
    if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && n.maxTouchPoints > 1)) return { h: 824, slim: 1 };
    if (/Android/.test(ua) || (/AppleWebKit/.test(ua) && !/Chrome|Chromium/.test(ua))) return { h: 1016 };
    return {};
  }
  var SLIM = '.doc{width:695.4px}.hd,.ft,.bd{left:0;right:0}.hd{top:0}.ft{bottom:0}.bd{top:10.5mm;bottom:11mm}.mast{height:62mm}.mast .in{left:8mm;right:8mm;top:8mm;bottom:6mm}.mast h1{margin-bottom:9px}.cv{top:68mm}.cv h3,.cv .two{margin-top:13px}.cv .two h3.rk{margin-top:9px}';

  var PAGE = '@page{size:A4 portrait;margin:0}' +
    '#q-report{position:absolute;left:-12000px;top:0;visibility:hidden;width:210mm;pointer-events:none}' +
    '@media print{html.q-print,html.q-print body{margin:0!important;padding:0!important;background:#fff!important;height:auto!important;min-height:0!important;width:auto!important;min-width:0!important;overflow:visible!important;color-scheme:light!important}' +
    'html.q-print body::before,html.q-print body::after,html.q-print::before,html.q-print::after{display:none!important}' +
    'html.q-print body>*:not(#q-report){display:none!important}' +
    'html.q-print #q-report{position:static!important;visibility:visible!important;display:block!important;left:0;width:auto!important}}';

  /* ── reading what is already on the page ──────────────────────────────────────────────────────────── */
  function esc(s) { return h.esc(s); }
  function ok(v) { return h.ok(v); }
  function $(s) { var r = D.getElementById('q-root'); return r ? r.querySelector(s) : null; }
  function $$(s) { var r = D.getElementById('q-root'); return r ? [].slice.call(r.querySelectorAll(s)) : []; }
  function clean(el) {                        // the words of an element: bold and the gain colours kept, controls left out
    if (!el) return '';
    var out = '';
    [].forEach.call(el.childNodes, function (n) {
      if (n.nodeType === 3) { out += esc(n.nodeValue); return; }
      if (n.nodeType !== 1) return;
      var c = n.classList;
      if (n.tagName === 'BUTTON' && c.contains('q-i')) return;
      if (c.contains('q-nar') || c.contains('q-tipbox')) return;
      if (c.contains('q-seps')) { out += [].map.call(n.children, clean).join(' · '); return; }
      var t = clean(n), k = c.contains('q-pos') ? 'pos' : c.contains('q-neg') ? 'neg' : '';
      out += n.tagName === 'B' ? '<b' + (k ? ' class="' + k + '"' : '') + '>' + t + '</b>' : k ? '<span class="' + k + '">' + t + '</span>' : c.contains('q-nw') ? '<span class="nw">' + t + '</span>' : t;
    });
    return out.replace(/\s+/g, ' ').replace(/ :/g, ':').replace(/ (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g, '\u00a0$1').trim();
  }
  function str(x) { var e = D.createElement('div'); e.innerHTML = x; return clean(e); }      // v1.4.9: the same for a string
  function reading(id) { var c = D.getElementById(id), el = c && [].filter.call(c.children, function (x) { return x.classList.contains('q-read'); })[0]; return clean(el); }
  function stampOf(id) { return clean($('#' + id + ' .q-stamp')); }
  function tilesOf(sel) {
    return $$(sel + ' .q-tiles .q-tile').map(function (t) {
      var v = t.querySelector('.q-tv');
      return { k: clean(t.querySelector('.q-tk')), v: v.classList.contains('q-flows') ? [].map.call(v.children, clean).join('<br>') : clean(v), s: clean(t.querySelector('.q-ts')), c: v.classList.contains('q-neg') ? 'neg' : v.classList.contains('q-pos') ? 'pos' : '', sm: v.classList.contains('q-tvs') };
    });
  }

  /* ── pieces ───────────────────────────────────────────────────────────────────────────────────────── */
  function tiles(T) { return T.length ? '<div class="tiles">' + T.map(function (t) { return '<div class="t"><s>' + t.k + '</s><strong class="' + (t.c || '') + (t.sm ? ' sm' : '') + '">' + t.v + '</strong><em>' + (t.s || '') + '</em></div>'; }).join('') + '</div>' : ''; }
  function read(x) { return x ? '<p class="read">' + x + '</p>' : ''; }
  function note(x) { return x ? '<p class="note">' + x + '</p>' : ''; }
  function h3(t, s) { return '<h3>' + t + (s ? ' <small>' + s + '</small>' : '') + '</h3>'; }
  function two(a, b, k) { return '<div class="two' + (k ? ' ' + k : '') + '"><div class="col">' + a + '</div><div class="col">' + b + '</div></div>'; }
  function facts(L) { return '<ul class="f">' + L.filter(Boolean).map(function (x) { return '<li><span>' + x[0] + '</span><b class="' + (x[2] || '') + '">' + x[1] + '</b></li>'; }).join('') + '</ul>'; }
  function bar(v, mx, col) { return '<span class="b"><u style="width:' + (ok(v) && mx > 0 ? Math.max(0, Math.min(100, Math.abs(v) / mx * 100)) : 0).toFixed(1) + '%' + (col ? ';background:' + col : '') + '"></u></span>'; }
  function dbar(v, mx, sign) {
    if (!ok(v)) return '<span class="d"></span>';
    var w = Math.min(50, Math.abs(v) / mx * 50).toFixed(1), c = sign ? (v < 0 ? 'r' : 'g') : (v < 0 ? 'm' : '');
    return '<span class="d"><u class="' + c + '" style="' + (v < 0 ? 'right' : 'left') + ':50%;width:' + w + '%"></u></span>';
  }
  function sgn(v) { return ok(v) && Math.abs(v) >= 0.00005 ? (v < 0 ? 'neg' : 'pos') : ''; }
  function col(v, t) { return '<span class="' + sgn(v) + '">' + t + '</span>'; }
  function s2p(v) { return Math.abs(v) < 0.00005 ? '0.00%' : h.spc(v, 2); }
  /* a table: cols [[header, number?, width]], rows of cells; {c, cls} for a whole row */
  function tbl(cols, rows, o) { return { t: 1, cols: cols, rows: rows, o: o || {} }; }
  function tHtml(T, from, to, more) {
    var head = '<thead><tr>' + T.cols.map(function (c, i) { return '<th' + (c[1] ? ' class="n' + (c[3] ? ' ' + c[3] : '') + '"' : '') + (c[2] ? ' style="width:' + c[2] + '"' : '') + '>' + c[0] + (more && !i ? ' <small>continued</small>' : '') + '</th>'; }).join('') + '</tr></thead>';
    return '<table class="' + (T.o.cls || '') + '">' + (T.o.nohead ? '' : head) + '<tbody>' + T.rows.slice(from, to).map(function (r) {
      var c = r.c || r;
      if (r.span) return '<tr class="grp"><th colspan="' + T.cols.length + '">' + r.span + '</th></tr>';
      return '<tr' + (r.cls ? ' class="' + r.cls + '"' : '') + '>' + c.map(function (v, i) { var tg = i ? 'td' : 'th'; return '<' + tg + (T.cols[i][1] ? ' class="n' + (T.cols[i][3] ? ' ' + T.cols[i][3] : '') + '"' : '') + '>' + v + '</' + tg + '>'; }).join('') + '</tr>';
    }).join('') + '</tbody></table>';
  }
  function T(cols, rows, o) { return tHtml(tbl(cols, rows, o), 0, rows.length); }

  /* ── charts: vectors, with their axes ─────────────────────────────────────────────────────────────── */
  function nice(lo, hi, n) {                  // round ticks that cover lo..hi
    var sp = (hi - lo) || 1, st = Math.pow(10, Math.floor(Math.log(sp / n) / Math.LN10)), e = sp / n / st; st *= e > 5 ? 10 : e > 2.2 ? 5 : e > 1.1 ? 2 : 1;
    var a = Math.floor(lo / st + 1e-9) * st, z = Math.ceil(hi / st - 1e-9) * st, t = []; for (var v = a; v <= z + st / 2; v += st) t.push(Math.abs(v) < st / 1e6 ? 0 : v); return t;
  }
  function monthTicks(ses) {                  // [index, label]: the first session of each month
    var out = [], M3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    ses.forEach(function (d, i) { if (i && d.slice(5, 7) !== ses[i - 1].slice(5, 7)) out.push([i, M3[+d.slice(5, 7) - 1] + (d.slice(5, 7) === '01' || !out.length ? ' ’' + d.slice(2, 4) : '')]); });
    return out;
  }
  /* series: [{v, c, w, fill, dash}]; ticks: [[index, label]] */
  function chart(w, ht, S, o) {
    o = o || {}; var all = []; S.forEach(function (s) { s.v.forEach(function (x) { if (ok(x)) all.push(x); }); }); if (all.length < 2) return '';
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all); if (o.zero) { lo = Math.min(lo, 0); hi = Math.max(hi, 0); }
    var yt = nice(lo, hi, o.ny || 3); lo = yt[0]; hi = yt[yt.length - 1];
    var L = 34, B = 15, Tp = 5, R = 4, pw = w - L - R, ph = ht - B - Tp, n = S[0].v.length;
    var X = function (i) { return L + i / (n - 1) * pw; }, Y = function (v) { return Tp + (hi - v) / ((hi - lo) || 1) * ph; }, g = '';
    yt.forEach(function (v) { g += '<line x1="' + L + '" x2="' + (w - R) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="' + (v === 0 && o.zero ? '#94a3b8' : '#e4eaf5') + '" stroke-width=".75"/><text x="' + (L - 5) + '" y="' + (Y(v) + 3).toFixed(1) + '" text-anchor="end">' + o.y(v) + '</text>'; });
    var lastX = -99; (o.ticks || []).forEach(function (t) { var x = X(t[0]); if (x - lastX < 34 || x > w - 12) return; lastX = x; g += '<line x1="' + x.toFixed(1) + '" x2="' + x.toFixed(1) + '" y1="' + (Tp + ph) + '" y2="' + (Tp + ph + 3) + '" stroke="#94a3b8" stroke-width=".75"/><text x="' + x.toFixed(1) + '" y="' + (ht - 3) + '" text-anchor="middle">' + t[1] + '</text>'; });
    S.forEach(function (s) {
      var p = []; s.v.forEach(function (v, i) { if (ok(v)) p.push(X(i).toFixed(1) + ' ' + Y(v).toFixed(1)); });
      if (s.fill) g += '<path d="M' + p[0].split(' ')[0] + ' ' + Y(0).toFixed(1) + 'L' + p.join('L') + 'L' + p[p.length - 1].split(' ')[0] + ' ' + Y(0).toFixed(1) + 'Z" fill="' + s.fill + '"/>';
      g += '<path d="M' + p.join('L') + '" fill="none" stroke="' + s.c + '" stroke-width="' + (s.w || 1.4) + '" stroke-linejoin="round"' + (s.dash ? ' stroke-dasharray="' + s.dash + '"' : '') + '/>';
    });
    return '<svg width="' + w + '" height="' + ht + '" viewBox="0 0 ' + w + ' ' + ht + '">' + g + '</svg>';
  }
  function key(L) { return '<p class="lg">' + L.map(function (x) { return '<span><i class="' + (x[2] || 'ln') + '" style="background:' + x[1] + '"></i>' + x[0] + '</span>'; }).join('') + '</p>'; }
  function p0(v) { return (v < 0 ? '−' : '') + Math.abs(v * 100).toFixed(0) + '%'; }
  var FULL = 695, HALF = 334, BLUE = '#1a50d8', GREY = '#94a3b8', RED = '#b42318';

  /* ── the sections ─────────────────────────────────────────────────────────────────────────────────── */
  function nm(x, bare) { return esc(x.n) + (bare || x.n.replace(/[^a-z0-9]/gi, '').toUpperCase() === String(x.t).replace(/[^A-Z0-9]/g, '') ? '' : ' <small>' + esc(x.t) + '</small>'); }   // no 'CESC CESC'
  function rng(v) { return h.spc(v); }
  function sShort() { return esc(h.shortB(m)); }
  function amt() { return m.amt; }

  function secWatch() {
    var B = [], id = m.b === 'ma' ? 'q2-cal' : 'q2-mon', F = m.names.filter(function (x) { return x._flags && x._flags.length; }).sort(function (a, z) { return z._flags[0][0] - a._flags[0][0] || z.w - a.w; });
    var E = r2 ? r2.events(m).filter(function (e) { return r2.daysTo(e.d) <= r2.days; }) : [];
    if (m.b !== 'ma' && r2) {
      B.push({ h: read(reading('q2-mon')), keep: !!F.length });
      if (F.length) B.push(tbl([['Holding', 0, '31%'], ['Weight', 1, '9%'], ['What to know']], F.map(function (x) { return [nm(x, 1), h.pc(x.w), x._flags.map(function (f) { return '<span class="pill p' + f[0] + '">' + esc(f[1]) + '</span>'; }).join('')]; }), { foot: note('Checked every trading day: results and ex-dates, exchange surveillance, lower circuits, promoter pledges and selling, bulk and block deals, delivery, and your size against a day’s trading. Red needs a look, amber is worth knowing, blue is context. None of it is a reason to trade off the list.') }));
    }
    if (E.length) {
      var C = { stk: 'p1', 'in': 'p2', gl: 'pv', mfc: 'pg1' }, cut = E.slice(0, 32), half = Math.ceil(cut.length / 2);
      var ev = function (e) { return '<tr><th class="nw" style="width:48px">' + h.day(e.d) + '</th><td><span class="pill ' + (C[e.g] || 'p1') + '">' + esc(r2.tag[e.k] || 'Event') + '</span>' + esc(e.s.replace(/^Results expected around now: /, '')) + (e.k === 'guess' ? ' <small>from past dates</small>' : '') + '</td></tr>'; };
      B.push({ h: (id === 'q2-cal' ? '' : h3('Dates ahead', 'the next ' + r2.days + ' days')) + two('<table class="dense"><tbody>' + cut.slice(0, half).map(ev).join('') + '</tbody></table>', '<table class="dense"><tbody>' + cut.slice(half).map(ev).join('') + '</tbody></table>') +
        note((E.length > cut.length ? 'The first ' + cut.length + ' of ' + E.length + ' dates; the rest are in the Calendar on your dashboard. ' : '') + (m.b === 'ma' ? '' : 'Company dates are for this month’s list only, up to the next list. ') + 'Market dates are from each publisher’s own schedule.') });
    }
    return { t: m.b === 'ma' ? 'Dates ahead' : 'What to watch', s: stampOf(id), b: B };
  }

  /* v1.3.7 — MultiAsset's first section: where the money is and where the risk is, by asset class */
  function secMix() {
    var o = m.mix; if (m.b !== 'ma' || !o || !o.rows.length) return null;
    var R = o.rows, tgt = ok(o.drift), sw = function (g) { return '<span class="ac"><i class="a-' + g.id + '"></i></span>'; };
    var strip = function (k, lab) {
      var sum = R.reduce(function (a, g) { return a + Math.max(0, g[k]); }, 0) || 1;
      return '<div class="row"><span>' + lab + '</span><div class="st g" style="height:23px">' + R.map(function (g) { var v = Math.max(0, g[k]) / sum; return v < 0.004 ? '' : '<span class="a-' + g.id + '" style="flex:' + (v * 100).toFixed(2) + ' 1 0">' + (v >= 0.05 ? h.pc(g[k], 0) : '') + '</span>'; }).join('') + '</div></div>';
    };
    var cols = [['Asset class', 0, '29%'], ['Weight', 1]].concat(tgt ? [['This month’s list', 1]] : [], [['Value', 1], ['Share of risk', 1], ['Volatility', 1], ['12 months', 1], ['Corr. to the Nifty 50', 1, '13%']]);
    var rows = R.map(function (g) {
      return [sw(g) + esc(g.k) + (g.holds && g.holds.toLowerCase() !== g.k.toLowerCase() ? '<small class="l" style="margin-left:14px">' + esc(g.holds) + '</small>' : ''), '<b>' + h.pc(g.w) + '</b>'].concat(tgt ? [h.pc(g.tgt)] : [], [h.inr(g.val), '<b>' + h.pc(g.rs) + '</b>', h.pc(g.vol), col(g.y1, h.spc(g.y1)), h.f1(g.rho, 2)]); });
    rows.push({ cls: 'tot', c: ['Together', '100%'].concat(tgt ? ['100%'] : [], [h.inr(m.value), '100%', h.pc(m.vol), h.spc(m.ret), h.f1(h.corr(m.rp, m.rb), 2)]) });
    return { t: 'Asset mix and exposure', s: stampOf('q-mix'), b: [{ h: read(reading('q-mix')), keep: 1 }, { h: tiles(tilesOf('#q-mix')) },
      { h: h3('Where the money is, and where the risk is') + strip('w', 'Money') + strip('rs', 'Risk') + '<p class="lg">' + R.map(function (g) { return '<span><i class="a-' + g.id + '"></i>' + esc(g.k) + '</span>'; }).join('') + '</p>' },
      { h: h3('Class by class') + T(cols, rows) }, { h: h3('What it means') + '<ul class="f p">' + h.mixFacts(m).map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' + note(clean($('#q-mix > .q-note'))) }] };
  }

  function secRisk() {
    var a = amt(), B = [], tk = monthTicks(m.ses);
    var vm = Math.max.apply(null, m.win.map(function (w) { return Math.max(w.p || 0, w.b || 0); }));
    B.push({ h: read(reading('q-risk')), keep: 1 });
    B.push({ h: two(h3('Volatility by window', 'a year') + T([['Window'], ['Portfolio', 1], ['', 0, '26%'], ['Index', 1]], m.win.map(function (w) {
        return [w.k === 252 ? '1 year' : w.k === 126 ? '6 months' : w.k + ' sessions', '<b>' + h.pc(w.p) + '</b>', bar(w.p, vm) + '<span style="display:block;height:2px"></span>' + bar(w.b, vm, GREY), h.pc(w.b)]; })),
      h3('How the days fall') + facts([['Worst day, week, month', h.pc(m.worstDay) + ', ' + h.pc(m.worstWeek) + ', ' + h.pc(m.worstMonth), 'neg'], ['Downside deviation, a year', h.pc(m.ddev)], ['Skew, excess kurtosis', h.f1(m.skew, 2) + ', ' + h.f1(m.kurt, 2)]]) + note(h.shape(m).replace(/^./, function (c) { return c.toUpperCase(); }) + '.')) });
    B.push({ h: two(h3('Below the previous high', 'today’s holdings, past year') + chart(HALF, 122, [{ v: h.under(m.Vb), c: GREY, w: 1.1 }, { v: h.under(m.V), c: RED, fill: 'rgba(180,35,24,.1)' }], { y: p0, ticks: tk, zero: 1 }) + key([['Portfolio', RED], ['The ' + sShort(), GREY]]),
      h3('Beta over rolling 60 sessions') + chart(HALF, 122, [{ v: m.roll, c: BLUE }], { y: function (v) { return v.toFixed(1).replace('-', '−'); }, ticks: monthTicks(m.ses.slice(m.ses.length - m.roll.length)) })) });
    var tk6 = monthTicks(m.ses.slice(m.ses.length - m.vroll.length)), who = function (d) { return d.by.map(function (o) { return esc(h.shortN(o.n)) + ' ' + h.pc(o.r); }).join(' · '); };      // v1.4.9
    B.push({ h: two(h3('Volatility over rolling 60 sessions', 'a year') + chart(HALF, 122, [{ v: m.vrollB, c: GREY, w: 1.1 }, { v: m.vroll, c: BLUE }], { y: p0, ticks: tk6 }) + key([['Portfolio', BLUE], ['The ' + sShort(), GREY]]),
      h3('Average correlation between two ' + (m.b === 'ma' ? 'funds' : 'holdings'), '60 sessions') + chart(HALF, 122, [{ v: m.croll, c: BLUE }], { y: function (v) { return v.toFixed(1).replace('-', '−'); }, ticks: tk6 })) + note(h.yearNote(m)) });
    B.push({ h: two(h3('The deepest falls') + T([['Peak'], ['Low'], ['Back'], ['Depth', 1], ['Sessions to the low', 1, '22%']], m.dds.map(function (x) { return [h.dayP(m.ses[x.pk], m.asof), h.dayP(m.ses[x.tr], m.asof), x.rec != null ? h.dayP(m.ses[x.rec], m.asof) : 'not yet', col(x.d, h.pc(x.d)), String(x.tr - x.pk)]; })),
      h3('Moving with the market') + facts([['Beta to the ' + sShort() + ', daily over the year', h.f1(m.beta, 2)], ok(m.beta60) ? ['Beta to the Nifty 50, monthly over 60 months', h.f1(m.beta60, 2)] : null, ['On the index’s up days, and down days', h.f1(m.upBeta, 2) + ' and ' + h.f1(m.dnBeta, 2)], ok(m.active) ? ['Active share', h.pc(m.active, 0)] : null])) });
    B.push({ h: h3('The five worst days', 'on ' + h.lakh(a)) + T([['Day', 0, '15%'], ['Portfolio', 1, '11%'], ['In rupees', 1, '13%'], ['Index', 1, '10%'], ['Took the most off']], h.worstDays(m, 5).map(function (d) { return [h.dayP(d.day, m.asof), '<b class="neg">' + h.pc(d.r) + '</b>', col(d.r, h.inr(d.r * a)), h.pc(d.b), who(d)]; }), { cls: 'dense' }) + note(h.worstNote(m)) });
    B.push({ h: h3('Value at risk and expected shortfall', 'on ' + h.lakh(a)) + T([['Level'], ['1 day, history', 1], ['In rupees', 1], ['Normal', 1], ['Cornish–Fisher', 1], ['1 month', 1], ['In rupees', 1], ['Shortfall', 1], ['In rupees', 1]], m.vars.map(function (v) {
        return [Math.round(v.p * 100) + '%', '<b>' + h.pc(v.hist) + '</b>', h.inr(v.hist * a), h.pc(v.norm), h.pc(v.cf), '<b>' + h.pc(v.histM) + '</b>', h.inr(v.histM * a), '<b>' + h.pc(v.es) + '</b>', h.inr(v.es * a)]; })) +
      note(h.oosNote(m)) + note(h.lossNote(m)) + note(h.replayNote(m)) });
    return { t: 'Risk', s: stampOf('q-risk'), b: B };
  }

  function secDrivers() {
    var B = [], rs = m.names.slice().sort(function (a, z) { return z.rs - a.rs; }), mx = Math.max(rs[0].rs, rs[0].w, 0.01);
    var ind = Object.keys(m.indRisk).map(function (k) { return [k, m.indRisk[k]]; }).sort(function (a, z) { return z[1] - a[1]; }), iw = weights();
    B.push({ h: read(h.carries(m)), keep: 1 });
    B.push({ h: two(h3('By holding', 'share of risk / weight') + '<ul class="bars x">' + rs.map(function (x) { return '<li><span>' + esc(x.n) + '</span>' + bar(x.rs, mx) + '<span>' + h.pc(x.rs) + ' <small>/ ' + h.pc(x.w) + '</small></span></li>'; }).join('') + '</ul>',
      h3('By industry', 'share of risk / weight') + '<ul class="bars x">' + ind.map(function (p) { return '<li><span>' + esc(p[0]) + '</span>' + bar(p[1], ind[0][1]) + '<span>' + h.pc(p[1]) + ' <small>/ ' + h.pc(iw[p[0]]) + '</small></span></li>'; }).join('') + '</ul>') });
    return { t: 'Who carries the risk', s: 'Share of the portfolio’s variance · ' + (m.ses.length - 1) + ' sessions', b: B };
  }
  function weights() { var o = {}; m.names.forEach(function (x) { var k = h.indKey(x); o[k] = (o[k] || 0) + x.w; }); return o; }

  function secModel() {
    var bk = r2 && r2.book(m), rm = r2 && r2.rm(); if (!bk || !rm || !bk.d) return null;
    var ps = r2.parts(bk), mx = Math.max.apply(null, ps.map(function (p) { return Math.abs(p[1]); }).concat([0.01]));      // v1.4.4: the tilts themselves are in the next section, once
    var rows = bk.rows.slice().sort(function (a, z) { return z.ctr - a.ctr; }), more = rows.splice(Math.max(8, ps.length)), cm = rows[0].ctr;
    var cal = $$('#q2-rm > .q-note').map(clean).pop() || '';
    return { t: 'Risk model', s: stampOf('q2-rm'), b: [
      { h: read(reading('q2-rm')), keep: 1 }, { h: tiles(tilesOf('#q2-rm')) },
      { h: two(h3('Where the risk against the index comes from') + '<ul class="bars x">' + ps.map(function (p) { return '<li><span>' + esc(p[0]) + '</span>' + bar(p[1], mx, p[1] < 0 ? '#b42318' : '') + '<span>' + r2.share(p[1]) + '</span></li>'; }).join('') + '</ul>' + note(r2.partsNote),
        h3('Where the forecast risk comes from', 'share / weight') + '<ul class="bars x">' + rows.map(function (r) { return '<li><span>' + esc(r.x.n) + '</span>' + bar(r.ctr, cm) + '<span>' + h.pc(r.ctr, 1) + ' <small>/ ' + h.pc(r.w) + '</small></span></li>'; }).join('') + '</ul>' + (more.length ? note(r2.others(more)) : '')) },
      { h: note(cal) }] };
  }

  function secFactors() {
    var B = [], st = (m.d.mkt && m.d.mkt.styles) || [], TL = m.tilts || [], TR = h.trendRows(m);
    var lens = h.LENS.map(function (l) { var s = 0, w = 0; m.names.forEach(function (x) { var v = x.co && x.co[l[0]]; if (ok(v)) { s += x.w * v; w += x.w; } }); return [l[1], w > 0.4 ? s / w : NaN, l[2]]; });
    B.push({ h: read(reading('q-factors')), keep: 1 });
    var left = h3('Style tilts, against the index', '±3 standard deviations') + '<ul class="bars x">' + TL.map(function (t) { return '<li><span>' + esc(t.name) + '</span>' + dbar(t.z, 3) + '<span>' + h.sg2(t.z) + ' <small>' + h.word(t.z) + '</small></span></li>'; }).join('') + '</ul>' + note(esc(h.tiltNote(m))) ;
    var right = h3('Integrity Score lenses', '0 to 100, by weight') + '<ul class="bars">' + lens.map(function (l) { return '<li><span>' + l[0] + '</span>' + bar(l[1], 100, l[2]) + '<span>' + h.f1(l[1], 0) + '</span></li>'; }).join('') + '</ul>' +
      (st.length ? h3('Style indices') + T([['Index'], ['A month', 1], ['This rebalance', 1]], st.map(function (x) { return [esc(x.name), col(x.m1, h.spc(x.m1 / 100)), col(x.cyc, h.spc(x.cyc / 100))]; }), { cls: 'dense' }) : '') +
      (TR.length ? h3('Trend of the holdings') + '<ul class="bars z">' + TR.map(function (r) { return '<li><span>' + r[0] + '</span>' + bar(r[1] / r[2], 1) + '<span>' + r[1] + ' of ' + r[2] + (ok(r[3]) ? ' <small>NSE ' + h.pc(r[3] / 100, 0) + '</small>' : '') + '</span></li>'; }).join('') + '</ul>' + note(h.trendNote(m)) : '');
    B.push({ h: two(left, right) });
    if (m.reg) {
      var sp = m.split, seg = sp ? [['The market', sp.mkt, 'c0'], [sp.size ? 'Styles and size' : 'Styles', sp.styles, 'c1'], ['The companies themselves', sp.spec, 'c2']] : [], sum = seg.reduce(function (a, s) { return a + Math.max(0, s[1]); }, 0) || 1;
      B.push({ h: two(h3('Style, from the daily returns') + T([['Driver'], ['Loading', 1], ['± 95%', 1]], m.reg.names.map(function (n, i) { return [esc(n), '<b>' + h.f1(m.reg.b[i], 2) + '</b>', h.f1(1.96 * m.reg.se[i], 2)]; }), { cls: 'dense' }),
        sp ? h3('What explained the daily moves') + '<div class="st">' + seg.map(function (s) { return s[1] > 0.004 ? '<span class="' + s[2] + '" style="width:' + (Math.max(0, s[1]) / sum * 100).toFixed(1) + '%">' + (s[1] >= 0.1 ? h.pc(s[1], 0) : '') + '</span>' : ''; }).join('') + '</div><p class="lg">' + seg.map(function (s) { return '<span><i class="' + s[2] + '"></i>' + s[0] + ' <b>' + h.pc(s[1], 0) + '</b></span>'; }).join('') + '</p>' + note('Styles count what they explain on top of the market. They are NSE’s four style indices, each less the Nifty 100.') : '') });
    }
    return { t: 'Factors and style', s: stampOf('q-factors'), b: B };
  }

  function secAttr() {
    var a = m.attr; if (m.demo || !a) return null;
    var rows = a.rows.map(function (r) { return { k: r.k, wp: r.wp, wb: r.wb, a: r.alloc, s: r.sel, i: r.inter, t: r.alloc + r.sel + r.inter }; }).sort(function (p, z) { return z.t - p.t; }), tot = a.tot;
    var mx = Math.max.apply(null, rows.map(function (r) { return Math.abs(r.t); }).concat([0.0001])), shown = rows.reduce(function (s, r) { return s + r.t; }, 0), rest = tot.a + tot.s + tot.i - shown;
    var R = rows.map(function (r) { return [esc(r.k), h.pc(r.wp), h.pc(r.wb), col(r.a, s2p(r.a)), col(r.s, s2p(r.s)), col(r.i, s2p(r.i)), dbar(r.t, mx, 1), '<b class="' + sgn(r.t) + '">' + s2p(r.t) + '</b>']; });
    if (Math.abs(rest) >= 0.00005) R.push(['Others, each under 2%', '', '', '', '', '', dbar(rest, mx, 1), '<b class="' + sgn(rest) + '">' + s2p(rest) + '</b>']);
    if (Math.abs(a.gap || 0) >= 0.00005) R.push(['Index estimate, less its actual return', '', '', '', '', '', dbar(a.gap, mx, 1), '<b class="' + sgn(a.gap) + '">' + s2p(a.gap) + '</b>']);
    R.push({ cls: 'tot', c: ['Against the index', '', '', s2p(tot.a), s2p(tot.s), s2p(tot.i), '', s2p(a.Rp - a.Rb)] });
    var by = m.names.filter(function (x) { return ok(x.contrib); }).sort(function (p, z) { return z.contrib - p.contrib; }), cm = Math.max.apply(null, by.map(function (x) { return Math.abs(x.contrib); }).concat([0.0001])), hf = Math.ceil(by.length / 2);
    var li = function (x) { return '<li><span>' + esc(x.n) + '</span>' + dbar(x.contrib, cm, 1) + '<span class="' + sgn(x.contrib) + '">' + s2p(x.contrib) + '</span></li>'; };
    return { t: 'Attribution', s: stampOf('q-attr'), b: [{ h: tiles(tilesOf('#q-attr')), keep: 1 }, { h: h3('By industry, against the index'), keep: 1 },
      tbl([['Industry', 0, '25%'], ['Weight', 1], ['Index', 1], ['Allocation', 1], ['Selection', 1], ['Interaction', 1], ['', 0, '15%'], ['Effect', 1]], R, { foot: note((m.src === 'model' ? 'The list ' : 'Yours ') + h.spc(a.Rp) + ' against the index’s ' + h.spc(a.Rb) + ' (' + esc(m.bname) + ', which counts dividends), from the close of ' + h.dayY(a.from) + ' to the close of ' + h.dayY(a.to) + '. Before costs and tax.' + (Math.abs(a.gap || 0) >= 0.00005 ? ' The index’s industries, at today’s weights, add up to ' + h.spc(a.Rb + a.gap) + ', so the split by industry is an estimate.' : '')) }),
      { h: h3('By stock', 'contribution to the return') + two('<ul class="bars">' + by.slice(0, hf).map(li).join('') + '</ul>', '<ul class="bars">' + by.slice(hf).map(li).join('') + '</ul>') + (h.hitFacts(m).length ? '<ul class="f p" style="margin-top:6px">' + h.hitFacts(m).map(function (x) { return '<li>' + str(x) + '</li>'; }).join('') + '</ul>' : '') }] };
  }

  function secHold() {
    var B = [], d = m.demo, F = h.fmt, c = h.cell, has = function (k) { return m.names.some(function (x) { return ok(c(x, k)); }); }, tot = m.names.reduce(function (a, x) { return a + x.val; }, 0);
    if (m.b === 'ma') {
      var gain = m.src === 'held' && has('gp');
      B.push({ h: h3('Position').replace('<h3', '<h3 style="margin-top:0"'), keep: 1 });
      B.push(tbl([['Fund', 0, '30%'], ['Class'], ['Weight', 1], ['Value', 1], ['Units', 1], [m.src === 'held' ? 'Average cost' : 'List price', 1]].concat(gain ? [['Gain', 1], ['Gain %', 1]] : []), m.names.map(function (x) {
        return [nm(x), '<span class="nw">' + esc(x.cls || '') + '</span>', '<b>' + h.pc(x.w) + '</b>', h.inr(x.val), F(x.q, 'int'), F(x.p, 'px')].concat(gain ? [col(x.ga, h.inr(x.ga)), col(x.gp, h.spc(x.gp))] : []); })
        .concat([{ cls: 'tot', c: ['All ' + m.names.length + ' funds', '', '100%', h.inr(tot), '', ''].concat(gain ? [(function (G) { return col(G, h.inr(G)); })(m.names.reduce(function (q, x) { return q + (ok(x.ga) ? x.ga : 0); }, 0)), ''] : []) }]), { cls: 'dense' }));
      B.push({ h: h3('Risk'), keep: 1 });
      B.push(tbl([['Fund', 0, '30%'], ['Risk share', 1], ['Volatility, 120 sessions', 1], ['Max drawdown', 1], ['12 months', 1], ['Corr. to the Nifty 50', 1], ['Corr. to the rest', 1]], m.names.map(function (x) {
        return [nm(x), '<b>' + h.pc(x.rs) + '</b>', h.pc(x.v120), h.pc(x.mdd), col(x.r12, h.spc(x.r12)), h.f1(x.rhoB, 2), h.f1(x.rhoRest, 2)]; }), { cls: 'dense', foot: note('Risk is from official closes to ' + h.dayY(m.asof) + (m.liveN ? '; values are ' + h.pricesOf('at the prices when this was made') : '') + '.') }));
      return { t: 'The funds', s: stampOf('q-hold'), b: B };
    }
    var P = [['w', 'Weight', 'pc', 1], ['val', 'Value', 'inr'], ['q', 'Shares', 'int'], ['p', m.src === 'held' ? 'Average cost' : 'List price', 'px']].concat(m.src !== 'held' ? [] : [['ga', 'Gain', 'inr', 0, 1], ['gp', 'Gain %', 'spc'], ['held', 'Days held', 'int']], [['b60', 'Beta', 'f2'], ['v120', 'Volatility', 'pc'], ['rs', 'Risk share', 'pc']]);
    var V = [['r1', '1 month', 'spc'], ['r3', '3 months', 'spc'], ['r12', '12 months', 'spc'], ['v50', 'vs 50-day', 'spc'], ['fh6', 'From 6-m high', 'spc'], ['pe_ratio', 'P/E', 'f1'], ['pe_forward', 'Forward P/E', 'f1'], ['pb_ratio', 'P/B', 'f2'], ['ev_ebitda', 'EV/EBITDA', 'f1']];
    var Z = [['roe', 'ROE', 'pp'], ['roce', 'ROCE', 'pp'], ['net_margin', 'Net margin', 'pp'], ['debt_to_equity', 'Debt to equity', 'pp'], ['revenue_growth', 'Revenue growth', 'pp'], ['earnings_growth', 'Earnings growth', 'pp'], ['promoter_holding', 'Promoters', 'pp'], ['institutional_holding', 'Institutions', 'pp'], ['_overall', 'Integrity Score', 'f0', 1]];
    var mk = function (L, last) { L = L.filter(function (q) { return has(q[0]); }); return tbl([['Holding', 0, '23%']].concat(L.map(function (q) { return [q[1], 1]; })), m.names.map(function (x) {
      return [nm(x, !last)].concat(L.map(function (q) { var v = c(x, q[0]), t = F(v, q[2]).replace('q-pos', 'pos').replace('q-neg', 'neg'); return q[3] ? '<b>' + t + '</b>' : q[4] ? col(v, t) : t; })); }).concat(last ? [last(L)] : []), { cls: 'dense' }); };
    var gT = m.names.reduce(function (a, x) { return a + (ok(x.ga) ? x.ga : 0); }, 0);
    B.push({ h: h3('Position and risk').replace('<h3', '<h3 style="margin-top:0"'), keep: 1 });
    B.push(mk(P, function (L) { return { cls: 'tot', c: ['All ' + m.names.length + ' holdings'].concat(L.map(function (q) { return q[0] === 'w' || q[0] === 'rs' ? '100%' : q[0] === 'val' ? h.inr(tot) : q[0] === 'ga' ? col(gT, h.inr(gT)) : ''; })) }; }));
    B.push({ h: h3('Trend and valuation'), keep: 1 }); B.push(mk(V));
    B.push({ h: h3('Quality, growth and ownership'), keep: 1 }); B.push(mk(Z)); B[B.length - 1].o.foot = note('Risk and trend are from official closes to ' + h.dayY(m.asof) + (m.liveN ? '; values are ' + h.pricesOf('at the prices when this was made') : '') + '. Company figures are the latest filings (promoters: the last NSE shareholding filing). Beta is to the Nifty 50, monthly over 60 months. “—”: not reported, or not meaningful for a company that lends or insures.');
    return { t: 'Holdings', s: stampOf('q-hold'), b: B };
  }

  function heat() {
    var n = m.names.length, o = m.cl.order, lab = 76, sz = Math.max(12, Math.min(26, Math.floor((382 - lab) / n))), g = '', w = lab + n * sz;
    o.forEach(function (i, a) {
      var tk = esc(m.names[i].t.slice(0, 12)) + (m.names[i].shortHist ? '*' : '');
      g += '<text x="' + (lab - 5) + '" y="' + (lab + a * sz + sz / 2 + 2.8) + '" text-anchor="end" style="font-size:8px;fill:#1e3a5f">' + tk + '</text><text transform="translate(' + (lab + a * sz + sz / 2 + 2.8) + ' ' + (lab - 5) + ') rotate(-90)" style="font-size:8px;fill:#1e3a5f">' + tk + '</text>';
      o.forEach(function (j, b) {
        var r = m.Rs[i][j], t = Math.min(1, Math.abs(r)), quiet = !ok(r) || (i !== j && Math.abs(r) < m.sig);
        g += '<rect x="' + (lab + b * sz) + '" y="' + (lab + a * sz) + '" width="' + (sz - 1) + '" height="' + (sz - 1) + '" rx="1.5" fill="' + (quiet ? '#eef1f6' : r >= 0 ? BLUE : '#d97706') + '"' + (quiet ? '' : ' fill-opacity="' + (i === j ? 1 : 0.12 + 0.8 * t).toFixed(2) + '"') + '/>';
        if (sz >= 19 && i !== j && ok(r)) g += '<text x="' + (lab + b * sz + (sz - 1) / 2) + '" y="' + (lab + a * sz + sz / 2 + 2) + '" text-anchor="middle" style="font-size:7px;fill:' + (t > 0.62 ? '#fff' : '#334155') + '">' + (r < 0 ? '−' : '') + Math.abs(r).toFixed(2).replace(/^0/, '') + '</text>';
      });
    });
    return '<svg width="' + w + '" height="' + w + '" viewBox="0 0 ' + w + ' ' + w + '">' + g + '</svg>';
  }
  function secCorr() {
    var n = m.names.length, P = [], i, j, top5 = m.names.slice(0, 5).reduce(function (a, x) { return a + x.w; }, 0);
    for (i = 0; i < n; i++) for (j = i + 1; j < n; j++) if (ok(m.Rs[i][j])) P.push([i, j, m.Rs[i][j]]);
    P.sort(function (a, z) { return z[2] - a[2]; });
    var pr = function (L) { return T([['Pair'], ['', 1, '15%']], L.map(function (p) { return ['<span style="font-weight:400;color:#1e3a5f">' + esc(m.names[p[0]].n) + ' and ' + esc(m.names[p[1]].n) + '</span>', '<b>' + h.f1(p[2], 2) + '</b>']; }), { nohead: 1, cls: 'dense' }); };
    return { t: 'Correlation', s: stampOf('q-corr'), b: [{ h: read(reading('q-corr')), keep: 1 },
      { h: two(heat(), h3('Spread') + facts([['Average correlation of two ' + (m.b === 'ma' ? 'funds' : 'holdings'), h.f1(m.avgCorr, 2)], ['Diversification ratio', h.f1(m.dr, 2)], ['Taken out by spreading', h.pc(1 - m.vol / m.apart, 0)], ['Effective number, by weight', h.f1(m.effN, 1) + ' of ' + n], ['Top 5 weight', h.pc(top5, 0)]]) +
        note('Darker blue: move together. Orange: move apart. Grey: within ±' + h.f1(m.sig, 2) + ', too small to tell from noise. Ordered so ' + (m.b === 'ma' ? 'funds' : 'names') + ' that move together sit together.' + (m.short ? ' * less than a year of closes.' : '')), 'w') },
      { h: two(h3('Most alike') + pr(P.slice(0, 5)), h3('Most different: the diversifiers') + pr(P.slice(-5).reverse())) }] };
  }

  function secLiq() {
    var B = [], cap = r2 && r2.capAt, a = amt(), sz = $$('#q-liq .q-szb').map(function (r) { return [r.querySelector('.q-szl').textContent, [].map.call(r.querySelectorAll('.q-szt > span'), function (s) { return [s.className.replace('q-sz', 'c'), s.style.width, s.textContent]; })]; });
    B.push({ h: read(reading('q-liq')), keep: 1 }); B.push({ h: tiles(tilesOf('#q-liq')) });
    B.push(tbl([['Holding', 0, '34%'], ['Daily traded', 1], ['Yours, of a day', 1], ['Days to exit at 20%', 1], ['At 10%', 1], ['Impact', 1], ['Series']], m.names.map(function (x) {
      return [nm(x, 1), h.cr(x.adv), h.pcTiny(x.posAdv), h.dx(x.exit20), h.dx(x.exit10), h.pcTiny(x.impact), esc(x.series) + (x.series === 'BE' || x.series === 'BZ' ? ' <small>trade-for-trade</small>' : x.series === 'SM' || x.series === 'ST' ? ' <small>SME lots</small>' : '')]; }), { cls: 'dense', gap: 1 }));
    var left = sz.length ? h3('Size, by market value rank') + sz.map(function (r) { return '<div class="row"><span>' + esc(r[0]) + '</span><div class="st">' + r[1].map(function (s) { return '<span class="' + s[0] + '" style="width:' + s[1] + '">' + esc(s[2]) + '</span>'; }).join('') + '</div></div>'; }).join('') + '<p class="lg"><span><i class="c0"></i>Large, top 100</span><span><i class="c1"></i>Mid, 101 to 250</span><span><i class="c2"></i>Small, 251 on</span></p>' : '';
    var right = '';
    if (cap) { var A = [a, 5e6, 1e7, 5e7, 25e7].filter(function (v, i) { return !i || v > a * 1.2; });
      right = h3('If the portfolio were bigger') + T([['Amount'], ['Slowest exit', 1], ['Over a day', 1], ['Cost to move', 1]], A.map(function (v, i) { var z = cap(m, v); return [h.lakh(v) + (i ? '' : ' <small>today</small>'), (z.worst < 0.1 ? 'under 0.1' : h.f1(z.worst, 1)) + ' days', h.pc(z.slow, 0), h.pcTiny(z.imp)]; }), { cls: 'dense' }); }
    B.push({ h: two(left, right) + note('Sold at no more than 20% of each stock’s average daily trading. “Over a day”: the share of the portfolio that needs longer than a day. Impact is the square-root estimate traders use, not a quote.') });
    return { t: 'Liquidity and costs', s: stampOf('q-liq'), b: B };
  }

  function secFund() {
    var F = m.fund, I = m.bstats || {}, U = m.uni || {}, N = m.names.length, f = h.fmt;
    var row = function (l, v, k, kind, how) { var s = [how, v.n < N ? v.n + ' of ' + N : ''].filter(Boolean).join(' · '); return [l + (s ? ' <small>' + s + '</small>' : ''), f(v.v, kind), f(I[k], kind), f(U[k], kind)]; };
    var R = [{ span: 'Valuation' }, row('P/E', F.pe, 'pe', 'f1'), row('Forward P/E', F.pef, 'pef', 'f1'), row('P/B', F.pb, 'pb', 'f2'), row('EV/EBITDA', F.eveb, 'eveb', 'f1'), row('PEG', F.peg, 'peg', 'f2', 'median'),
      { span: 'Yield' }, row('Earnings yield', F.ey, 'ey', 'pp'), row('FCF yield', F.fcf, 'fcf', 'pp'), row('Dividend yield', F.dy, 'dy', 'pp'),
      { span: 'Quality' }, row('ROE', F.roe, 'roe', 'pp', 'look-through'), row('ROCE', F.roce, 'roce', 'pp', 'median'), row('Net margin', F.nm, 'nm', 'pp', 'median'),
      { span: 'Balance sheet' }, row('Debt to equity', F.de, 'de', 'pp', 'median'), row('Interest cover', F.ic, 'ic', 'f1', 'median'),
      { span: 'Growth' }, row('Revenue growth', F.rg, 'rg', 'pp', 'median'), row('Earnings growth', F.eg, 'eg', 'pp', 'the portfolio’s')];
    var s8 = h.scatter(m), sc = '';           // v1.4.3: the view's own scale and note (mfc-quant.js)
    if (s8) {
      var w = 276, ht = 190, L = 30, Bm = 24;
      var xt = nice(0, s8.pe * 1.06, 4), yt = nice(s8.lo, s8.hi * 1.08, 4), xm = xt[xt.length - 1], y0 = yt[0], y1 = yt[yt.length - 1], at = s8.at(xm, y0, y1);
      var X = function (v) { return L + v / xm * (w - L - 6); }, Y = function (v) { return 6 + (y1 - v) / (y1 - y0) * (ht - Bm - 6); }, cx = ok(I.pe) ? X(I.pe) : X(xm / 2), cy = ok(I.roe) ? Y(I.roe) : Y((y0 + y1) / 2), g = '';
      g += '<rect x="' + L + '" y="6" width="' + (cx - L).toFixed(1) + '" height="' + (cy - 6).toFixed(1) + '" fill="#eef7f1"/><rect x="' + cx.toFixed(1) + '" y="' + cy.toFixed(1) + '" width="' + (w - 6 - cx).toFixed(1) + '" height="' + (ht - Bm - cy).toFixed(1) + '" fill="#fdf2f0"/>';
      xt.forEach(function (v) { g += '<line x1="' + X(v).toFixed(1) + '" x2="' + X(v).toFixed(1) + '" y1="6" y2="' + (ht - Bm) + '" stroke="#e4eaf5" stroke-width=".75"/><text x="' + (v === xm ? w : X(v).toFixed(1)) + '" y="' + (ht - Bm + 10) + '" text-anchor="' + (v === xm ? 'end' : 'middle') + '">' + v + '</text>'; });   // the last one ends at the edge: "100" was cut
      yt.forEach(function (v) { g += '<line x1="' + L + '" x2="' + (w - 6) + '" y1="' + Y(v).toFixed(1) + '" y2="' + Y(v).toFixed(1) + '" stroke="#e4eaf5" stroke-width=".75"/><text x="' + (L - 4) + '" y="' + (Y(v) + 3).toFixed(1) + '" text-anchor="end">' + (v < 0 ? '−' : '') + Math.abs(v) + '%</text>'; });
      g += '<line x1="' + cx.toFixed(1) + '" x2="' + cx.toFixed(1) + '" y1="6" y2="' + (ht - Bm) + '" stroke="#475569" stroke-dasharray="3 3" stroke-width=".9"/><line x1="' + L + '" x2="' + (w - 6) + '" y1="' + cy.toFixed(1) + '" y2="' + cy.toFixed(1) + '" stroke="#475569" stroke-dasharray="3 3" stroke-width=".9"/>';
      g += at.pts.map(function (o) {
        var r = 2.4 + Math.sqrt(o.x.w) * 11, ink = '" fill="#1a50d8" fill-opacity=".3" stroke="#1a50d8" stroke-width=".9"/>';
        if (!o.dx && !o.dy) return '<circle cx="' + X(o.pe).toFixed(1) + '" cy="' + Y(o.roe).toFixed(1) + '" r="' + r.toFixed(1) + ink;
        return '<path d="' + s8.tri(Math.max(L + r + 1, Math.min(X(o.pe), w - 7 - r)), Math.max(7 + r, Math.min(Y(o.roe), ht - Bm - r - 1)), r, o.dy) + ink;
      }).join('') + '<text x="' + ((L + w) / 2) + '" y="' + (ht - 2) + '" text-anchor="middle">P/E</text>';
      sc = h3('Quality against price', 'ROE up, P/E across') + '<svg width="' + w + '" height="' + ht + '" viewBox="0 0 ' + w + ' ' + ht + '">' + g + '</svg>' + note('Each circle is a holding, sized by weight; the dashed lines are the index. Green: better quality at a lower price than the index.' + at.note);
    }
    var fl = $$('#q-flags .q-flagl li').map(function (li) { var t = li.querySelector('.q-flt'), s = t.querySelector('small'); return '<li class="' + (li.classList.contains('q-fl-on') ? 'on' : '') + '"><i>' + esc(li.querySelector('.q-flc').textContent) + '</i><span>' + esc(t.firstChild.nodeValue) + (s ? '<small>' + esc(s.textContent) + '</small>' : '') + '</span></li>'; }).join('');
    if (fl) fl += note(clean($('#q-flags > .q-note'))).replace('<p', '<li style="display:block;border:0;padding:0"><p') + '</li>';
    var nt = clean($('#q-fund .q-fgrid > div:first-child > .q-note'));
    return { t: 'Fundamentals', s: stampOf('q-fund'), b: [{ h: two(T([['Measure'], ['Yours', 1, '17%', 'you'], ['Index', 1, '16%'], ['Market', 1, '16%']], R, { cls: 'dense' }), sc + (fl ? h3('Red flags', 'holdings with each') + '<ul class="fl">' + fl + '</ul>' : ''), 'w') }, { h: note(nt) }] };
  }

  function secStress() {
    var D2 = h.stressData(m), a = amt(), mx = Math.max.apply(null, D2.all.map(function (x) { return Math.max(Math.abs(x.r) || 0, Math.abs(x.b) || 0); }).concat([0.01])), sm = Math.max.apply(null, D2.sh.map(function (r) { return Math.abs(r[1]) || 0; }).concat([0.01]));
    var bc = function (v, c) { return bar(v, mx, v > 0 ? '#0b6b35' : c); };
    return { t: 'Stress tests', s: stampOf('q-stress'), b: [{ h: read(reading('q-stress')), keep: 1 }, { h: '<div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:6px"><h3 style="margin:0">If the past came back <small>today’s holdings through each fall</small></h3>' + key([['Portfolio', RED, 'sq'], ['The ' + sShort(), GREY, 'sq']]).replace('class="lg"', 'class="lg" style="margin:0"') + '</div>', keep: 1 },
      tbl([['Episode', 0, '29%'], ['', 0, '16%'], ['Portfolio', 1], ['Index', 1], ['<span class="nw">In rupees</span>', 1], ['Index back in', 1, '12%'], ['Basis', 0, '16%']], D2.all.map(function (x) {
        return ['' + esc(x.t) + '<small class="l">' + x.sub + '</small>', bc(x.r, RED) + '<span style="display:block;height:3px"></span>' + bc(x.b, GREY), '<b class="' + sgn(x.r) + '">' + h.spc(x.r) + '</b>', ok(x.b) ? h.spc(x.b) : '—', col(x.r, h.inr(x.r * a)), x.fell === false ? 'did not fall' : ok(x.back) ? h.took(x.back) : x.fell ? 'not yet' : '—', '<small>' + x.tag + '</small>']; }), { foot: note(h.stressNote(m).replace('To get back', 'Index back in')) }),
      D2.sh.length ? { h: h3('Shocks') + T([['If', 0, '42%'], ['', 0, '20%'], ['Portfolio', 1], ['In rupees', 1], ['Likely range', 1]], D2.sh.map(function (r) { return [r[0], dbar(r[1], sm, 1), '<b class="' + sgn(r[1]) + '">' + h.spc(r[1]) + '</b>', col(r[1], h.inr(r[1] * a)), ok(r[2]) ? rng(r[1] - r[2]) + ' to ' + rng(r[1] + r[2]) : '—']; })) + note(h.shockNote(m)) } : null].filter(Boolean) };
  }

  function secMarket() {
    var k = m.d.mkt || {}, ind = k.industries || {}, br = k.breadth || {}, B = [], HT = Object.keys(ind).map(function (n) { return [n, ind[n]]; }).sort(function (a, z) { return z[1].cyc - a[1].cyc; }), G = tilesOf('#q2-gauge').filter(function (t) { return !/VIX/.test(t.k); }), mac = r2 ? r2.macroRows(m) : [];
    B.push({ h: read(reading('q-mkt')), keep: 1 }); B.push({ h: tiles(tilesOf('#q-mkt')) });
    var chip = function (n, v, m1, full) { var t = Math.min(1, Math.abs(v) / full); return '<div style="background:' + (v >= 0 ? 'rgba(11,107,53,' : 'rgba(180,35,24,') + (0.08 + t * 0.42).toFixed(2) + ')"><span>' + esc(n) + '</span><b>' + h.spc(v / 100) + '</b><small>a month ' + h.spc(m1 / 100) + '</small></div>'; };
    if (m.b === 'ma') B.push({ h: h3('Your asset classes', 'past three months, and a month') + '<div class="chips" style="grid-template-columns:repeat(5,minmax(0,1fr))">' + m.mix.rows.filter(function (g) { return g.w > 0; }).map(function (g) { return chip(g.k, g.m3 * 100, g.m1 * 100, 15); }).join('') + '</div>' });
    else if (HT.length) B.push({ h: h3('Industries since the rebalance', 'and over a month') + '<div class="chips">' + HT.map(function (x) { return chip(x[0], x[1].cyc, x[1].m1, 6); }).join('') + '</div>' });
    var hs = (br.hist || []).filter(function (x) { return Array.isArray(x); }), left = hs.length > 2 ? h3('Breadth', 'stocks above their 200-day average') + chart(HALF, 104, [{ v: hs.map(function (x) { return x[1] / 100; }), c: BLUE }], { y: p0, ticks: hs.map(function (x, i) { return i % Math.ceil(hs.length / 5) === 0 ? [i, h.day(x[0])] : null; }).filter(Boolean) }) : '';
    var right = mac.length ? h3('Rupee, oil and gold') + T([['', 0], ['Last', 1], ['A month', 1], ['A year', 1], ['Correlation', 1]], mac.map(function (r) { return [esc(r.name), '<b>' + r.last + '</b>', h.spc(r.m1), h.spc(r.y1), h.f1(r.rho, 2)]; }), { cls: 'dense' }) + note(r2.macroDay(1) + ' Correlation: with your portfolio’s daily moves' + (m.b === 'ma' ? '.' : ' over the year.') + r2.goldNote(m, 1)) : '';
    if (left || right) B.push({ h: two(left, right) });
    if (G.length) B.push({ h: h3('Market temperature', stampOf('q2-gauge')) + '<div style="--n:3">' + tiles(G).replace('class="tiles"', 'class="tiles" style="grid-template-columns:repeat(' + G.length + ',minmax(0,1fr))"') + '</div>' + note(clean($('#q2-gauge > .q-note'))) });
    return { t: 'Market context', s: stampOf('q-mkt'), b: B };
  }

  function secRebal() {
    var li = $$('#q-rebal .q-facts > li').map(clean), pre = $$('#q2-pre .q-facts > li').map(clean); if (m.demo || !li.length || $('#q-rebal.q-lock')) return null;
    var L = function (a) { return '<ul class="f p">' + a.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>'; };
    return { t: 'The rebalance', s: stampOf('q-rebal'), b: [{ h: pre.length ? two(h3('This month’s list') + L(li), h3('What it changes') + L(pre)) : L(li) }] };
  }

  function secTax() {
    if (m.src !== 'held' || !$('#q-tax') || $('#q-tax.q-lock')) return null;
    var li = $$('#q-tax .q-facts > li').filter(function (x) { return !x.querySelector('a'); }).map(clean), f = h.fmt, G = 0;
    m.names.forEach(function (x) { if (ok(x.g)) G += x.g; });
    return { t: 'Tax', s: stampOf('q-tax'), b: [{ h: tiles(tilesOf('#q-tax')) },
      tbl([['Holding', 0, '34%'], ['Days held', 1], ['Term'], ['Days to long-term', 1], ['Gain', 1], ['Tax if sold alone', 1]], m.names.map(function (x) {
        return [nm(x, 1), h.about(x, 'held') + f(x.held, 'int') + (x.heldEst ? '*' : ''), x.term ? '<span class="pill ' + (x.term === 'Long-term' ? 'pg1' : x.term === 'Slab rate' ? 'p1' : 'p2') + '">' + esc(x.term) + '</span>' : '—', h.about(x, 'toLt') + f(x.toLt, 'int'), col(x.g, h.inr(x.g)), h.inr(x.taxNow)]; })
        .concat([{ cls: 'tot', c: ['All ' + m.names.length + ' holdings', '', '', '', col(G, h.inr(G)), ''] }])   /* no total of the last column: sold together, losses set off gains (the tile above) */, { cls: 'dense', gap: 1 }),
      { h: '<ul class="f p" style="margin-top:6px">' + li.map(function (x) { return '<li>' + x + '</li>'; }).join('') + '</ul>' + $$('#q-tax > .q-note').map(function (x) { return note(clean(x).replace(/^“From your lists” and “about”:/, '* From your lists:')); }).join('') }] };
  }

  function secSince(s2) {
    if (!s2 || s2.wait || m.demo) return null;
    return { t: 'Since you started', s: s2.n + ' sessions from ' + h.dayY(s2.from), b: [
      { h: tiles([{ k: 'Your return', v: h.spc(s2.ret), s: 'Index ' + h.spc(s2.bret), c: sgn(s2.ret) }, { k: 'Volatility', v: h.pc(s2.vol), s: 'a year' }, { k: 'Beta', v: h.f1(s2.beta, 2), s: 'tracking error ' + h.pc(s2.te) }, { k: 'Max drawdown', v: h.pc(s2.mdd), s: 'information ratio ' + h.f1(s2.ir, 2) }]) },
      { h: h3('Below your previous high') + chart(FULL, 100, [{ v: s2.U, c: RED, fill: 'rgba(180,35,24,.1)' }], { y: p0, zero: 1, ticks: monthTicks(m.ses.slice(s2.i0, s2.i0 + s2.U.length)) }) },
      { h: two(facts([['Sharpe', h.f1(s2.sharpe, 2)], ['Sortino', h.f1(s2.sortino, 2)], ['Calmar', h.f1(s2.calmar, 2)]]), facts([['Upside and downside capture', h.pc(s2.upCap, 0) + ' and ' + h.pc(s2.dnCap, 0)], ok(s2.hit) ? [(m.b === 'ma' ? 'Funds' : 'Names') + ' that beat the index', h.pc(s2.hit, 0) + ' of ' + s2.hitN] : null, ok(s2.wl) ? ['Win to loss', h.f1(s2.wl, 2)] : null])) },
      s2.mon.length || s2.money.length ? { h: two(s2.mon.length ? h3('Month by month') + T([['Month'], ['Yours', 1], ['Index', 1], ['Difference', 1]], s2.mon.slice(-12).reverse().map(function (x) { return [h.ym(x.k), col(x.r, h.spc(x.r)), col(x.b, h.spc(x.b)), col(x.r - x.b, h.spc(x.r - x.b))]; }), { cls: 'dense' }) : '',
        s2.money.length ? h3('What made the money') + '<ul class="bars x">' + (function () { var L = h.moneyTop(s2), mx = Math.max.apply(null, L.map(function (x) { return Math.abs(x.v); })); return L.map(function (x) { return '<li><span>' + esc(x.n) + (x.sold ? ' <small>sold</small>' : '') + '</span>' + dbar(x.v, mx, 1) + '<span class="' + sgn(x.v) + '">' + h.inr(x.v) + '</span></li>'; }).join(''); })() + '</ul>' + note(str(h.moneyNote(s2))) : '') } : null,
      { h: note('From ' + (s2.src || 'your orders on record') + '; deposits and sales are flows, not returns. Before brokerage and tax.' + (s2.n < 120 ? ' <b>' + s2.n + ' sessions</b> is too short to judge the ratios; they settle after about six months.' : '')) }].filter(Boolean) };
  }

  /* v1.4.9: every portfolio together, as on the dashboard */
  function secAll() {
    var A = r2 && r2.all(m); if (!A) return null;
    var B = A.B, mw = Math.max.apply(null, B.map(function (x) { return Math.max(x.w, x.rs); })), F = r2.allFacts(A).map(function (x) { return '<li>' + str(x) + '</li>'; }), hf = Math.ceil(F.length / 2);
    return { t: 'All your portfolios', s: (m.ses.length - 1) + ' sessions to ' + h.day(m.asof, 1), b: [{ h: read(str(r2.allRead(A))), keep: 1 }, { h: tiles(r2.allTiles(A).map(function (t) { return { k: t[0], v: t[1], s: t[2] }; })) },
      { h: h3('What each one brings') + T([['Portfolio', 0, '24%'], ['Value', 1], ['Money', 1], ['Risk', 1], ['', 0, '18%'], ['Volatility', 1], ['Beta to the Nifty\u00a050', 1, '16%']], B.map(function (x) { return [esc(r2.brief(x.n)), h.inr(x.V), h.pc(x.w), '<b>' + h.pc(x.rs) + '</b>', bar(x.w, mw, GREY) + '<span style="display:block;height:2px"></span>' + bar(x.rs, mw), h.pc(x.vol), h.f1(x.beta, 2)]; })
        .concat([{ cls: 'tot', c: ['Together', h.inr(A.V), '100%', '100%', '', h.pc(A.vol), h.f1(A.beta, 2)] }])) + key([['Money', GREY, 'sq'], ['Risk', BLUE, 'sq']]) },
      { h: two('<ul class="f p">' + F.slice(0, hf).join('') + '</ul>', '<ul class="f p">' + F.slice(hf).join('') + '</ul>') + note(str(r2.allNote(A))) }] };
  }

  function secStrategy() {
    var b = h.btData(m); if (!b) return null; var hd = h.holdData(m, b);
    var MN = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], w = HALF, ht = 118, n = b.bins.length, bw = (w - 8) / n, g = '';
    b.bins.forEach(function (x, i) { var y = x[1] / b.mx * 84; g += '<rect x="' + (4 + i * bw + 1).toFixed(1) + '" y="' + (98 - y).toFixed(1) + '" width="' + (bw - 2).toFixed(1) + '" height="' + y.toFixed(1) + '" rx="1.5" fill="' + (x[0] < 0 ? RED : BLUE) + '"/>' + (x[1] ? '<text x="' + (4 + (i + .5) * bw).toFixed(1) + '" y="' + (94 - y).toFixed(1) + '" text-anchor="middle" style="fill:#0c1831;font-weight:650">' + x[1] + '</text>' : ''); });
    for (var i = 0; i <= n; i++) if (n < 9 || i % 2 === 0 || i === n) g += '<text x="' + Math.min(w - 12, Math.max(13, 4 + i * bw)).toFixed(1) + '" y="110" text-anchor="middle">' + ((b.lo + i * 5) < 0 ? '−' : '') + Math.abs(b.lo + i * 5) + '%</text>';
    var hist = '<svg width="' + w + '" height="' + ht + '" viewBox="0 0 ' + w + ' ' + ht + '"><line x1="4" x2="' + (w - 4) + '" y1="98.5" y2="98.5" stroke="#94a3b8" stroke-width=".75"/>' + g + '</svg>';
    var mo = b.bm.months, tk = mo.slice(11).map(function (x, i) { return x[0].slice(5) === '01' ? [i, 'Jan ’' + x[0].slice(2, 4)] : x[0].slice(5) === '07' ? [i, 'Jul'] : null; }).filter(Boolean);
    var cal = '<table class="cal"><thead><tr><th>Year</th>' + MN.map(function (x) { return '<th>' + x + '</th>'; }).join('') + '</tr></thead><tbody>' + Object.keys(b.years).map(function (y) { return '<tr><th>' + y + '</th>' + MN.map(function (_, i2) { var x = b.years[y][i2]; return '<td' + (ok(x) ? ' style="background:' + (x >= 0 ? 'rgba(11,107,53,' : 'rgba(180,35,24,') + Math.min(0.5, 0.06 + Math.abs(x) / 34).toFixed(2) + ')"' : '') + '>' + (ok(x) ? h.f1(x, 1) : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>';
    return { t: 'The strategy, by the numbers', s: 'Backtest · ' + b.v.length + ' months', b: [
      { h: read('<b>Backtest, not a live record.</b> ' + esc(b.bm.range) + '. Simulated monthly returns before tax, as printed on the strategy page. Not this portfolio’s record.'), keep: 1 },
      { h: two(facts([['Positive months', b.pos.length + ' of ' + b.v.length], ['Average up month', h.spc(h.mean(b.pos) / 100), 'pos'], ['Average down month', h.spc(h.mean(b.neg) / 100), 'neg'], ['Worst month', h.spc(b.minM / 100), 'neg']]), facts([['Longest losing run', b.best + ' months'], ['Max drawdown, month-end', h.pc(b.mdd), 'neg'], ['Sharpe, Sortino, over 6.5%', h.f1(b.sharpe, 2) + ', ' + h.f1(b.sortino, 2)], ['Calmar', h.f1(b.calmar, 2)]])) },
      { h: two(h3('Months by return', 'backtest, in steps of 5 points') + hist, h3('Rolling 12 months', 'backtest') + chart(HALF, 118, [{ v: b.roll, c: BLUE, fill: 'rgba(26,80,216,.09)' }], { y: p0, zero: 1, ticks: tk, ny: 5 })) },
      hd.rows.length ? { h: two(h3('By how long it was held', 'backtest') + T([['Held for'], ['Gained', 1], ['Ahead of index', 1], ['Middle run', 1], ['Worst run', 1]], hd.rows.map(function (x) { return [h.held(x.k), h.pc(x.up, 0), h.pc(x.ahead, 0), col(x.mid, h.spc(x.mid, 0)), col(x.lo, h.spc(x.lo, 0))]; }), { cls: 'dense' }),
        h3('The deepest falls', 'backtest, month-ends') + T([['Peak'], ['Low'], ['Back'], ['Depth', 1], ['The index', 1]], hd.falls.map(function (d) { return [d.pk, d.tr, d.rec, col(d.d, h.pc(d.d)), col(d.b, h.spc(d.b))]; }), { cls: 'dense' })) + note(h.holdNote(m, hd)) } : null,
      { h: h3('Month by month', 'backtest, %') + cal + note('Before tax. Past and simulated results do not guarantee future returns.') }].filter(Boolean) };
  }

  var WARN = 'Investment in securities market are subject to market risks. Read all the related documents carefully before investing. Registration granted by SEBI, enlistment with BSE and certification from NISM in no way guarantee performance of the intermediary or provide any assurance of returns to investors.';
  function words(sel, alt) { var e = D.querySelector(sel); return esc(((e && e.textContent) || alt || '').replace(/[\s\u00a0]+/g, ' ').trim()); }
  function halves(P) {                        // paragraphs in two columns of about the same length
    var all = P.join('').length, n = 0, i = 0; while (i < P.length - 1 && n + P[i].length / 2 < all / 2) n += P[i++].length;
    return '<div class="gl"><div>' + P.slice(0, i).join('') + '</div><div>' + P.slice(i).join('') + '</div></div>';
  }
  function secNotes(ratios) {
    var G = [['Volatility', 'vol'], ['Beta', 'beta'], ['Tracking error', 'te'], ['R²', m.b === 'ma' ? 'r2ma' : 'r2'], ['Value at risk', 'var'], ['Expected shortfall', 'es'], ['Max drawdown', 'mdd'], ['Share of risk', 'rshare'], ['Active share', 'active'], ['Stock-specific risk', 'spec'], ['Style tilt', 'tilt'], ['Correlation', 'corr'], ['Diversification ratio', 'dr'], ['Effective number', 'effn'], m.demo ? null : ['Attribution', 'brinson'], ['Days to exit', 'exit'], ['Impact', 'impact'], ['P/E', 'pe'], ['Sharpe', 'sharpe'], ['Sortino', 'sortino'], ['Calmar', 'calmar']]
      .filter(function (g) { return g && h.TIP[g[1]] && !(m.b === 'ma' && /^(active|spec|tilt|brinson|exit|impact|pe)$/.test(g[1])) && (ratios || !/^(sharpe|sortino|calmar)$/.test(g[1])); });
    return { t: 'Notes and disclosures', s: '', b: [{ h: h3('The words in this report').replace('<h3', '<h3 style="margin-top:0"') + halves(G.map(function (g) { return '<p><b>' + g[0] + '.</b> ' + esc(h.TIP[g[1]]) + '</p>'; })) },
      { h: h3('How it is made') + halves(['<p><b>Prices.</b> Official NSE closes over ' + (m.ses.length - 1) + ' sessions to ' + h.dayY(m.asof) + (m.liveN ? '; values ' + h.pricesOf('at the prices when this was made') : '') + '.</p>', '<p><b>Risk.</b> Today’s holdings, kept at today’s weights every day of the past year. They were chosen after that year, so it shows how they move, not what they will make. The year’s own drift is taken out of value at risk and shortfall, and of nothing else.</p>', '<p><b>The matrix.</b> Risk sums use the sample correlations shrunk ' + Math.round(m.shrink * 100) + '% toward one correlation (Ledoit and Wolf), and each holding’s own volatility.</p>', '<p><b>Interest rate.</b> ' + esc((m.base.rf && m.base.rf.name) || 'T-bill') + ', ' + ((m.base.rf && m.base.rf.pct) || 6) + '% a year' + (ratios ? '; the backtest’s Sharpe and Sortino use 6.5%' : '') + '.</p>', '<p><b>What it leaves out.</b> Nothing here says how the monthly list is chosen. Every measure is a textbook one on public data.</p>']) },
      { h: h3('Disclosures') + '<div class="dis"><p><b>Information, not personalised advice.</b> This report describes ' + (m.demo ? 'a sample portfolio of well-known companies. It is not a member’s portfolio or the current list.' : m.src === 'model' ? 'this month’s list as if you had placed it; your dashboard has no holdings recorded yet.' : 'the holdings recorded on your dashboard.') + ' It is not a recommendation to buy or sell any security outside the monthly list. Investing carries risk, including loss of capital; past and backtested results do not guarantee future returns.</p><p>' + words('.mfc-mr-warn', WARN) + '</p><p>' + words('.sebi-line', 'SEBI-Registered Research Analyst · Reg. No. INH000032179 · BSE Enlistment No. 7719 · Sagar Shekhawath').replace(/ ?· ?Disclosures (&amp;|and) Investor Charter/, '') + '. ' + words('.mfc-ra-addr', '') + '</p><p>Disclosures and the Investor Charter: mindforgecapital.com/disclosures.html</p></div>' }] };
  }

  /* ── the cover ────────────────────────────────────────────────────────────────────────────────────── */
  function strat() { return String(h.S().strat() || '').replace(/^MindForge /, '').replace(/\u00a0/g, ' '); }
  function who() { return m.demo ? 'Sample portfolio' : String((W._currentSub && W._currentSub.name) || 'Member'); }
  function made() { return h.dayY(new Date(Date.now() + 330 * 60000).toISOString()); }
  function cover(S, nR, nK, one) {            // nR: readings shown; nK: rows of "Where the money is" (v1.3.7: fewer on a short sheet); one: MultiAsset's money and risk in one list
    var a = amt(), v = m.vars[0], ex = h.exitTile(m), wt = weights(), K = Object.keys(wt).sort(function (p, z) { return wt[z] - wt[p]; });
    if (m.b === 'ma') { wt = {}; m.names.forEach(function (x) { var k = x.cls || 'Other'; wt[k] = (wt[k] || 0) + x.w; }); K = Object.keys(wt).sort(function (p, z) { return wt[z] - wt[p]; }); }
    var AC = { 'in': '#1a50d8', us: '#a78bfa', bd: '#0c7f9e', gd: '#cf8a00', sv: '#7f8b9c', cs: '#cbd5e1' }, mixR = m.b === 'ma' && m.mix ? m.mix.rows.filter(function (g) { return g.w > 0; }) : [], mr = Math.max.apply(null, mixR.map(function (g) { return g.rs; }).concat([0.01]));
    var top = K.slice(0, nK), rest = K.slice(nK).reduce(function (s, k) { return s + wt[k]; }, 0), mx = Math.max(wt[K[0]], rest);
    var KF = [{ k: 'Volatility', v: h.pc(m.vol), s: 'Index ' + h.pc(m.bvol) }, { k: 'Beta', v: h.f1(m.beta, 2), s: 'to the ' + sShort() }, { k: 'Tracking error', v: h.pc(m.te), s: 'a year' }, { k: 'Max drawdown', v: h.pc(m.mdd), s: 'Index ' + h.pc(m.bmdd) },
      { k: '1-day VaR (95%)', v: h.inr(v.hist * a), s: h.pc(v.hist) + ' of ' + h.lakh(a) }, { k: 'Expected shortfall', v: h.inr(v.es * a), s: 'the average of the worse days' }, m.b === 'ma' ? { k: 'Average correlation', v: h.f1(m.avgCorr, 2), s: 'between the funds' } : { k: 'Stock-specific risk', v: h.pc(m.split ? m.split.spec : m.spec, 0), s: 'the rest is market and styles' },
      m.b === 'ma' ? { k: 'Diversification ratio', v: h.f1(m.dr, 2), s: 'takes out ' + h.pc(1 - 1 / m.dr, 0) + ' of the swings' } : ex === '—' ? { k: 'Effective number', v: h.f1(m.effN, 1), s: 'of holdings, by weight' } : { k: 'Days to exit', v: ex, s: 'at 20% of daily volume' }];
    var R = [['Mix', 'q-mix'], ['Risk', 'q-risk'], ['Watch', 'q2-mon'], ['Risk model', 'q2-rm'], ['Style', 'q-factors'], ['Stress', 'q-stress'], ['Liquidity', 'q-liq'], ['Correlation', 'q-corr'], ['Market', 'q-mkt']].map(function (x) { return [x[0], reading(x[1])]; }).filter(function (x) { return x[1]; }).slice(0, nR);
    var dots = ''; for (var gx = 0; gx < 26; gx++) for (var gy = 0; gy < 10; gy++) { var o = Math.max(0, gx / 26 - Math.abs(gy - 7) / 16); if (o > 0.04) dots += '<circle cx="' + (330 + gx * 18.6).toFixed(1) + '" cy="' + (4 + gy * 18.6).toFixed(1) + '" r="' + (0.7 + o * 1.5).toFixed(2) + '" fill-opacity="' + (o * 0.26).toFixed(2) + '"/>'; }   // texture only: a rising line would say something about returns
    return '<section class="pg"><div class="mast"><svg viewBox="0 0 794 268" preserveAspectRatio="xMaxYMax slice"><g fill="#fff">' + dots + '</g></svg>' +
      '<div class="in"><div class="tp">' + (logo ? '<img src="' + logo + '" alt="MindForge Capital">' : '<b style="color:#fff;font-size:16px">MindForge Capital</b>') + '<p class="tag"><b>' + made() + '</b><br>' + (m.demo ? 'Sample report' : 'Private to the member') + '</p></div>' +
      '<p class="ey">Quant report</p><h1>' + esc(strat()) + '</h1><div class="mt"><div><span>Prepared for</span><b>' + esc(who()) + '</b></div><div><span>' + (m.src === 'held' ? 'Value' : 'Amount') + '</span><b>' + h.lakh(a) + ' · ' + (m.src === 'model' ? 'this month’s list' : m.names.length + (m.b === 'ma' ? ' funds' : ' holdings')) + '</b></div><div><span>Measured against</span><b>' + esc(m.bname) + '</b></div><div><span>Official closes to</span><b>' + h.dayY(m.asof) + '</b></div></div></div></div>' +
      '<div class="bd cv">' + h3('Key figures', m.src === 'model' ? 'this month’s list as if you had placed it; ' + (m.lost ? 'your saved holdings did not load' : 'no holdings are recorded yet') : '') + tiles(KF) + two(h3('What stands out') + '<ul class="so">' + R.map(function (x) { return '<li><s>' + x[0] + '</s>' + x[1] + '</li>'; }).join('') + '</ul>',
        (one ? h3('Money and risk', 'share of money, share of risk') : h3('Where the money is', 'share of the portfolio')) + '<ul class="bars' + (one ? ' y' : '') + '">' + top.map(function (k) { var g = mixR.filter(function (q) { return q.k === k; })[0]; return '<li><span>' + esc(k) + '</span>' + bar(wt[k], mx, g && AC[g.id]) + '<span>' + h.pc(wt[k]) + (one && g ? '<small>' + h.pc(g.rs) + '</small>' : '') + '</span></li>'; }).join('') + (rest > 0.0005 ? '<li><span>' + (K.length - nK) + ' more</span>' + bar(rest, mx, GREY) + '<span>' + h.pc(rest) + '</span></li>' : '') + '</ul>' +
          (mixR.length && !one ? '<h3 class="rk">Where the risk is <small>share of its swings</small></h3><ul class="bars">' + mixR.slice().sort(function (p, z) { return z.rs - p.rs; }).map(function (g) { return '<li><span>' + esc(g.k) + '</span>' + bar(Math.max(0, g.rs), mr, AC[g.id]) + '<span>' + h.pc(g.rs) + '</span></li>'; }).join('') + '</ul>' : ''), 'w') +
      h3('In this report', m.demo ? 'a member’s report adds ' + (m.b === 'ma' ? '' : 'attribution, ') + 'the rebalance, tax and their own gains' : '') + '<div class="toc">' + [0, 1, 2].map(function (c) { var k = Math.ceil(S.length / 3); return '<ol>' + S.slice(c * k, c * k + k).map(function (s, i) { i += c * k; return '<li><i>' + (i + 1) + '</i><span>' + s.t + '</span><u></u><b data-p="' + i + '">0</b></li>'; }).join('') + '</ol>'; }).join('') + '</div></div>' + foot() + '</section>';
  }
  function foot() { return '<footer class="ft"><span>Sagar Shekhawath · SEBI-registered Research Analyst · INH000032179 · Information, not personalised advice</span><span class="nw">Page <b class="pn"></b> of <b class="pt"></b></span></footer>'; }

  /* ── laying out ───────────────────────────────────────────────────────────────────────────────────── */
  function layout(doc, S) {
    var cur = null, bd = null, tp = D.createElement('template');
    function page() {
      tp.innerHTML = '<section class="pg"><header class="hd"><b>MindForge Quant Report</b><span>' + esc(strat()) + ' · ' + esc(who()) + ' · ' + h.dayY(m.asof) + '</span></header><div class="bd"></div>' + foot() + '</section>';
      cur = tp.content.firstChild; doc.appendChild(cur); bd = cur.querySelector('.bd');
    }
    function put(html) { var e = D.createElement('div'); e.className = 'blk'; e.innerHTML = html; bd.appendChild(e); return e; }
    function fits() { return bd.scrollHeight <= bd.clientHeight + 0.5; }
    function pn() { return [].indexOf.call(doc.children, cur) + 1; }
    page();
    S.forEach(function (s, si) {
      var B = [{ h: '<header class="sec"><i>' + (si + 1) + '</i><h2>' + s.t + '</h2>' + (s.s ? '<span>' + s.s + '</span>' : '') + '</header>', keep: 1 }].concat(s.b.filter(function (b) { return b && (b.t || b.h); })), first = true;
      for (var i = 0; i < B.length;) {
        var g = []; while (i < B.length && B[i].keep) g.push(B[i++]); var last = i < B.length ? B[i++] : null;
        var from = 0, els, go = true;
        while (go) {
          go = false; els = g.map(function (b) { return put(b.h); });
          var wrap = function (T1, a, z) { return (T1.o.gap && !a ? '<div style="height:9px"></div>' : '') + tHtml(T1, a, z, a > 0) + (z === T1.rows.length ? T1.o.foot || '' : ''); };   // a table's note travels with its last row
          if (last && last.t) {
            var N = last.rows.length, e = put(wrap(last, from, N));
            if (!fits()) {
              var k = N - 1, need = Math.min(5, N - from); while (k > from && !fits()) { e.innerHTML = wrap(last, from, k); if (!fits()) k--; }   // the most rows that fit
              while (k > from && N - k < 3) k--;                                                           // never a page with one or two rows on it
              var whole = els.length && bd.children.length > els.length + 1 && N - from <= 16;             // a short table moves whole, with its heading
              if (k - from < need || whole) { if (bd.children.length > els.length + 1 || from) { e.remove(); els.forEach(function (x) { x.remove(); }); page(); go = true; continue; } }
              else { e.innerHTML = wrap(last, from, k); if (first) { s.p = pn(); first = false; } from = k; g = []; page(); go = true; continue; }
            }
          } else {
            if (last) els.push(put(last.h));
            if (!fits() && bd.children.length > els.length) { els.forEach(function (x) { x.remove(); }); page(); go = true; continue; }
          }
          if (first) { s.p = pn(); first = false; }
        }
      }
    });
    var P = [].slice.call(doc.children); P.forEach(function (p, i) { p.querySelector('.pn').textContent = i + 1; p.querySelector('.pt').textContent = P.length; });
    S.forEach(function (s, i) { var e = doc.querySelector('[data-p="' + i + '"]'); if (e) e.textContent = s.p; });
    return P.length;
  }

  function build(s2) {
    h = Q(); m = W.mfcQuant && W.mfcQuant._m(); r2 = Q2() && D.getElementById('q2-cal') ? Q2() : null;
    if (!h || !m || m.fail) return 0;
    drop();
    sheetCss = D.createElement('style'); sheetCss.id = 'q-report-css'; sheetCss.textContent = PAGE; D.head.appendChild(sheetCss);
    host = D.createElement('div'); host.id = 'q-report'; host.setAttribute('aria-hidden', 'true'); D.body.appendChild(host);
    var sh = host.attachShadow({ mode: 'open' }); sh.innerHTML = '<style>' + CSS + '</style><div class="doc"></div>';
    var doc = sh.querySelector('.doc');
    var S = (m.b === 'ma' ? [secSince(s2), secAll(), secMix(), secRisk(), secHold(), secCorr(), secStress(), secMarket(), secWatch(), secRebal(), secTax()]
      : [secWatch(), secSince(s2), secAll(), secRisk(), secDrivers(), secModel(), secFactors(), secAttr(), secHold(), secCorr(), secLiq(), secFund(), secStress(), secMarket(), secRebal(), secTax(), secStrategy()])
      .filter(function (s) { return s && s.b.some(function (b) { return b && (b.t || b.h); }); });
    S.push(secNotes(S.some(function (s) { return /^(Since you|The strategy)/.test(s.t); })));
    var sh1 = sheet(); if (sh1.h) doc.style.setProperty('--ph', sh1.h + 'px'); if (sh1.slim) sh.querySelector('style').textContent += SLIM;
    /* v1.3.7: shorten the column that is in the way. It compared the points with the last list on the right only, so on a phone
       MultiAsset's cover lost three of its five points beside two lists that were longer than all it had left */
    var nR = 6, nK = 13, one = false, bd, tallOf = function (c) { return c.lastElementChild.getBoundingClientRect().bottom - c.getBoundingClientRect().top; };
    for (;;) {
      doc.innerHTML = cover(S, nR, nK, one); bd = doc.querySelector('.cv');
      if (bd.scrollHeight <= bd.clientHeight + 0.5) break;
      var cols = bd.querySelectorAll('.two>.col'), left = tallOf(cols[0]) >= tallOf(cols[1]);
      if (left && nR > 2) nR--; else if (m.b === 'ma' && !one) one = true; else if (m.b !== 'ma' && nK > 5) nK--; else if (nR > 2) nR--; else break;
    }
    var n = layout(doc, S), lay = function () { while (doc.children.length > 1) doc.lastElementChild.remove(); return layout(doc, S); };
    /* v1.3.7: a last page with a few lines on it reads as a wasted sheet. Set everything a little closer; keep it only if a page goes */
    var end = doc.lastElementChild.querySelector('.bd'), low = end && end.lastElementChild;
    if (n > 3 && low && low.getBoundingClientRect().bottom - end.getBoundingClientRect().top < end.clientHeight * 0.4) {
      doc.classList.add('tight'); var n1 = lay(); if (n1 < n) n = n1; else { doc.classList.remove('tight'); n = lay(); }
    }
    D.documentElement.classList.add('q-print');
    oldTitle = D.title; D.title = 'MindForge Quant Report - ' + strat() + ' - ' + made();   // the PDF's file name
    return n;
  }
  function drop() {
    if (host) host.remove(); if (sheetCss) sheetCss.remove(); host = sheetCss = null; D.documentElement.classList.remove('q-print');
    if (oldTitle != null) { D.title = oldTitle; oldTitle = null; }
  }

  /* ── printing ─────────────────────────────────────────────────────────────────────────────────────── */
  var since = null, busy = false;
  function until(f, ms) { return new Promise(function (res) { var t0 = Date.now(); (function w() { if (f() || Date.now() - t0 > ms) res(); else setTimeout(w, 60); })(); }); }
  function getLogo() {
    if (logo) return Promise.resolve();
    return fetch('/assets/LogoNav-dark.png').then(function (r) { return r.ok ? r.blob() : null; }).then(function (b) { return b && new Promise(function (res) { var f = new FileReader(); f.onload = function () { logo = f.result; res(); }; f.onerror = res; f.readAsDataURL(b); }); }).catch(function () {});
  }
  function ready() {                          // everything the report reads: the second half of the view, the filings, your own path
    var M1 = W.mfcQuant._m(), hh = Q(); since = null;
    return Promise.all([getLogo(),
      Q2() ? Q2().need().then(function () { return until(function () { return D.getElementById('q2-gauge') || D.getElementById('q2-cal'); }, 4000); }).catch(function () {}) : null,
      M1.b === 'ma' ? null : until(function () { return $('#q-flags .q-flagl'); }, 6000),
      Q2() ? until(function () { return !Q2().allBusy(); }, 8000) : null,      // v1.4.9: the member's other portfolios
      M1.demo ? null : Promise.resolve(hh.sinceStart(M1)).then(function (s) { since = s; }).catch(function () {})]);
  }
  function open(btn) {
    if (busy) return Promise.resolve(); busy = true; var t = btn && btn.textContent; if (btn) { btn.textContent = 'Preparing…'; btn.setAttribute('aria-busy', 'true'); }
    var end = function () { busy = false; if (btn) { btn.textContent = t; btn.removeAttribute('aria-busy'); } };
    return ready().then(function () { var n = build(since); end(); if (!n) throw new Error('empty'); return new Promise(function (res) { setTimeout(function () { W.print(); res(n); }, 60); }); }).catch(function (e) { end(); drop(); throw e; });
  }
  W.addEventListener('beforeprint', function () {             // Cmd/Ctrl+P in the Quant view: the same report
    if (host || !D.documentElement.classList.contains('q-on')) return;
    try { build(since); } catch (e) { drop(); }
  });
  W.addEventListener('afterprint', function () { setTimeout(drop, 0); });
  getLogo();
  W.mfcQuantReport = { open: open, build: build, ready: ready, drop: drop };
})();
