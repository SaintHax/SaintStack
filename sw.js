const CACHE = 'saint-stack-v57';
const FILES = ["./assets/audio/streak2.mp3","./assets/audio/streak3.mp3","./assets/audio/streak4.mp3","./assets/audio/streak5.mp3","./assets/audio/streak1.mp3","./assets/audio/streak6.mp3","./assets/audio/streak7.mp3","./assets/audio/brick.mp3","./assets/audio/gameover.mp3","./assets/audio/grow.wav","./assets/audio/coin.mp3",'./', './index.html', './styles.css?v=57', './cloud-config.js?v=57','./cloud-sdk.js?v=57','./accounts.js?v=57','./goals.js?v=57', './game.js?v=57', './progress.js?v=30', './manifest.webmanifest',
  './assets/logo.png?v=13', './assets/favicon.ico?v=13', './assets/icon-180.png?v=13', './assets/icon-192.png?v=13', './assets/icon-512.png?v=13'];
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(FILES.map(url => new Request(url, {cache: "reload"})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(key => key.startsWith('saint-stack-') && key !== CACHE).map(key => caches.delete(key))
  )).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
 if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
 event.respondWith((async () => {
  try {
   const response = await fetch(event.request, {cache:'no-store'});
   if (!response.ok) throw new Error('Unavailable');
   const cache = await caches.open(CACHE);
   await cache.put(event.request, response.clone());
   return response;
  } catch {
   const cached = await caches.match(event.request);
   if (cached) return cached;
   throw new Error('No cached response');
  }
 })());
});
