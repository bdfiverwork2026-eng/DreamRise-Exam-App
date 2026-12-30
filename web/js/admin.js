/* Admin panel: exams (editor from Excel), students, batches, notices, settings.
   Results, marks and analysis: admin-results.js · reports: admin-report.js · question bank: admin-bank.js */
(function () {
  'use strict';
  var DR = window.DR, $ = DR.$, esc = DR.esc, bn = DR.bn;
  var A = DR.Admin = {};
  var D = null, ST = null, tab = 'exams', ed = null, adm = {};   // ST = student list, loaded only when a tab needs it
  var VIS = { open: 'সবার জন্য', listed: 'ব্যাচের ড্যাশবোর্ডে + লিংকে সবাই', batch: 'শুধু ব্যাচ (লগইন লাগবে)' };
  var DEF_RULES = [
    'একবার শুরু করলে টাইমার থামবে না; সময় শেষ হলে নিজে থেকেই জমা হয়ে যাবে।',
    'অন্য অ্যাপ বা ট্যাবে গেলে সতর্কবার্তা আসবে; সীমা পার হলে পরীক্ষা জমা হয়ে যাবে।',
    'পরীক্ষার পাতা থেকে বের হলে উত্তর জমা হয়ে যাবে, আবার দেওয়া যাবে না।',
    'প্রথমবারের পরীক্ষাই শুধু মেধাতালিকায় গণ্য হবে।'
  ];

  // ───────── login ─────────
  // routes: /admin, /admin/<tab>, /admin/new, /admin/exam/<id>/<results|marks|stats|weak|edit>
  var cur = [], fromList = false, admUid = '';
  A.open = function (sub) {
    cur = (sub || []).slice();
    DR.setTitle('অ্যাডমিন প্যানেল');
    var u = API.user();
    if (D && u && !u.anon && u.uid === admUid) { DR.Student.showWho(); render(); return; }    // moving inside the panel: no reload
    DR.loading('fetch', 'অ্যাডমিন প্যানেল খোলা হচ্ছে…');
    if (!u || u.anon) { DR.show('s-alogin'); DR.Student.showWho(); return; }
    API.get('admins/' + u.uid).then(function (ad) {
      if (!ad) { DR.show('s-alogin'); $('aErr').textContent = 'এই অ্যাকাউন্ট অ্যাডমিন নয়।'; return; }
      DR.adminName = ad.name || u.email; adm = ad; admUid = u.uid; DR.Student.showWho(); load(); if (!ad.shareMail) shareKnown().then(function (m) { if (m === 'owner' && D && tab === 'exams' && !ed && $('exNew')) exams(); });
    }).catch(function (e) { DR.fail('খোলা গেল না', DR.msg(e), A.open); });
  };
  DR.on($('aBtn'), 'click', function () {
    var b = this; $('aErr').textContent = ''; b.disabled = true;
    API.signIn($('aEmail').value.trim(), $('aPass').value).then(function () { b.disabled = false; $('aPass').value = ''; A.open(); },
      function (e) { b.disabled = false; $('aErr').textContent = /credential|password|not-found/.test(e.code) ? 'ইমেইল বা পাসওয়ার্ড ভুল।' : DR.msg(e); });
  });
  DR.on($('aPass'), 'keydown', function (e) { if (e.keyCode === 13) $('aBtn').click(); });

  function load(keep) {
    if (!keep) DR.loading('dash', 'তথ্য আনা হচ্ছে…');
    return Promise.all([API.query('exams', []), ST ? null : API.query('students', [['status', '==', 'pending']]), API.query('batches', []), API.query('notices', []), API.query('examPriv', []).catch(function () { return []; })]).then(function (r) {
      D = { exams: r[0], students: ST, pending: (r[1] || []).length, batches: r[2].sort(function (a, b) { return (a.name || '').localeCompare(b.name || ''); }), notices: r[3], priv: {} };
      r[4].forEach(function (p) { D.priv[p._id] = p; });
      D.exams.sort(function (a, b) { return (b.start || 0) - (a.start || 0); });
      render();
    }).catch(function (e) { DR.fail('তথ্য আনা গেল না', DR.msg(e), function () { load(); }); });
  }
  A.reload = function () { return load(true); };
  // the whole student list costs one Firestore read per student, so it is fetched once per visit and then kept
  function needStudents(force) {
    if (ST && !force) { D.students = ST; return Promise.resolve(ST); }
    return API.query('students', []).then(function (l) { ST = D.students = l; return l; });
  }
  function patchStudent(uid, data) { (ST || []).forEach(function (s) { if (s._id === uid) Object.assign(s, data); }); }
  // shared with the other admin files
  // back to the exam list from a sub-page: a real history step when we came from the list, else replace
  function toList() { var f = fromList; fromList = false; cur = ['exams']; tab = 'exams'; ed = null; DR.guard = null; if (f && history.state && history.state.i) history.back(); else DR.go('/admin/exams', true); }
  function openSub(id, op) { fromList = true; DR.go('/admin/exam/' + id + '/' + op); }
  A.x = { data: function () { return D; }, body: body, render: toList, refresh: function () { render(); }, bname: bname, checks: checks, checked: checked, students: needStudents, load: load, tab: function () { return tab; },
    newExam: function (q, sections) { fromList = true; cur = ['new']; history.pushState({}, '', '/admin/new'); tab = 'exams'; render(); ed.q = q; ed.sections = sections; draw(); } };
  function bname(id) { var b = D.batches.filter(function (x) { return x._id === id; })[0]; return b ? b.name : id; }
  function checks(name, sel) {
    if (!D.batches.length) return '<p class="hint">এখনো কোনো ব্যাচ নেই — "ব্যাচ" ট্যাব থেকে বানান।</p>';
    return '<div class="bgrid">' + D.batches.map(function (b) { return '<label class="cbx"><input type="checkbox" name="' + name + '" value="' + esc(b._id) + '"' + ((sel || []).indexOf(b._id) >= 0 ? ' checked' : '') + '> ' + esc(b.name) + (b.active === false ? ' (বন্ধ)' : '') + '</label>'; }).join('') + '</div>';
  }
  function checked(name) { return [].map.call(document.querySelectorAll('input[name="' + name + '"]:checked'), function (c) { return c.value; }); }
  function siteLink(slug) { return location.origin + '/' + slug; }

  var TABS = [['exams', 'পরীক্ষা'], ['students', 'ছাত্র'], ['batches', 'ব্যাচ'], ['guests', 'বাইরের'], ['notices', 'নোটিশ'], ['report', 'রিপোর্ট'], ['bank', 'প্রশ্ন ব্যাংক'], ['settings', 'সেটিংস']];
  var ICON = { exams: '📝', students: '👥', batches: '🗂️', guests: '🌐', notices: '📢', report: '📈', bank: '🏦', settings: '⚙️' };
  function render() {
    var pend = ST ? ST.filter(function (s) { return s.status === 'pending'; }).length : D.pending;
    var view = null, isTab = TABS.some(function (t) { return t[0] === cur[0]; });
    if (isTab) tab = cur[0];
    else if (cur[0] === 'new') { tab = 'exams'; view = function () { if (!ed || ed.x) editor(null); else draw(); }; }
    else if (cur[0] === 'exam') {
      var x = D.exams.filter(function (z) { return z._id === cur[1]; })[0], op = cur[2];
      tab = 'exams';
      if (!x || !/^(results|marks|stats|weak|edit)$/.test(op)) { DR.toast('পাতাটা পাওয়া যায়নি — পরীক্ষার তালিকা দেখানো হচ্ছে'); cur = ['exams']; history.replaceState(history.state, '', '/admin/exams'); }
      else view = op === 'edit' ? function () { if (!ed || !ed.x || ed.x._id !== x._id) editor(x); else draw(); } : function () { A[op](x); };
    }
    if (!view) ed = null;
    $('s-admin').innerHTML = '<nav class="tabs atabs" id="aTabs" aria-label="অ্যাডমিন বিভাগ">' + TABS.map(function (t) {
      return '<button type="button" data-t="' + t[0] + '" class="' + (tab === t[0] ? 'on' : '') + '"' + (tab === t[0] ? ' aria-current="page"' : '') + '><i aria-hidden="true">' + ICON[t[0]] + '</i>' + t[1] + (t[0] === 'students' && pend ? ' <span class="tc warn">' + bn(pend) + '</span>' : '') + '</button>';
    }).join('') + '</nav><div id="aBody"></div>';
    var open = view || { exams: exams, students: students, batches: batches, guests: guests, notices: notices, report: A.report, bank: A.bank, settings: settings }[tab], t0 = tab;
    DR.setTitle('অ্যাডমিন · ' + TABS.filter(function (t) { return t[0] === tab; })[0][1]);
    if (!view && !ST && /^(students|batches|report)$/.test(tab)) {
      body(DR.scene('fetch', 'ছাত্রদের তালিকা আনা হচ্ছে…'));
      needStudents().then(function () { if (tab === t0) render(); }, function (e) { if (tab === t0) body('<div class="card">' + esc(DR.msg(e)) + '</div>'); });
    } else open();
    DR.show('s-admin', true);
  }
  DR.on($('s-admin'), 'click', function (e) {
    var bt = e.target.closest ? e.target.closest('#aTabs [data-t]') : null;
    if (bt) { var t = bt.getAttribute('data-t'); if (ed && !confirmLeave(function () { DR.go('/admin/' + t, true); })) return; DR.go('/admin/' + t, true); }
  });
  function confirmLeave(go) { var m = DR.guard && DR.guard(); if (!m) return true; DR.confirm(m, 'হ্যাঁ, বের হন', function () { DR.guard = null; ed = null; go(); }, true); return false; }
  function body(h) { $('aBody').innerHTML = h; }
  function act(fn) {           // run a write, toast, reload
    return function () {
      var args = arguments;
      DR.toast('কাজ চলছে…', 8000);
      return Promise.resolve(fn.apply(null, args)).then(function (m) { DR.toast(typeof m === 'string' ? m : '✅ হয়েছে'); return load(true); }, function (e) { DR.toast('⚠️ ' + DR.msg(e), 5000); });
    };
  }

  // ═════════ EXAMS ═════════
  function exams() {
    var n = { live: 0, upcoming: 0, ended: 0, draft: 0 }, pend = ST ? ST.filter(function (z) { return z.status === 'pending'; }).length : D.pending;
    D.exams.forEach(function (x) { if (x.status !== 'published') n.draft++; else n[x.start ? DR.phase(x) : 'upcoming']++; });
    var h = '<div class="aover">' + [['live', '🔴 চলছে'], ['upcoming', '⏳ আসন্ন'], ['ended', '✅ শেষ'], ['draft', '📝 খসড়া']].map(function (z) {
      return '<button type="button" class="ov' + (exF === z[0] ? ' on' : '') + '" data-exf="' + z[0] + '" aria-pressed="' + (exF === z[0]) + '"><b>' + bn(n[z[0]]) + '</b><span>' + z[1] + '</span></button>';
    }).join('') + '</div>' +
      (pend ? '<div class="note warn on arow">👥 <span style="flex:1">' + bn(pend) + ' জন নতুন ছাত্র অনুমোদনের অপেক্ষায়</span><a class="btn warn sm" data-go href="/admin/students">দেখুন</a></div>' : '') +
      '<div class="arow" style="margin-bottom:12px"><button class="btn pri" id="exNew" type="button">+ নতুন পরীক্ষা</button><input class="inp" id="exQ" type="search" placeholder="পরীক্ষার নাম খুঁজুন" aria-label="পরীক্ষার নাম খুঁজুন" value="' + esc(exQ) + '"></div>';
    var L = D.exams.filter(function (x) {
      var k = x.status !== 'published' ? 'draft' : x.start ? DR.phase(x) : 'upcoming';
      return (!exF || k === exF) && (!exQ || (x.name || '').toLowerCase().indexOf(exQ.toLowerCase()) >= 0);
    });
    if (!D.exams.length) h += '<div class="card empty">এখনো কোনো পরীক্ষা নেই। "+ নতুন পরীক্ষা" চেপে Excel বা Google Sheet থেকে প্রশ্ন আনুন।</div>';
    else if (!L.length) h += '<div class="card empty">এই বাছাইয়ে কোনো পরীক্ষা নেই। <button class="btn ghost sm" type="button" data-exf="">সব দেখান</button></div>';
    if (exF || exQ) h += '<p class="mut small">' + bn(L.length) + 'টি দেখানো হচ্ছে · <a href="#" data-exf="">সব দেখান</a></p>';
    L.forEach(function (x) {
      var ph = x.start ? DR.phase(x) : 'upcoming', st = x.stats || {};
      h += '<div class="ecard ' + ph + '"><h2>' + esc(x.name || '(নামহীন)') + '</h2>' +
        '<div class="when">' + DR.label(x.start) + ' – ' + DR.label(x.end) + ' · ' + bn(x.minutes || 0) + ' মিনিট · ' + bn(x.totalQ || 0) + 'টি প্রশ্ন</div>' +
        '<div class="chips">' + (x.status === 'published' ? '<span class="chip ok">প্রকাশিত</span>' : '<span class="chip warn">খসড়া</span>') +
        (ph === 'live' ? '<span class="chip live">চলছে</span>' : ph === 'ended' ? '<span class="chip gray">শেষ</span>' : '<span class="chip">আসন্ন</span>') +
        (x.on ? '' : '<span class="chip neg">বন্ধ</span>') +
        '<span class="chip gray">' + esc(VIS[x.visibility] || '') + '</span>' +
        '<span class="chip ' + (DR.rankOpen(x) ? 'ok' : 'gray') + '">র‍্যাঙ্কিং ' + (x.rankMode === 'never' ? 'হবে না' : DR.rankOpen(x) ? 'খোলা' : 'বন্ধ') + '</span>' +
        '<span class="chip ' + (DR.keyOpen(x) ? 'ok' : 'gray') + '">উত্তরপত্র ' + (DR.keyOpen(x) ? 'খোলা' : 'বন্ধ') + '</span></div>' +
        (x.visibility !== 'open' && (x.batches || []).length ? DR.grid(x.batches.map(bname), 6) : '') + sheetRow(x) +
        '<p class="small" style="margin:6px 0">মেধাতালিকায় <b>' + bn(st.ranked || 0) + '</b> জন · মোট জমা ' + bn(st.attempts || 0) + ' · গড় ' + DR.num(st.avg || 0) + (st.at ? ' <span class="mut">(হিসাব ' + DR.label(st.at) + ')</span>' : '') + '</p>' +
        ((x.parts || []).length ? '<p class="small" style="margin:6px 0">' + esc(x.parts.map(function (p) { return p.t; }).join(', ')) + ' নম্বর: ' + (x.partsOn ? '<b>ফলাফলে যোগ হয়েছে</b>' : 'এখনো যোগ হয়নি') + '</p>' : '') +
        (x.slug ? '<div class="linkbox"><input class="inp" readonly value="' + esc(siteLink(x.slug)) + '" onclick="this.select()"><button class="btn pri sm" type="button" data-copy="' + esc(siteLink(x.slug)) + '">📋 কপি</button></div>' : '') +
        actions(x, ph) + '</div>';
    });
    body(h);
    $('exNew').onclick = function () { fromList = true; DR.go('/admin/new'); };
    $('exQ').oninput = function () { exQ = this.value; var c = this.selectionStart; exams(); var q = $('exQ'); q.focus(); try { q.setSelectionRange(c, c); } catch (e) {} };
  }
  var exF = '', exQ = '';
  DR.on($('s-admin'), 'click', function (e) {
    var f = e.target.closest ? e.target.closest('[data-exf]') : null; if (!f) return;
    e.preventDefault(); var v = f.getAttribute('data-exf'); exF = exF === v ? '' : v; if (!v) exQ = ''; exams();
  });
  // the few everyday actions stay in view; the rest are grouped in "more"
  function actions(x, ph) {
    function btn(op, t, cls) { return '<button class="btn ' + (cls || 'ghost') + ' sm" type="button" data-ex="' + x._id + '" data-op="' + op + '">' + t + '</button>'; }
    var main = [btn('results', '📋 রেজাল্ট', 'pri'), btn('edit', '✏️ সম্পাদনা')];
    if (x.status !== 'published') main.push(btn('pub', '🚀 প্রকাশ করুন', 'ok'));
    else if (ph === 'ended' && x.rankMode !== 'never' && !DR.rankOpen(x)) main.push(btn('rank', '🏆 র‍্যাঙ্কিং প্রকাশ', 'ok'));
    else if (ph === 'live') main.push(btn('extend', '⏱ সময় বাড়ান'));
    var G = [
      ['ফলাফল', [['marks', '✍️ লিখিত নম্বর'], ['stats', '📊 বিশ্লেষণ'], ['weak', '📉 ফেল ও দুর্বল'], ['regrade', '🔁 আবার হিসাব']]],
      ['প্রকাশ ও দেখানো', [x.status === 'published' ? ['unpub', '📝 খসড়ায় নিন'] : null, ['onoff', x.on ? '⏸ বন্ধ করুন' : '▶ চালু করুন'],
        x.status === 'published' && x.rankMode !== 'never' && !(ph === 'ended' && !DR.rankOpen(x)) ? ['rank', DR.rankOpen(x) ? '🙈 র‍্যাঙ্কিং লুকান' : '🏆 র‍্যাঙ্কিং প্রকাশ'] : null,
        ['key', DR.keyOpen(x) ? '🔒 উত্তরপত্র বন্ধ' : '📖 উত্তরপত্র খুলুন'], (x.rankPub || x.keyPub) ? ['auto', '↩️ নিয়মমতো'] : null]],
      ['অন্যান্য', [ph === 'live' ? null : ['extend', '⏱ সময় বাড়ান'], ['print', '🖨️ উত্তরপত্র PDF'], ['form', '📗 শিট ও ফর্ম']]],
      ['', [['del', '🗑️ মুছুন']]]
    ];
    return '<div class="acts">' + main.join('') + '<details class="more"><summary>⋯ আরও কাজ</summary>' + G.map(function (g) {
      var L = g[1].filter(Boolean); if (!L.length) return '';
      return '<div class="mgrp' + (g[0] ? '' : ' danger') + '">' + (g[0] ? '<span>' + g[0] + '</span>' : '') + L.map(function (z) { return btn(z[0], z[1], z[0] === 'del' ? 'ghost dan-t' : ''); }).join('') + '</div>';
    }).join('') + '</details></div>';
  }
  // sheet & form of an exam: direct links, or what is going on in the background
  function sheetRow(x) {
    var p = D.priv[x._id] || {}, st = x.setup || '', h = '';
    if (p.sheetUrl) h += '<a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(p.sheetUrl) + '">📊 শিট খুলুন</a>';
    if (p.formUrl) h += '<a class="btn ghost sm" target="_blank" rel="noopener" href="' + esc(p.editUrl || p.formUrl) + '">📗 ফর্ম খুলুন</a><button class="btn ghost sm" type="button" data-copy="' + esc(p.formUrl) + '">📋 ফর্ম লিংক</button>';
    if (h && adm.shareMail !== 'owner' && !(adm.shareMail && (p.share || {})[adm.shareMail])) h += '<button class="btn ghost sm" type="button" data-ex="' + x._id + '" data-op="form">🔑 Access নিন</button>';
    if (Object.keys(p.share || {}).some(function (m) { return p.share[m] !== 'ok' && p.share[m] !== 'want'; })) h += '<button class="btn ghost sm" type="button" data-ex="' + x._id + '" data-op="form">⚠️ access যায়নি</button>';
    var old = x.setupAt && Date.now() - x.setupAt > 20 * 60e3;
    if ((st === 'want' || st === 'run') && !old) h += '<span class="chip warn">⏳ শিট ও ফর্ম বানানো হচ্ছে (১–৫ মিনিট)</span><button class="btn ghost sm" type="button" data-refresh="1">🔄 দেখুন</button>';
    else if (st === 'error' || old && st !== 'ok') h += '<span class="chip neg">⚠️ শিট/ফর্ম হয়নি' + (p.setupMsg ? ': ' + esc(p.setupMsg) : '') + '</span><button class="btn ghost sm" type="button" data-ex="' + x._id + '" data-op="form">আবার চেষ্টা</button>';
    else if (!h && x.status === 'published') h = '<span class="mut small">শিট ও ফর্ম এখনো বানানো হয়নি</span><button class="btn ghost sm" type="button" data-ex="' + x._id + '" data-op="form">📊 এখন বানান</button>';
    return h ? '<div class="arow shrow">' + h + '</div>' : '';
  }
  // Sheets and forms are created in the Hub owner's Drive. Any other admin is asked once which Gmail should get access.
  // adm.shareMail: 'owner' | a mail | '' (not known yet)
  function shareKnown() {
    if (adm.shareMail) return Promise.resolve(adm.shareMail);
    return API.hub('shareInfo', {}).then(function (r) { if (r && r.ok && r.mail) adm.shareMail = r.mail; return adm.shareMail || ''; }, function () { return ''; });
  }
  function shareHtml() {
    return '<div id="shBox"' + (adm.shareMail === 'owner' ? ' class="hide"' : '') + '><label class="f" for="shMail">🔑 শিট ও ফর্মের access কোন Gmail-এ নেবেন?</label><input class="inp" id="shMail" type="email" autocomplete="email" placeholder="yourname@gmail.com" value="' + esc(adm.shareMail && adm.shareMail !== 'owner' ? adm.shareMail : '') + '">' +
      '<div class="hint">শিট তৈরি হয় Hub-এর মালিকের Drive-এ। এই Gmail শুধু এই পরীক্ষার শিট ও ফর্ম খুলতে ও বদলাতে পারবে। শিটে পরীক্ষার্থীদের মোবাইল নম্বর থাকে, তাই ঠিক ইমেইল দিন।</div><label class="cbx"><input type="checkbox" id="shNo"> আমিই Hub-এর মালিক, লাগবে না</label></div>';
  }
  function shareInit() { shareKnown().then(function (m) { var b = $('shBox'); if (!b) return; if (m === 'owner') b.classList.add('hide'); else if (m && !$('shMail').value) $('shMail').value = m; }); }
  function mailOk(m) { return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) ? m : ''; }
  // → { mail } (may be '') or { err }; remembers the answer for the next exam
  function shareGet() {
    if (!$('shBox') || adm.shareMail === 'owner') return { mail: '' };
    if ($('shNo').checked) { adm.shareMail = 'owner'; API.hubBeacon('setMail', { mail: 'owner' }); return { mail: '' }; }
    var m = mailOk($('shMail').value.trim().toLowerCase());
    if (!m) return { err: 'শিট ও ফর্মের access নেওয়ার Gmail দিন। Hub-এর মালিক হলে "লাগবে না"-তে টিক দিন।' };
    if (m !== adm.shareMail) { adm.shareMail = m; API.hubBeacon('setMail', { mail: m }); }
    return { mail: m };
  }
  function shareOp(id, mail) { var s = {}; s[mail] = 'want'; return { op: 'set', path: 'examPriv/' + id, data: { share: s }, merge: true }; }
  function wantSetup() { return { setup: 'want', setupAt: API.now(), setupTry: 0 }; }
  DR.on($('s-admin'), 'click', function (e) {
    if (e.target.getAttribute && e.target.getAttribute('data-refresh')) { DR.toast('দেখা হচ্ছে…'); load(true); return; }
    var t = e.target, c = t.getAttribute && t.getAttribute('data-copy');
    if (c) { DR.copy(c); return; }
    var op = t.getAttribute && t.getAttribute('data-op'), id = t.getAttribute && t.getAttribute('data-ex');
    if (!op || !id) return;
    var x = D.exams.filter(function (z) { return z._id === id; })[0];
    OPS[op] && OPS[op](x);
  });
  function accessHtml(p) {
    var s = (p && p.share) || {}, L = Object.keys(s).sort();
    return '<h3>🔑 কার access আছে</h3>' + (L.length ? L.map(function (m) {
      return '<div class="arow" style="margin-bottom:6px"><span style="flex:1;min-width:0;overflow-wrap:anywhere">' + (s[m] === 'ok' ? '✅ ' : s[m] === 'want' ? '⏳ ' : '⚠️ ') + esc(m) + (s[m] !== 'ok' ? '<br><span class="hint">' + (s[m] === 'want' ? 'শিট তৈরি হলে পাবে' : esc(s[m])) + '</span>' : '') + '</span><button class="btn ghost sm" type="button" data-unshare="' + esc(m) + '">সরান</button></div>';
    }).join('') : '<p class="hint">এখন শুধু Hub-এর মালিক খুলতে পারেন।</p>') +
      '<div class="arow"><input class="inp" id="acM" type="email" placeholder="যে Gmail-এ access দেবেন" aria-label="Gmail"><button class="btn ghost sm" type="button" id="acGo">+ access দিন</button></div>';
  }
  function hubShare(what, x, mail) {
    API.hub(what, { examId: x._id, mail: mail }).then(function (r) {
      if (!r || !r.ok) throw new Error((r && r.message) || '');
      DR.toast(what === 'share' ? (r.waiting ? '✅ শিট তৈরি হলে access যাবে' : '✅ access দেওয়া হয়েছে') : '✅ access সরানো হয়েছে'); OPS.form(x); load(true).then(function () { OPS.form(x); });
    }).catch(function (e) { var m = DR.msg(e); DR.toast('⚠️ ' + m, 5000); OPS.form(x); });
  }
  var OPS = {
    edit: function (x) { openSub(x._id, 'edit'); },
    pub: function (x) {
      if (!x.totalQ || !x.slug || !x.start) { DR.toast('আগে প্রশ্ন, ছোট নাম ও সময় দিয়ে সেভ করুন।'); return; }
      function go(mail) {
      act(function () { var d = { status: 'published', updatedAt: API.now() }, mk = x.mkSheet !== false || x.mkForm !== false; if (mk) Object.assign(d, wantSetup());
        var ops = [{ op: 'set', path: 'exams/' + x._id, data: d, merge: true }]; if (mk && mail) ops.push(shareOp(x._id, mail));
        return API.batch(ops).then(function () { if (mk) API.hubBeacon('setupExam', { examId: x._id }); }); })();
      }
      if (x.mkSheet === false && x.mkForm === false) { go(''); return; }
      shareKnown().then(function (m) {
        if (m) { go(m === 'owner' ? '' : m); return; }
        DR.modal('<h2>প্রকাশ: ' + esc(x.name) + '</h2>' + shareHtml() + '<div class="err" id="shErr"></div><div class="acts"><button class="btn pri" type="button" id="shGo">🚀 প্রকাশ করুন</button></div>', function () {
          $('shGo').onclick = function () { var g = shareGet(); if (g.err) { $('shErr').textContent = g.err; return; } DR.closeModal(); go(g.mail); };
        });
      });
    },
    unpub: function (x) { DR.confirm('<h2>খসড়ায় নেবেন?</h2><p>ছাত্ররা আর পরীক্ষাটা দেখতে পাবে না।</p>', 'খসড়ায় নিন', act(function () { return API.update('exams/' + x._id, { status: 'draft' }); })); },
    onoff: function (x) { act(function () { return API.update('exams/' + x._id, { on: !x.on }); })(); },
    rank: function (x) { act(function () { return API.update('exams/' + x._id, { rankPub: DR.rankOpen(x) ? '0' : '1' }).then(function () { API.hubBeacon('rank', { examId: x._id }); return DR.rankOpen(x) ? '✅ লুকানো হয়েছে' : '✅ প্রকাশ হচ্ছে — এক মিনিটের মধ্যে সবাই দেখবে'; }); })(); },
    key: function (x) { act(function () { return API.update('exams/' + x._id, { keyPub: DR.keyOpen(x) ? '0' : '1' }); })(); },
    auto: function (x) { act(function () { return API.update('exams/' + x._id, { rankPub: '', keyPub: '' }).then(function () { API.hubBeacon('rank', { examId: x._id }); }); })(); },
    regrade: function (x) {
      DR.confirm('<h2>আবার হিসাব করবেন?</h2><p>বর্তমান উত্তরমালা দিয়ে সবার নম্বর ও মেধাক্রম নতুন করে হিসাব হবে।</p>', 'হিসাব করুন', act(function () {
        return API.hub('regrade', { examId: x._id }).then(function (r) { if (!r.ok) throw new Error(r.message); return '✅ ' + (r.message || 'হিসাব হয়েছে'); });
      }));
    },
    extend: function (x) {
      DR.modal('<h2>সময় বাড়ান — ' + esc(x.name) + '</h2><p class="hint">যার পরীক্ষা এখন চলছে, শুধু তার জন্য।</p>' +
        '<label class="f">ছাত্রের মোবাইল</label><input class="inp" id="xtPh" placeholder="01XXXXXXXXX"><label class="f">কত মিনিট</label><input class="inp" id="xtMin" type="number" value="5" min="1" max="120">' +
        '<div class="err" id="xtE"></div><div class="acts"><button class="btn pri" id="xtGo" type="button">বাড়ান</button></div>', function () {
          $('xtGo').onclick = function () {
            var ph = DR.phone($('xtPh').value), m = Number($('xtMin').value);
            if (!ph || !(m > 0)) { $('xtE').textContent = 'নম্বর ও মিনিট ঠিক করে দিন।'; return; }
            API.query('attempts', [['examId', '==', x._id], ['phone', '==', ph]]).then(function (list) {
              var a = list.filter(function (z) { return z.status === 'active'; })[0];
              if (!a) { $('xtE').textContent = 'এই নম্বরে চলমান কোনো পরীক্ষা নেই।'; return; }
              return API.update('attempts/' + a._id, { extraMin: Math.round(Number(a.extraMin || 0) + m) }).then(function () { $('xtE').className = 'okmsg'; $('xtE').textContent = '✅ ' + bn(m) + ' মিনিট বাড়ানো হয়েছে। ছাত্রকে পাতা রিফ্রেশ করতে বলুন।'; });
            }).catch(function (e) { $('xtE').textContent = DR.msg(e); });
          };
        });
    },
    print: function (x) { Promise.all([API.get('examQ/' + x._id), API.get('examKey/' + x._id)]).then(function (r) { DR.Print.chooser(x, (r[0] || {}).q || [], r[1] || { k: [], x: [] }); }); },
    form: function (x) {
      API.get('examPriv/' + x._id).then(function (p) {
        var has = p && p.formUrl;
        DR.modal('<h2>শিট ও Google Form</h2><p class="hint">বড় ইভেন্টে অ্যাপ ছাড়া শুধু লিংক দিতে চাইলে। ফর্মের জমাও একই মেধাতালিকায় আসবে (কয়েক মিনিট পরপর)। ফর্মে টাইমার বা উত্তর লক থাকে না।</p>' +
          (p && p.sheetUrl ? '<p>📗 <a target="_blank" rel="noopener" href="' + esc(p.sheetUrl) + '">প্রশ্ন ও রেসপন্স শিট খুলুন</a></p>' : '') +
          (has ? '<div class="linkbox"><input class="inp" readonly value="' + esc(p.formUrl) + '"><button class="btn pri sm" type="button" data-copy="' + esc(p.formUrl) + '">📋</button></div><p class="small">সম্পাদনা: <a target="_blank" rel="noopener" href="' + esc(p.editUrl) + '">ফর্ম খুলুন</a></p>' : '') +
          accessHtml(p) + '<div class="err" id="fmE"></div><div class="acts"><button class="btn pri" id="fmGo" type="button">' + (has ? '🔁 আবার সেটআপ' : '📗 শিট ও ফর্ম সেটআপ') + '</button></div>', function (box) {
            box.onclick = function (e) {
              var c = e.target.getAttribute('data-copy'), u = e.target.getAttribute('data-unshare'); if (c) DR.copy(c);
              if (u) { e.target.disabled = true; hubShare('unshare', x, u); }
            };
            shareKnown().then(function (m) { if (m && m !== 'owner' && $('acM') && !$('acM').value && !((p || {}).share || {})[m]) $('acM').value = m; });
            $('acGo').onclick = function () {
              var m = mailOk($('acM').value.trim().toLowerCase()); if (!m) { $('fmE').textContent = 'Gmail ঠিক করে লিখুন।'; return; }
              this.disabled = true; this.textContent = 'দেওয়া হচ্ছে…'; hubShare('share', x, m);
            };
            $('fmGo').onclick = function () {
              var b = this; b.disabled = true; b.textContent = 'বানানো হচ্ছে… (১–২ মিনিট)';
              API.hub('setupExam', { examId: x._id, all: true }).then(function (r) {
                if (!r.ok) throw new Error(r.message);
                DR.closeModal(); OPS.form(x); load(true).then(function () { OPS.form(x); });
              }).catch(function (e) { b.disabled = false; b.textContent = 'আবার চেষ্টা'; $('fmE').textContent = DR.msg(e); });
            };
          });
      });
    },
    del: function (x) {
      API.query('attempts', [['examId', '==', x._id]], null, 1).then(function (a) {
        if (a.length) { DR.toast('জমা আছে এমন পরীক্ষা মোছা যায় না — "খসড়ায় নিন" বা "বন্ধ করুন" ব্যবহার করুন।', 5000); return; }
        DR.confirm('<h2>মুছে ফেলবেন?</h2><p>"' + esc(x.name) + '" আর এর প্রশ্নগুলো মুছে যাবে।</p>', 'মুছুন', act(function () {
          var ops = [{ op: 'delete', path: 'exams/' + x._id }, { op: 'delete', path: 'examQ/' + x._id }, { op: 'delete', path: 'examKey/' + x._id }, { op: 'delete', path: 'examPriv/' + x._id }, { op: 'delete', path: 'marks/' + x._id }];
          if (x.slug) ops.push({ op: 'delete', path: 'slugs/' + x.slug });
          return API.batch(ops);
        }), true);
      });
    },
    results: function (x) { openSub(x._id, 'results'); },
    marks: function (x) { openSub(x._id, 'marks'); },
    stats: function (x) { openSub(x._id, 'stats'); },
    weak: function (x) { openSub(x._id, 'weak'); }
  };

  // ───────── exam editor ─────────
  function editor(x) {
    ed = { x: x || null, id: x ? x._id : API.newId(), step: 1, q: [], k: [], ex: [], sections: [], issues: [], loaded: !x };
    DR.guard = function () { return ed ? '<h2>সম্পাদনা বাদ দেবেন?</h2><p>সেভ না করা পরিবর্তন হারিয়ে যাবে।</p>' : ''; };
    if (!x) { draw(); return; }
    body(DR.scene('fetch', 'পরীক্ষা খোলা হচ্ছে…'));
    Promise.all([API.get('examQ/' + x._id), API.get('examKey/' + x._id)]).then(function (r) {
      var q = (r[0] || {}).q || [], key = r[1] || { k: [], x: [] };
      ed.q = q.map(function (qq, i) { return { t: qq.t, o: qq.o.slice(), img: qq.img || '', s: qq.s || 1, k: key.k[i], x: (key.x || [])[i] || '' }; });
      ed.sections = (x.sections || []).map(function (s) { return { n: s.n, title: s.title, pass: s.pass || 0 }; });
      ed.loaded = true; ed.step = 2; draw();
    });
  }
  function draw() {
    var st = ['১. প্রশ্ন', '২. সেটিংস', '৩. প্রকাশ'];
    var h = '<div class="card"><div class="arow" style="margin-bottom:10px"><button class="btn ghost sm" id="edBack" type="button">← পরীক্ষার তালিকা</button><h2 style="margin:0;flex:1">' + (ed.x ? 'সম্পাদনা: ' + esc(ed.x.name) : 'নতুন পরীক্ষা') + '</h2></div>' +
      '<div class="steps">' + st.map(function (s, i) { return '<span class="' + (ed.step === i + 1 ? 'on' : ed.step > i + 1 ? 'done' : '') + '" data-step="' + (i + 1) + '">' + s + '</span>'; }).join('') + '</div><div id="edBody"></div></div>';
    body(h);
    $('edBack').onclick = function () { DR.confirm('<h2>সম্পাদনা বাদ দেবেন?</h2><p>সেভ না করা পরিবর্তন হারিয়ে যাবে।</p>', 'হ্যাঁ', function () { ed = null; toList(); }); };
    document.querySelector('.steps').onclick = function (e) { var s = Number(e.target.getAttribute('data-step')); if (s && (s < ed.step || ed.q.length)) { collect(); ed.step = s; draw(); } };
    [null, stepQ, stepSet, stepPub][ed.step]();
  }
  function collect() { if (ed.step === 2 && $('eName')) ed.form = readSettings(); }

  // step 1: questions
  function stepQ() {
    var h = '<div class="drop" id="edDrop"><b>📄 Excel / CSV ফাইল বেছে নিন</b><br><span class="hint">অথবা এখানে টেনে আনুন। কলাম: Q.No, প্রশ্ন, অপশন A–D, সঠিক উত্তর (A/B/C/D বা ক/খ/গ/ঘ), ব্যাখ্যা, …, Section, …, Image — ঠিক "Answer Setup" শিটের মতো।</span>' +
      '<input type="file" id="edFile" accept=".xlsx,.xls,.csv,.tsv,.txt" class="hide"></div>' +
      '<details style="margin-top:10px"><summary class="small">Google Sheet থেকে কপি-পেস্ট করবেন?</summary><textarea class="inp" id="edPaste" placeholder="শিটের প্রশ্নের অংশ সিলেক্ট করে কপি (Ctrl+C) করে এখানে পেস্ট করুন"></textarea><button class="btn ghost sm" id="edPasteGo" type="button" style="margin-top:6px">পেস্ট করা প্রশ্ন নিন</button></details>' +
      '<div id="edPrev"></div>';
    $('edBody').innerHTML = h;
    var drop = $('edDrop'), file = $('edFile');
    drop.setAttribute('role', 'button'); drop.tabIndex = 0;
    drop.onclick = function () { file.click(); };
    drop.onkeydown = function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); file.click(); } };
    drop.ondragover = function (e) { e.preventDefault(); drop.classList.add('over'); };
    drop.ondragleave = function () { drop.classList.remove('over'); };
    drop.ondrop = function (e) { e.preventDefault(); drop.classList.remove('over'); if (e.dataTransfer.files[0]) readFile(e.dataTransfer.files[0]); };
    file.onchange = function () { if (file.files[0]) readFile(file.files[0]); };
    $('edPasteGo').onclick = function () { var t = $('edPaste').value; if (t.trim()) useRows(t.split(/\r?\n/).map(function (l) { return l.split('\t'); })); };
    if (ed.q.length) preview();
  }
  function loadXlsx(cb) {
    if (window.XLSX) { cb(); return; }
    var s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js';
    s.onload = cb; s.onerror = function () { DR.toast('Excel পড়ার টুল লোড হলো না — ইন্টারনেট দেখুন, বা কপি-পেস্ট করুন।', 5000); };
    document.head.appendChild(s);
  }
  function readFile(f) {
    $('edPrev').innerHTML = DR.scene('fetch', 'ফাইল পড়া হচ্ছে…');
    var isText = /\.(csv|tsv|txt)$/i.test(f.name), rd = new FileReader();
    rd.onload = function () {
      if (isText) {
        var t = String(rd.result), sep = t.indexOf('\t') >= 0 ? '\t' : ',';
        useRows(parseDelimited(t, sep)); return;
      }
      loadXlsx(function () {
        try {
          var wb = XLSX.read(new Uint8Array(rd.result), { type: 'array' });
          var name = wb.SheetNames.filter(function (n) { return /answer\s*setup/i.test(n); })[0] || wb.SheetNames[0];
          useRows(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: false }));
        } catch (e) { $('edPrev').innerHTML = '<div class="note warn on">ফাইলটা পড়া গেল না: ' + esc(e.message) + '</div>'; }
      });
    };
    if (isText) rd.readAsText(f, 'utf-8'); else rd.readAsArrayBuffer(f);
  }
  function parseDelimited(t, sep) {
    var rows = [], row = [], cur = '', q = false;
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (q) { if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; }
      else if (c === '"') q = true;
      else if (c === sep) { row.push(cur); cur = ''; }
      else if (c === '\n') { row.push(cur.replace(/\r$/, '')); rows.push(row); row = []; cur = ''; }
      else cur += c;
    }
    if (cur || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }
  // turn sheet rows into questions (Answer Setup layout, or columns found by header names)
  function useRows(rows) {
    rows = rows.filter(function (r) { return r && r.some(function (c) { return String(c).trim(); }); });
    if (!rows.length) { $('edPrev').innerHTML = '<div class="note warn on">কোনো সারি পাওয়া যায়নি।</div>'; return; }
    var col = { no: 0, t: 1, o: [2, 3, 4, 5], k: 6, x: 7, s: 9, img: 11 }, start = 0;
    var head = rows[0].map(function (c) { return String(c).toLowerCase(); });
    var find = function (re) { for (var i = 0; i < head.length; i++) if (re.test(head[i])) return i; return -1; };
    if (find(/question|প্রশ্ন|q\.?\s*no|correct|সঠিক/) >= 0) {
      start = 1;
      var t = find(/^question|প্রশ্ন$|^প্রশ্ন/), k = find(/correct|সঠিক|answer$|উত্তর/), x = find(/expl|ব্যাখ্যা/), s = find(/^section|সেকশন|অংশ/), im = find(/image|ছবি|img/);
      var oa = find(/option\s*a|^a$|^ক$|অপশন\s*ক/);
      if (t >= 0) col.t = t; if (k >= 0) col.k = k; if (x >= 0) col.x = x; if (s >= 0) col.s = s; if (im >= 0) col.img = im;
      if (oa >= 0) col.o = [oa, oa + 1, oa + 2, oa + 3]; else if (t >= 0) col.o = [t + 1, t + 2, t + 3, t + 4];
      col.no = find(/q\.?\s*no|নং|ক্রম/);
    }
    var q = [], sections = [], curSec = 0, secTitles = {};
    function cell(r, i) { return i >= 0 && i < r.length ? String(r[i] == null ? '' : r[i]).trim() : ''; }
    function keyOf(v, opts) {
      v = DR.en(String(v).trim());
      var L = { a: 0, b: 1, c: 2, d: 3, 'ক': 0, 'খ': 1, 'গ': 2, 'ঘ': 3, '1': 0, '2': 1, '3': 2, '4': 3 };
      var lv = v.toLowerCase().replace(/[().\s]/g, '');
      if (lv in L) return L[lv];
      var i = opts.indexOf(v); return i >= 0 ? i : -1;
    }
    rows.slice(start).forEach(function (r) {
      var text = cell(r, col.t), opts = col.o.map(function (i) { return cell(r, i); }), image = cell(r, col.img);
      var first = cell(r, 0);
      var isDivider = !opts.some(Boolean) && !image && (text || first);
      if (isDivider) {
        var title = (text || first).replace(/^📘\s*/, '').replace(/^(সেকশন|section)\s*[0-9০-৯]+\s*[:：-]\s*/i, '');
        curSec++; secTitles[curSec] = title; return;
      }
      var sNum = Number(DR.en(cell(r, col.s))) || 0;
      var sec = curSec || sNum || 1;
      if (!curSec && sNum && !secTitles[sNum]) secTitles[sNum] = 'অংশ ' + sNum;
      while (opts.length && !opts[opts.length - 1]) opts.pop();
      q.push({ t: text, o: opts, img: image, s: sec, k: keyOf(cell(r, col.k), opts), x: cell(r, col.x) });
    });
    var used = {}; q.forEach(function (z) { used[z.s] = 1; });
    ed.sections = Object.keys(used).map(Number).sort(function (a, b) { return a - b; }).map(function (n) { return { n: n, title: secTitles[n] || ('অংশ ' + n) }; });
    if (ed.sections.length === 1 && !secTitles[ed.sections[0].n]) ed.sections[0].title = '';
    ed.q = q;
    preview();
  }
  function check() {
    var issues = [];
    ed.q.forEach(function (z, i) {
      var p = [];
      if (!z.t && !z.img) p.push('প্রশ্ন বা ছবি নেই');
      if (z.o.length < 2) p.push('অন্তত ২টি অপশন লাগবে');
      if (z.o.length > 4) p.push('সর্বোচ্চ ৪টি অপশন');
      if (z.k < 0 || z.k >= z.o.length || z.k === undefined) p.push('সঠিক উত্তর নেই/ভুল');
      var seen = {}; z.o.forEach(function (o) { if (o && seen[o]) p.push('একই অপশন দুবার ("' + o + '")'); seen[o] = 1; });
      if (p.length) issues.push({ i: i, p: p });
    });
    ed.issues = issues; return issues;
  }
  function preview() {
    var iss = check(), bad = {}; iss.forEach(function (z) { bad[z.i] = z.p; });
    var h = '<div class="note ' + (iss.length ? 'warn' : 'info') + ' on">' + bn(ed.q.length) + 'টি প্রশ্ন · ' + bn(ed.sections.length) + 'টি অংশ · ' +
      (iss.length ? '⚠️ ' + bn(iss.length) + 'টি প্রশ্নে সমস্যা — লাল চিহ্নিত। ঠিক করে আবার আপলোড করুন, নয়তো প্রকাশ করা যাবে না।' : '✅ কোনো সমস্যা নেই') + '</div>';
    if (ed.sections.length > 1 || (ed.sections[0] && ed.sections[0].title)) h += '<h3>অংশের নাম</h3>' + ed.sections.map(function (s, i) { return '<div class="arow" style="margin-bottom:6px"><span class="chip">' + bn(s.n) + '</span><input class="inp" data-sec="' + i + '" value="' + esc(s.title) + '"></div>'; }).join('');
    h += '<div class="acts"><button class="btn pri" id="edNext1" type="button"' + (ed.q.length ? '' : ' disabled') + '>পরের ধাপ →</button></div><h3>প্রিভিউ</h3>';
    var secTitle = {}; ed.sections.forEach(function (s) { secTitle[s.n] = s.title; });
    var last = null;
    ed.q.forEach(function (z, i) {
      if (ed.sections.length > 1 && z.s !== last) { h += '<div class="secdiv">📘 ' + esc(secTitle[z.s]) + '</div>'; last = z.s; }
      h += '<div class="prevq' + (bad[i] ? ' bad' : '') + '"><b>' + bn(i + 1) + '.</b> ' + esc(z.t || '(ছবির প্রশ্ন)') + (z.img ? ' <span class="chip gray">🖼 ছবি</span>' : '') +
        '<ol type="a">' + z.o.map(function (o, j) { return '<li class="' + (j === z.k ? 'c' : '') + '">' + esc(o) + (j === z.k ? ' ✓' : '') + '</li>'; }).join('') + '</ol>' +
        (z.x ? '<div class="hint">💡 ' + esc(z.x) + '</div>' : '') + (bad[i] ? '<div class="err">' + esc(bad[i].join(' · ')) + '</div>' : '') + '</div>';
    });
    $('edPrev').innerHTML = h;
    [].forEach.call(document.querySelectorAll('[data-sec]'), function (inp) { inp.oninput = function () { ed.sections[Number(inp.getAttribute('data-sec'))].title = inp.value; }; });
    $('edNext1').onclick = function () { ed.step = 2; draw(); };
  }

  // step 2: settings
  function stepSet() {
    var x = ed.form || ed.x || {};
    var dRules = (x.rules && x.rules.length ? x.rules : DEF_RULES).join('\n');
    var exLines = (x.extras || []).map(function (e) { return [e.t, e.type, e.req ? 'হ্যাঁ' : 'না', (e.opts || []).join(', ')].join(' | '); }).join('\n');
    var subs = x.subs != null ? x.subs : ed.sections.filter(function (s) { return s.title; }).map(function (s) {
      var ix = []; ed.q.forEach(function (z, i) { if (z.s === s.n) ix.push(i + 1); });
      return s.title + ' | ' + ix[0] + '-' + ix[ix.length - 1] + (s.pass ? ' | ' + s.pass : '');
    }).join('\n');
    var h = '<label class="f">সাবজেক্ট (ঐচ্ছিক) — নাম | প্রশ্ন রেঞ্জ | পাস নম্বর</label><textarea class="inp" id="eSubs" placeholder="বাংলা | 1-25 | 8&#10;ইংরেজি | 26-50">' + esc(subs) + '</textarea>' +
      '<input class="inp" id="eCol1" placeholder="রেঞ্জ কলাম অক্ষরে দিলে (D-AB): প্রশ্ন ১ কোন কলামে" value="' + esc(x.col1 || '') + '">' +
      '<label class="f">MCQ-এর বাইরের নম্বর (ঐচ্ছিক) — নাম | পূর্ণমান | পাস নম্বর</label><textarea class="inp" id="eParts" style="min-height:60px" placeholder="লিখিত | 40 | 16&#10;উপস্থিতি বোনাস | 0">' + esc(A.partsText(x.parts)) + '</textarea><div class="hint">পরীক্ষার পর "✍️ লিখিত নম্বর" থেকে বসাবেন। পূর্ণমান ০ দিলে সেটা বাড়তি (বোনাস) নম্বর। নম্বর বসানোর পর এই লাইনগুলোর ক্রম বদলাবেন না।</div>' +
      '<label class="f">পরীক্ষার নাম</label><input class="inp" id="eName" value="' + esc(x.name || '') + '" placeholder="যেমন: ঢাবি খ ইউনিট মডেল টেস্ট ৫">' +
      '<label class="f">বিবরণ (ছাত্ররা দেখবে)</label><textarea class="inp" id="eDesc" placeholder="সিলেবাস, নির্দেশনা…">' + esc(x.desc || '') + '</textarea>' +
      '<label class="f">ছোট লিংক নাম</label><input class="inp" id="eSlug" value="' + esc(x.slug || '') + '" placeholder="যেমন: du-kha-5"><div class="hint">ইংরেজি ছোট হাতের অক্ষর, সংখ্যা আর - চিহ্ন। লিংক হবে ' + esc(location.origin) + '/<b>নাম</b></div>' +
      '<div class="row2"><div><label class="f">শুরু</label><input class="inp" id="eStart" type="datetime-local" value="' + DR.toLocalInput(x.start) + '"></div><div><label class="f">শেষ (মেধাতালিকার শেষ সময়)</label><input class="inp" id="eEnd" type="datetime-local" value="' + DR.toLocalInput(x.end) + '"></div></div>' +
      '<div class="row3"><div><label class="f">সময় (মিনিট)</label><input class="inp" id="eMin" type="number" min="1" value="' + (x.minutes || 60) + '"></div><div><label class="f">সঠিকে +</label><input class="inp" id="ePos" type="number" step="0.05" value="' + (x.posMark != null ? x.posMark : 1) + '"></div><div><label class="f">ভুলে −</label><input class="inp" id="eNeg" type="number" step="0.05" value="' + (x.negMark != null ? x.negMark : 0.25) + '"></div></div>' +
      '<div class="row3"><div><label class="f">পাস নম্বর (%)</label><input class="inp" id="ePass" type="number" min="0" max="100" value="' + (x.passPct || 0) + '"></div><div><label class="f">উত্তর লক (সেকেন্ড)</label><input class="inp" id="eLock" type="number" min="0" max="30" value="' + (x.lockSec != null ? x.lockSec : 0) + '"></div><div><label class="f">ট্যাব সতর্কবার্তা</label><input class="inp" id="eWarn" type="number" min="0" max="10" value="' + (x.warnLimit != null ? x.warnLimit : 2) + '"></div></div>' +
      '<div class="hint">উত্তর লক ০ = বন্ধ। সতর্কবার্তা ০ = ট্যাব বদলালে কিছু হবে না।</div>' +
      '<label class="f">কারা দেবে</label><select class="inp" id="eVis">' + Object.keys(VIS).map(function (k) { return '<option value="' + k + '"' + ((x.visibility || 'listed') === k ? ' selected' : '') + '>' + VIS[k] + '</option>'; }).join('') + '</select>' +
      '<div id="eBatchBox"><label class="f">ব্যাচ</label>' + checks('eB', x.batches) + '</div>' +
      '<div class="row2"><div><label class="f">মেধাতালিকা</label><select class="inp" id="eRank"><option value="auto">শেষ সময়ে নিজে থেকে</option><option value="manual">আমি প্রকাশ করলে</option><option value="never">প্রকাশ হবে না</option></select></div>' +
      '<div><label class="f">উত্তরপত্র</label><select class="inp" id="eKey"><option value="auto">শেষ সময়ে নিজে থেকে</option><option value="manual">আমি খুললে</option></select></div></div>' +
      '<label class="cbx"><input type="checkbox" id="eShQ"' + (x.shuffleQ ? ' checked' : '') + '> প্রশ্নের ক্রম এলোমেলো (প্রতি অংশের ভেতরে)</label><br><label class="cbx"><input type="checkbox" id="eShO"' + (x.shuffleO ? ' checked' : '') + '> অপশনের ক্রম এলোমেলো (ছবির ভেতরে ক/খ/গ/ঘ থাকলে দেবেন না)</label>' +
      '<label class="f">নিয়ম (প্রতি লাইনে একটা)</label><textarea class="inp" id="eRules">' + esc(dRules) + '</textarea>' +
      '<label class="f">বাড়তি প্রশ্ন (MCQ-এর পরে, ঐচ্ছিক)</label><textarea class="inp" id="eExtras" placeholder="প্রতি লাইনে: প্রশ্ন | ধরন | বাধ্যতামূলক | অপশন&#10;যেমন: কলেজের নাম | text | হ্যাঁ&#10;কোথা থেকে জেনেছ? | mc | না | ফেসবুক, বন্ধু, অন্য">' + esc(exLines) + '</textarea>' +
      '<div class="hint">ধরন: text (এক লাইন), para (কয়েক লাইন), mc (একটা বাছাই), check (একাধিক), scale (১–৫)</div>' +
      '<div class="err" id="eErr"></div><div class="acts"><button class="btn ghost" id="edPrev1" type="button">← প্রশ্ন</button><button class="btn pri" id="edNext2" type="button">পরের ধাপ →</button></div>';
    $('edBody').innerHTML = h;
    $('eRank').value = x.rankMode || 'auto'; $('eKey').value = x.keyMode || 'auto';
    function vis() { $('eBatchBox').classList.toggle('hide', $('eVis').value === 'open'); }
    $('eVis').onchange = vis; vis();
    if (DR.settingsRows) DR.settingsRows(ed.q.length);
    $('eName').onblur = function () { if (!$('eSlug').value) $('eSlug').value = slugify(this.value); };
    $('edPrev1').onclick = function () { ed.form = readSettings(); ed.step = 1; draw(); };
    $('edNext2').onclick = function () {
      var f = readSettings(), err = validate(f);
      if (err) { $('eErr').textContent = err; return; }
      ed.form = f; ed.step = 3; draw();
    };
  }
  function slugify(s) {
    var m = { 'ঢাবি': 'du', 'রাবি': 'ru', 'চবি': 'cu', 'জাবি': 'ju', 'বিইউপি': 'bup', 'মডেল': 'model', 'টেস্ট': 'test', 'পরীক্ষা': 'exam', 'ইউনিট': 'unit', 'ক': 'ka', 'খ': 'kha', 'গ': 'ga', 'ঘ': 'gha' };
    var out = DR.en(s).split(/\s+/).map(function (w) { return m[w] || w; }).join('-').toLowerCase().replace(/[^a-z0-9-]/g, '').replace(/-+/g, '-').replace(/^-|-$/g, '');
    return out.slice(0, 40);
  }
  function readSettings() {
    var extras = $('eExtras').value.split(/\r?\n/).map(function (l, i) {
      var p = l.split('|').map(function (z) { return z.trim(); });
      if (!p[0]) return null;
      var type = ['text', 'para', 'mc', 'check', 'scale'].indexOf(p[1]) >= 0 ? p[1] : 'text';
      return { id: 'x' + (i + 1), t: p[0], type: type, req: /^(হ্যাঁ|yes|y|1|true)$/i.test(p[2] || ''), opts: p[3] ? p[3].split(/[,،]/).map(function (o) { return o.trim(); }).filter(Boolean) : [] };
    }).filter(Boolean);
    return {
      name: $('eName').value.trim(), desc: $('eDesc').value.trim(), slug: $('eSlug').value.trim().toLowerCase(),
      start: DR.fromLocalInput($('eStart').value), end: DR.fromLocalInput($('eEnd').value),
      minutes: Math.round(Number($('eMin').value)), posMark: Number($('ePos').value), negMark: Math.abs(Number($('eNeg').value)), passPct: Number($('ePass').value) || 0,
      lockSec: Math.max(0, Math.min(30, Number($('eLock').value) || 0)), warnLimit: Math.max(0, Math.min(10, Number($('eWarn').value) || 0)),
      visibility: $('eVis').value, batches: $('eVis').value === 'open' ? [] : checked('eB'),
      rankMode: $('eRank').value, keyMode: $('eKey').value, shuffleQ: $('eShQ').checked, shuffleO: $('eShO').checked,
      parts: A.parseParts($('eParts').value).list, partsErr: A.parseParts($('eParts').value).err, subs: $('eSubs').value, col1: $('eCol1').value.trim(), rules: $('eRules').value.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean), extras: extras
    };
  }
  // written / viva / bonus lines: "নাম | পূর্ণমান | পাস"
  A.partsText = function (p) { return (p || []).map(function (z) { return z.t + ' | ' + z.full + (z.pass ? ' | ' + z.pass : ''); }).join('\n'); };
  A.parseParts = function (text) {
    var list = [], err = '';
    DR.en(text || '').split(/\r?\n/).forEach(function (l) {
      if (!l.trim() || err) return;
      var p = l.split('|').map(function (z) { return z.trim(); }), full = Number(p[1]), pass = Number(p[2] || 0);
      if (!p[0] || p[1] === undefined || p[1] === '' || !(full >= 0) || !(pass >= 0) || (full > 0 && pass > full)) { err = 'MCQ-এর বাইরের নম্বরের এই লাইন ঠিক নেই: ' + l; return; }
      list.push({ t: p[0].slice(0, 40), full: full, pass: pass });
    });
    if (list.length > 5) err = 'সর্বোচ্চ ৫টি ভাগ দেওয়া যায়।';
    return { list: list, err: err };
  };
  function parseSubs(text, col1) {
    function col(s) { return s.toUpperCase().split('').reduce(function (n, c) { return n * 26 + c.charCodeAt(0) - 64; }, 0); }
    var base = col(col1 || 'A'), list = [], used = {}, err = '';
    DR.en(text || '').split('\n').forEach(function (l) {
      if (!l.trim() || err) return;
      var p = l.split('|').map(function (z) { return z.trim(); }), m = (p[1] || '').match(/^(\d+|[a-z]{1,2})\s*[-–]\s*(\d+|[a-z]{1,2})$/i);
      function num(v) { return /^\d+$/.test(v) ? Number(v) : col(v) - base + 1; }
      var a = m ? num(m[1]) : 0, b = m ? num(m[2]) : 0;
      if (!p[0] || !(a >= 1 && b >= a && b <= ed.q.length)) { err = 'সাবজেক্টের এই লাইন ঠিক নেই: ' + l; return; }
      for (var i = a; i <= b; i++) { if (used[i]) err = 'প্রশ্ন ' + i + ' দুই সাবজেক্টে পড়েছে।'; used[i] = list.length + 1; }
      list.push({ n: list.length + 1, title: p[0], pass: Number(p[2]) || 0 });
    });
    if (!err && list.length && Object.keys(used).length !== ed.q.length) err = 'কিছু প্রশ্ন কোনো সাবজেক্টে পড়েনি।';
    return { list: list, used: used, err: err };
  }
  function validate(f) {
    var se = parseSubs(f.subs, f.col1).err; if (se) return se;
    if (f.partsErr) return f.partsErr;
    if (f.name.length < 3) return 'পরীক্ষার নাম দিন।';
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(f.slug) || /^(admin|result|api|img|css|js)$/.test(f.slug)) return 'ছোট লিংক নাম ঠিক নেই (ইংরেজি ছোট হাতের অক্ষর, সংখ্যা, -)।';
    if (!f.start || !f.end) return 'শুরু ও শেষের সময় দিন।';
    if (f.end <= f.start) return 'শেষের সময় শুরুর পরে হতে হবে।';
    if (!(f.minutes >= 1 && f.minutes <= 600)) return 'সময় ১–৬০০ মিনিট।';
    if (!(f.posMark > 0)) return 'সঠিক উত্তরের নম্বর ০-এর বেশি হতে হবে।';
    if (f.visibility !== 'open' && !f.batches.length) return 'অন্তত একটা ব্যাচ বাছুন, অথবা "সবার জন্য" দিন।';
    return '';
  }

  // step 3: save / publish
  function stepPub() {
    var f = ed.form, iss = check(), full = ed.q.length * f.posMark;
    var h = '<div class="note info on"><b>' + esc(f.name) + '</b><br>' + DR.label(f.start) + ' – ' + DR.label(f.end) + ' · ' + bn(f.minutes) + ' মিনিট<br>' +
      bn(ed.q.length) + 'টি প্রশ্ন · পূর্ণমান ' + DR.num(full) + ' · সঠিকে +' + DR.num(f.posMark) + ' · ভুলে −' + DR.num(f.negMark) + '<br>' +
      esc(VIS[f.visibility]) + (f.batches.length ? ': ' + esc(f.batches.map(bname).join(', ')) : '') + '<br>লিংক: <b>' + esc(siteLink(f.slug)) + '</b></div>' +
      (iss.length ? '<div class="note warn on">⚠️ ' + bn(iss.length) + 'টি প্রশ্নে সমস্যা আছে — খসড়া রাখা যাবে, প্রকাশ করা যাবে না।</div>' : '') +
      (ed.x && ed.x.status === 'published' ? '<div class="note warn on">পরীক্ষাটি প্রকাশিত। কেউ জমা দিয়ে থাকলে সেভের পর "🔁 আবার হিসাব" চাপুন।</div>' : '') +
      '<h3>প্রকাশের সাথে ব্যাকগ্রাউন্ডে</h3><label class="cbx"><input type="checkbox" id="mkS"' + ((ed.x || {}).mkSheet === false ? '' : ' checked') + '> 📊 প্রশ্ন ও রেজাল্ট শিট</label><label class="cbx"><input type="checkbox" id="mkF"' + ((ed.x || {}).mkForm === false ? '' : ' checked') + '> 📗 Google Form (শিটের সাথে যুক্ত)</label><div class="hint">পাতা বন্ধ করলেও তৈরি হবে। হয়ে গেলে পরীক্ষার কার্ডে "শিট খুলুন" ও "ফর্ম খুলুন" আসবে।</div>' + shareHtml() +
      '<div class="err" id="pErr2"></div><div class="acts"><button class="btn ghost" id="edPrev2" type="button">← সেটিংস</button><button class="btn" id="edDraft" type="button">💾 খসড়া হিসেবে সেভ</button>' +
      '<button class="btn pri" id="edPub" type="button"' + (iss.length ? ' disabled' : '') + '>🚀 সেভ ও প্রকাশ</button></div>';
    $('edBody').innerHTML = h;
    shareInit();
    function shVis() { $('shBox').classList.toggle('hide', adm.shareMail === 'owner' || !($('mkS').checked || $('mkF').checked)); }
    $('mkS').onchange = $('mkF').onchange = shVis;
    $('edPrev2').onclick = function () { ed.step = 2; draw(); };
    $('edDraft').onclick = function () { save(false); };
    $('edPub').onclick = function () { save(true); };
  }
  function save(publish) {
    var f = ed.form, id = ed.id, mkS = $('mkS').checked, mkF = $('mkF').checked, mk = publish && (mkS || mkF);
    $('pErr2').textContent = '';
    var sh = mk ? shareGet() : { mail: '' }; if (sh.err) { $('pErr2').textContent = sh.err; return; }
    $('edBody').insertAdjacentHTML('beforeend', '<div id="edSaving">' + DR.scene('save', 'সেভ হচ্ছে…') + '</div>');
    API.get('slugs/' + f.slug).then(function (s) {
      if (s && s.examId !== id) throw new Error('"' + f.slug + '" নামটা অন্য পরীক্ষায় আছে — অন্য নাম দিন।');
      var sp = parseSubs(f.subs, f.col1);
      if (sp.list.length) { ed.q.forEach(function (z, i) { z.s = sp.used[i + 1]; }); ed.sections = sp.list; }
      var qDoc = ed.q.map(function (z, i) { var o = { id: 'q' + (i + 1), t: z.t, o: z.o, s: z.s }; if (z.img) o.img = z.img; return o; });
      var exam = {
        name: f.name, desc: f.desc, slug: f.slug, start: API.ts(f.start), end: API.ts(f.end), minutes: f.minutes,
        posMark: f.posMark, negMark: f.negMark, passPct: f.passPct, lockSec: f.lockSec, warnLimit: f.warnLimit,
        visibility: f.visibility, batches: f.batches, rankMode: f.rankMode, keyMode: f.keyMode, shuffleQ: f.shuffleQ, shuffleO: f.shuffleO,
        rules: f.rules, extras: f.extras, parts: f.parts, totalQ: ed.q.length, fullMarks: ed.q.length * f.posMark,
        sections: ed.sections.map(function (s) { return { n: s.n, title: s.title, pass: s.pass || 0, count: ed.q.filter(function (z) { return z.s === s.n; }).length }; }),
        status: publish ? 'published' : (ed.x ? ed.x.status : 'draft'), updatedAt: API.now()
      };
      exam.mkSheet = mkS; exam.mkForm = mkF; if (mk) Object.assign(exam, wantSetup());
      if (!ed.x) { exam.createdAt = API.now(); exam.on = true; exam.rankPub = ''; exam.keyPub = ''; exam.stats = {}; }
      var ops = [
        { op: 'set', path: 'exams/' + id, data: exam, merge: true },
        { op: 'set', path: 'examQ/' + id, data: { q: qDoc, updatedAt: API.now() } },
        { op: 'set', path: 'examKey/' + id, data: { k: ed.q.map(function (z) { return z.k; }), x: ed.q.map(function (z) { return z.x || ''; }), updatedAt: API.now() } },
        { op: 'set', path: 'slugs/' + f.slug, data: { examId: id } }
      ];
      if (sh.mail) ops.push(shareOp(id, sh.mail));
      if (ed.x && ed.x.slug && ed.x.slug !== f.slug) ops.push({ op: 'delete', path: 'slugs/' + ed.x.slug });
      return API.batch(ops);
    }).then(function () {
      if (mk) API.hubBeacon('setupExam', { examId: id });
      DR.toast(publish ? '🚀 প্রকাশ হয়েছে' : '💾 সেভ হয়েছে');
      ed = null; DR.guard = null; tab = 'exams'; cur = ['exams']; return load(true).then(toList);
    }).catch(function (e) { var s = $('edSaving'); if (s) s.remove(); $('pErr2').textContent = DR.msg(e); });
  }

  // ═════════ STUDENTS ═════════
  var flt = { q: '', st: '', b: '' };
  function students() {
    body('<div class="card"><div class="arow"><input class="inp" id="sQ" placeholder="নাম, মোবাইল বা জেলা" value="' + esc(flt.q) + '">' +
      '<select class="inp" id="sSt" style="flex:0 1 150px"><option value="">সব অবস্থা</option><option value="pending">অপেক্ষায়</option><option value="active">সক্রিয়</option><option value="blocked">বন্ধ</option></select>' +
      '<select class="inp" id="sB" style="flex:0 1 180px"><option value="">সব ব্যাচ</option><option value="-">ব্যাচ নেই</option>' + D.batches.map(function (b) { return '<option value="' + b._id + '">' + esc(b.name) + '</option>'; }).join('') + '</select></div>' +
      '<div class="acts"><button class="btn pri sm" id="sAdd" type="button">+ ছাত্র যোগ</button><button class="btn ghost sm" id="sImp" type="button">⬆️ একসাথে অনেকজন</button><button class="btn ghost sm" id="sCsv" type="button">⬇️ তালিকা CSV</button><button class="btn ghost sm" id="sRe" type="button">🔄 নতুন করে আনুন</button></div>' +
      '<div id="sList" style="margin-top:10px"></div></div>');
    $('sSt').value = flt.st; $('sB').value = flt.b;
    $('sQ').oninput = function () { flt.q = this.value; list(); };
    $('sSt').onchange = function () { flt.st = this.value; list(); };
    $('sB').onchange = function () { flt.b = this.value; list(); };
    $('sAdd').onclick = function () { importer(true); };
    $('sImp').onclick = function () { importer(false); };
    $('sRe').onclick = function () { DR.toast('আনা হচ্ছে…'); needStudents(true).then(function () { DR.toast('✅ তালিকা হালনাগাদ'); render(); }, function (e) { DR.toast(DR.msg(e)); }); };
    $('sCsv').onclick = function () { DR.Print.csv('students', ['নাম', 'জেলা', 'মোবাইল', 'ব্যাচ', 'অবস্থা'], filtered().map(function (s) { return [s.name, s.district, s.phone, (s.batches || []).map(bname).join('; '), s.status]; })); };
    list();
  }
  function filtered() {
    var q = DR.en(flt.q).toLowerCase();
    return D.students.filter(function (s) {
      if (flt.st && s.status !== flt.st) return false;
      if (flt.b === '-' && (s.batches || []).length) return false;
      if (flt.b && flt.b !== '-' && (s.batches || []).indexOf(flt.b) < 0) return false;
      return !q || ((s.name || '') + ' ' + s.phone + ' ' + (s.district || '')).toLowerCase().indexOf(q) >= 0;
    }).sort(function (a, b) { return (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || (b.createdAt || 0) - (a.createdAt || 0); });
  }
  function list() {
    var L = filtered(), S = { active: 'সক্রিয়', pending: 'অপেক্ষায়', blocked: 'বন্ধ' };
    $('sList').innerHTML = '<p class="mut small">' + bn(L.length) + ' জন · সারিতে চাপলে সম্পাদনা</p><div class="tblw"><table class="tbl"><tr><th>নাম</th><th>মোবাইল</th><th>জেলা</th><th>ব্যাচ</th><th>অবস্থা</th><th></th></tr>' +
      L.slice(0, 600).map(function (s) {
        return '<tr class="click" data-uid="' + s._id + '"><td>' + esc(s.name) + (s.pinSet === false ? ' <span class="pill pending">PIN নেই</span>' : '') + '</td><td>' + esc(s.phone) + '</td><td>' + esc(s.district || '') + '</td><td>' + ((s.batches || []).length ? DR.grid(s.batches.map(bname), 4) : '') + '</td>' +
          '<td><span class="pill ' + s.status + '">' + (S[s.status] || s.status) + '</span></td><td>' + (s.status === 'pending' ? '<button class="btn ok sm" type="button" data-approve="' + s._id + '">অনুমোদন</button>' : '') + '</td></tr>';
      }).join('') + '</table></div>';
  }
  DR.on($('s-admin'), 'click', function (e) {
    var ap = e.target.getAttribute && e.target.getAttribute('data-approve');
    if (ap) { e.stopPropagation(); approve(ap); return; }
    var tr = e.target.closest ? e.target.closest('tr[data-uid]') : null;
    if (tr) edit(D.students.filter(function (s) { return s._id === tr.getAttribute('data-uid'); })[0]);
  });
  function approve(uid) {
    var s = D.students.filter(function (z) { return z._id === uid; })[0];
    DR.modal('<h2>অনুমোদন: ' + esc(s.name) + '</h2><p class="mut small">' + esc(s.phone) + ' · ' + esc(s.district || '') + '</p><label class="f">ব্যাচ</label>' + checks('apB', s.batches) +
      '<div class="acts"><button class="btn ok" type="button" id="apGo">✅ অনুমোদন দিন</button></div>', function () {
        $('apGo').onclick = act(function () { DR.closeModal(); var d = { status: 'active', batches: checked('apB') }; return API.update('students/' + uid, d).then(function () { patchStudent(uid, d); }); });
      });
  }
  function edit(s) {
    DR.modal('<h2>' + esc(s.name) + '</h2><label class="f">নাম</label><input class="inp" id="seN" value="' + esc(s.name) + '">' +
      '<label class="f">জেলা</label><input class="inp" id="seD" value="' + esc(s.district || '') + '"><label class="f">মোবাইল</label><input class="inp" value="' + esc(s.phone) + '" disabled>' +
      '<label class="f">অবস্থা</label><select class="inp" id="seS"><option value="active">সক্রিয়</option><option value="pending">অপেক্ষায়</option><option value="blocked">বন্ধ</option></select>' +
      '<label class="f">ব্যাচ</label>' + checks('seB', s.batches) +
      '<div class="err" id="seE"></div><div class="acts"><button class="btn pri" type="button" id="seGo">সেভ</button><button class="btn warn" type="button" id="seR">🔑 PIN রিসেট</button>' +
      '<a class="btn ghost" target="_blank" rel="noopener" href="https://wa.me/88' + esc(s.phone) + '">WhatsApp</a></div>', function () {
        $('seS').value = s.status;
        $('seGo').onclick = act(function () { DR.closeModal(); var d = { name: DR.name($('seN').value), district: $('seD').value.trim(), status: $('seS').value, batches: checked('seB') }; return API.update('students/' + s._id, d).then(function () { patchStudent(s._id, d); }); });
        $('seR').onclick = function () {
          DR.confirm('<h2>PIN রিসেট করবেন?</h2><p>' + esc(s.name) + ' পরের বার লগইনে নিজের নাম দিয়ে নতুন PIN বানাবে।</p>', 'রিসেট', act(function () {
            return API.hub('resetPin', { uid: s._id }).then(function (r) { if (!r.ok) throw new Error(r.message); patchStudent(s._id, { pinSet: false }); return '✅ PIN রিসেট হয়েছে'; });
          }));
        };
      });
  }
  function importer(single) {
    var h = single
      ? '<h2>ছাত্র যোগ</h2><label class="f">নাম</label><input class="inp" id="imN"><label class="f">জেলা</label><input class="inp" id="imD"><label class="f">মোবাইল</label><input class="inp" id="imP" placeholder="01XXXXXXXXX"><label class="f">ব্যাচ</label>' + checks('imB', [])
      : '<h2>একসাথে অনেক ছাত্র</h2><p class="hint">প্রতি লাইনে একজন: <b>নাম, জেলা, মোবাইল, ব্যাচের নাম</b> (Excel/Sheet থেকে কপি-পেস্ট করলেও চলবে)। নতুন ব্যাচের নাম দিলে ব্যাচটা তৈরি হয়ে যাবে। আগে থেকে থাকলে তথ্য আপডেট হবে, PIN বদলাবে না।</p><textarea class="inp" id="imT" style="min-height:180px" placeholder="রহিম উদ্দিন, ঢাকা, 01712345678, ঢাবি খ ২০২৭"></textarea>';
    DR.modal(h + '<p class="hint">নতুনরা প্রথম লগইনে নিজের নাম দিয়ে PIN বানাবে।</p><div class="err" id="imE"></div><div class="acts"><button class="btn pri" type="button" id="imGo">যোগ করুন</button></div>', function () {
      $('imGo').onclick = function () {
        var rows;
        if (single) rows = [{ name: $('imN').value.trim(), district: $('imD').value.trim(), phone: $('imP').value, batchIds: checked('imB') }];
        else rows = $('imT').value.split(/\r?\n/).map(function (l) { return l.split(/\t|,/).map(function (z) { return z.trim(); }); }).filter(function (p) { return p.join(''); })
          .map(function (p) { return { name: p[0], district: p[1] || '', phone: p[2] || '', batch: p[3] || '' }; });
        if (!rows.length) { $('imE').textContent = 'কিছু লিখুন।'; return; }
        var b = this; b.disabled = true; b.textContent = 'যোগ হচ্ছে… (প্রতি ১০০ জনে ~২০ সেকেন্ড)';
        API.hub('importStudents', { rows: rows }).then(function (r) {
          b.disabled = false; b.textContent = 'যোগ করুন';
          if (!r.ok) { $('imE').textContent = r.message; return; }
          $('imE').className = 'okmsg';
          $('imE').textContent = '✅ নতুন ' + bn(r.added) + ' জন, আপডেট ' + bn(r.updated) + ' জন' + (r.bad && r.bad.length ? ' · বাদ: লাইন ' + r.bad.join(', ') + ' (নাম বা নম্বর ঠিক নেই)' : '');
          needStudents(true).then(function () { load(true); });
        }).catch(function (e) { b.disabled = false; b.textContent = 'যোগ করুন'; $('imE').textContent = DR.msg(e); });
      };
    });
  }

  function guests() {
    body(DR.scene('fetch', 'বাইরের পরীক্ষার্থী আনা হচ্ছে…'));
    API.query('guests', []).then(function (L) {
      if (tab !== 'guests') return;
      L.sort(function (a, b) { return (b.lastAt || 0) - (a.lastAt || 0); });
      var head = ['নাম', 'মোবাইল', 'জেলা', 'শেষ পরীক্ষা', 'নম্বর'];
      var rows = L.map(function (g) { return [g.name, g.phone, g.district, g.lastExam, g.lastScore]; });
      body('<div class="card"><h2>বাইরের পরীক্ষার্থী (' + bn(L.length) + ')</h2><button class="btn ghost sm" id="gCsv" type="button">⬇️ CSV</button><div class="tblw"><table class="tbl"><tr><th>#</th><th>' + head.join('</th><th>') + '</th></tr>' +
        rows.map(function (r, i) { return '<tr><td>' + bn(i + 1) + '</td>' + r.map(function (c) { return '<td>' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table></div></div>');
      $('gCsv').onclick = function () { DR.Print.csv('outside students', head, rows); };
    }).catch(function (e) { body('<div class="card">' + esc(DR.msg(e)) + '</div>'); });
  }

  // ═════════ BATCHES ═════════
  function batches() {
    body('<div class="card"><h2>ব্যাচ</h2><div class="arow"><input class="inp" id="bN" placeholder="নতুন ব্যাচ, যেমন: ঢাবি খ ইউনিট ২০২৭"><button class="btn pri sm" id="bAdd" type="button">+ যোগ</button></div>' +
      '<div class="tblw" style="margin-top:10px"><table class="tbl"><tr><th>নাম</th><th>ছাত্র</th><th>অবস্থা</th><th></th></tr>' + D.batches.map(function (b) {
        var n = D.students.filter(function (s) { return (s.batches || []).indexOf(b._id) >= 0; }).length;
        return '<tr><td><input class="inp" data-bn="' + b._id + '" value="' + esc(b.name) + '" style="padding:7px 10px"></td><td>' + bn(n) + '</td><td>' + (b.active === false ? 'বন্ধ' : 'সক্রিয়') + '</td>' +
          '<td style="white-space:nowrap"><button class="btn ghost sm" type="button" data-bsave="' + b._id + '">সেভ</button> <button class="btn ghost sm" type="button" data-btog="' + b._id + '">' + (b.active === false ? 'চালু' : 'বন্ধ') + '</button></td></tr>';
      }).join('') + '</table></div></div>');
    $('bAdd').onclick = act(function () {
      var n = $('bN').value.trim(); if (!n) throw new Error('নাম লিখুন');
      if (D.batches.some(function (b) { return b.name === n; })) throw new Error('এই নামে ব্যাচ আছে');
      return API.set('batches/' + API.newId(), { name: n, active: true, createdAt: API.now() });
    });
    [].forEach.call(document.querySelectorAll('[data-bsave]'), function (b) { b.onclick = act(function () { var id = b.getAttribute('data-bsave'); return API.update('batches/' + id, { name: document.querySelector('[data-bn="' + id + '"]').value.trim() }); }); });
    [].forEach.call(document.querySelectorAll('[data-btog]'), function (b) { b.onclick = act(function () { var id = b.getAttribute('data-btog'), x = D.batches.filter(function (z) { return z._id === id; })[0]; return API.update('batches/' + id, { active: x.active === false }); }); });
  }

  // ═════════ NOTICES ═════════
  function notices() {
    var act2 = D.notices.filter(function (n) { return n.active; }).sort(function (a, b) { return b.at - a.at; });
    body('<div class="card"><h2>নতুন নোটিশ</h2><textarea class="inp" id="nT" placeholder="যেমন: শুক্রবার রাত ১০টায় বিইউপি মডেল টেস্ট ২"></textarea><label class="f">কাদের দেখাবে (কিছু না বাছলে সবাই)</label>' + checks('nB', []) +
      '<div class="acts"><button class="btn pri" id="nGo" type="button">প্রকাশ করুন</button></div></div>' +
      '<div class="card"><h2>চালু নোটিশ</h2>' + (act2.map(function (n) { return '<div class="notice">' + esc(n.text) + '<small>' + DR.label(n.at) + ' · ' + (n.batches && n.batches.length ? esc(n.batches.map(bname).join(', ')) : 'সবাই') + ' · <a href="#" data-noff="' + n._id + '">সরিয়ে দিন</a></small></div>'; }).join('') || '<p class="mut">কোনো নোটিশ নেই।</p>') + '</div>');
    $('nGo').onclick = act(function () { var t = $('nT').value.trim(); if (!t) throw new Error('লিখুন'); return API.set('notices/' + API.newId(), { text: t.slice(0, 500), batches: checked('nB'), active: true, at: API.now() }); });
    [].forEach.call(document.querySelectorAll('[data-noff]'), function (a) { a.onclick = function (e) { e.preventDefault(); act(function () { return API.update('notices/' + a.getAttribute('data-noff'), { active: false }); })(); }; });
  }

  // ═════════ SETTINGS ═════════
  function settings() {
    body('<div class="card"><h2>সংযোগ পরীক্ষা</h2><div id="setHub">' + DR.scene('fetch', 'Hub-এর সাথে কথা বলা হচ্ছে…') + '</div></div>' +
      '<div class="card"><h2>নতুন অ্যাডমিন</h2><p class="hint">সহকর্মীদের জন্য। তাঁদের Google অনুমতি লাগবে না — শুধু এই ইমেইল আর পাসওয়ার্ডে প্যানেলে ঢুকবেন।</p>' +
      '<label class="f">নাম</label><input class="inp" id="adN"><label class="f">ইমেইল</label><input class="inp" id="adE" type="email"><label class="f">পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর)</label><input class="inp" id="adP" type="password" autocomplete="new-password">' +
      '<div class="err" id="adErr"></div><div class="acts"><button class="btn pri" id="adGo" type="button">যোগ করুন</button></div></div>' +
      '<div class="card"><h2>অ্যাপ</h2><p class="small">Android অ্যাপ (APK) GitHub থেকে বানানো হয়। ফোনে ইনস্টল না করেও এই সাইটটা হোমস্ক্রিনে যোগ করা যায় — ব্রাউজারের মেনু → "Add to Home screen"।</p></div>');
    API.hub('ping', {}).then(function (r) {
      $('setHub').innerHTML = (r && r.ok && !(parseFloat(r.version) >= 1.5) ? '<div class="note warn on">⚠️ Hub পুরোনো (v' + esc(r.version) + ')। নতুন hub.gs পেস্ট করে Deploy → Manage deployments → New version দিন, নইলে শিট, ফর্ম ও নম্বরের নতুন কাজগুলো চলবে না।</div>' : '') + (r && r.ok ? '<div class="note info on">✅ Hub চালু আছে (v' + esc(r.version) + ') · প্রজেক্ট ' + esc(r.project || '') + ' · শেষ স্বয়ংক্রিয় কাজ: ' + (r.lastJob ? DR.label(r.lastJob) : 'এখনো চলেনি') + '</div>'
        : '<div class="note warn on">⚠️ Hub উত্তর দিল, কিন্তু ঠিকমতো সেটআপ হয়নি: ' + esc((r && r.message) || '') + '</div>');
    }, function (e) { $('setHub').innerHTML = '<div class="note warn on">⚠️ Hub-এ পৌঁছানো গেল না: ' + esc(DR.msg(e)) + '</div>'; });
    $('adGo').onclick = function () {
      var b = this; $('adErr').textContent = '';
      if ($('adP').value.length < 8) { $('adErr').textContent = 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষর।'; return; }
      b.disabled = true;
      API.hub('addAdmin', { name: $('adN').value.trim(), email: $('adE').value.trim(), password: $('adP').value }).then(function (r) {
        b.disabled = false;
        if (!r.ok) { $('adErr').textContent = r.message; return; }
        $('adErr').className = 'okmsg'; $('adErr').textContent = '✅ অ্যাডমিন যোগ হয়েছে'; $('adP').value = '';
      }).catch(function (e) { b.disabled = false; $('adErr').textContent = DR.msg(e); });
    };
  }
})();
