import * as THREE from 'three'
import { DESKTOP_RESOLUTION } from '@/config/roomModel'

export function createDesktopPreviewTexture(): THREE.CanvasTexture {
  const { width: w, height: h } = DESKTOP_RESOLUTION
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)

  const g = ctx.createLinearGradient(0, 0, w, h)
  g.addColorStop(0, '#1a3f86')
  g.addColorStop(0.42, '#1a1668')
  g.addColorStop(1, '#0b0928')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, w, h)

  const bloomA = ctx.createRadialGradient(w * 0.12, h * 0.18, 20, w * 0.12, h * 0.18, w * 0.55)
  bloomA.addColorStop(0, 'rgba(77, 122, 223, 0.85)')
  bloomA.addColorStop(1, 'rgba(77, 122, 223, 0)')
  ctx.fillStyle = bloomA
  ctx.fillRect(0, 0, w, h)

  const bloomB = ctx.createRadialGradient(w * 0.88, h * 0.92, 10, w * 0.88, h * 0.92, w * 0.5)
  bloomB.addColorStop(0, 'rgba(106, 60, 201, 0.7)')
  bloomB.addColorStop(1, 'rgba(106, 60, 201, 0)')
  ctx.fillStyle = bloomB
  ctx.fillRect(0, 0, w, h)

  const icons = [
    { x: 40, y: 36, label: 'CV.pdf', color: '#e3483a' },
    { x: 40, y: 136, label: 'Mail', color: '#3b82f6' },
    { x: 40, y: 236, label: 'Terminal', color: '#111111' },
    { x: 40, y: 336, label: 'Projects', color: '#f5c542' },
    { x: 40, y: 436, label: 'about_me.txt', color: '#fff8dc' },
    { x: 40, y: 536, label: 'Recycle Bin', color: '#94a3b8' },
  ]

  ctx.font = '600 13px Segoe UI, sans-serif'
  ctx.textAlign = 'center'
  for (const icon of icons) {
    ctx.fillStyle = icon.color
    roundRect(ctx, icon.x + 22, icon.y, 44, 44, 8)
    ctx.fill()
    ctx.fillStyle = 'rgba(0,0,0,0.35)'
    ctx.fillRect(icon.x + 22, icon.y + 44, 44, 3)
    ctx.fillStyle = '#fff'
    ctx.shadowColor = 'rgba(0,0,0,0.7)'
    ctx.shadowBlur = 4
    ctx.fillText(icon.label, icon.x + 44, icon.y + 64)
    ctx.shadowBlur = 0
  }

  ctx.fillStyle = '#ffe56a'
  ctx.save()
  ctx.translate(w - 200, 120)
  ctx.rotate(0.06)
  ctx.fillRect(0, 0, 170, 130)
  ctx.fillStyle = '#3a2a08'
  ctx.font = '16px Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.fillText('Click the icons.', 16, 48)
  ctx.restore()

  const barH = 48
  ctx.fillStyle = 'rgba(18, 18, 22, 0.82)'
  ctx.fillRect(0, h - barH, w, barH)
  ctx.fillStyle = 'rgba(255,255,255,0.08)'
  ctx.fillRect(0, h - barH, w, 1)

  const cx = w / 2
  const by = h - 24
  ctx.fillStyle = '#60cdff'
  roundRect(ctx, cx - 88, by - 12, 22, 22, 4)
  ctx.fill()
  ctx.fillStyle = 'rgba(255,255,255,0.14)'
  roundRect(ctx, cx - 58, by - 14, 150, 28, 14)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.font = '12px Segoe UI, sans-serif'
  ctx.textAlign = 'right'
  const now = new Date()
  ctx.fillText(
    now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    w - 18,
    h - 22,
  )

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true
  return tex
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}
