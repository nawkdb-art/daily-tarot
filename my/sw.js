/* 오늘의 타로 (개인용) — service worker
   - 문서(HTML/navigation)는 네트워크 우선 + 캐시 폴백 (업데이트 즉시 반영)
   - 아이콘·manifest·카드 이미지 등 정적 파일은 캐시 우선 + 네트워크 폴백 (런타임 캐시 포함)
   - 캐시 이름은 루트(daily-tarot-*)와 겹치지 않도록 my-tarot-* 를 사용한다.
   - 다른 origin 요청은 건드리지 않는다. */
const CACHE_NAME = 'my-tarot-v3';
const CACHE_PREFIX = 'my-tarot-';
const PRECACHE_URLS = [
  './',
  './index.html',
  './manifest.json',
  './icon-192.png',
  './icon-512.png',
  './icon-512-maskable.png',
  './apple-touch-icon.png',
  './bgm.mp3'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      // HTTP 캐시(10분)를 건너뛰고 새 파일을 받아 둔다 (업데이트 직후에도 최신 HTML/bgm 보장)
      .then((cache) => Promise.all(PRECACHE_URLS.map((url) =>
        fetch(new Request(url, { cache: 'no-cache' }))
          .then((res) => { if (res && res.ok) return cache.put(url, res); })
      )))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // 다른 origin 요청은 그대로 통과

  const accept = req.headers.get('accept') || '';
  const isDocument = req.mode === 'navigate' || accept.includes('text/html');

  if (isDocument) {
    // 네트워크 우선, 실패 시 캐시 폴백
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req)
          .then((hit) => hit || caches.match('./index.html'))
          .then((hit) => hit || caches.match('./'))
          .then((hit) => hit || new Response('오프라인 상태입니다.', {
            status: 503,
            statusText: 'Service Unavailable',
            headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          }))
        )
    );
    return;
  }

  // 정적 파일(아이콘, manifest, cards/*.webp 등): 캐시 우선 + 네트워크 폴백 (성공 시 캐시에 저장)
  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
