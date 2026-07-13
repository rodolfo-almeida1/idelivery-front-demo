// Service Worker — PWA leve. NÃO interceptar /_next/ nem /api/ (evita CSS/JS errados ou HTML em cache após deploy).
const CACHE_NAME = 'idelivery-pwa-v4'

const PRECACHE_URLS = ['/', '/manifest.json', '/offline']

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_URLS)).then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.map((name) => {
            if (name !== CACHE_NAME) return caches.delete(name)
          })
        )
      )
      .then(() => self.clients.claim())
  )
})

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  // Assets de build do Next e APIs: deixar o browser (sem cache agressivo do SW)
  if (url.pathname.startsWith('/_next/') || url.pathname.startsWith('/api/')) {
    return
  }

  // Navegação na raiz: tenta rede; se falhar, offline (só para PWA na home)
  if (request.mode === 'navigate' && url.pathname === '/') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/offline').then((r) => r || fetch(request)))
    )
    return
  }

  // Demais pedidos: rede normal (não usar event.respondWith)
})

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : {}

  const options = {
    body: data.body || 'Nova notificação',
    icon: '/icons/icon-192x192.png',
    badge: '/icons/icon-96x96.png',
    vibrate: [200, 100, 200],
    data: {
      url: data.url || '/',
    },
  }

  event.waitUntil(self.registration.showNotification(data.title || 'iDelivery', options))
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()

  event.waitUntil(clients.openWindow(event.notification.data.url || '/'))
})
