// Gaming Studio Manager - Service Worker (GitHub Pages & Offline-First Ready)
const CACHE_NAME = 'gsm-app-shell-v4';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './css/main.css',
  './css/dashboard.css',
  './css/consoles.css',
  './css/bookings.css',
  './css/customers.css',
  './css/billing.css',
  './css/settings.css',
  './js/db.js',
  './js/utils.js',
  './js/alarm.js',
  './js/router.js',
  './js/app.js',
  './js/modules/dashboard.js',
  './js/modules/consoles.js',
  './js/modules/bookings.js',
  './js/modules/customers.js',
  './js/modules/pricing.js',
  './js/modules/billing.js',
  './js/modules/snacks.js',
  './js/modules/history.js',
  './js/modules/settings.js',
  './js/modules/backup.js',
  './icons/icon-72.png',
  './icons/icon-96.png',
  './icons/icon-128.png',
  './icons/icon-144.png',
  './icons/icon-152.png',
  './icons/icon-192.png',
  './icons/icon-384.png',
  './icons/icon-512.png'
];

const OFFLINE_FALLBACK_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Gaming Studio Manager - Offline</title>
  <style>
    body { margin: 0; font-family: system-ui, sans-serif; background: #0d0d1a; color: #f0f0ff; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 24px; text-align: center; }
    .box { max-width: 360px; background: #1a1a35; border: 1px solid rgba(108,99,255,0.3); border-radius: 14px; padding: 24px; }
    h2 { margin: 0 0 8px; font-size: 1.2rem; }
    p { margin: 0 0 16px; color: #a0a0c0; font-size: 0.9rem; line-height: 1.5; }
    button { background: #6c63ff; color: #fff; border: 0; border-radius: 8px; padding: 10px 18px; font-weight: 600; cursor: pointer; }
  </style>
</head>
<body>
  <div class="box">
    <h2>App Shell Not Cached Yet</h2>
    <p>Please reconnect briefly once to cache Gaming Studio Manager for offline use.</p>
    <button onclick="location.reload()">Retry</button>
  </div>
</body>
</html>`;

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(ASSETS.map(url => new Request(url, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;

  const url   = new URL(event.request.url);
  const scope = self.registration.scope;
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return;

  // Navigation requests: serve cached app shell offline-first, refresh in background when online
  if (event.request.mode === 'navigate') {
    event.respondWith(
      caches.match('./index.html', { ignoreSearch: true }).then(cachedShell => {
        const networkFetch = fetch(event.request)
          .then(res => {
            if (res && res.status === 200 && res.type === 'basic') {
              const copy = res.clone();
              caches.open(CACHE_NAME).then(cache => cache.put('./index.html', copy));
            }
            return res;
          })
          .catch(() => null);

        if (cachedShell) {
          event.waitUntil(networkFetch);
          return cachedShell;
        }
        return networkFetch.then(res => res || new Response(OFFLINE_FALLBACK_HTML, {
          status: 503,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        }));
      })
    );
    return;
  }

  // Static app shell & assets: cache-first with runtime caching for same-scope GET requests
  event.respondWith(
    caches.match(event.request, { ignoreSearch: true }).then(cached => {
      if (cached) return cached;
      return fetch(event.request)
        .then(response => {
          if (!response || response.status !== 200 || response.type !== 'basic') return response;
          const clone = response.clone();
          caches.open(CACHE_NAME).then(cache => cache.put(event.request, clone));
          return response;
        })
        .catch(() => new Response('', { status: 503, statusText: 'Offline' }));
    })
  );
});
