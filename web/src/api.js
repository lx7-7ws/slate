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
    const error = new Error(payload.message || '请求失败')
    error.code = payload.code
    throw error
  }
  return payload.data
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
  updateMe: (data) => request('/api/user/me', { method: 'PUT', body: data }),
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
  recallMessage: (id, messageId) =>
    request(`/api/chat/conversations/${id}/messages/${messageId}/recall`, { method: 'POST' }),
  uploadImage: async (file) => {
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
