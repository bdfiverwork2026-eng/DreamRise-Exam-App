// Shared by ux.test.js and qa.test.js: in-memory backend, a page wired to it, and seed data
// (one admin, one student, three finished exams, one live exam).
'use strict';
const fs = require('fs'), path = require('path');
const { makeStore, rules, hub } = require('./harness');
module.exports = function setup() {
const errors = [];
const S = makeStore(), R = rules(S), H = hub(S), WEB = path.join(__dirname, '../web');

function fsHandler(txt) {
  const { op, args, auth } = JSON.parse(txt);
  const out = v => JSON.stringify({ value: v === undefined ? null : v });
  const err = e => JSON.stringify({ error: e.message, code: e.code || 'unknown' });
  try {
    if (op === 'signIn') { const u = S.users.get(args[0].toLowerCase()); if (!u || u.pass !== args[1]) throw Object.assign(new Error('bad'), { code: 'invalid-credential' }); return out({ uid: u.uid, email: u.email }); }
    if (op === 'anon') { const uid = 'a' + Math.random().toString(36).slice(2, 10); return out({ uid, anon: true }); }
    if (op === 'get') { R.read(auth, args[0]); return out(S.get(args[0]) || null); }
    if (op === 'query') {
      const list = S.query(args[0], args[1], args[2], args[3]);
      list.forEach(d => R.read(auth, args[0] + '/' + d._id, true));
      if (['attempts', 'results'].indexOf(args[0]) >= 0 && !S.docs.has('admins/' + (auth && auth.uid)) && !args[1].some(w => w[0] === 'uid' && w[2] === auth.uid)) throw Object.assign(new Error('list not own'), { code: 'permission-denied' });
      return out(list);
    }
    if (op === 'set') { R.write(auth, args[0], args[1], 'set'); S.write(args[0], args[1], args[2]); return out(true); }
    if (op === 'update') { R.write(auth, args[0], args[1], 'update'); S.write(args[0], args[1], true); return out(true); }
    if (op === 'remove') { R.write(auth, args[0], {}, 'delete'); S.del(args[0]); return out(true); }
    if (op === 'batch') { args[0].forEach(o => R.write(auth, o.path, o.data || {}, o.op === 'delete' ? 'delete' : o.op)); args[0].forEach(o => { if (o.op === 'delete') S.del(o.path); else S.write(o.path, o.data, o.op === 'update' || o.merge); }); return out(true); }
    throw new Error('op ' + op);
  } catch (e) { return err(e); }
}
async function newPage(ctx, dark) {
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.exposeFunction('__fs', fsHandler);
  await page.exposeFunction('__hub', txt => { const r = JSON.parse(txt); return JSON.stringify(H.call(r.action, r.data, r.uid)); });
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.host === 'fonts.googleapis.com' || u.host === 'fonts.gstatic.com') return route.continue();
    if (u.host !== 'app.test') return route.abort();
    let p = u.pathname;
    if (p === '/js/fb.js') return route.fulfill({ body: fs.readFileSync(path.join(__dirname, 'fb-mock.js')), contentType: 'application/javascript' });
    if (p === '/js/config.js') return route.fulfill({ body: 'window.DR_CONFIG={firebase:{apiKey:"test"},hubUrl:"x",studentDomain:"student.dreamrise.app"};', contentType: 'application/javascript' });
    if (p === '/sw.js') return route.fulfill({ status: 404, body: '' });
    let f = path.join(WEB, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
    const ext = path.extname(f);
    route.fulfill({ body: fs.readFileSync(f), contentType: { '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.woff2': 'font/woff2', '.json': 'application/json' }[ext] || 'text/html; charset=utf-8' });
  });
  return page;
}

