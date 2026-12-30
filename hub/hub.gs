/**
 * DreamRise Exam App — Hub (Google Apps Script)  v1.5
 * ------------------------------------------------------------------
 * The one trusted server of the app. It runs as the owner and talks to
 * Firestore and Firebase Auth with a service account, so it can do what
 * the browser is not allowed to: grade, rank, set PINs, import students,
 * build an optional Google Form and keep a backup in this spreadsheet.
 *
 * Secrets (service account key) live in Script Properties, never in code.
 * Setup: menu 🎓 DreamRise App Hub → ⚙️ প্রথম সেটআপ.
 */
const HUB_VERSION = '1.7';
const PASS_PREFIX = 'drpin-';
const STUDENT_DOMAIN = 'student.dreamrise.app';

// ═══════════════ menu & setup ═══════════════
function onOpen() {
  SpreadsheetApp.getUi().createMenu('🎓 DreamRise App Hub')
    .addItem('⚙️ প্রথম সেটআপ (সার্ভিস অ্যাকাউন্ট)', 'hubSetup')
    .addItem('👤 অ্যাডমিন যোগ করুন', 'hubAddAdminMenu')
    .addItem('⏱️ স্বয়ংক্রিয় কাজ চালু করুন', 'hubInstallTrigger')
    .addItem('🔎 সংযোগ পরীক্ষা', 'hubTestMenu')
    .addItem('▶️ এখনই হিসাব চালান', 'hubJob')
    .addToUi();
}
function hubSetup() {
  const ui = SpreadsheetApp.getUi();
  const r1 = ui.prompt('ধাপ ১/২ — সার্ভিস অ্যাকাউন্ট',
    'Firebase console → Project settings → Service accounts → "Generate new private key" দিয়ে যে JSON ফাইল নামবে, সেটা Notepad-এ খুলে পুরো লেখা এখানে পেস্ট করুন।', ui.ButtonSet.OK_CANCEL);
  if (r1.getSelectedButton() !== ui.Button.OK) return;
  let sa;
  try { sa = JSON.parse(r1.getResponseText()); } catch (e) { ui.alert('JSON ঠিক নেই — পুরো ফাইলের লেখা কপি করেছেন কিনা দেখুন।'); return; }
  if (!sa.client_email || !sa.private_key || !sa.project_id) { ui.alert('এটা সার্ভিস অ্যাকাউন্টের JSON মনে হচ্ছে না।'); return; }
  const r2 = ui.prompt('ধাপ ২/২ — Web API key',
    'Firebase console → Project settings → General → "Web API Key" কপি করে পেস্ট করুন।', ui.ButtonSet.OK_CANCEL);
  if (r2.getSelectedButton() !== ui.Button.OK) return;
  const p = PropertiesService.getScriptProperties();
  p.setProperties({ SA_EMAIL: sa.client_email, SA_KEY: sa.private_key, PROJECT_ID: sa.project_id, API_KEY: r2.getResponseText().trim() });
  CacheService.getScriptCache().remove('fs_token');
  try {
    _fsQuery('admins', [], null, 1);
    ui.alert('✅ সেটআপ হয়েছে (প্রজেক্ট: ' + sa.project_id + ')।\n\nএরপর:\n১. 👤 অ্যাডমিন যোগ করুন\n২. ⏱️ স্বয়ংক্রিয় কাজ চালু করুন\n৩. Deploy → New deployment → Web app (Me / Anyone) — লিংকটা config.js-এ বসান।');
  } catch (e) { ui.alert('⚠️ সেভ হয়েছে, কিন্তু Firestore-এ ঢোকা গেল না:\n' + e.message); }
}
function hubAddAdminMenu() {
  const ui = SpreadsheetApp.getUi();
  const e = ui.prompt('অ্যাডমিনের ইমেইল', ui.ButtonSet.OK_CANCEL); if (e.getSelectedButton() !== ui.Button.OK) return;
  const pw = ui.prompt('পাসওয়ার্ড (কমপক্ষে ৮ অক্ষর) — আগে থেকে অ্যাকাউন্ট থাকলে যেকোনো কিছু লিখুন, বদলাবে না', ui.ButtonSet.OK_CANCEL); if (pw.getSelectedButton() !== ui.Button.OK) return;
  const n = ui.prompt('নাম', ui.ButtonSet.OK_CANCEL); if (n.getSelectedButton() !== ui.Button.OK) return;
  const r = _addAdmin({ email: e.getResponseText(), password: pw.getResponseText(), name: n.getResponseText() });
  ui.alert(r.ok ? '✅ অ্যাডমিন যোগ হয়েছে। সাইটের /admin পাতায় এই ইমেইল-পাসওয়ার্ডে ঢুকুন।' : '⚠️ ' + r.message);
}
function hubInstallTrigger() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'hubJob').forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('hubJob').timeBased().everyMinutes(5).create();
  SpreadsheetApp.getUi().alert('✅ প্রতি ৫ মিনিটে (ছাত্র জমা দিলে সাথে সাথেও) নম্বর হিসাব, সময় শেষ হওয়া পরীক্ষা বন্ধ, মেধাতালিকা ও ফর্মের জমা আনা চলবে।');
}
function hubTestMenu() {
  try {
    const p = _cfg();
    const ex = _fsQuery('exams', [], null, 5);
    SpreadsheetApp.getUi().alert('✅ Firestore ঠিক আছে (প্রজেক্ট ' + p.PROJECT_ID + ', ' + ex.length + 'টি পরীক্ষা পাওয়া গেল)।\nশেষ স্বয়ংক্রিয় কাজ: ' + (p.LAST_JOB ? new Date(Number(p.LAST_JOB)) : 'এখনো চলেনি'));
  } catch (e) { SpreadsheetApp.getUi().alert('⚠️ ' + e.message); }
}

// ═══════════════ web app ═══════════════
function doGet() {
  return ContentService.createTextOutput('DreamRise App Hub চালু আছে (v' + HUB_VERSION + ')');
}
function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    out = _route(String(req.action || ''), req.data || {}, String(req.idToken || ''));
  } catch (err) {
    console.error(err);
    out = { ok: false, message: 'সার্ভারে সমস্যা: ' + (err && err.message || err) };
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}
function _route(action, d, idToken) {
  switch (action) {
    case 'ping': { const c = _cfg(); return { ok: !!c.SA_KEY, version: HUB_VERSION, project: c.PROJECT_ID || '', lastJob: Number(c.LAST_JOB || 0), message: c.SA_KEY ? '' : 'প্রথম সেটআপ বাকি' }; }
    case 'pinStatus': return _pinStatus(d);
    case 'setPin': return _setPin(d);
    case 'gradeOnce': return _gradeOnce(_who(idToken), d);
    case 'grade': {
      if (d.force) _admin(idToken); else _who(idToken);
      return _withLock(() => {
        const ex = _fsGet('exams/' + d.examId); if (!ex) return { ok: false, message: 'পরীক্ষা নেই' };
        _closeExpired(ex); const n = _gradeExam(ex._id);
        if (n || d.force) _maybeRank(ex._id, !!d.force);
        return { ok: true, graded: n };
      });
    }
  }
  const admin = _admin(idToken);
  switch (action) {
    case 'rank': _withLock(() => _maybeRank(d.examId, true)); return { ok: true };
    case 'dropAttempt': return _withLock(() => _dropAttempt(d.examId, d.uid));
    case 'regrade': return _withLock(() => _regrade(d.examId));
    case 'importStudents': return _import(d.rows || []);
    case 'resetPin': return _resetPin(d.uid);
    case 'setupExam': return _runSetup(d.examId, !!d.all);
    case 'shareInfo': return _shareInfo(admin);
    case 'setMail': return _setMail(admin, d.mail);
    case 'share': return _withLock(() => _share(d.examId, d.mail));
    case 'unshare': return _withLock(() => _unshare(d.examId, d.mail));
    case 'createForm': return _createForm(d.examId);
    case 'addAdmin': return _addAdmin(d);
  }
  return { ok: false, message: 'অজানা কাজ: ' + action };
}
function _withLock(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) return { ok: false, message: 'Hub ব্যস্ত — একটু পরে আবার চেষ্টা করুন।' };
  try { return fn() || { ok: true }; } finally { lock.releaseLock(); }
}

