import { useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'
import AuthPage from './pages/AuthPage'
import Home from './pages/Home'


// iOS 键盘弹出不改布局高度，会整页被顶出去：用可视视口实时给根高度兜底
function useAppHeight() {
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return undefined
    let raf = 0
    const apply = () => {
      cancelAnimationFrame(raf)
      raf = requestAnimationFrame(() => {
        const h = Math.round(vv.height)
        document.documentElement.style.setProperty('--app-h', `${h}px`)
        if (h < window.innerHeight - 60) window.scrollTo(0, 0)
      })
    }
    apply()
    vv.addEventListener('resize', apply)
    vv.addEventListener('scroll', apply)
    return () => {
      cancelAnimationFrame(raf)
      vv.removeEventListener('resize', apply)
      vv.removeEventListener('scroll', apply)
    }
  }, [])
}

export default function App() {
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
