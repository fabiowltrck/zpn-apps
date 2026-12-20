/* ZPN PWA v8.1.92 — cache-first somente dentro do escopo do app. */
const VERSION = 'zpn-pwa-v8-1-92';
const CACHE = VERSION + '-shell';
const CORE = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icons/zpn-192.png',
  './icons/zpn-512.png',
  './icons/zpn-apple-180.png',
  './vendor/tailwind.js',
  './vendor/chart.umd.js',
  './vendor/fontawesome/css/all.min.css',
  './vendor/fonts/inter.css'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE)
      .then(cache => cache.addAll(CORE))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(
      names.filter(n => n.startsWith('zpn-') && n !== CACHE).map(n => caches.delete(n))
    );
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(new URL(self.registration.scope).pathname)) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(event.request);
    if (cached) return cached;
    try {
      const response = await fetch(event.request);
      if (response.ok) cache.put(event.request, response.clone());
      return response;
    } catch (err) {
      if (event.request.mode === 'navigate') {
        const shell = await cache.match('./index.html');
        if (shell) return shell;
      }
      return Response.error();
    }
  })());
});

/* A v8.1.92 não depende de CDNs externos; mensagem mantida só por compatibilidade. */
self.addEventListener('message', () => {});
