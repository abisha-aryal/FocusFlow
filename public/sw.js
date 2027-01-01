const CACHE = 'focusflow-app-v3'
const API_PATH = /^\/(api\/|session(?:\/|$)|preferences(?:\/|$)|sync(?:\/|$)|login(?:\/|$)|register(?:\/|$)|logout(?:\/|$)|password-reset(?:\/|$)|push(?:\/|$)|tick(?:\/|$)|health(?:\/|$))/
const STATIC_TYPES = new Set(['script', 'style', 'image', 'font', 'manifest'])

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE)
    const shell = new URL('./', self.registration.scope)
    const response = await fetch(shell)
    if (!response.ok) throw new Error('Could not cache the FocusFlow app shell.')
    await cache.put(shell, response.clone())

    const html = await response.text()
    const assets = [...html.matchAll(/(?:src|href)=["']([^"']+\.(?:js|css)(?:\?[^"']*)?)["']/g)]
      .map((match) => new URL(match[1], shell))
      .filter((url) => url.origin === self.location.origin)
    await Promise.all(assets.map(async (url) => {
      try {
        const asset = await fetch(url)
        if (asset.ok) await cache.put(url, asset)
      } catch {
        // A failed optional asset can be fetched on the next visit.
      }
    }))
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys()
    await Promise.all(keys.filter((key) => key.startsWith('focusflow') && key !== CACHE)
      .map((key) => caches.delete(key)))
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || API_PATH.test(url.pathname)) return

  if (request.mode === 'navigate' && url.pathname === new URL(self.registration.scope).pathname) {
    event.respondWith(fetch(request).then(async (response) => {
      if (response.ok) await (await caches.open(CACHE)).put(new URL('./', self.registration.scope), response.clone())
      return response
    }).catch(async () => (await caches.match(new URL('./', self.registration.scope))))
    )
    return
  }

  if (STATIC_TYPES.has(request.destination)) {
    event.respondWith(caches.match(request).then((cached) => cached || fetch(request).then(async (response) => {
      if (response.ok) await (await caches.open(CACHE)).put(request, response.clone())
      return response
    })))
  }
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) =>
    all[0] ? all[0].focus() : self.clients.openWindow('./')))
})

self.addEventListener('push', (event) => {
  const { title = 'FocusFlow', body, tag } = event.data?.json() || {}
  event.waitUntil(self.registration.showNotification(title, { body, tag, icon: './icon-192.png' }))
})
