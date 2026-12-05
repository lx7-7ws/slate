import { useEffect, useState } from 'react'
import Room from './Room'
import QrPage from './QrPage'
import { pushRecent } from '../recent'

// 后院：钥匙孔进来。这里是 Slate 不对外的一块地方，功能和小玩法都装在这排柜子里。
// 每个东西一张独立横卡：左边一张图（用户自己传），右边是名字和状态。

const S = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round' }

const ICONS = {
  plate: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <rect x="3.6" y="4.6" width="16.8" height="14.8" rx="3.4" />
      <path d="M7.2 9.8h5.4M7.2 14h3.2M15.4 9.8h1.6M15.4 14h1.6" />
    </svg>
  ),
  quiet: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <path d="M14.6 4.3a8.4 7.6 0 1 0 0 15.4 6.2 6.2 0 0 1 0-15.4Z" />
      <path d="M18.6 9.2l2.6-2.6M18.6 14.8l2.6 2.6" />
    </svg>
  ),
  room: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <circle cx="12" cy="12" r="7.6" />
      <path d="M12 7.6V12l3.4 2" />
    </svg>
  ),
  knock: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <circle cx="8.4" cy="12" r="3" />
      <path d="M14.2 8.4a4.9 4.9 0 0 1 0 7.2M17.4 6a8.6 8.6 0 0 1 0 12" />
    </svg>
  ),
  cut: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <path d="M6.4 4.6 14.6 17M17.6 4.6 9.4 17" />
      <circle cx="6.6" cy="18.4" r="2.1" />
      <circle cx="17.4" cy="18.4" r="2.1" />
    </svg>
  ),
  echo: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <circle cx="5.4" cy="12" r="1.8" />
      <path d="M9.4 8.2a5.6 5.6 0 0 1 0 7.6M13.4 5.4a10 10 0 0 1 0 13.2M17.4 3.4a14 14 0 0 1 0 17.2" />
    </svg>
  ),
  jitui: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <path d="M13.6 15.4a5.2 4.6 0 1 0-6.4-6.4" />
      <path d="M9.6 13.4 17 20.8" />
      <path d="M17 20.8l1.9-1.9-5.4-5.4" />
    </svg>
  ),
  qr: (
    <svg viewBox="0 0 24 24" width="22" height="22" {...S}>
      <rect x="2.8" y="2.8" width="7.2" height="7.2" rx="1.8" />
      <rect x="14" y="2.8" width="7.2" height="7.2" rx="1.8" />
      <rect x="2.8" y="14" width="7.2" height="7.2" rx="1.8" />
      <rect x="5.3" y="5.3" width="2.2" height="2.2" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="16.5" y="5.3" width="2.2" height="2.2" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="5.3" y="16.5" width="2.2" height="2.2" rx="0.6" fill="currentColor" stroke="none" />
      <rect x="14.2" y="14.2" width="2.4" height="2.4" rx="0.7" fill="currentColor" stroke="none" />
      <rect x="18.8" y="14.2" width="2.4" height="2.4" rx="0.7" fill="currentColor" stroke="none" />
      <rect x="14.2" y="18.8" width="2.4" height="2.4" rx="0.7" fill="currentColor" stroke="none" />
      <rect x="19" y="19.4" width="2" height="1.8" rx="0.7" fill="currentColor" stroke="none" />
    </svg>
  ),
  sheet: (
    <svg viewBox="0 0 24 24" width="24" height="24" {...S}>
      <path d="M5.4 4.6h9.6l4 4v10.8H5.4z" />
      <path d="M15 4.6v4h4M8 12h8M8 15.4h5.4" />
    </svg>
  )
}

