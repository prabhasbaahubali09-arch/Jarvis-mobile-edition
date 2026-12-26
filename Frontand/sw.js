// Offline support: use the network when it works, the saved copy when it does not.
const CACHE = 'jack-v2';
const FILES = ['./', 'index.html', 'style.css?v=8', 'script.js?v=18', 'manifest.json', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  // Only Jack's own files are saved. Gemini, weather and search always go to the internet.
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) {
      const copy = r.clone();
      e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)));
    }
    return r;
  }).catch(async () => (await caches.match(e.request)) || Response.error()));
});
