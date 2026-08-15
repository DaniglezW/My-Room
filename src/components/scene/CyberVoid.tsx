import { useFrame } from '@react-three/fiber'
import { useLayoutEffect, useMemo } from 'react'
import * as THREE from 'three'
import { CAMERA_HOME } from '@/config/roomModel'

const VOID = '#03010a'
const CYAN = new THREE.Color('#00f0ff')
const MAGENTA = new THREE.Color('#ff2bd6')
const PURPLE = new THREE.Color('#a133ff')
const ROOM_CENTER = new THREE.Vector2(-1.15, 0.15)

function SkyDome() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        uniforms: {
          uTime: { value: 0 },
        },
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() {
            vDir = normalize(position);
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vDir;
          uniform float uTime;

          float field(vec3 p) {
            return 0.5
              + 0.5 * sin(p.x) * sin(p.y * 1.31) * sin(p.z * 0.77)
              + 0.25 * sin(p.x * 2.15 + 1.2) * sin(p.y * 1.72) * sin(p.z * 2.41)
              + 0.12 * sin(p.x * 4.3) * sin(p.y * 3.9 + 0.4) * sin(p.z * 3.2);
          }

          void main() {
            vec3 dir = normalize(vDir);
            vec3 col = vec3(0.012, 0.008, 0.03);

            float down = smoothstep(0.2, -0.55, dir.y);
            col += vec3(0.22, 0.03, 0.28) * down * 0.16;

            float n1 = field(dir * 3.4 + vec3(uTime * 0.018, 0.4, 0.0));
            float n2 = field(dir * 2.15 + vec3(1.8, uTime * 0.012, 2.2));
            float n3 = field(dir * 5.1 - vec3(uTime * 0.01, 1.1, 0.6));

            float mag = smoothstep(0.52, 0.86, n1) * (0.12 + 0.1 * n3);
            float cyan = smoothstep(0.55, 0.9, n2) * (0.1 + 0.08 * n3);
            float violet = smoothstep(0.6, 0.92, n3) * 0.07;

            col += vec3(1.0, 0.16, 0.72) * mag;
            col += vec3(0.0, 0.82, 1.0) * cyan;
            col += vec3(0.55, 0.12, 1.0) * violet;

            gl_FragColor = vec4(col, 1.0);
          }
        `,
      }),
    [],
  )

  useFrame((_, delta) => {
    material.uniforms.uTime.value += delta
  })

  useLayoutEffect(() => () => material.dispose(), [material])

  return (
    <mesh material={material} frustumCulled={false}>
      <sphereGeometry args={[90, 48, 32]} />
    </mesh>
  )
}

function Stars() {
  const geom = useMemo(() => {
    const count = 2800
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const color = new THREE.Color()
    for (let i = 0; i < count; i++) {
      const r = 58 + Math.random() * 28
      const phi = Math.acos(THREE.MathUtils.randFloatSpread(1.85))
      const theta = Math.random() * Math.PI * 2
      positions[i * 3] = r * Math.sin(phi) * Math.cos(theta)
      positions[i * 3 + 1] = r * Math.cos(phi)
      positions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta)
      const tint = Math.random()
      if (tint > 0.94) color.set('#00f0ff')
      else if (tint > 0.88) color.set('#ff9ae8')
      else if (tint > 0.82) color.set('#c8b0ff')
      else color.setRGB(0.86, 0.92, 1)
      color.toArray(colors, i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    return g
  }, [])

  useLayoutEffect(() => () => geom.dispose(), [geom])

  return (
    <points geometry={geom} frustumCulled={false}>
      <pointsMaterial
        size={0.18}
        vertexColors
        transparent
        opacity={0.9}
        depthWrite={false}
        fog={false}
        toneMapped={false}
        sizeAttenuation
      />
    </points>
  )
}

function GridFloor() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        fog: true,
        uniforms: {
          uCyan: { value: CYAN },
          uMagenta: { value: MAGENTA },
          uCenter: { value: ROOM_CENTER },
        },
        vertexShader: /* glsl */ `
          varying vec3 vWorld;
          #include <common>
          #include <fog_pars_vertex>
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            vWorld = world.xyz;
            vec4 mvPosition = viewMatrix * world;
            gl_Position = projectionMatrix * mvPosition;
            #include <fog_vertex>
          }
        `,
        fragmentShader: /* glsl */ `
          varying vec3 vWorld;
          uniform vec3 uCyan;
          uniform vec3 uMagenta;
          uniform vec2 uCenter;
          #include <common>
          #include <fog_pars_fragment>
          void main() {
            vec2 p = vWorld.xz;
            float dist = length(p - uCenter);
            float hole = smoothstep(5.1, 6.5, dist);
            float fade = 1.0 - smoothstep(8.5, 22.0, dist);

            vec2 g1 = abs(fract(p * 0.5) - 0.5) / fwidth(p * 0.5);
            float line = 1.0 - min(min(g1.x, g1.y), 1.0);
            vec2 g2 = abs(fract(p * 0.125) - 0.5) / fwidth(p * 0.125);
            float line2 = 1.0 - min(min(g2.x, g2.y), 1.0);

            vec3 col = uCyan * line * 0.28 + uMagenta * line2 * 0.16;
            float alpha = hole * fade * (line * 0.22 + line2 * 0.18);
            gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.18));
            #include <fog_fragment>
          }
        `,
      }),
    [],
  )

  useLayoutEffect(() => () => material.dispose(), [material])

  return (
    <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.045, 0]} material={material}>
      <planeGeometry args={[50, 50, 1, 1]} />
    </mesh>
  )
}

function dist2(x: number, y: number, z: number, p: THREE.Vector3) {
  const dx = x - p.x
  const dy = y - p.y
  const dz = z - p.z
  return dx * dx + dy * dy + dz * dz
}

function isInCameraKeepout(x: number, y: number, z: number) {
  if (dist2(x, y, z, CAMERA_HOME.position) < 4.8 * 4.8) return true
  if (dist2(x, y, z, CAMERA_HOME.introFrom) < 5.6 * 5.6) return true
  const cam = CAMERA_HOME.position
  const target = CAMERA_HOME.target
  const vx = target.x - cam.x
  const vy = target.y - cam.y
  const vz = target.z - cam.z
  const len2 = vx * vx + vy * vy + vz * vz
  const t = ((x - cam.x) * vx + (y - cam.y) * vy + (z - cam.z) * vz) / len2
  if (t > 0 && t < 0.58) {
    const cx = cam.x + vx * t
    const cy = cam.y + vy * t
    const cz = cam.z + vz * t
    const rx = x - cx
    const ry = y - cy
    const rz = z - cz
    if (rx * rx + ry * ry + rz * rz < 2.5 * 2.5) return true
  }
  return false
}

function placeMote(out: { x: number; y: number; z: number }) {
  for (let n = 0; n < 16; n++) {
    const angle = Math.random() * Math.PI * 2
    const radius = 7.5 + Math.random() * 20
    out.x = Math.cos(angle) * radius + ROOM_CENTER.x
    out.y = 0.25 + Math.random() * 9
    out.z = Math.sin(angle) * radius + ROOM_CENTER.y
    if (!isInCameraKeepout(out.x, out.y, out.z)) return
  }
  out.x = ROOM_CENTER.x - 10
  out.y = 2
  out.z = ROOM_CENTER.y - 10
}

function Motes() {
  const geom = useMemo(() => {
    const count = 260
    const positions = new Float32Array(count * 3)
    const colors = new Float32Array(count * 3)
    const seeds = new Float32Array(count)
    const slot = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < count; i++) {
      placeMote(slot)
      positions[i * 3] = slot.x
      positions[i * 3 + 1] = slot.y
      positions[i * 3 + 2] = slot.z
      seeds[i] = Math.random() * Math.PI * 2
      const pick = Math.random()
      ;(pick > 0.66 ? CYAN : pick > 0.33 ? MAGENTA : PURPLE).toArray(colors, i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3))
    g.setAttribute('seed', new THREE.BufferAttribute(seeds, 1))
    return g
  }, [])

  useFrame(({ clock }) => {
    const attr = geom.getAttribute('position') as THREE.BufferAttribute
    const seed = geom.getAttribute('seed') as THREE.BufferAttribute
    const t = clock.elapsedTime
    const slot = { x: 0, y: 0, z: 0 }
    for (let i = 0; i < attr.count; i++) {
      const s = seed.getX(i)
      let y = attr.getY(i) + Math.sin(t * 0.35 + s) * 0.0018
      if (y > 9.5) y = 0.3
      const x = attr.getX(i)
      const z = attr.getZ(i)
      if (isInCameraKeepout(x, y, z)) {
        placeMote(slot)
        attr.setXYZ(i, slot.x, slot.y, slot.z)
      } else {
        attr.setY(i, y)
      }
    }
    attr.needsUpdate = true
  })

  useLayoutEffect(() => () => geom.dispose(), [geom])

  return (
    <points geometry={geom} frustumCulled={false}>
      <pointsMaterial
        size={0.055}
        vertexColors
        transparent
        opacity={0.5}
        depthWrite={false}
        toneMapped={false}
        sizeAttenuation
      />
    </points>
  )
}

export function CyberVoid() {
  return (
    <group>
      <color attach="background" args={[VOID]} />
      <fog attach="fog" args={[VOID, 42, 110]} />
      <SkyDome />
      <Stars />
      <GridFloor />
      <Motes />
      <pointLight position={[8, 4, 6]} intensity={0.85} distance={18} color="#ff2bd6" />
      <pointLight position={[-6, 3.5, 4]} intensity={0.7} distance={16} color="#00e5ff" />
    </group>
  )
}
