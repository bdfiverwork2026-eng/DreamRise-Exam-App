/* Celebration (confetti only for a real success, encouragement otherwise) and the small charts used on student and admin pages. */
(function () {
  'use strict';
  var DR = window.DR, esc = DR.esc, bn = DR.bn;
  var F = DR.Fx = {}, seen = {};

  // ───────── celebration (only for a real success) ─────────
  // tier of one result:
  //   top3  → 1st/2nd/3rd: long confetti rain + medal banner
  //   top10 → 4th–10th: one medium burst
  //   good  → passed / 60%+ : a small sparkle
  //   ok    → middling: nothing
  //   low / fail → no celebration at all, only encouragement
  F.pct = function (r) { return r && r.fullMarks ? Math.max(0, r.score / r.fullMarks * 100) : 0; };
  F.tier = function (r) {
    if (!r || r.repeat) return 'none';
    var p = F.pct(r), rank = r.practice ? 0 : Number(r.rank) || 0;
    if (r.pass === false) return 'fail';                         // failed: never a celebration, whatever the position
    if (r.pass !== true && p < 33) return 'low';                  // no pass rule set: below 33% counts as not passed
    if (rank >= 1 && rank <= 3) return 'top3';
    if (rank >= 1 && rank <= 10) return 'top10';
    if (r.pass === true || p >= 60) return 'good';
    return 'ok';
  };
  F.medal = function (r) { return r >= 1 && r <= 3 ? '<span class="medal">' + ['🥇', '🥈', '🥉'][r - 1] + '</span> ' : ''; };
  var PLACE = ['১ম', '২য়', '৩য়'];
  F.celebrate = function (x, r) {                 // once per exam and tier per page load
    var t = F.tier(r); if (t === 'none' || t === 'ok' || t === 'low' || t === 'fail') return;
    var k = (x && (x._id || x.slug)) + ':' + t + ':' + (r.rank || ''); if (seen[k]) return; seen[k] = 1;
    if (t === 'top3') { F.banner(r.rank); F.confetti(r.rank === 1 ? 260 : 200, { rain: true, dur: 7.5 }); }
    else if (t === 'top10') F.confetti(90, { dur: 3.6 });
    else F.confetti(36, { dur: 2.2, small: true });
  };
  F.banner = function (rank) {
    var old = document.querySelector('.cele'); if (old) old.remove();
    var b = document.createElement('div'); b.className = 'cele'; b.setAttribute('role', 'status');
    b.innerHTML = '<div class="cele-in"><div class="cele-medal">' + ['🥇', '🥈', '🥉'][rank - 1] + '</div><b>অভিনন্দন!</b><span>মেধাতালিকায় ' + PLACE[rank - 1] + ' স্থান</span><small>ছুঁয়ে বন্ধ করো</small></div>';
    b.onclick = function () { b.classList.add('out'); setTimeout(function () { b.remove(); }, 300); };
    document.body.appendChild(b);
    setTimeout(function () { if (b.parentNode) b.onclick(); }, 7000);
  };
  // encouragement under a result that did not go well (no confetti)
  F.verdict = function (r, x) {
    var t = F.tier(r), p = F.pct(r);
    if (t === 'none') return '';
    var M = {
      top3: ['gold', '🏆', 'অসাধারণ! মেধাতালিকায় ' + PLACE[(r.rank || 1) - 1] + ' স্থান', 'এই ধারাটা ধরে রাখো।'],
      top10: ['win', '🎉', 'দারুণ! সেরা দশে আছ (' + bn(r.rank || '') + ')', 'আর একটু হলেই পদক।'],
      good: ['win', '👏', r.pass === true ? 'অভিনন্দন, পাস করেছ!' : 'ভালো করেছ!', 'নম্বর ' + DR.num(p) + '% — ভুলগুলো দেখে নিলে আরও বাড়বে।'],
      ok: ['mid', '👍', 'চলনসই — আর একটু চেষ্টা', 'নম্বর ' + DR.num(p) + '%। দুর্বল সাবজেক্টগুলো আগে ঝালাই করো।'],
      low: ['soft', '💪', 'এবার হয়নি, পরের বার হবে', 'নম্বর ' + DR.num(p) + '%। নিচের পরামর্শগুলো কাজে লাগাও।'],
      fail: ['soft', '💪', 'এবার পাস হয়নি — হাল ছেড়ো না', 'প্রতিটা ভুল থেকেই শেখা যায়। নিচের পরামর্শ দেখো।']
    }[t];
    var tips = [];
    if (t === 'low' || t === 'fail' || t === 'ok') {
      var weak = DR.weak([r], 60);
      if (weak.length) tips.push('দুর্বল: <b>' + weak.map(function (z) { return esc(z.t); }).join(', ') + '</b> — এগুলো আগে পড়ো।');
      var neg = x && Number(x.negMark) > 0 ? r.wrong * Number(x.negMark) : 0;
      if (neg >= 1) tips.push('ভুল উত্তরে কাটা গেছে <b>' + DR.num(neg) + '</b> নম্বর — নিশ্চিত না হলে অনুমানে দাগিয়ো না।');
      if (r.blank && r.correct + r.wrong + r.blank && r.blank / (r.correct + r.wrong + r.blank) > .3) tips.push('<b>' + bn(r.blank) + 'টি</b> প্রশ্ন বাদ গেছে — সময় ভাগ করে পড়ার অভ্যাস করো।');
      if (x && DR.keyOpen(x) && r.wrong + r.blank) tips.push('উত্তরপত্র খোলা আছে — "🎯 ভুলগুলো অনুশীলন" দিয়ে আবার চেষ্টা করো।');
    }
    return '<div class="verdict v-' + M[0] + '"><div class="vi">' + M[1] + '</div><div><b>' + M[2] + '</b><span>' + M[3] + '</span>' +
      (tips.length ? '<ul>' + tips.map(function (z) { return '<li>' + z + '</li>'; }).join('') + '</ul>' : '') + '</div></div>';
  };
  // a ring that shows the percentage
  F.ring = function (p, label) {
    p = Math.max(0, Math.min(100, p)); var C = 2 * Math.PI * 34, col = p >= 60 ? '#16a34a' : p >= 33 ? '#f59e0b' : '#dc2626';
    return '<svg class="pring" viewBox="0 0 84 84" role="img" aria-label="' + DR.num(p) + '%"><circle cx="42" cy="42" r="34" class="bg"/>' +
      '<circle cx="42" cy="42" r="34" class="fg" stroke="' + col + '" stroke-dasharray="' + C.toFixed(1) + '" stroke-dashoffset="' + (C * (1 - p / 100)).toFixed(1) + '"/>' +
      '<text x="42" y="44" text-anchor="middle" class="pv">' + DR.num(Math.round(p)) + '%</text><text x="42" y="58" text-anchor="middle" class="pl">' + esc(label || 'নম্বর') + '</text></svg>';
  };
  // opts: rain (fall from the top for dur seconds), dur, small
  F.confetti = function (n, opts) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    opts = opts || {};
    var dur = opts.dur || 4, c = document.createElement('canvas'), g = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
    c.className = 'confetti'; document.body.appendChild(c);
    var col = ['#1a6fd1', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0ea5e9', '#facc15', '#ec4899'], p = [], t0 = performance.now(), last = t0;
    function burst(i, side) {
      return { x: side ? W : 0, y: H * .62, vx: (side ? -1 : 1) * (80 + Math.random() * W * .7), vy: -(300 + Math.random() * H * .8), s: 5 + Math.random() * 6, a: Math.random() * 6, w: (Math.random() - .5) * 12, c: col[i % col.length], born: 0, sway: 0 };
    }
    function drop(i) {
      return { x: Math.random() * W, y: -20 - Math.random() * 40, vx: (Math.random() - .5) * 60, vy: 60 + Math.random() * 120, s: 6 + Math.random() * 7, a: Math.random() * 6, w: (Math.random() - .5) * 8, c: col[i % col.length], born: Math.random() * (dur - 2), sway: Math.random() * 6, rain: 1 };
    }
    if (opts.small) for (var j = 0; j < n; j++) p.push({ x: W / 2 + (Math.random() - .5) * 60, y: H * .42, vx: (Math.random() - .5) * 520, vy: -(220 + Math.random() * 360), s: 4 + Math.random() * 4, a: 0, w: (Math.random() - .5) * 10, c: col[j % col.length], born: 0, sway: 0 });
    else for (var i = 0; i < n; i++) p.push(opts.rain && i % 3 ? drop(i) : burst(i, i % 2));
    (function frame(t) {
      var dt = Math.max(0, Math.min(.05, (t - last) / 1000)), age = (t - t0) / 1000; last = t;
      g.clearRect(0, 0, W, H); g.globalAlpha = Math.max(0, Math.min(1, (dur - age) * 1.2));
      p.forEach(function (o) {
        if (age < o.born) return;
        if (o.rain) { o.x += (o.vx + Math.sin(age * 2 + o.sway) * 40) * dt; o.y += o.vy * dt; if (o.y > H + 20 && age < dur - 1.5) { o.y = -20; o.x = Math.random() * W; } }
        else { o.vy += 620 * dt; o.vx *= 1 - .9 * dt; o.x += o.vx * dt; o.y += Math.min(o.vy, 240) * dt; }
        o.a += o.w * dt;
        g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.fillStyle = o.c; g.fillRect(-o.s / 2, -o.s / 3, o.s, o.s * .66); g.restore();
      });
      if (age < dur) requestAnimationFrame(frame); else c.remove();
    })(t0);
  };

  // ───────── charts ─────────
  // how many students are in each 10% band
  F.histogram = function (pcts) {
    var c = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0], small = innerWidth < 600, W = small ? 360 : 640, H = small ? 200 : 230, L = small ? 0 : 8, B = 44, T = 24, gap = small ? 3 : 5, bw = (W - L * 2) / 10;
    pcts.forEach(function (p) { c[Math.max(0, Math.min(9, Math.floor(p / 10)))]++; });
    var max = Math.max.apply(null, c) || 1, base = H - B;
    return '<svg class="chart' + (small ? ' csm' : '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="নম্বরের বণ্টন">' + c.map(function (n, i) {
      var h = n ? Math.max(3, n / max * (base - T)) : 0, x = L + i * bw + gap, w = bw - gap * 2, y = base - h, r = Math.min(4, h);
      var name = bn(i * 10) + '–' + bn(i === 9 ? 100 : i * 10 + 9);
      return '<g><title>' + name + '%: ' + bn(n) + ' জন</title><rect x="' + (x - gap) + '" y="0" width="' + bw + '" height="' + base + '" fill="transparent"/>' +
        (n ? '<path class="cbar" d="M' + x + ' ' + base + 'V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V' + base + 'Z"/><text x="' + (x + w / 2) + '" y="' + (y - 6) + '" text-anchor="middle" class="cval">' + bn(n) + '</text>' : '') +
        '<text x="' + (x + w / 2) + '" y="' + (base + 18) + '" text-anchor="middle">' + name + '</text></g>';
    }).join('') + '<line x1="' + L + '" x2="' + (W - L) + '" y1="' + base + '" y2="' + base + '" stroke="#cbd5e1"/><text x="' + W / 2 + '" y="' + (H - 6) + '" text-anchor="middle">নম্বর (%) · বারের ওপরে কতজন</text></svg>';
  };
  // my score against everyone's average: [{name, me, avg|null}] oldest first
  F.lines = function (pts) {
    var W = 360, H = 170, L = 30, R = 12, T = 12, B = 22, n = pts.length, hasAvg = pts.filter(function (p) { return p.avg !== null; }).length > 1;
    function X(i) { return L + i * (W - L - R) / (n - 1); }
    function Y(v) { return H - B - Math.min(100, v) / 100 * (H - T - B); }
    function path(k) { var on = false; return pts.map(function (p, i) { if (p[k] === null) { on = false; return ''; } var s = (on ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[k]).toFixed(1); on = true; return s; }).join(''); }
    var band = (W - L - R) / (n - 1);
    return (hasAvg ? '<div class="lgd"><span><i class="l1"></i>তুমি</span><span><i class="l2"></i>সবার গড়</span></div>' : '') +
      '<svg class="chart" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="নম্বরের ধারা">' +
      [0, 50, 100].map(function (g) { return '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(g) + '" y2="' + Y(g) + '" stroke="#e2e8f0"/><text x="' + (L - 6) + '" y="' + (Y(g) + 4) + '" text-anchor="end">' + bn(g) + '</text>'; }).join('') +
      (hasAvg ? '<path d="' + path('avg') + '" fill="none" stroke="#b45309" stroke-width="2" stroke-dasharray="5 4"/>' : '') +
      '<path d="' + path('me') + '" fill="none" stroke="#1a6fd1" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>' +
      pts.map(function (p, i) {
        return '<g><title>' + esc(p.name) + ' — তুমি ' + DR.num(p.me) + '%' + (p.avg !== null ? ', গড় ' + DR.num(p.avg) + '%' : '') + '</title><rect x="' + (X(i) - band / 2) + '" y="0" width="' + band + '" height="' + H + '" fill="transparent"/>' +
          '<circle cx="' + X(i) + '" cy="' + Y(p.me) + '" r="4.5" fill="#1a6fd1" stroke="#fff" stroke-width="2"/></g>';
      }).join('') + '<text x="' + L + '" y="' + (H - 4) + '">পুরোনো</text><text x="' + (W - R) + '" y="' + (H - 4) + '" text-anchor="end">সবশেষ</text></svg>';
  };
  // horizontal bars: [{t, p, note}]
  F.bars = function (rows) {
    return rows.map(function (z) { return '<div class="small"><b>' + esc(z.t) + '</b> · ' + DR.num(z.p) + '%' + (z.note ? ' <span class="mut">' + esc(z.note) + '</span>' : '') + '</div><div class="bar"><i style="width:' + Math.max(0, Math.min(100, z.p)) + '%"></i></div>'; }).join('');
  };
})();
