import { useState } from 'react'
import { enablePush } from '../api'

// 首次进入时的一次性权限说明：麦克风（语音消息）+ 通知（新消息提醒）
// 默认「都允许」一键同意，也可以「先不用」，之后在系统设置里随时改
function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))
  ])
}

export default function PermGate({ onDone }) {
  const [busy, setBusy] = useState(false)

  async function allow(kind) {
    if (busy) return
    setBusy(true)
    const failed = []

    // 1. 先问麦克风（必须在点击的同一动作里问，晚一步 iOS 就不弹了）
    try {
      const stream = await withTimeout(navigator.mediaDevices.getUserMedia({ audio: true }), 8000)
      stream.getTracks().forEach((t) => t.stop())
    } catch (e) {
      failed.push('麦克风')
    }

    // 只开麦克风的话，通知这步就不问了
    if (kind === 'mic') {
      onDone(failed)
      return
    }

    // 2. 再问通知
    try {
      if ('Notification' in window && Notification.permission !== 'granted') {
        const p = await withTimeout(Notification.requestPermission(), 8000)
        if (p !== 'granted') failed.push('通知')
      }
      if ('Notification' in window && Notification.permission === 'granted') {
        try {
          await enablePush()
        } catch (e) {
          /* 订阅失败不影响聊天 */
        }
      }
    } catch (e) {
      failed.push('通知')
    }

    onDone(failed)
  }

  return (
    <div className="perm-mask">
      <div className="perm-card">
        <div className="perm-icon">Slate</div>
        <div className="perm-title">需要两个权限</div>

        <div className="perm-list">
          <div className="perm-item">
            <div className="perm-item-name">麦克风</div>
            <div className="perm-item-desc">语音消息</div>
          </div>
          <div className="perm-item">
            <div className="perm-item-name">通知</div>
            <div className="perm-item-desc">新消息提醒</div>
          </div>
        </div>

        <div className="perm-ops">
          <button className="perm-allow" onClick={() => allow('all')} disabled={busy}>
            {busy ? '正在请求…' : '都允许'}
          </button>
          <button className="perm-use" onClick={() => allow('mic')} disabled={busy}>
            使用时允许
          </button>
          <button className="perm-skip" onClick={() => onDone([])} disabled={busy}>
            先不用
          </button>
        </div>
      </div>
    </div>
  )
}
