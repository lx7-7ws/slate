import { useEffect, useRef, useState } from 'react'
import Avatar from './Avatar'

function fmt(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0')
  const s = String(sec % 60).padStart(2, '0')
  return `${m}:${s}`
}

/**
 * 语音通话界面：全屏白底 / 收成顶部小胶囊。
 * 通话逻辑（RTCPeerConnection）放在 Home 里，这里只负责画界面和交互手势。
 */
export default function CallScreen({
  call,
  onAccept,
  onDecline,
  onHangup,
  onToggleMute,
  onToggleMin
}) {
  const [sec, setSec] = useState(0)
  const timer = useRef(0)

  useEffect(() => {
    window.clearInterval(timer.current)
    if (call.status === 'talking' && call.startedAt) {
      setSec(0)
      timer.current = window.setInterval(() => {
        setSec(Math.floor((Date.now() - call.startedAt) / 1000))
      }, 1000)
    }
    return () => window.clearInterval(timer.current)
  }, [call.status, call.startedAt])

  if (!call) return null

  const talking = call.status === 'talking'
  const incoming = call.status === 'incoming'
  const statusText = talking
    ? fmt(sec)
    : incoming
      ? '正在呼叫你…'
      : call.status === 'calling'
        ? '正在呼叫…'
        : '连接已断开'

  if (call.minimized && (talking || call.status === 'calling')) {
    return (
      <div className="call-pill">
        <Avatar user={{ nickname: call.peer.name, avatar: call.peer.avatar }} size="xs" />
        <span className="call-pill-name">{call.peer.name}</span>
        <span className="call-pill-time">{statusText}</span>
        {call.muted && <span className="call-pill-muted">静音</span>}
        <button className="call-pill-end" onClick={onHangup} aria-label="挂断">
          <PhoneIcon off />
        </button>
      </div>
    )
  }

  return (
    <div className="call-screen">
      <div className="call-top">Slate 语音通话</div>
      <div className="call-who">
        <Avatar user={{ nickname: call.peer.name, avatar: call.peer.avatar }} size="xl" />
      </div>
      <div className="call-name">{call.peer.name}</div>
      <div className={`call-status ${call.muted ? 'muted' : ''}`}>
        {call.muted ? '已静音 · ' : ''}
        {statusText}
      </div>

      {incoming ? (
        <div className="call-ops">
          <div className="call-op">
            <button className="call-btn gray" onClick={onDecline} aria-label="拒绝">
              <PhoneIcon off />
            </button>
            <span className="call-op-label">拒绝</span>
          </div>
          <div className="call-op">
            <button className="call-btn accent" onClick={onAccept} aria-label="接听">
              <PhoneIcon />
            </button>
            <span className="call-op-label">接听</span>
          </div>
        </div>
      ) : (
        <div className="call-ops three">
          <div className="call-op">
            <button
              className={`call-btn ${call.muted ? 'on' : 'gray'}`}
              onClick={onToggleMute}
              aria-label="静音"
            >
              <MicIcon off={call.muted} />
            </button>
            <span className="call-op-label">静音</span>
          </div>
          <div className="call-op">
            <button className="call-btn red" onClick={onHangup} aria-label="挂断">
              <PhoneIcon off />
            </button>
            <span className="call-op-label">挂断</span>
          </div>
          <div className="call-op">
            <button className="call-btn gray" onClick={onToggleMin} aria-label="小窗">
              <MinIcon />
            </button>
            <span className="call-op-label">小窗</span>
          </div>
        </div>
      )}
    </div>
  )
}

function PhoneIcon({ off }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <g transform={off ? 'rotate(135 12 12)' : undefined} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <path d="M6.5 3.8h3l1.4 3.6-2 1.6c.9 2.1 2.7 3.9 4.8 4.8l1.6-2 3.6 1.4v3c0 1.1-.9 2-2 2C9.7 18.2 5.8 14.3 4.5 6.8c-.2-1.1.6-2 2-3z" />
      </g>
    </svg>
  )
}

function MicIcon({ off }) {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
        <rect x="9" y="3.5" width="6" height="10" rx="3" />
        <path d="M5.5 11.5c0 3.6 2.9 6.5 6.5 6.5s6.5-2.9 6.5-6.5" />
        <path d="M12 18v2.8" />
        {off && <path d="M4 4l16 16" strokeWidth="2" />}
      </g>
    </svg>
  )
}

function MinIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
      <path d="M12 4.2 6.6 10h10.8L12 4.2z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
    </svg>
  )
}
