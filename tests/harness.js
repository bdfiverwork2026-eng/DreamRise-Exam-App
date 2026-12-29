// Test harness: an in-memory Firestore + Firebase Auth, a "rules-lite" checker that mirrors
// firestore.rules for the paths the app writes, a REST facade for the Hub, and an
// Apps Script sandbox that runs the real hub/hub.gs against it.
'use strict';
const fs = require('fs'), vm = require('vm'), crypto = require('crypto');

function makeStore() {
  const S = { docs: new Map(), users: new Map(), now: () => Date.now() + S.skew, skew: 0, log: [] };
  const clone = v => v === undefined ? undefined : JSON.parse(JSON.stringify(v));
  const resolve = (v, now) => {                      // server timestamps & deletes
    if (v && typeof v === 'object' && v.__now) return { __ts: now };
    if (Array.isArray(v)) return v.map(x => resolve(x, now));
    if (v && typeof v === 'object' && !v.__ts) { const o = {}; for (const k in v) o[k] = resolve(v[k], now); return o; }
    return v;
  };
  const tsv = v => v && typeof v === 'object' && '__ts' in v ? v.__ts : v;
  S.ms = tsv;
  S.get = p => clone(S.docs.get(p));
  S.write = (p, data, merge) => {
    const now = S.now(), d = resolve(clone(data), now);
    if (merge && S.docs.has(p)) { const old = S.docs.get(p); for (const k in d) { if (d[k] && d[k].__del) delete old[k]; else old[k] = d[k]; } S.docs.set(p, old); }
    else { for (const k in d) if (d[k] && d[k].__del) delete d[k]; S.docs.set(p, d); }
  };
  S.del = p => S.docs.delete(p);
  S.query = (coll, filters, order, limit) => {
    let out = [];
    for (const [p, d] of S.docs) {
      const parts = p.split('/'); if (parts.length !== 2 || parts[0] !== coll) continue;
      const ok = (filters || []).every(([f, op, v]) => {
        const a = tsv(d[f]), b = tsv(v);
        if (op === '==') return JSON.stringify(a) === JSON.stringify(b);
        if (op === '<=') return a <= b; if (op === '>=') return a >= b; if (op === '<') return a < b; if (op === '>') return a > b;
        if (op === 'array-contains') return Array.isArray(a) && a.indexOf(b) >= 0;
        throw new Error('op ' + op);
      });
      if (ok) out.push(Object.assign(clone(d), { _id: parts[1] }));
    }
    if (order) out.sort((x, y) => (tsv(x[order[0]]) > tsv(y[order[0]]) ? 1 : -1) * (order[1] === 'desc' ? -1 : 1));
    if (limit) out = out.slice(0, limit);
    return out;
  };
  return S;
}

