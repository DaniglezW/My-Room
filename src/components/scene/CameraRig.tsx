import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import {
  CAMERA_FOCUS,
  CAMERA_HOME,
  CAMERA_HOME_FOV,
  CAMERA_INTRO_FOV,
  CAMERA_LIMITS,
  CAMERA_LIMITS_TOUCH,
  CAMERA_MONITOR_FOV,
  CAMERA_TOUCH_WALLS,
  LEFT_MONITOR,
} from '@/config/roomModel'
import { isTouchUi } from '@/hooks/useTouchUi'
import { markOrbitGesture } from '@/state/cameraGesture'
import { useRoom } from '@/state/roomStore'

function easeInOutCubic(t: number) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
}

const _normal = new THREE.Vector3()
const _focusPos = new THREE.Vector3()
const _focusLook = new THREE.Vector3()
const _offset = new THREE.Vector3()
const _next = new THREE.Vector3()
const HOME_SPHERICAL = new THREE.Spherical().setFromVector3(
  CAMERA_HOME.position.clone().sub(CAMERA_HOME.target),
)

function applyHomeSpherical(out: THREE.Spherical, touch: boolean) {
  out.copy(HOME_SPHERICAL)
  if (touch) out.radius = Math.max(out.radius * 1.24, CAMERA_LIMITS_TOUCH.radiusMin)
}

function homePosition(touch: boolean) {
  if (!touch) return CAMERA_HOME.position
  return CAMERA_HOME.target.clone().add(
    CAMERA_HOME.position.clone().sub(CAMERA_HOME.target).multiplyScalar(1.24),
  )
}

function limitsFor(touch: boolean) {
  return touch ? CAMERA_LIMITS_TOUCH : CAMERA_LIMITS
}

function keepTouchInRoom(spherical: THREE.Spherical) {
  _offset.setFromSpherical(spherical)
  _next.copy(CAMERA_HOME.target).add(_offset)
  if (_next.x >= CAMERA_TOUCH_WALLS.minX && _next.z >= CAMERA_TOUCH_WALLS.minZ) {
    return
  }
  _next.x = Math.max(_next.x, CAMERA_TOUCH_WALLS.minX)
  _next.z = Math.max(_next.z, CAMERA_TOUCH_WALLS.minZ)
  _next.sub(CAMERA_HOME.target)
  _next.setLength(spherical.radius)
  spherical.setFromVector3(_next)
  spherical.makeSafe()
}

