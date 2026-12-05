/**
 * 提示音：不用音频文件，全部现场合成，省体积也好调。
 * iOS 规定声音必须在用户手指点过之后才能播放，所以第一次触摸时先解锁。
 *
 * 音色定的是"石子相击"：低频基音 + 前几毫秒的高频咔哒。
 * 清脆感来自那一瞬的敲击声，而不是把音调拉高。
 */
let ctx = null
let unlocked = false
let ringTimer = 0

const PARTIALS = [
  [1, 1], [2, 0.45], [3, 0.18], [4.2, 0.08], [5.7, 0.03],
]
const TONE_LP = 6500 // 整体再磨一道，去掉扎耳朵的那层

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

/** 敲一下的咔哒：30ms 高频噪声，带通过滤 */
function click(startAt, level, band = [1400, 4200], dest) {
  const c = ensureCtx()
  const len = Math.floor(c.sampleRate * 0.03)
  const buf = c.createBuffer(1, len, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = band[0]
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = band[1]
  const g = c.createGain()
  g.gain.setValueAtTime(level, startAt)
  g.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.03)
  src.connect(hp).connect(lp).connect(g).connect(dest || c.destination)
  src.start(startAt)
  src.stop(startAt + 0.035)
}

/** 一颗石子：基音 + 泛音（高泛音衰减更快）+ 敲击声 */
function stone(freq, startAt, { dur = 0.26, decay = 22, level = 0.5, clickLevel = 0.35, band = [1400, 4200] } = {}) {
  const c = ensureCtx()
  if (!c) return
  const bus = c.createGain()
  const lp = c.createBiquadFilter()
  lp.type = 'lowpass'
  lp.frequency.value = TONE_LP
  bus.connect(lp).connect(c.destination)
  PARTIALS.forEach(([ratio, amp], k) => {
    const osc = c.createOscillator()
    const g = c.createGain()
    osc.type = 'sine'
    osc.frequency.value = freq * ratio
    const peak = level * amp
    const d = dur * (1 - 0.12 * k)
    g.gain.setValueAtTime(0, startAt)
    g.gain.linearRampToValueAtTime(peak, startAt + 0.003) // 2~3ms 起音：像敲，不像琴
    g.gain.exponentialRampToValueAtTime(0.0001, startAt + d)
    osc.connect(g).connect(bus)
    osc.start(startAt)
    osc.stop(startAt + d + 0.02)
  })
  click(startAt, level * clickLevel, band, bus)
}

/** 来消息：石子敲一下 */
export function playMessage() {
  const c = ensureCtx()
  if (!c || !unlocked) return
  stone(660, c.currentTime + 0.01, { dur: 0.26, decay: 22, level: 0.55, clickLevel: 0.35 })
}

/** 来电：同一音色，音调降下来、节奏放慢，循环到接听或挂断 */
export function startRing() {
  const c = ensureCtx()
  if (!c || !unlocked) return
  stopRing()
  const cycle = () => {
    const t = ensureCtx().currentTime + 0.01
    stone(520, t, { dur: 0.22, decay: 20, level: 0.5, clickLevel: 0.3 })          // 先低
    stone(410, t + 0.26, { dur: 0.3, decay: 18, level: 0.5, clickLevel: 0.3 })    // 再更低，像回声
  }
  cycle()
  ringTimer = window.setInterval(cycle, 1900)
}

export function stopRing() {
  if (ringTimer) {
    window.clearInterval(ringTimer)
    ringTimer = 0
  }
}

/** 挂断：一声更闷的短音 */
export function playHangup() {
  const c = ensureCtx()
  if (!c || !unlocked) return
  stone(400, c.currentTime + 0.01, { dur: 0.16, decay: 26, level: 0.5, clickLevel: 0.2, band: [1200, 3400] })
}