// ═══════════════ config & auth ═══════════════
function _cfg() { return PropertiesService.getScriptProperties().getProperties(); }
function _b64url(bytesOrStr) { return Utilities.base64EncodeWebSafe(bytesOrStr).replace(/=+$/, ''); }
function _token() {
  const cache = CacheService.getScriptCache(), hit = cache.get('fs_token');
  if (hit) return hit;
  const c = _cfg();
  if (!c.SA_KEY) throw new Error('Hub-এর প্রথম সেটআপ বাকি (সার্ভিস অ্যাকাউন্ট)।');
  const now = Math.floor(Date.now() / 1000);
  const head = _b64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = _b64url(JSON.stringify({
    iss: c.SA_EMAIL, aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
    scope: 'https://www.googleapis.com/auth/datastore https://www.googleapis.com/auth/identitytoolkit https://www.googleapis.com/auth/cloud-platform'
  }));
  const sig = _b64url(Utilities.computeRsaSha256Signature(head + '.' + claim, c.SA_KEY));
  const res = UrlFetchApp.fetch('https://oauth2.googleapis.com/token', {
    method: 'post', muteHttpExceptions: true,
    payload: { grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: head + '.' + claim + '.' + sig }
  });
  const j = JSON.parse(res.getContentText());
  if (!j.access_token) throw new Error('Google টোকেন পাওয়া গেল না: ' + res.getContentText().slice(0, 200));
  cache.put('fs_token', j.access_token, 3000);
  return j.access_token;
}
function _api(url, body, method) {
  const res = UrlFetchApp.fetch(url, {
    method: method || 'post', contentType: 'application/json', muteHttpExceptions: true,
    headers: { Authorization: 'Bearer ' + _token() }, payload: body ? JSON.stringify(body) : undefined
  });
  const code = res.getResponseCode(), text = res.getContentText();
  if (code === 404) return null;
  if (code >= 300) throw new Error('API ' + code + ': ' + text.slice(0, 300));
  return text ? JSON.parse(text) : {};
}
// who is calling: verifies the Firebase ID token → uid
function _who(idToken) {
  if (!idToken) throw new Error('লগইন লাগবে।');
  const cache = CacheService.getScriptCache(), k = 'tk_' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, idToken)).slice(0, 40);
  const hit = cache.get(k); if (hit) return hit;
  const res = UrlFetchApp.fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(_cfg().API_KEY || ''), {
    method: 'post', contentType: 'application/json', muteHttpExceptions: true, payload: JSON.stringify({ idToken: idToken })
  });
  const j = JSON.parse(res.getContentText() || '{}');
  const uid = j.users && j.users[0] && j.users[0].localId;
  if (!uid) throw new Error('লগইনের মেয়াদ শেষ — আবার লগইন করুন।');
  cache.put(k, uid, 300);
  return uid;
}
function _admin(idToken) {
  const uid = _who(idToken);
  if (!_fsGet('admins/' + uid)) throw new Error('এই কাজ শুধু অ্যাডমিন করতে পারেন।');
  return uid;
}
function _tooMany(key, limit) {
  const c = CacheService.getScriptCache(), n = Number(c.get('rl_' + key) || 0) + 1;
  c.put('rl_' + key, String(n), 600);
  return n > (limit || 10);
}

// ═══════════════ Firestore REST ═══════════════
function _base() { return 'https://firestore.googleapis.com/v1/projects/' + _cfg().PROJECT_ID + '/databases/(default)/documents'; }
function _enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (v instanceof Date) return { timestampValue: v.toISOString() };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(_enc) } };
  if (typeof v === 'object') { const f = {}; Object.keys(v).forEach(k => { if (v[k] !== undefined) f[k] = _enc(v[k]); }); return { mapValue: { fields: f } }; }
  return { stringValue: String(v) };
}
function _dec(v) {
  if (!v) return null;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return Date.parse(v.timestampValue);
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(_dec);
  if ('mapValue' in v) return _decFields(v.mapValue.fields || {});
  return null;
}
function _decFields(f) { const o = {}; Object.keys(f || {}).forEach(k => { o[k] = _dec(f[k]); }); return o; }
function _doc(d) { const o = _decFields(d.fields); o._id = d.name.split('/').pop(); return o; }
function _fsGet(path) { const d = _api(_base() + '/' + path, null, 'get'); return d ? _doc(d) : null; }
function _fsQuery(coll, filters, order, limit, afterId) {
  const OPS = { '==': 'EQUAL', '<': 'LESS_THAN', '<=': 'LESS_THAN_OR_EQUAL', '>': 'GREATER_THAN', '>=': 'GREATER_THAN_OR_EQUAL', 'in': 'IN', 'array-contains': 'ARRAY_CONTAINS' };
  const q = { from: [{ collectionId: coll }] };
  const fs = (filters || []).map(f => ({ fieldFilter: { field: { fieldPath: f[0] }, op: OPS[f[1]], value: _enc(f[2]) } }));
  if (fs.length === 1) q.where = fs[0];
  if (fs.length > 1) q.where = { compositeFilter: { op: 'AND', filters: fs } };
  if (order) q.orderBy = [{ field: { fieldPath: order[0] }, direction: order[1] === 'desc' ? 'DESCENDING' : 'ASCENDING' }];
  if (afterId !== undefined) {      // paging by document id
    q.orderBy = [{ field: { fieldPath: '__name__' }, direction: 'ASCENDING' }];
    if (afterId) q.startAt = { before: false, values: [{ referenceValue: 'projects/' + _cfg().PROJECT_ID + '/databases/(default)/documents/' + coll + '/' + afterId }] };
  }
  if (limit) q.limit = limit;
  const res = _api(_base() + ':runQuery', { structuredQuery: q }) || [];
  return res.filter(r => r.document).map(r => _doc(r.document));
}
// writes: [{set: path, data, merge?}] | [{del: path}]
function _fsCommit(writes) {
  const root = 'projects/' + _cfg().PROJECT_ID + '/databases/(default)/documents/';
  for (let i = 0; i < writes.length; i += 400) {
    const chunk = writes.slice(i, i + 400).map(w => {
      if (w.del) return { delete: root + w.del };
      const fields = _enc(w.data).mapValue.fields;
      const out = { update: { name: root + w.set, fields: fields } };
      if (w.merge) out.updateMask = { fieldPaths: Object.keys(w.data).map(k => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? k : '`' + k + '`') };
      return out;
    });
    _api(_base() + ':commit', { writes: chunk });
  }
}

// ═══════════════ Firebase Auth (admin) ═══════════════
function _authUrl(op) { return 'https://identitytoolkit.googleapis.com/v1/projects/' + _cfg().PROJECT_ID + '/accounts' + (op ? ':' + op : ''); }
function _lookupEmails(emails) {
  const out = {};
  for (let i = 0; i < emails.length; i += 100) {
    const r = _api(_authUrl('lookup'), { email: emails.slice(i, i + 100) }) || {};
    (r.users || []).forEach(u => { out[String(u.email).toLowerCase()] = u.localId; });
  }
  return out;
}
function _randomPass() { return Utilities.getUuid().replace(/-/g, '') + 'Aa1!'; }
function _phoneEmail(phone) { return phone + '@' + STUDENT_DOMAIN; }
function _cleanPhone(s) {
  let p = String(s || '').replace(/[০-৯]/g, d => '০১২৩৪৫৬৭৮৯'.indexOf(d)).replace(/[^0-9]/g, '');
  if (p.indexOf('880') === 0) p = p.slice(2);
  if (p.length === 10 && p[0] === '1') p = '0' + p;
  return /^01[3-9][0-9]{8}$/.test(p) ? p : '';
}

