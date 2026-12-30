/* Celebration (confetti, medals) and the small charts used on student and admin pages. */
(function () {
  'use strict';
  var DR = window.DR, esc = DR.esc, bn = DR.bn;
  var F = DR.Fx = {}, seen = {};

  // ───────── confetti for the top ranks ─────────
  F.medal = function (r) { return r >= 1 && r <= 3 ? '<span class="medal">' + ['🥇', '🥈', '🥉'][r - 1] + '</span> ' : ''; };
  F.celebrate = function (x, r) {                 // once per exam per page load; top 10 only
    if (!r || !r.rank || r.rank > 10 || r.practice) return;
    var k = (x && (x._id || x.slug)) + ':' + r.rank; if (seen[k]) return; seen[k] = 1;
    F.confetti(r.rank <= 3 ? 170 : 80);
  };
  F.confetti = function (n) {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var c = document.createElement('canvas'), g = c.getContext('2d'), W = c.width = innerWidth, H = c.height = innerHeight;
    c.className = 'confetti'; document.body.appendChild(c);
    var col = ['#1a6fd1', '#16a34a', '#f59e0b', '#dc2626', '#7c3aed', '#0ea5e9'], p = [], t0 = performance.now(), last = t0;
    for (var i = 0; i < n; i++) p.push({ x: W * (i % 2 ? 1 : 0), y: H * .6, vx: (i % 2 ? -1 : 1) * (80 + Math.random() * W * .7), vy: -(300 + Math.random() * H * .8), s: 5 + Math.random() * 6, a: Math.random() * 6, w: (Math.random() - .5) * 12, c: col[i % col.length] });
    (function frame(t) {
      var dt = Math.max(0, Math.min(.05, (t - last) / 1000)), age = (t - t0) / 1000; last = t;
      g.clearRect(0, 0, W, H); g.globalAlpha = Math.max(0, Math.min(1, 4 - age));
      p.forEach(function (o) {
        o.vy += 620 * dt; o.vx *= 1 - .9 * dt; o.x += o.vx * dt; o.y += Math.min(o.vy, 240) * dt; o.a += o.w * dt;
        g.save(); g.translate(o.x, o.y); g.rotate(o.a); g.fillStyle = o.c; g.fillRect(-o.s / 2, -o.s / 3, o.s, o.s * .66); g.restore();
      });
      if (age < 4) requestAnimationFrame(frame); else c.remove();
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
