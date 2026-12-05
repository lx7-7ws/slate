import { useEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar'
import CallScreen from '../components/CallScreen'
import { playMessage, startRing, stopRing, playHangup } from '../sound.js'
import ProfileCard from '../components/ProfileCard'
import ChatPanel from '../components/ChatPanel'
import MobileNav from '../components/MobileNav'
import MomentsPage from './MomentsPage'
import MyCode from '../components/MyCode'
import Playground from '../components/Playground'
import { getRecent, LIVE, pushRecent } from '../recent'
import { api, getToken, enablePush, disablePush, exportMine, saveJson } from '../api'

const REQ_STATUS = { 0: '待处理', 1: '已通过', 2: '已拒绝' }
const PAGE_SIZE = 30

function convPreview(conv) {
  const type = conv && conv.lastMessageType
  if (!type) return (conv && conv.lastMessage) || '开始聊天'
  if (type === 2) return '[图片]'
  if (type === 4) return '[语音]'
  if (type === 3) return '[消息已撤回]'
  return conv.lastMessage || '开始聊天'
}

function shortTime(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const sameDay = date.toDateString() === now.toDateString()
  const hh = String(date.getHours()).padStart(2, '0')
  const mm = String(date.getMinutes()).padStart(2, '0')
  return sameDay ? `${hh}:${mm}` : `${date.getMonth() + 1}/${date.getDate()}`
}


function CodeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
      <rect x="3.4" y="3.4" width="6.6" height="6.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="14" y="3.4" width="6.6" height="6.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="3.4" y="14" width="6.6" height="6.6" rx="1" fill="none" stroke="currentColor" strokeWidth="1.5" />
      <rect x="15" y="15" width="3" height="3" fill="currentColor" />
      <path d="M14.6 19.4h2.2M19.4 14.6v2.2" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  )
}

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
      <path
        fill="currentColor"
        d="M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z"
      />
    </svg>
  )
}

