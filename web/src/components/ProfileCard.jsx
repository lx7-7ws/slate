import { useEffect, useRef, useState } from 'react'
import { api } from '../api'
import Avatar from './Avatar'

function monthOf(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}`
}

/**
 * 一张卡：头像 / 名字 / @用户名 / 加入时间 / 一句话 / 最近说的一句话
 * 自己的卡可以就地改：点头像换图，点名字改名字，点一句话改一句话。
 */
export default function ProfileCard({ userId, isMe, onUpdateUser, onOpenWall }) {
  const [card, setCard] = useState(null)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const fileRef = useRef(null)
  const keepRef = useRef(false)

  useEffect(() => {
    let alive = true
    const load = isMe ? api.profileMe() : api.profileOf(userId)
    load
      .then((data) => alive && setCard(data))
      .catch((e) => alive && setErr(e.message))
    return () => {
      alive = false
    }
  }, [userId, isMe])

  if (err) return <div className="card-empty">{err}</div>
  if (!card) return <div className="card-empty">加载中…</div>

  const user = card.user
  const title = (isMe ? null : card.remark) || user.nickname

  function begin(field, value) {
    if (!isMe) return
    setEditing(field)
    setDraft(value || '')
  }

  async function commit() {
    if (!editing) return
    const field = editing
    const value = draft.trim()
    setEditing(null)
    if (value === ((field === 'nickname' ? user.nickname : user.bio) || '')) return
    try {
      const updated = await api.updateMe({ [field]: value })
      setCard({ ...card, user: { ...card.user, ...updated } })
      if (onUpdateUser) onUpdateUser({ ...user, ...updated })
    } catch (e) {
      setErr(e.message)
    }
  }

  async function pickAvatar(e) {
    const file = e.target.files && e.target.files[0]
    if (!file) return
    setBusy(true)
    setErr('')
    try {
      const { url } = await api.uploadImage(file)
      const updated = await api.updateMe({ avatar: url })
      setCard({ ...card, user: { ...card.user, avatar: updated.avatar } })
      if (onUpdateUser) onUpdateUser({ ...user, avatar: updated.avatar })
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setBusy(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  return (
    <div className="pcard-wrap">
      <div className="pcard">
        <button
          type="button"
          className={`pcard-avatar ${isMe ? 'editable' : ''}`}
          onClick={() => isMe && fileRef.current && fileRef.current.click()}
          title={isMe ? '点头像换一张' : ''}
        >
          <Avatar user={user} size="xl" />
          {busy && <span className="pcard-mask">上传中…</span>}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={pickAvatar}
        />

        {editing === 'nickname' ? (
          <input
            className="pcard-name-input"
            autoFocus
            value={draft}
            maxLength={20}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (keepRef.current) {
                keepRef.current = false
                return
              }
              commit()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                keepRef.current = true
                commit()
              }
              if (e.key === 'Escape') setEditing(null)
            }}
          />
        ) : (
          <div className={`pcard-name ${isMe ? 'editable' : ''}`} onClick={() => begin('nickname', user.nickname)}>
            {title}
          </div>
        )}

        <div className="pcard-handle">@{user.username}</div>
        <div className="pcard-since">从 {monthOf(user.createdAt)} 起</div>

        {editing === 'bio' ? (
          <input
            className="pcard-bio-input"
            autoFocus
            value={draft}
            maxLength={100}
            placeholder="写一句话"
            onChange={(e) => setDraft(e.target.value)}
            onBlur={() => {
              if (keepRef.current) {
                keepRef.current = false
                return
              }
              commit()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                keepRef.current = true
                commit()
              }
              if (e.key === 'Escape') setEditing(null)
            }}
          />
        ) : user.bio ? (
          <div className={`pcard-bio ${isMe ? 'editable' : ''}`} onClick={() => begin('bio', user.bio)}>
            {user.bio}
          </div>
        ) : (
          isMe && (
            <button type="button" className="pcard-bio-empty" onClick={() => begin('bio', '')}>
              写一句话
            </button>
          )
        )}

        {card.latestMoment && (
          <button type="button" className="pcard-quote" onClick={onOpenWall}>
            「{card.latestMoment}」
          </button>
        )}
        {err && <div className="form-error">{err}</div>}
      </div>
    </div>
  )
}
