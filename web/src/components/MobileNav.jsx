import Avatar from './Avatar'

const TAB_ITEMS = [
  ['chats', '消息'],
  ['contacts', '人'],
  ['discover', '墙']
]

export default function MobileNav({ user, tab, theme, onToggleTheme, onSwitch, onAddFriend, onCompose, pendingCount, totalUnread, onLogout, onSecurity, onProfile, onPush }) {

  return (
    <>
      <div className="m-nav">
        <button className="m-me" onClick={onProfile} aria-label="我的">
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

        {tab === 'contacts' ? (
          <button className="m-search-btn" onClick={onAddFriend} aria-label="添加好友">
            ＋
          </button>
        ) : tab === 'discover' ? (
          <button className="m-search-btn" onClick={onCompose} aria-label="发动态">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M4 20h4.2L20 8.2 15.8 4 4 15.8V20z" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
              <path d="M14.6 5.2 18.8 9.4" stroke="currentColor" strokeWidth="1.6" />
            </svg>
          </button>
        ) : (
          <span className="m-nav-spacer" />
        )}
      </div>

    </>
  )
}
