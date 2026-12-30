/* Admin question bank: every question of every exam; pick some → new exam, answer book (PDF) or Excel file. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn, A = DR.Admin, C = A.x;
  var bank = null, pick = {}, F = { ex: '', sub: '', q: '' }, shown = 60;

  function norm(s) { return DR.name(s).toLowerCase().replace(/[\s।?.,:;'"‘’“”()\-–—]+/g, ''); }
  // same question in two exams appears once (the newest copy)
  A.bankBuild = function (exams, docs) {
    var seen = {}, out = [];
    exams.forEach(function (x, i) {
      var q = (docs[i][0] || {}).q || [], key = docs[i][1] || { k: [], x: [] }, title = {};
      (x.sections || []).forEach(function (s) { title[s.n] = s.title; });
      q.forEach(function (z, j) {
        var fp = norm(z.t) + '|' + z.o.map(norm).slice().sort().join('|') + '|' + (z.img || ''), old = seen[fp];
        if (old) { old.exams.push(x._id); return; }
        out.push(seen[fp] = { id: x._id + ':' + z.id, exams: [x._id], exam: x.name, t: z.t || '', o: z.o, img: z.img || '', k: key.k[j], x: (key.x || [])[j] || '', sub: title[z.s || 1] || '' });
      });
    });
    return out;
  };
  // chosen questions grouped by subject → { q, sections } in the editor's format
  A.bankPack = function (list) {
    var secs = [], by = {};
    list.forEach(function (z) { var t = z.sub || 'অন্যান্য'; if (!by[t]) secs.push(by[t] = { n: secs.length + 1, title: t, pass: 0, list: [] }); by[t].list.push(z); });
    if (secs.length === 1 && !list[0].sub) secs[0].title = '';
    var q = []; secs.forEach(function (s) { s.list.forEach(function (z) { q.push({ t: z.t, o: z.o.slice(), img: z.img, s: s.n, k: z.k, x: z.x }); }); delete s.list; });
    return { q: q, sections: secs };
  };
  A.bank = function () {
    if (bank) { view(); return; }
    C.body(DR.scene('fetch', 'প্রশ্ন ব্যাংক খোলা হচ্ছে…'));
    var ex = C.data().exams.filter(function (x) { return x.totalQ; });
    Promise.all(ex.map(function (x) { return Promise.all([API.get('examQ/' + x._id), API.get('examKey/' + x._id)]); })).then(function (r) {
      bank = A.bankBuild(ex, r); if (C.tab() === 'bank') view();
    }).catch(function (e) { if (C.tab() === 'bank') C.body('<div class="card">' + esc(DR.msg(e)) + '</div>'); });
  };
  function match() {
    var q = DR.en(F.q).toLowerCase().trim();
    return bank.filter(function (z) { return (!F.ex || z.exams.indexOf(F.ex) >= 0) && (!F.sub || z.sub === F.sub) && (!q || DR.en(z.t + ' ' + z.o.join(' ') + ' ' + z.x).toLowerCase().indexOf(q) >= 0); });
  }
  function picked() { return bank.filter(function (z) { return pick[z.id]; }); }
  function view() {
    var subs = {}; bank.forEach(function (z) { if (z.sub) subs[z.sub] = (subs[z.sub] || 0) + 1; });
    C.body('<div class="card"><h2>প্রশ্ন ব্যাংক (' + bn(bank.length) + 'টি)</h2><p class="mut small">সব পরীক্ষার প্রশ্ন, একই প্রশ্ন একবারই। বেছে নিয়ে নতুন পরীক্ষা বা বই বানান।</p>' +
      '<div class="arow"><input class="inp" id="bkQ" placeholder="প্রশ্ন, অপশন বা ব্যাখ্যায় খুঁজুন" value="' + esc(F.q) + '"><select class="inp" id="bkS" aria-label="সাবজেক্ট"><option value="">সব সাবজেক্ট</option>' + Object.keys(subs).sort().map(function (s) { return '<option value="' + esc(s) + '">' + esc(s) + ' (' + bn(subs[s]) + ')</option>'; }).join('') + '</select>' +
      '<select class="inp" id="bkE" aria-label="পরীক্ষা"><option value="">সব পরীক্ষা</option>' + C.data().exams.filter(function (x) { return x.totalQ; }).map(function (x) { return '<option value="' + x._id + '">' + esc(x.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="acts"><button class="btn ghost sm" type="button" id="bkAll">ফিল্টারের সব বাছুন</button><span class="arow"><input class="inp" id="bkN" type="number" min="1" value="25" style="flex:0 0 80px;padding:7px 10px" aria-label="কয়টা"><button class="btn ghost sm" type="button" id="bkRnd">🎲 এলোমেলোভাবে এতগুলো যোগ</button></span><button class="btn ghost sm" type="button" id="bkClr">বাছাই মুছুন</button><button class="btn ghost sm" type="button" id="bkRe">🔄 নতুন করে আনুন</button></div>' +
      '<div id="bkList" style="margin-top:10px"></div><div class="bankbar"><b id="bkCnt"></b><div class="acts" style="margin-top:6px"><button class="btn pri sm" type="button" id="bkNew">📝 নতুন পরীক্ষা বানান</button><button class="btn ghost sm" type="button" id="bkBook">📖 বই / PDF</button><button class="btn ghost sm" type="button" id="bkCsv">⬇️ Excel (CSV)</button></div></div></div>');
    $('bkS').value = F.sub; $('bkE').value = F.ex;
    if ($('bkS').value !== F.sub) { F.sub = ''; $('bkS').value = ''; }
    $('bkQ').oninput = function () { F.q = this.value; shown = 60; list(); };
    $('bkS').onchange = function () { F.sub = this.value; shown = 60; list(); };
    $('bkE').onchange = function () { F.ex = this.value; shown = 60; list(); };
    $('bkAll').onclick = function () { match().forEach(function (z) { pick[z.id] = 1; }); list(); };
    $('bkClr').onclick = function () { pick = {}; list(); };
    $('bkRe').onclick = function () { bank = null; A.bank(); };
    $('bkRnd').onclick = function () {
      var n = Math.max(1, Number($('bkN').value) || 0), L = DR.shuffle(match().filter(function (z) { return !pick[z.id]; }), String(Date.now())).slice(0, n);
      L.forEach(function (z) { pick[z.id] = 1; }); list();
      DR.toast(L.length < n ? 'এই ফিল্টারে আর ' + bn(L.length) + 'টিই ছিল, সব যোগ হয়েছে' : '✅ ' + bn(n) + 'টি যোগ হয়েছে');
    };
    $('bkList').onchange = function (e) { var id = e.target.getAttribute('data-pk'); if (id) { if (e.target.checked) pick[id] = 1; else delete pick[id]; count(); } };
    $('bkList').onclick = function (e) { if (e.target.id === 'bkMore') { shown += 100; list(); } };
    $('bkNew').onclick = function () { var p = A.bankPack(picked()); bank = null; C.newExam(p.q, p.sections); };
    $('bkBook').onclick = book;
    $('bkCsv').onclick = function () {
      var p = A.bankPack(picked()), t = {}; p.sections.forEach(function (s) { t[s.n] = s.title; });
      DR.Print.csv('question bank', ['Q.No', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Explanation', 'Subject', 'Section', '', 'Image'], p.q.map(function (z, i) { return [i + 1, z.t, z.o[0], z.o[1], z.o[2], z.o[3], 'ABCD'[z.k] || '', z.x, t[z.s], z.s, '', z.img]; }));
    };
    list();
  }
  function count() {
    var n = picked().length; $('bkCnt').textContent = bn(n) + 'টি প্রশ্ন বাছা হয়েছে';
    ['bkNew', 'bkBook', 'bkCsv'].forEach(function (i) { $(i).disabled = !n; });
  }
  function list() {
    var L = match();
    $('bkList').innerHTML = '<p class="mut small">এই ফিল্টারে ' + bn(L.length) + 'টি</p>' + (L.slice(0, shown).map(function (z) {
      return '<label class="prevq bankq"><input type="checkbox" data-pk="' + esc(z.id) + '"' + (pick[z.id] ? ' checked' : '') + '><div><b>' + esc(z.t || '(ছবির প্রশ্ন)') + '</b>' + (z.img ? ' <span class="chip gray">🖼 ছবি</span>' : '') +
        '<ol type="a">' + z.o.map(function (o, j) { return '<li class="' + (j === z.k ? 'c' : '') + '">' + esc(o) + (j === z.k ? ' ✓' : '') + '</li>'; }).join('') + '</ol><div class="hint">' + esc([z.sub, z.exam].filter(Boolean).join(' · ')) + (z.exams.length > 1 ? ' · ' + bn(z.exams.length) + ' পরীক্ষায় এসেছে' : '') + '</div></div></label>';
    }).join('') || '<div class="empty">কিছু পাওয়া যায়নি।</div>') + (L.length > shown ? '<button class="btn ghost full" type="button" id="bkMore">আরও দেখুন (' + bn(L.length - shown) + 'টি বাকি)</button>' : '');
    count();
  }
  function book() {
    DR.modal('<h2>বই / PDF</h2><label class="f" for="bbT">বইয়ের নাম</label><input class="inp" id="bbT" value="DreamRise প্রশ্ন ব্যাংক"><p class="hint">পরের পাতায় বই-স্টাইল, ব্যাখ্যাসহ বা ছাড়া, আর সাবজেক্ট বেছে প্রিন্ট বা PDF করা যাবে।</p><div class="acts"><button class="btn pri" type="button" id="bbGo">খুলুন</button></div>', function () {
      $('bbGo').onclick = function () {
        var p = A.bankPack(picked()), t = DR.name($('bbT').value) || 'DreamRise প্রশ্ন ব্যাংক'; DR.closeModal();
        DR.Print.chooser({ name: t, bookTitle: t, posMark: 1, negMark: 0, sections: p.sections }, p.q, { k: p.q.map(function (z) { return z.k; }), x: p.q.map(function (z) { return z.x; }) });
      };
    });
  }
})();
