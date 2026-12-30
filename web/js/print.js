/* Printing: answer key (normal / book style, by section) and result tables → print or "Save as PDF". */
(function () {
  'use strict';
  var DR = window.DR, esc = DR.esc, bn = DR.bn;
  var P = DR.Print = {};

  var CSS = '#printArea{display:none}' +
    '@media print{body.printing>*:not(#printArea){display:none!important}body.printing #printArea{display:block}' +
    '@page{size:A4;margin:12mm 11mm}}' +
    '#printArea{font-family:"Anek Bangla","Noto Sans Bengali",sans-serif;color:#111;font-size:12.5px;line-height:1.45}' +
    '#printArea .ph{display:flex;align-items:center;gap:12px;border-bottom:2px solid #0f1f3d;padding-bottom:8px;margin-bottom:10px}' +
    '#printArea .ph img{height:34px}#printArea .ph .t{font-size:16px;font-weight:700}#printArea .ph .s{font-size:12px;color:#555}' +
    '#printArea .sec{background:#e8f0fb;color:#1a4f9c;font-weight:700;padding:4px 8px;border-radius:6px;margin:8px 0 6px;break-after:avoid}' +
    '#printArea .pq{break-inside:avoid;margin:0 0 8px;padding-bottom:6px;border-bottom:1px dashed #ddd}' +
    '#printArea .pq .n{font-weight:700;color:#1a4f9c;margin-right:3px}' +
    '#printArea .po{display:grid;grid-template-columns:1fr 1fr;gap:1px 10px;margin-top:3px}' +
    '#printArea .po span.c{font-weight:700;color:#157347}#printArea .po span.c:after{content:" ✓"}' +
    '#printArea .px{font-size:11.5px;color:#333;background:#f6f6f6;border-radius:4px;padding:3px 6px;margin-top:3px}' +
    '#printArea img.qi{max-width:100%;max-height:160px;display:block;margin:3px 0}' +
    '#printArea.book .body{column-count:2;column-gap:16px;column-rule:1px solid #ddd}' +
    '#printArea.book .po{grid-template-columns:1fr 1fr}' +
    '#printArea .brk{break-before:page}' +
    '#printArea table{width:100%;border-collapse:collapse;font-size:12px}#printArea th,#printArea td{border:1px solid #ccc;padding:4px 6px;text-align:left}#printArea th{background:#f0f3f8}';
  function ensure() {
    if (!document.getElementById('printCss')) { var s = document.createElement('style'); s.id = 'printCss'; s.textContent = CSS; document.head.appendChild(s); }
    var a = document.getElementById('printArea');
    if (!a) { a = document.createElement('div'); a.id = 'printArea'; document.body.appendChild(a); }
    return a;
  }
  function run(area) {
    if (window.Capacitor) {        // Android WebView cannot print
      DR.modal('<h2>প্রিন্ট / PDF</h2><p>অ্যাপের ভেতর থেকে প্রিন্ট হয় না। লিংকটা কপি করে Chrome-এ খুলুন, সেখান থেকে প্রিন্ট বা "Save as PDF" করুন।</p><button class="btn pri" type="button" onclick="DR.copy(location.href)">লিংক কপি করুন</button>');
      return;
    }
    var imgs = area.querySelectorAll('img'), left = imgs.length;
    function go() { document.body.classList.add('printing'); setTimeout(function () { window.print(); setTimeout(function () { document.body.classList.remove('printing'); }, 500); }, 150); }
    if (!left) { go(); return; }
    DR.toast('ছবি লোড হচ্ছে…');
    var done = false, finish = function () { if (!done) { done = true; go(); } };
    [].forEach.call(imgs, function (im) { if (im.complete) { if (--left === 0) finish(); } else { im.onload = im.onerror = function () { if (--left === 0) finish(); }; } });
    setTimeout(finish, 8000);
  }
  function header(title, sub) {
    return '<div class="ph"><img src="/img/logo-light.png" alt=""><div><div class="t">' + esc(title) + '</div><div class="s">' + esc(sub || '') + '</div></div></div>';
  }
  function img(u) { var m = String(u).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]{20,})/); return m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w1000' : u; }

  // opts: { book, expl, from, to (section numbers), restart (numbering per section), breakSec }
  P.answerKey = function (ex, q, key, opts) {
    opts = opts || {};
    var area = ensure(), secTitle = {}, h = '', last = null, n = 0;
    (ex.sections || []).forEach(function (s) { secTitle[s.n] = s.title; });
    var multi = (ex.sections || []).length > 1;
    q.forEach(function (qq, i) {
      var s = qq.s || 1;
      if (opts.from && s < opts.from) return;
      if (opts.to && s > opts.to) return;
      if (s !== last) {
        if (multi) h += (last !== null && opts.breakSec ? '</div><div class="body brk">' : '') + '<div class="sec">📘 ' + esc(secTitle[s] || ('অংশ ' + bn(s))) + '</div>';
        if (opts.restart) n = 0;
        last = s;
      }
      n++;
      var k = key.k[i];
      h += '<div class="pq"><span class="n">' + bn(n) + '.</span>' + esc(qq.t || '') +
        (qq.img ? '<img class="qi" src="' + esc(img(qq.img)) + '" alt="">' : '') +
        '<div class="po">' + qq.o.map(function (o, j) { return '<span class="' + (j === k ? 'c' : '') + '">' + DR.LBL[j] + ') ' + esc(o) + '</span>'; }).join('') + '</div>' +
        (opts.expl && key.x && key.x[i] ? '<div class="px">💡 ' + esc(key.x[i]) + '</div>' : '') + '</div>';
    });
    area.className = opts.book ? 'book' : '';
    area.innerHTML = header(ex.name + ' — সঠিক উত্তর' + (opts.expl ? ' ও ব্যাখ্যা' : ''), DR.dateOnly(ex.start) + ' · ' + bn(q.length) + 'টি প্রশ্ন') + '<div class="body">' + h + '</div>';
    run(area);
  };
  P.chooser = function (ex, q, key) {
    var secs = ex.sections || [];
    var range = secs.length > 1 ? '<div class="row2"><div><label class="f">সেকশন থেকে</label><select class="inp" id="prFrom">' + secs.map(function (s) { return '<option value="' + s.n + '">' + esc(s.title || s.n) + '</option>'; }).join('') + '</select></div>' +
      '<div><label class="f">পর্যন্ত</label><select class="inp" id="prTo">' + secs.map(function (s, i) { return '<option value="' + s.n + '"' + (i === secs.length - 1 ? ' selected' : '') + '>' + esc(s.title || s.n) + '</option>'; }).join('') + '</select></div></div>' +
      '<label class="cbx"><input type="checkbox" id="prRestart"> প্রতি সেকশনে প্রশ্ন নম্বর ১ থেকে</label><label class="cbx"><input type="checkbox" id="prBreak"> প্রতি সেকশন নতুন পাতায়</label>' : '';
    DR.modal('<h2>উত্তরপত্র প্রিন্ট / PDF</h2>' +
      '<label class="cbx"><input type="radio" name="prStyle" value="n" checked> স্বাভাবিক</label><label class="cbx"><input type="radio" name="prStyle" value="b"> বই-স্টাইল (দুই কলাম)</label><br>' +
      '<label class="cbx"><input type="checkbox" id="prExpl" checked> ব্যাখ্যাসহ</label>' + range +
      '<div class="acts"><button class="btn pri" type="button" id="prGo">🖨️ প্রিন্ট / PDF</button></div>' +
      '<p class="hint">প্রিন্ট উইন্ডোতে "Save as PDF" বাছলে PDF হবে।</p>', function () {
        DR.$('prGo').onclick = function () {
          var o = { book: document.querySelector('input[name="prStyle"]:checked').value === 'b', expl: DR.$('prExpl').checked };
          if (DR.$('prFrom')) { o.from = Number(DR.$('prFrom').value); o.to = Number(DR.$('prTo').value); o.restart = DR.$('prRestart').checked; o.breakSec = DR.$('prBreak').checked; }
          DR.closeModal(); P.answerKey(ex, q, key, o);
        };
      });
  };
  P.table = function (title, sub, head, rows) {
    var area = ensure();
    area.className = '';
    area.innerHTML = header(title, sub) + '<table><tr>' + head.map(function (h) { return '<th>' + esc(h) + '</th>'; }).join('') + '</tr>' +
      rows.map(function (r) { return '<tr>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
    run(area);
  };
  P.image = function (src) { var a = ensure(); a.className = ''; a.innerHTML = '<img src="' + src + '" alt="" style="width:100%;display:block">'; run(a); };
  P.csv = function (name, head, rows) {
    var q = function (v) { v = String(v == null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    var text = '\ufeff' + [head].concat(rows).map(function (r) { return r.map(q).join(','); }).join('\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
    a.download = name.replace(/[^\w\u0980-\u09FF -]+/g, '') + '.csv';
    document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 500);
  };
})();
