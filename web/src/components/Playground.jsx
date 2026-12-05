// 玩法页：左上角钥匙孔点进来。全部是 Slate 自己想出来的小玩法，不是别家的功能。
// 目前只放了骨架，做好的会亮起来，没做的标「未开」。
const PLAYS = [
  { key: 'plate', name: '门牌号', desc: '四位数字，加好友只报号码，不暴露账号', ready: false },
  { key: 'quiet', name: '静默', desc: '主动安静一段时间，对方只看到一条细灰线', ready: false },
  { key: 'knock', name: '敲门', desc: '长按头像两秒，轻轻振一下，不说话', ready: false },
  { key: 'cut', name: '剪下', desc: '长按一条消息，贴到自己的墙上', ready: false },
  { key: 'echo', name: '回声', desc: '对方读到你的话时，气泡边缘亮一下', ready: false },
  { key: 'room', name: '两小时的厅', desc: '建厅时定个时限，到点自动散，不留残局', ready: false },
  { key: 'sheet', name: '我们的一页', desc: '一张只属于两个人的白纸，一起画', ready: false }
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
        <div className="play-title">玩法</div>
      </div>

      <div className="play-note">这些东西别人没有，也不打算有。</div>

      <div className="play-list">
        {PLAYS.map((p) => (
          <button
            key={p.key}
            className={`play-row ${p.ready ? '' : 'idle'}`}
            onClick={() => (p.ready ? null : onNotice && onNotice('「' + p.name + '」还没开'))}
          >
            <div className="play-main">
              <div className="play-name">{p.name}</div>
              <div className="play-desc">{p.desc}</div>
            </div>
            <div className="play-state">{p.ready ? '可用' : '未开'}</div>
          </button>
        ))}
      </div>
    </div>
  )
}
