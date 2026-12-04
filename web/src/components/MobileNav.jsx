import { useState } from 'react'
import Avatar from './Avatar'

const TAB_ITEMS = [
  ['chats', '消息'],
  ['contacts', '人'],
  ['discover', '墙']
]

export default function MobileNav({ user, tab, theme, onToggleTheme, onSwitch, onAddFriend, pendingCount, totalUnread, onLogout, onSecurity, onProfile, onPush }) {
  const [meOpen, setMeOpen] = useState(false)

  return (
    <>
      <div className="m-nav">
        <button className="m-me" onClick={() => setMeOpen(true)} aria-label="我的">
          <Avatar user={user} size="sm" />
        </button>

        <div className="m-pill">
          {TAB_ITEMS.map(([key, label]) => {
            const dot = key === 'contacts' ? pendingCount > 0 : key === 'chats' ? totalUnread > 0 : false
            return (
              <button
                key={key}
                className={`m-pill-item ${tab === key ? 'on' : ''}`}
                onClick={() => onSwitch(key)}
              >
                {label}
                {dot && <span className="dot" />}
              </button>
            )
          })}
        </div>

        <button className="m-search-btn" onClick={onAddFriend} aria-label="添加好友">
          ＋
        </button>
      </div>

      {meOpen && (
        <div className="modal-mask" onClick={() => setMeOpen(false)}>
          <div className="modal m-me-card" onClick={(e) => e.stopPropagation()}>
            <div className="m-me-head">
              <Avatar user={user} size="lg" />
              <div style={{ minWidth: 0 }}>
                <div className="m-me-name">{user.nickname}</div>
                <div className="tiny">@{user.username}</div>
              </div>
            </div>
            <div className="m-me-grid">
              <button className="m-cell" onClick={onToggleTheme}>
                {theme === 'light' ? '深色' : '浅色'}
              </button>
              <button
                className="m-cell"
                onClick={() => {
                  setMeOpen(false)
                  onProfile && onProfile()
                }}
              >
                我的主页
              </button>
              <button
                className="m-cell"
                onClick={() => {
                  setMeOpen(false)
                  onPush && onPush()
                }}
              >
                消息通知
              </button>
              <button
                className="m-cell"
                onClick={() => {
                  setMeOpen(false)
                  onSecurity()
                }}
              >
                密保问题
              </button>
            </div>
            <div className="m-me-ops">
              <button className="btn ghost" onClick={() => setMeOpen(false)}>
                关闭
              </button>
              <button className="btn danger" onClick={onLogout}>
                退出登录
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
