/* A visible "back" button on every page except home, admin and a running exam. */
(function () {
  var push = history.pushState.bind(history);
  function depth() { return (history.state && history.state.i) || 0; }
  history.pushState = function (s, t, u) { s = Object.assign({}, s, { i: depth() + 1 }); return push(s, t, u); };
  var b = document.createElement('button');
  b.type = 'button'; b.className = 'backfab noprint'; b.textContent = '← ফিরে যান'; b.hidden = true;
  b.onclick = function () { if (depth() > 0) history.back(); else window.DR.go('/'); };
  document.body.appendChild(b);
  setInterval(function () {
    var p = location.pathname, inner = p !== '/' || (history.state && history.state.practice);
    b.hidden = !inner || /^\/admin/.test(p) || !!(window.DR && window.DR.examRunning);
  }, 300);
})();
