// RigFitRV Service Worker (v3)
// Strategy:
// - Pre-cache canonical 200 OK URLs (no 301 /offline.html redirect!) as clean non-redirected responses
// - Strictly bypass all cross-origin requests (analytics, ads, affiliate links, CDNs)
// - Network-first for HTML navigations and .json files
// - ignoreSearch: true for HTML fallback so /?source=pwa always matches cached /
// - Guaranteed non-undefined, non-redirected fallback response for navigations (no ERR_FAILED)
// - Cache-first (with network populate) for same-origin static assets (images, CSS, JS, SVG, fonts)

const CACHE_NAME = 'rigfitrv-v3';

const PRECACHE_URLS = [
  '/',
  '/offline/',
  '/saved/',
  '/manifest.webmanifest',
  '/images/icons/icon-192.png',
  '/images/icons/icon-512.png',
  '/images/icons/apple-touch-icon.png',
  '/images/404-lost-rv.jpg'
];

// Strip the Response.redirected flag so Chrome never rejects navigation respondWith() with ERR_FAILED
function cleanResponse(response) {
  if (!response || !response.redirected) {
    return Promise.resolve(response);
  }
  const bodyPromise = 'body' in response ? response.clone().arrayBuffer() : Promise.resolve(null);
  return bodyPromise.then((body) => {
    const headers = new Headers(response.headers);
    return new Response(body, {
      status: response.status,
      statusText: response.statusText,
      headers: headers
    });
  });
}

function builtInOfflineResponse() {
  const html = '<!DOCTYPE html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Offline - RigFitRV</title><style>body{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;background:#f8fafc;color:#0B2545;margin:0;padding:2rem 1rem;text-align:center}.card{max-width:480px;margin:2rem auto;background:#fff;border-radius:14px;padding:2rem 1.5rem;border-top:4px solid #D4A373;box-shadow:0 6px 20px rgba(11,37,69,.08)}a,button{display:inline-block;margin:.4rem;padding:.7rem 1.2rem;border-radius:8px;font-weight:700;text-decoration:none;border:0;cursor:pointer;background:#0B2545;color:#fff}.gold{background:#D4A373;color:#0B2545}</style></head><body><div class="card"><h1>You\u2019re off the grid right now.</h1><p>No cell signal detected. Reconnect and try again, or view your saved parks.</p><a href="/">Back to Map</a><a href="/saved/" class="gold">Saved Parks</a><button onclick="window.location.reload()">Try Again</button></div></body></html>';
  return new Response(html, {
    status: 200,
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  });
}

// Install: safely precache each canonical URL as a clean non-redirected response
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) =>
        Promise.allSettled(
          PRECACHE_URLS.map((url) =>
            fetch(url, { redirect: 'follow' })
              .then((res) => {
                if (!res || !res.ok) return null;
                return cleanResponse(res).then((clean) => cache.put(url, clean));
              })
              .catch(() => null)
          )
        )
      )
      .then(() => self.skipWaiting())
  );
});

// Activate: clean up old rigfitrv-* caches and claim clients immediately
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
            cleanResponse(response.clone()).then((clean) => {
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clean)).catch(() => {});
            }).catch(() => {});
          }
          return response;
        })
        .catch(() =>
          caches.match(request, { ignoreSearch: isHtmlRequest })
            .then((cached) => {
              if (cached) return cleanResponse(cached);
              if (!isHtmlRequest) return Response.error();
              return caches.match('/offline/').then((offlinePage) => {
                if (offlinePage) return cleanResponse(offlinePage);
                return caches.match('/').then((homePage) => {
                  if (homePage) return cleanResponse(homePage);
                  return builtInOfflineResponse();
                });
              });
            })
            .catch(() => (isHtmlRequest ? builtInOfflineResponse() : Response.error()))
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
        if (cachedResponse) return cleanResponse(cachedResponse);
        return fetch(request)
          .then((response) => {
            if (response && response.status === 200 && response.type === 'basic') {
              cleanResponse(response.clone()).then((clean) => {
                caches.open(CACHE_NAME).then((cache) => cache.put(request, clean)).catch(() => {});
              }).catch(() => {});
            }
            return response;
          })
          .catch(() => Response.error());
      })
    );
  }
});
