// ============================================================================
// 讀經樂｜一起走完全本聖經 — 基礎離線 Service Worker（public/sw.js）
//
// 【設計紅線】
// 1. 僅提供 App Shell 與靜態共讀表離線快取，確保組員在捷運或訊號不穩時可流暢開啟。
// 2. 絕不快取 /api/* 個人與私密回應（離線勾選佇列由前端 localStorage 樂觀同步處理）。
// 3. 首版嚴禁實作任何 Push Notification 自動催讀推播。
// ============================================================================

const CACHE_NAME = 'bible-joy-a131-v3';
// 建置時由 vite.config.ts 填入所有分頁的程式檔
const BUILD_ASSETS = [/*__BUILD_ASSETS__*/];
const PRECACHE_URLS = [
  '/',
  '/manifest.json',
  '/icon.svg',
  '/apple-touch-icon.png',
  '/pwa-192x192.png',
  '/pwa-512x512.png',
  '/data/bible_books_meta.json',
  '/data/reading_plan_119.json',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then(async (cache) => {
        // 一併快取首頁引用的建置檔（含雜湊檔名），首次造訪後即可離線開啟
        const html = await (await fetch('/', { cache: 'no-cache' })).text();
        const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
        await cache.addAll([...new Set([...PRECACHE_URLS, ...assets, ...BUILD_ASSETS])]);
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // 1. /api/* 一律走網路，絕不將個人進度或私人筆記寫入 Service Worker 快取
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // 2. 僅快取同源靜態資源與 Google Fonts
  const isSameOrigin = url.origin === self.location.origin;
  const isGoogleFont =
    url.origin === 'https://fonts.googleapis.com' ||
    url.origin === 'https://fonts.gstatic.com';
  if (!isSameOrigin && !isGoogleFont) return;

  // 3. 頁面導航請求：Network First，離線時回退快取首頁
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put('/', copy));
          }
          return response;
        })
        .catch(() => caches.match('/'))
    );
    return;
  }

  // 4. 靜態資源（JS/CSS/JSON/字型/圖片）：Stale-While-Revalidate
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          if (response && (response.ok || response.type === 'opaque')) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached);

      return cached || networkFetch;
    })
  );
});
