import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import * as THREE from 'three'
import {
  CAMERA_FOCUS,
  CAMERA_HOME,
  CAMERA_HOME_FOV,
  CAMERA_INTRO_FOV,
  CAMERA_LIMITS,
  CAMERA_MONITOR_FOV,
  LEFT_MONITOR,
} from '@/config/roomModel'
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

  const prevActive = useRef(active)

  useEffect(() => {
    if (entered) return
    intro.current = 0
  }, [entered])

  useEffect(() => {
    const el = gl.domElement

    const onPointerDown = (e: PointerEvent) => {
      if (active || !introDone) return
      pendingDrag.current = true
      dragging.current = false
      last.current = { x: e.clientX, y: e.clientY }
    }

    const onPointerMove = (e: PointerEvent) => {
      if (!pendingDrag.current || active || !introDone) return
      const dx = e.clientX - last.current.x
      const dy = e.clientY - last.current.y
      if (!dragging.current) {
        if (dx * dx + dy * dy < 144) return
        dragging.current = true
        el.setPointerCapture(e.pointerId)
      }
      last.current = { x: e.clientX, y: e.clientY }

      targetSpherical.current.theta -= dx * 0.0035
      targetSpherical.current.phi -= dy * 0.0025
      targetSpherical.current.theta = THREE.MathUtils.clamp(
        targetSpherical.current.theta,
        CAMERA_LIMITS.azimutMin,
        CAMERA_LIMITS.azimutMax,
      )
      targetSpherical.current.phi = THREE.MathUtils.clamp(
        targetSpherical.current.phi,
        CAMERA_LIMITS.polarMin,
        CAMERA_LIMITS.polarMax,
      )
    }

    const onPointerUp = (e: PointerEvent) => {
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
      const factor = Math.exp(e.deltaY * 0.00115)
      targetSpherical.current.radius = THREE.MathUtils.clamp(
        targetSpherical.current.radius * factor,
        CAMERA_LIMITS.radiusMin,
        CAMERA_LIMITS.radiusMax,
      )
    }

    el.addEventListener('pointerdown', onPointerDown)
    el.addEventListener('pointermove', onPointerMove)
    el.addEventListener('pointerup', onPointerUp)
    el.addEventListener('pointerleave', onPointerUp)
    el.addEventListener('wheel', onWheel, { passive: false })

    return () => {
      el.removeEventListener('pointerdown', onPointerDown)
      el.removeEventListener('pointermove', onPointerMove)
      el.removeEventListener('pointerup', onPointerUp)
      el.removeEventListener('pointerleave', onPointerUp)
      el.removeEventListener('wheel', onWheel)
    }
  }, [gl, active, introDone])

  useEffect(() => {
    const leavingFocus = prevActive.current !== null && active === null
    prevActive.current = active
    if (!leavingFocus || !introDone || !entered) return
    spherical.current.copy(HOME_SPHERICAL)
    targetSpherical.current.copy(HOME_SPHERICAL)
  }, [active, introDone, entered])

  useFrame((_, delta) => {
    const persp = camera as THREE.PerspectiveCamera

    if (!entered) {
      persp.position.copy(CAMERA_HOME.introFrom)
      lookTarget.current.copy(CAMERA_HOME.target)
      persp.lookAt(lookTarget.current)
      persp.fov = CAMERA_INTRO_FOV
      persp.updateProjectionMatrix()
      return
    }

    if (!introDone) {
      intro.current = Math.min(1, intro.current + delta / CAMERA_HOME.introDuration)
      const ease = easeInOutCubic(intro.current)
      _next.copy(CAMERA_HOME.introFrom).lerp(CAMERA_HOME.position, ease)
      persp.position.copy(_next)
      lookTarget.current.copy(CAMERA_HOME.target)
      persp.lookAt(lookTarget.current)
      persp.fov = THREE.MathUtils.lerp(CAMERA_INTRO_FOV, CAMERA_HOME_FOV, ease)
      persp.updateProjectionMatrix()
      if (intro.current >= 1) setIntroDone(true)
      return
    }

    const zoomOut = THREE.MathUtils.smoothstep(
      CAMERA_LIMITS.radiusMin,
      CAMERA_LIMITS.radiusMax,
      spherical.current.radius,
    )
    const targetFov =
      active === 'monitors'
        ? CAMERA_MONITOR_FOV
        : active
          ? (CAMERA_FOCUS[active].fov ?? CAMERA_HOME_FOV)
          : THREE.MathUtils.lerp(CAMERA_HOME_FOV, CAMERA_LIMITS.zoomOutFov, zoomOut * zoomOut)
    persp.fov = THREE.MathUtils.damp(persp.fov, targetFov, 5, delta)
    persp.updateProjectionMatrix()

    if (active === 'monitors') {
      const fovRad = THREE.MathUtils.degToRad(persp.fov)
      const aspect = Math.max(size.width / Math.max(size.height, 1), 0.5)
      const halfTan = Math.tan(fovRad * 0.5)
      const distH = LEFT_MONITOR.height * 0.5 / halfTan
      const distW = LEFT_MONITOR.width * 0.5 / (halfTan * aspect)
      const dist = Math.max(distH, distW) * 1.1

      _normal.set(Math.sin(LEFT_MONITOR.yaw), 0, Math.cos(LEFT_MONITOR.yaw))
      _focusLook.copy(LEFT_MONITOR.position)
      _focusPos.copy(_focusLook).addScaledVector(_normal, dist)

      persp.position.lerp(_focusPos, 1 - Math.exp(-4.2 * delta))
      desiredLook.current.copy(_focusLook)
    } else if (active) {
      const focus = CAMERA_FOCUS[active]
      persp.position.lerp(focus.position, 1 - Math.exp(-4.5 * delta))
      desiredLook.current.copy(focus.target)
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
