import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar'
import Lightbox from '../components/Lightbox'
import Board from '../components/Board'
import { api, fileUrl } from '../api'

const SEARCH_RANGES = [
  { key: 'all', label: '全部' },
  { key: 'today', label: '今天' },
  { key: 'yesterday', label: '昨天' },
  { key: 'week', label: '近 7 天' }
]

function rangeOf(key) {
  if (key === 'all') return {}
  const now = new Date()
  const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate())
  if (key === 'today') {
    return { from: startOfDay(now).getTime(), to: now.getTime() + 60000 }
  }
  if (key === 'yesterday') {
    const y = new Date(now)
    y.setDate(y.getDate() - 1)
    const s0 = startOfDay(y).getTime()
    return { from: s0, to: s0 + 86400000 }
  }
  const s0 = new Date(now)
  s0.setDate(now.getDate() - 6)
  return { from: startOfDay(s0).getTime(), to: now.getTime() + 60000 }
}

function timeLabel(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function hitLabel(value) {
  if (!value) return ''
  const d = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(d.getTime())) return ''
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`
}

export default function ChatPanel({ friends = [], peerRead = 0, onDelete, onMuteChange, onClearHistory, onConvRefresh, onStartCall, conv, me, messages, loading, hasMore, onLoadMore, onSend, onSendImage, onSendVoice, onRecall, onToggleFlag, onBack, placeholder, highlightSeq, onOpenHit, peerTyping, onTyping }) {
  const [input, setInput] = useState('')
  const [preview, setPreview] = useState(null)
  const [sending, setSending] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [boardOpen, setBoardOpen] = useState(false)
  const boardTimer = useRef(0)
  const didLongPress = useRef(false)

  // 长按＋进画板；轻点还是发图片
  function plusDown() {
    didLongPress.current = false
    boardTimer.current = window.setTimeout(() => {
      didLongPress.current = true
      if (navigator.vibrate) navigator.vibrate(12)
      // iOS 会先把这半秒当成选字，把蓝选区连同手柄一起清掉，再浮画板
      try {
        const sel = document.getSelection()
        if (sel) sel.removeAllRanges()
      } catch (err) {}
      setBoardOpen(true)
    }, 420)
  }
  function plusUp() {
    if (boardTimer.current) {
      window.clearTimeout(boardTimer.current)
      boardTimer.current = 0
    }
  }
  const [searchOpen, setSearchOpen] = useState(false)
  const previewTimer = useRef(0)
  const [sq, setSq] = useState('')
  const [range, setRange] = useState('all')
  const [flagOnly, setFlagOnly] = useState(false)
  const [hits, setHits] = useState([])
  const [searchMore, setSearchMore] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const searchListRef = useRef(null)
  const [searching, setSearching] = useState(false)
  const searchTimer = useRef(0)
  const [recording, setRecording] = useState(false)
  const [recSec, setRecSec] = useState(0)
  const [recCancel, setRecCancel] = useState(false)
  const [recTip, setRecTip] = useState('')
  const [playingId, setPlayingId] = useState(null)
  const [confirmMsg, setConfirmMsg] = useState(null)
  const [quote, setQuote] = useState(null)
  const [quoteSheet, setQuoteSheet] = useState(null)
  const [newCount, setNewCount] = useState(0)
  const prevLenRef = useRef(null)
  const pressRef = useRef({ timer: 0, x: 0, y: 0 })
  const [members, setMembers] = useState(null)
  const [nameEditing, setNameEditing] = useState(false)
  const [nameDraft, setNameDraft] = useState('')
  const [localName, setLocalName] = useState(null)
  const avatarInputRef = useRef(null)
  const [memberPanel, setMemberPanel] = useState(false)
  const [chatMenu, setChatMenu] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [atPicker, setAtPicker] = useState(false)
  const bodyRef = useRef(null)

  // 键盘弹起/收起时，若本来就在底部就继续贴住底部（不打断正在看历史的）
  useEffect(() => {
    const onKb = () => {
      const el = bodyRef.current
      if (!el) return
      const nearBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 120
      if (!nearBottom) return
      window.setTimeout(() => {
        const box = bodyRef.current
        if (box) box.scrollTo({ top: box.scrollHeight, behavior: 'smooth' })
      }, 320)
    }
    window.addEventListener('slate:kb', onKb)
    return () => window.removeEventListener('slate:kb', onKb)
  }, [])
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
  const prevHeightRef = useRef(0)
  const loadingOlderRef = useRef(false)

  const isGroup = conv.convType === 2

  // 群里把 @某人 标出来
  function renderBody(text) {
    if (!isGroup || !text || typeof text !== 'string') return text
    return String(text).split(/(@[^\s@]+)/g).map((piece, i) =>
      piece.startsWith('@') ? (
        <span className="at-name" key={i}>{piece}</span>
      ) : (
        <Fragment key={i}>{piece}</Fragment>
      )
    )
  }

  useEffect(() => {
    if (!isGroup) {
      setMembers(null)
      setMemberPanel(false)
      return
    }
    api.groupInfo(conv.conversationId).then(setMembers).catch(() => {})
  }, [conv.conversationId, isGroup])

  useEffect(() => {
    atBottomRef.current = true
    const el = bodyRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [conv.conversationId])

  useEffect(() => {
    const el = bodyRef.current
    const prev = prevLenRef.current
    prevLenRef.current = messages.length
    if (loadingOlderRef.current) return
    if (!el) return
    // 往上翻着看历史的时候，新消息只记个数，不把人拽回底部
    const added = prev === null ? 0 : messages.length - prev
    if (!atBottomRef.current && added > 0) setNewCount((n) => n + added)
    if (atBottomRef.current) {
      setNewCount(0)
      el.scrollTop = el.scrollHeight
    }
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

  useEffect(() => {
    if (!searchOpen) {
      window.clearTimeout(searchTimer.current)
      setSq('')
      setHits([])
      setRange('all')
      setFlagOnly(false)
      setSearching(false)
    }
  }, [searchOpen])

  // 关键词 / 日期一变就查，输入停手 300ms
  useEffect(() => {
    if (!searchOpen) return
    const text = sq.trim()
    if (!text && range === 'all' && !flagOnly) {
      setHits([])
      setSearchMore(false)
      setSearching(false)
      return
    }
    setSearching(true)
    window.clearTimeout(searchTimer.current)
    searchTimer.current = window.setTimeout(async () => {
      try {
        const r = rangeOf(range)
        const rows = await api.searchMessages({
          q: text,
          conversationId: conv.conversationId,
          from: r.from,
          to: r.to,
          offset: 0,
          flagged: flagOnly
        })
        setHits(rows)
        setSearchMore(rows.length >= 40)
        if (searchListRef.current) searchListRef.current.scrollTop = 0
      } catch (err) {
        setHits([])
        setSearchMore(false)
      } finally {
        setSearching(false)
      }
    }, 300)
    return () => window.clearTimeout(searchTimer.current)
  }, [sq, range, flagOnly, searchOpen, conv.conversationId])

  function loadMoreHits() {
    const el = searchListRef.current
    if (!el || !searchMore || loadingMore) return
    if (el.scrollHeight - el.scrollTop - el.clientHeight > 120) return
    setLoadingMore(true)
    const r = rangeOf(range)
    api.searchMessages({
      q: sq.trim(),
      conversationId: conv.conversationId,
      from: r.from,
      to: r.to,
      offset: hits.length,
      flagged: flagOnly
    })
      .then((rows) => {
        setHits((prev) => {
          const seen = new Set(prev.map((h) => h.messageId))
          return prev.concat(rows.filter((h) => !seen.has(h.messageId)))
        })
        setSearchMore(rows.length >= 40)
      })
      .catch(() => setSearchMore(false))
      .finally(() => setLoadingMore(false))
  }

  function handleScroll() {
    const el = bodyRef.current
    if (!el) return
    atBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    if (atBottomRef.current) setNewCount(0)
    // 滑到最上面就自动加载更早的消息（不用点按钮）
    if (el.scrollTop < 70 && hasMore && !loadingMore && onLoadMore) {
      setLoadingMore(true)
      loadingOlderRef.current = true
      prevHeightRef.current = el.scrollHeight
      Promise.resolve(onLoadMore()).finally(() => setLoadingMore(false))
    }
  }

  // 加载更早的消息后，把滚动位置补回去（在绘制前补，画面才不跳）
  useLayoutEffect(() => {
    const el = bodyRef.current
    if (!el) return
    if (!prevHeightRef.current) {
      loadingOlderRef.current = false
      return
    }
    const delta = el.scrollHeight - prevHeightRef.current
    if (delta > 0) el.scrollTop = el.scrollTop + delta
    prevHeightRef.current = 0
    loadingOlderRef.current = false
  }, [messages.length])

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

  // 双击一条消息：折角 / 展平。比长按更好按，也不跟系统的长按菜单打架。
  const tapRef = useRef({ id: null, t: 0 })
  function handleTap(message) {
    if (!message.id || !onToggleFlag) return false
    const now = Date.now()
    if (tapRef.current.id === message.id && now - tapRef.current.t < 320) {
      tapRef.current = { id: null, t: 0 }
      if (previewTimer.current) {
        window.clearTimeout(previewTimer.current)
        previewTimer.current = 0
      }
      if (navigator.vibrate) navigator.vibrate(10)
      onToggleFlag(message)
      return true
    }
    tapRef.current = { id: message.id, t: now }
    return false
  }

  // 长按一条消息：引用它 / 复制它。双击留给折角，两者不打架。
  function msgDown(e, message, mine) {
    if (!message || message.msgType === 3) return
    pressRef.current.x = e.clientX
    pressRef.current.y = e.clientY
    if (pressRef.current.timer) window.clearTimeout(pressRef.current.timer)
    pressRef.current.timer = window.setTimeout(() => {
      pressRef.current.timer = 0
      try {
        const sel = document.getSelection()
        if (sel) sel.removeAllRanges()
      } catch (err) {}
      if (navigator.vibrate) navigator.vibrate(12)
      setQuoteSheet({ ...message, __mine: !!mine })
    }, 460)
  }
  function msgMove(e) {
    if (!pressRef.current.timer) return
    if (Math.abs(e.clientX - pressRef.current.x) > 10 ||
        Math.abs(e.clientY - pressRef.current.y) > 10) msgUp()
  }
  function msgUp() {
    if (pressRef.current.timer) {
      window.clearTimeout(pressRef.current.timer)
      pressRef.current.timer = 0
    }
  }

  function quoteTextOf(m) {
    if (!m) return ''
    if (m.msgType === 2) return '[图片]'
    if (m.msgType === 4) return '[语音]'
    const t = String(m.content || '').replace(/\s+/g, ' ').trim()
    return t.length > 40 ? t.slice(0, 40) + '…' : t
  }

  async function submit() {
    const text = input.trim()
    if (!text || sending) return
    setSending(true)
    try {
      const ok = await onSend(text, quote && quote.id)
      if (ok !== false) {
        setInput('')
        setQuote(null)
      }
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

  // 我发的最后一条消息序号：只在它下面显示「已读」
  let lastMine = 0
  for (const m of messages) {
    if (me && m.senderId === me.id && m.seq > lastMine) lastMine = m.seq
  }

  return (
    <div className="chat">
      <div className="chat-head">
        {onBack && (
          <button className="chat-back" onClick={onBack}>
            ←
          </button>
        )}
        <Avatar
          user={{ nickname: localName || conv.name, avatar: members?.avatar || conv.avatar }}
          size="sm"
        />
        <div className="chat-title">
          <div className="chat-name">{localName || conv.name}</div>
          <div className="chat-status">
            {peerTyping ? '正在输入…' : isGroup ? `${members ? members.memberCount : conv.memberCount || ''} 人` : '对话中'}
          </div>
        </div>
        {hasMore && (
          <button className="chat-more" onClick={onLoadMore}>
            更早消息
          </button>
        )}
        {isGroup && (
          <button className="chat-people-btn" onClick={() => setMemberPanel(true)} aria-label="成员">
            成员
          </button>
        )}
        <button
          className="chat-menu-btn"
          onClick={() => setChatMenu(true)}
          aria-label="更多"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="5" cy="12" r="1.9" fill="currentColor" />
            <circle cx="12" cy="12" r="1.9" fill="currentColor" />
            <circle cx="19" cy="12" r="1.9" fill="currentColor" />
          </svg>
        </button>
        <button
          className="chat-search-btn"
          onClick={() => setSearchOpen(true)}
          title="搜索这个会话的聊天记录"
          aria-label="搜索这个会话的聊天记录"
        >
          <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
            <circle cx="10.5" cy="10.5" r="6.4" fill="none" stroke="currentColor" strokeWidth="1.7" />
            <path d="M15.4 15.4 19.6 19.6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
          </svg>
        </button>
      </div>

      <div className="chat-body" ref={bodyRef} onScroll={handleScroll}>
        {loading && <div className="empty">加载中…</div>}
        {!loading && messages.length === 0 && <div className="empty">还没有消息，说句“你好”吧</div>}
        {messages.map((message, index) => {
          const mine = message.senderId === me.id
          const voiceSec =
            message.msgType === 4
              ? Math.max(1, Math.min(60, Number(String(message.content || '').split('|')[1]) || 1))
              : 0
          if (message.msgType === 5) {
            return (
              <div key={message.id ?? `${message.seq}`} className="msg-recall">
                {mine ? '你' : conv.name} · {message.content}
              </div>
            )
          }
          if (message.msgType === 3) {
            return (
              <div key={message.id ?? `${message.seq}`} className="msg-recall">
                {mine ? '你' : isGroup ? message.senderName || conv.name : conv.name} 撤回了一条消息
              </div>
            )
          }
          return (
            <div
              key={message.id ?? `${message.seq}`}
              data-seq={message.seq}
              className={`msg-row ${mine ? 'mine' : ''} ${highlightSeq === message.seq ? 'highlight' : ''}`}
              onPointerDown={(e) => msgDown(e, message, mine)}
              onPointerMove={msgMove}
              onPointerUp={msgUp}
              onPointerCancel={msgUp}
              onPointerLeave={msgUp}
              onContextMenu={(e) => e.preventDefault()}
            >
              {!mine && (
                <Avatar
                  user={{
                    nickname: isGroup ? message.senderName || conv.name : conv.name,
                    avatar: isGroup ? message.senderAvatar || conv.avatar : conv.avatar
                  }}
                  size="sm"
                />
              )}
              {!mine ? (
                <div className="bubble-col">
                  {isGroup && <div className="msg-sender">{message.senderName || conv.name}</div>}
                  <div
                    className={`bubble ${mine ? 'mine' : 'theirs'} ${message.msgType === 2 ? 'media' : ''} ${message.msgType === 4 ? 'voice' : ''} ${message.flagged ? 'flagged' : ''}`}
                    style={voiceSec ? { minWidth: Math.min(220, 96 + voiceSec * 5) } : undefined}
                    onClickCapture={(e) => {
                      if (handleTap(message)) {
                        e.preventDefault()
                        e.stopPropagation()
                      }
                    }}
                  >
                    {message.quoteText ? (
                      <div className="bubble-quote">
                        <span className="bq-from">{message.quoteFrom || '有人'}</span>
                        <span className="bq-text">{message.quoteText}</span>
                      </div>
                    ) : null}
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
                        onClick={() => {
                          const url = fileUrl(message.content)
                          if (previewTimer.current) window.clearTimeout(previewTimer.current)
                          previewTimer.current = window.setTimeout(() => setPreview(url), 240)
                        }}
                      />
                    ) : (
                      renderBody(message.content)
                    )}
                  </div>
                </div>
              ) : (
                  <div
                    className={`bubble ${mine ? 'mine' : 'theirs'} ${message.msgType === 2 ? 'media' : ''} ${message.msgType === 4 ? 'voice' : ''} ${message.flagged ? 'flagged' : ''}`}
                    style={voiceSec ? { minWidth: Math.min(220, 96 + voiceSec * 5) } : undefined}
                    onClickCapture={(e) => {
                      if (handleTap(message)) {
                        e.preventDefault()
                        e.stopPropagation()
                      }
                    }}
                  >
                    {message.quoteText ? (
                      <div className="bubble-quote">
                        <span className="bq-from">{message.quoteFrom || '有人'}</span>
                        <span className="bq-text">{message.quoteText}</span>
                      </div>
                    ) : null}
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
                        onClick={() => {
                          const url = fileUrl(message.content)
                          if (previewTimer.current) window.clearTimeout(previewTimer.current)
                          previewTimer.current = window.setTimeout(() => setPreview(url), 240)
                        }}
                      />
                    ) : (
                      renderBody(message.content)
                    )}
                  </div>
              )}
              <div className="msg-meta">
                <span className="msg-time">{timeLabel(message.createdAt)}</span>
                {mine &&
                  peerRead > 0 &&
                  message.seq === lastMine &&
                  peerRead >= message.seq &&
                  message.msgType !== 3 && <span className="msg-read">已读</span>}
                {mine &&
                  message.msgType !== 3 &&
                  (Date.parse(String(message.createdAt).replace(' ', 'T')) > 0 &&
                  Date.now() - Date.parse(String(message.createdAt).replace(' ', 'T')) < 120000 ? (
                    <button className="msg-recall-btn" onClick={() => onRecall(message)}>
                      撤回
                    </button>
                  ) : (
                    <button
                      className="msg-more-btn"
                      aria-label="更多"
                      onClick={() => setConfirmMsg(message)}
                    >
                      ▾
                    </button>
                  ))}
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

      {chatMenu && (
        <div className="confirm-mask" onClick={() => setChatMenu(false)}>
          <div className="member-sheet menu-sheet chat-menu-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              className="menu-row"
              onClick={() => {
                setChatMenu(false)
                if (isGroup) {
                  alert('群里的通话先不做')
                  return
                }
                onStartCall && onStartCall()
              }}
            >
              语音通话
              {isGroup && <span className="menu-note">仅单聊</span>}
            </button>
            <button
              className="menu-row"
              onClick={async () => {
                setChatMenu(false)
                try {
                  await api.setMute(conv.conversationId, !conv.muted)
                  onMuteChange && onMuteChange(conv.conversationId, !conv.muted)
                } catch (err) {
                  alert(err.message)
                }
              }}
            >
              消息免打扰
              <span className="menu-value">{conv.muted ? '已开启' : '已关闭'}</span>
            </button>
            <button
              className="menu-row"
              onClick={async () => {
                setChatMenu(false)
                try {
                  await api.setPin(conv.conversationId, !conv.pinned)
                  onConvRefresh && onConvRefresh()
                } catch (err) {
                  alert(err.message)
                }
              }}
            >
              置顶聊天
              <span className="menu-value">{conv.pinned ? '已置顶' : '未置顶'}</span>
            </button>
            <button
              className="menu-row danger"
              onClick={() => {
                setChatMenu(false)
                window.confirm('清空后这个会话的聊天记录双方都看不到，确定吗？') && onClearHistory && onClearHistory()
              }}
            >
              清空聊天记录
            </button>
          </div>
        </div>
      )}

      {memberPanel && members && (
        <div className="confirm-mask" onClick={() => { setMemberPanel(false); setAddOpen(false) }}>
          <div className="member-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="member-head">
              <button
                type="button"
                className="member-avatar"
                onClick={() => {
                  if (members.ownerId === me.id) avatarInputRef.current?.click()
                }}
              >
                <Avatar
                  user={{ nickname: localName || conv.name || '厅', avatar: members.avatar || conv.avatar }}
                  size="lg"
                />
                {members.ownerId === me.id && <span className="member-avatar-edit">换</span>}
              </button>
              <input
                ref={avatarInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0]
                  e.target.value = ''
                  if (!file) return
                  try {
                    const up = await api.uploadImage(file)
                    const next = await api.groupAvatar(conv.conversationId, up.url)
                    setMembers(next)
                  } catch (err) {
                    alert(err.message)
                  }
                }}
              />
              <div className="member-head-main">
                {nameEditing ? (
                  <div className="name-edit">
                    <input
                      className="name-input"
                      value={nameDraft}
                      autoFocus
                      maxLength={32}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur()
                      }}
                    />
                    <button
                      className="name-save"
                      onClick={async () => {
                        const n = nameDraft.trim()
                        if (!n) return
                        try {
                          const next = await api.groupRename(conv.conversationId, n)
                          setMembers(next)
                          setLocalName(next.name)
                          setNameEditing(false)
                        } catch (err) {
                          alert(err.message)
                        }
                      }}
                    >
                      保存
                    </button>
                  </div>
                ) : (
                  <div className="member-title">
                    {localName || conv.name}
                    {members.ownerId === me.id && (
                      <button
                        className="name-pen"
                        onClick={() => {
                          setNameDraft(localName || conv.name || '')
                          setNameEditing(true)
                        }}
                      >
                        改
                      </button>
                    )}
                  </div>
                )}
                <div className="member-sub">{members.memberCount} 人</div>
              </div>
            </div>
            <div className="member-list">
              {members.members.map((m) => (
                <div className="member-row" key={m.userId}>
                  <Avatar user={{ nickname: m.nickname, avatar: m.avatar }} size="sm" />
                  <div className="member-main">
                    <div className="member-name">{m.nickname}</div>
                    {m.owner && <div className="member-tag">厅主</div>}
                  </div>
                  {members.ownerId === me.id && !m.owner && (
                    <button
                      className="member-act"
                      onClick={async () => {
                        try {
                          const next = await api.groupRemoveMember(conv.conversationId, m.userId)
                          setMembers(next)
                        } catch (err) {
                          alert(err.message)
                        }
                      }}
                    >
                      移出
                    </button>
                  )}
                </div>
              ))}
            </div>
            {addOpen && (
              <div className="member-list add-list">
                {friends
                  .filter((f) => !members.members.some((m) => m.userId === f.friendId))
                  .map((f) => (
                    <div className="member-row" key={f.friendId}>
                      <Avatar user={f} size="sm" />
                      <div className="member-main">
                        <div className="member-name">{f.displayName}</div>
                      </div>
                      <button
                        className="member-act"
                        onClick={async () => {
                          try {
                            const next = await api.groupAddMembers(conv.conversationId, [f.friendId])
                            setMembers(next)
                          } catch (err) {
                            alert(err.message)
                          }
                        }}
                      >
                        拉进来
                      </button>
                    </div>
                  ))}
              </div>
            )}
            <div className="mute-row">
              <span className="mute-label">消息免打扰</span>
              <button
                className={`switch ${conv.muted ? 'on' : ''}`}
                onClick={async () => {
                  try {
                    await api.setMute(conv.conversationId, !conv.muted)
                    onMuteChange && onMuteChange(conv.conversationId, !conv.muted)
                  } catch (err) {
                    alert(err.message)
                  }
                }}
              >
                <span className="switch-knob" />
              </button>
            </div>

            <div className="member-ops">
              <button className="member-btn" onClick={() => setAddOpen((v) => !v)}>
                {addOpen ? '收起' : '拉人进厅'}
              </button>
              <button className="member-btn danger" onClick={async () => {
                if (!window.confirm('退出这个厅？')) return
                try {
                  await api.groupLeave(conv.conversationId)
                  setMemberPanel(false)
                  onBack && onBack()
                } catch (err) {
                  alert(err.message)
                }
              }}>
                退出这个厅
              </button>
            </div>
          </div>
        </div>
      )}

      {quoteSheet && (
        <div className="confirm-mask" onClick={() => setQuoteSheet(null)}>
          <div className="member-sheet menu-sheet chat-menu-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              className="menu-row"
              onClick={() => {
                const m = quoteSheet
                setQuote({
                  id: m.id,
                  from: m.__mine ? '你' : m.senderName || conv.name,
                  content: m.content,
                  msgType: m.msgType
                })
                setQuoteSheet(null)
              }}
            >
              引用
            </button>
            {quoteSheet.msgType !== 2 && quoteSheet.msgType !== 4 && (
              <button
                className="menu-row"
                onClick={async () => {
                  const m = quoteSheet
                  setQuoteSheet(null)
                  try {
                    await navigator.clipboard.writeText(String(m.content || ''))
                    setRecTip('已复制')
                    window.setTimeout(() => setRecTip(''), 1400)
                  } catch (err) {
                    setRecTip('复制不了，手动选一下吧')
                    window.setTimeout(() => setRecTip(''), 1600)
                  }
                }}
              >
                复制
              </button>
            )}
            <button className="menu-row" onClick={() => setQuoteSheet(null)}>
              取消
            </button>
          </div>
        </div>
      )}

      {confirmMsg && (
        <div className="confirm-mask" onClick={() => setConfirmMsg(null)}>
          <div className="confirm-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-title">删除这条消息？</div>
            <div className="confirm-note">删掉就找不回来了</div>
            <div className="confirm-ops">
              <button className="confirm-cancel" onClick={() => setConfirmMsg(null)}>取消</button>
              <button className="confirm-del" onClick={() => { onDelete && onDelete(confirmMsg); setConfirmMsg(null) }}>
                删除
              </button>
            </div>
          </div>
        </div>
      )}

      {atPicker && members && (
        <div className="at-picker">
          {members.members.map((m) => (
            <button
              key={m.userId}
              className="at-item"
              onClick={() => {
                setInput((v) => v.replace(/@+$/, '') + '@' + m.nickname + ' ')
                setAtPicker(false)
              }}
            >
              {m.nickname}
            </button>
          ))}
          <button className="at-item close" onClick={() => setAtPicker(false)}>
            取消
          </button>
        </div>
      )}

      {newCount > 0 && (
        <button
          className="new-msg-pill"
          onClick={() => {
            const el = bodyRef.current
            if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
            atBottomRef.current = true
            setNewCount(0)
          }}
        >
          {newCount} 条新消息 ↓
        </button>
      )}

      {quote && (
        <div className="quote-bar">
          <span className="quote-bar-from">{quote.from || '引用'}</span>
          <span className="quote-bar-text">{quoteTextOf(quote)}</span>
          <button className="quote-bar-x" onClick={() => setQuote(null)} aria-label="取消引用">
            ×
          </button>
        </div>
      )}

      <div className="chat-input">
        <button
          className="icon-btn"
          onClick={() => {
            if (didLongPress.current) {
              didLongPress.current = false
              return
            }
            if (fileRef.current) fileRef.current.click()
          }}
          onPointerDown={plusDown}
          onPointerUp={plusUp}
          onPointerLeave={plusUp}
          onPointerCancel={plusUp}
          onContextMenu={(e) => e.preventDefault()}
          disabled={uploading}
          title="发送图片，长按画一块板"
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
          onChange={(e) => {
            const v = e.target.value
            setInput(v)
            if (isGroup && v.endsWith('@')) setAtPicker(true)
            if (v && onTyping) onTyping()
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              submit()
            }
          }}
          placeholder={placeholder || '输入消息，Enter 发送'}
          onFocus={() => {
            const el = bodyRef.current
            if (el) {
              window.setTimeout(
                () => el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' }),
                300
              )
            }
          }}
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

      {searchOpen && (
        <div className="chat-search">
          <div className="chat-search-bar">
            <input
              autoFocus
              value={sq}
              onChange={(e) => setSq(e.target.value)}
              placeholder="搜这个会话里的消息…"
            />
            <button onClick={() => setSearchOpen(false)}>取消</button>
          </div>
          <div className="chat-search-ranges">
            <button
              className={`range-chip ${flagOnly ? 'on' : ''}`}
              onClick={() => setFlagOnly((v) => !v)}
            >
              折角
            </button>
            {SEARCH_RANGES.map((r) => (
              <button
                key={r.key}
                className={`range-chip ${!flagOnly && range === r.key ? 'on' : ''}`}
                onClick={() => setRange(r.key)}
              >
                {r.label}
              </button>
            ))}
          </div>
          <div className="chat-search-list" ref={searchListRef} onScroll={loadMoreHits}>
            {searching && <div className="empty">搜索中…</div>}
            {!searching && !sq.trim() && range === 'all' && !flagOnly && (
              <div className="empty">输入关键词，或选个日期看看哪天说过什么</div>
            )}
            {!searching && (sq.trim() || range !== 'all' || flagOnly) && hits.length === 0 && (
              <div className="empty">这个会话里没找到</div>
            )}
            {hits.map((hit) => (
              <div
                key={hit.messageId}
                className="chat-search-hit"
                onClick={() => {
                  setSearchOpen(false)
                  if (onOpenHit) onOpenHit(hit)
                }}
              >
                <div className="hit-top">
                  <span className="hit-who">{hit.senderName}</span>
                  <span className="hit-time">{hitLabel(hit.createdAt)}</span>
                </div>
                <div className="hit-text">{hit.content}</div>
              </div>
            ))}
            {loadingMore && <div className="empty">再往下找找…</div>}
            {!loadingMore && hits.length > 0 && !searchMore && (
              <div className="empty">到头了，就这些</div>
            )}
          </div>
        </div>
      )}

      {recTip && (
        <div className="rec-tip" onClick={() => setRecTip('')}>
          {recTip}
        </div>
      )}

      <Lightbox src={preview} onClose={() => setPreview(null)} />

      {boardOpen && (
        <Board
          onClose={() => setBoardOpen(false)}
          onSend={(file) => onSendImage(file)}
        />
      )}
    </div>
  )
}
