import { useState } from 'react'
import { api } from '../api'

export default function AuthPage({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ username: '', password: '', nickname: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const update = (key) => (e) => setForm({ ...form, [key]: e.target.value })

  async function submit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const result =
        mode === 'login'
          ? await api.login({ username: form.username, password: form.password })
          : await api.register(form)
      onLogin(result)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth">
      <form className="auth-card" onSubmit={submit}>
        <div className="auth-title">Slate</div>
        <div className="auth-sub">
          {mode === 'login' ? '登录你的账号，和老朋友说句话。' : '创建一个新账号，开始你的对话。'}
        </div>

        <div className="field">
          <label>用户名</label>
          <input
            value={form.username}
            onChange={update('username')}
            placeholder="3-20 位字母、数字或下划线"
            autoComplete="username"
          />
        </div>

        {mode === 'register' && (
          <div className="field">
            <label>昵称</label>
            <input value={form.nickname} onChange={update('nickname')} placeholder="别人看到的名字" />
          </div>
        )}

        <div className="field">
          <label>密码</label>
          <input
            type="password"
            value={form.password}
            onChange={update('password')}
            placeholder="至少 6 位"
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />
        </div>

        <div className="form-error">{error}</div>

        <button className="btn auth-action" disabled={busy} type="submit">
          {busy ? '请稍候…' : mode === 'login' ? '登录' : '注册并登录'}
        </button>

        <div className="auth-switch">
          {mode === 'login' ? '还没有账号？' : '已经有账号？'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode(mode === 'login' ? 'register' : 'login')
              setError('')
            }}
          >
            {mode === 'login' ? '去注册' : '去登录'}
          </button>
        </div>
      </form>
    </div>
  )
}
