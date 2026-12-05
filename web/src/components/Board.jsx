import React, { useEffect, useRef, useState } from 'react'

/**
 * 画板：长按聊天页的＋才进来。一张白纸，两档粗细，一个橡皮，画完当图片发出去。
 * 不存本地、不传服务器，除非你按下发送。
 */
export default function Board({ onClose, onSend }) {
  const wrapRef = useRef(null)
  const canvasRef = useRef(null)
  const ctxRef = useRef(null)
  const drawing = useRef(false)
  const inked = useRef(false)
  const stack = useRef([])  // 每一笔之前的一张快照，最多留 20 步
  const last = useRef({ x: 0, y: 0 })
  const [size, setSize] = useState(4)
  const [erase, setErase] = useState(false)
  const [empty, setEmpty] = useState(true)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    const fit = () => {
      const wrap = wrapRef.current
      const canvas = canvasRef.current
      if (!wrap || !canvas) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = wrap.clientWidth
      const h = wrap.clientHeight
      const snap = inked.current ? canvas.toDataURL() : null
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      canvas.style.width = w + 'px'
      canvas.style.height = h + 'px'
      const ctx = canvas.getContext('2d')
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, w, h)
      ctx.lineCap = 'round'
      ctx.lineJoin = 'round'
      ctxRef.current = ctx
      if (snap) {
        const img = new Image()
        img.onload = () => ctx.drawImage(img, 0, 0, w, h)
        img.src = snap
      }
    }
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function pos(e) {
    const rect = canvasRef.current.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  function start(e) {
    e.preventDefault()
    const ctx = ctxRef.current
    if (!ctx) return
    drawing.current = true
    const canvas = canvasRef.current
    if (canvas) {
      stack.current.push(canvas.toDataURL())
      if (stack.current.length > 20) stack.current.shift()
    }
    last.current = pos(e)
    ctx.strokeStyle = erase ? '#ffffff' : '#1c4f4b'
    ctx.lineWidth = erase ? 18 : size
  }

  function move(e) {
    if (!drawing.current) return
    e.preventDefault()
    const ctx = ctxRef.current
    const p = pos(e)
    ctx.beginPath()
    ctx.moveTo(last.current.x, last.current.y)
    ctx.lineTo(p.x, p.y)
    ctx.stroke()
    last.current = p
    if (!inked.current) {
      inked.current = true
      setEmpty(false)
    }
  }

  function end() {
    drawing.current = false
  }

  function clear() {
    const ctx = ctxRef.current
    const canvas = canvasRef.current
    if (!ctx) return
    ctx.fillStyle = '#ffffff'
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)
    inked.current = false
    stack.current = []
    setEmpty(true)
  }

  // 把四周的空白裁掉，只留墨迹加一点边，发出去才像一张画，不像一整张白纸
  async function cropInk(canvas) {
    const w = canvas.width
    const h = canvas.height
    const data = canvas.getContext('2d').getImageData(0, 0, w, h).data
    let minX = w, minY = h, maxX = -1, maxY = -1
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4
        if (data[i] < 250 || data[i + 1] < 250 || data[i + 2] < 250) {
          if (x < minX) minX = x
          if (x > maxX) maxX = x
          if (y < minY) minY = y
          if (y > maxY) maxY = y
        }
      }
    }
    if (maxX < 0) return null
    const pad = Math.round(Math.min(w, h) * 0.04)
    const sx = Math.max(0, minX - pad)
    const sy = Math.max(0, minY - pad)
    const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2)
    const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2)
    const out = document.createElement('canvas')
    const maxSide = 1200
    const k = sw > maxSide || sh > maxSide ? maxSide / Math.max(sw, sh) : 1
    out.width = Math.round(sw * k)
    out.height = Math.round(sh * k)
    const octx = out.getContext('2d')
    octx.fillStyle = '#ffffff'
    octx.fillRect(0, 0, out.width, out.height)
    octx.drawImage(canvas, sx, sy, sw, sh, 0, 0, out.width, out.height)
    return new Promise((r) => out.toBlob(r, 'image/png'))
  }

  function undo() {
    const snap = stack.current.pop()
    if (!snap) return
    const ctx = ctxRef.current
    const canvas = canvasRef.current
    if (!ctx || !canvas) return
    const img = new Image()
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight)
      ctx.drawImage(img, 0, 0, canvas.clientWidth, canvas.clientHeight)
      if (!stack.current.length) {
        inked.current = false
        setEmpty(true)
      }
    }
    img.src = snap
  }

  async function send() {
    const canvas = canvasRef.current
    if (!canvas || sending || empty) return
    setSending(true)
    try {
      const blob = await cropInk(canvas)
      if (!blob) throw new Error('没画出来')
      const file = new File([blob], 'board.png', { type: 'image/png' })
      await onSend(file)
      onClose()
    } catch (err) {
      alert(err.message || '发不出去')
      setSending(false)
    }
  }

  return (
    <div className="board-page" onClick={onClose}>
      <div className="board-sheet" onClick={(e) => e.stopPropagation()}>
      <div className="board-bar">
        <button className="board-x" onClick={onClose} aria-label="关掉">
          ✕
        </button>
        <div className="board-tools">
          <button
            className={'board-dot' + (size === 4 && !erase ? ' on' : '')}
            onClick={() => {
              setSize(4)
              setErase(false)
            }}
            aria-label="细笔"
          >
            <span style={{ width: 5, height: 5 }} />
          </button>
          <button
            className={'board-dot' + (size === 9 && !erase ? ' on' : '')}
            onClick={() => {
              setSize(9)
              setErase(false)
            }}
            aria-label="粗笔"
          >
            <span style={{ width: 11, height: 11 }} />
          </button>
          <button
            className={'board-eraser' + (erase ? ' on' : '')}
            onClick={() => setErase((v) => !v)}
            aria-label="橡皮"
          >
            擦
          </button>
          <button className="board-undo" onClick={undo} aria-label="撤销一笔">
            撤销
          </button>
          <button className="board-clear" onClick={clear} aria-label="清空">
            清空
          </button>
        </div>
        <button className="board-send" onClick={send} disabled={sending || empty}>
          {sending ? '…' : '发送'}
        </button>
      </div>
      <div className="board-canvas" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerLeave={end}
          onPointerCancel={end}
          onContextMenu={(e) => e.preventDefault()}
        />
      </div>
      </div>
    </div>
  )
}
