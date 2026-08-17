import { useEffect, useRef, type ReactNode } from 'react'

const MIN_SCALE = 1
const MAX_SCALE = 4
const W = 1600
const H = 732

type Pinch = {
  dist: number
  scale: number
  x: number
  y: number
  mx: number
  my: number
}

function localPoint(el: HTMLElement, clientX: number, clientY: number) {
  const r = el.getBoundingClientRect()
  const w = Math.max(r.width, 1)
  const h = Math.max(r.height, 1)
  return {
    x: ((clientX - r.left) / w) * W,
    y: ((clientY - r.top) / h) * H,
  }
}

export function ScreenZoom({
  enabled,
  children,
}: {
  enabled: boolean
  children: ReactNode
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const innerRef = useRef<HTMLDivElement>(null)
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const view = useRef({ scale: 1, x: 0, y: 0 })
  const pinch = useRef<Pinch | null>(null)
  const ignoreClick = useRef(false)

  const apply = () => {
    const inner = innerRef.current
    if (!inner) return
    const { scale, x, y } = view.current
    inner.style.transform = `translate(${x}px, ${y}px) scale(${scale})`
  }

  const clamp = () => {
    const s = view.current.scale
    view.current.x = Math.min(0, Math.max(W * (1 - s), view.current.x))
    view.current.y = Math.min(0, Math.max(H * (1 - s), view.current.y))
  }

  useEffect(() => {
    view.current = { scale: 1, x: 0, y: 0 }
    apply()
  }, [enabled])

  useEffect(() => {
    const wrap = wrapRef.current
    if (!wrap || !enabled) return

    const beginPinch = () => {
      if (pointers.current.size !== 2) {
        pinch.current = null
        return
      }
      ignoreClick.current = true
      const pts = [...pointers.current.values()]
      const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1)
      const mid = localPoint(wrap, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2)
      pinch.current = {
        dist,
        scale: view.current.scale,
        x: view.current.x,
        y: view.current.y,
        mx: mid.x,
        my: mid.y,
      }
    }

    const applyPinch = () => {
      const p = pinch.current
      if (!p || pointers.current.size < 2) return
      const pts = [...pointers.current.values()]
      const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1)
      const next = Math.min(MAX_SCALE, Math.max(MIN_SCALE, p.scale * (dist / p.dist)))
      const mid = localPoint(wrap, (pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2)
      view.current.scale = next
      view.current.x = mid.x - ((p.mx - p.x) / p.scale) * next
      view.current.y = mid.y - ((p.my - p.y) / p.scale) * next
      clamp()
      apply()
    }

    const onPointerDown = (e: PointerEvent) => {
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.current.size >= 2) {
        e.stopPropagation()
        beginPinch()
      }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!pointers.current.has(e.pointerId)) return
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (!pinch.current || pointers.current.size < 2) return
      e.preventDefault()
      applyPinch()
    }

    const onPointerUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId)
      if (pointers.current.size < 2) pinch.current = null
    }

    const onClick = (e: MouseEvent) => {
      if (!ignoreClick.current) return
      ignoreClick.current = false
      e.preventDefault()
      e.stopPropagation()
    }

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length >= 2) e.preventDefault()
    }

    wrap.addEventListener('pointerdown', onPointerDown, true)
    wrap.addEventListener('click', onClick, true)
    wrap.addEventListener('touchmove', onTouchMove, { passive: false })
    window.addEventListener('pointermove', onPointerMove, { passive: false })
    window.addEventListener('pointerup', onPointerUp)
    window.addEventListener('pointercancel', onPointerUp)
    window.addEventListener('touchmove', onTouchMove, { passive: false })

    return () => {
      wrap.removeEventListener('pointerdown', onPointerDown, true)
      wrap.removeEventListener('click', onClick, true)
      wrap.removeEventListener('touchmove', onTouchMove)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
      window.removeEventListener('pointercancel', onPointerUp)
      window.removeEventListener('touchmove', onTouchMove)
    }
  }, [enabled])

  if (!enabled) return children

  return (
    <div ref={wrapRef} className="screen-zoom">
      <div ref={innerRef} className="screen-zoom-inner">
        {children}
      </div>
    </div>
  )
}