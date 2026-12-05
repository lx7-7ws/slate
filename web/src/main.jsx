import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './styles.css'
import { unlockAudio } from './sound.js'

ReactDOM.createRoot(document.getElementById('root')).render(<App />)

// 第一次触摸时把音频解锁：iOS 只允许在用户手势里允许出声
document.addEventListener('pointerdown', unlockAudio, { once: true, passive: true })
document.addEventListener('touchstart', unlockAudio, { once: true, passive: true })

// 禁止页面缩放：iOS 会忽略 user-scalable，所以要拦手势与多指拖动
document.addEventListener('gesturestart', (e) => e.preventDefault(), { passive: false })
document.addEventListener('gesturechange', (e) => e.preventDefault(), { passive: false })
document.addEventListener('gestureend', (e) => e.preventDefault(), { passive: false })
document.addEventListener(
  'touchmove',
  (e) => { if (e.touches && e.touches.length > 1) e.preventDefault() },
  { passive: false }
)


// 注册 Service Worker：满足浏览器"可安装"的条件，同时提供离线兜底
// 只在 https 或 localhost 下生效，注册失败也不影响主流程
if ('serviceWorker' in navigator && (window.isSecureContext || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {})
  })
}
