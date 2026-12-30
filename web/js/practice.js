/* Practice mode: the questions a student got wrong or left blank, one at a time, with the answer shown right away. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn;
  var P = DR.Practice = {};
  var dash = null, pool = null, loading = false, run = null, F = { sub: '', kind: 'all', n: '20', again: false };

  // Learned questions: kept on the phone and, for logged-in students, in learned/<uid> so every phone agrees.
  // Changes wait in "todo" until a write succeeds.
  function okKey() { var u = API.user(); return 'dr_ok_' + (u ? u.uid : ''); }
  function learned() { return DR.load(okKey()) || {}; }
  function todoKey() { return okKey() + '_todo'; }
  function mark(key, ok) {
    var m = learned(), t = DR.load(todoKey()) || {};
    if (ok) m[key] = 1; else delete m[key];
    t[key] = ok ? 1 : 0; DR.store(okKey(), m); DR.store(todoKey(), t);
    if (Object.keys(t).length >= 10) push();
  }
  function push() {
    var u = API.user(), t = DR.load(todoKey()) || {}, k = todoKey();
    if (!u || u.anon || !Object.keys(t).length) return Promise.resolve();
    return API.batch([{ op: 'set', path: 'learned/' + u.uid, data: { ok: t, at: API.now() }, merge: true }]).then(function () {
      var now = DR.load(k) || {}; Object.keys(t).forEach(function (q) { if (now[q] === t[q]) delete now[q]; }); DR.store(k, now);
    }, function () {});
  }
  function pull() {
    var u = API.user(); if (!u || u.anon) return Promise.resolve();
    return API.get('learned/' + u.uid).then(function (d) {
      var far = (d && d.ok) || {}, m = learned(), t = DR.load(todoKey()) || {};
      Object.keys(m).forEach(function (q) { if (!(q in far) && !(q in t)) t[q] = 1; });     // learned before this was synced
      m = {}; Object.keys(far).forEach(function (q) { if (far[q]) m[q] = 1; });
      Object.keys(t).forEach(function (q) { if (t[q]) m[q] = 1; else delete m[q]; });
      DR.store(okKey(), m); DR.store(todoKey(), t); return push();
    }).catch(function () {});
  }
  window.addEventListener('pagehide', function () { if (run) push(); });

  P.fromPaper = function (ex, q, key, mine) {
    if (!mine || mine.status === 'active') return [];
    var ans = mine.answers || {}, title = {}, out = [];
    (ex.sections || []).forEach(function (s) { title[s.n] = s.title; });
    q.forEach(function (qq, i) {
      var k = key.k[i], a = ans[qq.id], blank = a === undefined || a === null;
      if (k === undefined || k === null || k < 0 || (!blank && Number(a) === Number(k))) return;
      out.push({ key: ex._id + ':' + qq.id, t: qq.t, img: qq.img, o: qq.o, k: Number(k), x: (key.x || [])[i] || '', sub: title[qq.s || 1] || '', exam: ex.name, blank: blank });
    });
    return out;
  };

  // ───────── dashboard tab ─────────
  P.tab = function (d) { dash = d; pool = null; if (!$('dPractice').classList.contains('hide')) P.load(); };
  P.load = function () {
    if (pool) { panel(); return; }
    if (loading) return;
    var L = dash.exams.filter(function (x) { var a = dash.att[x._id]; return a && a.status === 'submitted' && DR.keyOpen(x); }), mine = dash;
    loading = true;
    $('dPractice').innerHTML = DR.scene('fetch', 'তোমার ভুল প্রশ্নগুলো খোঁজা হচ্ছে…');
    pull().then(function () { return Promise.all(L.map(function (x) {
      return Promise.all([API.get('examQ/' + x._id), API.get('examKey/' + x._id)]).then(function (r) {
        return r[0] && r[1] ? P.fromPaper(x, r[0].q || [], r[1], mine.att[x._id]) : [];
      }, function (e) { if (e && e.code === 'permission-denied') return []; throw e; });
    })); }).then(function (r) {
      loading = false; if (mine !== dash) { P.load(); return; }
      pool = [].concat.apply([], r); panel();
    }).catch(function (e) {
      loading = false;
      $('dPractice').innerHTML = '<div class="card empty">' + esc(DR.msg(e)) + '<br><button class="btn ghost sm" type="button" id="prRetry" style="margin-top:10px">আবার চেষ্টা করুন</button></div>';
      $('prRetry').onclick = P.load;
    });
  };
  function chosen() {
    var ok = learned();
    return pool.filter(function (z) { return (!F.sub || z.sub === F.sub) && (F.kind === 'all' || (F.kind === 'blank') === z.blank) && (F.again || !ok[z.key]); });
  }
  function panel() {
    var ok = learned(), done = pool.filter(function (z) { return ok[z.key]; }).length, subs = {};
    // sat, but the answer sheet is still closed: say when its questions will come
    var lock = dash.exams.filter(function (x) { var a = dash.att[x._id]; return a && a.status === 'submitted' && !DR.keyOpen(x); });
    var soon = lock.length ? '<div class="card"><h2>🔒 শীঘ্রই আসবে</h2>' + lock.map(function (x) { return '<div class="small">• <b>' + esc(x.name) + '</b> — ' + (x.keyMode === 'auto' && x.keyPub !== '0' ? DR.label(x.end) + '-এ পরীক্ষা শেষ হলে' : 'অ্যাডমিন উত্তরপত্র খুললে') + '</div>'; }).join('') + '<p class="hint">পরীক্ষা চলা অবস্থায় সঠিক উত্তর দেখানো হয় না, তাই ভুল প্রশ্নগুলো তখন আসে।</p></div>' : '';
    if (!pool.length) {
      var sat = Object.keys(dash.att).length;
      $('dPractice').innerHTML = soon || '<div class="card empty">' + (sat ? 'দারুণ! যে পরীক্ষাগুলো দিয়েছ তাতে অনুশীলনের মতো কোনো ভুল নেই।' : 'তুমি এখনো কোনো পরীক্ষা দাওনি। পরীক্ষা দেওয়ার পর উত্তরপত্র খুললে তোমার ভুল আর বাদ দেওয়া প্রশ্নগুলো এখানে আসবে।<br><br><span class="small">লগইন ছাড়া দিয়ে থাকলে সেখানে <b>' + esc(DR.me.phone) + '</b> নম্বরটাই দিতে হবে।</span>') + '</div>';
      return;
    }
    pool.forEach(function (z) { if (z.sub) subs[z.sub] = (subs[z.sub] || 0) + (ok[z.key] ? 0 : 1); });
    if (F.sub && !(F.sub in subs)) F.sub = '';
    function opt(v, t, cur) { return '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(t) + '</option>'; }
    $('dPractice').innerHTML = '<div class="stats"><div class="stat"><b>' + bn(pool.filter(function (z) { return !z.blank; }).length) + '</b><span>ভুল হয়েছিল</span></div><div class="stat"><b>' + bn(pool.filter(function (z) { return z.blank; }).length) + '</b><span>বাদ দিয়েছিলে</span></div><div class="stat"><b>' + bn(done) + '</b><span>শেখা হয়েছে</span></div></div>' +
      '<div class="card"><h2>ভুল প্রশ্ন অনুশীলন</h2><p class="mut small">টাইমার নেই, নম্বরও বদলাবে না। ঠিক উত্তর দিলে প্রশ্নটা "শেখা হয়েছে" হিসেবে সরে যাবে।</p>' +
      (Object.keys(subs).length ? '<label class="f" for="prSub">সাবজেক্ট</label><select class="inp" id="prSub">' + opt('', 'সব সাবজেক্ট', F.sub) + Object.keys(subs).map(function (s) { return opt(s, s + ' (' + bn(subs[s]) + 'টি বাকি)', F.sub); }).join('') + '</select>' : '') +
      '<div class="row2"><div><label class="f" for="prKind">কোনগুলো</label><select class="inp" id="prKind">' + opt('all', 'ভুল ও বাদ', F.kind) + opt('wrong', 'শুধু ভুল', F.kind) + opt('blank', 'শুধু বাদ', F.kind) + '</select></div>' +
      '<div><label class="f" for="prN">কয়টা</label><select class="inp" id="prN">' + opt('10', '১০টি', F.n) + opt('20', '২০টি', F.n) + opt('50', '৫০টি', F.n) + opt('0', 'সব', F.n) + '</select></div></div>' +
      '<label class="cbx" style="margin-top:10px"><input type="checkbox" id="prAgain"' + (F.again ? ' checked' : '') + '> শেখা হয়ে গেছে এমনগুলোও দাও</label>' +
      '<button class="btn pri full" type="button" id="prStart" style="margin-top:12px"></button></div>' + soon;
    function read() {
      if ($('prSub')) F.sub = $('prSub').value;
      F.kind = $('prKind').value; F.n = $('prN').value; F.again = $('prAgain').checked;
      var n = chosen().length, m = Number(F.n) ? Math.min(n, Number(F.n)) : n;
      $('prStart').disabled = !n; $('prStart').textContent = n ? '🎯 ' + bn(m) + 'টি প্রশ্ন শুরু করো' : 'এই বাছাইয়ে আর কোনো প্রশ্ন বাকি নেই';
    }
    ['prSub', 'prKind', 'prN', 'prAgain'].forEach(function (i) { DR.on($(i), 'change', read); });
    read();
    $('prStart').onclick = function () { var L = DR.shuffle(chosen(), String(Date.now())); P.start(Number(F.n) ? L.slice(0, Number(F.n)) : L); };
  }

  // ───────── one question at a time ─────────
  P.start = function (list) {
    if (!list.length) return;
    if (DR.screen !== 's-practice') history.pushState({ practice: 1 }, '', location.pathname);
    run = { list: list, i: 0, right: 0, miss: [] };
    DR.setTitle('ভুল অনুশীলন'); DR.show('s-practice'); ask();
  };
  function ask() {
    var z = run.list[run.i], order = DR.shuffle(z.o.map(function (_, i) { return i; }), z.key + Date.now());
    $('prBox').innerHTML = '<div class="card prtop"><div class="arow"><b>' + bn(run.i + 1) + '/' + bn(run.list.length) + '</b><span class="mut small" style="flex:1">সঠিক ' + bn(run.right) + '</span><button class="btn ghost sm" type="button" id="prQuit">শেষ করো</button></div><div class="bar"><i style="width:' + run.i / run.list.length * 100 + '%"></i></div></div>' +
      '<div class="q"><div class="small mut" style="margin-bottom:6px">' + esc([z.sub, z.exam].filter(Boolean).join(' · ')) + '</div><div class="qt">' + esc(z.t || '') + '</div>' + (z.img ? '<img class="qimg" src="' + esc(DR.img(z.img)) + '" alt="">' : '') +
      order.map(function (oi, j) { return '<button type="button" class="opt pick" data-i="' + oi + '"><span class="lb">' + DR.LBL[z.img ? oi : j] + '</span><span>' + esc(z.o[oi]) + '</span></button>'; }).join('') + '<div id="prAns" aria-live="polite"></div></div>';
    if (z.img) sortBack();                         // letters may be printed inside the picture: keep the original order
    $('prQuit').onclick = end;
    [].forEach.call($('prBox').querySelectorAll('.pick'), function (b) { b.onclick = function () { answer(z, Number(b.getAttribute('data-i'))); }; });
    window.scrollTo(0, 0);
  }
  function sortBack() {
    var L = [].slice.call($('prBox').querySelectorAll('.pick')).sort(function (a, b) { return a.getAttribute('data-i') - b.getAttribute('data-i'); }), end = $('prAns');
    L.forEach(function (b) { end.parentNode.insertBefore(b, end); });
  }
  function answer(z, i) {
    if (run.answered) return; run.answered = true;
    var ok = i === z.k; mark(z.key, ok);
    if (ok) run.right++; else run.miss.push(z);
    [].forEach.call($('prBox').querySelectorAll('.pick'), function (b) { var o = Number(b.getAttribute('data-i')); b.disabled = true; if (o === z.k) b.classList.add('right'); else if (o === i) b.classList.add('wrong'); });
    var last = run.i + 1 >= run.list.length;
    $('prAns').innerHTML = '<p class="' + (ok ? 'okmsg' : 'err') + '"><b>' + (ok ? '✅ ঠিক হয়েছে' : '❌ ভুল হয়েছে, সবুজটা সঠিক উত্তর') + '</b></p>' + (z.x ? '<div class="expl">💡 ' + esc(z.x) + '</div>' : '') +
      '<button class="btn pri full" type="button" id="prNext" style="margin-top:12px">' + (last ? 'ফল দেখো' : 'পরের প্রশ্ন →') + '</button>';
    $('prNext').onclick = function () { run.answered = false; run.i++; if (last) end(); else ask(); };
    $('prNext').focus({ preventScroll: true });
  }
  function end() {
    var n = run.right + run.miss.length, miss = run.miss;
    push();
    $('prBox').innerHTML = '<div class="card center"><div style="font-size:42px">🎯</div><h2>অনুশীলন শেষ</h2><div class="score"><div class="big">' + bn(run.right) + '/' + bn(n) + '</div><div class="of">সঠিক</div></div>' +
      (miss.length ? '<p class="mut">' + bn(miss.length) + 'টি প্রশ্ন এখনো বাকি রইল।</p>' : n ? '<p class="mut">সবগুলো ঠিক হয়েছে, দারুণ!</p>' : '') +
      '<div class="acts" style="justify-content:center">' + (miss.length ? '<button class="btn pri" type="button" id="prRe">ভুলগুলো আবার দাও</button>' : '') + '<button class="btn ghost" type="button" id="prBack">ফিরে যাও</button></div></div>';
    if (n && !miss.length && n >= 5) DR.Fx.confetti(40, { dur: 2.4, small: true });   // all right: a small cheer
    run.answered = false;
    DR.on($('prRe'), 'click', function () { P.start(DR.shuffle(miss, String(Date.now()))); });
    $('prBack').onclick = function () { history.back(); };
  }
})();
