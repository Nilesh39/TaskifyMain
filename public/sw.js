const CACHE_NAME = 'taskify-static-v3'
const STATIC_ASSETS = [
  '/manifest.json',
  '/icons/icon-192.png',
  '/icons/icon-512.png',
  '/apple-touch-icon.png',
]

const OFFLINE_HTML = `<!doctype html>
<html lang="en" class="dark">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <meta name="theme-color" content="#090b10" />
  <title>Offline | Taskify</title>
  <style>
    body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#090b10;color:#f1f5f9;font-family:system-ui,-apple-system,sans-serif;padding:24px;text-align:center}
    .card{max-width:380px;background:#111522;border:1px solid #1e263d;border-radius:20px;padding:28px;box-shadow:0 20px 50px rgba(0,0,0,.6)}
    h1{font-size:20px;margin:0 0 8px;font-weight:800}
    p{font-size:13px;color:#94a3b8;line-height:1.5;margin:0 0 18px}
    button{background:linear-gradient(90deg,#4f46e5,#9333ea);color:#fff;border:0;border-radius:12px;padding:10px 18px;font-weight:700;font-size:13px;cursor:pointer}
  </style>
</head>
<body>
  <div class="card">
    <h1>You're Offline</h1>
    <p>Taskify requires an active connection to verify quests, points, and rewards against the anti-cheat database.</p>
    <button onclick="location.reload()">Retry Connection</button>
  </div>
</body>
</html>`

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  )
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  )
})

// Network-first for navigation with dark offline fallback; never cache /api or /auth (anti-cheat integrity)
self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(
        () =>
          new Response(OFFLINE_HTML, {
            status: 503,
            headers: { 'Content-Type': 'text/html; charset=utf-8' },
          })
      )
    )
    return
  }

  if (STATIC_ASSETS.includes(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => cached || fetch(request))
    )
  }
})

// Handle Web Push notifications when delivered by push service
self.addEventListener('push', (event) => {
  let payload = {
    title: 'Taskify Quest Alert',
    body: 'Check your scheduled focus quests.',
    tag: 'taskify-push',
    url: '/',
  }

  if (event.data) {
    try {
      const parsed = event.data.json()
      payload = { ...payload, ...parsed }
    } catch {
      const text = event.data.text()
      if (text) payload.body = text
    }
  }

  event.waitUntil(
    self.registration.showNotification(payload.title, {
      body: payload.body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: payload.tag,
      renotify: true,
      vibrate: [120, 60, 120],
      data: { url: payload.url || '/' },
    })
  )
})

// Allow client pages to delegate notifications to the Service Worker (required on mobile PWAs)
self.addEventListener('message', (event) => {
  const data = event.data
  if (!data || data.type !== 'SHOW_NOTIFICATION') return

  const title = data.title || 'Taskify'
  const options = data.options || {}
  event.waitUntil(
    self.registration.showNotification(title, {
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      vibrate: [120, 60, 120],
      ...options,
    })
  )
})

// Focus or open Taskify when the user taps a system notification on laptop or mobile
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const targetUrl = (event.notification.data && event.notification.data.url) || '/'

  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ('focus' in client) {
            return client.focus()
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl)
        }
        return undefined
      })
  )
})
