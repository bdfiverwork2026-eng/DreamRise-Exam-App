/* Exam engine: waiting room, join, paper (timer, lock, warnings), submit, extras, result, review. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn;
  var E = DR.Exam = {};
  var x = null, examId = '', slug = '', who = null, att = null, aid = '', st = null, qs = [], timers = {};
  var rep = false;          // a repeat try with a number that already sat this exam: nothing is saved

  var DEFAULT_RULES = [
    'একবার শুরু করলে টাইমার থামবে না; সময় শেষ হলে নিজে থেকেই জমা হয়ে যাবে।',
    'অন্য অ্যাপ বা ট্যাবে গেলে সতর্কবার্তা আসবে; সীমা পার হলে পরীক্ষা জমা হয়ে যাবে।',
    'পরীক্ষার পাতা থেকে বের হলে উত্তর জমা হয়ে যাবে, আবার দেওয়া যাবে না।',
    'প্রথমবারের পরীক্ষাই শুধু মেধাতালিকায় গণ্য হবে।'
  ];
  function clearTimers() { Object.keys(timers).forEach(function (k) { clearInterval(timers[k]); clearTimeout(timers[k]); }); timers = {}; }
  function lsKey() { return 'dra_' + aid; }

  // ───────── entry ─────────
  E.open = function (s) {
    slug = s; clearTimers(); DR.examRunning = false; rep = false; att = null;
    DR.setTitle('পরীক্ষা');
    DR.loading('fetch', 'পরীক্ষার তথ্য আনা হচ্ছে…', 'নেটওয়ার্ক থেকে প্রশ্নপত্রের খবর আসছে');
    API.get('slugs/' + slug).then(function (r) {
      if (!r) throw { code: 'nf' };
      examId = r.examId;
      return API.get('exams/' + examId, true);
    }).then(function (ex) {
      if (!ex || ex.status !== 'published') throw { code: 'nf' };
      x = ex; x._id = examId; DR.setTitle(x.name);
      return DR.Student.whoami();
    }).then(function (w) {
      who = w; DR.Student.showWho();
      if (w.kind === 'admin') { who = { kind: 'none' }; }
      if (w.kind === 'student' && (w.student.status === 'blocked' || (w.student.status !== 'active' && x.visibility === 'batch'))) { DR.fail('অ্যাকাউন্ট এখনো চালু হয়নি', 'অ্যাডমিন অনুমোদন দিলে পরীক্ষা দিতে পারবেন।'); return; }
      if (x.visibility === 'batch' && w.kind === 'student' && !inBatch()) { DR.fail('এই পরীক্ষা তোমার ব্যাচের জন্য নয়', 'ভুল মনে হলে অ্যাডমিনকে জানাও।'); return; }
      if (w.kind === 'student' || w.kind === 'anon') return findAttempt();
      route();
    }).catch(function (e) {
      if (e && e.code === 'nf') DR.fail('পরীক্ষা পাওয়া যায়নি', 'লিংকটা ঠিক আছে কিনা দেখুন, অথবা পরীক্ষাটি এখনো প্রকাশ হয়নি।');
      else DR.fail('সংযোগ পাওয়া যাচ্ছে না', DR.msg(e), function () { E.open(slug); });
    });
  };
  function inBatch() { var b = (DR.me && DR.me.batches) || []; return (x.batches || []).some(function (z) { return b.indexOf(z) >= 0; }); }
  function findAttempt() {
    var uid = API.user().uid; aid = examId + '_' + uid;
    return API.get('attempts/' + aid, true).then(function (a) {
      if (!a) {
        return earlier().then(function (e) { if (!e) { route(); return; } att = e; aid = examId + '_' + e.uid; showDone(false); });
      }
      att = a;
      if (a.status === 'active') {
        var dl = deadline();
        if (Date.now() + DR.offset > dl + 60e3) { showDone(true); return; }
        loadPaper(true);
      } else if (x.extras && x.extras.length && !a.extras && Date.now() - a.submittedAt < 19 * 60e3) showExtras();
      else showDone(false);
    });
  }
  // my number's first finished try, sat without logging in (or from a Google Form)
  function earlier() {
    if (who.kind !== 'student') return Promise.resolve(null);
    return DR.Student.byPhone('attempts', examId).then(function (L) { return DR.Student.firstOf(L.filter(function (z) { return z.status === 'submitted'; }), 'startedAt')[examId] || null; }, function () { return null; });
  }
  function deadline() { return att.startedAt + (Number(x.minutes) + Number(att.extraMin || 0)) * 60e3; }
  function route() { if (DR.nowS() < x.start) waitRoom(); else join(); }

  // ───────── waiting room ─────────
  function waitRoom() {
    $('wName').textContent = x.name;
    $('wWhen').textContent = DR.label(x.start);
    $('wChips').innerHTML = chips();
    $('wDesc').textContent = x.desc || ''; $('wDesc').classList.toggle('on', !!x.desc);
    DR.show('s-wait');
    var C = 326.7, last = {};
    function put(id, v) { var el = $(id); if (last[id] !== v) { el.textContent = v; el.className = ''; void el.offsetWidth; el.className = 'tick'; last[id] = v; } }
    function step() {
      var s = Math.floor((x.start - DR.nowS()) / 1000);
      if (s <= 0) { clearInterval(timers.wait); join(); return; }
      var d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60, frac, big, sub;
      $('cdDBox').classList.toggle('hide', !d);
      if (d) put('cdD', bn(d));
      put('cdH', bn(DR.pad(h))); put('cdM', bn(DR.pad(m))); put('cdS', bn(DR.pad(sec)));
      if (s < 3600) { frac = s / 3600; big = bn(DR.pad(m) + ':' + DR.pad(sec)); sub = 'মিনিট বাকি'; }
      else if (s < 86400) { frac = s / 86400; big = bn(DR.pad(h) + ':' + DR.pad(m)); sub = 'ঘণ্টা বাকি'; }
      else { frac = Math.min(1, s / 604800); big = bn(d) + ' দিন'; sub = 'বাকি'; }
      $('wRing').style.strokeDashoffset = String(C * (1 - frac));
      $('wRing').style.stroke = s < 300 ? '#16a34a' : '#1a6fd1';
      $('wBig').textContent = big; $('wSub').textContent = sub;
    }
    step(); timers.wait = setInterval(step, 1000);
  }
  function chips() {
    return '<span class="chip">প্রশ্ন ' + bn(x.totalQ) + 'টি</span><span class="chip">সময় ' + bn(x.minutes) + ' মিনিট</span>' +
      '<span class="chip">সঠিকে +' + DR.num(x.posMark) + '</span>' +
      (Number(x.negMark) > 0 ? '<span class="chip neg">ভুলে −' + DR.num(x.negMark) + '</span>' : '<span class="chip gray">নেগেটিভ নেই</span>');
  }

  // ───────── join ─────────
  function join() {
    $('jName').textContent = x.name;
    $('jChips').innerHTML = chips();
    $('jDesc').textContent = x.desc || ''; $('jDesc').classList.toggle('on', !!x.desc);
    var ended = DR.nowS() > x.end;
    $('jLate').innerHTML = ended ? 'পরীক্ষার সময় শেষ (' + esc(DR.label(x.end)) + ')। এখন দিলে <b>অনুশীলন</b> হিসেবে গণ্য হবে — নম্বর দেখতে পাবে, মেধাতালিকায় আসবে না।'
      : 'মেধাতালিকায় আসতে হলে <b>' + esc(DR.label(x.end)) + '</b>-এর মধ্যে জমা দিতে হবে।';
    $('jLate').classList.add('on');
    var student = who.kind === 'student';
    $('jMe').classList.toggle('hide', !student);
    if (student) $('jMe').innerHTML = '<div class="note info on">👤 <b>' + esc(DR.me.name) + '</b> · ' + esc(DR.me.district || '') + ' · ' + esc(DR.me.phone) + '</div>';
    var guestOk = x.visibility !== 'batch';
    $('jGuest').classList.toggle('hide', student || !guestOk);
    var rules = (x.rules && x.rules.length ? x.rules : DEFAULT_RULES).slice();
    if (Number(x.lockSec) > 0) rules.push('উত্তর বাছার ' + bn(x.lockSec) + ' সেকেন্ড পর সেটা লক হয়ে যাবে — আর বদলানো যাবে না।');
    if (Number(x.warnLimit) > 0) rules.push('অন্য অ্যাপে গেলে ' + bn(x.warnLimit) + ' বার সতর্ক করা হবে, এরপর জমা হয়ে যাবে।');
    $('jRules').innerHTML = rules.map(function (r) { return '<li>' + esc(r) + '</li>'; }).join('');
    $('jAgree').checked = false; $('jStart').disabled = true; $('jErr').textContent = '';
    if (!student && !guestOk) {
      $('jStart').textContent = 'লগইন করে পরীক্ষা দিন';
      $('jStart').disabled = false; $('jAgree').parentNode.classList.add('hide');
      $('jStart').onclick = function () { DR.store('dr_back', '/' + slug); DR.go('/'); };
    } else {
      $('jAgree').parentNode.classList.remove('hide');
      $('jStart').textContent = ended ? 'অনুশীলন শুরু করুন' : 'পরীক্ষা শুরু করুন';
      $('jStart').onclick = start;
    }
    DR.show('s-join');
  }
  DR.on($('jAgree'), 'change', function () { $('jStart').disabled = !this.checked; });
  DR.on($('gLogin'), 'click', function (e) { e.preventDefault(); DR.store('dr_back', '/' + slug); API.signOut().then(function () { DR.go('/'); }); });

  function start() {
    var b = $('jStart'), name, dist, phone;
    $('jErr').textContent = '';
    if (who.kind === 'student') { name = DR.me.name; dist = DR.me.district || ''; phone = DR.me.phone; }
    else {
      name = DR.name($('gName').value); dist = DR.name($('gDist').value); phone = DR.phone($('gPhone').value);
      if (name.length < 2) { $('jErr').textContent = 'নাম লিখুন।'; return; }
      if (!dist) { $('jErr').textContent = 'জেলা লিখুন।'; return; }
      if (!phone) { $('jErr').textContent = 'সঠিক মোবাইল নম্বর দিন।'; return; }
    }
    b.disabled = true; b.textContent = 'শুরু হচ্ছে…';
    var p = who.kind === 'none' ? API.signInAnon().then(function () { who = { kind: 'anon' }; }) : Promise.resolve();
    p.then(function () {
      var uid = API.user().uid; aid = examId + '_' + uid;
      return API.get('attempts/' + aid, true).then(function (a) {
        if (a) { att = a; return; }
        return API.get('taken/' + examId + '_' + phone, true).catch(function () { return null; }).then(function (t) {
          if (t && t.uid !== uid) { b.textContent = 'পরীক্ষা শুরু করুন'; b.disabled = false; askRepeat(name, dist, phone); return 'repeat'; }
          return create();
        });
        function create() {
        var doc = function (practice) {
          return { examId: examId, uid: uid, name: name.slice(0, 60), district: dist.slice(0, 40), phone: phone, startedAt: API.now(), status: 'active',
            answers: {}, tabWarnings: 0, extraMin: 0, graded: false, practice: practice, guest: !!API.user().anon, source: window.Capacitor ? 'app' : 'web', device: navigator.userAgent.slice(0, 120) };
        };
        var practice = DR.nowS() > x.end;
        // the attempt and the "this number has sat" mark are written together; plain attempt as a fallback
        var both = function (p) { return API.batch([{ op: 'set', path: 'attempts/' + aid, data: doc(p) }, { op: 'set', path: 'taken/' + examId + '_' + phone, data: { examId: examId, phone: phone, uid: uid, at: API.now() } }]); };
        var plain = function (p) { return API.set('attempts/' + aid, doc(p)); };
        function denied(next) { return function (e) { if (e && e.code === 'permission-denied') return next(); throw e; }; }
        return both(practice).catch(denied(function () { return both(!practice); }))      // clock at the boundary
          .catch(denied(function () { return plain(practice); })).catch(denied(function () { return plain(!practice); })).then(function () { return API.get('attempts/' + aid, true); }).then(function (a2) { att = a2; });
        }
      });
    }).then(function (z) {
      if (z === 'repeat') return;
      if (att.status !== 'active') { showDone(false); return; }
      loadPaper(false);
    }).catch(function (e) {
      b.disabled = false; b.textContent = 'পরীক্ষা শুরু করুন';
      $('jErr').textContent = e.code === 'permission-denied' ? 'এই পরীক্ষা এখন দেওয়া যাচ্ছে না (বন্ধ আছে বা তোমার জন্য নয়)।' : DR.msg(e);
    });
  }

  // ───────── repeat try (same number again) ─────────
  function askRepeat(name, dist, phone) {
    DR.confirm('<h2>এই নম্বরে আগেই পরীক্ষা দেওয়া হয়েছে</h2><p>আবার দিতে পারবে। শেষে তোমার উত্তর আর নম্বর দেখাবে, কিন্তু <b>সেভ হবে না</b>। মেধাতালিকা আর ড্যাশবোর্ডে প্রথমবারেরটাই থাকবে।</p><p class="mut small">আগে নিজে না দিয়ে থাকলে শুরু কোরো না, অ্যাডমিনকে জানাও।</p>', 'আবার দেব', function () { startRepeat(name, dist, phone); });
  }
  function startRepeat(name, dist, phone) {
    rep = true; aid = examId + '_' + API.user().uid + '_r' + Date.now();
    att = { name: name, district: dist, phone: phone, startedAt: DR.nowS(), status: 'active', answers: {}, extraMin: 0, tabWarnings: 0 };
    loadPaper(false);
  }
  // same rule as the Hub's _grade (MCQ part)
  E.gradeLocal = function (ex, q, key, ans) {
    var pos = Number(ex.posMark || 1), neg = Number(ex.negMark || 0), T = {}, S = {}, c = 0, w = 0, b = 0;
    (ex.sections || []).forEach(function (s) { T[s.n] = s; });
    q.forEach(function (qq, i) {
      var n = qq.s || 1, z = S[n] || (S[n] = { n: n, title: (T[n] || {}).title || '', correct: 0, wrong: 0, blank: 0, score: 0, pass: null }), v = ans[qq.id];
      if (v === undefined || v === null || v === '') { b++; z.blank++; } else if (Number(v) === Number(key.k[i])) { c++; z.correct++; z.score += pos; } else { w++; z.wrong++; z.score -= neg; }
    });
    var secs = Object.keys(S).sort(function (p, r) { return p - r; }).map(function (k) { var z = S[k], need = Number((T[k] || {}).pass || 0); if (need) z.pass = z.score >= need; z.score = Math.round(z.score * 100) / 100; return z; });
    var score = Math.round((c * pos - w * neg) * 100) / 100, full = q.length * pos, pp = Number(ex.passPct || 0), m = secs.filter(function (z) { return z.pass !== null; });
    return { score: score, correct: c, wrong: w, blank: b, fullMarks: full, secs: secs, pass: pp || m.length ? (!pp || (full > 0 && score / full * 100 >= pp)) && m.every(function (z) { return z.pass; }) : null };
  };
  function finishRepeat() {
    var ans = st.answers;
    API.get('examQ/' + examId).then(function (d) {
      var q = (d && d.q) || [];
      var graded = DR.keyOpen(x) ? API.get('examKey/' + examId).then(function (key) { return { key: key, r: E.gradeLocal(x, q, key, ans) }; })
        : API.hub('gradeOnce', { examId: examId, phone: att.phone, answers: ans }).then(function (h) { if (!h || !h.ok) return { key: null, r: null, why: (h && h.message) || '' }; return { key: null, r: h.result }; }, function (e) { return { key: null, r: null, why: DR.msg(e) }; });
      return graded.then(function (g) {
        finishRunning(); DR.store(lsKey(), null);
        E._rv = { ex: x, q: q, key: g.key, mine: { answers: ans, status: 'submitted' } };
        $('rvName').textContent = x.name + ' — তোমার উত্তর';
        $('rvSum').innerHTML = (g.r ? DR.Student.resultHtml(x, Object.assign({ practice: true, repeat: true }, g.r)) : '<div class="note warn on">নম্বর হিসাব করা গেল না। ' + esc(g.why) + '</div><p class="mut small">এবারের উত্তর সেভ হয়নি।</p>') +
          (g.key ? '' : '<p class="mut small">নিচে তোমার দেওয়া উত্তর। কোনটা সঠিক সেটা উত্তরপত্র খুললে দেখা যাবে।</p>') + '<div class="acts"><a class="btn pri sm" href="/' + slug + '">প্রথমবারের রেজাল্ট</a></div>';
        ['rvTabs', 'rvPrint'].forEach(function (i) { $(i).classList.toggle('hide', !g.key); });
        $('rvMerit').classList.add('hide');
        $('rvDrill').classList.toggle('hide', !g.key || !DR.Practice.fromPaper(x, q, g.key, E._rv.mine).length);
        drawReview('all'); DR.show('s-review');
      });
    }).catch(function (e) { DR.fail('ফল দেখানো গেল না', DR.msg(e), function () { DR.loading('grade', 'নম্বর হিসাব হচ্ছে…'); finishRepeat(); }); });
  }

  // ───────── paper ─────────
  function loadPaper(resume) {
    DR.loading('fetch', resume ? 'তোমার পরীক্ষা আবার খোলা হচ্ছে…' : 'প্রশ্ন আনা হচ্ছে…', 'নেটওয়ার্ক বেয়ে প্রশ্নপত্র তোমার কাছে আসছে');
    DR.offset = 0;
    API.get('examQ/' + examId, true).then(function (doc) {
      if (!doc || !doc.q) throw { code: 'noq' };
      // server time ≈ startedAt when the attempt was just created
      if (!resume && att.startedAt && Math.abs(att.startedAt - Date.now()) < 6 * 3600e3) DR.offset = att.startedAt - Date.now() + 1500;
      build(doc.q);
    }).catch(function (e) {
      DR.fail('প্রশ্ন আনা গেল না', e.code === 'noq' ? 'এই পরীক্ষায় এখনো প্রশ্ন যোগ হয়নি।' : DR.msg(e), function () { loadPaper(resume); });
    });
  }
  function build(raw) {
    var saved = DR.load(lsKey()) || {};
    st = { answers: Object.assign({}, att.answers || {}, saved.answers || {}), locked: saved.locked || {}, flag: saved.flag || {}, warned: {}, first: {}, tabs: Math.max(att.tabWarnings || 0, saved.tabs || 0), dirty: !!saved.answers, submitting: false };
    // order: keep sections together, shuffle inside each when asked
    var bySec = [], secOf = {};
    raw.forEach(function (q) { var s = q.s || 1; if (!(s in secOf)) { secOf[s] = bySec.length; bySec.push({ n: s, list: [] }); } bySec[secOf[s]].list.push(q); });
    qs = [];
    bySec.forEach(function (sec) {
      var list = x.shuffleQ ? DR.shuffle(sec.list, aid + ':' + sec.n) : sec.list;
      list.forEach(function (q) {
        var order = [0, 1, 2, 3].slice(0, q.o.length);
        if (x.shuffleO) order = DR.shuffle(order, aid + ':' + q.id);
        qs.push({ id: q.id, t: q.t, img: q.img, s: sec.n, o: order.map(function (i) { return q.o[i]; }), m: order });
      });
    });
    var secTitle = {}; (x.sections || []).forEach(function (s) { secTitle[s.n] = s.title; });
    var h = '', lastSec = null;
    qs.forEach(function (q, i) {
      if (bySec.length > 1 && q.s !== lastSec) { h += '<div class="secdiv">📘 ' + esc(secTitle[q.s] || ('অংশ ' + bn(q.s))) + '</div>'; lastSec = q.s; }
      h += '<div class="q" id="q' + i + '"><div class="qt"><b>' + bn(i + 1) + '.</b>' + esc(q.t || '') + '<button type="button" class="qflag" data-flag="' + i + '" aria-pressed="false" title="পরে আবার দেখার জন্য চিহ্ন দাও">🚩<span>পরে দেখব</span></button></div>' +
        (q.img ? '<img class="qimg" loading="lazy" src="' + esc(img(q.img)) + '" alt="">' : '') +
        q.o.map(function (o, j) { return '<button type="button" class="opt" aria-pressed="false" data-q="' + i + '" data-o="' + j + '"><span class="lb">' + DR.LBL[j] + '</span><span>' + esc(o) + '</span></button>'; }).join('') +
        '<div class="ll" id="ll' + i + '"></div></div>';
    });
    $('xList').innerHTML = h;
    qs.forEach(function (q, i) { paint(i); });
    watermark();
    DR.Exam.fontSize();
    DR.show('s-exam');
    document.body.classList.add('noselect', 'locked');
    DR.examRunning = true;
    history.pushState({ exam: 1 }, '', location.pathname);
    timers.tick = setInterval(tick, 500); tick();
    timers.save = setInterval(function () { if (st.dirty) save(false); }, 120000);
    count();
  }
  var img = DR.img;
  function watermark() {
    var t = (att.name || '') + ' · ' + (att.phone || '');
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="260" height="150"><text x="10" y="80" transform="rotate(-20 130 75)" font-size="14" fill="#0f1f3d" font-family="sans-serif">' + esc(t) + '</text></svg>';
    $('xWm').style.backgroundImage = 'url("data:image/svg+xml;utf8,' + encodeURIComponent(svg) + '")';
  }
  function paint(i) {
    var q = qs[i], el = $('q' + i), ans = st.answers[q.id];
    var opts = el.querySelectorAll('.opt');
    for (var j = 0; j < opts.length; j++) { var on = ans !== undefined && q.m[j] === ans; opts[j].classList.toggle('sel', on); opts[j].setAttribute('aria-pressed', on ? 'true' : 'false'); }
    el.classList.toggle('locked', !!st.locked[q.id]);
    el.classList.toggle('answered', ans !== undefined);
    el.classList.toggle('flagged', !!st.flag[q.id]);
    var fb = el.querySelector('.qflag'); if (fb) fb.setAttribute('aria-pressed', st.flag[q.id] ? 'true' : 'false');
    if (st.locked[q.id] && Number(x.lockSec) > 0) $('ll' + i).innerHTML = '<div class="lockdone">🔒 উত্তর লক হয়ে গেছে</div>';
    else if (!(Number(x.lockSec) > 0)) $('ll' + i).innerHTML = ans !== undefined ? '<button type="button" class="qclear" data-clear="' + i + '">✕ উত্তর মুছে দাও</button>' : '';
  }
  DR.on($('xList'), 'click', function (e) {
    if (!st || st.submitting || !e.target.closest) return;
    var fl = e.target.closest('.qflag'), cl = e.target.closest('.qclear');
    if (fl) { var fi = Number(fl.getAttribute('data-flag')), fq = qs[fi]; if (st.flag[fq.id]) delete st.flag[fq.id]; else st.flag[fq.id] = 1; local(); paint(fi); count(); return; }
    if (cl) { var ci = Number(cl.getAttribute('data-clear')), cq = qs[ci]; if (st.locked[cq.id]) return; delete st.answers[cq.id]; st.dirty = true; local(); paint(ci); count(); return; }
    var o = e.target.closest('.opt');
    if (!o) return;
    var i = Number(o.getAttribute('data-q')), j = Number(o.getAttribute('data-o')), q = qs[i];
    if (st.locked[q.id]) { DR.toast('🔒 এই উত্তর লক হয়ে গেছে'); return; }
    st.answers[q.id] = q.m[j]; st.dirty = true; local(); paint(i); count();
    var L = Number(x.lockSec) || 0;
    if (L > 0 && !st.first[q.id]) {
      st.first[q.id] = Date.now();
      var ll = $('ll' + i);
      ll.innerHTML = '<div class="lockline"><svg viewBox="0 0 18 18"><circle class="bg" cx="9" cy="9" r="7"/><circle class="fg" id="lr' + i + '" cx="9" cy="9" r="7"/></svg><span>' + bn(L) + ' সেকেন্ডের মধ্যে বদলাতে পারবে</span></div>';
      var iv = setInterval(function () {
        var f = Math.min(1, (Date.now() - st.first[q.id]) / (L * 1000)), ring = $('lr' + i);
        if (ring) ring.style.strokeDashoffset = String(44 * f);
        if (f >= 1) { clearInterval(iv); st.locked[q.id] = 1; local(); paint(i); }
      }, 100);
    }
  });
  function local() { DR.store(lsKey(), { answers: st.answers, locked: st.locked, flag: st.flag, tabs: st.tabs }); $('xSaved').textContent = rep ? '🔁 আবার দেওয়া পরীক্ষা — সেভ হবে না' : 'উত্তর এই ফোনে জমা হয়েছে · সার্ভারে পাঠানো হয় কিছুক্ষণ পরপর'; }
  function count() {
    var n = qs.filter(function (q) { return st.answers[q.id] !== undefined; }).length;
    $('xCnt').textContent = bn(n) + '/' + bn(qs.length);
    var f = qs.filter(function (q) { return st.flag[q.id]; }).length;
    $('xPalCnt').textContent = bn(n) + '/' + bn(qs.length) + (f ? ' · 🚩' + bn(f) : '');
    $('xProg').style.width = (qs.length ? n / qs.length * 100 : 0) + '%';
  }
  function tick() {
    var left = (deadline() - DR.nowS()) / 1000;
    $('xTime').textContent = DR.clock(left);
    $('xTime').classList.toggle('low', left < 120);
    [[300, '⏰ আর ৫ মিনিট বাকি'], [60, '⏰ আর ১ মিনিট বাকি — উত্তরগুলো দেখে নাও']].forEach(function (w) {
      if (left > 0 && left <= w[0] && left > w[0] - 30 && !st.warned[w[0]] && deadline() - att.startedAt > w[0] * 2000) {
        st.warned[w[0]] = 1; DR.toast(w[1], 4000); try { if (navigator.vibrate) navigator.vibrate([180, 80, 180]); } catch (e) {}
      }
    });
    if (left <= 0 && !st.submitting) submit('time');
  }
  function save(final) {
    st.dirty = false;
    if (rep) return Promise.resolve();
    return API.update('attempts/' + aid, { answers: st.answers, tabWarnings: st.tabs }).then(function () {
      $('xSaved').textContent = '☁️ সার্ভারে সেভ হয়েছে ' + DR.label(DR.nowS()).split(', ')[1];
    }, function () { st.dirty = true; });
  }
  // text size for the paper: 0 normal, 1 large, 2 larger (kept on the phone)
  E.fontSize = function (v) {
    if (v !== undefined) DR.store('dr_fs', v); v = Number(DR.load('dr_fs')) || 0;
    document.body.classList.toggle('fs1', v === 1); document.body.classList.toggle('fs2', v === 2); return v;
  };
  DR.on($('xPalBtn'), 'click', function () {
    var n = 0, f = 0;
    var cells = qs.map(function (q, i) {
      var a = st.answers[q.id] !== undefined, fl = !!st.flag[q.id]; if (a) n++; if (fl) f++;
      return '<a href="#" class="' + (a ? 'done' : '') + (fl ? ' flag' : '') + '" data-jump="' + i + '" aria-label="প্রশ্ন ' + bn(i + 1) + (a ? ', উত্তর দেওয়া' : ', বাকি') + (fl ? ', পরে দেখব' : '') + '">' + bn(i + 1) + '</a>';
    }).join('');
    var fs = E.fontSize();
    DR.modal('<h2>প্রশ্নের তালিকা</h2>' +
      '<div class="pallgd"><span><i class="lg-d"></i>উত্তর দেওয়া ' + bn(n) + '</span><span><i class="lg-n"></i>বাকি ' + bn(qs.length - n) + '</span><span><i class="lg-f"></i>পরে দেখব ' + bn(f) + '</span></div>' +
      '<div class="pal">' + cells + '</div>' +
      '<div class="acts"><button class="btn ghost sm" type="button" id="palNext"' + (n === qs.length ? ' disabled' : '') + '>➡️ পরের বাকি প্রশ্ন</button>' + (f ? '<button class="btn ghost sm" type="button" id="palFlag">🚩 পরের চিহ্নিত প্রশ্ন</button>' : '') + '</div>' +
      '<label class="f">লেখার আকার</label><div class="tabs fsz" id="palFs">' + ['সাধারণ', 'বড়', 'আরও বড়'].map(function (t, i) { return '<button type="button" data-fs="' + i + '"' + (i === fs ? ' class="on"' : '') + '>' + t + '</button>'; }).join('') + '</div>',
    function (box) {
      function go(k) { DR.closeModal(); var el = $('q' + k); el.scrollIntoView({ behavior: 'smooth', block: 'center' }); el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); }
      function nextOf(test) {
        var cur = 0, y = innerHeight / 2;               // the first question past the middle of the screen, wrapping round
        qs.forEach(function (q, i) { var r = $('q' + i).getBoundingClientRect(); if (r.top <= y) cur = i; });
        for (var d = 1; d <= qs.length; d++) { var k = (cur + d) % qs.length; if (test(qs[k])) return k; }
        return -1;
      }
      box.onclick = function (e) {
        var k = e.target.getAttribute('data-jump'), z = e.target.getAttribute('data-fs');
        if (k !== null) { e.preventDefault(); go(k); return; }
        if (z !== null) { E.fontSize(Number(z)); [].forEach.call($('palFs').children, function (b) { b.classList.toggle('on', b.getAttribute('data-fs') === z); }); return; }
        if (e.target.id === 'palNext') { var a = nextOf(function (q) { return st.answers[q.id] === undefined; }); if (a >= 0) go(a); }
        if (e.target.id === 'palFlag') { var b = nextOf(function (q) { return st.flag[q.id]; }); if (b >= 0) go(b); }
      };
    });
  });
  DR.on($('xSubmit'), 'click', function () {
    var n = 0, miss = [], fl = [];
    qs.forEach(function (q, i) { if (st.answers[q.id] !== undefined) n++; else miss.push(bn(i + 1)); if (st.flag[q.id]) fl.push(bn(i + 1)); });
    function list(a) { return a.slice(0, 20).join(', ') + (a.length > 20 ? ' …' : ''); }
    DR.confirm('<h2>জমা দেবেন?</h2><div class="breakdown"><div class="bk-r"><b>' + bn(n) + '</b>উত্তর দেওয়া</div><div><b>' + bn(miss.length) + '</b>বাকি</div><div class="bk-f"><b>' + bn(fl.length) + '</b>পরে দেখব</div></div>' +
      (miss.length ? '<p class="small">বাকি প্রশ্ন: <b>' + list(miss) + '</b></p>' : '') + (fl.length ? '<p class="small">🚩 চিহ্ন দেওয়া: <b>' + list(fl) + '</b></p>' : '') +
      '<p class="mut small">জমা দিলে আর বদলানো যাবে না।</p>', 'হ্যাঁ, জমা দিন', function () { submit('manual'); });
  });

  // tab switching, leaving, copying
  document.addEventListener('visibilitychange', function () {
    if (!DR.examRunning || !st || st.submitting) return;
    if (document.hidden) {
      st.tabs++; local(); st.dirty = true; save(false);
      var lim = Number(x.warnLimit) || 0;
      if (lim > 0 && st.tabs > lim) { st.autoOut = true; }
    } else if (st.autoOut) submit('tabs');
    else if (Number(x.warnLimit) > 0) {
      DR.modal('<h2>⚠️ সতর্কবার্তা ' + bn(st.tabs) + '/' + bn(x.warnLimit) + '</h2><p>পরীক্ষার সময় অন্য অ্যাপ বা ট্যাবে যাওয়া যাবে না। সীমা পার হলে পরীক্ষা নিজে থেকেই জমা হয়ে যাবে।</p>');
    }
  });
  window.addEventListener('beforeunload', function (e) { if (DR.examRunning && st && !st.submitting) { local(); e.preventDefault(); e.returnValue = ''; } });
  window.addEventListener('pagehide', function () { if (DR.examRunning && st && !st.submitting) { local(); save(false); } });
  window.addEventListener('popstate', function () {
    if (DR._modalPop || !DR.examRunning || !st || st.submitting) return;
    history.pushState({ exam: 1 }, '', location.pathname);
    DR.confirm('<h2>পরীক্ষা থেকে বের হবেন?</h2><p>বের হলে এ পর্যন্ত দেওয়া উত্তরগুলো জমা হয়ে যাবে, আবার দেওয়া যাবে না।</p>', 'জমা দিয়ে বের হন', function () { submit('exit'); }, true);
  });
  ['copy', 'cut', 'contextmenu'].forEach(function (ev) { document.addEventListener(ev, function (e) { if (DR.examRunning) e.preventDefault(); }); });

  function submit(reason) {
    if (st.submitting) return;
    st.submitting = true; DR.closeModal(); clearTimers(); local();
    if (rep) { DR.loading('grade', 'নম্বর হিসাব হচ্ছে…'); finishRepeat(); return; }
    DR.loading('save', 'উত্তর জমা হচ্ছে…', 'খাতা সার্ভারে পৌঁছে দেওয়া হচ্ছে');
    var tries = 0;
    (function go() {
      API.update('attempts/' + aid, { answers: st.answers, tabWarnings: st.tabs, status: 'submitted', submittedAt: API.now(), reason: reason }).then(function () {
        finishRunning();
        API.hubBeacon('grade', { examId: examId });
        att.status = 'submitted'; att.submittedAt = DR.nowS();
        if (x.extras && x.extras.length) showExtras(); else showDone(false);
      }, function (e) {
        if (e.code === 'permission-denied') {          // past the deadline: the Hub will close it with the last saved answers
          finishRunning(); showDone(true); return;
        }
        if (++tries < 4) { setTimeout(go, 2500 * tries); return; }
        DR.fail('জমা দেওয়া গেল না', 'ইন্টারনেট দেখে "আবার চেষ্টা করুন" চাপুন। তোমার উত্তর এই ফোনে জমা আছে।', function () { tries = 0; DR.loading('save', 'উত্তর জমা হচ্ছে…'); go(); });
      });
    })();
  }
  function finishRunning() {
    DR.examRunning = false;
    try { DR.$('toast').classList.remove('on'); } catch (x) {}
    document.body.classList.remove('noselect', 'locked');
  }

  // ───────── extra questions ─────────
  function showExtras() {
    var ex = x.extras || [];
    $('eList').innerHTML = ex.map(function (q, i) {
      var id = 'ex' + i, lab = '<label class="f" for="' + id + '">' + esc(q.t) + (q.req ? ' <span style="color:#dc2626">*</span>' : '') + '</label>' + (q.help ? '<div class="hint">' + esc(q.help) + '</div>' : '');
      if (q.type === 'para') return lab + '<textarea class="inp" id="' + id + '"></textarea>';
      if (q.type === 'mc') return lab + (q.opts || []).map(function (o) { return '<label class="cbx"><input type="radio" name="' + id + '" value="' + esc(o) + '"> ' + esc(o) + '</label>'; }).join('<br>');
      if (q.type === 'check') return lab + (q.opts || []).map(function (o) { return '<label class="cbx"><input type="checkbox" name="' + id + '" value="' + esc(o) + '"> ' + esc(o) + '</label>'; }).join('<br>');
      if (q.type === 'scale') { var a = []; for (var k = 1; k <= 5; k++) a.push('<label class="cbx"><input type="radio" name="' + id + '" value="' + k + '"> ' + bn(k) + '</label>'); return lab + a.join(''); }
      return lab + '<input class="inp" id="' + id + '">';
    }).join('');
    DR.show('s-extra');
  }
  DR.on($('eBtn'), 'click', function () {
    var ex = x.extras || [], out = {}, miss = '';
    ex.forEach(function (q, i) {
      var id = 'ex' + i, v;
      if (q.type === 'mc' || q.type === 'scale') { var r = document.querySelector('input[name="' + id + '"]:checked'); v = r ? r.value : ''; }
      else if (q.type === 'check') v = [].map.call(document.querySelectorAll('input[name="' + id + '"]:checked'), function (c) { return c.value; });
      else v = ($(id).value || '').trim().slice(0, 500);
      if (q.req && (!v || (v.length === 0))) miss = miss || q.t;
      out[q.id || ('x' + i)] = v;
    });
    if (miss) { $('eErr').textContent = '"' + miss + '" — এটা পূরণ করা বাধ্যতামূলক।'; return; }
    var b = this; b.disabled = true;
    API.update('attempts/' + aid, { extras: out, extrasAt: API.now() }).then(function () { b.disabled = false; showDone(false); },
      function (e) { b.disabled = false; if (e.code === 'permission-denied') showDone(false); else $('eErr').textContent = DR.msg(e); });
  });

  // ───────── done & result ─────────
  function showDone(late) {
    finishRunning();
    var c = $('doneCard'), rid = aid;
    c.innerHTML = '<div style="font-size:44px">✅</div><h2>জমা হয়েছে</h2>' +
      (late ? '<p class="mut">সময় শেষ হয়ে গিয়েছিল — শেষবার সেভ হওয়া উত্তরগুলো দিয়ে নম্বর হিসাব হবে।</p>' : '') +
      '<div id="doneRes">' + DR.scene('grade', 'নম্বর হিসাব হচ্ছে…', 'সঠিক উত্তর মিলিয়ে খাতা দেখা হচ্ছে') + '</div><div class="acts" id="doneActs" style="justify-content:center"></div>';
    DR.show('s-done');
    var acts = '';
    if (who && who.kind === 'student') acts += '<a class="btn pri" data-go href="/">ড্যাশবোর্ড</a>';
    if (DR.keyOpen(x)) acts += '<a class="btn ghost" data-go href="/' + slug + '/review">উত্তরপত্র</a>';
    if (DR.rankOpen(x) && x.rankMode !== 'never') acts += '<a class="btn ghost" data-go href="/' + slug + '/merit">🏆 মেধাতালিকা</a>';
    if (!who || who.kind !== 'student') acts += '<a class="btn ghost" data-go href="/result">রেজাল্ট খুঁজুন</a>';
    if (!who || who.kind !== 'student') acts += '<button class="btn ghost" type="button" id="otherBtn">👥 অন্য কেউ পরীক্ষা দেবে</button>';
    if (x.on && DR.nowS() >= x.start) acts += '<button class="btn ghost" type="button" id="againBtn">🔁 আবার দাও (সেভ হবে না)</button>';
    $('doneActs').innerHTML = acts;
    DR.on($('againBtn'), 'click', function () { askRepeat(att.name, att.district || '', att.phone); });
    DR.on($('otherBtn'), 'click', function () { API.signOut().then(function () { location.reload(); }); });
    if (late) API.hubBeacon('grade', { examId: examId });
    var stop = API.listen('results/' + rid, function (r) {
      if (!r) return;
      try { localStorage.removeItem(lsKey()); } catch (e) {}
      DR.Student.withRank(x, r, function (rr) { $('doneRes').innerHTML = DR.Student.resultHtml(x, rr); DR.Fx.celebrate(x, rr); });
      if (stop) stop();
      clearTimeout(timers.slow);
    });
    timers.slow = setTimeout(function () {
      var el = $('doneRes'); if (el && el.querySelector('.scene')) el.querySelector('.sub').textContent = 'একটু সময় লাগছে — পরে ড্যাশবোর্ডে বা "রেজাল্ট খুঁজুন"-এ দেখতে পাবে।';
    }, 30000);
  }

  // ───────── review / answer key ─────────
  E.review = function (s) {
    slug = s; clearTimers();
    DR.setTitle('উত্তরপত্র');
    DR.loading('fetch', 'উত্তরপত্র আনা হচ্ছে…');
    var ex, q, key, mine = null, myRes = null;
    API.get('slugs/' + s).then(function (r) {
      if (!r) throw { code: 'nf' }; examId = r.examId;
      return API.get('exams/' + examId, true);
    }).then(function (e) {
      if (!e) throw { code: 'nf' }; ex = e; x = e; x._id = examId;
      if (!DR.keyOpen(e)) throw { code: 'locked' };
      return API.user() ? null : API.signInAnon();
    }).then(function () {
      return DR.Student.whoami();
    }).then(function (w) {
      who = w; DR.Student.showWho();
      var uid = API.user().uid;
      return Promise.all([API.get('examQ/' + examId), API.get('examKey/' + examId),
        API.get('attempts/' + examId + '_' + uid).catch(function () { return null; }),
        API.get('results/' + examId + '_' + uid).catch(function () { return null; })]);
    }).then(function (r) {
      if (r[2] || who.kind !== 'student') return r;
      return earlier().then(function (a) {             // sat with my number without logging in
        if (!a) return r;
        return API.get('results/' + examId + '_' + a.uid).catch(function () { return null; }).then(function (z) { return [r[0], r[1], a, z]; });
      });
    }).then(function (r) {
      q = r[0] && r[0].q || []; key = r[1] || { k: [], x: [] }; mine = r[2]; myRes = r[3];
      DR.Exam._rv = { ex: ex, q: q, key: key, mine: mine };
      $('rvName').textContent = ex.name + ' — উত্তরপত্র';
      $('rvSum').innerHTML = myRes ? '<p>তোমার নম্বর <b>' + DR.num(myRes.score) + '</b>/' + DR.num(myRes.fullMarks) + ' · সঠিক ' + bn(myRes.correct) + ' · ভুল ' + bn(myRes.wrong) + ' · বাদ ' + bn(myRes.blank) + '</p>' : '<p class="mut small">তুমি এই পরীক্ষা দাওনি — শুধু সঠিক উত্তর ও ব্যাখ্যা দেখানো হচ্ছে।</p>';
      $('rvMerit').setAttribute('href', '/' + s + '/merit'); $('rvMerit').setAttribute('data-go', '');
      $('rvMerit').classList.toggle('hide', !(DR.rankOpen(ex) && ex.rankMode !== 'never'));
      $('rvDrill').classList.toggle('hide', !DR.Practice.fromPaper(ex, q, key, mine).length);
      ['rvTabs', 'rvPrint'].forEach(function (i) { $(i).classList.remove('hide'); });
      drawReview('all');
      DR.show('s-review');
    }).catch(function (e) {
      if (e && e.code === 'locked') DR.fail('উত্তরপত্র এখনো বন্ধ', ex.keyMode === 'auto' ? 'পরীক্ষা শেষ হলে (' + DR.label(ex.end) + ') খুলবে।' : 'অ্যাডমিন খুলে দিলে দেখা যাবে।');
      else if (e && e.code === 'nf') DR.fail('পরীক্ষা পাওয়া যায়নি', 'লিংকটা ঠিক আছে কিনা দেখুন।');
      else DR.fail('উত্তরপত্র আনা গেল না', DR.msg(e), function () { E.review(s); });
    });
  };
  function drawReview(filter) {
    var R = DR.Exam._rv, ans = (R.mine && R.mine.answers) || {}, secTitle = {}, last = null, h = '', cnt = { all: R.q.length, wrong: 0, skip: 0 };
    R.q.forEach(function (q, i) { var a = ans[q.id]; if (a === undefined) cnt.skip++; else if (R.key && a !== R.key.k[i]) cnt.wrong++; });
    (R.ex.sections || []).forEach(function (s) { secTitle[s.n] = s.title; });
    R.q.forEach(function (q, i) {
      var k = R.key ? R.key.k[i] : -1, a = ans[q.id], state = a === undefined ? 's' : !R.key ? 'n' : a === k ? 'r' : 'w';
      if (filter === 'wrong' && state !== 'w') return;
      if (filter === 'skip' && state !== 's') return;
      if ((R.ex.sections || []).length > 1 && q.s !== last) { h += '<div class="secdiv">📘 ' + esc(secTitle[q.s] || ('অংশ ' + bn(q.s))) + '</div>'; last = q.s; }
      h += '<div class="q"><div class="qt"><b>' + bn(i + 1) + '.</b>' + esc(q.t || '') + (R.mine && state !== 'n' ? '<span class="tagr ' + state + '">' + (state === 'r' ? 'সঠিক' : state === 'w' ? 'ভুল' : 'উত্তর দাওনি') + '</span>' : '') + '</div>' +
        (q.img ? '<img class="qimg" loading="lazy" src="' + esc(img(q.img)) + '" alt="">' : '') +
        q.o.map(function (o, j) { return '<div class="opt' + (j === k ? ' right' : j === a ? (R.key ? ' wrong' : ' sel') : '') + '"><span class="lb">' + DR.LBL[j] + '</span><span>' + esc(o) + '</span></div>'; }).join('') +
        (R.key && R.key.x && R.key.x[i] ? '<div class="expl">💡 ' + esc(R.key.x[i]) + '</div>' : '') + '</div>';
    });
    var NM = { all: 'সব', wrong: 'ভুল', skip: 'বাদ' };
    [].forEach.call($('rvTabs').children, function (b) { var f = b.getAttribute('data-f'); b.classList.toggle('on', f === filter); b.innerHTML = NM[f] + ' <span class="tc">' + bn(cnt[f]) + '</span>'; });
    $('rvList').innerHTML = h || '<div class="card empty">এই তালিকায় কোনো প্রশ্ন নেই।</div>';
  }
  DR.on($('rvTabs'), 'click', function (e) {
    var bt = e.target.closest ? e.target.closest('[data-f]') : e.target, f = bt && bt.getAttribute('data-f'); if (!f) return;
    [].forEach.call(this.children, function (b) { b.classList.toggle('on', b.getAttribute('data-f') === f); });
    drawReview(f);
  });
  DR.on($('rvDrill'), 'click', function () {
    var R = DR.Exam._rv; DR.Practice.start(DR.Practice.fromPaper(R.ex, R.q, R.key, R.mine));
  });
  DR.on($('rvPrint'), 'click', function () {
    var R = DR.Exam._rv; DR.Print.chooser(R.ex, R.q, R.key);
  });
})();
