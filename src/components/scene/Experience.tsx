import { Environment } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import { Suspense } from 'react'
import { CAMERA_HOME } from '@/config/roomModel'
import { useModelAvailability } from '@/hooks/useModelAvailability'
import { takeCanvasMissSuppression } from '@/state/notebookPad'
import { useRoom } from '@/state/roomStore'
import { CameraRig } from './CameraRig'
import { CyberVoid } from './CyberVoid'
import { DeskNotebook } from './DeskNotebook'
import { Lights } from './Lights'
import { MonitorScreens } from './MonitorScreens'
import { RoomModel } from './RoomModel'

function Scene() {
  const { mainLightsOn } = useRoom()
  return (
    <>
      <CyberVoid />
      <Lights />
      <Environment
        preset="warehouse"
        environmentIntensity={mainLightsOn ? 0.12 : 0.035}
      />
      <RoomModel />
      <MonitorScreens />
      <DeskNotebook />
      <CameraRig />
    </>
  )
}

export function Experience() {
  const { setActive, entered } = useRoom()
  const { ready, checking } = useModelAvailability()

  if (checking) return null

  if (!ready) {
    return <div className="canvas-placeholder" aria-hidden />
  }

  return (
    <Canvas
      shadows
      dpr={[1, 1.75]}
      style={{ pointerEvents: entered ? 'auto' : 'none' }}
      camera={{
        position: CAMERA_HOME.introFrom.toArray(),
        fov: CAMERA_HOME.introFov,
        near: 0.1,
        far: 140,
      }}
      gl={{
        antialias: true,
        toneMappingExposure: 0.98,
        // Needed for MeshPhysicalMaterial transmission (lava glass).
        powerPreference: 'high-performance',
      }}
      onPointerMissed={(event) => {
        const target = event.target
        if (target instanceof Element && target.closest('.win-os, .note-bar')) return
        if (takeCanvasMissSuppression()) return
        setActive(null)
      }}
    >
      <Suspense fallback={null}>
        <Scene />
      </Suspense>
    </Canvas>
  )
}
