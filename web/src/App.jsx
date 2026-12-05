import { useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'
import AuthPage from './pages/AuthPage'
import Home from './pages/Home'


// 键盘：整页不动，只把底部输入栏往上顶（微信的手感）
// 基准取"这个页面上见过的最大视口高度"，键盘收起时一定能归零，
// 不会再出现输入栏卡在半空
function useKeyboardHeight() {
  useEffect(() => {
    let base = window.innerHeight
    let raf = 0
    const apply = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const h = window.innerHeight
        if (h > base) base = h
        const el = document.activeElement
        const typing = el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')
        let kb = typing ? Math.max(0, Math.round(base - h)) : 0
        // 键盘至少 40pt 高；比这个小的一律当成误判，防止输入栏被顶在半空
        kb = kb > 120 ? kb : 0
        document.documentElement.style.setProperty('--kb-h', kb + 'px')
        window.dispatchEvent(new CustomEvent('slate:kb', { detail: kb }))
      })
    }
    apply()
    // 点在任何非输入框的地方，就认为键盘收起了
    const onPointer = (e) => {
      const t = e.target
      if (!t || (t.tagName !== 'TEXTAREA' && t.tagName !== 'INPUT')) {
        document.documentElement.style.setProperty('--kb-h', '0px')
        window.dispatchEvent(new CustomEvent('slate:kb', { detail: 0 }))
      }
    }
    window.addEventListener('resize', apply)
    window.addEventListener('focusin', apply)
    window.addEventListener('focusout', apply)
    window.addEventListener('pointerdown', onPointer, true)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', apply)
      window.removeEventListener('focusin', apply)
      window.removeEventListener('focusout', apply)
      window.removeEventListener('pointerdown', onPointer, true)
    }
  }, [])
}

// 视口高度由浏览器量出来再写给 CSS：iOS 的 vh / dvh 都不可靠
function useAppHeight() {
  useEffect(() => {
    const apply = () => {
      const h = document.documentElement.clientHeight || window.innerHeight
      document.documentElement.style.setProperty('--app-h', Math.round(h) + 'px')
    }
    apply()
    window.addEventListener('resize', apply)
    window.addEventListener('orientationchange', apply)
    return () => {
      window.removeEventListener('resize', apply)
      window.removeEventListener('orientationchange', apply)
    }
  }, [])
}

export default function App() {
  useKeyboardHeight()
  useAppHeight()
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(getToken()))

  useEffect(() => {
    const onDead = () => setUser(null)
    window.addEventListener('slate:unauthorized', onDead)
    return () => window.removeEventListener('slate:unauthorized', onDead)
  }, [])

  useEffect(() => {
    if (!getToken()) return
    api
      .me()
      .then(setUser)
      .catch(() => setToken(''))
      .finally(() => setLoading(false))
  }, [])

  if (loading) return null

  if (!user) {
    return (
      <AuthPage
        onLogin={(result) => {
          setToken(result.token)
          setUser(result.user)
        }}
      />
    )
  }

  return (
    <Home
      user={user}
      setUser={setUser}
      onLogout={() => {
        setToken('')
        setUser(null)
      }}
    />
  )
}
