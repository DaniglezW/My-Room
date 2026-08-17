import { Html } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef } from 'react'
import * as THREE from 'three'
import { WindowsDesktop } from '@/components/desktop/WindowsDesktop'
import { ScreenZoom } from '@/components/desktop/ScreenZoom'
import { createDesktopPreviewTexture } from '@/components/desktop/createDesktopPreview'
import { createPortfolioPreviewTexture } from '@/components/desktop/createPortfolioPreview'
import { DESKTOP_DISTANCE_FACTOR, DESKTOP_RESOLUTION, LEFT_MONITOR, RIGHT_MONITOR } from '@/config/roomModel'
import { useTouchUi } from '@/hooks/useTouchUi'
import { consumeOrbitGesture } from '@/state/cameraGesture'
import { useRoom } from '@/state/roomStore'

function MonitorGlow({ width, height, lit }: { width: number; height: number; lit: boolean }) {
  const halo = useRef<THREE.MeshBasicMaterial>(null)
  const wash = useRef<THREE.MeshBasicMaterial>(null)

  useFrame((_, delta) => {
    const target = lit ? 1 : 0
    if (halo.current) {
      halo.current.opacity = THREE.MathUtils.damp(halo.current.opacity, target * 0.55, 12, delta)
      halo.current.visible = halo.current.opacity > 0.01
    }
    if (wash.current) {
      wash.current.opacity = THREE.MathUtils.damp(wash.current.opacity, target * 0.22, 12, delta)
      wash.current.visible = wash.current.opacity > 0.01
    }
  })

  if (!lit) {
    return null
  }

  return (
    <>
      <mesh position={[0, 0, -0.008]} scale={[1.05, 1.12, 1]} renderOrder={0}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          ref={halo}
          color="#7ecbff"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
          side={THREE.DoubleSide}
        />
      </mesh>
      <mesh position={[0, 0, 0.002]} renderOrder={2}>
        <planeGeometry args={[width, height]} />
        <meshBasicMaterial
          ref={wash}
          color="#b7e4ff"
          transparent
          opacity={0}
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
    </>
  )
}

function LeftMonitor() {
  const { active, hovered, setHovered, setActive, locale, introDone } = useRoom()
  const touch = useTouchUi()
  const focused = active === 'monitors'
  const lit = !focused && hovered === 'monitors'
  const preview = useMemo(() => createDesktopPreviewTexture(), [])

  useLayoutEffect(() => {
    return () => preview.dispose()
  }, [preview])

  return (
    <group
      position={LEFT_MONITOR.position.toArray()}
      rotation={[0, LEFT_MONITOR.yaw, 0]}
    >
      <MonitorGlow width={LEFT_MONITOR.width} height={LEFT_MONITOR.height} lit={lit} />
      <mesh
        userData={{ hotspotId: 'monitors' }}
        visible={!focused}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          if (!introDone) return
          setHovered('monitors')
        }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          if (touch) return
          setHovered(null)
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          if (consumeOrbitGesture()) return
          if (!introDone) return
          setHovered(null)
          setActive('monitors')
        }}
      >
        <planeGeometry args={[LEFT_MONITOR.width, LEFT_MONITOR.height]} />
        <meshBasicMaterial map={preview} toneMapped={false} />
      </mesh>

      {focused && (
        <mesh
          onPointerDown={(e: ThreeEvent<PointerEvent>) => e.stopPropagation()}
          onClick={(e: ThreeEvent<MouseEvent>) => e.stopPropagation()}
        >
          <planeGeometry args={[LEFT_MONITOR.width, LEFT_MONITOR.height]} />
          <meshBasicMaterial color="#0b0928" toneMapped={false} />
        </mesh>
      )}

      {focused && (
        <Html
          transform
          distanceFactor={DESKTOP_DISTANCE_FACTOR}
          position={[0, 0, 0.0015]}
          pointerEvents="auto"
          zIndexRange={[120, 0]}
          style={{
            width: DESKTOP_RESOLUTION.width,
            height: DESKTOP_RESOLUTION.height,
            overflow: 'hidden',
          }}
        >
          <ScreenZoom enabled={touch}>
            <WindowsDesktop
              locale={locale}
              interactive={focused}
              onShutdown={() => setActive(null)}
            />
          </ScreenZoom>
        </Html>
      )}
    </group>
  )
}

function RightMonitor() {
  const map = useMemo(() => createPortfolioPreviewTexture(), [])
  const { hovered, active, setHovered, setActive, introDone } = useRoom()
  const lit = active !== 'monitors' && hovered === 'monitors'

  useLayoutEffect(() => {
    return () => map.dispose()
  }, [map])

  return (
    <group
      position={RIGHT_MONITOR.position.toArray()}
      rotation={[0, RIGHT_MONITOR.yaw, 0]}
    >
      <MonitorGlow width={RIGHT_MONITOR.width} height={RIGHT_MONITOR.height} lit={lit} />
      <mesh
        userData={{ hotspotId: 'monitors' }}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          if (!introDone) return
          setHovered('monitors')
        }}
        onPointerOut={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation()
          if (window.matchMedia('(pointer: coarse)').matches) return
          setHovered(null)
        }}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation()
          if (consumeOrbitGesture()) return
          if (!introDone) return
          setHovered(null)
          setActive('monitors')
        }}
      >
        <planeGeometry args={[RIGHT_MONITOR.width, RIGHT_MONITOR.height]} />
        <meshBasicMaterial map={map} toneMapped={false} side={THREE.DoubleSide} />
      </mesh>
    </group>
  )
}

export function MonitorScreens() {
  return (
    <group name="MonitorScreens">
      <LeftMonitor />
      <RightMonitor />
    </group>
  )
}