// ═══════════════ students ═══════════════
function _pinStatus(d) {
  const phone = _cleanPhone(d.phone);
  if (!phone) return { ok: false, message: 'নম্বর ঠিক নেই' };
  if (_tooMany('ps_' + phone, 20)) return { ok: false, message: 'অনেকবার চেষ্টা হয়েছে, ১০ মিনিট পরে আবার।' };
  const s = _fsQuery('students', [['phone', '==', phone]], null, 1)[0];
  return { ok: true, exists: !!s, pinSet: s ? s.pinSet !== false : false };
}
function _normName(s) { return String(s || '').normalize('NFC').toLowerCase().replace(/[\u200B-\u200D\uFEFF\s.,'"\-()ঃ:।]+/g, ''); }
function _nameOk(typed, real) {
  const a = _normName(typed), b = _normName(real);
  if (!a || !b) return false;
  if (a === b) return true;
  if (a.length >= 3 && b.indexOf(a) >= 0) return true;
  const fa = _normName(String(typed).trim().split(/\s+/)[0]), fb = _normName(String(real).trim().split(/\s+/)[0]);
  return fa.length >= 3 && fa === fb;
}
function _setPin(d) {
  const phone = _cleanPhone(d.phone), pin = String(d.pin || '').replace(/[০-৯]/g, x => '০১২৩৪৫৬৭৮৯'.indexOf(x));
  if (!phone) return { ok: false, message: 'মোবাইল নম্বর ঠিক নেই।' };
  if (!/^[0-9]{6}$/.test(pin)) return { ok: false, message: 'PIN ৬ সংখ্যার হবে।' };
  if (/^(\d)\1{5}$/.test(pin) || '0123456789'.indexOf(pin) >= 0 || '9876543210'.indexOf(pin) >= 0) return { ok: false, message: 'এই PIN সহজে অনুমান করা যায় — অন্য PIN দিন।' };
  if (_tooMany('sp_' + phone, 6)) return { ok: false, message: 'অনেকবার ভুল হয়েছে — ১০ মিনিট পরে আবার চেষ্টা করুন।' };
  const s = _fsQuery('students', [['phone', '==', phone]], null, 1)[0];
  if (!s) return { ok: false, message: 'এই নম্বরে কোনো ছাত্র নেই।' };
  if (s.pinSet !== false) return { ok: false, message: 'এই অ্যাকাউন্টে আগেই PIN আছে। ভুলে গেলে অ্যাডমিনকে রিসেট করতে বলুন।' };
  if (!_nameOk(d.name, s.name)) return { ok: false, message: 'নাম মিলছে না। অ্যাডমিনের কাছে যে নাম দিয়েছেন সেটা লিখুন।' };
  _api(_authUrl('update'), { localId: s._id, password: PASS_PREFIX + pin });
  _fsCommit([{ set: 'students/' + s._id, data: { pinSet: true }, merge: true }]);
  return { ok: true };
}
function _resetPin(uid) {
  const s = _fsGet('students/' + uid);
  if (!s) return { ok: false, message: 'ছাত্র পাওয়া যায়নি।' };
  _api(_authUrl('update'), { localId: uid, password: _randomPass() });
  _fsCommit([{ set: 'students/' + uid, data: { pinSet: false }, merge: true }]);
  return { ok: true };
}
function _import(rows) {
  if (!rows.length) return { ok: false, message: 'কিছু পাওয়া যায়নি।' };
  if (rows.length > 1500) return { ok: false, message: 'একবারে সর্বোচ্চ ১৫০০ জন।' };
  const batches = _fsQuery('batches', []);
  const byName = {}; batches.forEach(b => { byName[String(b.name).trim()] = b._id; });
  const writes = [], bad = [], clean = [];
  rows.forEach((r, i) => {
    const phone = _cleanPhone(r.phone), name = String(r.name || '').normalize('NFC').trim();
    if (!phone || name.length < 2) { bad.push(i + 1); return; }
    let ids = (r.batchIds || []).slice();
    const bn = String(r.batch || '').trim();
    if (bn) {
      if (!byName[bn]) { const id = Utilities.getUuid().replace(/-/g, '').slice(0, 20); byName[bn] = id; writes.push({ set: 'batches/' + id, data: { name: bn, active: true, createdAt: new Date() } }); }
      ids.push(byName[bn]);
    }
    clean.push({ phone: phone, name: name.slice(0, 60), district: String(r.district || '').trim().slice(0, 40), batches: ids });
  });
  // one row per phone (the last one wins)
  const uniq = {}; clean.forEach(r => { uniq[r.phone] = r; });
  const list = Object.keys(uniq).map(k => uniq[k]);
  const existing = _lookupEmails(list.map(r => _phoneEmail(r.phone)));
  let added = 0, updated = 0;
  const toCreate = list.filter(r => !existing[_phoneEmail(r.phone)]);
  for (let i = 0; i < toCreate.length; i += 20) {         // create accounts 20 at a time
    const reqs = toCreate.slice(i, i + 20).map(r => ({
      url: _authUrl(), method: 'post', contentType: 'application/json', muteHttpExceptions: true,
      headers: { Authorization: 'Bearer ' + _token() }, payload: JSON.stringify({ email: _phoneEmail(r.phone), password: _randomPass() })
    }));
    UrlFetchApp.fetchAll(reqs).forEach((res, j) => {
      const r = toCreate[i + j], jj = JSON.parse(res.getContentText() || '{}');
      if (jj.localId) existing[_phoneEmail(r.phone)] = jj.localId; else bad.push('ফোন ' + r.phone);
    });
  }
  list.forEach(r => {
    const uid = existing[_phoneEmail(r.phone)]; if (!uid) return;
    const old = _fsGet('students/' + uid);
    if (old) {
      const set = {}; (old.batches || []).concat(r.batches).forEach(b => { set[b] = 1; });
      writes.push({ set: 'students/' + uid, merge: true, data: { name: r.name, district: r.district || old.district || '', batches: Object.keys(set), status: old.status === 'blocked' ? 'blocked' : 'active' } });
      updated++;
    } else {
      writes.push({ set: 'students/' + uid, data: { phone: r.phone, name: r.name, district: r.district, status: 'active', batches: r.batches, createdAt: new Date(), pinSet: false } });
      added++;
    }
  });
  _fsCommit(writes);
  return { ok: true, added: added, updated: updated, bad: bad };
}
function _addAdmin(d) {
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return { ok: false, message: 'ইমেইল ঠিক নেই।' };
  if (email.indexOf('@' + STUDENT_DOMAIN) > 0) return { ok: false, message: 'ছাত্রের অ্যাকাউন্ট অ্যাডমিন করা যাবে না।' };
  let uid = _lookupEmails([email])[email];
  if (!uid) {
    if (String(d.password || '').length < 8) return { ok: false, message: 'পাসওয়ার্ড কমপক্ষে ৮ অক্ষর।' };
    const r = _api(_authUrl(), { email: email, password: String(d.password) });
    uid = r && r.localId;
    if (!uid) return { ok: false, message: 'অ্যাকাউন্ট বানানো গেল না।' };
  }
  _fsCommit([{ set: 'admins/' + uid, data: { email: email, name: String(d.name || email).slice(0, 60), addedAt: new Date() } }]);
  return { ok: true, uid: uid };
}

// ═══════════════ grading ═══════════════
function _examPack(examId) {
  const ex = _fsGet('exams/' + examId); if (!ex) return null;
  const q = (_fsGet('examQ/' + examId) || {}).q || [];
  const key = _fsGet('examKey/' + examId) || { k: [] };
  const marks = ex.partsOn && (ex.parts || []).length ? ((_fsGet('marks/' + examId) || {}).m || {}) : {};
  return { ex: ex, q: q, key: key, marks: marks };
}
// written / viva / bonus marks: exams.parts = [{t, full, pass}], marks/<exam>.m[uid] = {p1: 12, p2: 5}
// they count only when the admin has switched them on (partsOn), and never for practice attempts
function _partsOf(ex) { return ex.partsOn ? (ex.parts || []) : []; }
function _partsFull(ex) { return _partsOf(ex).reduce((t, p) => t + Number(p.full || 0), 0); }
function _grade(pack, a) {
  const ex = pack.ex, pos = Number(ex.posMark || 1), neg = Number(ex.negMark || 0), ans = a.answers || {};
  const secTitle = {}; (ex.sections || []).forEach(s => { secTitle[s.n] = s.title; });
  const secs = {}; let correct = 0, wrong = 0, blank = 0;
  pack.q.forEach((qq, i) => {
    const s = qq.s || 1; secs[s] = secs[s] || { n: s, title: secTitle[s] || '', correct: 0, wrong: 0, blank: 0, score: 0 };
    const v = ans[qq.id], k = pack.key.k[i];
    if (v === undefined || v === null || v === '') { blank++; secs[s].blank++; }
    else if (Number(v) === Number(k)) { correct++; secs[s].correct++; secs[s].score += pos; }
    else { wrong++; secs[s].wrong++; secs[s].score -= neg; }
  });
  const mcq = Math.round((correct * pos - wrong * neg) * 100) / 100, mcqFull = pack.q.length * pos;
  const mine = (pack.marks || {})[a.uid] || {};
  const parts = (a.practice ? [] : _partsOf(ex)).map((p, i) => {
    const v = mine['p' + (i + 1)], got = v === undefined || v === null || v === '' ? null : Number(v);
    return { t: p.t, full: Number(p.full || 0), score: got, pass: Number(p.pass || 0) ? Number(got || 0) >= Number(p.pass) : null };
  });
  const score = Math.round((mcq + parts.reduce((t, p) => t + Number(p.score || 0), 0)) * 100) / 100;
  const full = mcqFull + parts.reduce((t, p) => t + p.full, 0);
  const passPct = Number(ex.passPct || 0);
  const dur = a.startedAt && a.submittedAt && a.source !== 'form' ? Math.round((a.submittedAt - a.startedAt) / 6000) / 10 : null;
  const need = {}; (ex.sections || []).forEach(s => { need[s.n] = Number(s.pass || 0); });
  Object.keys(secs).forEach(k => { secs[k].pass = need[k] ? secs[k].score >= need[k] : null; });
  const marks = Object.keys(secs).map(k => secs[k].pass).concat(parts.map(p => p.pass)).filter(v => v !== null);
  const passed = passPct || marks.length ? (!passPct || (full > 0 && score / full * 100 >= passPct)) && marks.every(Boolean) : null;
  return {
    examId: a.examId, uid: a.uid, name: a.name || '', district: a.district || '', phone: a.phone || '',
    score: score, correct: correct, wrong: wrong, blank: blank, total: pack.q.length, fullMarks: full, mcq: mcq, mcqFull: mcqFull, parts: parts,
    pct: full ? Math.round(score / full * 1000) / 10 : 0, passPct: passPct, pass: passed,
    secs: Object.keys(secs).sort((x, y) => x - y).map(k => { const s = secs[k]; s.score = Math.round(s.score * 100) / 100; return s; }),
    practice: !!a.practice, guest: !!a.guest, source: a.source || 'web',
    startedAt: a.startedAt ? new Date(a.startedAt) : null, submittedAt: a.submittedAt ? new Date(a.submittedAt) : null,
    durMin: dur, gradedAt: new Date()
  };
}
// grade every submitted-but-ungraded attempt of one exam (or all exams when examId is empty)
function _gradeExam(examId, all) {
  const filters = all ? [['examId', '==', examId], ['status', '==', 'submitted']] : [['status', '==', 'submitted'], ['graded', '==', false]];
  if (!all && examId) filters.push(['examId', '==', examId]);
  // 300 at a time, so exams with more than 500 submissions are graded completely
  const packs = {}, touched = {}; let after = '', total = 0;
  for (;;) {
    const list = _fsQuery('attempts', filters, null, 300, after);
    if (list.length) { _gradeChunk(list, packs, touched); total += list.length; after = list[list.length - 1]._id; }
    if (list.length < 300) break;
  }
  if (total) _fsCommit(Object.keys(touched).map(id => ({ set: 'exams/' + id, merge: true, data: { gradedAt: new Date() } })));
  return total;
}
function _gradeChunk(list, packs, touched) {
  const writes = [];
  list.forEach(a => {
    if (!(a.examId in packs)) packs[a.examId] = _examPack(a.examId);
    const p = packs[a.examId]; if (!p) return;
    const aid = a.examId + '_' + a.uid;
    const g = _grade(p, a), ph = a.guest ? _cleanPhone(a.phone) : '';
    writes.push({ set: 'results/' + aid, data: g });
    if (ph) writes.push({ set: 'guests/' + ph, merge: true, data: { phone: ph, name: g.name, district: g.district, lastExam: p.ex.name || '', lastScore: g.score, lastAt: g.submittedAt || new Date() } });
    writes.push({ set: 'attempts/' + aid, data: { graded: true }, merge: true });
    touched[a.examId] = 1;
  });
  _fsCommit(writes);
}
// marks for a repeat try with the same number: calculated and returned, never stored
function _gradeOnce(uid, d) {
  const examId = String(d.examId || ''), phone = _cleanPhone(d.phone);
  if (!/^[\w-]+$/.test(examId)) return { ok: false, message: 'পরীক্ষা নেই' };
  const ex = _fsGet('exams/' + examId);
  if (!ex || ex.status !== 'published' || !ex.on || Date.now() < ex.start) return { ok: false, message: 'পরীক্ষাটা এখন চালু নেই।' };
  const own = _fsGet('attempts/' + examId + '_' + uid);
  if (!(own && own.status === 'submitted') && !(phone && _fsGet('taken/' + examId + '_' + phone))) return { ok: false, message: 'এই নম্বরে আগে পরীক্ষা দেওয়া হয়নি।' };
  // while the exam is live, unlimited tries would let someone work out the answer key
  const c = CacheService.getScriptCache(), k = 'go_' + examId + '_' + uid, n = Number(c.get(k) || 0) + 1, max = Date.now() <= ex.end ? 3 : 30;
  if (n > max) return { ok: false, message: 'অনেকবার দেওয়া হয়েছে। পরীক্ষা শেষ হলে আবার দিও।' };
  c.put(k, String(n), 21600);
  const g = _grade(_examPack(examId), { examId: examId, uid: uid, answers: d.answers || {}, practice: true });
  return { ok: true, result: { score: g.score, correct: g.correct, wrong: g.wrong, blank: g.blank, fullMarks: g.fullMarks, pass: g.pass, secs: g.secs } };
}
// admin cancels one submission (someone else used the number): the number is free again
function _dropAttempt(examId, uid) {
  if (!examId || !uid) return { ok: false, message: 'তথ্য কম আছে।' };
  const id = examId + '_' + uid, a = _fsGet('attempts/' + id) || _fsGet('results/' + id);
  if (!a) return { ok: false, message: 'জমা পাওয়া যায়নি।' };
  const w = [{ del: 'attempts/' + id }, { del: 'results/' + id }];
  if (a.phone) {
    w.push({ del: 'portal/' + examId + '_' + a.phone });
    const t = _fsGet('taken/' + examId + '_' + a.phone); if (t && t.uid === uid) w.push({ del: 'taken/' + examId + '_' + a.phone });
  }
  _fsCommit(w);
  _maybeRank(examId, true);
  return { ok: true };
}
// close attempts whose time is over (student left the page, phone died …)
function _closeExpired(exam) {
  const exams = exam ? [exam] : _recentExams();
  let n = 0;
  exams.forEach(ex => {
    const id = ex._id, cutoff = new Date(Date.now() - (Number(ex.minutes) + 2) * 60000);
    const list = _fsQuery('attempts', [['examId', '==', id], ['status', '==', 'active'], ['startedAt', '<=', cutoff]], null, 500);
    const writes = [];
    list.forEach(a => {
      const dl = a.startedAt + (Number(ex.minutes) + Number(a.extraMin || 0)) * 60000;
      if (Date.now() < dl + 2 * 60000) return;
      writes.push({ set: 'attempts/' + a._id, merge: true, data: { status: 'submitted', submittedAt: new Date(dl), reason: 'expired' } });
    });
    _fsCommit(writes); n += writes.length;
  });
  return n;
}
function _recentExams() {   // published exams that started and ended less than 3 days ago
  const from = new Date(Date.now() - 3 * 86400000);
  return _fsQuery('exams', [['status', '==', 'published'], ['end', '>=', from]]).filter(ex => ex.start <= Date.now());
}

// ═══════════════ ranking ═══════════════
function _rankList(results) {
  const first = {};
  results.forEach(r => {
    if (r.practice) return;
    const k = r.phone || r.uid, f = first[k];
    if (!f || (r.submittedAt || 0) < (f.submittedAt || 0)) first[k] = r;
  });
  const list = Object.keys(first).map(k => first[k]);
  list.sort((a, b) => (a.pass === false) - (b.pass === false) || b.score - a.score || ((a.durMin == null ? 1e9 : a.durMin) - (b.durMin == null ? 1e9 : b.durMin)) || (a.submittedAt || 0) - (b.submittedAt || 0));
  return list;
}
function _rankDue(ex) {
  if (ex.rankMode === 'never') return false;
  if (ex.rankPub === '1') return true;
  if (ex.rankPub === '0') return Date.now() > ex.end;       // prepare silently after the end
  return Date.now() > ex.end - 5 * 60000;                   // auto: be ready at the end
}
// write ranks/<exam> and portal/<exam>_<phone>; rules decide when people can read them
// (also writes the exam's stats). Skips when nothing was graded since the last run.
function _maybeRank(examOrId, force) {
  const ex = typeof examOrId === 'string' ? _fsGet('exams/' + examOrId) : examOrId; if (!ex) return;
  const examId = ex._id;
  if (!force) {
    if (!ex.gradedAt || (ex.rankAt && ex.rankAt >= ex.gradedAt)) return;     // nothing new
    if (Date.now() < ex.end && ex.rankAt && Date.now() - ex.rankAt < 10 * 60000) return;   // live ranking: every 10 min at most
    if (!_rankDue(ex)) {     // ranking not due yet: still keep the admin's counts fresh (guests included)
      const at = (ex.stats || {}).at || 0;
      if (at >= ex.gradedAt || Date.now() - at < 5 * 60000) return;
      const all = _fsQuery('results', [['examId', '==', examId]]), L = _rankList(all);
      _fsCommit([{ set: 'exams/' + examId, merge: true, data: { stats: { attempts: all.length, ranked: L.length, avg: L.length ? Math.round(L.reduce((t, r) => t + r.score, 0) / L.length * 100) / 100 : 0, at: new Date() } } }]);
      return;
    }
  }
  const res = _fsQuery('results', [['examId', '==', examId]]);
  const list = _rankList(res), N = list.length, writes = [];
  const avg = N ? list.reduce((s, r) => s + r.score, 0) / N : 0;
  const rankOf = {}, passedN = list.filter(r => r.pass !== false).length;
  list.forEach((r, i) => {
    const lower = list.filter(z => z.score < r.score).length;
    const ok = r.pass !== false;
    rankOf[r.phone || r.uid] = { rank: ok ? i + 1 : null, outOf: ok ? passedN : null, percentile: ok ? Math.round(lower / N * 1000) / 10 : null };
  });
  writes.push({ set: 'ranks/' + examId, data: { examId: examId, fullMarks: Number(ex.fullMarks || 0) + _partsFull(ex), at: new Date(),
    list: list.map((r, i) => ({ r: r.pass === false ? '' : i + 1, n: r.name, d: r.district, s: r.score, p: String(r.phone || '').slice(-3) })) } });
  const seen = {};
  res.forEach(r => {
    if (!r.phone || seen[r.phone]) return;
    const best = rankOf[r.phone];
    const mine = best ? list.filter(z => z.phone === r.phone)[0] : r;
    seen[r.phone] = 1;
    writes.push({ set: 'portal/' + examId + '_' + r.phone, data: {
      examId: examId, name: mine.name, district: mine.district, phone: mine.phone, score: mine.score, correct: mine.correct, wrong: mine.wrong, blank: mine.blank,
      fullMarks: mine.fullMarks, mcq: mine.mcq == null ? null : mine.mcq, mcqFull: mine.mcqFull || 0, parts: mine.parts || [], secs: mine.secs || [], pass: mine.pass, passPct: mine.passPct || 0, practice: !best,
      rank: best ? best.rank : null, outOf: best ? best.outOf : null, percentile: best ? best.percentile : null } });
  });
  writes.push({ set: 'exams/' + examId, merge: true, data: { rankAt: new Date(), stats: { attempts: res.length, ranked: N, avg: Math.round(avg * 100) / 100, at: new Date() } } });
  _fsCommit(writes);
  if (Date.now() > ex.end) _backup(ex, list, res);
}
function _regrade(examId) {
  const n = _gradeExam(examId, true);
  // exams sat before v1.3: remember which submission was the first for each number
  const have = {}; _fsQuery('taken', [['examId', '==', examId]]).forEach(t => { have[t.phone] = 1; });
  _fsCommit(_rankList(_fsQuery('results', [['examId', '==', examId]])).filter(r => r.phone && !have[r.phone])
    .map(r => ({ set: 'taken/' + examId + '_' + r.phone, data: { examId: examId, phone: r.phone, uid: r.uid, at: new Date() } })));
  _maybeRank(examId, true);
  return { ok: true, message: n + ' জনের নম্বর আবার হিসাব হয়েছে।' };
}
// a copy of the result in this spreadsheet (one tab per exam)
function _backup(ex, ranked, all) {
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(); if (!ss) return;
    const name = String(ex.name || ex._id).replace(/[\[\]*?:\/\\]/g, ' ').slice(0, 90);
    const secNames = (ex.sections || []).length > 1 ? ex.sections.map(s => s.title || ('অংশ ' + s.n)) : [];
    const parts = _partsOf(ex);
    const head = ['মেধাক্রম', 'নাম', 'জেলা', 'মোবাইল', 'নম্বর', 'সঠিক', 'ভুল', 'বাদ', 'সময় (মি.)', 'উৎস'].concat(secNames).concat(parts.length ? ['MCQ'].concat(parts.map(p => p.t)) : []).concat(['ধরন']);
    const rows = [];
    const rankedIds = {}; ranked.forEach((r, i) => { rankedIds[r.uid] = i + 1; });
    all.slice().sort((a, b) => (rankedIds[a.uid] || 1e9) - (rankedIds[b.uid] || 1e9) || b.score - a.score).forEach(r => {
      rows.push([r.pass === false ? '' : rankedIds[r.uid] || '', r.name, r.district, "'" + r.phone, r.score, r.correct, r.wrong, r.blank, r.durMin == null ? '' : r.durMin, r.source]
        .concat(secNames.map((_, i) => (r.secs && r.secs[i]) ? r.secs[i].score : ''))
        .concat(parts.length ? [r.mcq == null ? r.score : r.mcq].concat(parts.map((_, i) => r.parts && r.parts[i] && r.parts[i].score != null ? r.parts[i].score : '')) : [])
        .concat([r.practice ? 'অনুশীলন' : rankedIds[r.uid] ? 'মেধাতালিকায়' : 'দ্বিতীয়বার']));
    });
    const put = (book, tab) => {
    const sh = book.getSheetByName(tab) || book.insertSheet(tab);
    sh.clear();
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold').setBackground('#0f1f3d').setFontColor('#ffffff');
    if (rows.length) sh.getRange(2, 1, rows.length, head.length).setValues(rows);
    sh.setFrozenRows(1);
    };
    put(ss, name);
    const priv = _fsGet('examPriv/' + ex._id);            // the exam's own sheet gets the result too
    if (priv && priv.sheetId) {
      const own = SpreadsheetApp.openById(priv.sheetId);
      put(own, 'রেজাল্ট');
      _classicPages(own, ex, ranked);
    }
  } catch (e) { console.error('backup', e); }
}

// ═══════════════ scheduled job (every 5 minutes; submits also trigger grading right away) ═══════════════
function hubJob() {
  _job();
  try { _setupPending(); } catch (e) { console.error('setup job', e); }
}
function _job() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) return;
  try {
    const p = PropertiesService.getScriptProperties();
    const recent = _recentExams();
    if (!recent.length) { p.setProperty('LAST_JOB', String(Date.now())); return; }
    recent.forEach(ex => _closeExpired(ex));
    if (recent.some(ex => ex.hasForm)) { _openForms(recent); _importForms(recent); _exportToForms(recent); }
    _gradeExam('');
    _recentExams().forEach(ex => _maybeRank(ex, false));   // fresh copies (gradedAt may have changed)
    p.setProperty('LAST_JOB', String(Date.now()));
  } catch (e) { console.error('hubJob', e); }
  finally { lock.releaseLock(); }
}

