/* Admin: results table, written/additional marks entry, statistics and question-wise analysis. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn, A = DR.Admin, C = A.x;
  function fail(e) { C.body('<div class="card">' + esc(DR.msg(e)) + '</div>'); }
  function top(x, title, id) { return '<div class="arow"><button class="btn ghost sm" id="' + id + '" type="button">← পরীক্ষার তালিকা</button><h2 style="margin:0;flex:1">' + esc(x.name) + ' — ' + title + '</h2></div>'; }
  A.pct = function (r) { return r.fullMarks ? Math.max(0, r.score / r.fullMarks * 100) : 0; };

  // ───────── results ─────────
  A.results = function (x) {
    C.body(DR.scene('grade', 'রেজাল্ট আনা হচ্ছে…'));
    Promise.all([API.query('results', [['examId', '==', x._id]]), API.query('attempts', [['examId', '==', x._id], ['status', '==', 'active']])]).then(function (r) {
      DR.rankList(r[0]);
      var list = r[0].sort(function (a, b) { return (a._rank || 1e9) - (b._rank || 1e9) || (b._listed ? 1 : 0) - (a._listed ? 1 : 0) || b.score - a.score; });
      var parts = x.partsOn ? x.parts || [] : [], st = {}, gs = {};
      list.forEach(function (p) { if (p.phone) (p.guest ? gs : st)[p.phone] = 1; });
      var head = ['মেধাক্রম', 'নাম', 'জেলা', 'মোবাইল', 'নম্বর', 'সঠিক', 'ভুল', 'বাদ', 'সময় (মি.)'].concat(parts.length ? ['MCQ'].concat(parts.map(function (p) { return p.t; })) : []).concat(['উৎস', 'ধরন']);
      var rows = list.map(function (p) {
        var both = st[p.phone] && gs[p.phone] ? ' ⚠️ একই নম্বরে লগইন ও বাইরের দুটোই' : '';
        return [p._rank || '—', p.name + (p.guest ? ' (বাইরের)' : ''), p.district, p.phone, p.score, p.correct, p.wrong, p.blank, p.durMin != null ? p.durMin : '']
          .concat(parts.length ? [p.mcq != null ? p.mcq : p.score].concat(parts.map(function (_, i) { var z = (p.parts || [])[i]; return z && z.score != null ? z.score : ''; })) : [])
          .concat([p.source || '', (p.practice ? 'অনুশীলন' : p._listed ? 'মেধাতালিকায়' : 'বাদ (একই নম্বরে আগে দিয়েছে)') + both]);
      });
      C.body('<div class="card">' + top(x, 'রেজাল্ট', 'rsBack') +
        '<p class="mut small">মোট ' + bn(list.length) + ' জন · এখন পরীক্ষা দিচ্ছে ' + bn(r[1].length) + ' জন' + (DR.rankOpen(x) ? '' : ' · মেধাক্রম ছাত্রদের কাছে এখনো প্রকাশ হয়নি') + '</p>' +
        '<div class="arow"><input class="inp" id="rsQ" placeholder="নাম, জেলা বা মোবাইল দিয়ে খুঁজুন"><button class="btn ghost sm" id="rsCsv" type="button">⬇️ CSV (Excel)</button><button class="btn ghost sm" id="rsPrint" type="button">🖨️ প্রিন্ট / PDF</button><button class="btn ghost sm" id="rsHub" type="button">🔁 এখনই হিসাব</button></div>' +
        '<div class="tblw" style="margin-top:10px"><table class="tbl" id="rsT"></table></div></div>');
      rows.forEach(function (r2, i) { r2.at = i; });
      function draw(q) {
        q = DR.en(q || '').toLowerCase();
        $('rsT').innerHTML = '<tr>' + head.map(function (c) { return '<th>' + esc(c) + '</th>'; }).join('') + '<th></th></tr>' + rows.filter(function (r2) { return !q || r2.join(' ').toLowerCase().indexOf(q) >= 0; }).map(function (r2) {
          return '<tr>' + r2.slice(0, head.length).map(function (c, i) { return '<td>' + (i === 4 ? '<b>' + DR.num(c) + '</b>' : esc(typeof c === 'number' ? bn(c) : c)) + '</td>'; }).join('') + '<td><button class="btn ghost sm" type="button" data-drop="' + r2.at + '">বাতিল</button></td></tr>';
        }).join('');
      }
      draw('');
      $('rsT').onclick = function (e) {
        var i = e.target.getAttribute('data-drop'); if (i === null) return; var z = list[Number(i)];
        DR.confirm('<h2>এই জমা বাতিল করবেন?</h2><p><b>' + esc(z.name) + '</b> · ' + esc(z.phone) + ' · নম্বর ' + DR.num(z.score) + '</p><p>অন্য কেউ এই নম্বর ব্যবহার করে থাকলে বাতিল করুন। উত্তর ও ফল স্থায়ীভাবে মুছে যাবে, আর নম্বরটা দিয়ে আবার পরীক্ষা দেওয়া যাবে।</p>', 'বাতিল করুন', function () {
          DR.toast('বাতিল হচ্ছে…', 8000);
          API.hub('dropAttempt', { examId: x._id, uid: z.uid }).then(function (h) { if (!h || !h.ok) throw new Error((h && h.message) || ''); DR.toast('✅ বাতিল হয়েছে'); A.results(x); }).catch(function (er) { DR.toast('⚠️ ' + DR.msg(er), 5000); });
        }, true);
      };
      var cols = 9 + (parts.length ? parts.length + 1 : 0);
      $('rsQ').oninput = function () { draw(this.value); };
      $('rsBack').onclick = C.render;
      $('rsCsv').onclick = function () { DR.Print.csv(x.name + ' result', head, rows); };
      $('rsPrint').onclick = function () { DR.Print.table(x.name + ' — রেজাল্ট', 'মোট ' + bn(list.length) + ' জন', head.slice(0, cols), rows.map(function (r2) { return r2.slice(0, cols); })); };
      $('rsHub').onclick = function () { API.hub('grade', { examId: x._id, force: true }).then(function (h) { if (h && h.ok === false) throw new Error(h.message); DR.toast('✅ হিসাব হয়েছে'); A.results(x); }).catch(function (e) { DR.toast(DR.msg(e)); }); };
    }).catch(fail);
  };

  // ───────── written / viva / bonus marks ─────────
  A.marks = function (x) {
    if (!(x.parts || []).length) { setup(x); return; }
    C.body(DR.scene('fetch', 'পরীক্ষার্থীদের তালিকা আনা হচ্ছে…'));
    Promise.all([API.query('results', [['examId', '==', x._id]]), API.get('marks/' + x._id)]).then(function (r) {
      DR.rankList(r[0]);
      var parts = x.parts, m = (r[1] && r[1].m) || {}, changed = {};
      DR.guard = function () { return Object.keys(changed).length ? '<h2>সেভ না করে যাবেন?</h2><p>বসানো নতুন নম্বরগুলো হারিয়ে যাবে।</p>' : ''; };
      // only the attempts that count for merit; practice and repeat attempts carry no written marks
      var L = r[0].filter(function (z) { return z._rank; }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name)); });
      function old(uid, i) { var v = (m[uid] || {})['p' + (i + 1)]; return v == null ? '' : v; }
      C.body('<div class="card">' + top(x, 'লিখিত ও অন্যান্য নম্বর', 'mkBack') +
        '<p class="mut small">' + parts.map(function (p) { return esc(p.t) + ': ' + (p.full ? 'পূর্ণমান ' + DR.num(p.full) : 'বাড়তি নম্বর') + (p.pass ? ', পাস ' + DR.num(p.pass) : ''); }).join(' · ') + ' · ঘর খালি মানে নম্বর বসানো হয়নি (হিসাবে ০)</p>' +
        '<details><summary class="small">Excel / Sheet থেকে একসাথে পেস্ট করবেন?</summary><p class="hint">প্রতি লাইনে: মোবাইল, তারপর ' + parts.map(function (p) { return esc(p.t); }).join(', ') + '</p><textarea class="inp" id="mkP" placeholder="01712345678, 32"></textarea><button class="btn ghost sm" type="button" id="mkPGo" style="margin-top:6px">ঘরে বসান</button><div class="hint" id="mkPMsg"></div></details>' +
        '<div class="arow" style="margin-top:10px"><input class="inp" id="mkQ" placeholder="নাম বা মোবাইল দিয়ে খুঁজুন"><label class="cbx"><input type="checkbox" id="mkE"> শুধু যাদের বাকি</label></div>' +
        (L.length ? '<div class="tblw" style="margin-top:10px"><table class="tbl" id="mkT"><tr><th>নাম</th><th>মোবাইল</th><th>MCQ</th>' + parts.map(function (p) { return '<th>' + esc(p.t) + '</th>'; }).join('') + '</tr>' + L.map(function (z) {
          return '<tr data-mk="' + esc(z.uid) + '"><td>' + esc(z.name) + (z.guest ? ' <span class="mut small">(বাইরের)</span>' : '') + '</td><td>' + esc(z.phone) + '</td><td>' + DR.num(z.mcq != null ? z.mcq : z.score) + '</td>' +
            parts.map(function (p, i) { return '<td><input class="inp mk" inputmode="decimal" aria-label="' + esc(z.name + ' ' + p.t) + '" data-i="' + i + '" value="' + esc(old(z.uid, i)) + '"></td>'; }).join('') + '</tr>';
        }).join('') + '</table></div>' : '<div class="empty">এখনো কেউ মেধাতালিকার পরীক্ষা দেয়নি।</div>') +
        '<div class="bankbar"><label class="cbx"><input type="checkbox" id="mkOn"' + (x.partsOn ? ' checked' : '') + '> ফলাফল ও মেধাতালিকায় যোগ করুন</label><div class="hint">সব খাতা দেখা শেষ হলে টিক দিন। টিক না দিলে নম্বর শুধু জমা থাকবে, ছাত্ররা দেখবে না।</div><div class="err" id="mkErr"></div>' +
        '<div class="acts"><button class="btn pri" type="button" id="mkSave">💾 সেভ করুন</button><button class="btn ghost" type="button" id="mkSet">ভাগ বদলান</button></div></div></div>');
      var trs = [].slice.call(document.querySelectorAll('[data-mk]'));
      function check(inp) {
        var v = DR.en(inp.value).trim(), p = parts[Number(inp.getAttribute('data-i'))], uid = inp.closest('tr').getAttribute('data-mk'), n = Number(v);
        var bad = v !== '' && (!isFinite(n) || (p.full > 0 && (n > p.full || n < 0)) || Math.abs(n) > 1000);
        inp.classList.toggle('bad', bad);
        var k = 'p' + (Number(inp.getAttribute('data-i')) + 1), c = changed[uid] || (changed[uid] = {});
        if (String(old(uid, Number(inp.getAttribute('data-i')))) === v) delete c[k]; else c[k] = v === '' ? null : n;
        if (!Object.keys(c).length) delete changed[uid];
        $('mkErr').textContent = '';
      }
      function filter() {
        var q = DR.en($('mkQ').value).toLowerCase(), only = $('mkE').checked;
        trs.forEach(function (tr) {
          var empty = [].some.call(tr.querySelectorAll('.mk'), function (i) { return !i.value.trim(); });
          tr.classList.toggle('hide', (q && tr.cells[0].textContent.toLowerCase().indexOf(q) < 0 && tr.cells[1].textContent.indexOf(q) < 0) || (only && !empty));
        });
      }
      trs.forEach(function (tr) {
        tr.addEventListener('input', function (e) { check(e.target); });
        tr.addEventListener('keydown', function (e) {           // Enter → same column, next student
          if (e.key !== 'Enter') return; var n = tr.nextElementSibling; while (n && n.classList.contains('hide')) n = n.nextElementSibling;
          if (n) { var t = n.querySelector('[data-i="' + e.target.getAttribute('data-i') + '"]'); t.focus(); t.select(); }
        });
      });
      $('mkQ').oninput = filter; $('mkE').onchange = filter;
      function leave(go) { if (Object.keys(changed).length) DR.confirm('<h2>সেভ না করে যাবেন?</h2><p>বসানো নতুন নম্বরগুলো হারিয়ে যাবে।</p>', 'হ্যাঁ', go); else go(); }
      $('mkBack').onclick = function () { leave(C.render); };
      $('mkSet').onclick = function () { leave(function () { setup(x); }); };
      $('mkPGo').onclick = function () {
        var by = {}, ok = 0, miss = [];
        L.forEach(function (z, i) { by[z.phone] = trs[i]; });
        $('mkP').value.split(/\r?\n/).forEach(function (l) {
          if (!l.trim()) return;
          var c = l.split(/\t|,/).map(function (s) { return s.trim(); }), tr = by[DR.phone(c[0])];
          if (!tr) { miss.push(c[0]); return; }
          [].forEach.call(tr.querySelectorAll('.mk'), function (inp, i) { if (c[i + 1] !== undefined && c[i + 1] !== '') { inp.value = DR.en(c[i + 1]); check(inp); } });
          ok++;
        });
        $('mkPMsg').textContent = '✅ ' + bn(ok) + ' জনের ঘরে বসেছে' + (miss.length ? ' · পাওয়া যায়নি: ' + miss.join(', ') : '') + '। এবার সেভ করুন।';
      };
      $('mkSave').onclick = function () {
        var b = this, on = $('mkOn').checked, n = Object.keys(changed).length;
        $('mkErr').className = 'err'; $('mkErr').textContent = '';
        if (document.querySelector('.mk.bad')) { $('mkErr').textContent = 'লাল ঘরের নম্বর ঠিক নেই (পূর্ণমানের বেশি, বা সংখ্যা নয়)।'; return; }
        if (!n && on === !!x.partsOn) { $('mkErr').textContent = 'নতুন কিছু বদলানো হয়নি।'; return; }
        b.disabled = true; b.textContent = 'সেভ হচ্ছে…';
        var ops = [{ op: 'set', path: 'exams/' + x._id, data: { partsOn: on, updatedAt: API.now() }, merge: true }];
        if (n) ops.push({ op: 'set', path: 'marks/' + x._id, data: { m: changed, updatedAt: API.now() }, merge: true });
        API.batch(ops).then(function () {
          var was = x.partsOn; x.partsOn = on;
          if (!on && !was) return { ok: true };
          b.textContent = 'সবার ফল আবার হিসাব হচ্ছে…';
          return API.hub('regrade', { examId: x._id }).then(function (h) { if (!h || !h.ok) throw new Error((h && h.message) || ''); }).catch(function (e) { throw new Error('নম্বর সেভ হয়েছে, কিন্তু ফল হিসাব হয়নি (' + DR.msg(e) + ')। পরীক্ষার তালিকা থেকে "🔁 আবার হিসাব" চাপুন।'); });
        }).then(function () { DR.toast(on ? '✅ সেভ হয়েছে, ফলাফলে যোগ হয়েছে' : '✅ সেভ হয়েছে'); A.marks(x); }).catch(function (e) { b.disabled = false; b.textContent = '💾 সেভ করুন'; $('mkErr').textContent = DR.msg(e); });
      };
    }).catch(fail);
  };
  function setup(x) {
    DR.modal('<h2>MCQ-এর বাইরের নম্বর</h2><p class="hint">প্রতি লাইনে: নাম | পূর্ণমান | পাস নম্বর (ঐচ্ছিক)। পূর্ণমান ০ দিলে বাড়তি (বোনাস) নম্বর। নম্বর বসানো থাকলে লাইনের ক্রম বদলাবেন না।</p><textarea class="inp" id="ptT" placeholder="লিখিত | 40 | 16">' + esc(A.partsText(x.parts)) + '</textarea><div class="err" id="ptE"></div><div class="acts"><button class="btn pri" type="button" id="ptGo">ঠিক আছে</button></div>', function () {
      $('ptGo').onclick = function () {
        var p = A.parseParts($('ptT').value), b = this;
        if (p.err || !p.list.length) { $('ptE').textContent = p.err || 'অন্তত একটা লাইন লিখুন।'; return; }
        b.disabled = true;
        API.update('exams/' + x._id, { parts: p.list, updatedAt: API.now() }).then(function () {
          x.parts = p.list; DR.closeModal();
          if (x.partsOn) API.hub('regrade', { examId: x._id }).catch(function () { DR.toast('"🔁 আবার হিসাব" চাপুন', 5000); });
          A.marks(x);
        }, function (e) { b.disabled = false; $('ptE').textContent = DR.msg(e); });
      };
    });
  }

  // ───────── statistics + question-wise analysis ─────────
  A.stats = function (x) {
    C.body(DR.scene('grade', 'উত্তর বিশ্লেষণ হচ্ছে…'));
    Promise.all([API.get('examQ/' + x._id), API.get('examKey/' + x._id), API.query('attempts', [['examId', '==', x._id], ['status', '==', 'submitted']]), API.query('results', [['examId', '==', x._id]])]).then(function (r) {
      var q = (r[0] || {}).q || [], key = r[1] || { k: [] }, atts = r[2].filter(function (a) { return !a.practice; }), R = DR.rankList(r[3]);
      var n = atts.length || 1;
      var rows = q.map(function (qq, i) {
        var c = [0, 0, 0, 0], blank = 0;
        atts.forEach(function (a) { var v = (a.answers || {})[qq.id]; if (v === undefined) blank++; else c[v]++; });
        var k = key.k[i], wrongIdx = -1, wrongMax = 0;
        c.forEach(function (v, j) { if (j !== k && v > wrongMax) { wrongMax = v; wrongIdx = j; } });
        return { i: i, t: qq.t || ('প্রশ্ন ' + (i + 1)), k: k, right: c[k] / n * 100 || 0, wrong: atts.length ? (n - blank - (c[k] || 0)) / n * 100 : 0, blank: blank / n * 100, top: wrongIdx >= 0 ? DR.LBL[wrongIdx] + ') ' + qq.o[wrongIdx] : '—' };
      }).sort(function (a, b) { return b.wrong - a.wrong; });
      var h = '<div class="card">' + top(x, 'বিশ্লেষণ', 'stBack');
      if (R.length) {
        var s = R.map(function (z) { return z.score; }).sort(function (a, b) { return a - b; }), N = s.length, sum = s.reduce(function (a, b) { return a + b; }, 0);
        var med = N % 2 ? s[(N - 1) / 2] : (s[N / 2 - 1] + s[N / 2]) / 2, judged = R.filter(function (z) { return z.pass === true || z.pass === false; });
        var tiles = [[bn(N), 'মেধাতালিকায়'], [DR.num(sum / N), 'গড় নম্বর'], [DR.num(med), 'মাঝামাঝি (median)'], [DR.num(s[N - 1]), 'সর্বোচ্চ'], [DR.num(s[0]), 'সর্বনিম্ন']];
        if (judged.length) tiles.push([DR.num(judged.filter(function (z) { return z.pass; }).length / judged.length * 100) + '%', 'পাসের হার']);
        var subs = DR.subjects(R);
        h += '<div class="stats s6" style="margin-top:12px">' + tiles.map(function (t) { return '<div class="stat"><b>' + t[0] + '</b><span>' + t[1] + '</span></div>'; }).join('') + '</div>' +
          '<h3>কে কত পেয়েছে</h3>' + DR.Fx.histogram(R.map(A.pct)) +
          (subs.length ? '<h3>সাবজেক্ট অনুযায়ী সঠিক উত্তর (দুর্বলটা আগে)</h3>' + DR.Fx.bars(subs) : '');
      } else h += '<div class="empty">মেধাতালিকার কোনো ফল এখনো নেই।</div>';
      h += '</div><div class="card"><h2>প্রশ্নভিত্তিক</h2><p class="mut small">' + bn(atts.length) + ' জনের উত্তর থেকে · সবচেয়ে বেশি ভুল হওয়া প্রশ্ন ওপরে · ৫০%-এর বেশি ভুল হলে লাল</p><div class="tblw"><table class="tbl"><tr><th>#</th><th>প্রশ্ন</th><th>উত্তর</th><th>সঠিক</th><th>ভুল</th><th>বাদ</th><th>বেশি বাছা ভুল</th></tr>' +
        rows.map(function (z) { return '<tr' + (z.wrong >= 50 ? ' class="hl"' : '') + '><td>' + bn(z.i + 1) + '</td><td style="min-width:160px">' + esc(z.t) + '</td><td>' + (DR.LBL[z.k] || '—') + '</td><td>' + DR.num(z.right) + '%</td><td>' + DR.num(z.wrong) + '%</td><td>' + DR.num(z.blank) + '%</td><td>' + esc(z.top) + '</td></tr>'; }).join('') + '</table></div></div>';
      C.body(h);
      $('stBack').onclick = C.render;
    }).catch(fail);
  };
})();
