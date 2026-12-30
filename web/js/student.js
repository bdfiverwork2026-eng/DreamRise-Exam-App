/* Student side: login, registration, first PIN, dashboard, progress, portal, merit list. */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn;
  var S = DR.Student = {};
  var dash = null, dashAt = 0, cdTimer = null;

  // ───────── who am I ─────────
  // resolves to { kind: 'none'|'anon'|'admin'|'student', student, admin }
  S.whoami = function () {
    var u = API.user();
    if (!u) return Promise.resolve({ kind: 'none' });
    if (u.anon) return Promise.resolve({ kind: 'anon', uid: u.uid });
    return API.get('students/' + u.uid).then(function (st) {
      if (st) { st.uid = u.uid; DR.me = st; return { kind: 'student', student: st }; }
      return API.get('admins/' + u.uid).then(function (ad) {
        return ad ? { kind: 'admin', admin: ad } : { kind: 'none' };
      }, function () { return { kind: 'none' }; });
    });
  };
  S.showWho = function () {
    var u = API.user(), me = DR.me;
    var adm = DR.path().indexOf('/admin') === 0;
    $('who').textContent = adm ? (DR.adminName || '') : (me && u && !u.anon ? me.name : '');
    $('logoutBtn').classList.toggle('hide', !u || u.anon);
  };
  DR.on($('logoutBtn'), 'click', function () {
    DR.confirm('<h2>বের হবেন?</h2>', 'বের হন', function () {
      API.signOut().then(function () { DR.me = null; DR.go(DR.path().indexOf('/admin') === 0 ? '/admin' : '/'); });
    });
  });

  // ───────── home ─────────
  S.home = function () {
    DR.setTitle('');
    DR.loading('dash', 'আপনার ড্যাশবোর্ড আনা হচ্ছে…');
    S.whoami().then(function (w) {
      S.showWho();
      if (w.kind === 'admin') { DR.go('/admin'); return; }
      if (w.kind !== 'student') { if (w.kind === 'anon') API.signOut(); S.auth(); return; }
      if (w.student.status === 'pending') { DR.show('s-pending'); return; }
      if (w.student.status !== 'active') { DR.fail('অ্যাকাউন্ট বন্ধ আছে', 'অ্যাডমিনের সাথে যোগাযোগ করুন।'); return; }
      S.dashboard();
    }).catch(function (e) { DR.fail('তথ্য আনা গেল না', DR.msg(e), S.home); });
  };
  DR.on($('pendRetry'), 'click', function () { S.home(); });

  // ───────── auth ─────────
  S.auth = function (msg, phone) {
    DR.setTitle('লগইন');
    $('lErr').textContent = msg || '';
    if (phone) $('lPhone').value = phone;
    $('setpinBox').classList.add('hide');
    DR.show('s-auth');
  };
  DR.on($('authTabs'), 'click', function (e) {
    var t = e.target.getAttribute('data-t'); if (!t) return;
    [].forEach.call(this.children, function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    $('authLogin').classList.toggle('hide', t !== 'login');
    $('authReg').classList.toggle('hide', t !== 'reg');
  });
  function busy(btn, on, text) { btn.disabled = on; if (text) { btn.setAttribute('data-t', btn.getAttribute('data-t') || btn.textContent); btn.textContent = on ? text : btn.getAttribute('data-t'); } }
  function afterLogin() {
    var back = DR.load('dr_back'); DR.store('dr_back', null);
    if (back && back !== '/') DR.go(back); else S.home();
  }
  DR.on($('lBtn'), 'click', function () {
    var ph = DR.phone($('lPhone').value), pin = DR.en($('lPin').value), b = this;
    $('lErr').textContent = '';
    if (!ph) { $('lErr').textContent = 'সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।'; return; }
    if (!DR.pinOk(pin)) { $('lErr').textContent = 'PIN ঠিক করে লিখুন।'; return; }
    busy(b, true, 'যাচাই হচ্ছে…');
    API.signIn(DR.email(ph), DR.pass(pin)).then(function () { busy(b, false); afterLogin(); }, function (e) {
      if (!/credential|wrong-password|user-not-found/.test(e.code)) { busy(b, false); $('lErr').textContent = DR.msg(e); return; }
      // maybe an imported student without a PIN yet
      API.hub('pinStatus', { phone: ph }).then(function (r) {
        busy(b, false);
        if (r && r.ok && r.exists && !r.pinSet) { $('setpinBox').classList.remove('hide'); $('spName').focus(); return; }
        $('lErr').textContent = r && r.ok && !r.exists ? 'এই নম্বরে কোনো অ্যাকাউন্ট নেই — "নতুন নিবন্ধন" করুন।' : 'মোবাইল নম্বর বা PIN ভুল।';
      }, function () { busy(b, false); $('lErr').textContent = 'মোবাইল নম্বর বা PIN ভুল।'; });
    });
  });
  DR.on($('lPin'), 'keydown', function (e) { if (e.keyCode === 13) $('lBtn').click(); });
  DR.on($('spBtn'), 'click', function () {
    var ph = DR.phone($('lPhone').value), name = DR.name($('spName').value), pin = DR.en($('spPin').value), b = this;
    $('spErr').textContent = '';
    if (name.length < 2) { $('spErr').textContent = 'নাম লিখুন।'; return; }
    if (DR.pinNew(pin)) { $('spErr').textContent = DR.pinNew(pin); return; }
    if (pin !== DR.en($('spPin2').value)) { $('spErr').textContent = 'দুইবার একই PIN দিন।'; return; }
    busy(b, true, 'সেট হচ্ছে…');
    API.hub('setPin', { phone: ph, name: name, pin: pin }).then(function (r) {
      if (!r || !r.ok) { busy(b, false); $('spErr').textContent = (r && r.message) || 'হয়নি।'; return; }
      return API.signIn(DR.email(ph), DR.pass(pin)).then(function () { busy(b, false); afterLogin(); });
    }).catch(function (e) { busy(b, false); $('spErr').textContent = DR.msg(e); });
  });
  DR.on($('rBtn'), 'click', function () {
    var name = DR.name($('rName').value), dist = DR.name($('rDist').value), ph = DR.phone($('rPhone').value), pin = DR.en($('rPin').value), b = this;
    $('rErr').textContent = '';
    if (name.length < 2) { $('rErr').textContent = 'নাম লিখুন।'; return; }
    if (!dist) { $('rErr').textContent = 'জেলা লিখুন।'; return; }
    if (!ph) { $('rErr').textContent = 'সঠিক মোবাইল নম্বর দিন।'; return; }
    if (DR.pinNew(pin)) { $('rErr').textContent = DR.pinNew(pin); return; }
    if (pin !== DR.en($('rPin2').value)) { $('rErr').textContent = 'দুইবার একই PIN দিন।'; return; }
    busy(b, true, 'নিবন্ধন হচ্ছে…');
    API.signUp(DR.email(ph), DR.pass(pin)).then(function (uid) {
      return API.set('students/' + uid, { phone: ph, name: name.slice(0, 60), district: dist.slice(0, 40), status: 'pending', batches: [], createdAt: API.now(), pinSet: true });
    }).then(function () { busy(b, false); DR.show('s-pending'); S.showWho(); }, function (e) { busy(b, false); $('rErr').textContent = DR.msg(e); });
  });

  // Everything sat with my number, logged in or not. Old rules or a pending account → only my own rows.
  S.byPhone = function (coll, examId) {
    var me = DR.me, f = examId ? [['examId', '==', examId]] : [];
    return API.query(coll, f.concat([['phone', '==', me.phone]])).catch(function () { return API.query(coll, f.concat([['uid', '==', me.uid]])); });
  };
  // one row per exam: the first real try (the one that is ranked), else the first practice
  S.firstOf = function (rows, key) {
    var o = {};
    rows.forEach(function (r) {
      var f = o[r.examId];
      if (!f || (!!f.practice !== !!r.practice ? f.practice : (r[key] || 0) < (f[key] || 0))) o[r.examId] = r;
    });
    return o;
  };

  // ───────── dashboard ─────────
  S.dashboard = function () {
    var me = DR.me;
    DR.setTitle('ড্যাশবোর্ড');
    Promise.all([
      API.query('exams', [['status', '==', 'published']]),
      S.byPhone('results'),
      S.byPhone('attempts'),
      API.query('batches', []),
      API.query('notices', [['active', '==', true]], ['at', 'desc'], 30).catch(function () { return []; })
    ]).then(function (r) {
      var batchName = {}; r[3].forEach(function (b) { batchName[b._id] = b.name; });
      var res = S.firstOf(r[1], 'submittedAt');
      // an unfinished try on someone else's device is not mine to continue
      var att = S.firstOf(r[2].filter(function (x) { return x.uid === me.uid || x.status === 'submitted'; }), 'startedAt');
      r[2].forEach(function (x) { if (res[x.examId] && res[x.examId].uid === x.uid) att[x.examId] = x; });
      r[2].forEach(function (x) { if (x.uid === me.uid && x.status === 'active' && !res[x.examId]) att[x.examId] = x; });
      var mine = me.batches || [];
      var exams = r[0].filter(function (x) {
        if (res[x._id] || att[x._id]) return true;                  // whatever I sat stays, also from another batch's link
        return x.on && (x.visibility === 'open' || mine.some(function (b) { return (x.batches || []).indexOf(b) >= 0; }));
      });
      var notices = r[4].filter(function (n) { return !n.batches || !n.batches.length || n.batches.some(function (b) { return mine.indexOf(b) >= 0; }); });
      dashAt = Date.now();
      dash = { exams: exams, res: res, att: att, batchName: batchName, notices: notices, mine: mine };
      render();
      DR.Practice.tab(dash);
      DR.show('s-dash');
    }).catch(function (e) { DR.fail('ড্যাশবোর্ড আনা গেল না', DR.msg(e), S.dashboard); });
  };
  function render() {
    var me = DR.me;
    $('dHello').textContent = 'স্বাগতম, ' + me.name;
    $('dSub').textContent = (me.district || '') + ' · ' + me.phone;
    $('dBatches').innerHTML = dash.mine.length ? DR.grid(dash.mine.map(function (b) { return dash.batchName[b] || b; })) : '<div class="small mut">এখনো কোনো ব্যাচে যুক্ত নন</div>';
    $('dNotices').innerHTML = dash.notices.map(function (n) { return '<div class="notice">📢 ' + esc(n.text) + '<small>' + DR.label(n.at) + '</small></div>'; }).join('');
    var now = [], past = [];
    dash.exams.forEach(function (x) { (DR.phase(x) === 'ended' ? past : now).push(x); });
    now.sort(function (a, b) { return a.start - b.start; });
    past.sort(function (a, b) { return b.end - a.end; });
    $('dNow').innerHTML = now.map(card).join('') || '<div class="card empty">এখন কোনো পরীক্ষা নেই।</div>';
    $('dPast').innerHTML = past.map(card).join('') || '<div class="card empty">এখনো কোনো পরীক্ষা শেষ হয়নি।</div>';
    progress(past);
    tick();
  }
  function me() { return DR.me || {}; }
  function card(x) {
    var ph = DR.phase(x), r = dash.res[x._id], a = dash.att[x._id];
    var chip = ph === 'live' ? '<span class="chip live">চলছে</span>' : ph === 'upcoming' ? '<span class="chip">আসন্ন</span>' : '<span class="chip gray">শেষ</span>';
    var h = '<div class="ecard ' + ph + '"><h2>' + esc(x.name) + '</h2>' +
      '<div class="when">' + (ph === 'upcoming' ? 'শুরু: ' + DR.label(x.start) : DR.label(x.start) + ' – ' + DR.label(x.end)) + ' · ' + bn(x.minutes) + ' মিনিট · ' + bn(x.totalQ) + 'টি প্রশ্ন</div>';
    if (ph === 'upcoming') h += '<div class="cdline" data-cd="' + x.start + '">⏳ শুরু হতে …</div>';
    h += '<div class="chips">' + chip + (x.visibility !== 'open' ? '<span class="chip gray">ব্যাচের পরীক্ষা</span>' : '') + '</div>';
    if (x.desc) h += '<div class="small mut">' + esc(x.desc) + '</div>';
    if (r) h += '<div class="my">তোমার নম্বর: <b>' + DR.num(r.score) + '</b> / ' + DR.num(r.fullMarks) + (r.practice ? ' <span class="chip gray">অনুশীলন</span>' : '') + (r.uid !== me().uid ? ' <span class="chip gray">লগইন ছাড়া দেওয়া</span>' : '') + '</div>';
    else if (a && a.status === 'submitted') h += '<div class="my">জমা দেওয়া হয়েছে — নম্বর হিসাব হচ্ছে…</div>';
    h += '<div class="acts">';
    var link = '/' + x.slug, again = '<a class="btn ghost sm" data-go href="' + link + '">🔁 আবার দাও</a>';
    if (ph === 'live' && x.on) h += (a ? (a.status === 'active' ? '<a class="btn pri sm" data-go href="' + link + '">চালিয়ে যান</a>' : again) : '<a class="btn pri sm" data-go href="' + link + '">পরীক্ষা দিন</a>');
    else if (ph === 'upcoming') h += '<a class="btn ghost sm" data-go href="' + link + '">বিস্তারিত</a>';
    else if (x.on) h += a ? again : '<a class="btn ghost sm" data-go href="' + link + '">অনুশীলন করুন</a>';
    if (r) h += '<button class="btn ghost sm" type="button" data-res="' + x._id + '">রেজাল্ট</button>';
    if (DR.keyOpen(x)) h += '<a class="btn ghost sm" data-go href="' + link + '/review">উত্তরপত্র</a>';
    else if (ph !== 'upcoming') h += '<button class="btn ghost sm" type="button" disabled>🔒 উত্তরপত্র</button>';
    if (DR.rankOpen(x) && x.rankMode !== 'never') h += '<a class="btn ghost sm" data-go href="' + link + '/merit">🏆 মেধাতালিকা</a>';
    return h + '</div></div>';
  }
  DR.on($('dExams'), 'click', function (e) {
    var id = e.target.getAttribute && e.target.getAttribute('data-res'); if (!id) return;
    var x = dash.exams.filter(function (z) { return z._id === id; })[0];
    S.resultModal(x, dash.res[id]);
  });
  S.resultModal = function (x, r) {
    DR.modal('<h2>' + esc(x.name) + '</h2><div id="rmBody">' + resultHtml(x, r) + '</div>');
    S.withRank(x, r, function (rr) { var b = $('rmBody'); if (b && rr.rank) { b.innerHTML = resultHtml(x, rr); DR.Fx.celebrate(x, rr); } });
  };
  // the merit position lives in portal/<exam>_<phone>, readable only while ranking is open
  S.withRank = function (x, r, cb) {
    if (!r || r.practice || !DR.rankOpen(x) || x.rankMode === 'never') { cb(r); return; }
    API.get('portal/' + (x._id || r.examId) + '_' + r.phone).then(function (p) {
      cb(p ? Object.assign({}, r, { rank: p.rank, outOf: p.outOf, percentile: p.percentile }) : r);
    }, function () { cb(r); });
  };
  function resultHtml(x, r) {
    var open = DR.rankOpen(x) && x.rankMode !== 'never';
    var h = '<div class="score"><div class="big">' + DR.num(r.score) + '</div><div class="of">মোট ' + DR.num(r.fullMarks) + ' নম্বরের মধ্যে</div>' +
      (r.pass === true || r.pass === false ? '<div class="chips" style="justify-content:center"><span class="chip ' + (r.pass ? 'ok' : 'neg') + '">' + (r.pass ? 'পাস' : 'ফেল') + '</span></div>' : '') + '</div>' +
      '<div class="breakdown"><div><b>' + bn(r.correct) + '</b>সঠিক</div><div><b>' + bn(r.wrong) + '</b>ভুল</div><div><b>' + bn(r.blank) + '</b>উত্তর দেয়নি</div></div>';
    if (open && r.rank) h += '<p class="center">' + DR.Fx.medal(r.rank) + 'মেধাক্রম <b>' + bn(r.rank) + '</b> / ' + bn(r.outOf) + (r.percentile != null ? ' · তোমার চেয়ে কম পেয়েছে ' + DR.num(r.percentile) + '%' : '') + '</p>';
    else if (open && r.pass === false && !r.practice) h += '<p class="center mut small">পাস না হওয়ায় কোনো মেধাক্রম নেই।</p>';
    else if (!r.practice && x.rankMode !== 'never') h += '<p class="center mut small">মেধাক্রম প্রকাশ হবে ' + (x.rankMode === 'auto' ? DR.label(x.end) + '-এ' : 'অ্যাডমিন প্রকাশ করলে') + '।</p>';
    if (r.repeat) h += '<p class="center mut small">এই নম্বরে আগেই পরীক্ষা দেওয়া হয়েছে। এবারেরটা সেভ হয়নি, মেধাতালিকা আর ড্যাশবোর্ডে প্রথমবারেরটাই থাকবে।</p>';
    else if (r.practice) h += '<p class="center mut small">সময়ের পরে দেওয়া — অনুশীলন হিসেবে, মেধাতালিকায় নেই।</p>';
    if (r.parts && r.parts.length) {
      h += '<div class="tblw"><table class="tbl"><tr><th>নম্বরের ভাগ</th><th>পেয়েছে</th><th>পূর্ণমান</th></tr><tr><td>MCQ</td><td>' + DR.num(r.mcq) + '</td><td>' + DR.num(r.mcqFull) + '</td></tr>' +
        r.parts.map(function (p) { return '<tr><td>' + esc(p.t) + (p.pass === false ? ' ❌' : p.pass ? ' ✅' : '') + '</td><td>' + (p.score == null ? '—' : DR.num(p.score)) + '</td><td>' + (p.full ? DR.num(p.full) : 'বাড়তি') + '</td></tr>'; }).join('') + '</table></div>';
    } else if (!r.practice && (x.parts || []).length && !x.partsOn) h += '<p class="center mut small">এটা শুধু MCQ-এর নম্বর। ' + esc(x.parts.map(function (p) { return p.t; }).join(', ')) + ' নম্বর পরে যোগ হবে।</p>';
    if (r.secs && r.secs.length > 1) {
      h += '<div class="tblw"><table class="tbl"><tr><th>অংশ</th><th>নম্বর</th><th>সঠিক</th><th>ভুল</th></tr>' +
        r.secs.map(function (s) { return '<tr><td>' + esc(s.title || ('অংশ ' + bn(s.n))) + (s.pass === false ? ' ❌' : s.pass ? ' ✅' : '') + '</td><td>' + DR.num(s.score) + '</td><td>' + bn(s.correct) + '</td><td>' + bn(s.wrong) + '</td></tr>'; }).join('') + '</table></div>';
    }
    if (!r.repeat) h += DR.Sheet.buttons(x, r);
    return h;
  }
  S.resultHtml = resultHtml;
  function tick() {
    clearInterval(cdTimer);
    function step() {
      var els = document.querySelectorAll('[data-cd]'), now = DR.nowS(), reload = false;
      if (!els.length) { clearInterval(cdTimer); return; }
      for (var i = 0; i < els.length; i++) {
        var s = (Number(els[i].getAttribute('data-cd')) - now) / 1000;
        if (s <= 0) { reload = true; continue; }
        els[i].textContent = '⏳ শুরু হতে ' + DR.left(s);
      }
      if (reload && DR.screen === 's-dash') { clearInterval(cdTimer); setTimeout(S.dashboard, 1200); }
    }
    step(); cdTimer = setInterval(step, 1000);
  }
  DR.on($('dTabs'), 'click', function (e) {
    var t = e.target.getAttribute('data-t'); if (!t) return;
    [].forEach.call(this.children, function (b) { b.classList.toggle('on', b.getAttribute('data-t') === t); });
    $('dExams').classList.toggle('hide', t !== 'exams');
    $('dProgress').classList.toggle('hide', t !== 'progress');
    $('dPractice').classList.toggle('hide', t !== 'practice');
    if (Date.now() - dashAt > 45e3) S.dashboard();          // fresh marks each time a tab is opened
    else if (t === 'practice') DR.Practice.load();
  });
  document.addEventListener('visibilitychange', function () { if (!document.hidden && DR.screen === 's-dash' && DR.me && Date.now() - dashAt > 120e3) S.dashboard(); });

  // ───────── progress ─────────
  // every exam I sat shows here at once; averages use only the real (ranked) tries
  function progress(past) {
    var all = dash.exams.filter(function (x) { return dash.res[x._id]; }).sort(function (a, b) { return a.end - b.end; });
    var done = all.filter(function (x) { return !dash.res[x._id].practice; });
    var wait = dash.exams.filter(function (x) { var a = dash.att[x._id]; return a && a.status === 'submitted' && !dash.res[x._id]; });
    var missed = past.filter(function (x) { return !dash.res[x._id] && !dash.att[x._id]; });
    var pcts = done.map(function (x) { var r = dash.res[x._id]; return r.fullMarks ? Math.max(0, r.score / r.fullMarks * 100) : 0; });
    var avg = pcts.length ? pcts.reduce(function (a, b) { return a + b; }, 0) / pcts.length : 0;
    var best = pcts.length ? Math.max.apply(null, pcts) : 0;
    var h = '<div class="stats"><div class="stat"><b>' + bn(done.length) + '</b><span>পরীক্ষা দিয়েছ</span></div><div class="stat"><b>' + (pcts.length ? DR.num(avg) + '%' : '—') + '</b><span>গড়</span></div><div class="stat"><b>' + (pcts.length ? DR.num(best) + '%' : '—') + '</b><span>সর্বোচ্চ</span></div></div>';
    if (wait.length) h += '<div class="note info on">⏳ ' + esc(wait.map(function (x) { return x.name; }).join(', ')) + ' — নম্বর হিসাব হচ্ছে, কয়েক মিনিট পর আবার দেখো।</div>';
    if (pcts.length >= 2) h += '<div class="card"><h2>নম্বরের ধারা (%)</h2>' + DR.Fx.lines(done.map(function (x, i) {
      var full = dash.res[x._id].fullMarks, st = x.stats || {};
      return { name: x.name, me: pcts[i], avg: DR.rankOpen(x) && x.rankMode !== 'never' && st.ranked && full ? Math.max(0, st.avg / full * 100) : null };
    })) + '</div>';
    var subs = DR.subjects((done.length ? done : all).map(function (x) { return dash.res[x._id]; }));
    if (subs.length) h += '<div class="card"><h2>সাবজেক্ট অনুযায়ী (দুর্বলটা আগে)</h2>' + DR.Fx.bars(subs.map(function (z) { return { t: z.t, p: z.p, note: 'সঠিক ' + bn(z.c) + '/' + bn(z.n) }; })) + '</div>';
    if (all.length) {
      h += '<div class="card"><h2>পরীক্ষা অনুযায়ী</h2><div class="tblw"><table class="tbl"><tr><th>পরীক্ষা</th><th>নম্বর</th><th>%</th><th>মেধাক্রম</th></tr>' +
        all.slice().reverse().map(function (x) {
          var r = dash.res[x._id], rk = r.practice ? '<span class="chip gray">অনুশীলন</span>' : x.rankMode === 'never' ? '—' : DR.rankOpen(x) ? '—' : '<span class="mut small">' + (x.rankMode === 'auto' && x.rankPub !== '0' ? DR.label(x.end) + '-এ' : 'প্রকাশ হলে') + '</span>';
          return '<tr><td>' + esc(x.name) + '<br><span class="mut small">' + DR.dateOnly(x.end) + '</span></td><td>' + DR.num(r.score) + '/' + DR.num(r.fullMarks) + '</td><td>' + DR.num(r.fullMarks ? r.score / r.fullMarks * 100 : 0) + '</td><td data-rk="' + x._id + '">' + rk + '</td></tr>';
        }).join('') + '</table></div></div>';
    } else if (!wait.length) h += '<div class="card empty">এখনো কোনো পরীক্ষার ফল নেই। একটা পরীক্ষা দিলেই এখানে নম্বর, সাবজেক্ট আর উন্নতির হিসাব আসবে।<br><br><span class="small">লগইন ছাড়া দিয়ে থাকলে সেখানে <b>' + esc(DR.me.phone) + '</b> নম্বরটাই দিতে হবে, নইলে এখানে যোগ হবে না।</span></div>';
    if (missed.length) h += '<div class="card"><h2>যে পরীক্ষাগুলো দাওনি</h2>' + missed.map(function (x) { return '<div class="small">• ' + esc(x.name) + ' <span class="mut">(' + DR.dateOnly(x.end) + ')</span></div>'; }).join('') + '</div>';
    $('dProgress').innerHTML = h;
    done.forEach(function (x) {
      S.withRank(x, Object.assign({ examId: x._id }, dash.res[x._id]), function (rr) {
        var td = document.querySelector('[data-rk="' + x._id + '"]'); if (td && rr.rank) td.textContent = bn(rr.rank) + '/' + bn(rr.outOf);
      });
    });
  }

  // ───────── public result search ─────────
  S.portal = function () {
    DR.setTitle('রেজাল্ট');
    DR.loading('fetch', 'পরীক্ষার তালিকা আনা হচ্ছে…');
    API.query('exams', [['status', '==', 'published']]).then(function (list) {
      var open = list.filter(function (x) { return DR.rankOpen(x) && x.rankMode !== 'never'; }).sort(function (a, b) { return b.end - a.end; });
      $('pExam').innerHTML = open.map(function (x) { return '<option value="' + x._id + '">' + esc(x.name) + '</option>'; }).join('') || '<option value="">এখনো কোনো রেজাল্ট প্রকাশ হয়নি</option>';
      S._portalExams = open;
      $('pOut').innerHTML = '';
      DR.show('s-portal');
    }).catch(function (e) { DR.fail('তালিকা আনা গেল না', DR.msg(e), S.portal); });
  };
  DR.on($('pBtn'), 'click', function () {
    var id = $('pExam').value, ph = DR.phone($('pPhone').value);
    $('pErr').textContent = '';
    if (!id) return;
    if (!ph) { $('pErr').textContent = 'সঠিক মোবাইল নম্বর দিন।'; return; }
    $('pOut').innerHTML = DR.scene('grade', 'খোঁজা হচ্ছে…');
    var x = S._portalExams.filter(function (z) { return z._id === id; })[0];
    API.get('portal/' + id + '_' + ph).catch(function (e) { if (e.code === 'permission-denied') return null; throw e; }).then(function (r) {
      if (!r) { $('pOut').innerHTML = '<div class="card empty">এই নম্বরে এই পরীক্ষার কোনো রেজাল্ট পাওয়া যায়নি।</div>'; return; }
      $('pOut').innerHTML = '<div class="card"><h2>' + esc(r.name) + '</h2><p class="mut small">' + esc(r.district || '') + ' · ' + esc(x.name) + '</p>' + resultHtml(x, r) + '</div>';
      DR.Fx.celebrate(x, r);
    }).catch(function (e) { $('pOut').innerHTML = '<div class="card empty">' + esc(DR.msg(e)) + '</div>'; });
  });

  // ───────── merit list ─────────
  S.merit = function (slug) {
    DR.setTitle('মেধাতালিকা');
    DR.loading('grade', 'মেধাতালিকা সাজানো হচ্ছে…');
    API.get('slugs/' + slug).then(function (s) {
      if (!s) throw { code: 'nf' };
      return Promise.all([API.get('exams/' + s.examId), API.get('ranks/' + s.examId).catch(function () { return null; }), DR.me ? null : S.whoami().catch(function () { return null; })]);
    }).then(function (r) {
      var x = r[0], rk = r[1];
      if (!x) throw { code: 'nf' };
      $('mName').textContent = x.name + ' — মেধাতালিকা';
      if (!rk || !rk.list) {
        $('mSub').textContent = x.rankMode === 'never' ? 'এই পরীক্ষার মেধাতালিকা প্রকাশ হবে না।' : 'মেধাতালিকা এখনো প্রকাশ হয়নি' + (x.rankMode === 'auto' ? ' — প্রকাশ হবে ' + DR.label(x.end) + '-এ।' : '।');
        $('mTbl').innerHTML = ''; $('mPdf').classList.add('hide'); DR.show('s-merit'); return;
      }
      $('mSub').textContent = 'মোট ' + bn(rk.list.length) + ' জন · পূর্ণমান ' + DR.num(rk.fullMarks);
      var myPhone = DR.me && DR.me.phone;
      function isMe(p) { return !!myPhone && p.p === myPhone.slice(-3) && DR.me.name === p.n; }
      function draw(q) {
        q = (q || '').toLowerCase();
        $('mTbl').innerHTML = '<tr><th>#</th><th>নাম</th><th>জেলা</th><th>নম্বর</th></tr>' + rk.list.filter(function (p) {
          return !q || (p.n + ' ' + p.d).toLowerCase().indexOf(q) >= 0;
        }).slice(0, 1000).map(function (p) {
          return '<tr' + (isMe(p) ? ' class="me"' : '') + '><td>' + (!p.r ? '' : p.r <= 3 ? DR.Fx.medal(p.r) : bn(p.r)) + '</td><td>' + esc(p.n) + '</td><td>' + esc(p.d) + '</td><td>' + DR.num(p.s) + '</td></tr>';
        }).join('');
      }
      $('mPdf').classList.remove('hide');
      $('mPdf').onclick = function () { DR.Print.table(x.name + ' — মেধাতালিকা', DR.dateOnly(x.start) + ' · মোট ' + bn(rk.list.length) + ' জন · পূর্ণমান ' + DR.num(rk.fullMarks), ['মেধাক্রম', 'নাম', 'জেলা', 'নম্বর'], rk.list.map(function (p) { return [p.r ? bn(p.r) : '', p.n, p.d, DR.num(p.s)]; })); };
      draw(''); $('mSearch').oninput = function () { draw(this.value); };
      DR.show('s-merit');
      var top = rk.list.filter(isMe)[0]; if (top) DR.Fx.celebrate(x, { rank: top.r });
    }).catch(function (e) { DR.fail('মেধাতালিকা পাওয়া গেল না', e && e.code === 'nf' ? 'লিংকটা ঠিক আছে কিনা দেখুন।' : DR.msg(e), function () { S.merit(slug); }); });
  };
})();
