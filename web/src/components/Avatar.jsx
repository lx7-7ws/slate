import { useState } from 'react'
import { fileUrl } from '../api'

export default function Avatar({ user, size = '' }) {
  const cls = ['avatar', size].filter(Boolean).join(' ')
  const label = (user?.nickname || user?.username || '?').trim().slice(0, 1).toUpperCase()
  const [loaded, setLoaded] = useState(false)

  // 图片没到之前先显示首字母，到了再淡入，避免每次进页面都白一块
  return (
    <div className={cls}>
      <span className="avatar-label">{label}</span>
      {user?.avatar && (
        <img
          src={fileUrl(user.avatar)}
          alt={user.nickname || user.username || ''}
          className={loaded ? 'loaded' : ''}
          onLoad={() => setLoaded(true)}
        />
      )}
    </div>
  )
}
