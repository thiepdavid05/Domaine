/* ============================================================================
   DOMANE SERVICE WORKER
   ─────────────────────────────────────────────────────────────────────────
   Version:      v8  (stylesheets renamed, header consolidated)
   Precache:     All local files (HTML, CSS, JS, assets, manifest)
   Strategies:
     • Navigations (HTML)  → Network-first, 4s timeout, cached fallback
     • Assets (CSS/JS/SVG) → Cache-first, silent background refresh (SWR)
     • External images     → Cache-first with FIFO eviction (max 60, no age)
   Fallback:     index.html if a navigation has no cache hit
   Skip waiting: On install + on SKIP_WAITING message
   ═══════════════════════════════════════════════════════════════════════════ */

const VERSION = 'v14';

const STATIC_CACHE = `domane-static-${VERSION}`;
const RUNTIME_CACHE = `domane-runtime-${VERSION}`;
const IMAGE_CACHE = `domane-images-${VERSION}`;

const MAX_IMAGE_CACHE_ENTRIES = 60;
const NAVIGATION_TIMEOUT_MS = 4000;

/* ═══════════════════════════════════════════════════════════════════
   PRECACHE URLS
   ═══════════════════════════════════════════════════════════════════ */

const PRECACHE_URLS = [
  /* Root */
  './',
  './manifest.json',

  /* HTML pages (19) */
  './index.html',
  './explore.html',
  './compose.html',
  './post.html',
  './profile.html',
  './rankings.html',
  './expansion.html',
  './insights.html',
  './studio.html',
  './messages.html',
  './notifications.html',
  './residents.html',
  './saved.html',
  './settings.html',
  './stories.html',
  './about.html',
  './search.html',
  './onboarding.html',
  './signup.html',

  /* CSS — entrypoint + base */
  './css/main.css',
  './css/base/reset.css',
  './css/base/tokens.css',
  './css/base/typography.css',
  './css/base/motion.css',
  './css/base/a11y.css',
  './css/base/print.css',

  /* CSS — layout */
  './css/layout/shell.css',
  './css/layout/responsive.css',

  /* CSS — components */
  './css/components/header.css',
  './css/components/navigation.css',
  './css/components/buttons-pills.css',
  './css/components/story-tray.css',
  './css/components/premium.css',
  './css/components/feed.css',
  './css/components/post-card.css',
  './css/components/modals-sheets.css',
  './css/components/confirm.css',
  './css/components/charts.css',
  './css/components/skeleton.css',
  './css/components/empty-state.css',
  './css/components/toast.css',
  './css/components/gestures.css',
  './css/components/celebrations.css',
  './css/components/rich-text.css',
  './css/components/motion-interactions.css',
  './css/components/surface-polish.css',
  './css/components/social-surfaces.css',
  './css/components/pullToRefresh.css',

  /* CSS — pages */
  './css/pages/about.css',
  './css/pages/compose.css',
  './css/pages/expansion.css',
  './css/pages/explore.css',
  './css/pages/home.css',
  './css/pages/messages.css',
  './css/pages/notifications.css',
  './css/pages/post.css',
  './css/pages/profile.css',
  './css/pages/rankings.css',
  './css/pages/residents.css',
  './css/pages/saved.css',
  './css/pages/settings.css',
  './css/pages/stories.css',
  './css/pages/studio.css',
  './css/pages/search.css',
  './css/pages/onboarding.css',
  './css/pages/signup.css',

  /* JS — core */
  './js/core/utils.js',
  './js/core/store.js',
  './js/core/sw-register.js',
  './js/core/a11y.js',
  './js/core/error-boundary.js',
  './js/core/draft.js',
  './js/core/page-title.js',
  './js/core/richText.js',

  /* JS — data */
  './js/data/seed.js',

  /* JS — components */
  './js/components/icons.js',
  './js/components/shell.js',
  './js/components/charts.js',
  './js/components/skeleton.js',
  './js/components/postCard.js',
  './js/components/photoCollage.js',
  './js/components/modals.js',
  './js/components/motionHelpers.js',
  './js/components/gestures.js',
  './js/components/emptyState.js',
  './js/components/illustrations.js',
  './js/components/confirm.js',
  './js/components/networkGraph.js',
  './js/core/celebrations.js',
  /* Phase 1 additions */
  './js/components/fileAttach.js',
  './js/components/kpi.js',
  './js/components/pullToRefresh.js',

  /* JS — pages */
  './js/pages/about.js',
  './js/pages/compose.js',
  './js/pages/expansion.js',
  './js/pages/explore.js',
  './js/pages/home.js',
  './js/pages/messages.js',
  './js/pages/notifications.js',
  './js/pages/post.js',
  './js/pages/profile.js',
  './js/pages/rankings.js',
  './js/pages/residents.js',
  './js/pages/saved.js',
  './js/pages/settings.js',
  './js/pages/stories.js',
  './js/pages/studio.js',
  './js/pages/search.js',
  './js/pages/onboarding.js',
  './js/pages/signup.js',

  /* Assets */
  './assets/icons/favicon-32.png',
  './assets/icons/apple-touch-icon.png',
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
  './assets/images/domane-logo.png',
];

