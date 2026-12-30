// v1.9 student-side checks in a real browser: celebration only for a real success,
// result verdict, exam tools (flag, palette, text size), progress analysis, merit, dark mode.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
let pass = 0, fail = 0;
const ok = (c, m) => { if (c) pass++; else { fail++; console.log('FAIL:', m); } };
const SHOTS = path.join(__dirname, 'shots-ux'); fs.mkdirSync(SHOTS, { recursive: true });
const { S, ME, errors, newPage } = require('./ux-seed')();
const confettiOn = p => p.evaluate(() => !!document.querySelector('canvas.confetti'));
const shot = async (page, n, full) => { await page.waitForTimeout(350); return page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: !!full }); };

(async () => {
  const browser = await chromium.launch(Object.assign({ args: ['--no-sandbox'] }, process.env.CHROME_PATH !== '' && fs.existsSync('/usr/bin/google-chrome') ? { executablePath: '/usr/bin/google-chrome' } : {}));
  const phone = { serviceWorkers: 'block', viewport: { width: 390, height: 820 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
  const ctx = await browser.newContext(phone);
  await ctx.addInitScript(a => { if (!localStorage.getItem('mockAuth')) localStorage.setItem('mockAuth', JSON.stringify(a)); if (!localStorage.getItem('dr_theme')) localStorage.setItem('dr_theme', '"light"'); }, { uid: ME.uid, email: ME.email });
  const p = await newPage(ctx);

  // tiers, as pure logic
  await p.goto('https://app.test/');
  await p.waitForSelector('#s-dash.on');
  const tiers = await p.evaluate(() => [
    DR.Fx.tier({ score: 1, fullMarks: 10, pass: false, rank: 2 }),          // failed but a "rank" slipped in → still fail
    DR.Fx.tier({ score: 2, fullMarks: 10, pass: null, rank: 3 }),           // no pass rule, 20% → low
    DR.Fx.tier({ score: 9, fullMarks: 10, pass: true, rank: 1 }),
    DR.Fx.tier({ score: 7, fullMarks: 10, pass: true, rank: 8 }),
    DR.Fx.tier({ score: 7, fullMarks: 10, pass: true }),
    DR.Fx.tier({ score: 4.5, fullMarks: 10, pass: null }),
    DR.Fx.tier({ score: 9, fullMarks: 10, pass: true, rank: 1, practice: true })]);
  ok(JSON.stringify(tiers) === '["fail","low","top3","top10","good","ok","good"]', 'tiers ' + JSON.stringify(tiers));
  ok(/শুভ|স্বাগতম/.test(await p.textContent('#dHello')), 'greeting');
  ok(/গড়/.test(await p.textContent('#dQuick')), 'quick stats in hero');
  await shot(p, '01-dashboard', true);

  // failed exam → no confetti, encouragement
  await p.click('[data-res="mt2"]');
  await p.waitForSelector('#rmBody .verdict');
  await p.waitForTimeout(900);
  ok(!(await confettiOn(p)), 'no confetti on a failed result');
  ok(await p.$('#rmBody .verdict.v-soft') !== null, 'soft verdict on fail');
  ok(/দুর্বল|নেগেটিভ|কাটা/.test(await p.textContent('#rmBody .verdict')), 'fail verdict has tips');
  await shot(p, '02-result-fail');
  await p.click('[data-close]');

  // 6th place → medium confetti, no banner
  await p.click('[data-res="mt3"]');
  await p.waitForFunction(() => /মেধাক্রম/.test(document.getElementById('rmBody').textContent));
  await p.waitForTimeout(300);
  ok(await confettiOn(p), 'confetti for a top-10 place');
  ok(!(await p.$('.cele')), 'no medal banner for 6th');
  await p.waitForTimeout(4000);
  await p.click('[data-close]');

  // 1st place → long rain + banner
  await p.click('[data-res="mt1"]');
  await p.waitForSelector('.cele');
  await p.waitForTimeout(1200);
  ok(await confettiOn(p), 'confetti for 1st place');
  ok(/১ম স্থান/.test(await p.textContent('.cele')), 'medal banner says 1st');
  await shot(p, '03-result-first');
  await p.waitForTimeout(4200);
  ok(await confettiOn(p), 'top-3 confetti still going after 5 s (long celebration)');
  await p.waitForTimeout(3500);
  ok(!(await confettiOn(p)) && !(await p.$('.cele')), 'celebration ends by itself');
  await p.click('[data-close]');

  // progress: stats, goal, smart analysis
  await p.click('#dTabs [data-t="progress"]');
  await p.waitForSelector('#dProgress .ins');
  ok((await p.$$('#dProgress .stats.s4 .stat')).length === 4, 'four stats');
  await p.click('#goalSet'); await p.fill('#gIn', '80'); await p.click('#gOk');
  await p.waitForSelector('#dProgress .gbar');
  ok(/লক্ষ্য/.test(await p.textContent('#dProgress')), 'goal saved and shown');
  await shot(p, '04-progress', true);

  // merit: find me
  await p.goto('https://app.test/mt3/merit');
  await p.waitForSelector('#s-merit.on');
  ok(!(await p.isHidden('#mFind')), 'find-me button');
  await p.click('#mFind');
  ok(await p.$('#mMe') !== null, 'my row marked');
  await p.waitForTimeout(3800);
  // merit of the failed exam: no celebration
  await p.goto('https://app.test/mt2/merit');
  await p.waitForSelector('#s-merit.on'); await p.waitForTimeout(700);
  ok(!(await confettiOn(p)), 'no confetti on merit list when I failed');
  await shot(p, '05-merit-failed', true);

  // portal search of the failed exam
  await p.goto('https://app.test/result');
  await p.waitForSelector('#s-portal.on');
  await p.selectOption('#pExam', 'mt2'); await p.fill('#pPhone', ME.phone); await p.click('#pBtn');
  await p.waitForSelector('#pOut .verdict'); await p.waitForTimeout(700);
  ok(!(await confettiOn(p)), 'no confetti in result search when failed');

  // review counts
  await p.goto('https://app.test/mt2/review');
  await p.waitForSelector('#s-review.on');
  const tabs = await p.textContent('#rvTabs');
  ok(/ভুল\s*৪/.test(tabs) && /বাদ\s*২/.test(tabs), 'review tab counts: ' + tabs);
  await p.click('#rvTabs [data-f="wrong"] .tc');
  ok((await p.$$('#rvList .q')).length === 4, 'clicking the count still filters');

  // exam paper tools
  await p.goto('https://app.test/live');
  await p.waitForSelector('#s-join.on');
  await p.check('#jAgree'); await p.click('#jStart');
  await p.waitForSelector('#s-exam.on');
  await p.click('.opt[data-q="0"][data-o="1"]');
  await p.click('.opt[data-q="1"][data-o="2"]');
  await p.click('[data-flag="1"]'); await p.click('[data-flag="3"]');
  ok(await p.$eval('#q1', e => e.classList.contains('flagged')), 'question flagged');
  await p.click('[data-clear="0"]');
  ok(!(await p.$eval('#q0', e => e.classList.contains('answered'))), 'answer cleared');
  await p.click('.opt[data-q="0"][data-o="0"]');
  ok(/🚩২/.test(await p.textContent('#xPalCnt')), 'flag count on list button');
  await shot(p, '06-paper');
  await p.click('#xPalBtn');
  await p.waitForSelector('.pallgd');
  ok((await p.$$('.pal a.flag')).length === 2, 'palette shows flags');
  await p.click('[data-fs="1"]');
  ok(await p.evaluate(() => document.body.classList.contains('fs1')), 'larger text');
  await shot(p, '07-palette');
  await p.click('#palNext');
  await p.click('#xSubmit');
  await p.waitForSelector('#cfYes');
  ok(/পরে দেখব/.test(await p.textContent('#modalBox')), 'submit dialog lists flagged');
  await shot(p, '08-submit-confirm');
  await p.click('[data-close]');
  const saved = await p.evaluate(() => { for (const k in localStorage) if (k.indexOf('dra_') === 0) return JSON.parse(localStorage[k]); });
  ok(saved && saved.flag && saved.flag.q1 && saved.flag.q3, 'flags kept on the phone');

  // dark mode
  const d = await newPage(ctx);
  await d.goto('https://app.test/');
  await d.waitForSelector('#s-dash.on');
  await d.evaluate(() => { document.body.classList.remove('fs1'); });
  await d.click('#themeBtn');
  ok(await d.evaluate(() => document.documentElement.classList.contains('dark')), 'dark on');
  await shot(d, '09-dark-dashboard', true);
  await d.click('[data-res="mt2"]'); await d.waitForSelector('#rmBody .verdict');
  await shot(d, '10-dark-result');
  await d.click('[data-close]');
  await d.click('#dTabs [data-t="progress"]'); await d.waitForSelector('#dProgress .ins');
  await shot(d, '11-dark-progress', true);
  await d.reload(); await d.waitForSelector('#s-dash.on');
  ok(await d.evaluate(() => document.documentElement.classList.contains('dark')), 'dark remembered');

  console.log('page errors:', errors.length ? errors : 'none');
  ok(!errors.length, 'no page errors');
  console.log(`\n${pass} passed, ${fail} failed`);
  await browser.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.log('CRASH', e.message.split('\n').slice(0, 4).join(' | ')); console.log('errors', errors); process.exit(2); });