// ═══════════════ optional Google Form ═══════════════
function _createForm(examId) {
  const pack = _examPack(examId);
  if (!pack) return { ok: false, message: 'পরীক্ষা পাওয়া যায়নি।' };
  const priv = _fsGet('examPriv/' + examId) || {};
  let form;
  if (priv.formId) {
    form = FormApp.openById(priv.formId);
    if (form.getResponses().length) return { ok: false, message: 'ফর্মে জমা এসে গেছে — এখন প্রশ্ন বদলালে আগের জমাগুলো মেলানো যাবে না।' };
    form.getItems().forEach(it => form.deleteItem(it));
  } else form = FormApp.create(pack.ex.name);
  const ex = pack.ex;
  // not a Google "quiz": the Hub grades, so the form never holds or shows the correct answers
  form.setTitle(ex.name).setDescription(ex.desc || '').setIsQuiz(false).setCollectEmail(false).setProgressBar(true)
    .setConfirmationMessage('জমা হয়েছে। মেধাতালিকা প্রকাশ হলে DreamRise সাইটে ফোন নম্বর দিয়ে রেজাল্ট দেখতে পারবে।');
  try { form.setShowLinkToRespondAgain(false); } catch (e) {}
  const nameIt = form.addTextItem().setTitle('নাম').setRequired(true);
  const distIt = form.addTextItem().setTitle('জেলা').setRequired(true);
  const phoneIt = form.addTextItem().setTitle('মোবাইল নম্বর (WhatsApp)').setRequired(true)
    .setValidation(FormApp.createTextValidation().requireTextMatchesPattern('^(\\+?88)?01[3-9][0-9]{8}$').setHelpText('যেমন 01712345678').build());
  const secTitle = {}; (ex.sections || []).forEach(s => { secTitle[s.n] = s.title; });
  const qIds = [], multi = (ex.sections || []).length > 1;
  let last = null;
  pack.q.forEach((q, i) => {
    if (multi && q.s !== last) { form.addPageBreakItem().setTitle(secTitle[q.s] || ('অংশ ' + q.s)); last = q.s; }
    if (q.img) {
      try {
        const m = String(q.img).match(/drive\.google\.com\/(?:file\/d\/|open\?id=|uc\?id=)([\w-]{20,})/);
        const blob = m ? DriveApp.getFileById(m[1]).getBlob() : UrlFetchApp.fetch(q.img).getBlob();
        form.addImageItem().setImage(blob).setTitle(' ');
      } catch (e) { console.warn('image', e); }
    }
    const it = form.addMultipleChoiceItem();
    it.setTitle((i + 1) + '. ' + (q.t || ('প্রশ্ন ' + (i + 1)))).setChoices(q.o.map((o, j) => it.createChoice(o || ('অপশন ' + (j + 1)))));
    qIds.push({ item: it.getId(), id: q.id, opts: q.o });
  });
  const exIds = (ex.extras || []).map(x => {
    let it;
    if (x.type === 'para') it = form.addParagraphTextItem();
    else if (x.type === 'mc' && x.opts.length) { it = form.addMultipleChoiceItem(); it.setChoiceValues(x.opts); }
    else if (x.type === 'check' && x.opts.length) { it = form.addCheckboxItem(); it.setChoiceValues(x.opts); }
    else if (x.type === 'scale') { it = form.addScaleItem().setBounds(1, 5); }
    else it = form.addTextItem();
    it.setTitle(x.t).setRequired(!!x.req);
    return { item: it.getId(), id: x.id };
  });
  _gateForm(form, ex);
  const out = { formId: form.getId(), formUrl: form.getPublishedUrl(), editUrl: form.getEditUrl(),
    map: { name: nameIt.getId(), district: distIt.getId(), phone: phoneIt.getId(), q: qIds, extras: exIds }, builtAt: new Date() };
  _fsCommit([{ set: 'examPriv/' + examId, data: out, merge: true }, { set: 'exams/' + examId, merge: true, data: { hasForm: true, formOpen: ex.start <= Date.now() } }]);
  return { ok: true, formUrl: out.formUrl };
}
// the form stays closed until the exam starts; a one-time trigger opens it (hubJob is the fallback)
function _gateForm(form, ex) {
  try { if (form.setPublished) form.setPublished(true); } catch (e) { console.warn('publish', e); }
  if (ex.start <= Date.now()) { form.setAcceptingResponses(true); return; }
  form.setAcceptingResponses(false);
  try { form.setCustomClosedFormMessage('পরীক্ষা এখনো শুরু হয়নি। শুরু হবে: ' + Utilities.formatDate(new Date(ex.start), 'Asia/Dhaka', 'dd/MM/yyyy hh:mm a')); } catch (e) {}
  try {
    if (ScriptApp.getProjectTriggers().length < 18) ScriptApp.newTrigger('hubFormOpen').timeBased().at(new Date(ex.start + 5000)).create();
  } catch (e) { console.warn('trigger', e); }
}
function hubFormOpen(e) {
  if (e && e.triggerUid) ScriptApp.getProjectTriggers().filter(t => t.getUniqueId() === e.triggerUid).forEach(t => ScriptApp.deleteTrigger(t));
  _openForms(_recentExams());
}
function _openForms(list) {
  list.filter(ex => ex.hasForm && ex.formOpen === false && ex.start <= Date.now()).forEach(ex => {
    try {
      const priv = _fsGet('examPriv/' + ex._id); if (!priv || !priv.formId) return;
      FormApp.openById(priv.formId).setAcceptingResponses(true);
      _fsCommit([{ set: 'exams/' + ex._id, merge: true, data: { formOpen: true } }]);
    } catch (e) { console.error('open form', ex._id, e); }
  });
}
// question sheet + question bank + Google Form for one exam
// (exams.setup: want → run → ok | error; the panel shows it, hubJob picks up what the browser's call missed)
function _runSetup(examId, all) {
  const claim = _withLock(() => {
    const ex = _fsGet('exams/' + examId); if (!ex) return { ok: false, message: 'পরীক্ষা পাওয়া যায়নি।' };
    if (ex.setup === 'run' && Date.now() - (ex.setupAt || 0) < 8 * 60000) return { ok: false, message: 'এখনই বানানো হচ্ছে, ১–২ মিনিট পরে দেখুন।' };
    _fsCommit([{ set: 'exams/' + examId, merge: true, data: { setup: 'run', setupAt: new Date(), setupTry: Number(ex.setupTry || 0) + 1 } }]);
    return { ok: true, ex: ex };
  });
  if (!claim.ok) return claim;
  let r;
  try { r = _setupExam(examId, all || claim.ex.mkSheet !== false, all || claim.ex.mkForm !== false); }
  catch (e) { console.error('setup', examId, e); r = { ok: false, message: String(e && e.message || e).slice(0, 200) }; }
  if (r.ok) { try { _shareAll(examId); } catch (e) { console.error('share', examId, e); } }
  if (!r.ok && /permission|authoriz|অনুমতি/i.test(r.message || '')) r.message = 'Hub-এর Google অনুমতি বাকি। Hub Sheet-এর মেনু থেকে "সংযোগ পরীক্ষা" চেপে Allow দিন।';
  _fsCommit([{ set: 'exams/' + examId, merge: true, data: { setup: r.ok ? 'ok' : 'error', setupAt: new Date() } }, { set: 'examPriv/' + examId, merge: true, data: { setupMsg: r.ok ? '' : String(r.message || '') } }]);
  return r;
}
// ── access for admins who are not the owner of the Hub ──
// examPriv.share = { "someone@gmail.com": 'want' | 'ok' | error text }; only that exam's own sheet and form, never the Hub sheet
function _cleanMail(m) { m = String(m || '').trim().toLowerCase(); return /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m) && m.indexOf('@' + STUDENT_DOMAIN) < 0 ? m : ''; }
function _ownerMail() { try { const o = SpreadsheetApp.getActiveSpreadsheet().getOwner(); return o ? String(o.getEmail()).toLowerCase() : ''; } catch (e) { return ''; } }
function _shareInfo(uid) {
  const a = _fsGet('admins/' + uid) || {}, owner = _ownerMail();
  if (!a.shareMail && owner && String(a.email || '').toLowerCase() === owner) { _fsCommit([{ set: 'admins/' + uid, merge: true, data: { shareMail: 'owner' } }]); a.shareMail = 'owner'; }
  return { ok: true, mail: a.shareMail || '' };
}
function _setMail(uid, mail) {
  const m = mail === 'owner' ? 'owner' : _cleanMail(mail); if (!m) return { ok: false, message: 'Gmail ঠিক নেই।' };
  _fsCommit([{ set: 'admins/' + uid, merge: true, data: { shareMail: m } }]);
  return { ok: true };
}
function _give(priv, mail) {
  if (mail === _ownerMail()) return 'ok';
  try {
    if (priv.sheetId) SpreadsheetApp.openById(priv.sheetId).addEditor(mail);
    if (priv.formId) FormApp.openById(priv.formId).addEditor(mail);
    return 'ok';
  } catch (e) { console.error('share', mail, e); return 'access দেওয়া গেল না। এটা Google অ্যাকাউন্টের ইমেইল (Gmail) কিনা দেখুন।'; }
}
function _shareAll(examId) {
  const priv = _fsGet('examPriv/' + examId) || {}, s = priv.share || {}, L = Object.keys(s); if (!L.length) return;
  L.forEach(m => { s[m] = _cleanMail(m) ? _give(priv, m) : 'ইমেইল ঠিক নেই।'; });
  _fsCommit([{ set: 'examPriv/' + examId, merge: true, data: { share: s } }]);
}
function _share(examId, mail) {
  const m = _cleanMail(mail); if (!m) return { ok: false, message: 'Gmail ঠিক নেই।' };
  if (!_fsGet('exams/' + examId)) return { ok: false, message: 'পরীক্ষা পাওয়া যায়নি।' };
  const priv = _fsGet('examPriv/' + examId) || {}, s = priv.share || {};
  s[m] = priv.sheetId || priv.formId ? _give(priv, m) : 'want';        // nothing built yet: given when it is
  _fsCommit([{ set: 'examPriv/' + examId, merge: true, data: { share: s } }]);
  return s[m] === 'ok' || s[m] === 'want' ? { ok: true, waiting: s[m] === 'want' } : { ok: false, message: s[m] };
}
function _unshare(examId, mail) {
  const m = _cleanMail(mail), priv = _fsGet('examPriv/' + examId) || {}, s = priv.share || {};
  if (!m || !(m in s)) return { ok: false, message: 'এই ইমেইল তালিকায় নেই।' };
  if (s[m] === 'ok' && m !== _ownerMail()) {
    if (priv.sheetId) SpreadsheetApp.openById(priv.sheetId).removeEditor(m);
    if (priv.formId) FormApp.openById(priv.formId).removeEditor(m);
  }
  delete s[m];
  _fsCommit([{ set: 'examPriv/' + examId, merge: true, data: { share: s } }]);
  return { ok: true };
}
function _setupPending() {
  const now = Date.now(), wait = { want: 2, run: 10, error: 15 };
  const L = _fsQuery('exams', [['setup', 'in', ['want', 'run', 'error']]]).filter(ex => ex.status === 'published' && Number(ex.setupTry || 0) < 3 && now - (ex.setupAt || 0) > wait[ex.setup] * 60000);
  if (L.length) _runSetup(L[0]._id, false);          // one per run: it can take a minute or two
}
function _setupExam(examId, wantSheet, wantForm) {
  const pack = _examPack(examId);
  if (!pack) return { ok: false, message: 'পরীক্ষা পাওয়া যায়নি।' };
  const priv = _fsGet('examPriv/' + examId) || {}, title = {};
  (pack.ex.sections || []).forEach(s => { title[s.n] = s.title; });
  const rows = pack.q.map((q, i) => [i + 1, q.t || '', q.o[0] || '', q.o[1] || '', q.o[2] || '', q.o[3] || '', ['A', 'B', 'C', 'D'][pack.key.k[i]] || '', (pack.key.x || [])[i] || '', title[q.s] || '', q.s || 1, '', q.img || '']);
  let ss = null;
  if (wantSheet) {
  ss = priv.sheetId ? SpreadsheetApp.openById(priv.sheetId) : SpreadsheetApp.create('DreamRise — ' + pack.ex.name);
  const sh = ss.getSheetByName('Answer Setup') || ss.insertSheet('Answer Setup', 0);
  const head = ['Q.No', 'Question', 'Option A', 'Option B', 'Option C', 'Option D', 'Correct', 'Explanation', 'Subject', 'Section', '', 'Image'];
  sh.clear(); sh.getRange(1, 1, rows.length + 1, head.length).setNumberFormat('@').setValues([head].concat(rows)); sh.setFrozenRows(1);
  _fsCommit([{ set: 'examPriv/' + examId, merge: true, data: { sheetId: ss.getId(), sheetUrl: ss.getUrl() } }]);
  const hubSs = SpreadsheetApp.getActiveSpreadsheet(), bank = hubSs.getSheetByName('প্রশ্ন ব্যাংক') || hubSs.insertSheet('প্রশ্ন ব্যাংক');
  const lock = LockService.getDocumentLock() || LockService.getScriptLock(); lock.waitLock(20000);
  try {
    const bh = ['ExamId', 'পরীক্ষা', 'সাবজেক্ট', 'Q.No', 'Question', 'A', 'B', 'C', 'D', 'Correct', 'Explanation', 'Image'];
    const old = bank.getLastRow() > 1 ? bank.getRange(2, 1, bank.getLastRow() - 1, bh.length).getValues().filter(r => r[0] !== examId) : [];
    const all = [bh].concat(old, rows.map(r => [examId, pack.ex.name, r[8], r[0]].concat(r.slice(1, 8), [r[11]])));
    bank.clear(); bank.getRange(1, 1, all.length, bh.length).setNumberFormat('@').setValues(all); bank.setFrozenRows(1);
  } finally { lock.releaseLock(); }
  }
  if (!wantForm) return { ok: true, sheetUrl: ss ? ss.getUrl() : '' };
  const res = _createForm(examId), p2 = _fsGet('examPriv/' + examId) || {};
  if (ss && p2.formId && !p2.linked) {
    FormApp.openById(p2.formId).setDestination(FormApp.DestinationType.SPREADSHEET, ss.getId());
    _fsCommit([{ set: 'examPriv/' + examId, merge: true, data: { linked: true } }]);
  }
  return res.ok || p2.formId ? { ok: true, sheetUrl: ss ? ss.getUrl() : '', formUrl: p2.formUrl } : res;
}

