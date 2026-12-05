import { useEffect, useRef, useState } from 'react'
import Avatar from '../components/Avatar'
import Lightbox from '../components/Lightbox'
import { api, fileUrl } from '../api'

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

export default function MomentsPage({ me, composeTick = 0 }) {
  const [moments, setMoments] = useState([])
  const [loading, setLoading] = useState(true)
  const [text, setText] = useState('')
  const [visibility, setVisibility] = useState(2)
  const [busy, setBusy] = useState(false)
  const [commentTarget, setCommentTarget] = useState(null)
  const [replyTarget, setReplyTarget] = useState(null)
  const [commentText, setCommentText] = useState('')
  const [error, setError] = useState('')
  const composerRef = useRef(null)

  // 顶栏那支笔点一下，光标直接落到发布框
  useEffect(() => {
    if (!composeTick) return
    const el = composerRef.current
    if (!el) return
    el.scrollIntoView({ block: 'center', behavior: 'smooth' })
    window.setTimeout(() => el.focus({ preventScroll: true }), 260)
  }, [composeTick])
  const [preview, setPreview] = useState(null)
  const [images, setImages] = useState([])
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef(null)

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

  async function pickImages(e) {
    const picked = Array.from(e.target.files || []).slice(0, 9 - images.length)
    e.target.value = ''
    if (!picked.length) return
    setUploading(true)
    try {
      for (const file of picked) {
        const { url } = await api.uploadImage(file)
        setImages((prev) => (prev.length >= 9 ? prev : [...prev, url]))
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setUploading(false)
    }
  }

  async function publish() {
    if ((!text.trim() && images.length === 0) || busy) return
    setBusy(true)
    try {
      await api.publishMoment({ content: text.trim(), visibility, images })
      setText('')
      setImages([])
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
      const comment = await api.commentMoment(moment.id, value, replyTarget?.id)
      setMoments((prev) =>
        prev.map((m) =>
          m.id === moment.id ? { ...m, comments: [...(m.comments || []), comment] } : m
        )
      )
      setCommentText('')
      setCommentTarget(null)
      setReplyTarget(null)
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
        <div className="title">墙</div>
        <div className="sub">{moments.length} 条动态</div>
      </div>

      <div className="content-body">
        <div className="scroll">
          <div className="publish-box">
            <textarea
              value={text}
              ref={composerRef}
              onChange={(e) => setText(e.target.value)}
              rows={3}
              placeholder="这一刻的想法…"
            />
            {(images.length > 0 || uploading) && (
              <div className="publish-images">
                {images.map((src, index) => (
                  <div className="thumb" key={`${src}-${index}`}>
                    <img src={fileUrl(src)} alt="" onClick={() => setPreview(fileUrl(src))} />
                    <button
                      className="thumb-del"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== index))}
                    >
                      ×
                    </button>
                  </div>
                ))}
                {uploading && <div className="thumb thumb-loading">…</div>}
              </div>
            )}

            <div className="publish-foot">
              <button
                className="btn ghost sm pick-image"
                onClick={() => fileRef.current && fileRef.current.click()}
                disabled={uploading || images.length >= 9}
                title="添加照片"
              >
                ＋ 照片
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                multiple
                hidden
                onChange={pickImages}
              />
              <select
                value={visibility}
                onChange={(e) => setVisibility(Number(e.target.value))}
                className="select"
              >
                <option value={2}>仅好友可见</option>
                <option value={1}>公开</option>
                <option value={3}>仅自己可见</option>
              </select>
              <button className="btn sm" onClick={publish} disabled={busy || (!text.trim() && images.length === 0)}>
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
                    <img key={index} src={fileUrl(src)} alt="" onClick={() => setPreview(fileUrl(src))} />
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
                  {moment.comments.map((comment) => {
                    const repliedTo = comment.replyTo
                      ? moment.comments.find((c) => String(c.id) === String(comment.replyTo))
                      : null
                    return (
                      <div key={comment.id} className="moment-comment">
                        <span className="who">{comment.user?.nickname}</span>
                        {comment.replyTo && (
                          <span className="reply-prefix">
                            回复 {repliedTo?.user?.nickname || '好友'}
                          </span>
                        )}
                        <span className="what">{comment.content}</span>
                        <button
                          className="reply-btn"
                          onClick={() => {
                            setCommentTarget(moment.id)
                            setReplyTarget({ id: comment.id, nickname: comment.user?.nickname || '好友' })
                          }}
                        >
                          回复
                        </button>
                      </div>
                    )
                  })}
                </div>
              )}

              {commentTarget === moment.id && (
                <div className="comment-box">
                  {replyTarget && (
                    <span className="reply-chip" onClick={() => setReplyTarget(null)}>
                      回复 {replyTarget.nickname} ✕
                    </span>
                  )}
                  <input
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitComment(moment)}
                    placeholder={replyTarget ? `回复 ${replyTarget.nickname}…` : '说点什么…'}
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
