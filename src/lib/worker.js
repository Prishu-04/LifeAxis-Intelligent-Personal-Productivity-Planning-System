// The build supplies cacheName and the public asset allowlist. Never store runtime responses.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(files.map(path => new Request(path, { cache: 'reload' })))));
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('lifeaxis-shell-') && key !== cacheName) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin || request.headers.has('RSC')) return;
  const navigation = request.mode === 'navigate';
  const path = navigation && url.pathname === '/' ? '/today' : url.pathname;
  if (!files.includes(path) || (!navigation && !path.includes('.'))) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    if (navigation) {
      try { return await fetch(request); } catch { /* use the public offline shell */ }
    }
    return await cache.match(path, { ignoreVary: true }) ?? fetch(request);
  })());
});
