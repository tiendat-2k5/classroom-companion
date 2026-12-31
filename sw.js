const CACHE_NAME = 'lop-hoc-vui-v2';
const CORE_ASSETS = [
  './', './index.html', './styles.css', './manifest.webmanifest', './js/app.js',
  './js/animals.js', './js/storage.js', './js/firebase-sync.js', './firebase-config.js',
  './assets/app-icon.svg', './assets/app-icon-192.png', './assets/app-icon-512.png',
  './assets/animals/animal_01.webp',
  './assets/animals/animal_02.webp',
  './assets/animals/animal_03.webp',
  './assets/animals/animal_04.webp',
  './assets/animals/animal_05.webp',
  './assets/animals/animal_06.webp',
  './assets/animals/animal_07.webp',
  './assets/animals/animal_08.webp',
  './assets/animals/animal_09.webp',
  './assets/animals/animal_10.webp',
  './assets/animals/animal_11.webp',
  './assets/animals/animal_12.webp',
  './assets/animals/animal_13.webp',
  './assets/animals/animal_14.webp',
  './assets/animals/animal_15.webp',
  './assets/animals/animal_16.webp',
  './assets/animals/animal_17.webp',
  './assets/animals/animal_18.webp',
  './assets/animals/animal_19.webp',
  './assets/animals/animal_20.webp',
  './assets/animals/animal_21.webp',
  './assets/animals/animal_22.webp',
  './assets/animals/animal_23.webp',
  './assets/animals/animal_24.webm',
  './assets/animals/animal_24.webp',
  './assets/animals/animal_25.webm',
  './assets/animals/animal_25.webp',
  './assets/animals/animal_26.webm',
  './assets/animals/animal_27.webp',
  './assets/animals/animal_28.webp',
  './assets/animals/animal_29.webp',
  './assets/animals/animal_30.webp'
];
function cacheAvailableAssets(cache) {
  return Promise.all(CORE_ASSETS.map(asset => cache.add(asset).catch(error => {
    console.warn('[SW] Bỏ qua asset không tồn tại:', asset, error);
  })));
}
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cacheAvailableAssets(cache)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  const url = new URL(request.url);
  const networkFirst = request.mode === 'navigate' || /\.(js|css|json|webmanifest)$/.test(url.pathname);
  if (networkFirst) {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) {
        const cacheResponse = response.clone();
        event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, cacheResponse)));
      }
      return response;
    }).catch(() => caches.match(request).then(cached => cached || caches.match('./index.html'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) {
      const cacheResponse = response.clone();
      event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.put(request, cacheResponse)));
    }
    return response;
  }).catch(() => caches.match('./index.html'))));
});
