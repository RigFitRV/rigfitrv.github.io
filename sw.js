// RigFitRV Service Worker
// Strategy:
// - Pre-cache core app shell only
// - Strictly bypass all cross-origin requests (analytics, ads, affiliate links, CDNs)
// - Network-first for HTML navigations and .json data files (fresh when online, cache fallback offline)
// - Cache-first (with network populate) for same-origin static assets (images, CSS, JS, SVG, fonts)

const CACHE_NAME = 'rigfitrv-v1';

const PRECACHE_URLS = [
  '/',
  '/manifest.webmanifest',
  '/images/icons/icon-192.png',
  '/images/icons/icon-512.png',
  '/images/icons/apple-touch-icon.png'
];

// Install: pre-cache core shell
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

// Activate: clean up old rigfitrv-* caches and claim clients
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) =>
        Promise.all(
          cacheNames
            .filter((name) => name.startsWith('rigfitrv-') && name !== CACHE_NAME)
            .map((name) => caches.delete(name))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Fetch: selective caching for same-origin GET requests only
self.addEventListener('fetch', (event) => {
  const { request } = event;

  // Only handle GET requests
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Strictly skip/bypass all cross-origin requests
  // (Google Analytics, AdSense/Mediavine, Amazon affiliate links, external CDNs)
  if (url.origin !== self.location.origin) return;

  const acceptHeader = request.headers.get('Accept') || '';
  const isHtmlRequest =
    request.mode === 'navigate' || acceptHeader.includes('text/html');
  const isJsonRequest = url.pathname.endsWith('.json');

  // Network-first for HTML navigations and .json files
  if (isHtmlRequest || isJsonRequest) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        })
        .catch(() =>
          caches.match(request).then((cachedResponse) => {
            if (cachedResponse) return cachedResponse;
            if (isHtmlRequest) return caches.match('/');
            return Response.error();
          })
        )
    );
    return;
  }

  // Cache-first (with network populate) for same-origin static assets
  const isStaticAsset = /\.(?:png|jpe?g|webp|gif|svg|ico|css|js|woff2?|ttf|otf)$/i.test(
    url.pathname
  );

  if (isStaticAsset) {
    event.respondWith(
      caches.match(request).then((cachedResponse) => {
        if (cachedResponse) return cachedResponse;
        return fetch(request).then((response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const responseClone = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, responseClone));
          }
          return response;
        });
      })
    );
  }
});
