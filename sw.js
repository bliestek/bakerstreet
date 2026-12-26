// Keeps the whole app on the device so it works without a signal.
// Each file is served from the saved copy straight away and refreshed in the background,
// so a change to the site shows up the next time the page is opened.
const CACHE = 'bakerstreet-v2';
const FILES = ['./', 'style.css', 'app.js', 'parse.js', 'clues.json', 'manifest.webmanifest',
  'fonts/abril-fatface.woff2', 'fonts/alegreya-sans-400.woff2', 'fonts/alegreya-sans-700.woff2',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('bakerstreet-') && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const saved = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(res => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    });
    if (!saved) return fresh;
    e.waitUntil(fresh.catch(() => {}));
    return saved;
  }));
});
