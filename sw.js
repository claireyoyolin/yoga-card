/* 讓點數卡在沒有網路時也打得開。有網路時一律先拿最新版，4 秒沒回應才用存好的。 */
var CACHE = "yoga-card-1";
var FILES = ["./", "index.html", "cloud.js", "firebase-config.js", "manifest.webmanifest", "icons/icon-192.png",
  "vendor/firebase-app-compat.js", "vendor/firebase-auth-compat.js", "vendor/firebase-firestore-compat.js"];
self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) { return c.addAll(FILES); }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k.indexOf("yoga-card-") === 0 && k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener("fetch", function (e) {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  var net = fetch(e.request).then(function (r) {
    if (r.ok) { var copy = r.clone(); caches.open(CACHE).then(function (c) { c.put(e.request, copy); }); }
    return r;
  });
  net.catch(function () {});
  var saved = function () { return caches.match(e.request, { ignoreSearch: true }); };
  var slow = new Promise(function (ok) { setTimeout(ok, 4000); }).then(saved).then(function (r) { return r || net; });
  e.respondWith(Promise.race([net, slow]).catch(function () { return saved().then(function (r) { return r || Response.error(); }); }));
});
