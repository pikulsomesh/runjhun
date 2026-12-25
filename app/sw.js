// Fresh from the network when there is one, and from this device when there is not.
const NAME = 'runjhun'
const FILES = ['./', 'index.html', 'style.css', 'app.js', 'core.js', 'lessons.js', 'midi.js', 'ui.js', 'click.js', 'tunes.js', 'practice.js', 'staff.js', 'config.js', 'manifest.webmanifest', 'icons/icon-192.png']
self.addEventListener('install', (event) => event.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())))
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  event.respondWith((async () => {
    const cache = await caches.open(NAME)
    try {
      const fresh = await fetch(request, { cache: 'no-cache' })
      if (fresh.ok) event.waitUntil(cache.put(request, fresh.clone()))
      return fresh
    } catch (error) {
      const kept = await cache.match(request, { ignoreSearch: true })
      if (kept) return kept
      throw error
    }
  })())
})