export function CameraRig() {
  const { camera, gl, size } = useThree()
  const { active, introDone, setIntroDone, entered } = useRoom()

  const spherical = useRef(
    new THREE.Spherical().setFromVector3(
      CAMERA_HOME.position.clone().sub(CAMERA_HOME.target),
    ),
  )
  const targetSpherical = useRef(spherical.current.clone())
  const lookTarget = useRef(CAMERA_HOME.target.clone())
  const desiredLook = useRef(CAMERA_HOME.target.clone())
  const intro = useRef(0)
  const dragging = useRef(false)
  const pendingDrag = useRef(false)
  const last = useRef({ x: 0, y: 0 })
  const pointers = useRef(new Map<number, { x: number; y: number }>())
  const pinch = useRef<{ dist: number; radius: number } | null>(null)
  const deskPointers = useRef(new Map<number, { x: number; y: number }>())
  const deskPinch = useRef<{ dist: number; zoom: number } | null>(null)
  const monitorZoom = useRef(1)

  const prevActive = useRef(active)

  useEffect(() => {
    if (entered) return
    intro.current = 0
  }, [entered])

  useEffect(() => {
    const el = gl.domElement
    el.style.touchAction = 'none'

    const onPointerDown = (e: PointerEvent) => {
      if (active || !introDone) return
      pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (pointers.current.size >= 2) {
        pendingDrag.current = false
        dragging.current = false
        const pts = [...pointers.current.values()]
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        pinch.current = { dist: Math.max(dist, 1), radius: targetSpherical.current.radius }
        return
      }
      pinch.current = null
      pendingDrag.current = true
      dragging.current = false
      last.current = { x: e.clientX, y: e.clientY }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (active || !introDone) return
      if (pointers.current.has(e.pointerId)) {
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      }

      if (pointers.current.size >= 2 && pinch.current) {
        const pts = [...pointers.current.values()]
        const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)
        const factor = pinch.current.dist / Math.max(dist, 1)
        const lim = limitsFor(isTouchUi())
        targetSpherical.current.radius = THREE.MathUtils.clamp(
          pinch.current.radius * factor,
          lim.radiusMin,
          lim.radiusMax,
        )
        if (isTouchUi()) keepTouchInRoom(targetSpherical.current)
        markOrbitGesture()
        return
      }

      if (!pendingDrag.current) return
      const dx = e.clientX - last.current.x
      const dy = e.clientY - last.current.y
      if (!dragging.current) {
        if (dx * dx + dy * dy < 64) return
        dragging.current = true
        markOrbitGesture()
        try {
          el.setPointerCapture(e.pointerId)
        } catch {
          /* ignore */
        }
      }
      last.current = { x: e.clientX, y: e.clientY }

      const touch = isTouchUi()
      const lim = limitsFor(touch)
      const yawSpeed = touch ? 0.0082 : 0.0035
      const pitchSpeed = touch ? 0.006 : 0.0025
      targetSpherical.current.theta -= dx * yawSpeed
      targetSpherical.current.phi -= dy * pitchSpeed
      targetSpherical.current.theta = THREE.MathUtils.clamp(
        targetSpherical.current.theta,
        lim.azimutMin,
        lim.azimutMax,
      )
      targetSpherical.current.phi = THREE.MathUtils.clamp(
        targetSpherical.current.phi,
        lim.polarMin,
        lim.polarMax,
      )
      if (touch) keepTouchInRoom(targetSpherical.current)
    }

    const onPointerUp = (e: PointerEvent) => {
      pointers.current.delete(e.pointerId)
      if (pointers.current.size < 2) pinch.current = null
      pendingDrag.current = false
      dragging.current = false
      try {
        el.releasePointerCapture(e.pointerId)
      } catch {
        /* ignore */
      }
    }

    const onWheel = (e: WheelEvent) => {
      if (active || !introDone) return
      e.preventDefault()
      const touch = isTouchUi()
      const lim = limitsFor(touch)
      const factor = Math.exp(e.deltaY * 0.00115)
      targetSpherical.current.radius = THREE.MathUtils.clamp(
        targetSpherical.current.radius * factor,
        lim.radiusMin,
        lim.radiusMax,
      )
      if (touch) keepTouchInRoom(targetSpherical.current)
    }

    const onTouchMove = (e: TouchEvent) => {
      if (active || !introDone) return
      e.preventDefault()
    }

    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerUp)
    el.addEventListener('pointercancel', onPointerUp)
    el.addEventListener('pointerleave', onPointerUp)
    el.addEventListener('wheel', onWheel, { passive: false })
    el.addEventListener('touchmove', onTouchMove, { passive: false })

    return () => {
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerUp)
      el.removeEventListener('pointercancel', onPointerUp)
      el.removeEventListener('pointerleave', onPointerUp)
      el.removeEventListener('wheel', onWheel)
      el.removeEventListener('touchmove', onTouchMove)
    }
  }, [gl, active, introDone])

  useEffect(() => {
    const leavingFocus = prevActive.current !== null && active === null
    prevActive.current = active
    if (!leavingFocus || !introDone || !entered) return
    spherical.current.copy(HOME_SPHERICAL)
    targetSpherical.current.copy(HOME_SPHERICAL)
    applyHomeSpherical(spherical.current, isTouchUi())
    applyHomeSpherical(targetSpherical.current, isTouchUi())
  }, [active, introDone, entered])

  useEffect(() => {
    if (active !== 'monitors') {
      monitorZoom.current = 1
      deskPinch.current = null
      deskPointers.current.clear()
      return
    }

    const onDown = (e: PointerEvent) => {
      if (!isTouchUi()) return
      deskPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      if (deskPointers.current.size < 2) return
      e.preventDefault()
      e.stopPropagation()
      const pts = [...deskPointers.current.values()]
      const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1)
      deskPinch.current = { dist, zoom: monitorZoom.current }
      markOrbitGesture()
    }

    const onMove = (e: PointerEvent) => {
      if (!isTouchUi()) return
      if (deskPointers.current.has(e.pointerId)) {
        deskPointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
      }
      const p = deskPinch.current
      if (!p || deskPointers.current.size < 2) return
      e.preventDefault()
      e.stopPropagation()
      const pts = [...deskPointers.current.values()]
      const dist = Math.max(Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), 1)
      monitorZoom.current = THREE.MathUtils.clamp(p.zoom * (p.dist / dist), 0.28, 1.4)
      markOrbitGesture()
    }

    const onUp = (e: PointerEvent) => {
      deskPointers.current.delete(e.pointerId)
      if (deskPointers.current.size < 2) deskPinch.current = null
    }

    const onTouchMove = (e: TouchEvent) => {
      if (!isTouchUi() || e.touches.length < 2) return
      e.preventDefault()
    }

    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove, true)
    window.addEventListener('pointerup', onUp, true)
    window.addEventListener('pointercancel', onUp, true)
    window.addEventListener('touchmove', onTouchMove, { capture: true, passive: false })

    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointermove', onMove, true)
      window.removeEventListener('pointerup', onUp, true)
      window.removeEventListener('pointercancel', onUp, true)
      window.removeEventListener('touchmove', onTouchMove, true)
    }
  }, [active])

  useFrame((_, delta) => {
    const persp = camera as THREE.PerspectiveCamera
    const touch = isTouchUi()
    const lim = limitsFor(touch)
    const portrait = size.height > size.width * 1.05
    const homeFov = touch ? (portrait ? 44 : 38) : CAMERA_HOME_FOV
    const introFov = touch ? (portrait ? 54 : 48) : CAMERA_INTRO_FOV

    if (!entered) {
      persp.position.copy(CAMERA_HOME.introFrom)
      lookTarget.current.copy(CAMERA_HOME.target)
      persp.lookAt(lookTarget.current)
      persp.fov = introFov
      persp.updateProjectionMatrix()
      return
    }

    if (!introDone) {
      intro.current = Math.min(1, intro.current + delta / CAMERA_HOME.introDuration)
      const ease = easeInOutCubic(intro.current)
      _next.copy(CAMERA_HOME.introFrom).lerp(homePosition(touch), ease)
      persp.position.copy(_next)
      lookTarget.current.copy(CAMERA_HOME.target)
      persp.lookAt(lookTarget.current)
      persp.fov = THREE.MathUtils.lerp(introFov, homeFov, ease)
      persp.updateProjectionMatrix()
      if (intro.current >= 1) {
        applyHomeSpherical(spherical.current, touch)
        applyHomeSpherical(targetSpherical.current, touch)
        setIntroDone(true)
      }
      return
    }

    const zoomOut = THREE.MathUtils.smoothstep(
      lim.radiusMin,
      lim.radiusMax,
      spherical.current.radius,
    )
    const monitorFov = touch ? 36 : CAMERA_MONITOR_FOV
    const targetFov =
      active === 'monitors'
        ? monitorFov
        : active
          ? (CAMERA_FOCUS[active].fov ?? homeFov)
          : THREE.MathUtils.lerp(homeFov, lim.zoomOutFov, zoomOut * zoomOut)
    persp.fov = THREE.MathUtils.damp(persp.fov, targetFov, 5, delta)
    persp.updateProjectionMatrix()

    if (active === 'monitors') {
      const fovRad = THREE.MathUtils.degToRad(persp.fov)
      const aspect = Math.max(size.width / Math.max(size.height, 1), 0.5)
      const halfTan = Math.tan(fovRad * 0.5)
      const distH = LEFT_MONITOR.height * 0.5 / halfTan
      const distW = LEFT_MONITOR.width * 0.5 / (halfTan * aspect)
      const dist =
        (touch ? Math.max(distH, distW) * 1.28 : Math.max(distH, distW) * 1.1) *
        (touch ? monitorZoom.current : 1)

      _normal.set(Math.sin(LEFT_MONITOR.yaw), 0, Math.cos(LEFT_MONITOR.yaw))
      _focusLook.copy(LEFT_MONITOR.position)
      _focusPos.copy(_focusLook).addScaledVector(_normal, dist)

      persp.position.lerp(_focusPos, 1 - Math.exp(-4.2 * delta))
      desiredLook.current.copy(_focusLook)
    } else if (active) {
      const focus = CAMERA_FOCUS[active]
      if (touch) {
        _focusLook.copy(focus.target)
        _focusPos.copy(focus.target).add(
          _offset.copy(focus.position).sub(focus.target).multiplyScalar(1.26),
        )
        persp.position.lerp(_focusPos, 1 - Math.exp(-4.5 * delta))
        desiredLook.current.copy(_focusLook)
      } else {
        persp.position.lerp(focus.position, 1 - Math.exp(-4.5 * delta))
        desiredLook.current.copy(focus.target)
      }
    } else {
      spherical.current.theta = THREE.MathUtils.damp(
        spherical.current.theta,
        targetSpherical.current.theta,
        6,
        delta,
      )
      spherical.current.phi = THREE.MathUtils.damp(
        spherical.current.phi,
        targetSpherical.current.phi,
        6,
        delta,
      )
      spherical.current.radius = THREE.MathUtils.damp(
        spherical.current.radius,
        targetSpherical.current.radius,
        6,
        delta,
      )

      _offset.setFromSpherical(spherical.current)
      _next.copy(CAMERA_HOME.target).add(_offset)
      persp.position.lerp(_next, 1 - Math.exp(-5 * delta))
      desiredLook.current.copy(CAMERA_HOME.target)
    }

    lookTarget.current.lerp(desiredLook.current, 1 - Math.exp(-5.5 * delta))
    persp.lookAt(lookTarget.current)
  })

  return null
}
