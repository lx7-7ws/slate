import { fileUrl } from '../api'

export default function Avatar({ user, size = '' }) {
  const cls = ['avatar', size].filter(Boolean).join(' ')
  if (user?.avatar) {
    return (
      <div className={cls}>
        <img src={fileUrl(user.avatar)} alt={user.nickname || user.username || ''} />
      </div>
    )
  }
  const label = (user?.nickname || user?.username || '?').trim().slice(0, 1).toUpperCase()
  return <div className={cls}>{label}</div>
}
