/* GlTV — service worker.
   - Shell propio (html/css/js): red primero con caché de respaldo offline, así los
     cambios se ven al desplegar y la app abre sin conexión.
   - Imágenes (propias y pósters de TMDB): stale-while-revalidate con tope de entradas.
   - APIs (/api/*), embeds y el resto de orígenes: directo a la red, nunca se cachean. */

const VERSION = "v11";
const SHELL_CACHE = "gltv-shell-" + VERSION;
const IMG_CACHE = "gltv-img-" + VERSION;
const IMG_MAX = 300;
const SHELL = [
  "./", "index.html", "css/styles.css", "js/a11y.js", "js/browse.js", "js/cards.js", "js/catalog.js", "js/config.js", "js/detail.js", "js/events.js", "js/feed.js", "js/hero.js", "js/main.js", "js/player.js", "js/preview.js", "js/refresh.js", "js/sheet.js", "js/reco.js", "js/rows.js", "js/search.js", "js/settings.js", "js/sources.js", "js/state.js", "js/util.js", "manifest.json",
  "public/logo-nav.png", "public/logo.png", "public/icon-192.png", "public/icon-512.png",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL_CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL_CACHE && k !== IMG_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function trimCache(name, max) {
  const cache = await caches.open(name);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]); // los más viejos primero
}

function staleWhileRevalidate(req) {
  return caches.open(IMG_CACHE).then(async (cache) => {
    const hit = await cache.match(req);
    const net = fetch(req).then((res) => {
      if (res.ok || res.type === "opaque") { cache.put(req, res.clone()).then(() => trimCache(IMG_CACHE, IMG_MAX)); }
      return res;
    }).catch(() => hit);
    return hit || net;
  });
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === location.origin;

  // Pósters de TMDB (imágenes de otro origen): se sirven del caché y se refrescan
  if (!sameOrigin) {
    if (url.hostname === "image.tmdb.org" && req.destination === "image") e.respondWith(staleWhileRevalidate(req));
    return;
  }
  if (url.pathname.startsWith("/api/")) return; // funciones serverless: siempre frescas

  if (req.destination === "image") { e.respondWith(staleWhileRevalidate(req)); return; }

  e.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(SHELL_CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
