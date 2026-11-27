/* Games Assistant service worker.
 * All asset paths are relative so this works from a GitHub Pages project subpath.
 */
const CACHE = "games-assistant-v2";
const ASSETS = [
  "./",
  "./index.html",
  "./css/styles.css",
  "./js/scoring.js",
  "./js/storage.js",
  "./js/app.js",
  "./js/pads/registry.js",
  "./js/pads/sheet.js",
  "./js/pads/generic.js",
  "./js/pads/fingers.js",
  "./js/pads/rook.js",
  "./js/pads/hearts.js",
  "./js/pads/sheepshead.js",
  "./js/pads/spades.js",
  "./js/pads/catan.js",
  "./manifest.webmanifest",
  "./favicon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/apple-touch-icon.png"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(ASSETS);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.filter(function (key) { return key !== CACHE; })
          .map(function (key) { return caches.delete(key); })
      );
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  if (event.request.method !== "GET") return;
  var url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(event.request).then(function (cached) {
      if (cached) return cached;
      return fetch(event.request).then(function (response) {
        return response;
      }).catch(function () {
        if (event.request.mode === "navigate") {
          return caches.match("./index.html");
        }
        return undefined;
      });
    })
  );
});
