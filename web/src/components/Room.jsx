import { useEffect, useRef, useState } from 'react'

/**
 * 临时房间：只在内存里转发，谁走了话就没了。
 * 这一页不落任何记录，也不进通知。
 */
export default function Room({ onClose }) {
  const [phase, setPhase] = useState('lobby') // lobby | in
  const [digits, setDigits] = useState(['', '', '', ''])
  const [code, setCode] = useState('')
  const [messages, setMessages] = useState([])
  const [names, setNames] = useState([])
  const [me, setMe] = useState('')
  const [text, setText] = useState('')
  const [hint, setHint] = useState('')
  const [masked, setMasked] = useState(false)
  const wsRef = useRef(null)
  const inputs = useRef([])
  const listRef = useRef(null)

  useEffect(() => {
    const token = localStorage.getItem('chatclone.token') || ''
    const proto = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${proto}://${location.host}/ws/chat?token=${encodeURIComponent(token)}`)
    wsRef.current = ws
    ws.onmessage = (e) => {
      let msg
      try { msg = JSON.parse(e.data) } catch (err) { return }
      if (msg.event !== 'room') return
      const d = msg.data || {}
      if (d.kind === 'joined') {
        setCode(d.code)
        setPhase('in')
        setMessages([])
        setNames(d.names || [])
        setMe(d.me || '')
      } else if (d.kind === 'members') {
        setNames(d.names || [])
      } else if (d.kind === 'msg') {
        setMessages((prev) => [...prev, { id: Math.random(), from: d.from, text: d.text }])
      } else if (d.kind === 'error') {
        setHint(d.message || '进不去')
      } else if (d.kind === 'left') {
        setPhase('lobby')
        setMessages([])
        setCode('')
      }
    }
    ws.onopen = () => {
      const t = setTimeout(() => {
        if (!wsRef.current || wsRef.current.readyState !== 1) setHint('连不上，稍后再试')
        clearTimeout(t)
      }, 6000)
    }
    return () => {
      try { ws.readyState === 1 && ws.send(JSON.stringify({ type: 'room_leave' })) } catch (err) {}
      ws.close()
    }
  }, [])

  useEffect(() => {
    const onVis = () => setMasked(document.visibilityState === 'hidden')
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages])

  const send = (obj) => {
    const ws = wsRef.current
    if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj))
  }

  const setDigit = (i, v) => {
    const clean = v.replace(/[^0-9]/g, '').slice(-1)
    const next = [...digits]
    next[i] = clean
    setDigits(next)
    if (clean && i < 3) inputs.current[i + 1] && inputs.current[i + 1].focus()
  }

  const join = () => {
    const c = digits.join('')
    if (c.length < 4) return setHint('四位数字都要填满')
    setHint('')
    send({ type: 'room_join', code: c })
  }

  const create = () => {
    setHint('')
    send({ type: 'room_create' })
  }

  const leave = () => {
    send({ type: 'room_leave' })
    setPhase('lobby')
    setMessages([])
    setCode('')
  }

  if (phase === 'lobby') {
    return (
      <div className="room-page">
        <div className="room-bar">
          <button className="room-back" onClick={onClose} aria-label="返回">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6">
              <path d="M15 5 L8 12 L15 19" strokeLinecap="round" />
            </svg>
          </button>
          <span className="room-title">房间</span>
        </div>

        <div className="room-body">
          <div className="room-lead">进来，就走。</div>
          <div className="room-note">这间房没有记录。人走了，话就没了，服务器上什么都不留。</div>

          <div className="room-codes">
            {digits.map((d, i) => (
              <input
                key={i}
                ref={(el) => (inputs.current[i] = el)}
                className={'room-cell' + (d ? ' filled' : '') + (i === 0 ? ' focus' : '')}
                value={d}
                inputMode="numeric"
                maxLength={1}
                onChange={(e) => setDigit(i, e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Backspace' && !digits[i] && i > 0) inputs.current[i - 1].focus()
                }}
              />
            ))}
          </div>

          {hint && <div className="room-hint">{hint}</div>}

          <button className="room-primary" onClick={join}>进这间房</button>
          <button className="room-ghost" onClick={create}>新建一间</button>
        </div>

        <div className="room-foot">对面可以截图。这一条我挡不住。</div>
      </div>
    )
  }

  return (
    <div className="room-page">
      <div className="room-head">
        <div>
          <div className="room-code">{code}</div>
          <div className="room-people">{names.length} 人在里面</div>
        </div>
        <span className="room-spacer" />
        <button className="room-x" onClick={() => { leave(); onClose() }} aria-label="关掉这间房">✕</button>
      </div>

      <div className="room-msgs" ref={listRef}>
        {messages.length === 0 && <div className="room-blank">说两句就走</div>}
        {messages.map((m) => (
          <div className={'room-msg' + (m.from === me ? ' mine' : '')} key={m.id}>
            {m.from !== me && <div className="room-who">{m.from}</div>}
            <div className="room-bub">{m.text}</div>
          </div>
        ))}
      </div>

      <div className="room-input">
        <input
          className="room-field"
          value={text}
          placeholder="说点什么"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && text.trim()) {
              send({ type: 'room_say', text: text.trim() })
              setMessages((prev) => [...prev, { id: Math.random(), from: me, text: text.trim() }])
              setText('')
            }
          }}
        />
        <button
          className="room-send"
          onClick={() => {
            if (!text.trim()) return
            send({ type: 'room_say', text: text.trim() })
            setMessages((prev) => [...prev, { id: Math.random(), from: me, text: text.trim() }])
            setText('')
          }}
          aria-label="发出"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8">
            <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      </div>

      {masked && (
        <div className="room-mask">
          <div className="room-lock">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7">
              <rect x="5" y="10.5" width="14" height="9" rx="3" />
              <path d="M8.5 10.5V8.2a3.5 3.5 0 0 1 7 0v2.3" />
            </svg>
          </div>
          <div>已遮住</div>
        </div>
      )}
    </div>
  )
}
