/* Minimal service worker: lets the site be installed and open offline (shows the last copy). */
var CACHE = 'dra-v12';
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(['/', '/css/app.css', '/img/logo-dark.png', '/img/icon-192.png']); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (k) { return Promise.all(k.filter(function (n) { return n !== CACHE; }).map(function (n) { return caches.delete(n); })); }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;     // Firebase, Hub, fonts: never cached here
  e.respondWith(fetch(e.request).then(function (r) {
    var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request.mode === 'navigate' ? '/' : e.request, copy); });
    return r;
  }).catch(function () { return caches.match(e.request.mode === 'navigate' ? '/' : e.request); }));
});
