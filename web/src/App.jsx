import { useEffect, useState } from 'react'
import { api, getToken, setToken } from './api'
import AuthPage from './pages/AuthPage'
import Home from './pages/Home'

export default function App() {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(Boolean(getToken()))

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
