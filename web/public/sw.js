// 最简 Service Worker：让浏览器判定"可安装"，并为导航请求提供离线兜底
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

  // 导航：网络优先，成功则顺带更新外壳缓存；断网时回退到缓存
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
