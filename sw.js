// Lodge's service worker only lets the browser offer "Install". It keeps nothing:
// every request goes straight to the network, so updates always show up.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', e => {
  const r = e.request
  if (r.method !== 'GET' || new URL(r.url).origin !== self.location.origin) return
  e.respondWith(fetch(r))
})
