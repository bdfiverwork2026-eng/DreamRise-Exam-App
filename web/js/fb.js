/* Data layer: the only file that talks to Firebase. Everything else uses API.*
   (tests swap this file for an in-memory version with the same functions). */
(function () {
  'use strict';
  var C = window.DR_CONFIG || {}, app, auth, db, FV, TS;

  function conv(v) {                      // Firestore values → plain JS (Timestamps → ms)
    if (v === null || v === undefined) return v;
    if (TS && v instanceof TS) return v.toMillis();
    if (Array.isArray(v)) return v.map(conv);
    if (typeof v === 'object') { var o = {}; for (var k in v) o[k] = conv(v[k]); return o; }
    return v;
  }
  function err(e) {
    var code = (e && e.code) || 'unknown';
    var x = new Error(e && e.message || code); x.code = code.replace(/^(auth|firestore)\//, ''); return x;
  }
  function ref(path) { return db.doc(path); }

  var API = window.API = {
    ready: false,
    init: function () {
      if (!window.firebase || !C.firebase || /PASTE/.test(C.firebase.apiKey || 'PASTE')) {
        API.configError = true; return false;
      }
      app = firebase.initializeApp(C.firebase);
      auth = firebase.auth(); db = firebase.firestore();
      FV = firebase.firestore.FieldValue; TS = firebase.firestore.Timestamp;
      try { db.settings({ experimentalAutoDetectLongPolling: true, merge: true }); } catch (e) {}
      try { db.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
      API.ready = true; return true;
    },
    // ── auth ──
    onAuth: function (cb) { return auth.onAuthStateChanged(function (u) { cb(u ? { uid: u.uid, email: u.email || '', anon: u.isAnonymous } : null); }); },
    user: function () { var u = auth.currentUser; return u ? { uid: u.uid, email: u.email || '', anon: u.isAnonymous } : null; },
    signIn: function (email, pass) { return auth.signInWithEmailAndPassword(email, pass).then(function (c) { return c.user.uid; }, function (e) { throw err(e); }); },
    signUp: function (email, pass) { return auth.createUserWithEmailAndPassword(email, pass).then(function (c) { return c.user.uid; }, function (e) { throw err(e); }); },
    signInAnon: function () { return auth.signInAnonymously().then(function (c) { return c.user.uid; }, function (e) { throw err(e); }); },
    signOut: function () { return auth.signOut(); },
    idToken: function () { return auth.currentUser ? auth.currentUser.getIdToken() : Promise.resolve(''); },
    // ── data ──
    ts: function (ms) { return TS.fromMillis(Number(ms)); },
    now: function () { return FV.serverTimestamp(); },
    del: function () { return FV.delete(); },
    get: function (path, fromServer) {
      return ref(path).get(fromServer ? { source: 'server' } : undefined).then(function (s) { return s.exists ? conv(s.data()) : null; }, function (e) { throw err(e); });
    },
    set: function (path, data, merge) { return ref(path).set(data, merge ? { merge: true } : {}).catch(function (e) { throw err(e); }); },
    update: function (path, data) { return ref(path).update(data).catch(function (e) { throw err(e); }); },
    remove: function (path) { return ref(path).delete().catch(function (e) { throw err(e); }); },
    query: function (coll, wheres, order, limit) {
      var q = db.collection(coll);
      (wheres || []).forEach(function (w) { q = q.where(w[0], w[1], w[2]); });
      if (order) q = q.orderBy(order[0], order[1] || 'asc');
      if (limit) q = q.limit(limit);
      return q.get().then(function (s) { return s.docs.map(function (d) { var o = conv(d.data()); o._id = d.id; return o; }); }, function (e) { throw err(e); });
    },
    listen: function (path, cb) {
      return ref(path).onSnapshot(function (s) { cb(s.exists ? conv(s.data()) : null); }, function () { cb(undefined); });
    },
    batch: function (ops) {
      var chunks = [];
      for (var i = 0; i < ops.length; i += 400) chunks.push(ops.slice(i, i + 400));
      return chunks.reduce(function (p, ch) {
        return p.then(function () {
          var b = db.batch();
          ch.forEach(function (o) {
            if (o.op === 'delete') b.delete(ref(o.path));
            else if (o.op === 'update') b.update(ref(o.path), o.data);
            else b.set(ref(o.path), o.data, o.merge ? { merge: true } : {});
          });
          return b.commit();
        });
      }, Promise.resolve()).catch(function (e) { throw err(e); });
    },
    newId: function () { return db.collection('x').doc().id; },
    // ── hub (Apps Script) ──
    hub: function (action, data) {
      var url = C.hubUrl;
      if (!url) return Promise.reject(Object.assign(new Error('Hub link missing'), { code: 'no-hub' }));
      return API.idToken().then(function (t) {
        var body = JSON.stringify({ action: action, idToken: t, data: data || {} });
        return fetch(url, { method: 'POST', body: body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, redirect: 'follow' })
          .then(function (r) { return r.json(); });
      }).catch(function (e) { if (e && e.code) throw e; var x = new Error('network'); x.code = 'network'; throw x; });
    },
    hubBeacon: function (action, data) {            // fire-and-forget (used after submit)
      try { API.hub(action, data).catch(function () {}); } catch (e) {}
    }
  };
})();
