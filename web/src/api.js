const TOKEN_KEY = 'chatclone.token'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || ''
}

// 图片地址需要带登录凭证：<img> 发不了请求头，所以把 token 放 query
export function fileUrl(path) {
  if (!path || typeof path !== 'string') return path
  if (!path.startsWith('/files/')) return path
  const token = getToken()
  if (!token) return path
  return `${path}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(token)}`
}

// 上传前在手机本地压一遍：最长边 1920、质量 0.85，流量能省八成以上
async function compressImage(file) {
  if (!file || !file.type || !file.type.startsWith('image/')) return file
  if (file.type === 'image/gif') return file // 动图不压，压了就不动了
  try {
    const bitmap = await createImageBitmap(file)
    const longest = Math.max(bitmap.width, bitmap.height)
    const scale = Math.min(1, 1920 / longest)
    if (scale === 1 && file.size < 400 * 1024) {
      bitmap.close && bitmap.close()
      return file
    }
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    bitmap.close && bitmap.close()
    const keepPng = file.type === 'image/png'
    const blob = await new Promise((resolve) =>
      canvas.toBlob(resolve, keepPng ? 'image/png' : 'image/jpeg', keepPng ? undefined : 0.85)
    )
    if (!blob || blob.size >= file.size) return file
    const base = (file.name || 'image').replace(/\.[^.]+$/, '')
    return new File([blob], `${base}.${keepPng ? 'png' : 'jpg'}`, {
      type: keepPng ? 'image/png' : 'image/jpeg'
    })
  } catch (err) {
    return file // 压缩失败就原图上传，不挡流程
  }
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request(path, { method = 'GET', body } = {}) {
  const headers = { 'Content-Type': 'application/json' }
  const token = getToken()
  if (token) headers.Authorization = `Bearer ${token}`

  const res = await fetch(path, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  })
  const payload = await res.json().catch(() => ({ code: 500, message: '响应解析失败' }))
  if (payload.code !== 0) {
    if (res.status === 401 || payload.code === 401) {
      setToken('')
      window.dispatchEvent(new Event('slate:unauthorized'))
    }
    const error = new Error(payload.message || '请求失败')
    error.code = payload.code
    throw error
  }
  return payload.data
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const raw = atob(base64)
  const output = new Uint8Array(raw.length)
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i)
  return output
}

/** 打开消息通知：申请权限 -> 订阅 -> 存到服务器 */
export async function enablePush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw new Error('这个浏览器不支持通知')
  }
  const standalone =
    window.navigator.standalone === true ||
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
  if (!standalone && /iPhone|iPad|iPod/.test(window.navigator.userAgent)) {
    throw new Error('要先把这个 App 添加到主屏，iPhone 才能收通知')
  }
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('没有拿到通知权限')
  const reg = await navigator.serviceWorker.ready
  const { key } = await request('/api/push/public-key')
  if (!key) throw new Error('服务器还没准备好推送')
  const existed = await reg.pushManager.getSubscription()
  const sub =
    existed ||
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(key)
    }))
  await request('/api/push/subscribe', { method: 'POST', body: sub.toJSON() })
}

