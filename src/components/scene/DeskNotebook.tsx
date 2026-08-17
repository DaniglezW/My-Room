import { useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type Ref } from 'react'
import * as THREE from 'three'
import { NOTEBOOK } from '@/config/roomModel'
import { translations } from '@/i18n/translations'
import { consumeOrbitGesture } from '@/state/cameraGesture'
import { useNotePad, suppressNextCanvasMiss, type NoteTool } from '@/state/notebookPad'
import { useRoom } from '@/state/roomStore'

const STORAGE_KEY = 'my-room-notebook-v3'
const PAGE_W = 0.152
const PAGE_H = 0.204
const GUTTER = 0.003
const COVER_T = 0.0032
const PAPER_T = 0.0024
const COVER_W = PAGE_W * 2 + GUTTER + 0.012
const COVER_D = PAGE_H + 0.01
const PAGE_Y = COVER_T + PAPER_T + 0.0004
const INK_W = 720
const INK_H = 1000

const BRUSH: Record<NoteTool, { color: string; size: number }> = {
  graphite: { color: 'rgba(36, 36, 36, 0.78)', size: 3.4 },
  red: { color: 'rgba(196, 69, 60, 0.9)', size: 3.8 },
  blue: { color: 'rgba(44, 108, 176, 0.9)', size: 3.8 },
  pink: { color: 'rgba(232, 90, 173, 0.92)', size: 3.8 },
  eraser: { color: 'rgba(0, 0, 0, 1)', size: 18 },
}

type InkLayer = {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
  texture: THREE.CanvasTexture
}

function makeCanvasTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  texture.premultiplyAlpha = true
  texture.needsUpdate = true
  return texture
}

function makeInkLayer(): InkLayer {
  const canvas = document.createElement('canvas')
  canvas.width = INK_W
  canvas.height = INK_H
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Notebook ink canvas unavailable')
  return { canvas, ctx, texture: makeCanvasTexture(canvas) }
}

function drawPaper(
  ctx: CanvasRenderingContext2D,
  kind: 'left' | 'right',
) {
  const w = INK_W
  const h = INK_H
  ctx.fillStyle = '#f3ead8'
  ctx.fillRect(0, 0, w, h)

  const grain = ctx.getImageData(0, 0, w, h)
  const data = grain.data
  for (let i = 0; i < data.length; i += 4) {
    const n = (Math.random() - 0.5) * 9
    data[i] = Math.max(0, Math.min(255, data[i] + n))
    data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + n))
    data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + n))
  }
  ctx.putImageData(grain, 0, 0)

  const marginL = kind === 'right' ? w * 0.15 : w * 0.11
  const lineH = h / 22
  const top = h * 0.13

  ctx.strokeStyle = 'rgba(70, 110, 180, 0.26)'
  ctx.lineWidth = 1.1
  for (let y = top; y < h - lineH * 0.8; y += lineH) {
    ctx.beginPath()
    ctx.moveTo(marginL, y)
    ctx.lineTo(w - w * 0.07, y)
    ctx.stroke()
  }

  if (kind === 'right') {
    ctx.strokeStyle = 'rgba(196, 70, 70, 0.32)'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(marginL - 10, top - 10)
    ctx.lineTo(marginL - 10, h - lineH * 0.6)
    ctx.stroke()
  }
}

function drawDefaultNotes(
  ctx: CanvasRenderingContext2D,
  lines: readonly string[],
  kind: 'left' | 'right',
) {
  ctx.clearRect(0, 0, INK_W, INK_H)
  const marginL = kind === 'right' ? INK_W * 0.18 : INK_W * 0.12
  const lineH = INK_H / 22
  let y = INK_H * 0.145
  ctx.textBaseline = 'alphabetic'

  lines.forEach((line, i) => {
    if (!line) {
      y += lineH
      return
    }
    const isTime = /^\d+:\d+/.test(line)
    const isCheck = line.startsWith('[')
    const strike = /sleep|dormir/i.test(line)

    ctx.save()
    ctx.translate(marginL + (i % 3) * 1.4, y)
    ctx.rotate((-2 + (i % 5)) * 0.007)
    ctx.fillStyle = isTime
      ? 'rgba(232, 90, 173, 0.9)'
      : isCheck
        ? 'rgba(44, 108, 176, 0.88)'
        : 'rgba(36, 36, 36, 0.82)'
    ctx.font = isTime
      ? '600 34px "Segoe Script", "Comic Sans MS", cursive'
      : 'italic 31px "Segoe Script", "Comic Sans MS", cursive'
    ctx.fillText(line, 0, 0)
    if (strike) {
      const w = ctx.measureText(line).width
      ctx.strokeStyle = 'rgba(196, 69, 60, 0.78)'
      ctx.lineWidth = 2.2
      ctx.beginPath()
      ctx.moveTo(-4, -8)
      ctx.lineTo(w + 8, -14)
      ctx.stroke()
    }
    ctx.restore()
    y += lineH
  })

}

