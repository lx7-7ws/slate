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
        const kb = Math.max(0, Math.round(window.innerHeight - vv.height))
        document.documentElement.style.setProperty('--kb-h', (kb > 40 ? kb : 0) + 'px')
        window.dispatchEvent(new CustomEvent('slate:kb', { detail: kb }))
      })
    }
    apply()
    vv.addEventListener('resize', apply)
    return () => {
      cancelAnimationFrame(raf)
      vv.removeEventListener('resize', apply)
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
