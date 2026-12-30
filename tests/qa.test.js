// Navigation & admin checks in a real browser: deep links, refresh, in-app and browser back,
// dialogs closed by back, unsaved-work guard, admin routes, phone layout of the admin panel.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const { S, errors, newPage } = require('./ux-seed')();
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const path = p => new URL(p.url()).pathname + new URL(p.url()).hash;

(async () => {
  const b = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME_PATH !== '' && fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}));
  const phone = { serviceWorkers: 'block', viewport: { width: 360, height: 740 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
  // ═══ admin ═══
  const ctx = await b.newContext(phone);
  const a = await newPage(ctx);
  await a.goto('https://app.test/admin');
  await a.fill('#aEmail', 'boss@dr.com'); await a.fill('#aPass', 'secret123'); await a.click('#aBtn');
  await a.waitForSelector('#exNew');
  ok(await a.isHidden('.backbtn'), 'no header back on the admin home');
  // tab → URL, refresh keeps it
  await a.click('#aTabs [data-t="students"]'); await a.waitForSelector('#sQ');
  ok(path(a) === '/admin/students', 'tab in URL: ' + path(a));
  await a.reload(); await a.waitForSelector('#sQ');
  ok(await a.$eval('#aTabs [data-t="students"]', e => e.classList.contains('on') && e.getAttribute('aria-current') === 'page'), 'refresh keeps tab, marked current');
  // student dialog closed by back
  await a.click('tr[data-uid]'); await a.waitForSelector('#modal.on');
  await a.goBack(); await a.waitForTimeout(300);
  ok(!(await a.$('#modal.on')) && path(a) === '/admin/students', 'back closes dialog, stays on page');
  // filters on the exam list
  await a.click('#aTabs [data-t="exams"]'); await a.waitForSelector('#exNew');
  await a.click('[data-exf="live"]'); ok((await a.$$('.ecard')).length === 1, 'filter: live only');
  await a.click('[data-exf="live"]'); ok((await a.$$('.ecard')).length === 4, 'filter toggles off');
  await a.fill('#exQ', '২'); await a.waitForTimeout(100); ok((await a.$$('.ecard')).length === 1, 'search by name');
  ok(await a.evaluate(() => document.activeElement.id === 'exQ'), 'search keeps focus while typing');
  await a.fill('#exQ', ''); await a.waitForTimeout(100);
  // results sub-page: URL, browser back, header back
  await a.click('[data-ex="mt1"][data-op="results"]'); await a.waitForSelector('#rsBack');
  ok(path(a) === '/admin/exam/mt1/results', 'results URL ' + path(a));
  ok(!(await a.isHidden('.backbtn')), 'header back on a sub-page');
  await a.goBack(); await a.waitForSelector('#exNew');
  ok(/^\/admin(\/exams)?$/.test(path(a)), 'browser back → list ' + path(a));
  await a.goForward(); await a.waitForSelector('#rsBack'); ok(true, 'forward → results again');
  await a.click('#rsBack'); await a.waitForSelector('#exNew'); ok(/^\/admin(\/exams)?$/.test(path(a)), 'in-page back → list');
  // deep link + header back with no history
  const a2 = await newPage(ctx);
  await a2.goto('https://app.test/admin/exam/mt2/stats'); await a2.waitForSelector('#stBack');
  ok(/বিশ্লেষণ/.test(await a2.textContent('#aBody')), 'deep link to stats');
  await a2.click('.backbtn'); await a2.waitForSelector('#exNew');
  ok(path(a2) === '/admin/exams', 'header back from a deep link → parent ' + path(a2));
  await a2.goto('https://app.test/admin/exam/nope/results'); await a2.waitForSelector('#exNew');
  ok(path(a2) === '/admin/exams', 'unknown exam → list, no dead end');
  // grouped actions keep every operation
  const ops = await a2.$$eval('.ecard:last-child [data-op]', L => L.map(e => e.getAttribute('data-op')));
  ok(['results', 'edit', 'marks', 'stats', 'weak', 'regrade', 'unpub', 'onoff', 'key', 'extend', 'print', 'form', 'del'].every(o => ops.indexOf(o) >= 0), 'all exam operations reachable: ' + ops.join(','));
  // editor guard: back asks first
  await a2.click('#exNew'); await a2.waitForSelector('#edDrop');
  ok(path(a2) === '/admin/new', 'new exam URL');
  await a2.goBack(); await a2.waitForSelector('#cfYes');
  ok(/সম্পাদনা বাদ/.test(await a2.textContent('#modalBox')) && path(a2) === '/admin/new', 'unsaved editor: back asks, page stays');
  await a2.click('[data-close]'); await a2.waitForTimeout(300);
  ok(await a2.$('#edDrop') !== null, 'saying no keeps the editor');
  await a2.click('#aTabs [data-t="batches"]'); await a2.waitForSelector('#cfYes');
  await a2.click('#cfYes'); await a2.waitForSelector('#bN');
  ok(path(a2) === '/admin/batches', 'leaving editor via tab after yes');
  // phone layout: all admin tabs visible, wide tables as cards
  const hidden = await a2.$$eval('#aTabs button', L => L.filter(e => { const r = e.getBoundingClientRect(); return r.right > innerWidth || r.left < 0; }).length);
  ok(hidden === 0, 'every admin tab visible on a 360px phone');
  await a2.click('#aTabs [data-t="students"]'); await a2.waitForSelector('#sQ');
  ok(await a2.$eval('#sList table', t => t.classList.contains('cards') && !!t.querySelector('td[data-label="মোবাইল"]')), 'student table shows as labelled cards');
  ok(await a2.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'no sideways scroll');
  // a real operation still works: add a batch
  await a2.click('#aTabs [data-t="batches"]'); await a2.fill('#bN', 'নতুন ব্যাচ ২০২৮'); await a2.click('#bAdd');
  await a2.waitForFunction(() => document.querySelectorAll('[data-bn]').length === 2);
  ok(S.query('batches', []).length === 2, 'batch saved through the new layout');
  await ctx.close();

  // ═══ student ═══
  const sc = await b.newContext(phone);
  await sc.addInitScript(() => { if (!localStorage.getItem('mockAuth')) localStorage.setItem('mockAuth', JSON.stringify({ uid: 'uA', email: '01712345678@student.dreamrise.app' })); });
  const s = await newPage(sc);
  await s.goto('https://app.test/'); await s.waitForSelector('#s-dash.on');
  await s.click('#dTabs [data-t="progress"]');
  ok(path(s) === '/#progress', 'dashboard tab in URL');
  await s.reload(); await s.waitForSelector('#s-dash.on'); await s.waitForTimeout(200);
  ok(!(await s.isHidden('#dProgress')), 'refresh keeps progress tab');
  await s.click('#dTabs [data-t="exams"]'); await s.click('[data-res="mt3"]'); await s.waitForSelector('#modal.on');
  await s.goBack(); await s.waitForTimeout(300);
  ok(!(await s.$('#modal.on')) && (await s.$('#s-dash.on')), 'back closes result dialog on the dashboard');
  await s.click('[data-res="mt3"]'); await s.waitForSelector('#modal.on'); await s.click('[data-close]'); await s.waitForTimeout(300);
  await s.click('a[href="/mt3/review"]'); await s.waitForSelector('#s-review.on');
  await s.goBack(); await s.waitForSelector('#s-dash.on'); ok(true, 'closing a dialog leaves no dead history step');
  const s2 = await newPage(sc);
  await s2.goto('https://app.test/mt1/merit'); await s2.waitForSelector('#s-merit.on');
  ok(!(await s2.isHidden('.backbtn')), 'back button on a directly opened page');
  await s2.click('.backbtn'); await s2.waitForSelector('#s-dash.on'); ok(path(s2) === '/', 'header back → dashboard');
  // during the exam: back with the submit dialog open closes it and keeps the exam
  await s2.goto('https://app.test/live'); await s2.waitForSelector('#s-join.on');
  await s2.check('#jAgree'); await s2.click('#jStart'); await s2.waitForSelector('#s-exam.on');
  ok(await s2.$eval('.opt', e => e.tagName === 'BUTTON'), 'answer options are real buttons');
  await s2.focus('.opt[data-q="0"][data-o="2"]'); await s2.keyboard.press('Enter');
  ok(await s2.$eval('.opt[data-q="0"][data-o="2"]', e => e.getAttribute('aria-pressed') === 'true'), 'keyboard can choose an answer');
  await s2.click('#xSubmit'); await s2.waitForSelector('#cfYes');
  await s2.goBack(); await s2.waitForTimeout(400);
  ok(!(await s2.$('#modal.on')) && (await s2.$('#s-exam.on')), 'back closes submit dialog, exam continues');
  await s2.goBack(); await s2.waitForSelector('#cfYes');
  ok(/বের হবেন/.test(await s2.textContent('#modalBox')), 'back during the exam asks before leaving');
  await s2.click('[data-close]'); await s2.waitForTimeout(300);
  ok(await s2.$('#s-exam.on') !== null, 'saying no keeps the exam');
  await s2.click('#xSubmit'); await s2.click('#cfYes');
  await s2.waitForSelector('#s-done.on', { timeout: 8000 }); ok(true, 'submit still works through the history-aware dialog');

  console.log('page errors:', errors.length ? errors : 'none');
  ok(!errors.length, 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e.message.split('\n').slice(0, 4).join(' | ')); console.log(errors); process.exit(2); });