// ── seed: one student, three finished exams (1st place, failed, 6th place) and one live exam ──
const now = Date.now(), DAY = 864e5, ME = { uid: 'uA', phone: '01712345678', email: '01712345678@student.dreamrise.app' };
S.users.set(ME.email, { email: ME.email, pass: 'drpin-246810', uid: ME.uid });
S.write('students/uA', { phone: ME.phone, name: 'রহিম উদ্দিন', district: 'ঢাকা', status: 'active', batches: ['b1'], pinSet: true });
S.write('batches/b1', { name: 'ঢাবি খ ২০২৭' });
S.write('notices/n1', { text: 'আগামী শুক্রবার মডেল টেস্ট ৪ হবে।', active: true, at: { __ts: now - 3600e3 } });
const Q = n => Array.from({ length: n }, (_, i) => ({ id: 'q' + i, t: (i < n / 2 ? 'বাংলা প্রশ্ন ' : 'English question ') + (i + 1) + ' — কোনটি সঠিক?', o: ['প্রথম উত্তর', 'দ্বিতীয় উত্তর', 'তৃতীয় উত্তর', 'চতুর্থ উত্তর'], s: i < n / 2 ? 1 : 2 }));
function exam(id, name, startD, endD, extra) {
  const q = Q(extra && extra.n || 8);
  S.write('exams/' + id, Object.assign({ name, slug: id, status: 'published', on: true, visibility: 'open', start: { __ts: now + startD }, end: { __ts: now + endD }, minutes: 20, totalQ: q.length,
    posMark: 1, negMark: 0.25, passPct: 40, rankMode: 'auto', keyMode: 'auto', fullMarks: q.length, sections: [{ n: 1, title: 'বাংলা' }, { n: 2, title: 'ইংরেজি' }], stats: { ranked: 40, avg: q.length * .55 } }, extra || {}));
  S.write('slugs/' + id, { examId: id });
  S.write('examQ/' + id, { q });
  S.write('examKey/' + id, { k: q.map(() => 0), x: q.map((_, i) => 'ব্যাখ্যা ' + (i + 1)) });
}
function result(id, c, w, b, pass, rank, ans) {
  const full = c + w + b, score = c - w * .25;
  const secs = [{ n: 1, title: 'বাংলা', correct: Math.ceil(c / 2), wrong: Math.floor(w / 2), blank: Math.floor(b / 2), score: 0 }, { n: 2, title: 'ইংরেজি', correct: Math.floor(c / 2), wrong: Math.ceil(w / 2), blank: Math.ceil(b / 2), score: 0 }];
  S.write('results/' + id + '_uA', { examId: id, uid: 'uA', phone: ME.phone, name: 'রহিম উদ্দিন', district: 'ঢাকা', score, correct: c, wrong: w, blank: b, fullMarks: full, pass, secs, durMin: 14, submittedAt: { __ts: now - 2 * DAY } });
  S.write('attempts/' + id + '_uA', { examId: id, uid: 'uA', phone: ME.phone, status: 'submitted', answers: ans, startedAt: { __ts: now - 2 * DAY }, submittedAt: { __ts: now - 2 * DAY } });
  S.write('portal/' + id + '_' + ME.phone, { examId: id, name: 'রহিম উদ্দিন', district: 'ঢাকা', score, correct: c, wrong: w, blank: b, fullMarks: full, pass, secs, rank, outOf: rank ? 40 : null, percentile: rank ? 100 - rank * 2 : null });
  const list = []; for (let i = 1; i <= 12; i++) list.push({ r: i, n: i === rank ? 'রহিম উদ্দিন' : 'ছাত্র ' + i, d: 'জেলা', s: 8 - i * .5, p: i === rank ? '678' : '000' });
  if (!rank) list.push({ r: '', n: 'রহিম উদ্দিন', d: 'ঢাকা', s: score, p: '678' });
  S.write('ranks/' + id, { list, fullMarks: full });
}
exam('mt1', 'মডেল টেস্ট ১', -12 * DAY, -12 * DAY + 3600e3);
exam('mt2', 'মডেল টেস্ট ২', -6 * DAY, -6 * DAY + 3600e3);
exam('mt3', 'মডেল টেস্ট ৩', -2 * DAY, -2 * DAY + 3600e3);
exam('live', 'লাইভ মডেল টেস্ট', -60e3, 3 * 3600e3, { n: 24, rankMode: 'manual', keyMode: 'manual' });
result('mt1', 7, 1, 0, true, 1, { q0: 0, q1: 0, q2: 0, q3: 0, q4: 0, q5: 0, q6: 0, q7: 1 });
result('mt2', 2, 4, 2, false, null, { q0: 0, q1: 1, q2: 1, q3: 0, q5: 2, q7: 3 });
result('mt3', 6, 1, 1, true, 6, { q0: 0, q1: 0, q2: 0, q3: 0, q4: 0, q5: 0, q6: 2 });

S.users.set('boss@dr.com', { email: 'boss@dr.com', pass: 'secret123', uid: 'ADM' });
S.write('admins/ADM', { email: 'boss@dr.com', name: 'ইব্রাহিম', shareMail: 'owner' });
for (let i = 0; i < 14; i++) S.write('students/s' + i, { phone: '0171000' + String(1000 + i), name: 'ছাত্র নম্বর ' + (i + 1), district: ['ঢাকা', 'খুলনা', 'সিলেট'][i % 3], status: i < 3 ? 'pending' : 'active', batches: i < 3 ? [] : ['b1'], pinSet: i % 4 !== 0, createdAt: { __ts: now - i * DAY } });
return { S, R, H, ME, now, DAY, errors, newPage };
};
