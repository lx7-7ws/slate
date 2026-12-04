import Avatar from './Avatar'

const TAB_ITEMS = [
  ['chats', '消息'],
  ['contacts', '人'],
  ['discover', '墙']
]

export default function MobileNav({ user, tab, theme, onToggleTheme, onSwitch, onAddFriend, pendingCount, totalUnread, onLogout, onSecurity, onProfile, onPush }) {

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

        <button className="m-search-btn" onClick={onAddFriend} aria-label="添加好友">
          ＋
        </button>
      </div>

    </>
  )
}
