/* Result sheet: one A4 page drawn on a canvas → saved as a picture or as PDF. */
(function () {
  'use strict';
  var DR = window.DR, bn = DR.bn, H = {}, n = 0;
  var S = DR.Sheet = {};

  // buttons under a result, once the exam is over
  S.buttons = function (x, r) {
    if (!x || DR.phase(x) !== 'ended') return x && !r.practice ? '<p class="center mut small">রেজাল্ট শিট ডাউনলোড করা যাবে পরীক্ষার সময় শেষ হলে।</p>' : '';
    var k = 'r' + (++n); H[k] = { x: x, r: r };
    return '<div class="acts" style="justify-content:center"><button class="btn pri sm" type="button" data-sheet="' + k + '">⬇️ রেজাল্ট শিট</button><button class="btn ghost sm" type="button" data-sheet="' + k + '" data-pdf="1">🖨️ PDF / প্রিন্ট</button></div>';
  };
  DR.on(document, 'click', function (e) {
    var b = e.target.closest ? e.target.closest('[data-sheet]') : null; if (!b) return;
    var z = H[b.getAttribute('data-sheet')], pdf = b.getAttribute('data-pdf'); if (!z) return;
    b.disabled = true;
    S.draw(z.x, z.r).then(function (c) {
      b.disabled = false;
      if (window.Capacitor) {               // the app cannot save files: show the picture instead
        DR.modal('<h2>রেজাল্ট শিট</h2><p class="hint">স্ক্রিনশট নিন, অথবা Chrome-এ সাইটে লগইন করে ডাউনলোড করুন।</p><img style="width:100%;border:1px solid #e2e8f0" alt="রেজাল্ট শিট" src="' + c.toDataURL('image/png') + '">'); return;
      }
      if (pdf) { DR.closeModal(); DR.Print.image(c.toDataURL('image/png')); return; }
      c.toBlob(function (bl) {
        var a = document.createElement('a'); a.href = URL.createObjectURL(bl);
        a.download = ('result ' + z.x.name + ' ' + (z.r.name || '')).replace(/[^\w\u0980-\u09FF -]+/g, '').trim() + '.png';
        document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 2000);
      }, 'image/png');
    }).catch(function (er) { b.disabled = false; DR.toast('⚠️ ' + DR.msg(er)); });
  });
  function logo() { return new Promise(function (ok) { var i = new Image(); i.onload = function () { ok(i); }; i.onerror = function () { ok(null); }; i.src = '/img/mark.png'; }); }
  S.draw = function (x, r) {
    var F = '"Anek Bangla","Noto Sans Bengali",sans-serif';
    var fonts = document.fonts && document.fonts.load ? Promise.all(['400', '600', '800'].map(function (w) { return document.fonts.load(w + ' 30px "Anek Bangla"', 'রেজাল্ট'); })).catch(function () {}) : null;
    return Promise.all([logo(), fonts]).then(function (z) {
      var c = document.createElement('canvas'), W = c.width = 1240, T = c.height = 1754, g = c.getContext('2d'), y;
      function text(t, X, Y, size, w, col, al, max) {
        g.fillStyle = col || '#0f1f3d'; g.textAlign = al || 'left'; t = String(t == null ? '' : t); size = size || 30;
        do { g.font = (w || 400) + ' ' + size + 'px ' + F; } while (max && g.measureText(t).width > max && --size > 14);
        g.fillText(t, X, Y);
      }
      function box(X, Y, w, h, col) { g.fillStyle = col; g.beginPath(); if (g.roundRect) g.roundRect(X, Y, w, h, 18); else g.rect(X, Y, w, h); g.fill(); }
      g.fillStyle = '#fff'; g.fillRect(0, 0, W, T);
      g.fillStyle = '#0f1f3d'; g.fillRect(0, 0, W, 170);
      if (z[0]) g.drawImage(z[0], 70, 50, 70 * z[0].width / z[0].height, 70);
      text('DreamRise', 160, 103, 48, 800, '#fff'); text('রেজাল্ট শিট', W - 70, 100, 38, 600, '#b8c7e3', 'right');
      text(x.name, W / 2, 260, 46, 800, '', 'center', W - 140);
      text(DR.label(x.start) + ' · ' + bn(x.minutes) + ' মিনিট · ' + bn(x.totalQ) + 'টি প্রশ্ন', W / 2, 310, 28, 400, '#64748b', 'center', W - 140);
      box(70, 350, W - 140, 150, '#f3f6fb');
      text('নাম', 105, 400, 24, 400, '#64748b'); text(r.name || '', 105, 455, 38, 800, '', 'left', 540);
      text('মোবাইল', 690, 400, 24, 400, '#64748b'); text(r.phone || '', 690, 453, 30, 600);
      text('জেলা', 960, 400, 24, 400, '#64748b'); text(r.district || '—', 960, 453, 30, 600, '', 'left', 180);
      var pct = r.fullMarks ? Math.max(0, r.score / r.fullMarks * 100) : 0, ranked = r.rank && DR.rankOpen(x) && x.rankMode !== 'never', cw = (W - 140 - 40) / 3;
      [['প্রাপ্ত নম্বর', DR.num(r.score) + ' / ' + DR.num(r.fullMarks)], ['শতকরা', DR.num(pct) + '%'], ['মেধাক্রম', ranked ? bn(r.rank) + ' / ' + bn(r.outOf) : r.practice ? 'অনুশীলন' : '—']].forEach(function (b, i) {
        var X = 70 + i * (cw + 20); box(X, 530, cw, 165, i ? '#eef4ff' : '#1a6fd1');
        text(b[0], X + cw / 2, 580, 26, 400, i ? '#475569' : '#dbeafe', 'center'); text(b[1], X + cw / 2, 652, 54, 800, i ? '#0f1f3d' : '#fff', 'center', cw - 30);
      });
      y = 755;
      text('সঠিক ' + bn(r.correct) + '      ভুল ' + bn(r.wrong) + '      উত্তর দেয়নি ' + bn(r.blank), 70, y, 30, 600);
      if (r.pass === true || r.pass === false) text(r.pass ? '✓ পাস' : '✗ ফেল', W - 70, y, 36, 800, r.pass ? '#166534' : '#991b1b', 'right');
      function table(title, head, rows) {
        if (!rows.length || y > T - 260) return;
        y += 75; text(title, 70, y, 30, 800); y += 22;
        var cols = [70, 720, 890, 1050], rh = Math.min(56, Math.max(30, (T - 130 - y) / (rows.length + 1.5))), fs = Math.min(27, rh * .55);
        g.fillStyle = '#e8f0fb'; g.fillRect(70, y, W - 140, rh); head.forEach(function (t, i) { text(t, cols[i] + 16, y + rh * .68, fs, 600, '#1a4f9c'); }); y += rh;
        rows.forEach(function (row) { row.forEach(function (t, i) { text(t, cols[i] + 16, y + rh * .68, fs, i ? 400 : 600, '', 'left', i ? 150 : 620); }); y += rh; g.fillStyle = '#e2e8f0'; g.fillRect(70, y, W - 140, 1.5); });
      }
      table('নম্বরের ভাগ', ['অংশ', 'পেয়েছে', 'পূর্ণমান', ''], (r.parts || []).length ? [['MCQ', DR.num(r.mcq), DR.num(r.mcqFull), '']].concat(r.parts.map(function (p) { return [p.t, p.score == null ? '—' : DR.num(p.score), p.full ? DR.num(p.full) : 'বাড়তি', p.pass === false ? 'ফেল' : p.pass ? 'পাস' : '']; })) : []);
      table('সাবজেক্ট অনুযায়ী', ['সাবজেক্ট', 'নম্বর', 'সঠিক', 'ভুল'], (r.secs || []).filter(function (s) { return s.title; }).map(function (s) { return [s.title + (s.pass === false ? ' (ফেল)' : ''), DR.num(s.score), bn(s.correct), bn(s.wrong)]; }));
      g.fillStyle = '#e2e8f0'; g.fillRect(70, T - 100, W - 140, 2);
      text(location.host, 70, T - 55, 24, 400, '#64748b'); text('তৈরি: ' + DR.label(DR.nowS()), W - 70, T - 55, 24, 400, '#64748b', 'right');
      return c;
    });
  };
})();
