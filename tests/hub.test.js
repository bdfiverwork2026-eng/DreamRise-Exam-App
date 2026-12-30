// Runs the real hub/hub.gs against the in-memory Firestore/Auth.
'use strict';
const { makeStore, hub } = require('./harness');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const S = makeStore(), H = hub(S), M = 60000, T = { __ts: 0 };
const ts = ms => ({ __ts: ms });

// admin
S.users.set('boss@dr.com', { email: 'boss@dr.com', pass: 'x', uid: 'ADM' });
S.write('admins/ADM', { email: 'boss@dr.com', name: 'Boss' });
let r = H.call('ping', {});
ok(r.ok && parseFloat(r.version) >= 1.5, 'ping ' + r.version);
ok(!H.call('importStudents', { rows: [] }, 'NOBODY').ok, 'unknown token rejected');

// import students (creates auth accounts + batch)
r = H.call('importStudents', { rows: [
  { name: 'রহিম উদ্দিন', district: 'ঢাকা', phone: '01712345678', batch: 'ঢাবি খ' },
  { name: 'করিম হাসান', district: 'খুলনা', phone: '০১৯১২৩৪৫৬৭৮', batch: 'ঢাবি খ' },
  { name: 'x', phone: '123' }] }, 'ADM');
ok(r.ok && r.added === 2 && r.bad.length === 1, 'import ' + JSON.stringify(r));
const batches = S.query('batches', []);
ok(batches.length === 1 && batches[0].name === 'ঢাবি খ', 'batch created');
const st = S.query('students', [['phone', '==', '01712345678']])[0];
ok(st && st.status === 'active' && st.pinSet === false && st.batches[0] === batches[0]._id, 'student doc');
r = H.call('importStudents', { rows: [{ name: 'রহিম উদ্দিন', district: 'ঢাকা', phone: '01712345678', batch: 'বিইউপি' }] }, 'ADM');
ok(r.updated === 1 && S.get('students/' + st._id).batches.length === 2, 'reimport merges batches');

// first PIN
ok(H.call('pinStatus', { phone: '01712345678' }).pinSet === false, 'pinStatus false');
ok(!H.call('setPin', { phone: '01712345678', name: 'অন্য কেউ', pin: '1234' }).ok, 'name mismatch');
ok(!H.call('setPin', { phone: '01712345678', name: 'রহিম', pin: '12' }).ok, 'short pin');
ok(!H.call('setPin', { phone: '01712345678', name: 'রহিম', pin: '123456' }).ok, 'easy pin refused');
r = H.call('setPin', { phone: '01712345678', name: 'রহিম', pin: '৪৮২৬১৯' });
ok(r.ok && S.users.get('01712345678@student.dreamrise.app').pass === 'drpin-482619', 'setPin bn digits ' + JSON.stringify(r));
ok(!H.call('setPin', { phone: '01712345678', name: 'রহিম', pin: '739214' }).ok, 'no second setPin');
ok(H.call('pinStatus', { phone: '01712345678' }).pinSet === true, 'pinStatus true');
r = H.call('resetPin', { uid: st._id }, 'ADM');
ok(r.ok && S.get('students/' + st._id).pinSet === false, 'reset pin');

// exam
const now = Date.now();
S.write('exams/E1', { name: 'মডেল ১', slug: 'm1', status: 'published', on: true, start: ts(now - 30 * M), end: ts(now + 60 * M), minutes: 20,
  posMark: 1, negMark: 0.25, passPct: 40, visibility: 'batch', batches: [batches[0]._id], rankMode: 'auto', keyMode: 'auto', rankPub: '', keyPub: '', totalQ: 4, fullMarks: 4,
  sections: [{ n: 1, title: 'বাংলা' }, { n: 2, title: 'ইংরেজি' }] });
S.write('examQ/E1', { q: [{ id: 'q1', t: 'a', o: ['1', '2', '3', '4'], s: 1 }, { id: 'q2', t: 'b', o: ['1', '2', '3', '4'], s: 1 }, { id: 'q3', t: 'c', o: ['1', '2'], s: 2 }, { id: 'q4', t: 'd', o: ['1', '2', '3', '4'], s: 2 }] });
S.write('examKey/E1', { k: [0, 1, 1, 3], x: ['', '', '', ''] });
const A = (uid, phone, name, answers, startMin, status, extra) => S.write('attempts/E1_' + uid, Object.assign({ examId: 'E1', uid, name, district: 'ঢাকা', phone, startedAt: ts(now - startMin * M), status,
  answers, tabWarnings: 0, extraMin: 0, practice: false, guest: false, source: 'app', graded: false }, status === 'submitted' ? { submittedAt: ts(now - (startMin - 10) * M) } : {}, extra || {}));