// form responses → attempts (graded by the normal pipeline)
function _importForms(recent) {
  (recent || _recentExams()).filter(ex => ex.hasForm).forEach(ex => {
    try {
      const priv = _fsGet('examPriv/' + ex._id); if (!priv || !priv.formId) return;
      const props = PropertiesService.getScriptProperties(), pk = 'FORM_' + ex._id;
      const since = Number(props.getProperty(pk) || 0);
      const form = FormApp.openById(priv.formId);
      const resps = form.getResponses(new Date(since + 1));
      if (!resps.length) return;
      const writes = [], first = {}; let newest = since;
      _fsQuery('taken', [['examId', '==', ex._id]]).forEach(t => { first[t.phone] = t.uid; });
      const ours = {}; _fsQuery('formOut', [['examId', '==', ex._id]]).forEach(o => { ours[o.respId] = 1; });
      resps.forEach(r => {
        const t = r.getTimestamp().getTime(); newest = Math.max(newest, t);
        if (ours[r.getId()]) return;                                  // sent from the app by _exportToForms
        const by = {}; r.getItemResponses().forEach(ir => { by[ir.getItem().getId()] = ir.getResponse(); });
        const answers = {};
        priv.map.q.forEach(q => { const v = by[q.item]; if (v !== undefined && v !== '') { const j = q.opts.indexOf(String(v)); if (j >= 0) answers[q.id] = j; } });
        const extras = {}; (priv.map.extras || []).forEach(x => { if (by[x.item] !== undefined) extras[x.id] = by[x.item]; });
        const uid = 'f' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, r.getId())).replace(/[^A-Za-z0-9]/g, '').slice(0, 20);
        const ph = _cleanPhone(by[priv.map.phone]);
        if (ph && first[ph] && first[ph] !== uid) return;            // same number again: only the first one is kept
        if (ph && !first[ph]) { first[ph] = uid; writes.push({ set: 'taken/' + ex._id + '_' + ph, data: { examId: ex._id, phone: ph, uid: uid, at: new Date(t) } }); }
        writes.push({ set: 'attempts/' + ex._id + '_' + uid, data: {
          examId: ex._id, uid: uid, name: String(by[priv.map.name] || '').slice(0, 60), district: String(by[priv.map.district] || '').slice(0, 40),
          phone: _cleanPhone(by[priv.map.phone]) || String(by[priv.map.phone] || ''), startedAt: new Date(t), submittedAt: new Date(t),
          status: 'submitted', answers: answers, extras: extras, tabWarnings: 0, extraMin: 0, practice: t > ex.end, guest: true,
          source: 'form', graded: false } });
      });
      _fsCommit(writes);
      props.setProperty(pk, String(newest));
    } catch (e) { console.error('form import', ex._id, e); }
  });
}