/* ═══════════════════════════════════════════════════════════════════
   INSTALL
   ═══════════════════════════════════════════════════════════════════ */

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      const results = await Promise.allSettled(
        PRECACHE_URLS.map((url) =>
          cache.add(url).catch((err) => {
            console.warn('[Domane SW] Failed to precache:', url, err);
            throw err;
          })
        )
      );
      const failed = results.filter((r) => r.status === 'rejected').length;
      const ok = results.length - failed;
      console.log(`[Domane SW] Precached ${ok}/${results.length} files (${VERSION})`);
      await self.skipWaiting();
    })()
  );
});

/* ═══════════════════════════════════════════════════════════════════
   ACTIVATE
   ═══════════════════════════════════════════════════════════════════ */

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([STATIC_CACHE, RUNTIME_CACHE, IMAGE_CACHE]);
      const keys = await caches.keys();
      const stale = keys.filter((key) => !keep.has(key));

      await Promise.all(stale.map((key) => caches.delete(key)));
      if (stale.length) {
        console.log(`[Domane SW] Deleted ${stale.length} stale cache${stale.length === 1 ? '' : 's'}`);
      }

      await self.clients.claim();
    })()
  );
});

/* ═══════════════════════════════════════════════════════════════════
   FETCH
   ═══════════════════════════════════════════════════════════════════ */

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  if (url.hostname === 'picsum.photos' || url.hostname === 'fastly.picsum.photos') {
    event.respondWith(handleImage(request));
    return;
  }

  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(handleNavigation(request));
    return;
  }

  event.respondWith(handleAsset(request));
});

/* ═══════════════════════════════════════════════════════════════════
   MESSAGE
   ═══════════════════════════════════════════════════════════════════ */

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

/* ═══════════════════════════════════════════════════════════════════
   HANDLER — Navigations
   ═══════════════════════════════════════════════════════════════════ */

async function handleNavigation(request) {
  try {
    const networkResponse = await Promise.race([
      fetch(request),
      new Promise((_, reject) =>
        setTimeout(() => reject(new Error('navigation-timeout')), NAVIGATION_TIMEOUT_MS)
      ),
    ]);

    if (networkResponse && networkResponse.status === 200) {
      const cache = await caches.open(RUNTIME_CACHE);
      cache.put(request, networkResponse.clone()).catch(() => {});
    }
    return networkResponse;
  } catch {
    const runtimeCache = await caches.open(RUNTIME_CACHE);
    const runtimeCached = await runtimeCache.match(request);
    if (runtimeCached) return runtimeCached;

    const staticCache = await caches.open(STATIC_CACHE);
    const staticCached = await staticCache.match(request);
    if (staticCached) return staticCached;

    const fallback = await staticCache.match('./index.html');
    if (fallback) return fallback;

    return new Response(
      '<!DOCTYPE html><html><head><meta charset="utf-8"><title>Offline</title>' +
      '<style>body{font-family:system-ui,sans-serif;padding:40px;text-align:center;color:#171923;}</style>' +
      '</head><body><h1>You\u2019re offline</h1>' +
      '<p>Domane needs a connection to load this page. Any pages you visited before are still available.</p>' +
      '</body></html>',
      { status: 503, headers: { 'Content-Type': 'text/html; charset=utf-8' } }
    );
  }
}

/* ═══════════════════════════════════════════════════════════════════
   HANDLER — Assets (stale-while-revalidate)
   ═══════════════════════════════════════════════════════════════════ */

async function handleAsset(request) {
  const runtimeCache = await caches.open(RUNTIME_CACHE);
  const runtimeCached = await runtimeCache.match(request);
  if (runtimeCached) {
    refreshAssetInBackground(request);
    return runtimeCached;
  }

  const staticCache = await caches.open(STATIC_CACHE);
  const staticCached = await staticCache.match(request);
  if (staticCached) {
    refreshAssetInBackground(request);
    return staticCached;
  }

  try {
    const response = await fetch(request);
    if (response && response.status === 200) {
      runtimeCache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    return new Response('', { status: 503, statusText: 'Asset unavailable offline' });
  }
}

function refreshAssetInBackground(request) {
  fetch(request)
    .then((response) => {
      if (response && response.status === 200) {
        caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, response).catch(() => {}));
      }
    })
    .catch(() => {});
}

/* ═══════════════════════════════════════════════════════════════════
   HANDLER — External images (FIFO eviction)
   ═══════════════════════════════════════════════════════════════════ */

async function handleImage(request) {
  const cache = await caches.open(IMAGE_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;

  try {
    const response = await fetch(request);
    if (response && (response.status === 200 || response.type === 'opaque')) {
      await trimImageCache(cache);
      cache.put(request, response.clone()).catch(() => {});
    }
    return response;
  } catch {
    /* Phase 2 fix: return 503 so <img> error handler fires.
       Batch 6 §2 noted the old 200 status prevented error handlers. */
    return new Response('', { status: 503, statusText: 'Image unavailable offline' });
  }
}

async function trimImageCache(cache) {
  const keys = await cache.keys();
  if (keys.length < MAX_IMAGE_CACHE_ENTRIES) return;
  const toRemove = keys.length - MAX_IMAGE_CACHE_ENTRIES + 5;
  for (let i = 0; i < toRemove; i++) {
    await cache.delete(keys[i]);
  }
}