// ── rules-lite: what a browser may do (mirrors firestore.rules) ──
function rules(S) {
  const deny = m => { const e = new Error('permission-denied: ' + m); e.code = 'permission-denied'; throw e; };
  const isAdmin = a => a && S.docs.has('admins/' + a.uid);
  const stu = a => a && !a.anon && S.get('students/' + a.uid);
  const active = a => { const s = stu(a); return s && s.status === 'active'; };
  const exam = id => S.get('exams/' + id) || {};
  const ms = S.ms, now = () => S.now();
  const ended = e => now() > ms(e.end), started = e => now() >= ms(e.start);
  const mayEnter = (a, e) => e.status === 'published' && e.on === true && (e.visibility === 'batch'
    ? active(a) && (stu(a).batches || []).some(b => (e.batches || []).indexOf(b) >= 0) : (active(a) || (a && a.anon)));
  const keyOpen = e => e.keyPub === '1' || (e.keyPub !== '0' && e.keyMode === 'auto' && ended(e));
  const rankOpen = e => e.rankMode !== 'never' && (e.rankPub === '1' || (e.rankPub !== '0' && e.rankMode === 'auto' && ended(e)));
  const R = {};
  R.read = (a, path, list) => {
    const [c, id] = path.split('/'), d = S.get(path);
    switch (c) {
      case 'settings': case 'slugs': return;
      case 'admins': if (a && (a.uid === id || isAdmin(a))) return; break;
      case 'students': if (list ? isAdmin(a) : a && (a.uid === id || isAdmin(a))) return; break;
      case 'batches': case 'notices': if (a) return; break;
      case 'exams': if ((d && d.status === 'published') || isAdmin(a)) return; break;
      case 'examQ': if (isAdmin(a) || (mayEnter(a, exam(id)) && started(exam(id)))) return; break;
      case 'examKey': if (isAdmin(a) || (a && keyOpen(exam(id)) && exam(id).status === 'published')) return; break;
      case 'examPriv': if (isAdmin(a)) return; break;
      case 'attempts': case 'results':
        if (a && (isAdmin(a) || (list ? true : id.split('_')[1] === a.uid))) return; break;
      case 'ranks': if (rankOpen(exam(id))) return; break;
      case 'portal': if (d && (rankOpen(exam(d.examId)) || isAdmin(a))) return; break;
    }
    deny('read ' + path);
  };
  R.write = (a, path, data, kind) => {
    const [c, id] = path.split('/'), old = S.get(path);
    if (['settings', 'batches', 'notices', 'exams', 'slugs', 'examQ', 'examKey', 'examPriv'].indexOf(c) >= 0) { if (isAdmin(a)) return; deny('admin only ' + path); }
    if (c === 'students') {
      if (isAdmin(a) && old) return;
      if (!old && kind === 'set' && a && !a.anon && a.uid === id) {
        const keys = Object.keys(data), allowed = ['phone', 'name', 'district', 'status', 'batches', 'createdAt', 'pinSet'];
        if (keys.every(k => allowed.indexOf(k) >= 0) && data.status === 'pending' && data.batches.length === 0 && data.phone === a.email.split('@')[0]) return;
      }
      deny('students ' + path);
    }
    if (c === 'attempts') {
      if (isAdmin(a) && old) return;
      if (!old && kind === 'set') {
        const e = exam(data.examId), allowed = ['examId', 'uid', 'name', 'district', 'phone', 'startedAt', 'status', 'answers', 'tabWarnings', 'extraMin', 'practice', 'guest', 'source', 'device', 'graded'];
        const bad = Object.keys(data).filter(k => allowed.indexOf(k) < 0);
        if (bad.length) deny('attempt keys ' + bad);
        if (id !== data.examId + '_' + a.uid || data.uid !== a.uid) deny('attempt id');
        if (!mayEnter(a, e) || !started(e)) deny('may not enter');
        if (!(data.startedAt && data.startedAt.__now) || data.status !== 'active' || data.graded !== false || data.extraMin !== 0 || data.tabWarnings !== 0) deny('attempt fields');
        if (data.practice !== ended(e) || data.guest !== !!a.anon) deny('practice/guest');
        if (!a.anon && data.phone !== a.email.split('@')[0]) deny('phone');
        return;
      }
      if (old && kind === 'update' && old.uid === a.uid) {
        const changed = Object.keys(data);
        const e = exam(old.examId);
        if (old.status === 'active') {
          if (now() > ms(old.startedAt) + (Number(e.minutes) + Number(old.extraMin || 0) + 2) * 60000) deny('deadline');
          if (!changed.every(k => ['answers', 'tabWarnings', 'status', 'submittedAt', 'reason'].indexOf(k) >= 0)) deny('keys ' + changed);
          if (data.status && data.status !== 'active' && !(data.status === 'submitted' && data.submittedAt && data.submittedAt.__now)) deny('submit');
          return;
        }
        if (old.status === 'submitted' && !old.extras && now() <= ms(old.submittedAt) + 20 * 60000 && changed.every(k => ['extras', 'extrasAt'].indexOf(k) >= 0)) return;
      }
      deny('attempt write ' + path);
    }
    deny('write ' + path);
  };
  return R;
}