const TILES = [
  { key: 'jitui', name: 'Chicken Leg Run', desc: '网页游戏，复制链接去浏览器玩', state: '玩', img: '/shelf/jitui.png', url: 'https://4mfpmww0dnasz.doubao.link/app/app_17hsuycmdtn' },
  { key: 'plate', name: '门牌号', desc: '给这个厅一个固定的号码', state: '未开' },
  { key: 'quiet', name: '静默', desc: '两小时内，消息不响不弹', state: '未开' },
  { key: 'room', name: '一次会话', desc: '进来就走，说过的话不留', img: '/shelf/room.png', state: '开', room: true },
  { key: 'knock', name: '敲门', desc: '对方点一下你的头像，你才知道', state: '未开' },
  { key: 'cut', name: '剪下', desc: '把一条消息剪下来，贴到墙上', state: '未开' },
  { key: 'echo', name: '回声', desc: '对方读到，气泡边上亮一下', state: '未开' },
  { key: 'qr', name: '转码', desc: '把一段话变成一张能被扫的图', state: '开', qr: true },
  { key: 'sheet', name: '我们的一页', desc: '一张只有两个人能看的纸', state: '未开' }
]

export default function Playground({ onClose, onNotice, conversations = [], onSendImageTo, initial }) {
  const [link, setLink] = useState(null)
  const [copied, setCopied] = useState(false)
  const [roomOpen, setRoomOpen] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)

  // 从消息页下拉那一栏点进来时，直接开到那一格
  useEffect(() => {
    if (!initial) return
    if (initial === 'room') setRoomOpen(true)
    else if (initial === 'qr') setQrOpen(true)
    else if (initial === 'jitui') {
      const t = TILES.find((x) => x.key === 'jitui')
      if (t && t.url) setLink(t)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const copy = async (u) => {
    try {
      await navigator.clipboard.writeText(u)
    } catch (e) {
      const el = document.createElement('textarea')
      el.value = u
      document.body.appendChild(el)
      el.select()
      document.execCommand('copy')
      el.remove()
    }
    setCopied(true)
  }

  // 会话是整页的，打开时连 Shelf 一起从屏幕上撤掉，底下不能露出「下一件」
  if (roomOpen) return <Room onClose={() => setRoomOpen(false)} />
  if (qrOpen)
    return (
      <QrPage
        onClose={() => setQrOpen(false)}
        conversations={conversations}
        onSendImageTo={onSendImageTo}
        onNotice={onNotice}
      />
    )

  return (
    <div className="play-page">
      <div className="play-head">
        <button className="play-back" onClick={onClose} aria-label="返回">
          <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M15 5 L8 12 L15 19" strokeLinecap="round" />
          </svg>
        </button>
        <div className="play-title">Shelf</div>
      </div>

      <div className="play-note">工具、玩的，还有几样奇怪的东西。</div>

      <div className="shelf-list">
        {TILES.map((p) => (
          <button
            key={p.key}
            className={'shelf-item' + (p.url || p.room || p.qr ? ' live' : '')}
            onClick={() => {
              if (p.room) { pushRecent('room'); setRoomOpen(true); return }
              if (p.qr) { pushRecent('qr'); setQrOpen(true); return }
              if (p.url) { pushRecent(p.key); setLink(p); setCopied(false); return }
              onNotice && onNotice('「' + p.name + '」还没开')
            }}
          >
            <div className="shelf-img">
              {p.img ? <img src={p.img} alt="" /> : ICONS[p.key]}
            </div>
            <div className="shelf-text">
              <div className="shelf-name">{p.name}</div>
              <div className="shelf-desc">{p.desc}</div>
            </div>
            <span className={'shelf-state' + (p.url || p.room || p.qr ? ' on' : '')}>{p.state}</span>
          </button>
        ))}
        <button
          className="shelf-item empty"
          onClick={() => onNotice && onNotice('这一格还空着，下次放新的')}
        >
          <div className="shelf-img">
            <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M12 5.5v13M5.5 12h13" strokeLinecap="round" />
            </svg>
          </div>
          <div className="shelf-text">
            <div className="shelf-name">下一件</div>
            <div className="shelf-desc">还空着</div>
          </div>
        </button>
      </div>


      {link && (
        <div className="link-mask" onClick={() => setLink(null)}>
          <div className="link-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="link-title">{link.name}</div>
            <div className="link-desc">这个游戏是网页版的。复制下面这串，去浏览器打开就能玩。</div>
            <div className="link-url">{link.url}</div>
            <button className="link-copy" onClick={() => copy(link.url)}>
              {copied ? '已复制' : '复制链接'}
            </button>
            <button className="link-open" onClick={() => { window.open(link.url, '_blank') }}>
              直接打开
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