function uvToInk(uv: THREE.Vector2) {
  return { x: uv.x * INK_W, y: (1 - uv.y) * INK_H }
}

function stamp(
  ctx: CanvasRenderingContext2D,
  from: { x: number; y: number },
  to: { x: number; y: number },
  tool: NoteTool,
) {
  const { color, size: baseSize } = BRUSH[tool]
  const size = baseSize * (window.matchMedia('(pointer: coarse)').matches ? 1.7 : 1)
  const dist = Math.hypot(to.x - from.x, to.y - from.y)
  const steps = Math.max(1, Math.ceil(dist / (size * 0.32)))
  ctx.save()
  ctx.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over'
  ctx.fillStyle = color
  for (let i = 0; i <= steps; i++) {
    const t = i / steps
    ctx.beginPath()
    ctx.arc(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t, size / 2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function loadInk(ctx: CanvasRenderingContext2D, src: string) {
  return new Promise<void>((resolve) => {
    const image = new Image()
    image.onload = () => {
      ctx.clearRect(0, 0, INK_W, INK_H)
      ctx.drawImage(image, 0, 0, INK_W, INK_H)
      resolve()
    }
    image.onerror = () => resolve()
    image.src = src
  })
}

export function DeskNotebook() {
  const { active, setActive, hovered, setHovered, locale, introDone } = useRoom()
  const { gl } = useThree()
  const pad = useNotePad()
  const focused = active === 'notebook'
  const lit = !focused && hovered === 'notebook'
  const notes = translations[locale].notebook

  const leftInk = useMemo(() => makeInkLayer(), [])
  const rightInk = useMemo(() => makeInkLayer(), [])
  const lastClear = useRef(pad.clearSeq)

  const paper = useMemo(() => {
    const left = document.createElement('canvas')
    const right = document.createElement('canvas')
    left.width = right.width = INK_W
    left.height = right.height = INK_H
    const leftCtx = left.getContext('2d')
    const rightCtx = right.getContext('2d')
    if (!leftCtx || !rightCtx) throw new Error('Notebook paper canvas unavailable')
    drawPaper(leftCtx, 'left')
    drawPaper(rightCtx, 'right')
    return {
      left: makeCanvasTexture(left),
      right: makeCanvasTexture(right),
    }
  }, [])

  const drawing = useRef<'left' | 'right' | null>(null)
  const lastPt = useRef({ x: 0, y: 0 })
  const saveTimer = useRef<number | null>(null)
  const paperMat = useRef<THREE.MeshStandardMaterial>(null)
  const paperMatRight = useRef<THREE.MeshStandardMaterial>(null)

  useLayoutEffect(() => {
    return () => {
      paper.left.dispose()
      paper.right.dispose()
    }
  }, [paper])

  useLayoutEffect(() => {
    return () => {
      leftInk.texture.dispose()
      rightInk.texture.dispose()
    }
  }, [leftInk, rightInk])

  useEffect(() => {
    let cancelled = false
    try {
      const raw = localStorage.getItem(STORAGE_KEY)
      if (raw) {
        const data = JSON.parse(raw) as { left?: string; right?: string }
        const jobs: Promise<void>[] = []
        if (data.left) jobs.push(loadInk(leftInk.ctx, data.left))
        if (data.right) jobs.push(loadInk(rightInk.ctx, data.right))
        void Promise.all(jobs).then(() => {
          if (cancelled) return
          leftInk.texture.needsUpdate = true
          rightInk.texture.needsUpdate = true
        })
        return () => {
          cancelled = true
        }
      }
    } catch {
      /* ignore broken storage */
    }
    drawDefaultNotes(leftInk.ctx, notes.scribbleLeft, 'left')
    drawDefaultNotes(rightInk.ctx, notes.scribbleRight, 'right')
    leftInk.texture.needsUpdate = true
    rightInk.texture.needsUpdate = true
    return () => {
      cancelled = true
    }
  }, [leftInk, rightInk, notes.scribbleLeft, notes.scribbleRight])

  useEffect(() => {
    if (pad.clearSeq === lastClear.current) return
    lastClear.current = pad.clearSeq
    leftInk.ctx.clearRect(0, 0, INK_W, INK_H)
    rightInk.ctx.clearRect(0, 0, INK_W, INK_H)
    leftInk.texture.needsUpdate = true
    rightInk.texture.needsUpdate = true
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          left: leftInk.canvas.toDataURL('image/png'),
          right: rightInk.canvas.toDataURL('image/png'),
        }),
      )
    } catch {
      /* ignore */
    }
  }, [pad.clearSeq, leftInk, rightInk])

  const persist = useCallback(() => {
    if (saveTimer.current) window.clearTimeout(saveTimer.current)
    saveTimer.current = window.setTimeout(() => {
      try {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({
            left: leftInk.canvas.toDataURL('image/png'),
            right: rightInk.canvas.toDataURL('image/png'),
          }),
        )
      } catch {
        /* quota / private mode */
      }
    }, 280)
  }, [leftInk, rightInk])

  useEffect(() => {
    const endStroke = () => {
      if (!drawing.current) return
      drawing.current = null
      persist()
    }
    window.addEventListener('pointerup', endStroke)
    return () => window.removeEventListener('pointerup', endStroke)
  }, [persist])

  useEffect(() => {
    const el = gl.domElement
    if (!introDone) {
      el.style.cursor = ''
      return
    }
    if (focused) el.style.cursor = 'crosshair'
    else if (hovered === 'notebook') el.style.cursor = 'pointer'
    else el.style.cursor = ''
    return () => {
      el.style.cursor = ''
    }
  }, [gl, focused, hovered, introDone])

  useFrame((_, delta) => {
    const glow = lit ? 0.16 : 0
    if (paperMat.current) {
      paperMat.current.emissiveIntensity = THREE.MathUtils.damp(
        paperMat.current.emissiveIntensity,
        glow,
        10,
        delta,
      )
    }
    if (paperMatRight.current) {
      paperMatRight.current.emissiveIntensity = THREE.MathUtils.damp(
        paperMatRight.current.emissiveIntensity,
        glow,
        10,
        delta,
      )
    }
  })

  function layerFor(side: 'left' | 'right') {
    return side === 'left' ? leftInk : rightInk
  }

  function onPageOver(e: ThreeEvent<PointerEvent>) {
    e.stopPropagation()
    if (!introDone) return
    setHovered('notebook')
  }

  function onPageOut(e: ThreeEvent<PointerEvent>) {
    e.stopPropagation()
    if (window.matchMedia('(pointer: coarse)').matches) return
    setHovered(null)
  }

  function onPageDown(side: 'left' | 'right', e: ThreeEvent<PointerEvent>) {
    e.stopPropagation()
    suppressNextCanvasMiss()
    if (!introDone) return
    if (!focused) return
    if (!e.uv) return
    const pt = uvToInk(e.uv)
    drawing.current = side
    lastPt.current = pt
    stamp(layerFor(side).ctx, pt, pt, pad.tool)
    layerFor(side).texture.needsUpdate = true
  }

  function onPageMove(side: 'left' | 'right', e: ThreeEvent<PointerEvent>) {
    if (drawing.current !== side || !focused) return
    e.stopPropagation()
    if (!e.uv) return
    const pt = uvToInk(e.uv)
    stamp(layerFor(side).ctx, lastPt.current, pt, pad.tool)
    lastPt.current = pt
    layerFor(side).texture.needsUpdate = true
  }

  function onPageClick(e: ThreeEvent<MouseEvent>) {
    e.stopPropagation()
    suppressNextCanvasMiss()
    if (consumeOrbitGesture()) return
    if (!introDone || focused) return
    setHovered(null)
    setActive('notebook')
  }

  function onFocusPointerDown(e: ThreeEvent<PointerEvent>) {
    e.stopPropagation()
    suppressNextCanvasMiss()
  }

  function onFocusClick(e: ThreeEvent<MouseEvent>) {
    e.stopPropagation()
    suppressNextCanvasMiss()
    if (consumeOrbitGesture()) return
    if (!introDone) return
    setHovered(null)
    setActive('notebook')
  }

  return (
    <group position={NOTEBOOK.position.toArray()} rotation={[0, NOTEBOOK.yaw, 0]}>
      <mesh
        position={[0, COVER_T * 0.5, 0]}
        castShadow
        receiveShadow
        onPointerOver={onPageOver}
        onPointerOut={onPageOut}
        onPointerDown={onFocusPointerDown}
        onClick={onFocusClick}
      >
        <boxGeometry args={[COVER_W, COVER_T, COVER_D]} />
        <meshStandardMaterial color="#16121f" roughness={0.78} metalness={0.08} />
      </mesh>
      <mesh position={[0, COVER_T + PAPER_T * 0.5, 0]} receiveShadow>
        <boxGeometry args={[PAGE_W * 2 + GUTTER, PAPER_T, PAGE_H]} />
        <meshStandardMaterial color="#f3ead8" roughness={0.95} metalness={0} />
      </mesh>

      <NotebookPage
        side="left"
        paperMap={paper.left}
        inkMap={leftInk.texture}
        paperRef={paperMat}
        onOver={onPageOver}
        onOut={onPageOut}
        onDown={(e) => onPageDown('left', e)}
        onMove={(e) => onPageMove('left', e)}
        onClick={onPageClick}
      />
      <NotebookPage
        side="right"
        paperMap={paper.right}
        inkMap={rightInk.texture}
        paperRef={paperMatRight}
        onOver={onPageOver}
        onOut={onPageOut}
        onDown={(e) => onPageDown('right', e)}
        onMove={(e) => onPageMove('right', e)}
        onClick={onPageClick}
      />

      {!focused && (
        <mesh
          position={[0, PAGE_Y + 0.002, 0]}
          rotation={[-Math.PI / 2, 0, 0]}
          onPointerOver={onPageOver}
          onPointerOut={onPageOut}
          onPointerDown={onFocusPointerDown}
          onClick={onFocusClick}
        >
          <planeGeometry args={[COVER_W + 0.02, COVER_D + 0.02]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} side={THREE.DoubleSide} />
        </mesh>
      )}

      <group position={[COVER_W * 0.5 + 0.014, 0.0042, 0.01]} rotation={[Math.PI / 2, 0, 0.18]}>
        <mesh castShadow>
          <cylinderGeometry args={[0.0042, 0.0042, 0.118, 6]} />
          <meshStandardMaterial color="#c4a35a" roughness={0.55} />
        </mesh>
        <mesh position={[0, 0.064, 0]}>
          <coneGeometry args={[0.0042, 0.014, 6]} />
          <meshStandardMaterial color="#e8dcc8" roughness={0.85} />
        </mesh>
        <mesh position={[0, 0.071, 0]}>
          <coneGeometry args={[0.0016, 0.006, 6]} />
          <meshStandardMaterial color="#1a1a1a" />
        </mesh>
      </group>
    </group>
  )
}

