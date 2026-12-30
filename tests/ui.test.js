// End-to-end in a real browser: admin builds an exam from pasted rows, a student takes it,
// a guest takes an open exam, the admin publishes results; the Hub code grades and ranks.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { makeStore, rules, hub } = require('./harness');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const S = makeStore(), R = rules(S), H = hub(S), WEB = path.join(__dirname, '../web'), SHOTS = path.join(__dirname, 'shots');
fs.mkdirSync(SHOTS, { recursive: true });
const errors = [];
let slow = 0;

// admin account
S.users.set('boss@dr.com', { email: 'boss@dr.com', pass: 'secret123', uid: 'ADM' });
S.write('admins/ADM', { email: 'boss@dr.com', name: 'ইব্রাহিম' });

function fsHandler(txt) {
  const { op, args, auth } = JSON.parse(txt);
  const out = v => JSON.stringify({ value: v === undefined ? null : v });
  const err = e => JSON.stringify({ error: e.message, code: e.code || 'unknown' });
  return new Promise(res => setTimeout(res, slow)).then(() => {
    try {
      if (op === 'signIn') { const u = S.users.get(args[0].toLowerCase()); if (!u || u.pass !== args[1]) { const e = new Error('bad'); e.code = 'invalid-credential'; throw e; } return out({ uid: u.uid, email: u.email }); }
      if (op === 'signUp') { const e0 = args[0].toLowerCase(); if (S.users.has(e0)) { const e = new Error('x'); e.code = 'email-already-in-use'; throw e; } const uid = 'u' + Math.random().toString(36).slice(2, 10); S.users.set(e0, { email: e0, pass: args[1], uid }); return out({ uid, email: e0 }); }
      if (op === 'anon') { const uid = 'a' + Math.random().toString(36).slice(2, 10); S.users.set(uid, { email: '', pass: '', uid, anon: true }); return out({ uid, anon: true }); }
      if (op === 'get') { R.read(auth, args[0]); return out(S.get(args[0]) || null); }
      if (op === 'query') {
        const list = S.query(args[0], args[1], args[2], args[3]);
        list.forEach(d => R.read(auth, args[0] + '/' + d._id, true));
        if (['attempts', 'results'].indexOf(args[0]) >= 0 && !S.docs.has('admins/' + (auth && auth.uid)) && !args[1].some(w => w[0] === 'uid' && w[2] === auth.uid)) throw Object.assign(new Error('list not own'), { code: 'permission-denied' });
        return out(list);
      }
      if (op === 'set') { R.write(auth, args[0], args[1], 'set'); S.write(args[0], args[1], args[2]); return out(true); }
      if (op === 'update') { if (!S.docs.has(args[0])) throw Object.assign(new Error('nf'), { code: 'not-found' }); R.write(auth, args[0], args[1], 'update'); S.write(args[0], args[1], true); return out(true); }
      if (op === 'remove') { R.write(auth, args[0], {}, 'delete'); S.del(args[0]); return out(true); }
      if (op === 'batch') { args[0].forEach(o => R.write(auth, o.path, o.data || {}, o.op === 'delete' ? 'delete' : o.op)); args[0].forEach(o => { if (o.op === 'delete') S.del(o.path); else S.write(o.path, o.data, o.op === 'update' || o.merge); }); return out(true); }
      throw new Error('op ' + op);
    } catch (e) { if (process.env.DBG) console.log('FS-ERR', op, JSON.stringify(args).slice(0, 160), e.message); return err(e); }
  });
}
async function newPage(ctx) {
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => { if (m.type() === 'error' && !/ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  await page.exposeFunction('__fs', fsHandler);
  await page.exposeFunction('__hub', txt => { const r = JSON.parse(txt); return JSON.stringify(H.call(r.action, r.data, r.uid)); });
  await page.route('**/*', route => {
    const u = new URL(route.request().url());
    if (u.host !== 'app.test') return route.abort();
    let p = u.pathname;
    if (p === '/js/fb.js') return route.fulfill({ body: fs.readFileSync(path.join(__dirname, 'fb-mock.js')), contentType: 'application/javascript' });
    if (p === '/js/config.js') return route.fulfill({ body: 'window.DR_CONFIG={firebase:{apiKey:"test"},hubUrl:"x",studentDomain:"student.dreamrise.app"};', contentType: 'application/javascript' });
    if (p === '/sw.js') return route.fulfill({ status: 404, body: '' });
    let f = path.join(WEB, p);
    if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(WEB, 'index.html');
    const ext = path.extname(f);
    route.fulfill({ body: fs.readFileSync(f), contentType: { '.js': 'application/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' }[ext] || 'text/html; charset=utf-8' });
  });
  return page;
}
const tsv = (now, plusMin) => new Date(now + plusMin * 60000 + 6 * 3600e3).toISOString().slice(0, 16);
const op = async (page, id, name) => { await page.evaluate(([i, n]) => { const b = document.querySelector('[data-ex="' + i + '"][data-op="' + n + '"]'); const d = b && b.closest('details'); if (d) d.open = true; }, [id, name]); await page.click('[data-ex="' + id + '"][data-op="' + name + '"]'); };
const shot = async (page, n, full) => { await page.bringToFront(); await page.waitForTimeout(450); return page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full }); };

