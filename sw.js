/* Macro Log offline support: the app itself is cached so it opens with no signal.
   Food database lookups always go to the network and are never cached. */
var VERSION = 'macro-log-v3';
var SHELL = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
var RUNTIME_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'unpkg.com'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);

  /* the app's own files: get the newest version when online (skipping the browser's HTTP cache),
     fall back to the saved copy when offline or when the network takes more than 4 seconds */
  if (url.origin === self.location.origin) {
    e.respondWith(caches.open(VERSION).then(function (c) {
      var net = fetch(req, { cache: 'no-cache' }).then(function (res) {
        if (res && res.ok) c.put(req, res.clone());
        return res;
      });
      var slow = new Promise(function (resolve) { setTimeout(resolve, 4000); }).then(function () {
        return c.match(req, { ignoreSearch: true });
      });
      return Promise.race([net.catch(function () { return null; }), slow]).then(function (res) {
        if (res) return res;
        return net.catch(function () { return null; }).then(function (r) {
          return r || c.match(req, { ignoreSearch: true }).then(function (hit) { return hit || c.match('./index.html'); });
        });
      });
    }));
    return;
  }

  /* fonts and the barcode reader: keep a copy after the first download */
  if (RUNTIME_HOSTS.indexOf(url.hostname) >= 0) {
    e.respondWith(caches.open(VERSION).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
          return res;
        });
      });
    }));
  }
});
