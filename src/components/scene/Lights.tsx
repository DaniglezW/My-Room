import { useLayoutEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useDeskLamp } from '@/state/deskLamp'
import { LAVA_PALETTE, useLavaLamp } from '@/state/lavaLamp'
import { useRoom } from '@/state/roomStore'

/** Spot that always looks at a world-space target. */
function AimedSpot({
  position,
  target,
  lightRef,
  ...props
}: {
  position: [number, number, number]
  target: [number, number, number]
  lightRef?: React.Ref<THREE.SpotLight>
} & Omit<React.ComponentProps<'spotLight'>, 'target'>) {
  const innerRef = useRef<THREE.SpotLight>(null)
  const targetRef = useRef<THREE.Object3D>(null)
  const spotRef = lightRef ?? innerRef

  useLayoutEffect(() => {
    const light = 'current' in spotRef ? spotRef.current : null
    if (light && targetRef.current) light.target = targetRef.current
  }, [spotRef])

  return (
    <>
      <spotLight ref={spotRef as React.Ref<THREE.SpotLight>} position={position} {...props} />
      <object3D ref={targetRef} position={target} />
    </>
  )
}

type LightLevels = {
  ambient: number
  hemi: number
  key: number
  fillCool: number
  fillWarm: number
}

const LIGHTS_ON: LightLevels = {
  ambient: 0.28,
  hemi: 0.22,
  key: 0.55,
  fillCool: 1.15,
  fillWarm: 0.7,
}

/** Dim general fill so LEDs / lava / desk lamp read stronger. */
const LIGHTS_OFF: LightLevels = {
  ambient: 0.045,
  hemi: 0.04,
  key: 0.08,
  fillCool: 0.12,
  fillWarm: 0.08,
}

