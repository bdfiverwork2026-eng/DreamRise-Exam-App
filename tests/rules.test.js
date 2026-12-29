// Security-rules tests against the real Firestore emulator.
// Runs on GitHub Actions (.github/workflows/rules-test.yml) or locally:
//   npx firebase emulators:exec --only firestore "node tests/rules.test.js"
'use strict';
const fs = require('fs');
const { initializeTestEnvironment, assertSucceeds, assertFails } = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, serverTimestamp, Timestamp } = require('firebase/firestore');

(async () => {
  const env = await initializeTestEnvironment({
    projectId: 'demo-dreamrise',
    firestore: { rules: fs.readFileSync(__dirname + '/../firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 }
  });
  const now = Date.now(), M = 60000, ts = ms => Timestamp.fromMillis(ms);
  await env.withSecurityRulesDisabled(async c => {
    const db = c.firestore();
    await setDoc(doc(db, 'admins/ADM'), { name: 'a' });
    await setDoc(doc(db, 'students/S1'), { phone: '01712345678', name: 'রহিম', status: 'active', batches: ['B1'] });
    await setDoc(doc(db, 'students/S2'), { phone: '01912345678', name: 'করিম', status: 'active', batches: ['B2'] });
    await setDoc(doc(db, 'students/P1'), { phone: '01611111111', name: 'নতুন', status: 'pending', batches: [] });
    const base = { status: 'published', on: true, minutes: 20, rankMode: 'manual', keyMode: 'auto', rankPub: '', keyPub: '', batches: ['B1'] };
    await setDoc(doc(db, 'exams/LIVE'), Object.assign({}, base, { visibility: 'batch', start: ts(now - 10 * M), end: ts(now + 60 * M) }));
    await setDoc(doc(db, 'exams/OPEN'), Object.assign({}, base, { visibility: 'open', start: ts(now - 10 * M), end: ts(now + 60 * M) }));
    await setDoc(doc(db, 'exams/SOON'), Object.assign({}, base, { visibility: 'open', start: ts(now + 60 * M), end: ts(now + 120 * M) }));
    await setDoc(doc(db, 'exams/DONE'), Object.assign({}, base, { visibility: 'open', rankMode: 'auto', start: ts(now - 120 * M), end: ts(now - 60 * M) }));
    await setDoc(doc(db, 'exams/DRAFT'), Object.assign({}, base, { status: 'draft', visibility: 'open', start: ts(now - 10 * M), end: ts(now + 60 * M) }));
    for (const id of ['LIVE', 'OPEN', 'SOON', 'DONE', 'DRAFT']) {
      await setDoc(doc(db, 'examQ/' + id), { q: [] });
      await setDoc(doc(db, 'examKey/' + id), { k: [] });
    }
    await setDoc(doc(db, 'attempts/OPEN_OLD'), { examId: 'OPEN', uid: 'OLD', status: 'active', startedAt: ts(now - 40 * M), extraMin: 0, answers: {}, tabWarnings: 0 });
    await setDoc(doc(db, 'ranks/LIVE'), { list: [] });
    await setDoc(doc(db, 'ranks/DONE'), { list: [] });
    await setDoc(doc(db, 'portal/LIVE_01712345678'), { examId: 'LIVE' });
    await setDoc(doc(db, 'portal/DONE_01712345678'), { examId: 'DONE' });
  });
  const as = (uid, email, anon) => env.authenticatedContext(uid, anon ? { firebase: { sign_in_provider: 'anonymous' } } : { email, firebase: { sign_in_provider: 'password' } }).firestore();
  const s1 = as('S1', '01712345678@student.dreamrise.app'), s2 = as('S2', '01912345678@student.dreamrise.app');
  const p1 = as('P1', '01611111111@student.dreamrise.app'), adm = as('ADM', 'boss@dr.com'), guest = as('G1', null, true), nobody = env.unauthenticatedContext().firestore();
  const att = (examId, uid, phone, extra) => Object.assign({ examId, uid, name: 'x', district: 'ঢাকা', phone, startedAt: serverTimestamp(), status: 'active',
    answers: {}, tabWarnings: 0, extraMin: 0, practice: false, guest: false, source: 'web', device: 'test', graded: false }, extra || {});
  let n = 0; const t = async (name, p) => { try { await p; n++; } catch (e) { console.log('FAIL:', name, e.message); process.exitCode = 1; } };

  // exams & questions
  await t('draft hidden', assertFails(getDoc(doc(s1, 'exams/DRAFT'))));
  await t('published visible to anyone', assertSucceeds(getDoc(doc(nobody, 'exams/LIVE'))));
  await t('questions for batch member', assertSucceeds(getDoc(doc(s1, 'examQ/LIVE'))));
  await t('no questions for other batch', assertFails(getDoc(doc(s2, 'examQ/LIVE'))));
  await t('no questions before start', assertFails(getDoc(doc(s1, 'examQ/SOON'))));
  await t('guest reads open exam questions', assertSucceeds(getDoc(doc(guest, 'examQ/OPEN'))));
  await t('guest not batch exam', assertFails(getDoc(doc(guest, 'examQ/LIVE'))));
  await t('pending student blocked', assertFails(getDoc(doc(p1, 'examQ/OPEN'))));
  await t('key hidden while live', assertFails(getDoc(doc(s1, 'examKey/LIVE'))));
  await t('key open after end (auto)', assertSucceeds(getDoc(doc(s1, 'examKey/DONE'))));
  await t('admin reads key', assertSucceeds(getDoc(doc(adm, 'examKey/LIVE'))));
  await t('student cannot write exam', assertFails(setDoc(doc(s1, 'exams/X'), { a: 1 })));
  // students
  await t('self register pending', assertSucceeds(setDoc(doc(as('N1', '01511111111@student.dreamrise.app'), 'students/N1'), { phone: '01511111111', name: 'নতুন', district: 'ঢাকা', status: 'pending', batches: [], createdAt: serverTimestamp(), pinSet: true })));
  await t('self register cannot be active', assertFails(setDoc(doc(as('N2', '01522222222@student.dreamrise.app'), 'students/N2'), { phone: '01522222222', name: 'নতুন', district: 'ঢাকা', status: 'active', batches: [], createdAt: serverTimestamp(), pinSet: true })));
  await t('cannot register other phone', assertFails(setDoc(doc(as('N3', '01533333333@student.dreamrise.app'), 'students/N3'), { phone: '01712345678', name: 'নকল', district: 'ঢাকা', status: 'pending', batches: [], createdAt: serverTimestamp(), pinSet: true })));
  await t('student cannot change own batches', assertFails(updateDoc(doc(s1, 'students/S1'), { batches: ['B1', 'B2'] })));
  await t('student cannot read others', assertFails(getDoc(doc(s1, 'students/S2'))));
  // attempts
  await t('start batch exam', assertSucceeds(setDoc(doc(s1, 'attempts/LIVE_S1'), att('LIVE', 'S1', '01712345678'))));
  await t('own attempt readable', assertSucceeds(getDoc(doc(s1, 'attempts/LIVE_S1'))));
  await t('other attempt hidden', assertFails(getDoc(doc(s2, 'attempts/LIVE_S1'))));
  await t('wrong batch cannot start', assertFails(setDoc(doc(s2, 'attempts/LIVE_S2'), att('LIVE', 'S2', '01912345678'))));
  await t('cannot fake start time', assertFails(setDoc(doc(s2, 'attempts/OPEN_S2'), att('OPEN', 'S2', '01912345678', { startedAt: ts(now + 30 * M) }))));
  await t('cannot pre-grade', assertFails(setDoc(doc(s2, 'attempts/OPEN_S2'), att('OPEN', 'S2', '01912345678', { graded: true }))));
  await t('cannot use other phone', assertFails(setDoc(doc(s2, 'attempts/OPEN_S2'), att('OPEN', 'S2', '01712345678'))));
  await t('cannot start before start time', assertFails(setDoc(doc(s2, 'attempts/SOON_S2'), att('SOON', 'S2', '01912345678'))));
  await t('after end must be practice', assertFails(setDoc(doc(s2, 'attempts/DONE_S2'), att('DONE', 'S2', '01912345678'))));
  await t('practice after end allowed', assertSucceeds(setDoc(doc(s2, 'attempts/DONE_S2'), att('DONE', 'S2', '01912345678', { practice: true }))));
  await t('guest starts open exam', assertSucceeds(setDoc(doc(guest, 'attempts/OPEN_G1'), att('OPEN', 'G1', '01811111111', { guest: true }))));
  await t('save answers', assertSucceeds(updateDoc(doc(s1, 'attempts/LIVE_S1'), { answers: { q1: 2 }, tabWarnings: 1 })));
  await t('cannot extend own time', assertFails(updateDoc(doc(s1, 'attempts/LIVE_S1'), { extraMin: 30 })));
  await t('cannot mark graded', assertFails(updateDoc(doc(s1, 'attempts/LIVE_S1'), { graded: true })));
  await t('submit', assertSucceeds(updateDoc(doc(s1, 'attempts/LIVE_S1'), { status: 'submitted', submittedAt: serverTimestamp(), reason: 'manual' })));
  await t('no changes after submit', assertFails(updateDoc(doc(s1, 'attempts/LIVE_S1'), { answers: { q1: 1 } })));
  await t('extras once after submit', assertSucceeds(updateDoc(doc(s1, 'attempts/LIVE_S1'), { extras: { x1: 'কলেজ' }, extrasAt: serverTimestamp() })));
  await t('extras only once', assertFails(updateDoc(doc(s1, 'attempts/LIVE_S1'), { extras: { x1: 'অন্য' }, extrasAt: serverTimestamp() })));
  await t('admin extends time', assertSucceeds(updateDoc(doc(adm, 'attempts/OPEN_G1'), { extraMin: 5 })));
  // results, ranks, portal
  await t('results not writable', assertFails(setDoc(doc(s1, 'results/LIVE_S1'), { score: 100 })));
  await t('ranks hidden (manual, not published)', assertFails(getDoc(doc(nobody, 'ranks/LIVE'))));
  await t('ranks open after end (auto)', assertSucceeds(getDoc(doc(nobody, 'ranks/DONE'))));
  await t('portal hidden while ranking closed', assertFails(getDoc(doc(nobody, 'portal/LIVE_01712345678'))));
  await t('portal open after end', assertSucceeds(getDoc(doc(nobody, 'portal/DONE_01712345678'))));
  await env.withSecurityRulesDisabled(c => updateDoc(doc(c.firestore(), 'exams/LIVE'), { rankPub: '1' }));
  await t('ranks after admin publishes', assertSucceeds(getDoc(doc(nobody, 'ranks/LIVE'))));

  console.log(`\n${n} rules checks passed`);
  await env.cleanup();
})().catch(e => { console.error(e); process.exit(1); });
