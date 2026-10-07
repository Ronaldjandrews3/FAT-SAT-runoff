import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import { Eraser } from 'lucide-react'

export interface SignaturePadHandle {
  isEmpty: () => boolean
  toDataUrl: () => string
  clear: () => void
}

/** Finger, stylus or mouse signature capture. Ink is always dark on paper, in either theme. */
export const SignaturePad = forwardRef<SignaturePadHandle, { onChange?: (empty: boolean) => void }>(function SignaturePad({ onChange }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawn = useRef(false)

  useEffect(() => {
    const c = canvas.current
    if (!c) return
    const ratio = Math.max(window.devicePixelRatio || 1, 1)
    const rect = c.getBoundingClientRect()
    // Fall back to a nominal size if the pad mounts before layout; pointer mapping below absorbs the difference.
    c.width = Math.round((rect.width || 480) * ratio)
    c.height = Math.round((rect.height || 150) * ratio)
    const ctx = c.getContext('2d')
    if (!ctx) return
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1b2430'

    // Drawing space is fixed at mount (bitmap / ratio). Map pointer positions into it so ink lands
    // under the stylus and stays inside the image even after the pad is resized or the tablet rotates.
    const drawW = c.width / ratio
    const drawH = c.height / ratio
    let last: { x: number; y: number } | null = null
    const point = (e: PointerEvent) => {
      const r = c.getBoundingClientRect()
      return { x: ((e.clientX - r.left) * drawW) / (r.width || drawW), y: ((e.clientY - r.top) * drawH) / (r.height || drawH) }
    }
    const down = (e: PointerEvent) => {
      c.setPointerCapture(e.pointerId)
      last = point(e)
      ctx.beginPath()
      ctx.arc(last.x, last.y, 1.1, 0, Math.PI * 2)
      ctx.fillStyle = '#1b2430'
      ctx.fill()
    }
    const move = (e: PointerEvent) => {
      if (!last) return
      const p = point(e)
      ctx.beginPath()
      ctx.moveTo(last.x, last.y)
      ctx.lineTo(p.x, p.y)
      ctx.stroke()
      last = p
      if (!drawn.current) {
        drawn.current = true
        onChange?.(false)
      }
    }
    const up = () => {
      last = null
    }
    c.addEventListener('pointerdown', down)
    c.addEventListener('pointermove', move)
    c.addEventListener('pointerup', up)
    c.addEventListener('pointercancel', up)
    return () => {
      c.removeEventListener('pointerdown', down)
      c.removeEventListener('pointermove', move)
      c.removeEventListener('pointerup', up)
      c.removeEventListener('pointercancel', up)
    }
  }, [onChange])

  const clear = () => {
    const c = canvas.current
    const ctx = c?.getContext('2d')
    if (!c || !ctx) return
    ctx.save()
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, c.width, c.height)
    ctx.restore()
    drawn.current = false
    onChange?.(true)
  }

  useImperativeHandle(ref, () => ({
    isEmpty: () => !drawn.current,
    toDataUrl: () => canvas.current?.toDataURL('image/png') ?? '',
    clear,
  }))

  return (
    <div className="sig-pad">
      <canvas ref={canvas} aria-label="Signature area. Sign with a finger, stylus or mouse." />
      <span className="baseline" />
      <span className="x">×</span>
      <button type="button" className="btn btn-sm clear" onClick={clear}>
        <Eraser /> Clear
      </button>
    </div>
  )
})
