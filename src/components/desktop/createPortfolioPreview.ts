import * as THREE from 'three'
import { DESKTOP_RESOLUTION } from '@/config/roomModel'

export const PORTFOLIO_URL = 'https://daniel-gonzalez-lorenzo.vercel.app/en'
export const PORTFOLIO_AVATAR_URL = '/images/screens/portfolio-avatar.jpg'

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w * 0.5, h * 0.5)
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + w, y, x + w, y + h, radius)
  ctx.arcTo(x + w, y + h, x, y + h, radius)
  ctx.arcTo(x, y + h, x, y, radius)
  ctx.arcTo(x, y, x + w, y, radius)
  ctx.closePath()
}

/** Draw `img` into a rect with CSS-style object-fit: cover (no stretch). */
function drawImageCover(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource & { width: number; height: number },
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const iw = img.width
  const ih = img.height
  if (!iw || !ih || w <= 0 || h <= 0) return
  const imageAspect = iw / ih
  const targetAspect = w / h
  let sx = 0
  let sy = 0
  let sw = iw
  let sh = ih
  if (imageAspect > targetAspect) {
    sw = ih * targetAspect
    sx = (iw - sw) * 0.5
  } else {
    sh = iw / targetAspect
    sy = (ih - sh) * 0.5
  }
  ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h)
}

function paintChrome(ctx: CanvasRenderingContext2D, w: number, barH: number) {
  ctx.fillStyle = '#12141c'
  ctx.fillRect(0, 0, w, barH)
  ctx.fillStyle = 'rgba(255,255,255,0.06)'
  ctx.fillRect(0, barH - 1, w, 1)

  const dots = ['#ff5f57', '#febc2e', '#28c840']
  dots.forEach((color, i) => {
    ctx.beginPath()
    ctx.fillStyle = color
    ctx.arc(22 + i * 18, barH * 0.5, 6, 0, Math.PI * 2)
    ctx.fill()
  })

  roundRect(ctx, 88, 10, w - 200, barH - 20, 8)
  ctx.fillStyle = '#0b0d14'
  ctx.fill()
  ctx.fillStyle = '#8b93a7'
  ctx.font = '500 15px Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText('daniel-gonzalez-lorenzo.vercel.app/en', 104, barH * 0.5)
}

function paintHero(ctx: CanvasRenderingContext2D, w: number, h: number, barH: number) {
  const bodyH = h - barH
  const g = ctx.createLinearGradient(0, barH, w, h)
  g.addColorStop(0, '#07080d')
  g.addColorStop(0.45, '#0b1020')
  g.addColorStop(1, '#05060a')
  ctx.fillStyle = g
  ctx.fillRect(0, barH, w, bodyH)

  const bloom = ctx.createRadialGradient(w * 0.22, barH + bodyH * 0.35, 20, w * 0.18, barH + 80, w * 0.55)
  bloom.addColorStop(0, 'rgba(34, 211, 166, 0.16)')
  bloom.addColorStop(1, 'rgba(34, 211, 166, 0)')
  ctx.fillStyle = bloom
  ctx.fillRect(0, barH, w, bodyH)

  ctx.fillStyle = '#5eead4'
  ctx.font = '600 15px Segoe UI, sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'alphabetic'
  ctx.fillText('DGDEV', 56, barH + 36)

  const nav = ['About', 'Experience', 'Skills', 'Projects', 'Contact']
  ctx.fillStyle = '#9aa3b8'
  ctx.font = '500 14px Segoe UI, sans-serif'
  ctx.textAlign = 'right'
  nav.forEach((label, i) => {
    ctx.fillText(label, w - 56 - (nav.length - 1 - i) * 92, barH + 36)
  })

  const left = 56
  const top = barH + 88
  ctx.textAlign = 'left'
  ctx.fillStyle = '#94a3b8'
  ctx.font = '500 20px Segoe UI, sans-serif'
  ctx.fillText("Hi, I'm", left, top)

  ctx.fillStyle = '#f8fafc'
  ctx.font = '700 64px Segoe UI, sans-serif'
  ctx.fillText('Daniel Gonz뿯½lez', left, top + 72)
  ctx.fillText('Lorenzo', left, top + 140)

  ctx.fillStyle = '#cbd5e1'
  ctx.font = '400 22px Segoe UI, sans-serif'
  ctx.fillText('I build web applications that scale and last.', left, top + 188)

  ctx.fillStyle = '#7dd3c7'
  ctx.font = '500 16px Segoe UI, sans-serif'
  ctx.fillText('Full-Stack Developer at Atos/Eviden  뿯½  Tenerife, Spain', left, top + 226)

  roundRect(ctx, left, top + 252, 168, 40, 8)
  ctx.fillStyle = '#2dd4bf'
  ctx.fill()
  ctx.fillStyle = '#042f2e'
  ctx.font = '600 15px Segoe UI, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText('View projects', left + 84, top + 272)

  roundRect(ctx, left + 180, top + 252, 148, 40, 8)
  ctx.strokeStyle = 'rgba(148,163,184,0.45)'
  ctx.lineWidth = 1.5
  ctx.stroke()
  ctx.fillStyle = '#e2e8f0'
  ctx.fillText('Get in touch', left + 254, top + 272)

  const cards = [
    { title: 'FinTrack', tags: 'Next.js 뿯½ PWA' },
    { title: 'Game Hub', tags: 'React 뿯½ Spring' },
    { title: 'Room Radar', tags: 'TypeScript 뿯½ Java' },
  ]
  const cardY = h - 86
  const cardW = 200
  cards.forEach((card, i) => {
    const x = left + i * (cardW + 16)
    roundRect(ctx, x, cardY, cardW, 58, 10)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(45, 212, 191, 0.18)'
    ctx.stroke()
    ctx.textAlign = 'left'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = '#f8fafc'
    ctx.font = '600 16px Segoe UI, sans-serif'
    ctx.fillText(card.title, x + 14, cardY + 24)
    ctx.fillStyle = '#5eead4'
    ctx.font = '500 12px Segoe UI, sans-serif'
    ctx.fillText(card.tags, x + 14, cardY + 44)
  })
}

/**
 * Ultrawide canvas matching the right monitor plane, so the site is designed
 * for that aspect instead of being stretched from a 16:10 screenshot.
 */
export function createPortfolioPreviewTexture(): THREE.CanvasTexture {
  const { width: w, height: h } = DESKTOP_RESOLUTION
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)

  const barH = 44
  paintChrome(ctx, w, barH)
  paintHero(ctx, w, h, barH)

  const photo = { x: w - 430, y: barH + 78, w: 360, h: 480 }
  roundRect(ctx, photo.x, photo.y, photo.w, photo.h, 22)
  ctx.fillStyle = '#111827'
  ctx.fill()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  tex.needsUpdate = true

  const img = new Image()
  img.onload = () => {
    ctx.save()
    roundRect(ctx, photo.x, photo.y, photo.w, photo.h, 22)
    ctx.clip()
    drawImageCover(ctx, img, photo.x, photo.y, photo.w, photo.h)
    ctx.restore()
    ctx.strokeStyle = 'rgba(94, 234, 212, 0.28)'
    ctx.lineWidth = 1.5
    roundRect(ctx, photo.x, photo.y, photo.w, photo.h, 22)
    ctx.stroke()
    tex.needsUpdate = true
  }
  img.src = PORTFOLIO_AVATAR_URL

  return tex
}
