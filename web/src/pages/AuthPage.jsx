import { useState } from 'react'
import { api } from '../api'

export default function AuthPage({ onLogin }) {
  const [mode, setMode] = useState('login')
  const [form, setForm] = useState({ username: '', password: '', nickname: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // 忘记密码：查问题 -> 答对 -> 设新密码
  const [resetOpen, setResetOpen] = useState(false)
  const [stage, setStage] = useState('ask')
  const [resetName, setResetName] = useState('')
  const [question, setQuestion] = useState('')
  const [answer, setAnswer] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [resetErr, setResetErr] = useState('')
  const [resetBusy, setResetBusy] = useState(false)
  const [okHint, setOkHint] = useState('')

  function openReset() {
    setResetOpen(true)
    setStage('ask')
    setResetName(form.username)
    setAnswer('')
    setNewPassword('')
    setResetErr('')
  }

  async function loadQuestion(e) {
    e.preventDefault()
    setResetErr('')
    if (!resetName.trim()) return setResetErr('请先填用户名')
    setResetBusy(true)
    try {
      const q = await api.securityQuestion(resetName.trim())
      if (!q) {
        setResetErr('这个账号还没有设置密保问题，只能用原密码登录')
        return
      }
      setQuestion(q)
      setStage('answer')
    } catch (err) {
      setResetErr(err.message)
    } finally {
      setResetBusy(false)
    }
  }

  async function checkAnswer(e) {
    e.preventDefault()
    setResetErr('')
    if (!answer.trim()) return setResetErr('请填写答案')
    setResetBusy(true)
    try {
      await api.verifyAnswer({ username: resetName.trim(), answer: answer.trim() })
      setOkHint('答案正确')
      setStage('newpass')
      setTimeout(() => setOkHint(''), 1500)
    } catch (err) {
      setResetErr(err.message)
    } finally {
      setResetBusy(false)
    }
  }

  async function doReset(e) {
    e.preventDefault()
    setResetErr('')
    if (!answer.trim()) return setResetErr('请填写答案')
    setResetBusy(true)
    try {
      await api.resetPassword({ username: resetName.trim(), answer: answer.trim(), newPassword })
      setForm({ ...form, username: resetName.trim(), password: '' })
      setStage('done')
    } catch (err) {
      setResetErr(err.message)
    } finally {
      setResetBusy(false)
    }
  }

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

        {mode === 'login' && (
          <div className="auth-forgot">
            <button type="button" onClick={openReset}>
              忘记密码？
            </button>
          </div>
        )}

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

      {resetOpen && (
        <div className="modal-mask" onClick={() => setResetOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={stage === 'ask' ? loadQuestion : stage === 'answer' ? checkAnswer : stage === 'newpass' ? doReset : (e) => { e.preventDefault(); setResetOpen(false) }}>
            {stage === 'done' ? (
              <>
                <div className="title">密码已重置</div>
                <div className="modal-note">用新密码重新登录就好。</div>
                <div className="ops">
                  <button className="btn" type="submit">
                    去登录
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="title">找回密码</div>
                {okHint && <div className="modal-ok">{okHint}</div>}
                {stage === 'newpass' ? (
                  <div className="field">
                    <label>新密码</label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="至少 6 位"
                      autoFocus
                    />
                  </div>
                ) : stage === 'ask' ? (
                  <div className="field">
                    <label>用户名</label>
                    <input
                      value={resetName}
                      onChange={(e) => setResetName(e.target.value)}
                      placeholder="你的用户名"
                      autoCapitalize="none"
                    />
                  </div>
                ) : (
                  <>
                    <div className="field">
                      <label>密保问题</label>
                      <div className="modal-question">{question}</div>
                    </div>
                    <div className="field">
                      <label>答案</label>
                      <input
                        value={answer}
                        onChange={(e) => setAnswer(e.target.value)}
                        placeholder="不区分大小写"
                      />
                    </div>
                  </>
                )}
                <div className="form-error">{resetErr}</div>
                <div className="ops">
                  <button className="btn ghost" type="button" onClick={() => setResetOpen(false)}>
                    取消
                  </button>
                  <button className="btn" type="submit" disabled={resetBusy}>
                    {resetBusy ? '请稍候…' : stage === 'ask' ? '下一步' : stage === 'answer' ? '验证答案' : '重设密码'}
                  </button>
                </div>
              </>
            )}
          </form>
        </div>
      )}
    </div>
  )
}
