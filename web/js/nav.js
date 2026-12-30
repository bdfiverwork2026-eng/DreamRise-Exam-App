/* Back button in the header, and a jump-to-question button that always stays in the corner. */
(function () {
  var push = history.pushState.bind(history);
  function depth() { return (history.state && history.state.i) || 0; }
  history.pushState = function (s, t, u) { s = Object.assign({}, s, { i: depth() + 1 }); var r = push(s, t, u); setTimeout(tick, 0); return r; };
  var rep = history.replaceState.bind(history);
  history.replaceState = function (s, t, u) { var r = rep(s, t, u); setTimeout(tick, 0); return r; };
  window.addEventListener('popstate', function () { setTimeout(tick, 0); });
  function $(i) { return document.getElementById(i); }

  var b = document.createElement('button');
  b.type = 'button'; b.className = 'backbtn noprint'; b.textContent = '←'; b.hidden = true;
  b.setAttribute('aria-label', 'আগের পাতায় ফিরে যান'); b.title = 'ফিরে যান';
  var home = $('homeLink'); home.parentNode.insertBefore(b, home);
  // where "back" leads when there is no in-app page behind us (a link opened directly, or a refresh)
  function parent(p) {
    var parts = p.split('/').filter(Boolean);
    if (!parts.length) return '';
    if (parts[0] === 'admin') return parts.length > 1 && (parts[1] === 'exam' || parts[1] === 'new') ? '/admin/exams' : '';
    return '/';
  }
  b.onclick = function () {
    var p = location.pathname.replace(/\/+$/, '') || '/', up = parent(p);
    if (window.DR.examRunning || (history.state && (history.state.practice || history.state.modal))) { history.back(); return; }
    if (depth() > 0) history.back(); else if (up) window.DR.go(up, true);
  };
  window.DR.parentPath = parent;

  // the screens are animated (transformed), which stops position:fixed from working inside them
  var pal = $('xPalBtn'); if (pal) document.body.appendChild(pal);
  // back to the top on long pages (not during the exam: the question list button sits there)
  var up = $('toTop'); if (up) up.onclick = function () { window.scrollTo({ top: 0, behavior: 'smooth' }); };
  function tick() {
    var p = location.pathname.replace(/\/+$/, '') || '/';
    b.hidden = !(window.DR.examRunning || (history.state && history.state.practice) || (depth() > 0 && p !== '/' && parent(p) !== '') || parent(p));
    var ex = $('s-exam'), inExam = !!(ex && ex.classList.contains('on'));
    if (pal) pal.classList.toggle('hide', !inExam);
    if (up) up.hidden = inExam || window.scrollY < 700 || document.getElementById('modal').classList.contains('on');
  }
  tick(); setInterval(tick, 250);
})();
