// 最近用过的东西：只在本地存，不进数据库。
// 消息页往下拉，露出来的就是这几个。

const KEY = 'slate.recent'

export const LIVE = {
  jitui: { name: '鸡腿跑酷', img: '/shelf/jitui.png' },
  room: { name: '一次会话', img: '/shelf/room.png' },
  qr: { name: '二维码' }
}

export function getRecent() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || '[]')
    return raw.filter((k) => LIVE[k]).slice(0, 4)
  } catch (err) {
    return []
  }
}

export function pushRecent(key) {
  if (!LIVE[key]) return
  const rest = getRecent().filter((k) => k !== key)
  try {
    localStorage.setItem(KEY, JSON.stringify([key, ...rest].slice(0, 4)))
  } catch (err) {}
}
