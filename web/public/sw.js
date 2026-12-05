// Service Worker：可安装判定 + 导航离线兜底 + 消息推送
// 不做激进缓存，避免用户看到旧版本；接口、上传、WebSocket 一律不拦截

const CACHE = 'slate-shell-v1'
const SHELL = '/'

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(SHELL)).catch(() => {}))
  self.skipWaiting()
})

self.addEventListener('activate', (e) => {
  e.waitUntil(self.clients.claim())
})

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  if (req.mode !== 'navigate') return
  if (req.url.includes('/api/') || req.url.includes('/files/') || req.url.includes('/ws')) return

  e.respondWith(
    fetch(req)
      .then((res) => {
        const copy = res.clone()
        caches.open(CACHE).then((c) => c.put(SHELL, copy)).catch(() => {})
        return res
      })
      .catch(() =>
        caches
          .match(SHELL)
          .then((hit) => hit || new Response('Slate 暂时离线，检查网络后再试。', {
            headers: { 'Content-Type': 'text/plain; charset=utf-8' },
          }))
      )
  )
})

// 收到推送：一条通知，同一个会话的消息叠着替换，不刷屏
self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch (err) {
    data = { body: event.data ? event.data.text() : '' }
  }
  const title = data.title || 'Slate'
  const body = data.body || ''
  const isCall = data.kind === 'call'
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      // 来电单独一个 tag：不被消息通知顶掉，响完还留在屏幕上
      tag: isCall ? 'slate-call' : data.url || 'slate-message',
      renotify: true,
      requireInteraction: isCall,
      data: { url: data.url || '/', kind: data.kind || 'message' },
    })
  )
})

// 点通知：已经开着就直接聚焦，没开就打开并跳到那条会话
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = (event.notification.data && event.notification.data.url) || '/'
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          try {
            client.navigate(target)
          } catch (err) {}
          return client.focus()
        }
      }
      if (self.clients.openWindow) return self.clients.openWindow(target)
    })
  )
})
