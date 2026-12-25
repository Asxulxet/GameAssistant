/* Games Assistant service worker.
 * All asset paths are relative so this works from a GitHub Pages project subpath.
 * Network-first for same-origin GET so a newly uploaded build is picked up;
 * the cache is used when offline.
 */
const CACHE = "games-assistant-v12";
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

function fetchFresh(request) {
  return fetch(request, { cache: "reload" });
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(ASSETS.map(function (url) {
        return fetchFresh(url).then(function (response) {
          if (!response || !response.ok) {
            throw new Error("Failed to cache " + url);
          }
          return cache.put(url, response);
        });
      }));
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
    fetch(event.request).then(function (response) {
      if (response && response.ok) {
        var copy = response.clone();
        caches.open(CACHE).then(function (cache) {
          cache.put(event.request, copy);
        });
      }
      return response;
    }).catch(function () {
      return caches.match(event.request).then(function (cached) {
        if (cached) return cached;
        if (event.request.mode === "navigate") {
          return caches.match("./index.html");
        }
        return undefined;
      });
    })
  );
});
