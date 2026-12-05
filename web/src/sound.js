/**
 * 提示音：不用音频文件，全部现场合成，省体积也好调。
 * iOS 规定声音必须在用户手指点过之后才能播放，所以第一次触摸时先解锁。
 */
let ctx = null
let unlocked = false
let ringTimer = 0
let ringNodes = []

function ensureCtx() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null
    ctx = new AC()
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

/** 第一次触摸时调用：把音频上下文热起来，之后才允许出声 */
export function unlockAudio() {
  if (unlocked) return
  const c = ensureCtx()
  if (!c) return
  unlocked = true
  try {
    const buf = c.createBuffer(1, 1, 22050)
    const src = c.createBufferSource()
    src.buffer = buf
    src.connect(c.destination)
    src.start(0)
  } catch (e) {
    /* 无所谓 */
  }
}

function tone(freq, startAt, duration, gainValue = 0.06) {
  const c = ensureCtx()
  if (!c) return null
  const osc = c.createOscillator()
  const gain = c.createGain()
  osc.type = 'sine'
  osc.frequency.value = freq
  gain.gain.setValueAtTime(0, startAt)
  gain.gain.linearRampToValueAtTime(gainValue, startAt + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration)
  osc.connect(gain)
  gain.connect(c.destination)
  osc.start(startAt)
  osc.stop(startAt + duration + 0.02)
  return { osc, gain }
}

/** 来消息：两声很轻的“叮” */
export function playMessage() {
  const c = ensureCtx()
  if (!c || !unlocked) return
  const t = c.currentTime
  tone(1046, t, 0.16, 0.05)
  tone(1568, t + 0.09, 0.22, 0.045)
}

/** 来电：一段循环的轻微铃声，直到停 */
export function startRing() {
  const c = ensureCtx()
  if (!c || !unlocked) return
  stopRing()
  const cycle = () => {
    const t = ensureCtx().currentTime
    tone(660, t, 0.18, 0.05)
    tone(990, t + 0.22, 0.28, 0.045)
  }
  cycle()
  ringTimer = window.setInterval(cycle, 1500)
}

export function stopRing() {
  if (ringTimer) {
    window.clearInterval(ringTimer)
    ringTimer = 0
  }
  ringNodes = []
}

/** 挂断：一声短促低音 */
export function playHangup() {
  const c = ensureCtx()
  if (!c || !unlocked) return
  tone(420, c.currentTime, 0.14, 0.05)
}
