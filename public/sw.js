// opens the app offline and shows notifications on phones
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  e.respondWith(
    fetch(request)
      .then((res) => {
        const copy = res.clone()
        if (res.ok) e.waitUntil(caches.open('focusflow').then((c) => c.put(request, copy)))
        return res
      })
      .catch(() => caches.match(request)),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then((all) => (all[0] ? all[0].focus() : self.clients.openWindow('./'))))
})

// a notification sent by the server, shown even when the app is closed
self.addEventListener('push', (e) => {
  const { title = 'FocusFlow', body, tag } = e.data?.json() || {}
  e.waitUntil(self.registration.showNotification(title, { body, tag, icon: './icon-192.png' }))
})
