import { useEffect } from 'react'

export default function Lightbox({ src, onClose }) {
  useEffect(() => {
    function onKey(event) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  if (!src) return null

  return (
    <div className="lightbox" onClick={onClose} role="dialog" aria-modal="true">
      <button className="lightbox-close" onClick={onClose} aria-label="关闭">
        ×
      </button>
      <img src={src} alt="" onClick={(event) => event.stopPropagation()} />
    </div>
  )
}
