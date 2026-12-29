/* Shared helpers: formatting, screens, modal, toast, routing state. */
(function () {
  'use strict';
  var DR = window.DR = {};
  var $ = DR.$ = function (id) { return document.getElementById(id); };
  var BN = '০১২৩৪৫৬৭৮৯';
  DR.bn = function (x) { return String(x).replace(/[0-9]/g, function (d) { return BN[d]; }); };
  DR.en = function (x) { return String(x == null ? '' : x).replace(/[০-৯]/g, function (d) { return BN.indexOf(d); }); };
  DR.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  DR.pad = function (n) { return (n < 10 ? '0' : '') + n; };
  DR.num = function (n) { n = Math.round(Number(n || 0) * 100) / 100; return DR.bn(String(n)); };
  DR.on = function (el, ev, fn) { if (el) el.addEventListener(ev, fn); };
  DR.LBL = ['ক', 'খ', 'গ', 'ঘ'];
  DR.phone = function (s) {
    var p = DR.en(s).replace(/[^0-9]/g, '');
    if (p.indexOf('880') === 0) p = p.slice(2);
    if (p.length === 10 && p[0] === '1') p = '0' + p;
    return /^01[3-9][0-9]{8}$/.test(p) ? p : '';
  };
  DR.pinOk = function (s) { return /^[0-9]{4,6}$/.test(DR.en(s)); };
  DR.email = function (phone) { return phone + '@' + (window.DR_CONFIG.studentDomain || 'student.dreamrise.app'); };
  DR.pass = function (pin) { return 'drpin-' + DR.en(pin); };

  // ── time (all labels in Dhaka time) ──
  DR.offset = 0;                                   // server − device clock, refined by attempts
  DR.nowS = function () { return Date.now() + DR.offset; };
  var MON = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
  DR.dhaka = function (ms) { return new Date(Number(ms) + 6 * 3600e3); };
  DR.label = function (ms) {
    if (!ms) return '';
    var d = DR.dhaka(ms), h = d.getUTCHours(), m = d.getUTCMinutes();
    var part = h < 4 ? 'রাত' : h < 6 ? 'ভোর' : h < 12 ? 'সকাল' : h < 15 ? 'দুপুর' : h < 18 ? 'বিকাল' : h < 20 ? 'সন্ধ্যা' : 'রাত';
    var hh = h % 12 || 12;
    return DR.bn(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()] + ', ' + part + ' ' + DR.bn(hh + ':' + DR.pad(m));
  };
  DR.dateOnly = function (ms) { var d = DR.dhaka(ms); return DR.bn(d.getUTCDate()) + ' ' + MON[d.getUTCMonth()]; };
  DR.toLocalInput = function (ms) { return ms ? DR.dhaka(ms).toISOString().slice(0, 16) : ''; };
  DR.fromLocalInput = function (s) { return s ? Date.parse(s + ':00Z') - 6 * 3600e3 : 0; };
  DR.clock = function (secs) {
    secs = Math.max(0, Math.floor(secs));
    var h = Math.floor(secs / 3600), m = Math.floor(secs % 3600 / 60), s = secs % 60;
    return DR.bn((h ? h + ':' + DR.pad(m) : m) + ':' + DR.pad(s));
  };
  DR.left = function (secs) {
    var d = Math.floor(secs / 86400), h = Math.floor(secs % 86400 / 3600), m = Math.floor(secs % 3600 / 60);
    return (d ? DR.bn(d) + ' দিন ' : '') + (d || h ? DR.bn(h) + ' ঘণ্টা ' : '') + DR.bn(m) + ' মিনিট' + (d ? '' : ' ' + DR.bn(Math.floor(secs % 60)) + ' সেকেন্ড');
  };

  // ── storage ──
  DR.store = function (k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
  DR.load = function (k) { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  // ── screens ──
  DR.show = function (id, wide) {
    var s = document.querySelectorAll('.screen');
    for (var i = 0; i < s.length; i++) s[i].classList.toggle('on', s[i].id === id);
    $('main').className = wide ? 'wide' : '';
    DR.screen = id;
    window.scrollTo(0, 0);
  };
  DR.setTitle = function (t) { $('topTitle').textContent = t || ''; document.title = (t ? t + ' — ' : '') + 'DreamRise'; };
  DR.loading = function (kind, text, sub) { $('loadBox').innerHTML = DR.scene(kind || 'fetch', text, sub); DR.show('s-load'); };
  DR.fail = function (title, msg, retry) {
    $('errTitle').textContent = title || 'কিছু একটা সমস্যা হয়েছে';
    $('errMsg').textContent = msg || '';
    var b = $('errRetry'); b.classList.toggle('hide', !retry); b.onclick = retry || null;
    DR.show('s-error');
  };
  DR.toast = function (t, ms) {
    var el = $('toast'); el.textContent = t; el.classList.add('on');
    clearTimeout(DR._tt); DR._tt = setTimeout(function () { el.classList.remove('on'); }, ms || 2600);
  };
  DR.modal = function (html, onOpen) {
    $('modalBox').innerHTML = html + '<div class="acts" style="justify-content:flex-end"><button class="btn ghost sm" type="button" data-close="1">বন্ধ করুন</button></div>';
    $('modal').classList.add('on');
    if (onOpen) onOpen($('modalBox'));
  };
  DR.closeModal = function () { $('modal').classList.remove('on'); };
  DR.on($('modal'), 'click', function (e) { if (e.target.id === 'modal' || (e.target.getAttribute && e.target.getAttribute('data-close'))) DR.closeModal(); });
  DR.confirm = function (html, yesText, cb, danger) {
    $('modalBox').innerHTML = html + '<div class="acts" style="justify-content:flex-end"><button class="btn ghost" type="button" data-close="1">না</button>' +
      '<button class="btn ' + (danger ? 'dan' : 'pri') + '" type="button" id="cfYes">' + (yesText || 'হ্যাঁ') + '</button></div>';
    $('modal').classList.add('on');
    $('cfYes').onclick = function () { DR.closeModal(); cb(); };
  };

  // ── errors in plain Bangla ──
  DR.msg = function (e) {
    var c = (e && e.code) || '';
    var M = {
      'network': 'সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
      'unavailable': 'সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
      'network-request-failed': 'সংযোগ পাওয়া যাচ্ছে না। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
      'permission-denied': 'এই কাজের অনুমতি নেই।',
      'wrong-password': 'মোবাইল নম্বর বা PIN ভুল।', 'invalid-credential': 'মোবাইল নম্বর বা PIN ভুল।', 'invalid-login-credentials': 'মোবাইল নম্বর বা PIN ভুল।',
      'user-not-found': 'এই নম্বরে কোনো অ্যাকাউন্ট নেই।',
      'too-many-requests': 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
      'email-already-in-use': 'এই নম্বরে আগেই অ্যাকাউন্ট আছে — লগইন করুন।',
      'no-hub': 'Hub লিংক বসানো হয়নি (config.js)।'
    };
    return M[c] || (e && e.message && !/^[a-z-\/]+$/.test(e.message) ? e.message : 'কিছু একটা সমস্যা হয়েছে, আবার চেষ্টা করুন।');
  };

  // ── routing ──
  DR.path = function () { return (location.pathname || '/').replace(/\/+$/, '') || '/'; };
  DR.go = function (p) { history.pushState({}, '', p); DR.route(); };
  DR.on(document, 'click', function (e) {
    var a = e.target.closest ? e.target.closest('a[data-go]') : null;
    if (a) { e.preventDefault(); DR.go(a.getAttribute('href')); }
  });
  window.addEventListener('popstate', function () { if (!DR.examRunning) DR.route(); });

  // seeded shuffle (same order for one attempt every time)
  DR.shuffle = function (arr, seedStr) {
    var h = 2166136261;
    for (var i = 0; i < seedStr.length; i++) { h ^= seedStr.charCodeAt(i); h = Math.imul(h, 16777619); }
    var a = arr.slice(), s = h >>> 0;
    function rnd() { s |= 0; s = s + 0x6D2B79F5 | 0; var t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
    for (var j = a.length - 1; j > 0; j--) { var k = Math.floor(rnd() * (j + 1)); var x = a[j]; a[j] = a[k]; a[k] = x; }
    return a;
  };
  DR.copy = function (text) {
    function fallback() { var t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (e) {} t.remove(); }
    try { if (navigator.clipboard) navigator.clipboard.writeText(text).catch(fallback); else fallback(); } catch (e) { fallback(); }
    DR.toast('✅ কপি হয়েছে');
  };
  // merit order (same rule as the Hub): first attempt per phone, not practice; score ↓, time ↑, submitted ↑
  DR.rankList = function (results) {
    var first = {};
    results.forEach(function (r) {
      if (r.practice) return;
      var k = r.phone || r.uid, f = first[k];
      if (!f || (r.submittedAt || 0) < (f.submittedAt || 0)) first[k] = r;
    });
    var list = Object.keys(first).map(function (k) { return first[k]; });
    list.sort(function (a, b) {
      return b.score - a.score || ((a.durMin == null ? 1e9 : a.durMin) - (b.durMin == null ? 1e9 : b.durMin)) || (a.submittedAt || 0) - (b.submittedAt || 0);
    });
    list.forEach(function (r, i) { r._rank = i + 1; });
    return list;
  };
  DR.phase = function (x) { var n = DR.nowS(); return n < x.start ? 'upcoming' : n <= x.end ? 'live' : 'ended'; };
  DR.rankOpen = function (x) { return x.rankPub === '1' || (x.rankPub !== '0' && x.rankMode === 'auto' && DR.nowS() > x.end); };
  DR.keyOpen = function (x) { return x.keyPub === '1' || (x.keyPub !== '0' && x.keyMode === 'auto' && DR.nowS() > x.end); };
})();