export async function disablePush() {
  if (!('serviceWorker' in navigator)) return
  const reg = await navigator.serviceWorker.ready
  const sub = await reg.pushManager.getSubscription()
  if (!sub) return
  await request('/api/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {})
  await sub.unsubscribe()
}

// 导出数据：带 token 取回 JSON 后直接存成文件
export async function exportMine() {
  const token = getToken()
  const res = await fetch('/api/export/mine', { headers: { Authorization: `Bearer ${token}` } })
  if (!res.ok) throw new Error('导出失败（HTTP ' + res.status + '）')
  const text = await res.text()
  let json
  try { json = JSON.parse(text) } catch (e) { throw new Error('返回内容不是 JSON') }
  if (json.code !== 0) throw new Error(json.message || '导出失败')
  return json.data
}

export function saveJson(name, data) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const api = {
  register: (data) => request('/api/auth/register', { method: 'POST', body: data }),
  login: (data) => request('/api/auth/login', { method: 'POST', body: data }),
  securityQuestion: (username) =>
    request(`/api/auth/security-question?username=${encodeURIComponent(username)}`),
  verifyAnswer: (data) => request('/api/auth/verify-answer', { method: 'POST', body: data }),
  resetPassword: (data) => request('/api/auth/reset-password', { method: 'POST', body: data }),
  setSecurity: (data) => request('/api/user/security', { method: 'PUT', body: data }),
  me: () => request('/api/user/me'),
  settings: () => request('/api/user/settings'),
  saveSettings: (data) => request('/api/user/settings', { method: 'PUT', body: data }),
  changePassword: (data) => request('/api/user/password', { method: 'POST', body: data }),
  updateMe: (data) => request('/api/user/me', { method: 'PUT', body: data }),
  profileMe: () => request('/api/profile/me'),
  profileOf: (userId) => request(`/api/profile/${userId}`),
  searchUsers: (keyword) => request(`/api/user/search?keyword=${encodeURIComponent(keyword)}`),

  friends: () => request('/api/friend/list'),
  requests: () => request('/api/friend/requests'),
  sendRequest: (data) => request('/api/friend/request', { method: 'POST', body: data }),
  handleRequest: (id, accept) =>
    request(`/api/friend/request/${id}/handle`, { method: 'POST', body: { accept } }),
  updateRemark: (data) => request('/api/friend/remark', { method: 'PUT', body: data }),
  deleteFriend: (friendId) => request(`/api/friend/${friendId}`, { method: 'DELETE' }),

  conversations: () => request('/api/chat/conversations'),
  openChat: (peerId) => request('/api/chat/open', { method: 'POST', body: { peerId } }),
  messages: (id, beforeSeq, afterSeq) => {
    const query = new URLSearchParams()
    if (beforeSeq) query.set('beforeSeq', beforeSeq)
    if (afterSeq) query.set('afterSeq', afterSeq)
    const suffix = query.toString() ? `?${query}` : ''
    return request(`/api/chat/conversations/${id}/messages${suffix}`)
  },
  sendMessage: (id, data) =>
    request(`/api/chat/conversations/${id}/messages`, { method: 'POST', body: data }),
  deleteMessage: (id, messageId) =>
    request(`/api/chat/conversations/${id}/messages/${messageId}`, { method: 'DELETE' }),
  flagMessage: (id, messageId) =>
    request(`/api/chat/conversations/${id}/messages/${messageId}/flag`, { method: 'POST' }),
  groupCreate: (name, memberIds) =>
    request('/api/group/create', { method: 'POST', body: { name, memberIds } }),
  groupInfo: (id) => request(`/api/group/${id}`),
  groupRename: (id, name) =>
    request(`/api/group/${id}/name`, { method: 'POST', body: { name } }),
  callLog: (id, seconds) =>
    request(`/api/chat/conversations/${id}/call-log`, { method: 'POST', body: { seconds } }),
  setPin: (id, pinned) =>
    request(`/api/chat/conversations/${id}/pin`, { method: 'POST', body: { muted: pinned } }),
  clearHistory: (id) =>
    request(`/api/chat/conversations/${id}/messages/all`, { method: 'DELETE' }),
  setMute: (id, muted) =>
    request(`/api/chat/conversations/${id}/mute`, { method: 'POST', body: { muted } }),
  groupAvatar: (id, avatar) =>
    request(`/api/group/${id}/avatar`, { method: 'POST', body: { avatar } }),
  groupAddMembers: (id, userIds) =>
    request(`/api/group/${id}/members`, { method: 'POST', body: { userIds } }),
  groupRemoveMember: (id, userId) =>
    request(`/api/group/${id}/members/${userId}`, { method: 'DELETE' }),
  groupLeave: (id) => request(`/api/group/${id}/leave`, { method: 'POST' }),
  recallMessage: (id, messageId) =>
    request(`/api/chat/conversations/${id}/messages/${messageId}/recall`, { method: 'POST' }),
  uploadImage: async (file) => {
    const form = new FormData()
    form.append('file', await compressImage(file))
    const headers = {}
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const res = await fetch('/api/upload', { method: 'POST', headers, body: form })
    const payload = await res.json().catch(() => ({ code: 500, message: '上传失败' }))
    if (payload.code !== 0) throw new Error(payload.message || '上传失败')
    return payload.data
  },
  searchMessages: ({ q = '', conversationId, from, to, offset = 0, flagged = false } = {}) => {
    const params = []
    if (q) params.push(`q=${encodeURIComponent(q)}`)
    if (conversationId) params.push(`conversationId=${conversationId}`)
    if (from) params.push(`from=${from}`)
    if (to) params.push(`to=${to}`)
    if (offset) params.push(`offset=${offset}`)
    if (flagged) params.push('flagged=1')
    return request(`/api/chat/search?${params.join('&')}`)
  },
  uploadAudio: async (file) => {
    const form = new FormData()
    form.append('file', file)
    const headers = {}
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`
    const res = await fetch('/api/upload', { method: 'POST', headers, body: form })
    const payload = await res.json().catch(() => ({ code: 500, message: '上传失败' }))
    if (payload.code !== 0) throw new Error(payload.message || '上传失败')
    return payload.data
  },
  backupStatus: () => request('/api/backup/status'),
  backupRun: () => request('/api/backup/run', { method: 'POST' }),

  markRead: (id, seq) =>
    request(`/api/chat/conversations/${id}/read`, { method: 'POST', body: { seq } }),

  moments: () => request('/api/moment/feed'),
  publishMoment: (data) => request('/api/moment/publish', { method: 'POST', body: data }),
  likeMoment: (id) => request(`/api/moment/${id}/like`, { method: 'POST' }),
  commentMoment: (id, content, replyTo) =>
    request(`/api/moment/${id}/comment`, {
      method: 'POST',
      body: replyTo ? { content, replyTo } : { content },
    }),
  deleteMoment: (id) => request(`/api/moment/${id}`, { method: 'DELETE' }),
  upload: async (file) => {
    const form = new FormData()
    form.append('file', file)
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: getToken() ? { Authorization: `Bearer ${getToken()}` } : {},
      body: form
    })
    const payload = await res.json()
    if (payload.code !== 0) throw new Error(payload.message || '上传失败')
    return payload.data
  }
}
