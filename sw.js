/* وَرْد — service worker
   index.html / app.js / manifest: network-first (with a conditional request so the
   browser can answer 304) so a deploy is picked up immediately.
   icons: cache-first (they never change).
   Every older cache is deleted on activate. */
const CACHE = 'ward-v1.1.8b';
const ASSETS = ['./', './index.html', './app.js', './manifest.webmanifest', './icon-192.png', './icon-512.png', './icon-180.png'];
const ICON = /\/icon-(180|192|512)\.png$/;

/* one cache entry per path: ?v=... variants share it */
function keyOf(url) { return url.origin + url.pathname; }

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then((c) => Promise.all(ASSETS.map((a) => c.add(a).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data === 'skip-waiting' || (e.data && e.data.type === 'SKIP_WAITING')) self.skipWaiting();
});

function putFresh(req, res) {
  if (!res || !res.ok || res.type !== 'basic') return res;
  const copy = res.clone();
  caches.open(CACHE).then((c) => c.put(keyOf(new URL(req.url)), copy)).catch(() => {});
  return res;
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; /* audio lives on everyayah.com */

  const k = keyOf(url);

  if (ICON.test(url.pathname)) {
    e.respondWith(
      caches.open(CACHE).then((c) =>
        c.match(k).then((hit) => hit || fetch(req).then((res) => putFresh(req, res)).catch(() => hit))
      )
    );
    return;
  }

  /* network first */
  let fresh;
  try { fresh = fetch(new Request(req, { cache: 'no-cache' })); }
  catch (_) { fresh = fetch(req); }

  e.respondWith(
    fresh
      .then((res) => putFresh(req, res))
      .catch(() =>
        caches.open(CACHE)
          .then((c) => c.match(k).then((hit) => hit || (req.mode === 'navigate' ? c.match('./index.html') : null)))
          .then((hit) => hit || new Response('', { status: 504, statusText: 'offline' }))
      )
  );
});
