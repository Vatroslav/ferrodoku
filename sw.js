/* Service worker - network-first and past the HTTP cache (online always the fresh version),
   cache only as an offline fallback. CACHE is an internal name, not the app version.
   dev.js is not in the list on purpose - see scripts/check-release.js. */
importScripts("pieces.js"); // self.FD_PIECES - the Ferro photos
const CACHE = "ferrodoku-v1";
const ASSETS = [
  "./",
  "./index.html",
  "./style.css",
  "./i18n.js",
  "./game.js",
  "./levels.js",
  "./pieces.js",
  "./app.js",
  "./package.json",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png",
  "./icons/favicon-32.png",
  "./favicon.ico",
  ...self.FD_PIECES.map((p) => "./" + p),
];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        Promise.all(
          ASSETS.map((url) =>
            fetch(url, { cache: "reload" })
              .then((resp) => c.put(url, resp))
              .catch(() => {})
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  // no-cache = ask the server whether the file changed (304 if not). Without it the HTTP cache
  // can serve an old levels.js next to a new app.js - half old, half new version (water-sort).
  e.respondWith(
    fetch(e.request, { cache: "no-cache" })
      .then((resp) => {
        const copy = resp.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return resp;
      })
      .catch(() => caches.match(e.request).then((r) => r || caches.match("./index.html")))
  );
});