// ── REST facade used by the Hub (Firestore v1 + Identity Toolkit + OAuth) ──
function rest(S) {
  const enc = v => {
    if (v === null || v === undefined) return { nullValue: null };
    if (typeof v === 'object' && '__ts' in v) return { timestampValue: new Date(v.__ts).toISOString() };
    if (typeof v === 'boolean') return { booleanValue: v };
    if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    if (typeof v === 'string') return { stringValue: v };
    if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
    const f = {}; for (const k in v) f[k] = enc(v[k]); return { mapValue: { fields: f } };
  };
  const dec = v => {
    if ('stringValue' in v) return v.stringValue; if ('integerValue' in v) return Number(v.integerValue); if ('doubleValue' in v) return v.doubleValue;
    if ('booleanValue' in v) return v.booleanValue; if ('nullValue' in v) return null; if ('timestampValue' in v) return { __ts: Date.parse(v.timestampValue) };
    if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
    const o = {}; const f = v.mapValue.fields || {}; for (const k in f) o[k] = dec(f[k]); return o;
  };
  const OPS = { EQUAL: '==', LESS_THAN_OR_EQUAL: '<=', GREATER_THAN_OR_EQUAL: '>=', LESS_THAN: '<', GREATER_THAN: '>' };
  const docOut = (p, d) => { const f = {}; for (const k in d) f[k] = enc(d[k]); return { name: 'projects/p/databases/(default)/documents/' + p, fields: f }; };
  return function fetch(url, opt) {
    opt = opt || {};
    const body = opt.payload && typeof opt.payload === 'string' ? JSON.parse(opt.payload) : opt.payload;
    const R = (code, obj) => ({ getResponseCode: () => code, getContentText: () => obj === undefined ? '' : JSON.stringify(obj), getBlob: () => ({}) });
    S.log.push(url.replace(/^https:\/\/[^/]+/, '').slice(0, 90));
    if (url.indexOf('oauth2.googleapis.com/token') >= 0) return R(200, { access_token: 'tok' });
    if (url.indexOf('accounts:lookup?key=') >= 0) {
      const uid = String(body.idToken || '').replace(/^tok_/, '');
      return R(200, [...S.users.values()].some(u => u.uid === uid) ? { users: [{ localId: uid }] } : {});
    }
    if (/\/accounts:lookup$/.test(url)) return R(200, { users: body.email.map(e => S.users.get(e.toLowerCase())).filter(Boolean).map(u => ({ email: u.email, localId: u.uid })) });
    if (/\/accounts:update$/.test(url)) { const u = [...S.users.values()].find(x => x.uid === body.localId); if (!u) return R(400, { error: 'nf' }); u.pass = body.password; return R(200, {}); }
    if (/\/accounts$/.test(url)) {
      const e = body.email.toLowerCase(); if (S.users.has(e)) return R(400, { error: { message: 'EMAIL_EXISTS' } });
      const uid = 'u' + crypto.randomBytes(6).toString('hex'); S.users.set(e, { email: e, pass: body.password, uid }); return R(200, { localId: uid });
    }
    const m = url.match(/documents(.*)$/);
    if (!m) throw new Error('no route ' + url);
    const rest = m[1];
    if (rest === ':runQuery') {
      const q = body.structuredQuery, coll = q.from[0].collectionId;
      const ffs = !q.where ? [] : q.where.fieldFilter ? [q.where.fieldFilter] : q.where.compositeFilter.filters.map(f => f.fieldFilter);
      const list = S.query(coll, ffs.map(f => [f.field.fieldPath, OPS[f.op], dec(f.value)]), q.orderBy ? [q.orderBy[0].field.fieldPath, q.orderBy[0].direction === 'DESCENDING' ? 'desc' : 'asc'] : null, q.limit);
      return R(200, list.map(d => { const id = d._id; delete d._id; return { document: docOut(coll + '/' + id, d) }; }).concat([{ readTime: 'x' }]));
    }
    if (rest === ':commit') {
      body.writes.forEach(w => {
        if (w.delete) { S.del(w.delete.split('/documents/')[1]); return; }
        const p = w.update.name.split('/documents/')[1], data = dec({ mapValue: { fields: w.update.fields } });
        S.write(p, data, !!w.updateMask);
      });
      return R(200, {});
    }
    const p = rest.replace(/^\//, ''), d = S.get(p);
    return d ? R(200, docOut(p, d)) : R(404, { error: 'nf' });
  };
}

// ── Apps Script sandbox for hub.gs ──
function hub(S) {
  const props = {}, cache = {};
  const b = x => Buffer.from(typeof x === 'string' ? Buffer.from(x, 'utf8') : x.map(n => n & 255));
  const RealDate = Date;
  class SDate extends RealDate { constructor(...a) { if (a.length) super(...a); else super(S.now()); } static now() { return S.now(); } }
  SDate.parse = RealDate.parse; SDate.UTC = RealDate.UTC;
  const ctx = {
    console, JSON, Date: SDate, Math, Object, Array, String, Number, Boolean, RegExp, Error, Buffer,
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => Object.assign({}, props), getProperty: k => props[k] || null, setProperty: (k, v) => { props[k] = v; }, setProperties: o => Object.assign(props, o) }) },
    CacheService: { getScriptCache: () => ({ get: k => cache[k] || null, put: (k, v) => { cache[k] = v; }, remove: k => { delete cache[k]; } }) },
    LockService: { getScriptLock: () => ({ tryLock: () => true, releaseLock: () => {} }) },
    Utilities: {
      base64EncodeWebSafe: x => b(x).toString('base64').replace(/\+/g, '-').replace(/\//g, '_'),
      computeRsaSha256Signature: () => [1, 2, 3], computeDigest: (alg, s) => Array.from(crypto.createHash('sha256').update(String(s)).digest()),
      DigestAlgorithm: { SHA_256: 'sha256', MD5: 'md5' }, getUuid: () => crypto.randomUUID()
    },
    UrlFetchApp: { fetch: (u, o) => rest(S)(u, o), fetchAll: reqs => reqs.map(r => rest(S)(r.url, r)) },
    ContentService: { createTextOutput: s => ({ s, setMimeType() { return this; } }), MimeType: { JSON: 'json' } },
    SpreadsheetApp: { getActiveSpreadsheet: () => ctx._ss },
    _ss: null
  };
  // a tiny spreadsheet for backups
  const sheets = {};
  ctx._ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = { name: n, data: [], clear() { this.data = []; }, getRange: (r, c, nr, nc) => ({ setValues: v => { v.forEach((row, i) => { sheets[n].data[r - 1 + i] = row; }); return { setFontWeight() { return this; }, setBackground() { return this; }, setFontColor() { return this; } }; } }), setFrozenRows() {} }) };
  ctx._sheets = sheets;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(__dirname + '/../hub/hub.gs', 'utf8'), ctx);
  Object.assign(props, { SA_EMAIL: 'sa@x', SA_KEY: 'k', PROJECT_ID: 'p', API_KEY: 'api' });
  ctx.call = (action, data, uid) => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify({ action, data, idToken: uid ? 'tok_' + uid : '' }) } }).s);
  return ctx;
}

module.exports = { makeStore, rules, rest, hub };
