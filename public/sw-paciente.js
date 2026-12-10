// Service worker de la página del paciente (/t/…): muestra los avisos de turno
// aunque el paciente haya cerrado la página. Su alcance es la página de su
// consultorio (/t/CÓDIGO), así al tocar el aviso se abre esa misma página.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

self.addEventListener('push', (e) => {
  let d = {}
  try { d = e.data ? e.data.json() : {} } catch { d = { texto: e.data && e.data.text() } }
  e.waitUntil(
    self.registration.showNotification(d.titulo || 'Consultorio dental', {
      body: d.texto || '',
      icon: '/icon.svg',
      badge: '/icon.svg',
      tag: 'turno',
      renotify: true,
      requireInteraction: true,
      vibrate: [400, 200, 400, 200, 600],
    }),
  )
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((ventanas) => {
      const abierta = ventanas.find((v) => new URL(v.url).pathname.startsWith('/t/'))
      if (abierta) return abierta.focus()
      return self.clients.openWindow(self.registration.scope)
    }),
  )
})
