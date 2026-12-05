import React, { useEffect, useRef, useState } from 'react'
import qrcode from 'qrcode-generator'

/**
 * 二维码：把一段话或一个链接变成一张能被扫的图。
 * 全部在本地算，不发请求；图要么存进相册，要么直接发进某条会话。
 */
export default function QrPage({ onClose, conversations = [], onSendImageTo, onNotice }) {
  const [text, setText] = useState('')
  const [pickOpen, setPickOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    const side = canvas.width
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, side, side)
    const value = text.trim()
    if (!value) return

    let qr
    try {
      qr = qrcode(0, 'M')
      qr.addData(value)
      qr.make()
    } catch (err) {
      onNotice && onNotice('这段文字太长，一张码塞不下')
      return
    }
    const count = qr.getModuleCount()
    const quiet = 4
    const cell = side / (count + quiet * 2)
    ctx.fillStyle = '#12211f'
    for (let r = 0; r < count; r++) {
      for (let c = 0; c < count; c++) {
        if (qr.isDark(r, c)) {
          ctx.fillRect(
            Math.round((c + quiet) * cell),
            Math.round((r + quiet) * cell),
            Math.ceil(cell),
            Math.ceil(cell)
          )
        }
      }
    }
  }, [text, onNotice])

  function toBlob() {
    const canvas = canvasRef.current
    return new Promise((resolve) => {
      if (!canvas) return resolve(null)
      canvas.toBlob((b) => resolve(b), 'image/png')
    })
  }

  async function save() {
    const canvas = canvasRef.current
    if (!canvas || !text.trim()) return
    const a = document.createElement('a')
    a.download = 'qrcode.png'
    a.href = canvas.toDataURL('image/png')
    a.click()
    onNotice && onNotice('存好了，去相册里找')
  }

  async function sendTo(conv) {
    if (busy) return
    const blob = await toBlob()
    if (!blob) return
    setBusy(true)
    try {
      const file = new File([blob], 'qrcode.png', { type: 'image/png' })
      await onSendImageTo(conv.conversationId, file)
      setPickOpen(false)
      onNotice && onNotice(`发给「${conv.name}」了`)
    } catch (err) {
      onNotice && onNotice(err.message || '没发出去')
    } finally {
      setBusy(false)
    }
  }

  const ready = text.trim().length > 0

  return (
    <div className="qr-page">
      <div className="room-bar">
        <button className="room-back" onClick={onClose} aria-label="返回">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6">
            <path d="M15 4 L7 12 L15 20" strokeLinecap="round" />
          </svg>
        </button>
        <span className="room-title">二维码</span>
      </div>

      <div className="qr-body">
        <div className="room-lead">一段话，扫一下就走。</div>
        <div className="room-note">粘一个链接，或者写一句话。图在你手机上生成，不经过别的地方。</div>

        <div className={'qr-frame' + (ready ? '' : ' empty')}>
          <canvas ref={canvasRef} width="560" height="560" className="qr-canvas" />
          {!ready && <div className="qr-hint">这里会出一个码</div>}
        </div>

        <textarea
          className="qr-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="https://…  或者随便一句话"
          rows={3}
          maxLength={1200}
        />

        <button className="room-primary" disabled={!ready || busy} onClick={() => setPickOpen(true)}>
          发进聊天
        </button>
        <button className="room-ghost" disabled={!ready} onClick={save}>
          存进相册
        </button>

        {pickOpen && (
          <div className="qr-pick">
            <div className="qr-pick-title">发给谁</div>
            {conversations.length === 0 && <div className="room-note">还没有会话</div>}
            {conversations.map((c) => (
              <button className="qr-pick-row" key={c.conversationId} onClick={() => sendTo(c)}>
                <span className="qr-pick-name">{c.name}</span>
                {c.convType === 2 && <span className="conv-tag">厅</span>}
              </button>
            ))}
            <button className="qr-pick-row close" onClick={() => setPickOpen(false)}>
              算了
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