// app / website submissions → the exam's Google Form, so that Responses holds everyone
function _exportToForms(recent) {
  const began = Date.now();
  (recent || _recentExams()).filter(ex => ex.hasForm).forEach(ex => {
    let form = null, wasOpen = true;
    try {
      const priv = _fsGet('examPriv/' + ex._id); if (!priv || !priv.formId || !priv.map) return;
      const sent = {}; _fsQuery('formOut', [['examId', '==', ex._id]]).forEach(o => { sent[o.uid] = 1; });
      const todo = _fsQuery('results', [['examId', '==', ex._id]]).filter(r => r.source !== 'form' && !r.practice && r.uid && !sent[r.uid]);
      if (!todo.length) return;
      form = FormApp.openById(priv.formId);
      wasOpen = form.isAcceptingResponses(); if (!wasOpen) form.setAcceptingResponses(true);
      const items = {}; form.getItems().forEach(it => { items[it.getId()] = it; });
      const typed = it => {
        const T = FormApp.ItemType, k = it.getType();
        return k === T.TEXT ? it.asTextItem() : k === T.PARAGRAPH_TEXT ? it.asParagraphTextItem() : k === T.MULTIPLE_CHOICE ? it.asMultipleChoiceItem()
          : k === T.CHECKBOX ? it.asCheckboxItem() : k === T.SCALE ? it.asScaleItem() : null;
      };
      for (let n = 0; n < todo.length && Date.now() - began < 3 * 60000; n++) {
        const r = todo[n];
        try {
          const a = _fsGet('attempts/' + ex._id + '_' + r.uid); if (!a) continue;
          const out = form.createResponse();
          const put = (id, value) => {
            if (value === undefined || value === null || value === '' || !items[id]) return;
            try {
              const it = typed(items[id]); if (!it) return;
              const k = items[id].getType();
              if (k === FormApp.ItemType.CHECKBOX) value = [].concat(value);
              else if (k === FormApp.ItemType.SCALE) value = Number(value);
              else value = String(value);
              out.withItemResponse(it.createResponse(value));
            } catch (e) { console.warn('form answer', e); }
          };
          put(priv.map.name, r.name || a.name || '—');
          put(priv.map.district, r.district || a.district || '—');
          put(priv.map.phone, r.phone || a.phone);
          (priv.map.q || []).forEach(q => { const j = (a.answers || {})[q.id]; if (j !== undefined && j !== null && j !== '') put(q.item, q.opts[Number(j)] || ('অপশন ' + (Number(j) + 1))); });
          (priv.map.extras || []).forEach(x => put(x.item, (a.extras || {})[x.id]));
          const done = out.submit();
          _fsCommit([{ set: 'formOut/' + ex._id + '_' + r.uid, data: { examId: ex._id, uid: r.uid, respId: done.getId(), at: new Date() } }]);
        } catch (e) { console.error('form export', ex._id, r.uid, e); }
      }
    } catch (e) { console.error('form export', ex._id, e); }
    finally { if (form && !wasOpen) form.setAcceptingResponses(false); }
  });
}