A('s1', '01712345678', 'রহিম', { q1: 0, q2: 1, q3: 0 }, 25, 'submitted');          // 2 right 1 wrong → 1.75
A('s2', '01912345678', 'করিম', { q1: 0, q2: 1, q3: 1, q4: 3 }, 24, 'submitted');    // 4 → 4
A('s3', '01811111111', 'অতিথি', { q1: 1 }, 26, 'active');                           // expired: 26 > 20+2
A('s4', '01811111111', 'অতিথি ২য়', { q1: 0, q2: 1, q3: 1, q4: 3 }, 5, 'submitted'); // same phone, later → not ranked
S.users.set('s1@x', { email: 's1@x', uid: 's1', pass: '' });
r = H.call('grade', { examId: 'E1' }, 's1');
ok(r.ok && r.graded === 4, 'grade ' + JSON.stringify(r));
const r1 = S.get('results/E1_s1');
ok(r1 && r1.score === 1.75 && r1.correct === 2 && r1.wrong === 1 && r1.blank === 1 && r1.pass === true, 'score s1 ' + JSON.stringify(r1 && [r1.score, r1.pass]));
ok(r1.secs.length === 2 && r1.secs[0].title === 'বাংলা' && r1.secs[0].score === 2 && r1.secs[1].score === -0.25, 'sections');
ok(S.get('attempts/E1_s1').graded === true, 'graded flag');
ok(S.get('attempts/E1_s3').status === 'submitted' && S.get('attempts/E1_s3').reason === 'expired', 'expired closed');
ok(S.get('results/E1_s3').score === -0.25, 'expired graded with saved answers');
ok(!S.get('ranks/E1'), 'no ranks before due');

// auto ranking around the end
S.skew = 61 * M;
H.hubJob();
const rk = S.get('ranks/E1');
ok(rk && rk.list.length === 3, 'ranks ' + JSON.stringify(rk && rk.list));
ok(rk.list[0].n === 'করিম' && rk.list[0].s === 4 && rk.list[1].n === 'রহিম' && rk.list[2].n === 'অতিথি', 'rank order; first attempt per phone');
const p2 = S.get('portal/E1_01912345678');
ok(p2 && p2.rank === 1 && p2.outOf === 2 && p2.percentile > 60,       // outOf counts only those who passed
   'portal ' + JSON.stringify(p2 && [p2.rank, p2.percentile]));
const pg = S.get('portal/E1_01811111111');
ok(pg && pg.rank === null && pg.pass === false && pg.name === 'অতিথি', 'portal uses first attempt for duplicate phone (failed → no position)');
ok(S.get('exams/E1').stats.ranked === 3 && S.get('exams/E1').stats.attempts === 4, 'stats');
ok(H._sheets['মডেল ১'] && H._sheets['মডেল ১'].data.length === 5, 'backup sheet');
const reads = S.log.length; H.hubJob();
ok(S.log.length - reads <= 5, 'idle job is cheap (' + (S.log.length - reads) + ' calls)');

// practice after end is graded but not ranked
A('s5', '01555555555', 'পরে', { q1: 0 }, -60, 'submitted', { practice: true, submittedAt: ts(now + 61 * M) });
H.call('grade', { examId: 'E1' }, 's1');
ok(S.get('results/E1_s5').practice === true, 'practice graded');
H.hubJob();
ok(S.get('ranks/E1').list.length === 3 && S.get('portal/E1_01555555555').practice === true && S.get('portal/E1_01555555555').rank === null, 'practice not ranked');

// regrade after a key fix: q3 answer becomes 0 → রহিম +1.25
S.write('examKey/E1', { k: [0, 1, 0, 3], x: [] });
r = H.call('regrade', { examId: 'E1' }, 'ADM');
ok(r.ok && S.get('results/E1_s1').score === 3, 'regrade ' + S.get('results/E1_s1').score);
ok(!H.call('regrade', { examId: 'E1' }, 's1').ok, 'regrade admin only');

// add admin
r = H.call('addAdmin', { email: 'colleague@dr.com', password: 'secret123', name: 'Colleague' }, 'ADM');
ok(r.ok && S.get('admins/' + r.uid).name === 'Colleague', 'add admin');
ok(!H.call('addAdmin', { email: '01712345678@student.dreamrise.app', password: 'secret123' }, 'ADM').ok, 'student cannot be admin');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
