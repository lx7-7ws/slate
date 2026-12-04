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

export default function ChatPanel({ conv, me, messages, loading, hasMore, onLoadMore, onSend, onSendImage, onRecall, onBack, placeholder }) {
  const [input, setInput] = useState('')
  const [preview, setPreview] = useState(null)
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const bodyRef = useRef(null)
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

  function handleScroll() {
    const el = bodyRef.current
    if (!el) return
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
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
          if (message.msgType === 3) {
            return (
              <div key={message.id ?? `${message.seq}`} className="msg-recall">
                {mine ? '你' : conv.name} 撤回了一条消息
              </div>
            )
          }
          return (
            <div key={message.id ?? `${message.seq}`} className={`msg-row ${mine ? 'mine' : ''}`}>
              {!mine && <Avatar user={{ nickname: conv.name, avatar: conv.avatar }} size="sm" />}
              <div className={`bubble ${mine ? 'mine' : 'theirs'} ${message.msgType === 2 ? 'media' : ''}`}>
                {message.msgType === 2 ? (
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
        <button className="btn sm send" onClick={submit} disabled={!input.trim() || sending}>
          发送
        </button>
      </div>

      <Lightbox src={preview} onClose={() => setPreview(null)} />
    </div>
  )
}
