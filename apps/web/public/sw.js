const CACHE_NAME = 'krikbuzz-shell-v1';
const SHELL = ['/', '/index.html', '/manifest.webmanifest', '/icon.svg'];
const DEV_SERVER = ['localhost', '127.0.0.1'].includes(self.location.hostname) && self.location.port === '3001';

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    if (DEV_SERVER) {
      await self.skipWaiting();
      return;
    }
    const response = await fetch('/index.html');
    if (!response.ok) throw new Error(`Could not load offline app shell: ${response.status}`);
    const html = await response.clone().text();
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/gi)]
      .map(([, path]) => new URL(path, self.location.origin))
      .filter(url => url.origin === self.location.origin)
      .map(url => url.href);
    const cache = await caches.open(CACHE_NAME);
    await cache.addAll([...new Set([...SHELL, ...assets])]);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (DEV_SERVER) return;
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') {
    event.respondWith(fetch(request).then(response => {
      if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put('/index.html', response.clone()));
      return response;
    }).catch(async () => (await caches.match('/index.html')) || (await caches.match('/'))));
    return;
  }
  event.respondWith(caches.match(request).then(cached => cached || fetch(request).then(response => {
    if (response.ok) caches.open(CACHE_NAME).then(cache => cache.put(request, response.clone()));
    return response;
  })));
});

self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data ? event.data.json() : {}; } catch { payload = { body: event.data?.text() || '' }; }
  const title = String(payload.title || 'Krikbuzz match update').slice(0, 80);
  const body = String(payload.body || 'There is an update in your live match.').slice(0, 180);
  event.waitUntil(self.registration.showNotification(title, {
    body,
    icon: '/icon.svg',
    badge: '/icon.svg',
    tag: String(payload.tag || 'krikbuzz-live-update').slice(0, 80),
    data: { url: typeof payload.url === 'string' && payload.url.startsWith('/') ? payload.url : '/#matches' }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || '/#matches', self.location.origin).href;
  event.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(clients => {
    const existing = clients.find(client => new URL(client.url).origin === self.location.origin);
    return existing ? existing.navigate(target).then(() => existing.focus()) : self.clients.openWindow(target);
  }));
});
