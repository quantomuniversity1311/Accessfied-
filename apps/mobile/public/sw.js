/*
 * Quantum Access service worker.
 *
 * Caches public, static files only: the hashed JavaScript bundle, fonts and the QR decoder.
 * Never cached: /api (identities, codes, scans, history), the HTML page, or anything that isn't a
 * same-origin GET. Nothing here lets the app work offline: codes and decisions always need the server.
 */
const CACHE = 'qa-static-v1';
// Every file here has a content hash or version in its name, so a cached copy is never stale.
const CACHEABLE = [/^\/_expo\/static\//, /^\/assets\//, /^\/zxing_reader-[\d.]+\.wasm$/];

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) => Promise.all(names.filter((name) => name !== CACHE).map((name) => caches.delete(name))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  if (!CACHEABLE.some((pattern) => pattern.test(url.pathname))) return;

  event.respondWith(
    caches.open(CACHE).then((cache) =>
      cache.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok && response.type === 'basic') cache.put(request, response.clone());
            return response;
          }),
      ),
    ),
  );
});