(async () => {
  const browser = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME_PATH !== '' && fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {})); global.__b = browser;
  const phone = { serviceWorkers: 'block', viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const now = Date.now();

  // ═══ admin: batch, students, exam ═══
  const actx = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1200, height: 860 } });
  const ad = await newPage(actx);
  await ad.goto('https://app.test/admin');
  await ad.waitForSelector('#s-alogin.on');
  await ad.fill('#aEmail', 'boss@dr.com'); await ad.fill('#aPass', 'secret123'); await ad.click('#aBtn');
  await ad.waitForSelector('#aTabs');
  await ad.click('#aTabs [data-t="batches"]');
  await ad.fill('#bN', 'ঢাবি খ ২০২৭'); await ad.click('#bAdd');
  await ad.waitForFunction(() => document.querySelectorAll('[data-bn]').length === 1);
  ok(S.query('batches', []).length === 1, 'batch saved');
  await ad.click('#aTabs [data-t="students"]');
  await ad.click('#sImp');
  await ad.fill('#imT', 'রহিম উদ্দিন, ঢাকা, 01712345678, ঢাবি খ ২০২৭\nকরিম হাসান, খুলনা, 01912345678, ঢাবি খ ২০২৭');
  await ad.click('#imGo');
  await ad.waitForFunction(() => /নতুন/.test(document.getElementById('imE').textContent));
  ok(S.query('students', []).length === 2, 'students imported');
  await ad.click('[data-close]');

  // exam from pasted Answer Setup rows (with a section divider)
  await ad.click('#aTabs [data-t="exams"]');
  await ad.click('#exNew');
  const rows = [['Q.No', 'Question', 'A', 'B', 'C', 'D', 'Correct Answer (A/B/C/D)', 'Explanation', 'FormId', 'Section', 'ExamTitle', 'Image'],
    ['📘 সেকশন 1: বাংলা'],
    ['1.1', 'বাংলা ভাষার প্রথম কবিতার নিদর্শন কোনটি?', 'চর্যাপদ', 'মঙ্গলকাব্য', 'বৈষ্ণব পদাবলি', 'শ্রীকৃষ্ণকীর্তন', 'A', 'চর্যাপদ সবচেয়ে পুরোনো নিদর্শন।'],
    ['1.2', '"অগ্নিবীণা" কার লেখা?', 'রবীন্দ্রনাথ', 'নজরুল', 'জীবনানন্দ', 'জসীমউদ্দীন', 'খ', ''],
    ['📘 সেকশন 2: ইংরেজি'],
    ['2.1', 'Synonym of "rapid"?', 'slow', 'quick', 'late', 'weak', 'B', ''],
    ['2.2', 'Antonym of "ancient"?', 'old', 'modern', 'past', 'aged', '2', '']];
  await ad.click('details summary');
  await ad.fill('#edPaste', rows.map(r => r.join('\t')).join('\n'));
  await ad.click('#edPasteGo');
  await ad.waitForSelector('#edNext1');
  const prevText = await ad.textContent('#edPrev');
  ok(/৪টি প্রশ্ন · ২টি অংশ/.test(prevText) && /কোনো সমস্যা নেই/.test(prevText), 'preview parsed: ' + prevText.slice(0, 60));
  await shot(ad, '01-admin-preview', true);
  await ad.click('#edNext1');
  await ad.fill('#eName', 'ঢাবি খ মডেল টেস্ট ১'); await ad.press('#eName', 'Tab');
  await ad.fill('#eDesc', 'সিলেবাস: বাংলা ও ইংরেজি');
  await ad.fill('#eSlug', 'du-kha-1');
  await ad.fill('#eStart', tsv(now, -2)); await ad.fill('#eEnd', tsv(now, 120));
  await ad.fill('#eMin', '20'); await ad.fill('#eLock', '3');
  await ad.selectOption('#eVis', 'batch');
  await ad.check('input[name="eB"]');
  await ad.selectOption('#eRank', 'manual');
  await ad.click('button:has-text("+ প্রশ্ন যোগ করুন")');
  const xr = ad.locator('#edBody .srow').last();
  await xr.locator('input.inp').first().fill('কলেজের নাম'); await xr.locator('select').selectOption('text'); await xr.locator('input[type=checkbox]').check();
  await shot(ad, '02-admin-settings', true);
  await ad.click('#edNext2');
  await ad.waitForSelector('#edPub');
  if (await ad.isVisible('#shNo')) await ad.check('#shNo'); await ad.click('#edPub');
  await ad.waitForFunction(() => document.querySelector('.ecard'));
  const ex = S.query('exams', [])[0];
  ok(ex && ex.status === 'published' && ex.totalQ === 4 && ex.sections.length === 2 && ex.sections[1].title === 'ইংরেজি', 'exam saved ' + JSON.stringify(ex && ex.sections));
  ok(JSON.stringify(S.get('examKey/' + ex._id).k) === '[0,1,1,1]', 'key parsed (A, খ, B, 2) ' + JSON.stringify(S.get('examKey/' + ex._id).k));
  ok(S.get('slugs/du-kha-1').examId === ex._id, 'slug');
  // a second, future exam (open to all) for the waiting room
  await ad.click('#exNew');
  await ad.click('details summary');
  await ad.fill('#edPaste', rows.slice(2, 4).map(r => r.join('\t')).join('\n'));
  await ad.click('#edPasteGo'); await ad.click('#edNext1');
  await ad.fill('#eName', 'বিইউপি মডেল ২'); await ad.press('#eName', 'Tab'); await ad.fill('#eSlug', 'bup-2');
  await ad.fill('#eStart', tsv(now, 95)); await ad.fill('#eEnd', tsv(now, 300)); await ad.fill('#eMin', '10');
  await ad.selectOption('#eVis', 'open');
  await ad.click('#edNext2'); if (await ad.isVisible('#shNo')) await ad.check('#shNo'); await ad.click('#edPub');
  await ad.waitForFunction(() => document.querySelectorAll('.ecard').length === 2);
  await shot(ad, '03-admin-exams', true);
  if (process.env.DBG) console.log('SLUGS', JSON.stringify(S.query('slugs', [])), JSON.stringify(S.query('exams', []).map(e => [e._id, e.slug, e.status, e.start])));

  // ═══ student: first PIN, dashboard, exam ═══
  const sctx = await browser.newContext(phone);
  const st = await newPage(sctx);
  slow = 1600;
  await st.goto('https://app.test/');
  await st.waitForTimeout(300);
  await shot(st, '04-loading-skeleton');
  slow = 0;
  await st.waitForSelector('#s-auth.on');
  await st.fill('#lPhone', '01712345678'); await st.fill('#lPin', '1234'); await st.click('#lBtn');
  await st.waitForSelector('#setpinBox:not(.hide)');
  await st.fill('#spName', 'রহিম'); await st.fill('#spPin', '482619'); await st.fill('#spPin2', '482619'); await st.click('#spBtn');
  await st.waitForSelector('#s-dash.on');
  ok((await st.textContent('#dNow')).includes('ঢাবি খ মডেল টেস্ট ১'), 'dashboard shows batch exam');
  await st.waitForTimeout(1100);
  ok(/শুরু হতে/.test(await st.textContent('#dNow')), 'countdown on upcoming card');
  await shot(st, '05-dashboard', true);
  // waiting room
  await st.goto('https://app.test/bup-2');
  await st.waitForSelector('#s-wait.on');
  await st.waitForTimeout(1200);
  await shot(st, '06-waiting-room', true);
  ok((await st.textContent('#wSub')).includes('ঘণ্টা'), 'waiting ring');
  // the live exam
  slow = 1600;
  await st.goto('https://app.test/du-kha-1');
  await st.waitForTimeout(250);
  await shot(st, '07-loading-fetch');
  slow = 0;
  await st.waitForSelector('#s-join.on');
  ok((await st.textContent('#jMe')).includes('রহিম উদ্দিন'), 'join shows student');
  ok((await st.textContent('#jRules')).includes('৩ সেকেন্ড'), 'lock rule listed');
  await shot(st, '08-join', true);
  await st.check('#jAgree'); await st.click('#jStart');
  await st.waitForSelector('#s-exam.on');
  const att = S.get('attempts/' + ex._id + '_' + S.users.get('01712345678@student.dreamrise.app').uid);
  ok(att && att.status === 'active' && att.graded === false, 'attempt created under rules');
  await st.click('.opt[data-q="0"][data-o="1"]');
  await st.click('.opt[data-q="0"][data-o="0"]');          // change within 3 s
  await st.waitForTimeout(3400);
  await st.click('.opt[data-q="0"][data-o="2"]');          // locked now
  ok(await st.$eval('.opt[data-q="0"][data-o="0"]', e => e.classList.contains('sel')), 'answer locked after 3 s');
  await st.click('.opt[data-q="1"][data-o="1"]');
  await st.click('.opt[data-q="2"][data-o="0"]');
  await shot(st, '09-paper');
  await st.click('#xSubmit'); await st.click('#cfYes');
  await st.waitForSelector('#s-extra.on');
  await st.click('#eBtn');
  ok((await st.textContent('#eErr')).includes('বাধ্যতামূলক'), 'required extra');
  await st.fill('#ex0', 'ঢাকা কলেজ'); await st.click('#eBtn');
  await st.waitForSelector('#s-done.on');
  if (process.env.DBG) await st.evaluate(() => { window.__shows = []; const o = DR.show; DR.show = function (id) { window.__shows.push(id + ' @' + Math.round(performance.now()) + ' ' + (new Error().stack.split('\n')[2] || '').trim()); return o.apply(this, arguments); }; const mo = new MutationObserver(m => m.forEach(x => window.__shows.push('attr ' + x.target.id + ' ' + x.target.className + ' @' + Math.round(performance.now())))); mo.observe(document.getElementById('s-done'), { attributes: true }); });
  await shot(st, '10-done-grading');
  await st.waitForFunction(() => document.querySelector('#doneRes .score'), null, { timeout: 8000 });
  const sa = S.get('results/' + ex._id + '_' + att.uid);
  ok(sa && sa.correct === 2 && sa.wrong === 1 && sa.blank === 1 && sa.score === 1.75, 'graded by Hub: ' + JSON.stringify(sa && [sa.correct, sa.wrong, sa.score]));
  ok(S.get('attempts/' + ex._id + '_' + att.uid).extras.x1 === 'ঢাকা কলেজ', 'extras saved');
  ok(/অ্যাডমিন প্রকাশ করলে/.test(await st.textContent('#doneRes')), 'rank hidden (manual)');
  await shot(st, '11-done-result', true);
  if (process.env.DBG) console.log('SHOWS', await st.evaluate(() => window.__shows.join('\n')));
  if (process.env.DBG) console.log('DBG-OP', await st.evaluate(() => { const el = document.elementFromPoint(195, 300); const out = []; let e = el; while (e) { const cs = getComputedStyle(e); out.push((e.id || e.className || e.tagName) + ':' + cs.opacity + ':' + cs.filter + ':' + cs.animationName); e = e.parentElement; } const a = document.getElementById('s-done').getAnimations()[0]; out.push(a ? a.playState + ' t=' + a.currentTime + ' rate=' + a.playbackRate + ' tl=' + (document.timeline.currentTime) : 'noanim'); return out.join(' | '); }));

  // ═══ guest on the open exam (practice of nothing — it has not started) → use the batch exam? no: make bup-2 live now ═══
  S.write('exams/' + S.get('slugs/bup-2').examId, { start: { __ts: Date.now() - 60000 } }, true);
  const gctx = await browser.newContext(phone);
  const g = await newPage(gctx);
  await g.goto('https://app.test/bup-2');
  await g.waitForSelector('#s-join.on');
  ok(!(await g.isHidden('#jGuest')), 'guest form shown');
  await g.fill('#gName', 'অতিথি ছাত্র'); await g.fill('#gDist', 'সিলেট'); await g.fill('#gPhone', '01811111111');
  await g.check('#jAgree'); await g.click('#jStart');
  await g.waitForSelector('#s-exam.on');
  await g.click('.opt[data-q="0"][data-o="0"]');
  await g.click('#xSubmit'); await g.click('#cfYes');
  await g.waitForSelector('#s-done.on');
  await g.waitForFunction(() => document.querySelector('#doneRes .score'), null, { timeout: 8000 });
  ok(/রেজাল্ট খুঁজুন/.test(await g.textContent('#doneActs')), 'guest gets result search');
  // guest cannot open the batch-only exam without login
  await g.goto('https://app.test/du-kha-1');
  await g.waitForSelector('#s-join.on');
  ok((await g.textContent('#jStart')).includes('লগইন'), 'batch exam asks guest to log in');

  // ═══ admin: results, analysis, publish ═══
  await ad.goto('https://app.test/admin');
  await ad.waitForSelector('.ecard');
  await ad.click(`[data-ex="${ex._id}"][data-op="results"]`);
  await ad.waitForSelector('#rsT');
  ok((await ad.textContent('#rsT')).includes('রহিম উদ্দিন'), 'admin results');
  await shot(ad, '12-admin-results', true);
  await ad.click('#rsBack');
  await op(ad, ex._id, 'stats');
  await ad.waitForSelector('#stBack');
  await shot(ad, '13-admin-stats', true);
  await ad.click('#stBack');
  await op(ad, ex._id, 'rank');
  await ad.waitForFunction(id => { const b = document.querySelector(`[data-ex="${id}"][data-op="rank"]`); return b && /লুকান/.test(b.textContent); }, ex._id);
  await op(ad, ex._id, 'key');
  await ad.waitForFunction(id => { const b = document.querySelector(`[data-ex="${id}"][data-op="key"]`); return b && /বন্ধ/.test(b.textContent); }, ex._id);
  ok(S.get('ranks/' + ex._id) && S.get('ranks/' + ex._id).list.length === 1, 'ranks written on publish');

  // ═══ student: review, merit, portal ═══
  await st.goto('https://app.test/du-kha-1/review');
  await st.waitForSelector('#s-review.on');
  ok((await st.textContent('#rvList')).includes('চর্যাপদ সবচেয়ে পুরোনো'), 'review explanations');
  ok((await st.$$('.rv .opt.wrong')).length === 1, 'my wrong answer marked');
  await shot(st, '14-review', true);
  await st.goto('https://app.test/du-kha-1/merit');
  await st.waitForSelector('#s-merit.on');
  ok((await st.textContent('#mTbl')).includes('রহিম উদ্দিন'), 'merit list');
  await st.goto('https://app.test/result');
  await st.waitForSelector('#s-portal.on');
  await st.fill('#pPhone', '01712345678'); await st.click('#pBtn');
  await st.waitForFunction(() => /মেধাক্রম/.test(document.getElementById('pOut').textContent));
  await shot(st, '15-portal', true);
  ok(true, 'portal shows rank');
  // dashboard progress
  await st.goto('https://app.test/');
  await st.waitForSelector('#s-dash.on');
  await st.click('#dTabs [data-t="progress"]');
  await shot(st, '16-progress', true);

  console.log('page errors:', errors.length ? errors : 'none');
  ok(!errors.length, 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(async e => { try { const pgs = []; for (const c of (global.__b || { contexts: () => [] }).contexts()) for (const p of c.pages()) pgs.push(p); for (let i = 0; i < pgs.length; i++) { await pgs[i].screenshot({ path: path.join(SHOTS, 'crash-' + i + '.png'), fullPage: true }); console.log('page', i, pgs[i].url(), (await pgs[i].textContent('#main')).replace(/\s+/g, ' ').slice(0, 200)); } } catch (x) { console.log(x.message); } console.log('CRASH', e.message.split('\n').slice(0, 3).join(' | '), errors); process.exit(1); });
