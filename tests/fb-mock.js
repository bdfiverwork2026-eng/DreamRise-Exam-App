/* Browser stand-in for web/js/fb.js: same API, but data lives in the Node test harness
   (window.__fs / window.__hub are exposed by Playwright). */
(function () {
  'use strict';
  var C = window.DR_CONFIG || {}, auth = JSON.parse(localStorage.getItem('mockAuth') || 'null'), subs = [];
  function conv(v) {
    if (v === null || v === undefined) return v;
    if (typeof v === 'object' && '__ts' in v) return v.__ts;
    if (Array.isArray(v)) return v.map(conv);
    if (typeof v === 'object') { var o = {}; for (var k in v) o[k] = conv(v[k]); return o; }
    return v;
  }
  function call(op, args) {
    return window.__fs(JSON.stringify({ op: op, args: args, auth: auth })).then(function (txt) {
      var r = JSON.parse(txt);
      if (r.error) { var e = new Error(r.error); e.code = r.code || 'unknown'; throw e; }
      return r.value;
    });
  }
  function setAuth(a) { auth = a; localStorage.setItem('mockAuth', JSON.stringify(a)); subs.forEach(function (cb) { cb(a ? { uid: a.uid, email: a.email || '', anon: !!a.anon } : null); }); }
  window.API = {
    init: function () { API.ready = true; return true; },
    onAuth: function (cb) { subs.push(cb); setTimeout(function () { cb(auth ? { uid: auth.uid, email: auth.email || '', anon: !!auth.anon } : null); }, 0); },
    user: function () { return auth ? { uid: auth.uid, email: auth.email || '', anon: !!auth.anon } : null; },
    signIn: function (email, pass) { return call('signIn', [email, pass]).then(function (a) { setAuth(a); return a.uid; }); },
    signUp: function (email, pass) { return call('signUp', [email, pass]).then(function (a) { setAuth(a); return a.uid; }); },
    signInAnon: function () { return call('anon', []).then(function (a) { setAuth(a); return a.uid; }); },
    signOut: function () { setAuth(null); return Promise.resolve(); },
    idToken: function () { return Promise.resolve(auth ? 'tok_' + auth.uid : ''); },
    ts: function (ms) { return { __ts: Number(ms) }; },
    now: function () { return { __now: 1 }; },
    del: function () { return { __del: 1 }; },
    get: function (p) { return call('get', [p]).then(conv); },
    set: function (p, d, m) { return call('set', [p, d, !!m]); },
    update: function (p, d) { return call('update', [p, d]); },
    remove: function (p) { return call('remove', [p]); },
    query: function (c, w, o, l) { return call('query', [c, w || [], o || null, l || 0]).then(conv); },
    listen: function (p, cb) {
      var stop = false, last = '';
      (function poll() {
        if (stop) return;
        call('get', [p]).then(function (d) { var s = JSON.stringify(d); if (s !== last) { last = s; cb(conv(d)); } }, function () {}).then(function () { setTimeout(poll, 400); });
      })();
      return function () { stop = true; };
    },
    batch: function (ops) { return call('batch', [ops]); },
    newId: function () { return 'id' + Math.random().toString(36).slice(2, 12); },
    hub: function (action, data) { return window.__hub(JSON.stringify({ action: action, data: data || {}, uid: auth ? auth.uid : '' })).then(JSON.parse); },
    hubBeacon: function (a, d) { API.hub(a, d).catch(function () {}); }
  };
})();
