/* Admin reports: fail / weak / absent list of one exam, and the long-run report of a batch, with ready WhatsApp messages. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn, A = DR.Admin, C = A.x;
  var limit = 40;

  function hello(name) { return 'আসসালামু আলাইকুম ' + name + ', DreamRise থেকে বলছি। '; }
  function subText(weak) { return weak.map(function (s) { return s.t + ' (' + DR.num(s.p) + '% সঠিক)'; }).join(', '); }
  A.waText = function (o) {      // o: { name, exam, r (result) | null, status, weak, drill }
    if (!o.r) return hello(o.name) + '"' + o.exam + '" পরীক্ষাটা তুমি দাওনি। কোনো সমস্যা হয়ে থাকলে জানাও, আমরা পাশে আছি।';
    return hello(o.name) + '"' + o.exam + '" পরীক্ষায় তুমি ' + DR.num(o.r.fullMarks) + '-এর মধ্যে ' + DR.num(o.r.score) + ' পেয়েছ' + (o.status === 'fail' ? ', পাস নম্বর হয়নি' : '') + '। ' +
      (o.weak.length ? 'যেখানে বেশি সময় দেওয়া দরকার: ' + subText(o.weak) + '। ' : '') +
      (o.drill ? 'ভুল প্রশ্নগুলো এখানে অনুশীলন করতে পারো: ' + location.origin + ' ' : '') + 'কোথাও আটকে গেলে জানাও, আমরা পাশে আছি।';
  };
  // which messages were already opened (this browser only)
  function sent(k) { return (DR.load('dr_wa') || {})[k]; }
  A.waBtn = function (phone, text, key) {
    return '<a class="btn ghost sm' + (sent(key) ? ' sent' : '') + '" target="_blank" rel="noopener" data-wa="' + esc(key) + '" href="https://wa.me/88' + esc(phone) + '?text=' + encodeURIComponent(text) + '">' + (sent(key) ? '✓ খোলা হয়েছে' : 'WhatsApp') + '</a>';
  };
  DR.on($('s-admin'), 'click', function (e) {
    var a = e.target.closest ? e.target.closest('[data-wa]') : null; if (!a) return;
    var m = DR.load('dr_wa') || {}; m[a.getAttribute('data-wa')] = Date.now();
    var ks = Object.keys(m); if (ks.length > 3000) ks.sort(function (p, q) { return m[p] - m[q]; }).slice(0, 1000).forEach(function (k) { delete m[k]; });
    DR.store('dr_wa', m); a.classList.add('sent'); a.textContent = '✓ খোলা হয়েছে';
  });

  // ───────── one exam ─────────
  A.weakRows = function (x, results, students, lim) {
    var R = DR.rankList(results), seen = {}, rows = [];
    results.forEach(function (r) { seen[r.uid] = 1; if (r.phone) seen[r.phone] = 1; });
    R.forEach(function (r) {
      var p = A.pct(r), st = r.pass === false ? 'fail' : p < lim ? 'weak' : ''; if (!st) return;
      rows.push({ name: r.name, phone: r.phone, guest: r.guest, r: r, p: p, status: st, weak: DR.weak([r]) });
    });
    rows.sort(function (a, b) { return (a.status === 'fail' ? 0 : 1) - (b.status === 'fail' ? 0 : 1) || a.p - b.p; });
    if (x.visibility !== 'open' && DR.phase(x) === 'ended') students.forEach(function (s) {
      if (s.status === 'active' && !seen[s._id] && !seen[s.phone] && (s.batches || []).some(function (b) { return (x.batches || []).indexOf(b) >= 0; })) rows.push({ name: s.name, phone: s.phone, r: null, status: 'absent', weak: [] });
    });
    return rows;
  };
  A.weak = function (x) {
    C.body(DR.scene('grade', 'তালিকা তৈরি হচ্ছে…'));
    Promise.all([API.query('results', [['examId', '==', x._id]]), x.visibility === 'open' ? [] : C.students()]).then(function (r) {
      var S = { fail: 'ফেল', weak: 'দুর্বল', absent: 'দেয়নি' }, show = '';
      C.body('<div class="card"><div class="arow"><button class="btn ghost sm" id="wkBack" type="button">← পরীক্ষার তালিকা</button><h2 style="margin:0;flex:1">' + esc(x.name) + ' — ফেল ও দুর্বল</h2></div>' +
        '<div class="arow" style="margin-top:10px"><label class="small" for="wkL">এর কম পেলে দুর্বল (%)</label><input class="inp" id="wkL" type="number" min="1" max="100" value="' + limit + '" style="flex:0 1 90px"><select class="inp" id="wkS" style="flex:0 1 170px" aria-label="ধরন"></select><button class="btn ghost sm" id="wkCsv" type="button">⬇️ CSV</button><button class="btn ghost sm" id="wkPr" type="button">🖨️ প্রিন্ট / PDF</button></div><div id="wkOut"></div></div>');
      var rows;
      function draw() {
        var all = A.weakRows(x, r[0], r[1], limit), c = { fail: 0, weak: 0, absent: 0 };
        all.forEach(function (z) { c[z.status]++; });
        $('wkS').innerHTML = '<option value="">সবাই (' + bn(all.length) + ')</option>' + Object.keys(S).map(function (k) { return '<option value="' + k + '">' + S[k] + ' (' + bn(c[k]) + ')</option>'; }).join('');
        $('wkS').value = show;
        rows = all.filter(function (z) { return !show || z.status === show; });
        $('wkOut').innerHTML = rows.length ? '<p class="mut small">WhatsApp চাপলে বার্তা লেখা অবস্থায় খুলবে, পাঠানোর আগে বদলানো যাবে।</p><div class="tblw"><table class="tbl"><tr><th>নাম</th><th>অবস্থা</th><th>নম্বর</th><th>%</th><th>দুর্বল সাবজেক্ট</th><th></th></tr>' + rows.map(function (z) {
          return '<tr><td>' + esc(z.name) + (z.guest ? ' <span class="mut small">(বাইরের)</span>' : '') + '<br><span class="mut small">' + esc(z.phone) + '</span></td><td><span class="chip ' + { fail: 'neg', weak: 'warn', absent: 'gray' }[z.status] + '">' + S[z.status] + '</span></td><td>' + (z.r ? DR.num(z.r.score) + '/' + DR.num(z.r.fullMarks) : '—') + '</td><td>' + (z.r ? DR.num(z.p) : '—') + '</td><td>' + (esc(subText(z.weak)) || '<span class="mut">—</span>') + '</td>' +
            '<td>' + (DR.phone(z.phone) ? A.waBtn(z.phone, A.waText({ name: z.name, exam: x.name, r: z.r, status: z.status, weak: z.weak, drill: !z.guest && z.r && DR.keyOpen(x) }), x._id + ':' + z.phone) : '') + '</td></tr>';
        }).join('') + '</table></div>' : '<div class="empty">এই তালিকায় কেউ নেই।</div>';
      }
      function flat() { return rows.map(function (z) { return [z.name, z.phone, S[z.status], z.r ? z.r.score : '', z.r ? Math.round(z.p * 10) / 10 : '', subText(z.weak)]; }); }
      var head = ['নাম', 'মোবাইল', 'অবস্থা', 'নম্বর', '%', 'দুর্বল সাবজেক্ট'];
      draw();
      $('wkL').onchange = function () { limit = Math.max(1, Math.min(100, Number(this.value) || 40)); this.value = limit; draw(); };
      $('wkS').onchange = function () { show = this.value; draw(); };
      $('wkBack').onclick = C.render;
      $('wkCsv').onclick = function () { DR.Print.csv(x.name + ' weak list', head, flat()); };
      $('wkPr').onclick = function () { DR.Print.table(x.name + ' — ফেল ও দুর্বল', bn(rows.length) + ' জন', head, flat()); };
    }).catch(function (e) { C.body('<div class="card">' + esc(DR.msg(e)) + '</div>'); });
  };

  // ───────── one batch, all exams ─────────
  A.report = function () {
    var D = C.data();
    C.body('<div class="card"><h2>ব্যাচের রিপোর্ট</h2><select class="inp" id="rpB" aria-label="ব্যাচ"><option value="">— ব্যাচ বেছে নিন —</option>' + D.batches.map(function (b) { return '<option value="' + b._id + '">' + esc(b.name) + '</option>'; }).join('') + '</select><p class="hint">একটা পরীক্ষার ফেল, দুর্বল ও অনুপস্থিতদের তালিকা "পরীক্ষা" ট্যাবের "📉 ফেল ও দুর্বল" বোতামে।</p><div id="rpOut"></div></div>');
    $('rpB').onchange = function () {
      var bid = this.value; if (!bid) { $('rpOut').innerHTML = ''; return; }
      var ex = D.exams.filter(function (x) { return x.status === 'published' && DR.phase(x) === 'ended' && (x.visibility === 'open' || (x.batches || []).indexOf(bid) >= 0); }).sort(function (a, b) { return a.end - b.end; });
      var st = D.students.filter(function (s) { return (s.batches || []).indexOf(bid) >= 0 && s.status === 'active'; });
      if (!ex.length) { $('rpOut').innerHTML = '<p class="mut">এই ব্যাচের কোনো পরীক্ষা এখনো শেষ হয়নি।</p>'; return; }
      $('rpOut').innerHTML = DR.scene('grade', 'রিপোর্ট তৈরি হচ্ছে…');
      Promise.all(ex.map(function (x) { return API.query('results', [['examId', '==', x._id]]); })).then(function (all) {
        if (!$('rpB') || $('rpB').value !== bid) return;
        var by = all.map(function (list) { var m = {}; DR.rankList(list).forEach(function (z) { m[z.phone || z.uid] = z; }); return m; });
        var rows = st.map(function (s) {
          var rs = by.map(function (m) { return m[s.phone] || null; }), p = rs.map(function (r) { return r && r.fullMarks ? Math.round(r.score / r.fullMarks * 1000) / 10 : null; });
          var got = p.filter(function (v) { return v !== null; });
          return { s: s, p: p, att: got.length, miss: p.length - got.length, avg: got.length ? Math.round(got.reduce(function (a, b) { return a + b; }, 0) / got.length * 10) / 10 : null, weak: DR.weak(rs.filter(Boolean)) };
        }).sort(function (a, b) { return (a.avg === null ? -1 : a.avg) - (b.avg === null ? -1 : b.avg); });
        var got = rows.filter(function (r) { return r.avg !== null; }), subs = DR.subjects([].concat.apply([], by.map(function (m) { return st.map(function (s) { return m[s.phone]; }).filter(Boolean); })));
        $('rpOut').innerHTML = (got.length ? '<h3>গড় নম্বরের বণ্টন (' + bn(got.length) + ' জন)</h3>' + DR.Fx.histogram(got.map(function (r) { return r.avg; })) : '') + (subs.length ? '<h3>ব্যাচের সাবজেক্ট (দুর্বলটা আগে)</h3>' + DR.Fx.bars(subs) : '') +
          '<div class="arow"><p class="mut small" style="flex:1">শেষ হওয়া ' + bn(ex.length) + 'টি পরীক্ষা · গড় ৪০%-এর কম বা একটাও না দিলে লাল · দুর্বলরা ওপরে</p><button class="btn ghost sm" type="button" id="rpCsv">⬇️ CSV</button></div><div class="tblw"><table class="tbl"><tr><th>নাম</th><th>দিয়েছে</th><th>দেয়নি</th><th>গড় %</th><th>দুর্বল সাবজেক্ট</th>' +
          ex.map(function (x) { return '<th>' + esc(x.name) + '</th>'; }).join('') + '<th></th></tr>' + rows.map(function (r) {
            var msg = hello(r.s.name) + (r.avg === null ? 'তুমি এখনো কোনো পরীক্ষা দাওনি।' : 'তোমার গড় নম্বর ' + DR.num(r.avg) + '%' + (r.miss ? ', ' + bn(r.miss) + 'টি পরীক্ষা দাওনি' : '') + '।') + (r.weak.length ? ' যেখানে বেশি সময় দেওয়া দরকার: ' + subText(r.weak) + '।' : '') + ' কোথায় সমস্যা হচ্ছে জানাও, আমরা পাশে আছি।';
            return '<tr' + (r.avg === null || r.avg < 40 ? ' class="hl"' : '') + '><td>' + esc(r.s.name) + '<br><span class="mut small">' + esc(r.s.phone) + '</span></td><td>' + bn(r.att) + '</td><td>' + bn(r.miss) + '</td><td><b>' + (r.avg === null ? '—' : DR.num(r.avg)) + '</b></td><td>' + (esc(subText(r.weak)) || '<span class="mut">—</span>') + '</td>' +
              r.p.map(function (v) { return '<td>' + (v === null ? '<span class="mut">—</span>' : DR.num(v)) + '</td>'; }).join('') + '<td>' + A.waBtn(r.s.phone, msg, 'b' + bid + ex.length + ':' + r.s.phone) + '</td></tr>';
          }).join('') + '</table></div>';
        $('rpCsv').onclick = function () { DR.Print.csv(C.bname(bid) + ' report', ['নাম', 'মোবাইল', 'দিয়েছে', 'দেয়নি', 'গড় %', 'দুর্বল সাবজেক্ট'].concat(ex.map(function (x) { return x.name; })), rows.map(function (r) { return [r.s.name, r.s.phone, r.att, r.miss, r.avg, subText(r.weak)].concat(r.p); })); };
      }).catch(function (e) { $('rpOut').textContent = DR.msg(e); });
    };
  };
})();