// ═══════════════ "Ranking Page" and "PDF Report" tabs in the old DreamRise style ═══════════════
const DR_LOGO = 'https://github.com/ibrahimsiddiknasib-glitch/DreamRise/blob/main/Logo_For_Dark.png?raw=true';
function _classicPages(book, ex, list) {
  const parts = _partsOf(ex), secs = ex.sections && ex.sections.length && ex.sections[0].title ? ex.sections : [];
  const full = Number(ex.fullMarks || 0) + _partsFull(ex), N = list.length, passed = list.filter(r => r.pass === true).length;
  const avg = N ? list.reduce((t, r) => t + r.score, 0) / N : 0, high = N ? Math.max.apply(null, list.map(r => r.score)) : 0;
  const passPct = Number(ex.passPct || 0);
  const summary = 'Total Q: ' + (ex.totalQ || 0) + ' | Full Marks: ' + full.toFixed(2) +
    (passPct ? ' | Pass Mark: ' + passPct + '% (' + (full * passPct / 100).toFixed(2) + ')' : '') +
    ' | Examinees: ' + N + ' | Passed: ' + passed + ' | Avg: ' + avg.toFixed(2) + ' | Highest: ' + high.toFixed(2);
  const sec = (r, s) => (r.secs || []).filter(z => z.n === s.n)[0] || { correct: 0, wrong: 0, score: 0 };
  const part = (r, i) => r.parts && r.parts[i] && r.parts[i].score != null ? r.parts[i].score : '';
  const person = (r, i) => [r.pass === false ? '' : i + 1, r.name || '', r.district || '', '********' + String(r.phone || '').slice(-3)];
  const verdict = r => r.pass === true ? 'PASS' : r.pass === false ? 'FAIL' : '';
  const totals = r => [r.correct, r.wrong, parts.length && r.mcq != null ? r.mcq : r.score];

  const h1 = ['Rank', 'Student Name', 'District', 'WhatsApp'];
  secs.forEach(s => h1.push(s.title + '(C)', s.title + '(W)', s.title + '(S)'));
  h1.push('Total C', 'Total W', parts.length ? 'MCQ Score' : 'Score');
  if (parts.length) { parts.forEach(p => h1.push(p.t)); h1.push('Grand Total'); }
  h1.push('Result');
  const rows1 = list.map((r, i) => {
    const row = person(r, i);
    secs.forEach(s => { const z = sec(r, s); row.push(z.correct, z.wrong, z.score); });
    row.push.apply(row, totals(r));
    if (parts.length) { parts.forEach((p, k) => row.push(part(r, k))); row.push(r.score); }
    row.push(verdict(r));
    return { v: row, pass: r.pass, top: i < 3 && r.pass !== false };
  });

  const h2 = ['Rank', 'Student Name', 'District', 'WhatsApp', 'Total C', 'Total W', parts.length ? 'MCQ Score' : 'Score'];
  if (parts.length) h2.push('Grand Total');
  h2.push('Result');
  const rows2 = [];
  list.forEach((r, i) => {
    const row = person(r, i).concat(totals(r));
    if (parts.length) row.push(r.score);
    row.push(verdict(r));
    rows2.push({ v: row, pass: r.pass, top: i < 3 && r.pass !== false });
    const notes = secs.map(s => {
      const z = sec(r, s);
      return s.title + ': ✔' + z.correct + ' ✘' + z.wrong + ' [' + Number(z.score).toFixed(2) + ']' + (Number(s.pass) > 0 ? ' পাস:' + s.pass : '');
    }).concat(parts.map((p, k) => p.t + ': ' + (part(r, k) === '' ? '—' : part(r, k))));
    if (notes.length) rows2.push({ note: '↳ ' + notes.join(' | '), pass: r.pass, top: i < 3 && r.pass !== false });
  });

  _classicTab(book, 'Ranking Page', ex, summary, h1, rows1);
  _classicTab(book, 'PDF Report', ex, summary, h2, rows2);
}
function _classicTab(book, tab, ex, summary, head, rows) {
  const sh = book.getSheetByName(tab) || book.insertSheet(tab), C = head.length;
  sh.getImages().forEach(im => im.remove());
  sh.clear();
  if (sh.getMaxColumns() < C) sh.insertColumnsAfter(sh.getMaxColumns(), C - sh.getMaxColumns());
  const band = (row, text, bg, color, size) => sh.getRange(row, 1, 1, C).merge().setValue(text).setBackground(bg).setFontColor(color)
    .setFontSize(size).setHorizontalAlignment('center').setVerticalAlignment('middle');
  band(1, '', '#0f1f3d', '#ffffff', 22); sh.setRowHeight(1, 72);
  band(2, '- ' + String(ex.name || '').toUpperCase() + ' RESULT -', '#2563eb', '#ffffff', 14).setFontWeight('bold'); sh.setRowHeight(2, 32);
  band(3, summary, '#f1f5f9', '#000000', 10);
  sh.getRange(4, 1, 1, C).setValues([head]).setBackground('#0f172a').setFontColor('#ffffff').setFontWeight('bold').setHorizontalAlignment('center');
  rows.forEach((r, i) => {
    const y = 5 + i, bg = r.pass === false ? '#fee2e2' : r.top ? '#dcfce7' : '#f8fafc';
    const line = sh.getRange(y, 1, 1, C).setBackground(bg);
    if (r.note) { line.merge().setValue(r.note).setFontSize(9).setFontColor('#64748b'); return; }
    line.setValues([r.v]).setFontColor(r.pass === false ? '#b91c1c' : '#111827').setHorizontalAlignment('center').setVerticalAlignment('middle');
    sh.getRange(y, 2).setHorizontalAlignment('left'); sh.getRange(y, 1).setFontWeight('bold');
  });
  const end = 6 + rows.length;
  band(end, 'Result Published: ' + Utilities.formatDate(new Date(), 'Asia/Dhaka', "EEEE, d MMMM yyyy 'at' h:mm a"), '#f1f5f9', '#000000', 11).setFontWeight('bold');
  band(end + 1, 'Developed By DreamRise & Ibrahim', '#fafafa', '#64748b', 9).setFontStyle('italic');
  sh.getRange(1, 1, end + 1, C).setFontFamily('Anek Bangla');
  for (let c = 1; c <= C; c++) sh.setColumnWidth(c, c === 1 ? 55 : c === 2 ? 200 : c === 3 ? 110 : c === 4 ? 110 : 75);
  sh.setHiddenGridlines(true);
  try { sh.insertImage(DR_LOGO, 1, 1, 10, 10).setWidth(190).setHeight(52); } catch (e) { sh.getRange(1, 1).setValue('DreamRise'); }
}