export function Lights() {
  const { mainLightsOn } = useRoom()
  const lavaLamp = useLavaLamp()
  const deskLamp = useDeskLamp()
  const lavaColor = useRef(new THREE.Color(LAVA_PALETTE[0]))
  const lavaRef = useRef<THREE.PointLight>(null)
  const deskSpotRef = useRef<THREE.SpotLight>(null)
  const ambientRef = useRef<THREE.AmbientLight>(null)
  const hemiRef = useRef<THREE.HemisphereLight>(null)
  const keyRef = useRef<THREE.DirectionalLight>(null)
  const fillCoolRef = useRef<THREE.PointLight>(null)
  const fillWarmRef = useRef<THREE.PointLight>(null)
  const levels = useRef({ ...LIGHTS_ON })

  useFrame(({ clock }, delta) => {
    const target = mainLightsOn ? LIGHTS_ON : LIGHTS_OFF
    const L = levels.current
    L.ambient = THREE.MathUtils.damp(L.ambient, target.ambient, 4.5, delta)
    L.hemi = THREE.MathUtils.damp(L.hemi, target.hemi, 4.5, delta)
    L.key = THREE.MathUtils.damp(L.key, target.key, 4.5, delta)
    L.fillCool = THREE.MathUtils.damp(L.fillCool, target.fillCool, 4.5, delta)
    L.fillWarm = THREE.MathUtils.damp(L.fillWarm, target.fillWarm, 4.5, delta)

    if (ambientRef.current) ambientRef.current.intensity = L.ambient
    if (hemiRef.current) hemiRef.current.intensity = L.hemi
    if (keyRef.current) keyRef.current.intensity = L.key
    if (fillCoolRef.current) fillCoolRef.current.intensity = L.fillCool
    if (fillWarmRef.current) fillWarmRef.current.intensity = L.fillWarm

    if (deskSpotRef.current) {
      const deskTarget = deskLamp.on ? 10 * (mainLightsOn ? 1 : 1.15) : 0
      deskSpotRef.current.intensity = THREE.MathUtils.damp(
        deskSpotRef.current.intensity,
        deskTarget,
        7,
        delta,
      )
    }

    if (!lavaRef.current) return
    const t = clock.elapsedTime
    lavaColor.current.set(LAVA_PALETTE[lavaLamp.colorIndex])
    lavaRef.current.color.lerp(lavaColor.current, 1 - Math.exp(-6 * delta))
    if (lavaLamp.paused) {
      lavaRef.current.intensity = THREE.MathUtils.damp(lavaRef.current.intensity, 0.28, 5, delta)
      return
    }
    const base = mainLightsOn ? 1.0 : 1.35
    lavaRef.current.intensity = base + Math.sin(t * 1.6) * 0.25 + Math.sin(t * 0.7) * 0.15
  })

  const accentBoost = mainLightsOn ? 1 : 1.15

  return (
    <>
      {/* Soft base: room readable, LEDs still the hero accents */}
      <ambientLight ref={ambientRef} intensity={LIGHTS_ON.ambient} color="#9a8a78" />
      <hemisphereLight ref={hemiRef} args={['#c8d4e8', '#1a1218', LIGHTS_ON.hemi]} />
      <directionalLight
        ref={keyRef}
        position={[5, 9, 4]}
        intensity={LIGHTS_ON.key}
        color="#ffd7b0"
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-bias={-0.00015}
        shadow-normalBias={0.035}
        shadow-camera-near={2}
        shadow-camera-far={28}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={7}
        shadow-camera-bottom={-7}
      />

      {/* Cool rim / bed-side fill so posters & duvet don't fall to black */}
      <pointLight
        ref={fillCoolRef}
        position={[2.2, 3.2, 1.8]}
        intensity={LIGHTS_ON.fillCool}
        distance={7}
        decay={2}
        color="#a8b8d4"
      />
      <pointLight
        ref={fillWarmRef}
        position={[-0.4, 2.6, -2.4]}
        intensity={LIGHTS_ON.fillWarm}
        distance={5}
        decay={2}
        color="#d4c4b0"
      />

      {/* Desk lamp head → mouse / right desk mat (matches lamp mesh) */}
      <AimedSpot
        lightRef={deskSpotRef}
        position={[-3.34, 2.02, -0.12]}
        target={[-2.95, 1.52, 0.85]}
        intensity={10 * accentBoost}
        angle={0.5}
        penumbra={0.55}
        distance={5}
        decay={2}
        color="#ffb060"
      />

      {/* Lava lamp — soft magenta fill matching template lava + purple LEDs */}
      <pointLight
        ref={lavaRef}
        position={[-3.35, 1.95, 3.185]}
        intensity={1.15}
        distance={2.8}
        decay={2}
        color="#ff4db8"
      />

      {/* Shelf LEDs — under-shelf wash, mostly down, tiny omni leak up */}
      <AimedSpot
        position={[-3.67, 3.42, 0.13]}
        target={[-3.15, 2.55, 0.13]}
        intensity={5.4 * accentBoost}
        angle={0.92}
        penumbra={0.72}
        distance={1.55}
        decay={2}
        color="#a133ff"
      />
      <AimedSpot
        position={[-3.67, 3.04, -1.34]}
        target={[-3.15, 2.2, -1.34]}
        intensity={5.4 * accentBoost}
        angle={0.92}
        penumbra={0.72}
        distance={1.55}
        decay={2}
        color="#a133ff"
      />
      <AimedSpot
        position={[-3.67, 3.86, 1.99]}
        target={[-3.15, 3.05, 1.99]}
        intensity={5.4 * accentBoost}
        angle={0.92}
        penumbra={0.72}
        distance={1.55}
        decay={2}
        color="#a133ff"
      />
      <pointLight position={[-3.67, 3.42, 0.13]} intensity={0.28 * accentBoost} distance={0.85} decay={2} color="#a133ff" />
      <pointLight position={[-3.67, 3.04, -1.34]} intensity={0.28 * accentBoost} distance={0.85} decay={2} color="#a133ff" />
      <pointLight position={[-3.67, 3.86, 1.99]} intensity={0.28 * accentBoost} distance={0.85} decay={2} color="#a133ff" />

      {/* Desk underglow — spots aimed at floor so light doesn't wash the keyboard */}
      <AimedSpot
        position={[-2.7, 1.18, 3.05]}
        target={[-2.7, 0.05, 3.05]}
        intensity={4.5 * accentBoost}
        angle={0.85}
        penumbra={0.65}
        distance={3.2}
        decay={2}
        color="#a133ff"
      />
      <AimedSpot
        position={[-2.7, 1.18, 1.5]}
        target={[-2.7, 0.05, 1.5]}
        intensity={4.5 * accentBoost}
        angle={0.85}
        penumbra={0.65}
        distance={3.2}
        decay={2}
        color="#a133ff"
      />
      <AimedSpot
        position={[-2.7, 1.18, -0.05]}
        target={[-2.7, 0.05, -0.05]}
        intensity={4.5 * accentBoost}
        angle={0.85}
        penumbra={0.65}
        distance={3.2}
        decay={2}
        color="#a133ff"
      />

      {/* Monitors — soft cool fill */}
      <pointLight
        position={[-3.2, 2.05, 1.5]}
        intensity={0.95 * accentBoost}
        distance={3.2}
        decay={2}
        color="#6a9fd4"
      />
    </>
  )
}
