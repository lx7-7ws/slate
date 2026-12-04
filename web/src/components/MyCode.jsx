import { useEffect, useState } from 'react'
import QRCode from 'qrcode'

export default function MyCode({ user, onClose }) {
  const [url, setUrl] = useState(null)

  useEffect(() => {
    const link = `${window.location.origin}/?u=${encodeURIComponent(user.username)}`
    QRCode.toDataURL(link, {
      margin: 1,
      width: 680,
      color: { dark: '#000000ff', light: '#ffffffff' }
    })
      .then(setUrl)
      .catch(() => {})
  }, [user.username])

  return (
    <div className="code-mask" onClick={onClose}>
      <div className="code-card" onClick={(e) => e.stopPropagation()}>
        {url ? <img src={url} alt="我的码" /> : <div className="code-loading">…</div>}
      </div>
      <div className="code-name">@{user.username}</div>
      <div className="code-hint">用相机扫这个码，就能找到我</div>
    </div>
  )
}
