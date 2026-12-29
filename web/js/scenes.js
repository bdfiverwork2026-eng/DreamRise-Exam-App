/* Animated waiting scenes (hand-made SVG, no external files — works offline in the app). */
(function () {
  'use strict';
  var DR = window.DR;
  var NAVY = '#0f1f3d', BLUE = '#1a6fd1', SKY = '#dbe7f7', AMBER = '#f59e0b', GREEN = '#16a34a', SKIN = '#e9b98f';

  function paper(id, extra) {
    return '<g id="' + id + '"' + (extra || '') + '><rect x="-11" y="-14" width="22" height="28" rx="3" fill="#fff" stroke="' + BLUE + '" stroke-width="1.6"/>' +
      '<line x1="-6" y1="-6" x2="6" y2="-6" stroke="' + SKY + '" stroke-width="2.4"/><line x1="-6" y1="0" x2="6" y2="0" stroke="' + SKY + '" stroke-width="2.4"/>' +
      '<line x1="-6" y1="6" x2="2" y2="6" stroke="' + SKY + '" stroke-width="2.4"/></g>';
  }
  function student(x, y) {           // a student at a desk with a laptop
    return '<g transform="translate(' + x + ',' + y + ')">' +
      '<rect x="-70" y="58" width="140" height="8" rx="4" fill="' + NAVY + '"/>' +                       // desk
      '<rect x="-60" y="66" width="6" height="40" fill="' + NAVY + '"/><rect x="54" y="66" width="6" height="40" fill="' + NAVY + '"/>' +
      '<path d="M18 -2 q22 -4 26 18 l4 42 h-60 l4 -40 q4 -18 26 -20z" fill="' + BLUE + '"/>' +              // body
      '<circle cx="22" cy="-22" r="16" fill="' + SKIN + '"/>' +                                            // head
      '<path d="M6 -26 q2 -18 18 -16 q14 0 14 14 q-8 -8 -20 -4 q-6 2 -12 6z" fill="#23262e"/>' +             // hair
      '<path d="M4 20 q-14 18 -30 30" stroke="' + SKIN + '" stroke-width="7" fill="none" stroke-linecap="round"/>' + // arm
      '<g class="s-float"><rect x="-52" y="18" width="50" height="34" rx="4" fill="' + NAVY + '"/>' +       // laptop screen
      '<rect x="-48" y="22" width="42" height="26" rx="2" fill="#fff" class="s-blinkscr"/>' +
      '<rect x="-44" y="27" width="28" height="3" rx="1.5" fill="' + SKY + '" class="s-type"/>' +
      '<rect x="-44" y="34" width="20" height="3" rx="1.5" fill="' + SKY + '" class="s-type" style="animation-delay:.4s"/>' +
      '<rect x="-44" y="41" width="24" height="3" rx="1.5" fill="' + SKY + '" class="s-type" style="animation-delay:.8s"/></g>' +
      '<rect x="-58" y="52" width="62" height="6" rx="2" fill="#2a3b5f"/>' +                              // laptop base
      '</g>';
  }
  function cloud(x, y) {
    return '<g transform="translate(' + x + ',' + y + ')"><g class="s-float">' +
      '<path d="M-38 10 a16 16 0 0 1 4 -31 a22 22 0 0 1 42 -6 a18 18 0 0 1 30 18 a14 14 0 0 1 -4 27 z" fill="' + SKY + '" stroke="' + BLUE + '" stroke-width="2"/>' +
      '<rect x="-14" y="-10" width="28" height="22" rx="3" fill="#fff" stroke="' + BLUE + '" stroke-width="1.6"/>' +
      '<circle cx="-7" cy="-2" r="2" fill="' + GREEN + '"/><circle cx="-1" cy="-2" r="2" fill="' + AMBER + '"/>' +
      '<line x1="-8" y1="5" x2="8" y2="5" stroke="' + SKY + '" stroke-width="2.4"/></g></g>';
  }

  var S = {};
  function traveller(path, delay) {
    return '<g opacity="0">' +
      '<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.12;.85;1" dur="2.4s" begin="' + delay + 's" repeatCount="indefinite"/>' +
      '<animateMotion dur="2.4s" begin="' + delay + 's" repeatCount="indefinite" path="' + path + '" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines=".45 .05 .55 .95"/>' +
      paper('', '').replace('<g id="">', '<g>') + '</g>';
  }
  S.fetch = function () {              // questions travel from the cloud to the student
    var path = 'M92 66 C 140 14, 205 22, 232 112';
    return '<svg viewBox="0 0 340 220" aria-hidden="true">' +
      '<ellipse cx="170" cy="206" rx="150" ry="9" fill="#e2e8f2"/>' +
      '<path d="' + path + '" fill="none" stroke="' + BLUE + '" stroke-width="2" class="s-dash" opacity=".55"/>' +
      '<circle cx="78" cy="70" r="14" fill="' + BLUE + '" opacity=".25" class="s-pulse"/>' +
      cloud(78, 70) +
      student(250, 98) +
      traveller(path, 0) + traveller(path, 0.8) + traveller(path, 1.6) +
      '</svg>';
  };
  S.grade = function () {              // answer sheet gets ticks, bars rise, gear turns
    var ticks = '', i;
    for (i = 0; i < 4; i++) {
      var y = 52 + i * 30;
      ticks += '<rect x="58" y="' + (y - 7) + '" width="70" height="6" rx="3" fill="' + SKY + '"/>' +
        '<circle cx="146" cy="' + (y - 4) + '" r="9" fill="#fff" stroke="#cbd5e1" stroke-width="1.5"/>' +
        '<path d="M141 ' + (y - 4) + ' l4 4 l7 -8" fill="none" stroke="' + (i === 2 ? '#dc2626' : GREEN) + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" class="s-tick t' + (i + 1) + '"/>';
    }
    return '<svg viewBox="0 0 340 220" aria-hidden="true">' +
      '<ellipse cx="170" cy="206" rx="150" ry="9" fill="#e2e8f2"/>' +
      '<g class="s-float"><rect x="40" y="22" width="130" height="170" rx="10" fill="#fff" stroke="' + NAVY + '" stroke-width="2"/>' +
      '<rect x="40" y="22" width="130" height="18" rx="9" fill="' + NAVY + '"/>' + ticks + '</g>' +
      '<g transform="translate(196,40)"><rect x="0" y="0" width="112" height="120" rx="12" fill="#fff" stroke="#cbd5e1" stroke-width="1.5"/>' +
      '<rect x="16" y="40" width="16" height="66" rx="3" fill="' + BLUE + '" class="s-bar"/>' +
      '<rect x="40" y="60" width="16" height="46" rx="3" fill="' + SKY + '" class="s-bar b2"/>' +
      '<rect x="64" y="28" width="16" height="78" rx="3" fill="' + GREEN + '" class="s-bar b3"/>' +
      '<rect x="88" y="52" width="16" height="54" rx="3" fill="' + AMBER + '" class="s-bar b4"/></g>' +
      '<g transform="translate(286,176)"><g class="s-spin"><circle r="16" fill="' + NAVY + '"/>' +
      [0, 45, 90, 135].map(function (a) { return '<rect x="-3.5" y="-22" width="7" height="44" rx="2" fill="' + NAVY + '" transform="rotate(' + a + ')"/>'; }).join('') +
      '<circle r="6" fill="#fff"/></g></g>' +
      '</svg>';
  };
  S.save = function () {               // answers fly up from the phone to the cloud
    var up = function (cls, x) { return '<g transform="translate(' + x + ',132)"><g class="s-up ' + cls + '">' + paper('', '').replace('<g id="">', '<g transform="scale(.8)">') + '</g></g>'; };
    return '<svg viewBox="0 0 340 220" aria-hidden="true">' +
      '<ellipse cx="170" cy="206" rx="150" ry="9" fill="#e2e8f2"/>' +
      cloud(170, 46) +
      up('', 150) + up('u2', 172) + up('u3', 194) +
      '<g transform="translate(140,120)"><rect width="60" height="84" rx="10" fill="' + NAVY + '"/><rect x="5" y="9" width="50" height="62" rx="4" fill="#fff"/>' +
      '<circle cx="30" cy="40" r="12" fill="none" stroke="' + GREEN + '" stroke-width="3"/><path d="M24 40 l4 4 l8 -9" fill="none" stroke="' + GREEN + '" stroke-width="3" stroke-linecap="round"/>' +
      '<circle cx="30" cy="77" r="3" fill="#475569"/></g>' +
      '</svg>';
  };
  S.dash = function () {               // skeleton of the dashboard
    var c = function (w) { return '<div class="sk" style="width:' + w + '%"></div>'; };
    return '<div class="hero" style="opacity:.75">' + c(55).replace('sk"', 'sk" ') + c(35) + '</div>' +
      '<div class="card">' + c(48) + c(100) + c(80) + '</div><div class="card">' + c(60) + c(92) + c(70) + '</div>';
  };

  DR.scene = function (kind, text, sub) {
    if (kind === 'dash') return S.dash() + '<p class="center mut small">' + DR.esc(text || 'লোড হচ্ছে…') + '</p>';
    return '<div class="scene">' + (S[kind] || S.fetch)() + '<p>' + DR.esc(text || 'লোড হচ্ছে…') + '</p>' +
      (sub ? '<div class="sub">' + DR.esc(sub) + '</div>' : '') + '</div>';
  };
})();