export default function Home({ user, setUser, onLogout }) {
  const [tab, setTab] = useState('chats')
  const [composerOpen, setComposerOpen] = useState(false)
  const [view, setView] = useState({ name: 'friends' })
  // 手机版判定：窗口宽度 ≤ 900；调试时可用 ?mobile=1 强制进入手机版
  const detectMobile = () =>
    new URLSearchParams(window.location.search).get('mobile') === '1' || window.innerWidth <= 900
  const [isMobile, setIsMobile] = useState(detectMobile)
  const [theme, setTheme] = useState(
    () => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')
  )
  const [friends, setFriends] = useState([])
  const [addMenu, setAddMenu] = useState(false)
  const [groupPick, setGroupPick] = useState({ ids: [], name: '' })
  const [groupCreating, setGroupCreating] = useState(false)
  const [requests, setRequests] = useState({ received: [], sent: [] })
  // 会话列表本地缓存：刷新时先用上次的，接口回来再覆盖，避免闪一下「加载中」
  const convCacheKey = `slate.convs.${user?.username || user?.id || 'me'}`
  function readConvCache() {
    try {
      const list = JSON.parse(localStorage.getItem(convCacheKey) || '[]')
      return Array.isArray(list) ? list : []
    } catch (e) {
      return []
    }
  }
  const [conversations, setConversations] = useState(readConvCache)
  const [active, setActive] = useState(null)
  const [messages, setMessages] = useState([])
  const [call, setCall] = useState(null)
  const callRef = useRef(null)
  const pcRef = useRef(null)
  const streamRef = useRef(null)
  const offerRef = useRef(null)
  const candRef = useRef([])
  const callIdRef = useRef('')
  const remoteAudioRef = useRef(null)
  const ringTimerRef = useRef(0)
  const dropTimerRef = useRef(0)
  const [msgLoading, setMsgLoading] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(() => readConvCache().length === 0)
  const [toast, setToast] = useState('')

  // 麦克风 / 通知都不在启动时打扰，全部放到设置里由用户自己开
  const [playOpen, setPlayOpen] = useState(false)
  const [micOn, setMicOn] = useState(() => localStorage.getItem('slate.mic') === '1')
  const [pushOn, setPushOn] = useState(false)

  // 个人设置：已读回执 / 谁能搜到我 / 免打扰 / 字号
  const [prefs, setPrefs] = useState({
    readReceipt: false,
    searchable: 1,
    quietEnabled: false,
    quietStart: '23:00',
    quietEnd: '08:00'
  })
  const [quietOpen, setQuietOpen] = useState(false)
  const [pwdOpen, setPwdOpen] = useState(false)
  const [aboutOpen, setAboutOpen] = useState(false)
  const [backupOpen, setBackupOpen] = useState(false)
  const [backupInfo, setBackupInfo] = useState(null)
  const [backingUp, setBackingUp] = useState(false)
  const [pwdForm, setPwdForm] = useState({ old: '', next: '' })
  const [pwdErr, setPwdErr] = useState('')
  const [pwdBusy, setPwdBusy] = useState(false)
  const [fs, setFs] = useState(() => localStorage.getItem('slate.fs') || 'normal')
  const [peerRead, setPeerRead] = useState(0)

  useEffect(() => {
    api.settings().then(setPrefs).catch(() => {})
  }, [])

  useEffect(() => {
    if (fs === 'normal') document.documentElement.removeAttribute('data-fs')
    else document.documentElement.setAttribute('data-fs', fs)
  }, [fs])

  async function patchPrefs(patch) {
    const next = { ...prefs, ...patch }
    setPrefs(next)
    try {
      await api.saveSettings(patch)
    } catch (err) {
      notify('没存上：' + err.message)
    }
  }

  function cycleRead() {
    patchPrefs({ readReceipt: !prefs.readReceipt })
  }

  function cycleSearchable() {
    const order = [1, 2, 0]
    const cur = order.indexOf(prefs.searchable)
    patchPrefs({ searchable: order[(cur + 1) % 3] })
  }

  function cycleFont() {
    const order = ['small', 'normal', 'large']
    const cur = order.indexOf(fs)
    const next = order[(cur + 1) % 3]
    setFs(next)
    localStorage.setItem('slate.fs', next)
  }

  function clearCache() {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('slate.convs.'))
      .forEach((k) => localStorage.removeItem(k))
    notify('本地缓存清了，正在重新加载')
    window.setTimeout(() => window.location.reload(), 700)
  }

  async function doChangePassword(e) {
    e.preventDefault()
    setPwdErr('')
    setPwdBusy(true)
    try {
      await api.changePassword({ oldPassword: pwdForm.old, newPassword: pwdForm.next })
      setPwdOpen(false)
      setPwdForm({ old: '', next: '' })
      notify('密码改了，下次用新密码登录')
    } catch (err) {
      setPwdErr(err.message)
    } finally {
      setPwdBusy(false)
    }
  }

  // 导出我的数据
  const [exporting, setExporting] = useState(false)

  async function doExport() {
    if (exporting) return
    setExporting(true)
    try {
      const data = await exportMine()
      const stamp = new Date().toISOString().slice(0, 10)
      saveJson(`slate-${(user && user.username) || 'me'}-${stamp}.json`, data)
      notify('已导出，去「文件」里找这个 json')
      setSettingsOpen(false)
    } catch (err) {
      notify('导出失败：' + err.message)
    } finally {
      setExporting(false)
    }
  }

  // 密保问题设置
  const [securityOpen, setSecurityOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [peerTyping, setPeerTyping] = useState(false)
  const [codeOpen, setCodeOpen] = useState(false)
  const typingTimer = useRef(0)
  const typingSent = useRef(0)
  const [secQ, setSecQ] = useState('')
  const [secA, setSecA] = useState('')
  const [secErr, setSecErr] = useState('')
  const [secBusy, setSecBusy] = useState(false)

  // 从通知点进来：/?chat=<conversationId> 直接打开那条会话
  const deepLinkDone = useRef(false)
  useEffect(() => {
    if (deepLinkDone.current || conversations.length === 0) return
    const id = new URLSearchParams(window.location.search).get('chat')
    if (!id) return
    const target = conversations.find((c) => String(c.conversationId) === id)
    if (!target) return
    deepLinkDone.current = true
    openChat(target)
  }, [conversations])

  async function doLogout() {
    try {
      await disablePush()
    } catch (e) {
      /* 离线也让他退 */
    }
    try {
      localStorage.removeItem(convCacheKey)
    } catch (e) {
      /* ignore */
    }
    onLogout()
  }

  function sendTyping() {
    const now = Date.now()
    if (now - typingSent.current < 1200) return
    typingSent.current = now
    const cur = activeRef.current
    const ws = wsRef.current
    if (!cur || !ws || ws.readyState !== 1) return
    ws.send(JSON.stringify({ type: 'typing', conversationId: cur.conversationId }))
  }

  // 扫码进来：?u=用户名 直接去添加好友并预先搜一遍
  useEffect(() => {
    if (!user) return
    const name = new URLSearchParams(window.location.search).get('u')
    if (!name) return
    const url = new URL(window.location.href)
    url.searchParams.delete('u')
    window.history.replaceState({}, '', url.toString())
    setTab('contacts')
    setView({ name: 'add' })
    setKeyword(name)
    search(name)
  }, [user])

  // 每次打开设置，按系统真实状态显示，不猜
  useEffect(() => {
    if (!settingsOpen) return
    let alive = true
    ;(async () => {
      try {
        if (!('Notification' in window) || !('serviceWorker' in navigator)) return
        const reg = await navigator.serviceWorker.ready
        const sub = await reg.pushManager.getSubscription()
        if (alive) setPushOn(Notification.permission === 'granted' && !!sub)
      } catch (e) {
        if (alive) setPushOn(false)
      }
    })()
    return () => {
      alive = false
    }
  }, [settingsOpen])

  /** 点一下才要麦克风，拿到后记住，之后不再问 */
  async function askMic() {
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setToast('这个浏览器不支持录音')
        setTimeout(() => setToast(''), 2200)
        return
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      stream.getTracks().forEach((t) => t.stop())
      localStorage.setItem('slate.mic', '1')
      setMicOn(true)
      setToast('麦克风已允许')
    } catch (e) {
      setToast('没拿到麦克风，去手机「设置」里给 Slate 打开')
    }
    setTimeout(() => setToast(''), 2400)
  }

  async function togglePush() {
    try {
      const supported =
        'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
      if (!supported) {
        setToast('这个浏览器不支持通知')
        setTimeout(() => setToast(''), 2200)
        return
      }
      const reg = await navigator.serviceWorker.ready
      const sub = await reg.pushManager.getSubscription()
      if (sub && Notification.permission === 'granted') {
        await disablePush()
        setPushOn(false)
        setToast('通知已关闭')
      } else {
        await enablePush()
        setPushOn(true)
        setToast('通知已开启，锁屏也能收到')
      }
    } catch (err) {
      setToast(err.message)
    }
    setTimeout(() => setToast(''), 2200)
  }

  function openSecurity() {
    setSecQ(user.securityQuestion || '')
    setSecA('')
    setSecErr('')
    setSecurityOpen(true)
  }

  async function saveSecurity(e) {
    e.preventDefault()
    setSecErr('')
    if (!secQ.trim() || !secA.trim()) return setSecErr('问题和答案都要填')
    setSecBusy(true)
    try {
      const updated = await api.setSecurity({ question: secQ.trim(), answer: secA.trim() })
      if (setUser) setUser(updated)
      setSecurityOpen(false)
      setToast('密保问题已保存')
      setTimeout(() => setToast(''), 1600)
    } catch (err) {
      setSecErr(err.message)
    } finally {
      setSecBusy(false)
    }
  }

  const [keyword, setKeyword] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [remark, setRemark] = useState('')
  const [highlightSeq, setHighlightSeq] = useState(null)

  const wsRef = useRef(null)
  const activeRef = useRef(null)
  const timerRef = useRef(0)

  activeRef.current = active

  // 换会话就清掉上一个人的已读位点
  const activeKey = active ? active.conversationId || active.id : 0
  useEffect(() => {
    setPeerRead(0)
  }, [activeKey])

  function notify(message) {
    setToast(message)
    window.clearTimeout(timerRef.current)
    timerRef.current = window.setTimeout(() => setToast(''), 2200)
  }

  const convsRef = useRef([])
  useEffect(() => {
    convsRef.current = conversations
  }, [conversations])
  useEffect(() => {
    callRef.current = call
  }, [call])

  // 每次打开都静默把设备登记一遍：密钥换了、服务器那条被清了，都能自动补上
  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    enablePush().catch(() => {})
  }, [])

  // 切后台/锁屏立刻停掉"在线"，这样服务端才会改走系统推送
  useEffect(() => {
    const onVis = () => {
      wsSend({ type: 'visible', visible: !document.hidden })
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('pagehide', onVis)
    window.addEventListener('pageshow', onVis)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('pagehide', onVis)
      window.removeEventListener('pageshow', onVis)
    }
  }, [])

  function wsSend(obj) {
    try {
      if (wsRef.current && wsRef.current.readyState === 1) wsRef.current.send(JSON.stringify(obj))
    } catch (e) {
      /* 断开就算了 */
    }
  }

  function stopCallMedia() {
    window.clearTimeout(ringTimerRef.current)
    window.clearTimeout(dropTimerRef.current)
    ringTimerRef.current = 0
    dropTimerRef.current = 0
    if (pcRef.current) {
      try { pcRef.current.close() } catch (e) { /* ignore */ }
      pcRef.current = null
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop())
      streamRef.current = null
    }
    offerRef.current = null
    candRef.current = []
  }

  function newPeer() {
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' }
      ]
    })
    pc.ontrack = (e) => {
      const el = remoteAudioRef.current
      if (el) {
        el.srcObject = e.streams[0]
        el.play().catch(() => {})
      }
    }
    pc.onicecandidate = (e) => {
      const c = callRef.current
      if (!e.candidate || !c) return
      wsSend({
        type: 'call',
        action: 'ice',
        toUserId: c.peer.id,
        conversationId: c.convId,
        callId: callIdRef.current,
        payload: { candidate: e.candidate.toJSON() }
      })
    }
    pc.onconnectionstatechange = () => {
      const st = pc.connectionState
      if (st === 'connected') {
        window.clearTimeout(dropTimerRef.current)
        setCall((c) => (c && c.status !== 'talking'
          ? { ...c, status: 'talking', startedAt: c.startedAt || Date.now() }
          : c))
        return
      }
      if (st === 'failed' || st === 'disconnected') {
        // 给两秒短暂恢复的机会，真断了就自动收起
        window.clearTimeout(dropTimerRef.current)
        dropTimerRef.current = window.setTimeout(() => {
          const cur = callRef.current
          if (cur && (cur.status === 'talking' || cur.status === 'calling')) {
            wsSend({
              type: 'call',
              action: 'hangup',
              toUserId: cur.peer.id,
              conversationId: cur.convId,
              callId: callIdRef.current
            })
            finishCall('网络断了，通话结束')
          }
        }, 2000)
      }
    }
    pcRef.current = pc
    return pc
  }

  async function getMic() {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      video: false
    })
    streamRef.current = stream
    return stream
  }

  function flushCandidates() {
    const pc = pcRef.current
    if (!pc || !pc.remoteDescription) return
    candRef.current.forEach((c) => pc.addIceCandidate(new RTCIceCandidate(c)).catch(() => {}))
    candRef.current = []
  }

  async function startCall(conversation) {
    if (!conversation || !conversation.peerId) return
    if (callRef.current) return
    callIdRef.current = `${Date.now()}${Math.random().toString(36).slice(2, 6)}`
    stopRing()
    setCall({
      dir: 'out',
      status: 'calling',
      peer: { id: conversation.peerId, name: conversation.name, avatar: conversation.avatar },
      convId: conversation.conversationId,
      muted: false,
      minimized: false,
      startedAt: 0
    })
    try {
      const stream = await getMic()
      const pc = newPeer()
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      const offer = await pc.createOffer()
      await pc.setLocalDescription(offer)
      ringTimerRef.current = window.setTimeout(() => {
        const cur = callRef.current
        if (cur && cur.status === 'calling') {
          wsSend({
            type: 'call',
            action: 'hangup',
            toUserId: cur.peer.id,
            conversationId: cur.convId,
            callId: callIdRef.current
          })
          finishCall('对方没有接听')
        }
      }, 45000)
      wsSend({
        type: 'call',
        action: 'offer',
        toUserId: conversation.peerId,
        conversationId: conversation.conversationId,
        callId: callIdRef.current,
        payload: { sdp: offer.sdp }
      })
    } catch (err) {
      notify('拿不到麦克风权限，检查一下系统设置')
      stopCallMedia()
      setCall(null)
    }
  }

  async function acceptCall() {
    const c = callRef.current
    if (!c || !offerRef.current) return
    try {
      const stream = await getMic()
      const pc = newPeer()
      stream.getTracks().forEach((t) => pc.addTrack(t, stream))
      await pc.setRemoteDescription({ type: 'offer', sdp: offerRef.current })
      flushCandidates()
      const answer = await pc.createAnswer()
      await pc.setLocalDescription(answer)
      wsSend({
        type: 'call',
        action: 'answer',
        toUserId: c.peer.id,
        conversationId: c.convId,
        callId: callIdRef.current,
        payload: { sdp: answer.sdp }
      })
      stopRing()
      setCall({ ...c, status: 'talking', startedAt: Date.now() })
      setTimeout(() => { remoteAudioRef.current?.play?.().catch?.(() => {}) }, 0)
    } catch (err) {
      notify('接听失败，检查一下麦克风权限')
      declineCall()
    }
  }

  function finishCall(reason) {
    stopRing()
    if (reason) playHangup()
    const c = callRef.current
    const seconds = c && c.status === 'talking' && c.startedAt
      ? Math.max(0, Math.round((Date.now() - c.startedAt) / 1000))
      : 0
    stopCallMedia()
    setCall(null)
    // 只由发起方记一条通话记录，避免双方各记一次
    if (c && c.convId && c.dir === 'out') {
      api.callLog(c.convId, seconds).catch(() => {})
      setTimeout(() => {
        loadConversations().catch(() => {})
        const cur = activeRef.current
        if (cur && cur.conversationId === c.convId) {
          api.messages(c.convId).then(setMessages).catch(() => {})
        }
      }, 400)
    }
    if (reason) notify(reason)
  }

  function declineCall() {
    stopRing()
    const c = callRef.current
    if (c) {
      wsSend({
        type: 'call',
        action: 'decline',
        toUserId: c.peer.id,
        conversationId: c.convId,
        callId: callIdRef.current
      })
    }
    finishCall()
  }

  function hangupCall() {
    stopRing()
    const c = callRef.current
    if (c) {
      wsSend({
        type: 'call',
        action: 'hangup',
        toUserId: c.peer.id,
        conversationId: c.convId,
        callId: callIdRef.current
      })
    }
    finishCall()
  }

  function toggleMute() {
    const on = !(callRef.current && callRef.current.muted)
    if (streamRef.current) {
      streamRef.current.getAudioTracks().forEach((t) => { t.enabled = !on })
    }
    setCall((c) => (c ? { ...c, muted: on } : c))
  }

  function toggleMin() {
    setCall((c) => (c ? { ...c, minimized: !c.minimized } : c))
  }

  async function loadConversations() {
    try {
      const list = await api.conversations()
      setConversations(list)
      try {
        localStorage.setItem(convCacheKey, JSON.stringify(list))
      } catch (e) {
        /* 存不下就算了 */
      }
    } catch (err) {
      notify(err.message)
    }
  }

  async function reload() {
    try {
      const [friendList, requestList] = await Promise.all([api.friends(), api.requests()])
      setFriends(friendList)
      setRequests(requestList)
    } catch (err) {
      notify(err.message)
    } finally {
      setLoading(false)
    }
  }

  // 左边缘向右滑：回到上一级（聊天 → 列表，好友页/设置页 → 好友列表）
  useEffect(() => {
    if (!isMobile) return undefined
    let startX = 0
    let startY = 0
    let tracking = false

    function onStart(e) {
      if (e.touches.length !== 1) return
      const shellEl = document.querySelector('.shell.mobile')
      const left = shellEl ? shellEl.getBoundingClientRect().left : 0
      const t = e.touches[0]
      if (t.clientX - left <= 26) {
        tracking = true
        startX = t.clientX
        startY = t.clientY
      }
    }

    function onMove(e) {
      if (!tracking || e.touches.length !== 1) return
      const t = e.touches[0]
      const dx = t.clientX - startX
      const dy = Math.abs(t.clientY - startY)
      if (dy > 45) {
        tracking = false
        return
      }
      if (dx > 72) {
        tracking = false
        if (active) setActive(null)
        else if (view.name !== 'friends') setView({ name: 'friends' })
      }
    }

    function onEnd() {
      tracking = false
    }

    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: true })
    window.addEventListener('touchend', onEnd)
    window.addEventListener('touchcancel', onEnd)
    return () => {
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onEnd)
    }
  }, [isMobile, active, view])

  useEffect(() => {
    function onResize() {
      setIsMobile(detectMobile())
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  // 记录当前是哪种页面（列表 / 聊天 / 墙），底部那条系统留白跟着页面底色走
  useEffect(() => {
    // 只有「消息」和「人」的首页是灰底，其余一律纯白
    const isList =
      (!active && tab === 'chats') || (tab === 'contacts' && view.name === 'friends')
    const page = isList ? 'list' : 'white'
    document.documentElement.dataset.page = page
  }, [active, view, tab])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    localStorage.setItem('slate.theme', theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'light' ? '#ffffff' : '#000000')
  }, [theme])

  useEffect(() => {
    reload()
    loadConversations()
    // 轮询兜底：实时推送断了也能自愈，30 秒静默刷新一次
    const tick = window.setInterval(() => {
      reload()
      loadConversations()
      // 顺带补一下当前会话：长连接偶尔悄悄断掉时，30 秒内也能补齐最新消息
      const cur = activeRef.current
      if (cur) {
        api.messages(cur.conversationId)
          .then((rows) => {
            if (!rows.length) return
            setMessages((prev) => {
              const bySeq = new Map(prev.map((m) => [String(m.seq), m]))
              rows.forEach((m) => bySeq.set(String(m.seq), m))
              return Array.from(bySeq.values()).sort((a, b) => Number(a.seq) - Number(b.seq))
            })
          })
          .catch(() => {})
      }
    }, 30000)
    return () => window.clearInterval(tick)
  }, [])

  // 长连接：只接收推送，发送走 REST
  useEffect(() => {
    let closed = false
    let retryTimer = 0
    let heartbeat = 0

    function connect() {
      const token = getToken()
      if (!token) return
      const proto = location.protocol === 'https:' ? 'wss' : 'ws'
      const ws = new WebSocket(`${proto}://${location.host}/ws/chat?token=${encodeURIComponent(token)}`)
      wsRef.current = ws

      ws.onopen = () => {
        // 告诉服务端「人现在在前台」，之后每 10 秒续一次；切后台会立即撤销
        const mark = () => {
          if (ws.readyState !== WebSocket.OPEN) return
          ws.send(JSON.stringify({ type: 'visible', visible: !document.hidden }))
        }
        mark()
        heartbeat = window.setInterval(() => {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'ping' }))
            mark()
          }
        }, 10000)
        // 断线补齐：重连后把当前会话最近的一页拉回来，按 seq 去重合并
        const current = activeRef.current
        if (current) {
          api
            .messages(current.conversationId)
            .then((rows) => {
              if (!rows.length) return
              setMessages((prev) => {
                const bySeq = new Map(prev.map((m) => [m.seq, m]))
                rows.forEach((m) => bySeq.set(m.seq, m))
                return Array.from(bySeq.values()).sort((a, b) => Number(a.seq) - Number(b.seq))
              })
            })
            .catch(() => {})
        }
      }

      ws.onmessage = (event) => {
        let payload
        try {
          payload = JSON.parse(event.data)
        } catch {
          return
        }
        if (payload.event === 'friendRequest') {
          reload()
          loadConversations()
          const who = payload.data && payload.data.nickname ? payload.data.nickname : '有人'
          notify(`${who} 请求加你为好友`)
          return
        }
        if (payload.event === 'friendAccepted') {
          reload()
          loadConversations()
          notify('对方通过了你的好友申请')
          return
        }
        if (payload.event === 'recall' && payload.data) {
          const recalled = payload.data
          setMessages((prev) =>
            prev.map((m) =>
              m.id === recalled.id || (recalled.seq && m.seq === recalled.seq)
                ? { ...m, msgType: 3, content: null }
                : m
            )
          )
          loadConversations()
          return
        }
        if (payload.event === 'read' && payload.data) {
          const d = payload.data
          const cur = activeRef.current
          const curId = cur ? cur.conversationId || cur.id : 0
          if (cur && String(curId) === String(d.conversationId)) {
            setPeerRead(Number(d.lastReadSeq || 0))
          }
          return
        }
        if (payload.event === 'typing' && payload.data) {
          const cur = activeRef.current
          if (cur && payload.data.conversationId === cur.conversationId) {
            setPeerTyping(true)
            window.clearTimeout(typingTimer.current)
            typingTimer.current = window.setTimeout(() => setPeerTyping(false), 3000)
          }
          return
        }
        if (payload.event === 'call' && payload.data) {
          const d = payload.data
          if (d.action === 'offer') {
            if (callRef.current) {
              wsSend({
                type: 'call',
                action: 'decline',
                toUserId: d.fromUserId,
                conversationId: d.conversationId,
                callId: d.callId
              })
              return
            }
            startRing()
            offerRef.current = d.payload && d.payload.sdp
            callIdRef.current = d.callId || ''
            const peerConv = convsRef.current.find((x) => x.conversationId === d.conversationId)
            setCall({
              dir: 'in',
              status: 'incoming',
              peer: {
                id: d.fromUserId,
                name: peerConv ? peerConv.name : '有人',
                avatar: peerConv ? peerConv.avatar : null
              },
              convId: d.conversationId,
              muted: false,
              minimized: false,
              startedAt: 0
            })
            return
          }
          if (d.action === 'answer') {
            const pc = pcRef.current
            if (pc && d.payload && d.payload.sdp) {
              pc.setRemoteDescription({ type: 'answer', sdp: d.payload.sdp })
                .then(flushCandidates)
                .catch(() => {})
              window.clearTimeout(ringTimerRef.current)
              setCall((c) => (c ? { ...c, status: 'talking', startedAt: Date.now() } : c))
            }
            return
          }
          if (d.action === 'ice') {
            if (d.payload && d.payload.candidate) {
              const pc = pcRef.current
              if (pc && pc.remoteDescription) {
                pc.addIceCandidate(new RTCIceCandidate(d.payload.candidate)).catch(() => {})
              } else {
                candRef.current.push(d.payload.candidate)
              }
            }
            return
          }
          if (d.action === 'decline' || d.action === 'hangup') {
            if (d.action === 'decline') finishCall('对方拒接了')
            else finishCall('对方挂断了')
            return
          }
          if (d.action === 'fail') {
            finishCall('对方不在线')
            return
          }
          return
        }
        if (payload.event !== 'message' || !payload.data) return
        const incoming = payload.data
        {
          const current0 = activeRef.current
          const conv0 = convsRef.current.find((c) => c.conversationId === incoming.conversationId)
          const isCurrent = current0 && current0.conversationId === incoming.conversationId
          if ((!isCurrent || document.hidden) && !(conv0 && conv0.muted)) playMessage()
        }
        const current = activeRef.current
        if (current && incoming.conversationId === current.conversationId) {
          setMessages((prev) => (prev.some((m) => m.id === incoming.id) ? prev : [...prev, incoming]))
          setConversations((prev) =>
            prev.map((c) => (c.conversationId === current.conversationId ? { ...c, unread: 0 } : c))
          )
          api.markRead(current.conversationId).then(loadConversations).catch(() => {})
        } else {
          loadConversations()
        }
      }

      ws.onclose = () => {
        window.clearInterval(heartbeat)
        if (callRef.current) {
          stopCallMedia()
          setCall(null)
        }
        if (!closed) retryTimer = window.setTimeout(connect, 3000)
      }
    }

    connect()
    return () => {
      closed = true
      window.clearInterval(heartbeat)
      window.clearTimeout(retryTimer)
      if (wsRef.current) wsRef.current.close()
    }
  }, [])

  async function openChat(conversation) {
    setTab('chats')
    setView({ name: 'chats' })
    setActive(conversation)
    setMessages([])
    setPeerTyping(false)
    setMsgLoading(true)
    try {
      const rows = await api.messages(conversation.conversationId)
      setMessages(rows)
      setHasMore(rows.length >= PAGE_SIZE)
      await api.markRead(conversation.conversationId)
      const fresh = await api.conversations().catch(() => null)
      if (fresh) setConversations(fresh)
    } catch (err) {
      notify(err.message)
    } finally {
      setMsgLoading(false)
    }
  }

  // 从搜索结果跳进会话，落在那条消息附近
  async function openHit(hit) {
    const conv =
      conversations.find((c) => c.conversationId === hit.conversationId) || {
        conversationId: hit.conversationId,
        name: hit.conversationName,
        avatar: hit.conversationAvatar
      }
    setHistorySearch(null)
    setTab('chats')
    setView({ name: 'chats' })
    setActive(conv)
    setMessages([])
    setPeerTyping(false)
    setMsgLoading(true)
    setHighlightSeq(hit.seq)
    try {
      const rows = await api.messages(conv.conversationId, hit.seq + 1)
      setMessages(rows)
      setHasMore(rows.length >= PAGE_SIZE)
      await api.markRead(conv.conversationId)
    } catch (err) {
      notify(err.message)
    } finally {
      setMsgLoading(false)
      window.setTimeout(() => setHighlightSeq(null), 2600)
    }
  }

  async function loadMore() {
    if (!active || messages.length === 0) return
    try {
      const rows = await api.messages(active.conversationId, messages[0].seq)
      setMessages((prev) => [...rows, ...prev])
      setHasMore(rows.length >= PAGE_SIZE)
    } catch (err) {
      notify(err.message)
    }
  }

  async function send(text, quoteId) {
    if (!active) return
    try {
      const message = await api.sendMessage(active.conversationId, {
        msgType: 1,
        content: text,
        quoteId: quoteId || null
      })
      setMessages((prev) => [...prev, message])
      loadConversations()
      return true
    } catch (err) {
      notify(`没发出去：${err.message}，文字给你留着`)
      return false
    }
  }

  // 下拉露一栏「最近用过」：滚到顶、手指往下时才拉开；松手要么弹到位，要么自己溜回去。
  const listRef = useRef(null)
  const wrapRef = useRef(null)
  const stripRef = useRef(null)
  const pullRef = useRef({ y: 0, on: false, open: false })
  const pullVal = useRef(0)
  const animRef = useRef(0)
  const [pullOpen, setPullOpen] = useState(false)
  const [recent, setRecent] = useState([])
  const [contactQ, setContactQ] = useState('')
  const openH = useRef(96)
  const [shelfInitial, setShelfInitial] = useState('')

  // 直接写 DOM，不经过 React 重渲染：每一帧手指动多少，栏就跟多少
  const apply = (v) => {
    pullVal.current = v
    const el = stripRef.current
    if (!el) return
    el.style.height = Math.max(0, v) + 'px'
    el.style.opacity = String(Math.min(1, Math.max(0, v) / 52))
  }

  const animate = (to, over) => {
    cancelAnimationFrame(animRef.current)
    const from = pullVal.current
    if (Math.abs(to - from) < 1) {
      apply(to)
      return
    }
    const t0 = performance.now()
    const dur = over ? 480 : 360
    const c1 = over ? 1.2 : 1
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur)
      const e = over
        ? 1 + (c1 + 1) * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2)
        : 1 - Math.pow(1 - p, 3)
      apply(from + (to - from) * e)
      if (p < 1) {
        animRef.current = requestAnimationFrame(step)
      } else {
        apply(to)
      }
    }
    animRef.current = requestAnimationFrame(step)
  }

  // 一开始就有分量：手指走 1，栏只走 0.5；越往下越沉，最多到 104（松手后落回 96）
  const DRAG = (d) => {
    const H = openH.current
    if (d <= 0) return 0
    if (d <= 24) return d * 0.5
    return Math.min(H + 8, 12 + (H - 4) * (1 - Math.exp(-(d - 24) / 95)))
  }

  useEffect(() => {
    setRecent(getRecent())
    apply(0)
  }, [])

  // 人页那条是搜索框，矮一点；消息页是工具，高一档
  useEffect(() => {
    openH.current = tab === 'contacts' ? 62 : 96
    pullRef.current.open = false
    pullRef.current.on = false
    setPullOpen(false)
    setContactQ('')
    apply(0)
  }, [tab])

  useEffect(() => {
    const wrap = wrapRef.current
    const list = listRef.current
    if (!wrap || !list) return
    const start = (e) => {
      const t = e.touches && e.touches[0]
      if (!t) return
      cancelAnimationFrame(animRef.current)
      pullRef.current = { y: t.clientY, on: list.scrollTop <= 0, open: pullRef.current.open }
    }
    const move = (e) => {
      const t = e.touches && e.touches[0]
      if (!t || !pullRef.current.on) return
      const dy = t.clientY - pullRef.current.y
      // 已经开着了：手指往上滑，这栏跟手一起收；往下滑就跟回来
      if (pullRef.current.open) {
        if (e.cancelable) e.preventDefault()
        const up = -dy
        apply(Math.max(0, Math.min(104, 96 - up * 0.8)))
        return
      }
      if (list.scrollTop > 0) {
        pullRef.current.on = false
        apply(0)
        return
      }
      // 自己接管这一下，别让系统再弹一遍（那样会和这栏打架，手感发黏）
      if (dy > 0 && e.cancelable) e.preventDefault()
      apply(DRAG(dy))
    }
    const end = () => {
      if (!pullRef.current.on) return
      pullRef.current.on = false
      const v = pullVal.current
      // 开着的时候：滑过一半放手才收，滑得不够就弹回原位
      if (pullRef.current.open) {
        if (v <= 48) {
          pullRef.current.open = false
          setPullOpen(false)
          animate(0, false)
        } else if (Math.abs(v - openH.current) > 1) {
          animate(openH.current, true)
        }
        return
      }
      if (v >= openH.current * 0.72) {
        // 拉够了：弹到位，末尾轻轻过冲一下再坐实
        pullRef.current.open = true
        setPullOpen(true)
        animate(openH.current, true)
      } else if (v > 1) {
        animate(0, false)
      }
    }
    // 开着的时候，点一下列表任意处就收；点格子由格子自己收（顺带进去）
    const tapClose = (e) => {
      if (!pullRef.current.open) return
      const t = e.target
      if (t && t.closest && t.closest('.pull-tool')) return
      pullRef.current.open = false
      setPullOpen(false)
      animate(0, false)
    }
    wrap.addEventListener('click', tapClose)
    wrap.addEventListener('touchstart', start, { passive: true })
    wrap.addEventListener('touchmove', move, { passive: false })
    wrap.addEventListener('touchend', end, { passive: true })
    wrap.addEventListener('touchcancel', end, { passive: true })
    return () => {
      wrap.removeEventListener('click', tapClose)
      wrap.removeEventListener('touchstart', start)
      wrap.removeEventListener('touchmove', move)
      wrap.removeEventListener('touchend', end)
      wrap.removeEventListener('touchcancel', end)
      cancelAnimationFrame(animRef.current)
    }
  }, [])

  async function sendImage(file) {
    if (!active) return
    try {
      const { url } = await api.uploadImage(file)
      const message = await api.sendMessage(active.conversationId, { msgType: 2, content: url })
      setMessages((prev) => [...prev, message])
      loadConversations()
    } catch (err) {
      notify(err.message)
    }
  }

  // 发给指定会话（二维码这类页面不在某条会话里，需要自己挑发送对象）
  async function sendImageTo(convId, file) {
    const { url } = await api.uploadImage(file)
    await api.sendMessage(convId, { msgType: 2, content: url })
    loadConversations()
    return true
  }

  async function sendVoice(file, duration) {
    if (!active) return
    try {
      const { url } = await api.uploadAudio(file)
      const message = await api.sendMessage(active.conversationId, {
        msgType: 4,
        content: `${url}|${duration}`
      })
      setMessages((prev) => [...prev, message])
      loadConversations()
    } catch (err) {
      notify(err.message)
      throw err
    }
  }

  async function toggleFlag(message) {
    if (!active || !message.id) return
    try {
      const flagged = await api.flagMessage(active.conversationId, message.id)
      setMessages((prev) => prev.map((m) => (m.id === message.id ? { ...m, flagged } : m)))
    } catch (err) {
      notify(err.message)
    }
  }

  async function deleteMessage(message) {
    if (!active) return
    try {
      await api.deleteMessage(active.conversationId, message.id)
      setMessages((prev) => prev.filter((m) => m.id !== message.id))
    } catch (err) {
      notify(err.message)
    }
  }

  async function recall(message) {
    if (!active || !message.id) return
    try {
      const updated = await api.recallMessage(active.conversationId, message.id)
      setMessages((prev) => prev.map((m) => (m.id === updated.id ? updated : m)))
      loadConversations()
    } catch (err) {
      notify(err.message)
    }
  }

  async function startChatWith(friend) {
    try {
      const conversation = await api.openChat(friend.friendId)
      await loadConversations()
      await openChat(conversation)
    } catch (err) {
      notify(err.message)
    }
  }

  async function search(raw) {
    const kw = (raw == null ? keyword : String(raw)).trim()
    if (!kw) return
    setSearching(true)
    try {
      setResults(await api.searchUsers(kw))
    } catch (err) {
      notify(err.message)
    } finally {
      setSearching(false)
    }
  }

  async function addFriend(target) {
    try {
      const message = await api.sendRequest({ toUserId: target.id, message: '你好，我想加你为好友' })
      notify(message)
      await reload()
    } catch (err) {
      notify(err.message)
    }
  }

  async function handleRequest(id, accept) {
    try {
      await api.handleRequest(id, accept)
      notify(accept ? '已添加为好友' : '已拒绝该申请')
      setView({ name: 'friends' })
      await reload()
    } catch (err) {
      notify(err.message)
    }
  }

  async function saveRemark(friend) {
    try {
      await api.updateRemark({ friendId: friend.friendId, remark })
      notify('备注已保存')
      setView({ name: 'friends' })
      await reload()
      loadConversations()
    } catch (err) {
      notify(err.message)
    }
  }

  async function removeFriend(friend) {
    if (!window.confirm(`确定删除好友「${friend.displayName}」吗？`)) return
    try {
      await api.deleteFriend(friend.friendId)
      notify('已删除好友')
      setView({ name: 'friends' })
      await reload()
    } catch (err) {
      notify(err.message)
    }
  }

  function openFriend(friend) {
    setRemark(friend.remark || '')
    setView({ name: 'friend', friend })
  }

  const pendingCount = requests.received.length
  const totalUnread = conversations.reduce((sum, c) => sum + (c.unread || 0), 0)

  // 手机版：一屏只放一层，列表页和详情页互斥显示
  const listMode =
    isMobile &&
    ((tab === 'chats' && !active) || (tab === 'contacts' && view.name === 'friends'))
  const showMobileNav = isMobile && (listMode || tab === 'discover')

  function switchTab(key) {
    setTab(key)
    setView(key === 'contacts' ? { name: 'friends' } : { name: key })
    if (isMobile && key === 'chats') setActive(null)
  }

  async function createGroup() {
    if (groupCreating) return
    if (groupPick.ids.length === 0) {
      notify('至少选一个人')
      return
    }
    setGroupCreating(true)
    try {
      const info = await api.groupCreate(groupPick.name, groupPick.ids)
      setAddMenu(false)
      setGroupPick({ ids: [], name: '' })
      const list = await api.conversations()
      setConversations(list)
      const conv = list.find((c) => c.conversationId === info.conversationId)
      if (conv) openChat(conv)
    } catch (err) {
      notify(err.message)
    } finally {
      setGroupCreating(false)
    }
  }

  function backToFriends() {
    setView({ name: 'friends' })
  }

  // 人页下拉里的搜索：按名字或 @用户名 过滤
  const cq = contactQ.trim().toLowerCase()
  const shownFriends = cq
    ? friends.filter((f) => {
        const name = (f.displayName || f.nickname || '').toLowerCase()
        const uname = (f.username || '').toLowerCase()
        return name.includes(cq) || uname.includes(cq)
      })
    : friends

  return (
    <div className={`shell ${isMobile ? 'mobile' : ''}`}>
      <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
      {call && (
        <CallScreen
          call={call}
          onAccept={acceptCall}
          onDecline={declineCall}
          onHangup={hangupCall}
          onToggleMute={toggleMute}
          onToggleMin={toggleMin}
        />
      )}
      {addMenu && (
        <div className="confirm-mask" onClick={() => setAddMenu(false)}>
          <div className="member-sheet menu-sheet" onClick={(e) => e.stopPropagation()}>
            <button
              className="menu-row"
              onClick={() => {
                setAddMenu(false)
                setView({ name: 'add' })
              }}
            >
              加好友
            </button>
            <button
              className="menu-row"
              onClick={() => {
                setAddMenu(false)
                setView({ name: 'newgroup' })
              }}
            >
              新建厅
            </button>
            <button className="menu-row cancel" onClick={() => setAddMenu(false)}>
              取消
            </button>
          </div>
        </div>
      )}
      {showMobileNav && (
        <MobileNav
          user={user}
          tab={tab}
          theme={theme}
          onToggleTheme={() => setTheme(theme === 'light' ? 'dark' : 'light')}
          onSwitch={switchTab}
          onAddFriend={() => {
            setTab('contacts')
            setAddMenu(true)
          }}
          pendingCount={pendingCount}
          totalUnread={totalUnread}
          onCompose={() => setComposerOpen((v) => !v)}
          composerOpen={composerOpen}
          onLogout={doLogout}
          onSecurity={openSecurity}
          onPush={togglePush}
          onShelf={() => setPlayOpen(true)}
          onProfile={() => {
            setTab('contacts')
            setView({ name: 'me' })
          }}
        />
      )}

      <aside className={`sidebar ${isMobile && !listMode ? 'm-hidden' : ''}`}>
        <div className="sidebar-head">
          <button
            type="button"
            className="head-avatar"
            onClick={() => {
              setTab('contacts')
              setView({ name: 'me' })
            }}
            title="我的主页"
          >
            <Avatar user={user} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div className="name">{user.nickname}</div>
            <div className="sub">@{user.username}</div>
          </div>
          <div className="head-ops">
            <button
              className="theme-btn"
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              title={theme === 'light' ? '切换到深色' : '切换到浅色'}
            >
              {theme === 'light' ? '深色' : '浅色'}
            </button>
            <button className="sec-btn" onClick={openSecurity}>
              密保
            </button>
            <button className="logout" onClick={doLogout}>
              退出
            </button>
          </div>
        </div>

        {isMobile && (
          <div className="m-large">
            <span>{tab === 'chats' ? 'Slate' : tab === 'contacts' ? '人' : '墙'}</span>
          </div>
        )}

        <div className="tabs">
          {[
            ['chats', '消息'],
            ['contacts', '人'],
            ['discover', '墙']
          ].map(([key, label]) => (
            <button
              key={key}
              className={`tab ${tab === key ? 'active' : ''}`}
              onClick={() => {
                setTab(key)
                setView(key === 'contacts' ? { name: 'friends' } : { name: key })
              }}
            >
              {label}
              {key === 'contacts' && pendingCount > 0 && <span className="dot" />}
              {key === 'chats' && totalUnread > 0 && tab !== 'chats' && <span className="dot" />}
            </button>
          ))}
        </div>

        <div className="list-wrap" ref={wrapRef}>
          <div ref={stripRef} className={'pull-tools' + (pullOpen ? ' open' : '')}>
            {tab === 'contacts' ? (
              <div className="pull-search">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8">
                  <circle cx="10.5" cy="10.5" r="5.6" />
                  <path d="M15 15 19.4 19.4" strokeLinecap="round" />
                </svg>
                <input
                  value={contactQ}
                  onChange={(e) => setContactQ(e.target.value)}
                  placeholder="搜名字，或 @用户名"
                />
                {contactQ && <button onClick={() => setContactQ('')}>清除</button>}
              </div>
            ) : (
              <>
                <div className="pull-tools-head">{recent.length ? '最近用过' : '最近用过的东西会长在这里'}</div>
                <div className="pull-tools-row">
                  {recent.map((k) => (
                    <button
                      key={k}
                      className="pull-tool"
                      onClick={() => {
                        pushRecent(k)
                        setShelfInitial(k)
                        setPlayOpen(true)
                        setPullOpen(false)
                        animate(0, false)
                      }}
                    >
                      <span className={'pull-tool-img' + (LIVE[k].img ? '' : ' is-qr')}>
                        {LIVE[k].img ? (
                          <img src={LIVE[k].img} alt="" />
                        ) : (
                          <svg
                            viewBox="0 0 24 24"
                            width="26"
                            height="26"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                          >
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
                        )}
                      </span>
                      <span className="pull-tool-name">{LIVE[k].name}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
          <div className="list" ref={listRef}>
          {loading && <div className="empty">加载中…</div>}

          {!loading && tab === 'chats' && (
            <>
              {conversations.length === 0 && <div className="empty">还没有会话</div>}
              {conversations.map((item) => (
                <div
                  key={item.conversationId}
                  className={`row ${active && active.conversationId === item.conversationId ? 'active' : ''}`}
                  onClick={() => openChat(item)}
                >
                  <Avatar user={{ nickname: item.name, avatar: item.avatar }} />
                  <div className="main">
                    <div className="title">
                      {item.name}
                      {item.convType === 2 && <span className="conv-tag">厅</span>}
                    </div>
                    <div className="desc">{convPreview(item)}</div>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                    <span className="time">{shortTime(item.lastMessageAt)}</span>
                    {item.atMe && <span className="at-badge">@我</span>}
                    {item.unread > 0 && item.muted && !item.atMe && <span className="unread-dot" />}
                    {item.unread > 0 && (!item.muted || item.atMe) && (
                      <span className="unread-badge">{item.unread > 99 ? '99+' : item.unread}</span>
                    )}
                  </div>
                </div>
              ))}
            </>
          )}

          {!loading && tab === 'contacts' && (
            <>
              <div
                className={`row ${view.name === 'requests' ? 'active' : ''}`}
                onClick={() => setView({ name: 'requests' })}
              >
                <div className="avatar">+</div>
                <div className="main">
                  <div className="title">新的朋友</div>
                  <div className="desc">{pendingCount > 0 ? `${pendingCount} 条待处理` : '暂无新申请'}</div>
                </div>
              </div>

              <div
                className={`row ${view.name === 'add' ? 'active' : ''}`}
                onClick={() => setView({ name: 'add' })}
              >
                <div className="avatar">⌕</div>
                <div className="main">
                  <div className="title">添加好友</div>
                  <div className="desc">搜索用户名或昵称</div>
                </div>
              </div>

              <div className="section-title">好友 · {shownFriends.length}</div>
              {friends.length === 0 && <div className="empty">还没有好友，去添加一个吧</div>}
              {friends.length > 0 && shownFriends.length === 0 && (
                <div className="empty">没找到叫这个名字的人</div>
              )}
              {shownFriends.map((friend) => (
                <div
                  key={friend.friendId}
                  className={`row ${view.name === 'friend' && view.friend.friendId === friend.friendId ? 'active' : ''}`}
                  onClick={() => openFriend(friend)}
                >
                  <Avatar user={friend} />
                  <div className="main">
                    <div className="title">{friend.displayName}</div>
                    <div className="desc">@{friend.username}</div>
                  </div>
                </div>
              ))}
            </>
          )}

          {!loading && tab === 'discover' && (
            <div
              className={`row ${view.name === 'discover' ? 'active' : ''}`}
              onClick={() => setView({ name: 'discover' })}
            >
              <div className="avatar">◍</div>
              <div className="main">
                <div className="title">墙</div>
                <div className="desc">好友动态</div>
              </div>
            </div>
          )}
        </div>
        </div>
      </aside>

      <main className={`content ${isMobile && listMode ? 'm-hidden' : ''}`}>
        {tab === 'chats' &&
          (active ? (
            <>
              <ChatPanel
                conv={
                  conversations.find((c) => c.conversationId === active.conversationId) || active
                }
                highlightSeq={highlightSeq}
                onOpenHit={openHit}
                me={user}
                messages={messages}
                loading={msgLoading}
                hasMore={hasMore}
                onLoadMore={loadMore}
                onSend={send}
                onSendImage={sendImage}
                onSendVoice={sendVoice}
                onRecall={recall}
                onDelete={deleteMessage}
                onToggleFlag={toggleFlag}
                onStartCall={() => startCall(conversations.find((c) => c.conversationId === active.conversationId) || active)}
                onConvRefresh={() => loadConversations().catch(() => {})}
                onClearHistory={async () => {
                  try {
                    await api.clearHistory(active.conversationId)
                    setMessages([])
                    loadConversations().catch(() => {})
                  } catch (err) {
                    notify(err.message)
                  }
                }}
                onMuteChange={(cid, muted) => {
                  setTimeout(() => loadConversations().catch(() => {}), 200)
                  setConversations((list) =>
                    (list || []).map((c) =>
                      c.conversationId === cid ? { ...c, muted } : c
                    )
                  )
                }}
                onBack={() => {
                  setActive(null)
                  loadConversations().catch(() => {})
                }}
                placeholder={isMobile ? '输入消息…' : undefined}
                peerTyping={peerTyping}
                onTyping={sendTyping}
                peerRead={peerRead}
                friends={friends}
              />
            </>
          ) : (
            <>
              <div className="content-head">
                <div className="title">消息</div>
                <div className="sub">{conversations.length} 个会话</div>
              </div>
              <div className="placeholder">
                <div className="big">选择一个会话</div>
                <div>或点开一个人，发第一条消息</div>
              </div>
            </>
          ))}

        {tab === 'contacts' && view.name === 'friends' && (
          <>
            <div className="content-head">
              <div className="title">人</div>
              <div className="sub">{friends.length} 位好友</div>
            </div>
            <div className="placeholder">
              <div className="big">选择一位好友</div>
              <div>可以查看资料、设置备注或删除好友</div>
            </div>
          </>
        )}

        {tab === 'contacts' && view.name === 'requests' && (
          <>
            <div className="content-head">
              {isMobile && (
                <button className="m-back" onClick={backToFriends}>
                  ←
                </button>
              )}
              <div className="title">新的朋友</div>
              <div className="sub">{pendingCount} 条待处理</div>
            </div>
            <div className="content-body">
              <div className="scroll">
                <div className="section-title">收到的申请</div>
                {requests.received.length === 0 && <div className="empty">暂时没有新的好友申请</div>}
                {requests.received.map((request) => (
                  <div className="card-row" key={request.id}>
                    <Avatar user={request.fromUser} />
                    <div className="main">
                      <div className="title">{request.fromUser?.nickname}</div>
                      <div className="desc">{request.message || '请求添加你为好友'}</div>
                    </div>
                    <div className="ops">
                      <button className="btn sm" onClick={() => handleRequest(request.id, true)}>
                        接受
                      </button>
                      <button className="btn ghost sm" onClick={() => handleRequest(request.id, false)}>
                        拒绝
                      </button>
                    </div>
                  </div>
                ))}

                <div className="section-title">我发出的申请</div>
                {requests.sent.length === 0 && <div className="empty">还没有发出过申请</div>}
                {requests.sent.map((request) => (
                  <div className="card-row" key={request.id}>
                    <Avatar user={request.toUser} />
                    <div className="main">
                      <div className="title">{request.toUser?.nickname}</div>
                      <div className="desc">{request.message || '未填写验证语'}</div>
                    </div>
                    <div className="tiny">{REQ_STATUS[request.status] || ''}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'contacts' && view.name === 'newgroup' && (
          <>
            <div className="content-head">
              {isMobile && (
                <button className="m-back" onClick={backToFriends}>
                  ←
                </button>
              )}
              <div className="title">新建厅</div>
              <div className="sub">选人、起个名字</div>
            </div>
            <div className="content-body">
              <div className="scroll">
                <div className="search-box">
                  <input
                    value={groupPick.name}
                    onChange={(e) => setGroupPick((v) => ({ ...v, name: e.target.value }))}
                    placeholder="厅名（不填就用名字拼）"
                    maxLength={32}
                  />
                </div>
                <div className="section-title">选人 · 已选 {groupPick.ids.length}</div>
                {friends.length === 0 && <div className="empty">还没有好友，先加人</div>}
                {friends.map((friend) => {
                  const on = groupPick.ids.includes(friend.friendId)
                  return (
                    <div
                      className={`card-row ${on ? 'on' : ''}`}
                      key={friend.friendId}
                      onClick={() =>
                        setGroupPick((v) => ({
                          ...v,
                          ids: on
                            ? v.ids.filter((x) => x !== friend.friendId)
                            : v.ids.concat(friend.friendId)
                        }))
                      }
                    >
                      <Avatar user={friend} />
                      <div className="main">
                        <div className="title">{friend.displayName}</div>
                        <div className="desc">@{friend.username}</div>
                      </div>
                      <div className="ops">{on ? '✓' : ''}</div>
                    </div>
                  )
                })}
                <div className="group-create-bar">
                  <button className="btn" onClick={createGroup} disabled={groupCreating}>
                    {groupCreating ? '创建中…' : `创建厅（${groupPick.ids.length} 人）`}
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'contacts' && view.name === 'add' && (
          <>
            <div className="content-head">
              {isMobile && (
                <button className="m-back" onClick={backToFriends}>
                  ←
                </button>
              )}
              <div className="title">添加好友</div>
            </div>
            <div className="content-body">
              <div className="scroll">
                <div className="search-box">
                  <input
                    value={keyword}
                    onChange={(e) => setKeyword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && search()}
                    placeholder="输入用户名或昵称搜索"
                  />
                  <button className="btn sm" onClick={search} disabled={searching}>
                    {searching ? '搜索中' : '搜索'}
                  </button>
                </div>

                {results.length === 0 && <div className="empty">输入关键词开始搜索</div>}
                {results.map((item) => (
                  <div className="card-row" key={item.id}>
                    <Avatar user={item} />
                    <div className="main">
                      <div className="title">{item.nickname}</div>
                      <div className="desc">
                        @{item.username}
                        {item.bio ? ` · ${item.bio}` : ''}
                      </div>
                    </div>
                    <div className="ops">
                      {item.friend ? (
                        <span className="tiny">已是好友</span>
                      ) : (
                        <button className="btn sm" onClick={() => addFriend(item)}>
                          添加
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'contacts' && view.name === 'me' && (
          <>
            {isMobile && (
              <div className="content-head">
                <button className="m-back" onClick={backToFriends}>
                  ←
                </button>
              </div>
            )}
            <div className="content-body">
              <div className="scroll pcard-page">
                <ProfileCard
                  isMe
                  topAction={
                    <div className="pcard-ops-top">
                      <button className="pcard-gear" aria-label="我的码" onClick={() => setCodeOpen(true)}>
                        <CodeIcon />
                      </button>
                      <button className="pcard-gear" aria-label="设置" onClick={() => {
                        setSettingsOpen(true)
                        api.backupStatus().then(setBackupInfo).catch(() => {})
                      }}>
                        <GearIcon />
                      </button>
                    </div>
                  }
                  onUpdateUser={(next) => setUser && setUser(next)}
                  onOpenWall={() => {
                    setTab('discover')
                    setView({ name: 'discover' })
                  }}
                />
              </div>
            </div>
          </>
        )}

        {tab === 'contacts' && view.name === 'friend' && (
          <>
            {isMobile && (
              <div className="content-head">
                <button className="m-back" onClick={backToFriends}>
                  ←
                </button>
              </div>
            )}
            <div className="content-body">
              <div className="scroll pcard-page">
                <ProfileCard
                  userId={view.friend.friendId || view.friend.id}
                  topAction={
                    <button className="pcard-action" onClick={() => startChatWith(view.friend)}>
                      发消息
                    </button>
                  }
                  onOpenWall={() => {
                    setTab('discover')
                    setView({ name: 'discover' })
                  }}
                />

                <div className="pcard-remark">
                  <input
                    value={remark}
                    onChange={(e) => setRemark(e.target.value)}
                    placeholder="备注名，不填则显示昵称"
                  />
                  <button className="btn ghost sm" onClick={() => saveRemark(view.friend)}>
                    保存
                  </button>
                </div>

                <div className="pcard-ops">
                  <button className="btn" onClick={() => startChatWith(view.friend)}>
                    发消息
                  </button>
                  <button className="btn danger" onClick={() => removeFriend(view.friend)}>
                    删除好友
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {tab === 'discover' && <MomentsPage me={user} composerOpen={composerOpen} />}
      </main>

      {playOpen && (
        <Playground
          initial={shelfInitial}
          onClose={() => {
            setPlayOpen(false)
            setShelfInitial('')
            setRecent(getRecent())
          }}
          conversations={conversations}
          onSendImageTo={sendImageTo}
          onNotice={(msg) => {
            setToast(msg)
            setTimeout(() => setToast(''), 2000)
          }}
        />
      )}

      {settingsOpen && (
        <div className="modal-mask" onClick={() => setSettingsOpen(false)}>
          <div className="modal settings-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="title">设置</div>

            <div className="set-group">
              <div className="set-group-title">通用</div>
              <div className="set-card">
                <button className="set-row" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}>
                  <span>外观</span>
                  <span className="set-val">{theme === 'light' ? '浅色' : '深色'}</span>
                </button>
                <button className="set-row" onClick={cycleFont}>
                  <span>字号</span>
                  <span className="set-val">{fs === 'small' ? '小' : fs === 'large' ? '大' : '标准'}</span>
                </button>
              </div>
            </div>

            <div className="set-group">
              <div className="set-group-title">提醒</div>
              <div className="set-card">
                <button
                  className="set-row"
                  onClick={() => {
                    setSettingsOpen(false)
                    togglePush()
                  }}
                >
                  <span>消息通知</span>
                  <span className="set-val">{pushOn ? '已开启' : '未开启 · 点击开启'}</span>
                </button>
                <button className="set-row" onClick={askMic}>
                  <span>麦克风</span>
                  <span className="set-val">{micOn ? '已允许' : '未开启 · 点击允许'}</span>
                </button>
                <button className="set-row" onClick={() => setQuietOpen(true)}>
                  <span>免打扰时段</span>
                  <span className="set-val">
                    {prefs.quietEnabled ? `${prefs.quietStart}–${prefs.quietEnd}` : '关'}
                  </span>
                </button>
              </div>
            </div>

            <div className="set-group">
              <div className="set-group-title">隐私</div>
              <div className="set-card">
                <button className="set-row" onClick={cycleRead}>
                  <span>已读回执</span>
                  <span className="set-val">{prefs.readReceipt ? '对方能看到' : '对方看不到'}</span>
                </button>
                <button className="set-row" onClick={cycleSearchable}>
                  <span>谁能搜到我</span>
                  <span className="set-val">
                    {prefs.searchable === 1 ? '所有人' : prefs.searchable === 2 ? '仅好友' : '谁都不能'}
                  </span>
                </button>
              </div>
            </div>

            <div className="set-group">
              <div className="set-group-title">账户</div>
              <div className="set-card">
                <button
                  className="set-row"
                  onClick={() => {
                    setSettingsOpen(false)
                    openSecurity()
                  }}
                >
                  <span>密保问题</span>
                  <span className="set-val">›</span>
                </button>
                <button className="set-row" onClick={() => setPwdOpen(true)}>
                  <span>修改密码</span>
                  <span className="set-val">›</span>
                </button>
              </div>
            </div>

            <div className="set-group">
              <div className="set-group-title">数据</div>
              <div className="set-card">
                <button
                  className="set-row"
                  onClick={() => {
                    setSettingsOpen(false)
                    setBackupOpen(true)
                    setBackupInfo(null)
                    api.backupStatus().then(setBackupInfo).catch(() => setBackupInfo({}))
                  }}
                >
                  <span>自动备份</span>
                  <span className="set-val">{backupInfo?.lastAt ? backupInfo.lastAt.slice(5) : '›'}</span>
                </button>
                <button className="set-row" onClick={doExport} disabled={exporting}>
                  <span>导出我的数据</span>
                  <span className="set-val">{exporting ? '打包中…' : '›'}</span>
                </button>
                <button className="set-row" onClick={clearCache}>
                  <span>清除本地缓存</span>
                  <span className="set-val">›</span>
                </button>
              </div>
            </div>

            <div className="set-group">
              <div className="set-card">
                <button className="set-row" onClick={() => setAboutOpen(true)}>
                  <span>关于 Slate</span>
                  <span className="set-val">›</span>
                </button>
              </div>
            </div>

            <div className="set-group">
              <div className="set-card">
                <button className="set-row danger" onClick={doLogout}>
                  <span>退出登录</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {backupOpen && (
        <div className="modal-mask" onClick={() => setBackupOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="title">自动备份</div>
            <div className="modal-note">
              每天凌晨 3:00 自动把整库导出一份，存服务器本地并推到 GitHub 私有仓库。
              本地留 7 份、仓库留 14 份。
            </div>
            <div className="modal-note">
              最近一次：{backupInfo?.lastAt || '还没有备过'}
              {backupInfo?.sizeBytes ? ` · ${Math.round(backupInfo.sizeBytes / 1024)} KB` : ''}
              {backupInfo?.ok === false ? ' · 失败' : ''}
            </div>
            {backupInfo?.error ? <div className="modal-note">{backupInfo.error}</div> : null}
            {backupInfo?.remote && backupInfo.remote !== 'ok' ? (
              <div className="modal-note">远端：{backupInfo.remote}</div>
            ) : null}
            <div className="ops">
              <button
                className="btn ghost"
                onClick={() => {
                  if (backupInfo?.repoUrl) window.open(backupInfo.repoUrl, '_blank')
                }}
                disabled={!backupInfo?.repoUrl}
              >
                去仓库查看
              </button>
              <button
                className="btn"
                disabled={backingUp}
                onClick={async () => {
                  setBackingUp(true)
                  try {
                    const r = await api.backupRun()
                    setBackupInfo(r)
                    toast(r.ok ? '备份完成' : '备份写到服务器，推送失败')
                  } catch (e) {
                    toast(e.message || '备份失败')
                  } finally {
                    setBackingUp(false)
                  }
                }}
              >
                {backingUp ? '备份中…' : '立即备份一次'}
              </button>
            </div>
          </div>
        </div>
      )}

      {quietOpen && (
        <div className="modal-mask" onClick={() => setQuietOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="title">免打扰时段</div>
            <div className="modal-note">这段时间里不弹通知，消息照样进列表。</div>
            <div className="field">
              <label>开启</label>
              <input
                type="checkbox"
                checked={prefs.quietEnabled}
                onChange={(e) => patchPrefs({ quietEnabled: e.target.checked })}
              />
            </div>
            <div className="field">
              <label>从</label>
              <input
                type="time"
                value={prefs.quietStart}
                onChange={(e) => patchPrefs({ quietStart: e.target.value })}
              />
            </div>
            <div className="field">
              <label>到</label>
              <input
                type="time"
                value={prefs.quietEnd}
                onChange={(e) => patchPrefs({ quietEnd: e.target.value })}
              />
            </div>
            <div className="ops">
              <button className="btn" type="button" onClick={() => setQuietOpen(false)}>
                完成
              </button>
            </div>
          </div>
        </div>
      )}

      {pwdOpen && (
        <div className="modal-mask" onClick={() => setPwdOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={doChangePassword}>
            <div className="title">修改密码</div>
            <div className="field">
              <label>原密码</label>
              <input
                type="password"
                value={pwdForm.old}
                onChange={(e) => setPwdForm({ ...pwdForm, old: e.target.value })}
              />
            </div>
            <div className="field">
              <label>新密码</label>
              <input
                type="password"
                value={pwdForm.next}
                onChange={(e) => setPwdForm({ ...pwdForm, next: e.target.value })}
                placeholder="至少 6 位"
              />
            </div>
            <div className="form-error">{pwdErr}</div>
            <div className="ops">
              <button className="btn ghost" type="button" onClick={() => setPwdOpen(false)}>
                取消
              </button>
              <button className="btn" type="submit" disabled={pwdBusy}>
                {pwdBusy ? '请稍候…' : '保存'}
              </button>
            </div>
          </form>
        </div>
      )}

      {aboutOpen && (
        <div className="modal-mask" onClick={() => setAboutOpen(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="title">关于 Slate</div>
            <div className="modal-note">
              一个人的聊天工具。消息和图片都放在自己的服务器上，不经过别人的云。
            </div>
            <div className="modal-note">版本 1.0 · 数据存在你自己的服务器</div>
            <div className="ops">
              <button className="btn" type="button" onClick={() => setAboutOpen(false)}>
                知道了
              </button>
            </div>
          </div>
        </div>
      )}

      {securityOpen && (
        <div className="modal-mask" onClick={() => setSecurityOpen(false)}>
          <form
            className="modal"
            onClick={(e) => e.stopPropagation()}
            onSubmit={saveSecurity}
          >
            <div className="title">密保问题</div>
            <div className="modal-note">
              忘记密码时，答对这个问题的答案就能自己重设密码。
            </div>
            <div className="field">
              <label>问题</label>
              <input
                value={secQ}
                onChange={(e) => setSecQ(e.target.value)}
                placeholder="比如：我小学班主任叫什么"
              />
            </div>
            <div className="field">
              <label>答案</label>
              <input
                value={secA}
                onChange={(e) => setSecA(e.target.value)}
                placeholder={user.securityQuestion ? '换答案就填新的' : '答案，不区分大小写'}
              />
            </div>
            <div className="form-error">{secErr}</div>
            <div className="ops">
              <button className="btn ghost" type="button" onClick={() => setSecurityOpen(false)}>
                取消
              </button>
              <button className="btn" type="submit" disabled={secBusy}>
                {secBusy ? '请稍候…' : '保存'}
              </button>
            </div>
          </form>
        </div>
      )}


      {codeOpen && <MyCode user={user} onClose={() => setCodeOpen(false)} />}

      {toast && <div className="toast">{toast}</div>}
    </div>
  )
}
