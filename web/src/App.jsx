import { useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'
import AuthPage from './pages/AuthPage'
import Home from './pages/Home'


// 键盘：整页不动，只把底部输入栏往上顶（微信的手感）
function useKeyboardHeight() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    let raf = 0
    const apply = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        // 没在打字就一律当作没有键盘，避免输入栏卡在半空
        const el = document.activeElement
        const typing = el && (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT')
        let kb = typing ? Math.max(0, Math.round(window.innerHeight - vv.height)) : 0
        kb = kb > 40 ? kb : 0
        document.documentElement.style.setProperty('--kb-h', kb + 'px')
        window.dispatchEvent(new CustomEvent('slate:kb', { detail: kb }))
      })
    }
    apply()
    vv.addEventListener('resize', apply)
    vv.addEventListener('scroll', apply)
    window.addEventListener('resize', apply)
    window.addEventListener('focusin', apply)
    window.addEventListener('focusout', apply)
    return () => {
      cancelAnimationFrame(raf)
      vv.removeEventListener('resize', apply)
      vv.removeEventListener('scroll', apply)
      window.removeEventListener('resize', apply)
      window.removeEventListener('focusin', apply)
      window.removeEventListener('focusout', apply)
    }
  }, [])
}

export default function App() {
  useKeyboardHeight()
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