function NotebookPage({
  side,
  paperMap,
  inkMap,
  paperRef,
  onOver,
  onOut,
  onDown,
  onMove,
  onClick,
}: {
  side: 'left' | 'right'
  paperMap: THREE.CanvasTexture
  inkMap: THREE.CanvasTexture
  paperRef: Ref<THREE.MeshStandardMaterial>
  onOver: (e: ThreeEvent<PointerEvent>) => void
  onOut: (e: ThreeEvent<PointerEvent>) => void
  onDown: (e: ThreeEvent<PointerEvent>) => void
  onMove: (e: ThreeEvent<PointerEvent>) => void
  onClick: (e: ThreeEvent<MouseEvent>) => void
}) {
  const sign = side === 'left' ? -1 : 1

  return (
    <group position={[sign * (GUTTER * 0.5 + PAGE_W * 0.5), PAGE_Y, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <mesh receiveShadow>
          <planeGeometry args={[PAGE_W, PAGE_H]} />
          <meshStandardMaterial
            ref={paperRef}
            map={paperMap}
            roughness={0.94}
            metalness={0}
            emissive="#f3ead8"
            emissiveIntensity={0}
            polygonOffset
            polygonOffsetFactor={-2}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh
          position={[0, 0, 0.00045]}
          renderOrder={3}
          onPointerOver={onOver}
          onPointerOut={onOut}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onClick={onClick}
        >
          <planeGeometry args={[PAGE_W, PAGE_H]} />
          <meshBasicMaterial
            map={inkMap}
            transparent
            depthWrite={false}
            polygonOffset
            polygonOffsetFactor={-1}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
    </group>
  )
}
