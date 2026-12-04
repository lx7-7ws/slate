import { useEffect, useState } from 'react'
import Avatar from '../components/Avatar'
import Lightbox from '../components/Lightbox'
import { api } from '../api'

function timeText(value) {
  if (!value) return ''
  const date = new Date(String(value).replace(' ', 'T'))
  if (Number.isNaN(date.getTime())) return ''
  const now = new Date()
  const diff = (now - date) / 1000
  if (diff < 60) return '刚刚'
  if (diff < 3600) return `${Math.floor(diff / 60)} 分钟前`
  if (diff < 86400) return `${Math.floor(diff / 3600)} 小时前`
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

export default function MomentsPage({ me }) {
  const [moments, setMoments] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [visibility, setVisibility] = useState(2)
  const [busy, setBusy] = useState(false)
  const [commentTarget, setCommentTarget] = useState(null)
  const [commentText, setCommentText] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)

  async function load() {
    try {
      setMoments(await api.moments())
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  async function publish() {
    if (!text.trim() || busy) return
    setBusy(true)
    try {
      await api.publishMoment({ content: text.trim(), visibility })
      setText('')
      await load()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  async function toggleLike(moment) {
    try {
      const result = await api.likeMoment(moment.id)
      setMoments((prev) =>
        prev.map((m) => (m.id === moment.id ? { ...m, liked: result.liked, likes: result.likes } : m))
      )
    } catch (err) {
      setError(err.message)
    }
  }

  async function submitComment(moment) {
    const value = commentText.trim()
    if (!value) return
    try {
      const comment = await api.commentMoment(moment.id, value)
      setMoments((prev) =>
        prev.map((m) =>
          m.id === moment.id ? { ...m, comments: [...(m.comments || []), comment] } : m
        )
      )
      setCommentText('')
      setCommentTarget(null)
    } catch (err) {
      setError(err.message)
    }
  }

  async function remove(moment) {
    if (!window.confirm('确定删除这条动态吗？')) return
    try {
      await api.deleteMoment(moment.id)
      setMoments((prev) => prev.filter((m) => m.id !== moment.id))
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <>
      <div className="content-head m-hide">
        <div className="title">朋友圈</div>
        <div className="sub">{moments.length} 条动态</div>
      </div>

      <div className="content-body">
        <div className="scroll">
          <div className="publish-box">
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="这一刻的想法…"
            />
            <div className="publish-foot">
              <select
                value={visibility}
                onChange={(e) => setVisibility(Number(e.target.value))}
                className="select"
              >
                <option value={2}>仅好友可见</option>
                <option value={1}>公开</option>
                <option value={3}>仅自己可见</option>
              </select>
              <button className="btn sm" onClick={publish} disabled={busy || !text.trim()}>
                {busy ? '发布中' : '发布'}
              </button>
            </div>
          </div>

          {error && <div className="form-error">{error}</div>}
          {loading && <div className="empty">加载中…</div>}
          {!loading && moments.length === 0 && <div className="empty">还没有动态，发一条吧</div>}

          {moments.map((moment) => (
            <div className="moment-card" key={moment.id}>
              <div className="moment-author">
                <Avatar user={moment.author} />
                <div className="main">
                  <div className="title">{moment.author?.nickname}</div>
                  <div className="tiny">{timeText(moment.createdAt)}</div>
                </div>
                {moment.author?.id === me?.id && (
                  <button className="tiny" onClick={() => remove(moment)}>
                    删除
                  </button>
                )}
              </div>

              {moment.content && <div className="moment-text">{moment.content}</div>}
              {moment.images?.length > 0 && (
                <div className="moment-images">
                  {moment.images.map((src, index) => (
                    <img key={index} src={src} alt="" onClick={() => setPreview(src)} />
                  ))}
                </div>
              )}

              <div className="moment-actions">
                <button className={moment.liked ? 'liked' : ''} onClick={() => toggleLike(moment)}>
                  {moment.liked ? '♥' : '♡'} <span>{moment.likes}</span>
                </button>
                <button onClick={() => setCommentTarget(commentTarget === moment.id ? null : moment.id)}>
                  评论 <span>{moment.comments?.length || 0}</span>
                </button>
              </div>

              {moment.comments?.length > 0 && (
                <div className="moment-comments">
                  {moment.comments.map((comment) => (
                    <div key={comment.id} className="moment-comment">
                      <span className="who">{comment.user?.nickname}</span>
                      <span className="what">{comment.content}</span>
                    </div>
                  ))}
                </div>
              )}

              {commentTarget === moment.id && (
                <div className="comment-box">
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitComment(moment)}
                    placeholder="说点什么…"
                  />
                  <button className="btn sm" onClick={() => submitComment(moment)}>
                    发送
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>

      <Lightbox src={preview} onClose={() => setPreview(null)} />
    </>
  )
}
