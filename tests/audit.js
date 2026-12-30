// Layout sweep: every admin and student screen at phone, tablet and desktop width; reports sideways
// overflow and page errors. SHOT=1 also saves full-page screenshots to tests/shots-audit/.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { ME, errors, newPage } = require('./ux-seed')();
const OUT = path.join(__dirname, 'shots-audit'); fs.mkdirSync(OUT, { recursive: true });
const W = [[360, 740, 'phone'], [768, 1000, 'tablet'], [1280, 860, 'desk']];
(async () => {
  const b = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, fs.existsSync('/usr/bin/google-chrome') && process.env.CHROME_PATH !== '' ? { executablePath: '/usr/bin/google-chrome' } : {}));
  const over = [];
  for (const [w, h, n] of W) {
    const ctx = await b.newContext({ serviceWorkers: 'block', viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 700, hasTouch: w < 700 });
    const p = await newPage(ctx);
    const check = async (tag) => { await p.waitForTimeout(500); const o = await p.evaluate(() => { const vw = document.documentElement.clientWidth; let m = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw; document.querySelectorAll('#main *').forEach(e => { const r = e.getBoundingClientRect(); if (r.width && r.right - vw > m && getComputedStyle(e).position !== 'fixed' && !e.closest('.tblw')) m = r.right - vw; }); return Math.round(m); }); if (o > 1) over.push(n + ':' + tag + ' +' + o + 'px'); if (process.env.SHOT) await p.screenshot({ path: path.join(OUT, n + '-' + tag + '.png'), fullPage: true }); };
    await p.goto('https://app.test/admin'); await p.waitForSelector('#s-alogin.on'); await check('alogin');
    await p.fill('#aEmail', 'boss@dr.com'); await p.fill('#aPass', 'secret123'); await p.click('#aBtn');
    await p.waitForSelector('#aTabs'); await check('a-exams');
    for (const t of ['students', 'batches', 'guests', 'notices', 'report', 'bank', 'settings']) { await p.click('#aTabs [data-t="' + t + '"]'); await p.waitForTimeout(700); await check('a-' + t); }
    await p.click('#aTabs [data-t="exams"]'); await p.waitForTimeout(400);
    await p.click('[data-ex="mt1"][data-op="results"]'); await p.waitForSelector('#rsBack'); await check('a-results');
    await p.click('#rsBack'); await p.waitForSelector('#exNew');
    for (const v of ['stats', 'marks', 'weak', 'edit']) { await p.goto('https://app.test/admin/exam/mt1/' + v); await p.waitForTimeout(1300); await check('a-' + v); }
    await p.goto('https://app.test/admin/new'); await p.waitForTimeout(900); await check('a-new');
    await p.goto('https://app.test/admin/students'); await p.waitForTimeout(900); await p.click('tr[data-uid]'); await p.waitForTimeout(400); await check('a-student-modal');
    await p.evaluate(() => localStorage.setItem('mockAuth', JSON.stringify({ uid: 'uA', email: '01712345678@student.dreamrise.app' })));
    for (const [u, t] of [['/', 'dash'], ['/mt1/review', 'review'], ['/mt1/merit', 'merit'], ['/result', 'portal'], ['/live', 'join'], ['/nope', 'notfound']]) { await p.goto('https://app.test' + u); await p.waitForTimeout(1200); await check('s-' + t); }
    await ctx.close();
  }
  console.log('overflow:', over.length ? over : 'none');
  console.log('errors:', errors.length ? errors : 'none');
  await b.close();
})().catch(e => { console.log('CRASH', e.message.split('\n').slice(0, 3).join(' | ')); process.exit(2); });
