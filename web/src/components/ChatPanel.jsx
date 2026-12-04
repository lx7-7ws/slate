import { useEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar'
import Lightbox from '../components/Lightbox'
import { fileUrl } from '../api'

function timeLabel(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

export default function ChatPanel({ conv, me, messages, loading, hasMore, onLoadMore, onSend, onSendImage, onSendVoice, onRecall, onBack, placeholder, highlightSeq }) {
  const [input, setInput] = useState('')
  const [preview, setPreview] = useState(null)
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const [recCancel, setRecCancel] = useState(false)
  const [recTip, setRecTip] = useState('')
  const [playingId, setPlayingId] = useState(null)
  const bodyRef = useRef(null)
  const recRef = useRef(null)
  const recChunks = useRef([])
  const recPressed = useRef(false)
  const recCancelRef = useRef(false)
  const recTick = useRef(0)
  const recSeconds = useRef(0)
  const audioRef = useRef(null)
  const playingRef = useRef(null)
  const recStartY = useRef(0)
  const fileRef = useRef(null)
  const atBottomRef = useRef(true)

  useEffect(() => {
    atBottomRef.current = true
    const el = bodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [conv.conversationId])

  useEffect(() => {
    const el = bodyRef.current
    if (el && atBottomRef.current) el.scrollTop = el.scrollHeight
  }, [messages.length])

  // 从搜索跳进来时，滚到那条消息，并短暂描个边
  useEffect(() => {
    if (!highlightSeq) return
    const el = bodyRef.current
    if (!el) return
    const target = el.querySelector(`[data-seq="${highlightSeq}"]`)
    if (!target) return
    atBottomRef.current = false
    target.scrollIntoView({ block: 'center' })
  }, [highlightSeq, messages.length])

  function handleScroll() {
    const el = bodyRef.current
    if (!el) return
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
  }

  function stopTracks(stream) {
    if (!stream) return
    stream.getTracks().forEach((t) => t.stop())
  }

  function finishRec() {
    window.clearInterval(recTick.current)
    recTick.current = 0
    if (recRef.current && recRef.current.state !== 'inactive') recRef.current.stop()
  }

  async function startRec() {
    if (recRef.current) return
    setRecTip('')
    setRecCancel(false)
    recCancelRef.current = false
    let stream = null
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    } catch (err) {
      setRecTip('拿不到麦克风权限，检查一下设置')
      return
    }
    const cands = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm', 'audio/ogg']
    const mime = cands.find((m) => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || ''
    let rec
    try {
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined)
    } catch (err) {
      stopTracks(stream)
      setRecTip('这台设备不支持录音')
      return
    }
    recChunks.current = []
    recSeconds.current = 0
    rec.ondataavailable = (ev) => {
      if (ev.data && ev.data.size) recChunks.current.push(ev.data)
    }
    rec.onstop = async () => {
      stopTracks(stream)
      const type = rec.mimeType || 'audio/webm'
      const ext = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm'
      const bits = recChunks.current
      recChunks.current = []
      recRef.current = null
      setRecording(false)
      setRecCancel(false)
      if (recCancelRef.current || recSeconds.current < 1 || !bits.length) {
        if (!recCancelRef.current && recSeconds.current < 1) setRecTip('太短了，按久一点再说')
        return
      }
      const blob = new Blob(bits, { type })
      try {
        await onSendVoice(new File([blob], `voice.${ext}`, { type }), Math.round(recSeconds.current))
      } catch (err) {
        setRecTip(err.message || '发送失败')
      }
    }
    recRef.current = rec
    rec.start()
    setRecording(true)
    const startedAt = Date.now()
    recTick.current = window.setInterval(() => {
      const sec = (Date.now() - startedAt) / 1000
      recSeconds.current = sec
      setRecSec(Math.floor(sec))
      if (sec >= 60) finishRec()
    }, 200)
  }

  function pressStart(e) {
    if (!window.MediaRecorder) {
      setRecTip('这台设备不支持录音')
      return
    }
    recPressed.current = true
    recStartY.current = e.clientY
    e.currentTarget.setPointerCapture && e.currentTarget.setPointerCapture(e.pointerId)
    startRec()
  }

  function pressMove(e) {
    if (!recPressed.current) return
    const dy = e.clientY - recStartY.current
    // 上滑超过 60px 视为取消
    if (dy < -60) {
      recCancelRef.current = true
      setRecCancel(true)
    } else if (dy > -40) {
      recCancelRef.current = false
      setRecCancel(false)
    }
  }

  function pressEnd() {
    recPressed.current = false
    if (recRef.current) finishRec()
  }

  function togglePlay(message) {
    const src = fileUrl(String(message.content || '').split('|')[0])
    if (playingId === message.id) {
      if (audioRef.current) audioRef.current.pause()
      setPlayingId(null)
      return
    }
    if (audioRef.current) audioRef.current.pause()
    const audio = new Audio(src)
    audioRef.current = audio
    playingRef.current = message.id
    audio.onended = () => {
      setPlayingId(null)
    }
    audio.onerror = () => {
      setPlayingId(null)
      setRecTip('这条语音播不了')
    }
    audio.play().then(() => setPlayingId(message.id)).catch(() => setPlayingId(null))
  }

  async function submit() {
    const text = input.trim()
    if (!text || sending) return
    setSending(true)
    setInput('')
    try {
      await onSend(text)
    } finally {
      setSending(false)
    }
  }

  async function pickImage(event) {
    const file = event.target.files && event.target.files[0]
    event.target.value = ''
    if (!file || uploading) return
    setUploading(true)
    try {
      await onSendImage(file)
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="chat">
      <div className="chat-head">
        {onBack && (
          <button className="chat-back" onClick={onBack}>
            ←
          </button>
        )}
        <Avatar user={{ nickname: conv.name, avatar: conv.avatar }} size="sm" />
        <div>
          <div className="chat-name">{conv.name}</div>
          <div className="chat-status">对话中</div>
        </div>
        {hasMore && (
          <button className="chat-more" onClick={onLoadMore}>
            更早消息
          </button>
        )}
      </div>

      <div className="chat-body" ref={bodyRef} onScroll={handleScroll}>
        {loading && <div className="empty">加载中…</div>}
        {!loading && messages.length === 0 && <div className="empty">还没有消息，说句“你好”吧</div>}
        {messages.map((message) => {
          const mine = message.senderId === me.id
          const voiceSec =
            message.msgType === 4
              ? Math.max(1, Math.min(60, Number(String(message.content || '').split('|')[1]) || 1))
              : 0
          if (message.msgType === 3) {
            return (
              <div key={message.id ?? `${message.seq}`} className="msg-recall">
                {mine ? '你' : conv.name} 撤回了一条消息
              </div>
            )
          }
          return (
            <div
              key={message.id ?? `${message.seq}`}
              data-seq={message.seq}
              className={`msg-row ${mine ? 'mine' : ''} ${highlightSeq === message.seq ? 'highlight' : ''}`}
            >
              {!mine && <Avatar user={{ nickname: conv.name, avatar: conv.avatar }} size="sm" />}
              <div
                className={`bubble ${mine ? 'mine' : 'theirs'} ${message.msgType === 2 ? 'media' : ''} ${message.msgType === 4 ? 'voice' : ''}`}
                style={voiceSec ? { minWidth: Math.min(220, 96 + voiceSec * 5) } : undefined}
              >
                {message.msgType === 4 ? (
                  <button className="voice-play" onClick={() => togglePlay(message)}>
                    <span className="voice-icon">{playingId === message.id ? '❚❚' : '▶'}</span>
                    <span className="voice-dur">
                      {voiceSec}″
                    </span>
                  </button>
                ) : message.msgType === 2 ? (
                  <img
                    src={fileUrl(message.content)}
                    alt="图片"
                    className="bubble-image"
                    onClick={() => setPreview(fileUrl(message.content))}
                  />
                ) : (
                  message.content
                )}
              </div>
              <div className="msg-meta">
                <span className="msg-time">{timeLabel(message.createdAt)}</span>
                {mine && (
                  <button className="msg-recall-btn" onClick={() => onRecall(message)}>
                    撤回
                  </button>
                )}
              </div>
            </div>
          )
        })}
      </div>

      {recording && (
        <div className={`rec-mask ${recCancel ? 'cancel' : ''}`}>
          <div className="rec-time">{recSec}″</div>
          <div className="rec-hint">{recCancel ? '松手取消' : '松开发送，上滑取消'}</div>
        </div>
      )}

      <div className="chat-input">
        <button
          className="icon-btn"
          onClick={() => fileRef.current && fileRef.current.click()}
          disabled={uploading}
          title="发送图片"
        >
          {uploading ? '…' : '＋'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/gif,image/webp"
          onChange={pickImage}
          hidden
        />
        <textarea
          value={input}
          rows={1}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder={placeholder || '输入消息，Enter 发送'}
        />
        <button
          className={`icon-btn rec-btn ${recording ? 'on' : ''}`}
          onPointerDown={pressStart}
          onPointerUp={pressEnd}
          onPointerCancel={pressEnd}
          onPointerMove={pressMove}
          title="按住说话"
        >
          ◉
        </button>
        <button className="btn sm send" onClick={submit} disabled={!input.trim() || sending}>
          发送
        </button>
      </div>

      {recTip && (
        <div className="rec-tip" onClick={() => setRecTip('')}>
          {recTip}
        </div>
      )}

      <Lightbox src={preview} onClose={() => setPreview(null)} />
    </div>
  )
}
