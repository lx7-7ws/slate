// 后院：钥匙孔进来。这里是 Slate 不对外的一块地方，功能和小玩法都装在这排柜子里。
// 每个东西一张独立横卡：左边一个小标记，右边显示状态。

const ICONS = {
  plate: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <rect x="3.5" y="4.5" width="17" height="15" rx="3" />
      <path d="M7 10h4M7 14h4M14.5 10h2.5M14.5 14h2.5" strokeLinecap="round" />
    </svg>
  ),
  quiet: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M15 4.2A8.6 8.6 0 1 0 15 19.8 7.4 7.4 0 0 1 15 4.2Z" strokeLinecap="round" />
    </svg>
  ),
  knock: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="9" cy="12" r="3.2" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7" strokeLinecap="round" />
    </svg>
  ),
  cut: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M6 4.5 15 17M18 4.5 9 17" strokeLinecap="round" />
      <circle cx="6.2" cy="18.6" r="2.2" />
      <circle cx="17.8" cy="18.6" r="2.2" />
    </svg>
  ),
  echo: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 9.5a5 5 0 0 1 0 5M9 7a9 9 0 0 1 0 10M13 4.5a13 13 0 0 1 0 15" strokeLinecap="round" />
    </svg>
  ),
  room: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 7.8V12l3 1.8" strokeLinecap="round" />
    </svg>
  ),
  sheet: (
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
      <path d="M5 4.5h10l4 4v11h-14z" />
      <path d="M15 4.5v4h4" />
    </svg>
  )
}

const TILES = [
  { key: 'plate', name: '门牌号' },
  { key: 'quiet', name: '静默' },
  { key: 'room', name: '两小时的厅' },
  { key: 'knock', name: '敲门' },
  { key: 'cut', name: '剪下' },
  { key: 'echo', name: '回声' },
  { key: 'sheet', name: '我们的一页' }
]

export default function Playground({ onClose, onNotice }) {
  return (
    <div className="play-page">
      <div className="play-head">
        <button className="play-back" onClick={onClose} aria-label="返回">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M15 5 L8 12 L15 19" strokeLinecap="round" />
          </svg>
        </button>
        <div className="play-title">Yard</div>
      </div>

      <div className="play-note">Nothing here is for other people.</div>

      <div className="drawer-grid">
        {TILES.map((p) => (
          <button
            key={p.key}
            className="drawer"
            onClick={() => onNotice && onNotice('「' + p.name + '」还没开')}
          >
            <div className="drawer-glyph">{ICONS[p.key]}</div>
            <div className="drawer-foot">
              <span className="drawer-name">{p.name}</span>
              <span className="drawer-state">未开</span>
            </div>
          </button>
        ))}
        <button
          className="drawer empty"
          onClick={() => onNotice && onNotice('这一格还空着，下次放新的')}
        >
          <div className="drawer-glyph">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M12 5.5v13M5.5 12h13" strokeLinecap="round" />
            </svg>
          </div>
          <div className="drawer-foot">
            <span className="drawer-name">空着一格</span>
          </div>
        </button>
      </div>
    </div>
  )
}
