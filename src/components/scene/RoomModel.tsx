import { useCursor, useGLTF, useTexture } from '@react-three/drei'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { matchHotspotName, ROOM_MODEL_URL } from '@/config/roomModel'
import { translations, type HotspotId } from '@/i18n/translations'
import { toggleDeskLamp, useDeskLamp } from '@/state/deskLamp'
import { cycleLavaLamp, LAVA_PALETTE, useLavaLamp } from '@/state/lavaLamp'
import { playSip } from '@/state/sfx'
import { useRoom } from '@/state/roomStore'

const SCREEN_HERO_URL = '/images/screens/monitor-hero.jpg'

/** Seat swivel like joanramosrefusta.com — wheels/base stay put. */
const CHAIR_IDLE_SPEED = 0.2
const CHAIR_IDLE_SPAN = THREE.MathUtils.degToRad(70)
const CHAIR_SHOVE = 3.15
const CHAIR_FRICTION = 0.92
const CHAIR_STOP = 0.1
const CHAIR_VEL_MAX = 4.2

/** Mesh names that belong to the wheeled base / gas cylinder (do not rotate). */
const CHAIR_BASE_MESH_NAMES = new Set([
  '_Group9',
  '_Group8',
  '_Group7',
  '_Group6',
  '_Group4',
  '_Group3',
  '_Group2',
])

type MeshEntry = {
  mesh: THREE.Mesh
  hotspotId: HotspotId | null
}

function makeSoftSteamTexture(): THREE.CanvasTexture {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return new THREE.CanvasTexture(canvas)

  ctx.clearRect(0, 0, size, size)
  const g = ctx.createRadialGradient(size * 0.5, size * 0.55, size * 0.02, size * 0.5, size * 0.45, size * 0.48)
  g.addColorStop(0, 'rgba(255, 252, 248, 0.7)')
  g.addColorStop(0.25, 'rgba(245, 240, 232, 0.35)')
  g.addColorStop(0.55, 'rgba(235, 230, 220, 0.12)')
  g.addColorStop(1, 'rgba(255, 255, 255, 0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, size, size)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function createCoffeeSteam(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Coffee_Steam'
  const steamMap = makeSoftSteamTexture()
  for (let i = 0; i < 5; i++) {
    const geo = new THREE.PlaneGeometry(0.055, 0.07)
    const mat = new THREE.MeshBasicMaterial({
      map: steamMap,
      color: '#ffffff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.NormalBlending,
      side: THREE.DoubleSide,
    })
    const puff = new THREE.Mesh(geo, mat)
    puff.position.set((Math.random() - 0.5) * 0.015, 0.01 + i * 0.014, (Math.random() - 0.5) * 0.015)
    puff.userData.phase = Math.random() * Math.PI * 2
    puff.userData.speed = 0.32 + Math.random() * 0.22
    puff.userData.drift = 0.006 + Math.random() * 0.008
    group.add(puff)
  }
  return group
}

type LavaGlassProfile = {
  y0: number
  y1: number
  axisX: number
  axisZ: number
  /** Outer radius samples along world Y. */
  radii: Float32Array
}

type LavaBlobAnim = {
  mesh: THREE.Mesh
  baseWorld: THREE.Vector3
  baseScale: THREE.Vector3
  /** Horizontal half-extent in world units at baseScale. */
  halfXZ: number
  halfY: number
  phase: number
  speed: number
  ampY: number
  squash: number
}

type LavaAnimState = {
  glass: LavaGlassProfile
  glassMeshes: THREE.Mesh[]
  blobs: LavaBlobAnim[]
  _world: THREE.Vector3
  _local: THREE.Vector3
}

const _lavaWax = new THREE.Color()
const _lavaGlass = new THREE.Color()
const _lavaWhite = new THREE.Color('#fff4ff')

const LAVA_RADIUS_SAMPLES = 24
/** Stay inside the cavity (profile is outer glass surface). */
const LAVA_RADIUS_MARGIN = 0.7

function lavaMeshBaseName(name: string): string {
  return name.split(/[./]/)[0].toLowerCase()
}

function sampleLavaGlassProfile(glassMeshes: THREE.Mesh[]): LavaGlassProfile | null {
  const v = new THREE.Vector3()
  let y0 = Infinity
  let y1 = -Infinity
  let axisX = 0
  let axisZ = 0
  let count = 0

  for (const glass of glassMeshes) {
    const pos = glass.geometry.getAttribute('position')
    if (!pos) continue
    glass.updateWorldMatrix(true, true)
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(glass.matrixWorld)
      y0 = Math.min(y0, v.y)
      y1 = Math.max(y1, v.y)
      axisX += v.x
      axisZ += v.z
      count += 1
    }
  }
  if (count === 0 || !(y1 > y0 + 1e-4)) return null
  axisX /= count
  axisZ /= count

  const radii = new Float32Array(LAVA_RADIUS_SAMPLES)
  const filled = new Uint8Array(LAVA_RADIUS_SAMPLES)
  const span = y1 - y0
  for (const glass of glassMeshes) {
    const pos = glass.geometry.getAttribute('position')
    if (!pos) continue
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(glass.matrixWorld)
      const t = THREE.MathUtils.clamp((v.y - y0) / span, 0, 1)
      const bin = Math.min(LAVA_RADIUS_SAMPLES - 1, Math.floor(t * (LAVA_RADIUS_SAMPLES - 1)))
      const r = Math.hypot(v.x - axisX, v.z - axisZ)
      if (r > radii[bin]) radii[bin] = r
      filled[bin] = 1
    }
  }
  for (let i = 1; i < LAVA_RADIUS_SAMPLES; i++) {
    if (!filled[i]) radii[i] = radii[i - 1]
  }
  for (let i = LAVA_RADIUS_SAMPLES - 2; i >= 0; i--) {
    if (!filled[i]) radii[i] = radii[i + 1]
  }

  return { y0, y1, axisX, axisZ, radii }
}

function lavaRadiusAt(glass: LavaGlassProfile, y: number): number {
  const t = THREE.MathUtils.clamp((y - glass.y0) / Math.max(glass.y1 - glass.y0, 1e-5), 0, 1)
  const scaled = t * (glass.radii.length - 1)
  const i0 = Math.floor(scaled)
  const i1 = Math.min(glass.radii.length - 1, i0 + 1)
  const f = scaled - i0
  return THREE.MathUtils.lerp(glass.radii[i0], glass.radii[i1], f) * LAVA_RADIUS_MARGIN
}

/** Floating lava blobs — world-Y motion, scaled to tapered glass. */
function setupLavaBlobs(roomRoot: THREE.Object3D): LavaAnimState | null {
  roomRoot.updateWorldMatrix(true, true)

  const glassMeshes: THREE.Mesh[] = []
  const blobMeshes: THREE.Mesh[] = []

  roomRoot.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    const base = lavaMeshBaseName(mesh.name)
    let underLava = false
    for (let p: THREE.Object3D | null = mesh; p; p = p.parent) {
      if (lavaMeshBaseName(p.name) === 'lampara_lava') underLava = true
    }
    if (!underLava && base !== 'pcylinder1' && !base.startsWith('pcube') && base !== 'sphere') {
      return
    }
    if (
      base.startsWith('pcylinder') ||
      /glass|vidrio|liqu|wax|lava_fill/.test(base)
    ) {
      glassMeshes.push(mesh)
    } else if (base === 'sphere' || base.startsWith('pcube')) {
      blobMeshes.push(mesh)
    }
  })

  if (blobMeshes.length === 0) return null

  const glass =
    sampleLavaGlassProfile(glassMeshes) ??
    (() => {
      // Fallback from blob cluster if glass name split on export.
      const box = new THREE.Box3()
      for (const m of blobMeshes) box.expandByObject(m)
      const c = box.getCenter(new THREE.Vector3())
      const y0 = box.min.y - 0.02
      const y1 = box.max.y + 0.08
      const radii = new Float32Array(LAVA_RADIUS_SAMPLES)
      for (let i = 0; i < LAVA_RADIUS_SAMPLES; i++) {
        const t = i / (LAVA_RADIUS_SAMPLES - 1)
        radii[i] = THREE.MathUtils.lerp(0.085, 0.032, t * t)
      }
      return { y0, y1, axisX: c.x, axisZ: c.z, radii }
    })()

  const animBlobs: LavaBlobAnim[] = blobMeshes.map((mesh, i) => {
    const baseScale = mesh.scale.clone()
    const baseWorld = new THREE.Vector3()
    mesh.getWorldPosition(baseWorld)

    const worldBox = new THREE.Box3().setFromObject(mesh)
    const halfXZ = Math.max(worldBox.max.x - worldBox.min.x, worldBox.max.z - worldBox.min.z) * 0.5

    const restR = lavaRadiusAt(glass, baseWorld.y)
    const restFit = halfXZ > 1e-6 ? Math.min(1, restR / Math.max(halfXZ, 1e-6)) : 1
    mesh.scale.copy(baseScale).multiplyScalar(restFit)

    const fittedBox = new THREE.Box3().setFromObject(mesh)
    const fittedHalfXZ =
      Math.max(fittedBox.max.x - fittedBox.min.x, fittedBox.max.z - fittedBox.min.z) * 0.5
    const fittedHalfY = (fittedBox.max.y - fittedBox.min.y) * 0.5
    mesh.getWorldPosition(baseWorld)

    return {
      mesh,
      baseWorld: baseWorld.clone(),
      baseScale: baseScale.multiplyScalar(restFit),
      halfXZ: Math.max(fittedHalfXZ, 1e-4),
      halfY: Math.max(fittedHalfY, 1e-4),
      phase: i * 2.15 + 0.35,
      speed: 0.42 + (i % 3) * 0.14,
      ampY: 1,
      squash: 0.1,
    }
  })

  for (const mesh of glassMeshes) prepareLavaTintable(mesh, 'glass')
  for (const mesh of blobMeshes) prepareLavaTintable(mesh, 'blob')

  return {
    glass,
    glassMeshes,
    blobs: animBlobs,
    _world: new THREE.Vector3(),
    _local: new THREE.Vector3(),
  }
}

function attachCoffeeSteam(roomRoot: THREE.Object3D): THREE.Group | null {
  const coffee = roomRoot.getObjectByName('Coffee_Fill')
  const mug = roomRoot.getObjectByName('tea mug') || roomRoot.getObjectByName('Taza')
  const anchor = coffee ?? mug
  if (!anchor) return null

  // Remove prior steam if hot-reloading the same graph
  const existing = roomRoot.getObjectByName('Coffee_Steam')
  if (existing) existing.parent?.remove(existing)

  const box = new THREE.Box3().setFromObject(anchor)
  const steam = createCoffeeSteam()
  roomRoot.add(steam)
  const worldPos = new THREE.Vector3(
    (box.min.x + box.max.x) * 0.5,
    box.max.y + 0.008,
    (box.min.z + box.max.z) * 0.5,
  )
  roomRoot.worldToLocal(worldPos)
  steam.position.copy(worldPos)
  return steam
}

function setupChairSeatPivot(roomRoot: THREE.Object3D): {
  pivot: THREE.Object3D
  baseYaw: number
} | null {
  const chair = roomRoot.getObjectByName('Gaming_Chair')
  if (!chair) return null

  const meshes: THREE.Mesh[] = []
  chair.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (mesh.isMesh) meshes.push(mesh)
  })
  if (meshes.length === 0) return null

  chair.updateWorldMatrix(true, true)

  const chairBox = new THREE.Box3()
  for (const mesh of meshes) chairBox.expandByObject(mesh)
  const chairCenter = chairBox.getCenter(new THREE.Vector3())
  // Swivel axis through the seat column (Y-up in glTF / three.js).
  const pivotWorld = new THREE.Vector3(chairCenter.x, chairBox.min.y + (chairBox.max.y - chairBox.min.y) * 0.42, chairCenter.z)

  const seatParents = new Set<THREE.Object3D>()
  const chairHeight = Math.max(chairBox.max.y - chairBox.min.y, 1e-5)
  for (const mesh of meshes) {
    const baseName = mesh.name.split('.')[0]
    if (CHAIR_BASE_MESH_NAMES.has(mesh.name) || CHAIR_BASE_MESH_NAMES.has(baseName)) {
      continue
    }
    // Fallback if names change on re-export: keep the lowest ~32% as base.
    const meshCenter = new THREE.Box3().setFromObject(mesh).getCenter(new THREE.Vector3())
    const relativeY = (meshCenter.y - chairBox.min.y) / chairHeight
    if (relativeY < 0.32) continue

    const parent = mesh.parent
    if (parent && parent !== chair) seatParents.add(parent)
    else seatParents.add(mesh)
  }

  if (seatParents.size === 0) return null

  const pivot = new THREE.Object3D()
  pivot.name = 'Chair_Seat_Pivot'
  chair.add(pivot)
  chair.worldToLocal(pivotWorld)
  pivot.position.copy(pivotWorld)

  for (const node of seatParents) {
    pivot.attach(node)
  }

  return { pivot, baseYaw: pivot.rotation.y }
}

function resolveHotspotId(object: THREE.Object3D): HotspotId | null {
  let current: THREE.Object3D | null = object
  while (current) {
    const byName = matchHotspotName(current.name)
    if (byName) return byName
    if (current.userData.hotspotId) return current.userData.hotspotId as HotspotId
    current = current.parent
  }
  return null
}

function applyScreenTexture(mat: THREE.MeshStandardMaterial, map: THREE.Texture) {
  mat.color.set('#ffffff')
  mat.map = map
  mat.emissiveMap = map
  mat.emissive.set('#ffffff')
  mat.emissiveIntensity = 0.85
  mat.metalness = 0
  mat.roughness = 0.35
  mat.envMapIntensity = 0.05
  mat.userData.baseEmissiveIntensity = 0.85
  mat.needsUpdate = true
}

function isMugObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    const n = current.name.toLowerCase()
    if (n.includes('taza') || n.includes('tea mug') || n.includes('coffee_fill') || n.includes('coffee_steam')) {
      return true
    }
    current = current.parent
  }
  return false
}

function isChairObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    if (/gaming_chair/i.test(current.name) || /chair_seat_pivot/i.test(current.name)) return true
    current = current.parent
  }
  return false
}

function isDeskLampObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    if (/lampara_escritorio/i.test(current.name)) return true
    current = current.parent
  }
  return false
}

function isLavaLampObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    if (/lampara_lava/i.test(current.name)) return true
    current = current.parent
  }
  return false
}

function isPlantObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    const n = current.name.toLowerCase()
    if (n.includes('plant_shelf') || n.includes('plant_house')) return true
    current = current.parent
  }
  return false
}

function isDoorObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    const n = current.name.toLowerCase()
    if (
      n === 'cube.005' ||
      n === 'cube005' ||
      n.startsWith('cube.005') ||
      n.includes('door_knob')
    ) {
      return true
    }
    current = current.parent
  }
  return false
}

function findDoorMesh(roomRoot: THREE.Object3D): THREE.Object3D | null {
  let found: THREE.Object3D | null = null
  roomRoot.traverse((obj) => {
    const n = obj.name.toLowerCase()
    if (n === 'cube.005' || n === 'cube005' || n.startsWith('cube.005')) {
      found = obj
    }
  })
  return found
}

function createDoorKnob(): THREE.Group {
  const group = new THREE.Group()
  group.name = 'Door_Knob'

  const plateMat = new THREE.MeshStandardMaterial({
    color: '#2a2c32',
    metalness: 0.72,
    roughness: 0.38,
    envMapIntensity: 0.55,
  })
  const brassMat = new THREE.MeshStandardMaterial({
    color: '#c4a15a',
    metalness: 0.88,
    roughness: 0.28,
    envMapIntensity: 0.7,
  })
  const darkBrass = new THREE.MeshStandardMaterial({
    color: '#8a6d38',
    metalness: 0.82,
    roughness: 0.4,
    envMapIntensity: 0.55,
  })

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.155, 0.01), plateMat)
  plate.name = 'Door_Knob_Plate'
  plate.castShadow = true
  group.add(plate)

  const keyhole = new THREE.Mesh(new THREE.CircleGeometry(0.006, 12), darkBrass)
  keyhole.position.set(0, -0.048, 0.006)
  group.add(keyhole)

  const rose = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.012, 20), darkBrass)
  rose.rotation.x = Math.PI / 2
  rose.position.z = 0.01
  rose.castShadow = true
  group.add(rose)

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.012, 0.042, 16), brassMat)
  stem.rotation.x = Math.PI / 2
  stem.position.z = 0.032
  stem.castShadow = true
  group.add(stem)

  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.028, 24, 18), brassMat)
  knob.name = 'Door_Knob_Ball'
  knob.scale.set(1, 1, 0.82)
  knob.position.z = 0.062
  knob.castShadow = true
  group.add(knob)

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.0035, 10, 20), darkBrass)
  ring.position.z = 0.048
  group.add(ring)

  group.scale.setScalar(1.75)
  return group
}

function attachDoorKnob(roomRoot: THREE.Object3D): THREE.Group | null {
  const door = findDoorMesh(roomRoot)
  if (!door) return null

  const existing = door.getObjectByName('Door_Knob')
  if (existing) existing.parent?.remove(existing)

  door.updateWorldMatrix(true, true)
  const box = new THREE.Box3().setFromObject(door)
  const size = box.getSize(new THREE.Vector3())

  // Room-facing face is +Z (back wall on -Z). Knob sits mid-door, toward the room center (-X).
  const worldPos = new THREE.Vector3(
    box.min.x + size.x * 0.2,
    THREE.MathUtils.clamp(1.62, box.min.y + 0.55, box.max.y - 0.55),
    box.max.z + 0.006,
  )

  const knob = createDoorKnob()
  door.add(knob)
  door.worldToLocal(worldPos)
  knob.position.copy(worldPos)

  const worldQuat = new THREE.Quaternion()
  door.getWorldQuaternion(worldQuat)
  knob.quaternion.copy(worldQuat.invert())
  return knob
}

type PlantToy = {
  meshes: { mesh: THREE.Mesh; rot: THREE.Euler; scale: THREE.Vector3 }[]
  drops: THREE.Mesh[]
  origins: THREE.Vector3[]
  potY: number
  play: number
}

function setupPlantToy(roomRoot: THREE.Object3D): PlantToy | null {
  const plant = roomRoot.getObjectByName('Plant_Shelf')
  if (!plant) return null

  const meshes: PlantToy['meshes'] = []
  plant.traverse((obj) => {
    const mesh = obj as THREE.Mesh
    if (!mesh.isMesh) return
    meshes.push({
      mesh,
      rot: mesh.rotation.clone(),
      scale: mesh.scale.clone(),
    })
  })

  const box = new THREE.Box3().setFromObject(plant)
  const cx = (box.min.x + box.max.x) * 0.5
  const cz = (box.min.z + box.max.z) * 0.5
  const topY = box.max.y + 0.05
  const potWorld = new THREE.Vector3(cx, box.min.y + (box.max.y - box.min.y) * 0.3, cz)
  roomRoot.worldToLocal(potWorld)

  const geo = new THREE.SphereGeometry(0.0055, 8, 8)
  const drops: THREE.Mesh[] = []
  const origins: THREE.Vector3[] = []
  for (let i = 0; i < 7; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: '#b8f4ff',
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    const drop = new THREE.Mesh(geo, mat)
    drop.visible = false
    drop.renderOrder = 4
    roomRoot.add(drop)
    const origin = new THREE.Vector3(
      cx + ((i % 3) - 1) * 0.016,
      topY + (i % 2) * 0.018,
      cz + ((i % 5) - 2) * 0.011,
    )
    roomRoot.worldToLocal(origin)
    drops.push(drop)
    origins.push(origin)
  }

  return { meshes, drops, origins, potY: potWorld.y, play: 0 }
}

function lavaMatName(mat: THREE.Material): string {
  return (mat.name || '').toLowerCase()
}

function restoreLavaHardware(mat: THREE.MeshStandardMaterial) {
  mat.map = null
  mat.emissiveMap = null
  mat.color.set('#8d9096')
  if (mat.emissive) mat.emissive.set('#000000')
  mat.emissiveIntensity = 0
  mat.metalness = 0.62
  mat.roughness = 0.38
  mat.transparent = false
  mat.opacity = 1
  mat.depthWrite = true
  mat.envMapIntensity = 0.45
  mat.userData.lavaKind = 'hardware'
  const physical = mat as THREE.MeshPhysicalMaterial
  if (physical.isMeshPhysicalMaterial) {
    physical.transmission = 0
    physical.thickness = 0
  }
  mat.needsUpdate = true
}

function prepareLavaTintable(mesh: THREE.Mesh, kind: 'glass' | 'blob') {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  for (const material of materials) {
    const mat = material as THREE.MeshStandardMaterial
    if (!mat?.color) continue
    const name = lavaMatName(mat)
    if (name.includes('phong3')) {
      restoreLavaHardware(mat)
      continue
    }
    const isGlassSlot = name.includes('phong1')
    const isWaxSlot = name.includes('phong2')
    if (kind === 'glass' && isWaxSlot) continue
    if (kind === 'blob' && isGlassSlot) continue
    if (kind === 'glass' && !isGlassSlot && (isWaxSlot || name.includes('phong'))) continue
    if (kind === 'blob' && !isWaxSlot && (isGlassSlot || name.includes('phong3'))) continue

    mat.map = null
    mat.emissiveMap = null
    mat.color.set('#ffffff')
    if (mat.emissive) mat.emissive.set('#000000')
    mat.metalness = kind === 'blob' ? 0.04 : 0
    mat.roughness = kind === 'blob' ? 0.32 : 0.12
    mat.emissiveIntensity = kind === 'blob' ? 1.05 : 0.55
    mat.envMapIntensity = 0.2
    mat.userData.lavaKind = kind
    if (kind === 'glass') {
      mat.transparent = true
      mat.opacity = Math.min(mat.opacity ?? 1, 0.82)
      const physical = mat as THREE.MeshPhysicalMaterial
      if (physical.isMeshPhysicalMaterial) {
        physical.transmission = Math.max(physical.transmission ?? 0, 0.35)
        physical.thickness = Math.max(physical.thickness ?? 0, 0.08)
        physical.attenuationColor?.set('#ffffff')
      }
    }
    mat.needsUpdate = true
  }
}

function tintLavaMesh(mesh: THREE.Mesh, target: THREE.Color, delta: number) {
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
  const k = 1 - Math.exp(-8 * delta)
  for (const material of materials) {
    const mat = material as THREE.MeshStandardMaterial
    const kind = mat.userData?.lavaKind
    if (kind !== 'glass' && kind !== 'blob') continue
    if (mat.color) mat.color.lerp(target, k)
    if (mat.emissive) mat.emissive.lerp(target, k)
    const physical = mat as THREE.MeshPhysicalMaterial
    if (physical.isMeshPhysicalMaterial && physical.attenuationColor) {
      physical.attenuationColor.lerp(target, k)
    }
  }
}

type PosterKind = 'prophet' | 'spider' | 'hp'

type PosterEggs = {
  prophet: {
    mesh: THREE.Mesh
    play: number
    baseIntensity: number
    originalMap: THREE.Texture | null
    extraMap: THREE.Texture | null
  }
  spider: {
    mesh: THREE.Mesh
    ghosts: THREE.Mesh[]
    play: number
    home: THREE.Vector3
    baseIntensity: number
  }
  hp: {
    mesh: THREE.Mesh
    play: number
    baseIntensity: number
    sparks: THREE.Points
    sparkSeeds: Float32Array
    sparkHome: Float32Array
  }
}

function resolvePosterKind(object: THREE.Object3D): PosterKind | null {
  let current: THREE.Object3D | null = object
  while (current) {
    const n = current.name.toLowerCase()
    if (n.includes('hp2') || n.includes('prophet')) return 'prophet'
    if (n.includes('spiderman') || n.includes('spider')) return 'spider'
    if (n.includes('hp1')) return 'hp'
    current = current.parent
  }
  return null
}

function makeProphetTexture(copy: { prophetKicker: string; prophetHeadline: string; prophetSub: string }) {
  const w = 768
  const h = 1100
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Prophet canvas unavailable')

  ctx.fillStyle = '#f3e6c8'
  ctx.fillRect(0, 0, w, h)
  ctx.fillStyle = '#111'
  ctx.fillRect(0, 0, w, 28)
  ctx.fillRect(0, h - 28, w, 28)

  ctx.textAlign = 'center'
  ctx.fillStyle = '#111'
  ctx.font = '800 62px "Times New Roman", Georgia, serif'
  ctx.fillText('THE DAILY PROPHET', w / 2, 118)
  ctx.fillRect(48, 142, w - 96, 6)

  ctx.fillStyle = '#b42318'
  ctx.fillRect(40, 172, w - 80, 64)
  ctx.fillStyle = '#f7ecd8'
  ctx.font = '800 36px Georgia, serif'
  ctx.fillText(copy.prophetKicker, w / 2, 216)

  ctx.fillStyle = '#111'
  ctx.font = '800 72px Georgia, "Times New Roman", serif'
  const lines = copy.prophetHeadline.split('\n')
  lines.forEach((line, i) => {
    ctx.fillText(line, w / 2, 340 + i * 88)
  })

  ctx.font = 'italic 28px Georgia, serif'
  ctx.fillStyle = '#3a2a20'
  const subY = 340 + lines.length * 88 + 48
  const words = copy.prophetSub.split(' ')
  let row = ''
  let rowI = 0
  for (const word of words) {
    const next = row ? `${row} ${word}` : word
    if (ctx.measureText(next).width > w - 100) {
      ctx.fillText(row, w / 2, subY + rowI * 36)
      row = word
      rowI += 1
    } else {
      row = next
    }
  }
  if (row) ctx.fillText(row, w / 2, subY + rowI * 36)

  ctx.strokeStyle = '#111'
  ctx.lineWidth = 8
  ctx.strokeRect(22, 22, w - 44, h - 44)

  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.flipY = false
  texture.needsUpdate = true
  return texture
}

function setupPosterEggs(roomRoot: THREE.Object3D): PosterEggs | null {
  const prophetMesh = roomRoot.getObjectByName('Canvas_HP2') as THREE.Mesh | null
  const spiderMesh = roomRoot.getObjectByName('Canvas_Spiderman') as THREE.Mesh | null
  const hpMesh = roomRoot.getObjectByName('Canvas_HP1') as THREE.Mesh | null
  if (!prophetMesh || !spiderMesh || !hpMesh) return null

  const prophetMat = prophetMesh.material as THREE.MeshStandardMaterial
  const spiderMat = spiderMesh.material as THREE.MeshStandardMaterial
  const spiderMap = spiderMat.map
  const ghosts: THREE.Mesh[] = []
  if (spiderMap && spiderMesh.parent) {
    for (const color of ['#ff2a4a', '#00e6ff'] as const) {
      const ghostName = `SpiderGhost_${color}`
      let ghost = spiderMesh.parent.getObjectByName(ghostName) as THREE.Mesh | undefined
      if (!ghost) {
        ghost = new THREE.Mesh(
          spiderMesh.geometry,
          new THREE.MeshBasicMaterial({
            map: spiderMap,
            color,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            toneMapped: false,
          }),
        )
        ghost.name = ghostName
        ghost.renderOrder = 4
        ghost.visible = false
        spiderMesh.parent.add(ghost)
      }
      ghosts.push(ghost)
    }
  }

  const sparkCount = 30
  const sparkHome = new Float32Array(sparkCount * 3)
  const sparkSeeds = new Float32Array(sparkCount)
  for (let i = 0; i < sparkCount; i++) {
    sparkHome[i * 3] = (Math.random() - 0.5) * 0.72
    sparkHome[i * 3 + 1] = (Math.random() - 0.5) * 1.05
    sparkHome[i * 3 + 2] = 0.04
    sparkSeeds[i] = Math.random()
  }
  let sparks = hpMesh.getObjectByName('HpSparks') as THREE.Points | undefined
  if (!sparks) {
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(sparkHome.slice(), 3))
    sparks = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffe08a,
        size: 0.045,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        sizeAttenuation: true,
      }),
    )
    sparks.name = 'HpSparks'
    sparks.visible = false
    hpMesh.add(sparks)
  }

  return {
    prophet: {
      mesh: prophetMesh,
      play: 0,
      baseIntensity: prophetMat.emissiveIntensity ?? 0.16,
      originalMap: prophetMat.map,
      extraMap: null,
    },
    spider: {
      mesh: spiderMesh,
      ghosts,
      play: 0,
      home: spiderMesh.position.clone(),
      baseIntensity: spiderMat.emissiveIntensity ?? 0.16,
    },
    hp: {
      mesh: hpMesh,
      play: 0,
      baseIntensity: (hpMesh.material as THREE.MeshStandardMaterial).emissiveIntensity ?? 0.16,
      sparks,
      sparkSeeds,
      sparkHome,
    },
  }
}

function isLightSwitchObject(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object
  while (current) {
    if (/^interruptor/i.test(current.name.split(/[./]/)[0])) return true
    current = current.parent
  }
  return false
}

function setupLightSwitch(roomRoot: THREE.Object3D): {
  lever: THREE.Object3D
  onX: number
  offX: number
} | null {
  const lever =
    roomRoot.getObjectByName('Interruptor_Palanca') ||
    roomRoot.getObjectByName('Interruptor_Palanca_0')
  if (!lever) return null

  const onX = lever.rotation.x
  const tilt = Math.abs(onX) > 0.05 ? Math.abs(onX) : THREE.MathUtils.degToRad(28)
  const offX = onX <= 0 ? tilt : -tilt

  roomRoot.traverse((obj) => {
    if (isLightSwitchObject(obj)) obj.userData.isLightSwitch = true
  })

  return { lever, onX, offX }
}

export function RoomModel() {
  const { scene } = useGLTF(ROOM_MODEL_URL)
  const [heroMap] = useTexture([SCREEN_HERO_URL])
  const {
    hovered,
    setHovered,
    active,
    setActive,
    mainLightsOn,
    toggleMainLights,
    introDone,
    locale,
    setEntered,
    setIntroDone,
    setDoorHovered,
  } = useRoom()
  const lavaLamp = useLavaLamp()
  const deskLamp = useDeskLamp()
  const [switchHovered, setSwitchHovered] = useState(false)
  const [toyHovered, setToyHovered] = useState(false)
  const boost = useRef(0)
  const meshes = useRef<MeshEntry[]>([])
  const chairSeat = useRef<{ pivot: THREE.Object3D; baseYaw: number } | null>(null)
  const coffeeSteam = useRef<THREE.Group | null>(null)
  const lavaBlobs = useRef<LavaAnimState | null>(null)
  const lavaClock = useRef(0)
  const lavaTint = useRef(new THREE.Color(LAVA_PALETTE[0]))
  const plantToy = useRef<PlantToy | null>(null)
  const posterEggs = useRef<PosterEggs | null>(null)
  const lightSwitch = useRef<{ lever: THREE.Object3D; onX: number; offX: number } | null>(null)
  const deskBulbs = useRef<THREE.MeshStandardMaterial[]>([])
  const chairMotion = useRef({
    ready: false,
    yaw: 0,
    vel: CHAIR_IDLE_SPEED,
    rest: 0,
    dir: 1,
    coasting: false,
  })
  const coffeeBurst = useRef(0)

  const root = useMemo(() => scene.clone(true), [scene])

  useLayoutEffect(() => {
    heroMap.colorSpace = THREE.SRGBColorSpace
    heroMap.anisotropy = 8
    // Match glTF UV convention on exported meshes
    heroMap.flipY = false
    heroMap.needsUpdate = true

    const entries: MeshEntry[] = []
    deskBulbs.current = []

    root.traverse((obj) => {
      const id = matchHotspotName(obj.name)
      if (id) obj.userData.hotspotId = id
    })

    chairSeat.current = setupChairSeatPivot(root)
    chairMotion.current = {
      ready: false,
      yaw: 0,
      vel: CHAIR_IDLE_SPEED,
      rest: 0,
      dir: 1,
      coasting: false,
    }
    coffeeSteam.current = attachCoffeeSteam(root)
    plantToy.current = setupPlantToy(root)
    lightSwitch.current = setupLightSwitch(root)

    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh
      if (!mesh.isMesh) return

      // Room shell self-shadowing causes the wavy black banding on walls/floor.
      const isRoomShell = mesh.name === 'Cube' || mesh.name === 'Cube_1' || mesh.name === 'Cube_0'
      mesh.castShadow = !isRoomShell
      mesh.receiveShadow = true

      if (mesh.geometry) {
        mesh.geometry.computeVertexNormals()
      }

      const hotspotId = resolveHotspotId(mesh)
      const meshName = mesh.name.toLowerCase()
      let underLaptop = false
      for (let p: THREE.Object3D | null = mesh; p; p = p.parent) {
        if (/interact_laptop/i.test(p.name)) underLaptop = true
      }

      // Left GLB glass fallback (iso-left Cube.009). Right screen is the overlay.
      const isLeftMonitor = meshName.includes('009')
      const screenMap = isLeftMonitor ? heroMap : null

      let underLavaLamp = false
      let underDeskLamp = false
      for (let p: THREE.Object3D | null = mesh; p; p = p.parent) {
        if (/lampara_lava/i.test(p.name)) underLavaLamp = true
        if (/lampara_escritorio/i.test(p.name)) underDeskLamp = true
      }

      const sourceMaterials = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const preparedMaterials = sourceMaterials.map((material) => {
        const mat = material as THREE.MeshStandardMaterial
        if (!mat?.isMeshStandardMaterial) return material

        const prepared = mat.clone()
        prepared.userData.prepared = true
        const name = (material.name || '').toLowerCase()

        const isScreen =
          name.includes('monitor_screen') ||
          (name.includes('laptop_screen') && underLaptop)
        const isMonitorPortfolio =
          name.includes('monitor_screen_hero') ||
          name.includes('monitor_screen_projects') ||
          (Boolean(screenMap) && isScreen && !name.includes('laptop'))
        const isBrokenLaptopGlow = underLaptop && (name.includes('material.005') || name.includes('laptop_body'))
        const isLaptopBody = underLaptop && !name.includes('laptop_screen')
        // Keep gaming-chair template materials (lambert112SG / Gaming_Chair hierarchy).
        let underGamingChair = false
        for (let p: THREE.Object3D | null = mesh; p; p = p.parent) {
          if (/gaming_chair/i.test(p.name) || /chair_seat_pivot/i.test(p.name)) {
            underGamingChair = true
            break
          }
        }
        const isChairMesh =
          !underGamingChair &&
          !name.includes('lambert112') &&
          (name.includes('chair_allblack') ||
            (meshName.includes('chair') && !meshName.includes('pillow')))
        const isBezel = name.includes('monitor_bezel')
        // Keep lava lamp template mats (phong1/2/3 + textures) as exported — no recolor.
        const isLavaTemplate =
          underLavaLamp ||
          name.includes('phong1') ||
          name.includes('phong2') ||
          name.includes('phong3')
        const isCoffee = name.includes('coffee') || meshName.includes('coffee_fill')
        const isDeskLampBulb = underDeskLamp && name.includes('mat.003')
        const isShelfLed = name.includes('led_shelf') || name.includes('led_desk')
        const isKeyboardLed = name.includes('keyboard_led')
        const isKeyboardKeys = name.includes('keyboard_keycaps')
        const isKeyboardCase = name.includes('keyboard_case')
        const isWallGray = name.includes('wall_gray')
        const isWallWhite = name.includes('wall_white') || name.includes('ceiling_soft')
        const isMattress = name.includes('bedding_mattress') || meshName.includes('cube.002')
        const isPillow =
          name.includes('bedding_pillow') || meshName.includes('pillow')
        const isBlanket = name.includes('bedding_blanket')
        const isBedCover =
          (meshName.includes('plane.001') || meshName.includes('plane.002')) &&
          !meshName.includes('pillow')
        const isPoster =
          name.includes('mat_poster') || meshName.includes('canvas_')
        const isPictureFrame =
          name.includes('frame_wood') || meshName.startsWith('frame_')
        const isPlant =
          name.includes('plant_house') || meshName.includes('plant_shelf')
        const isMouseLed = name.includes('mouse_razer_green')
        const isRug =
          name.includes('alfombra') || meshName.includes('alfombra')

        if (isChairMesh || isLaptopBody || isBrokenLaptopGlow) {
          prepared.color.set('#0a0a0c')
          prepared.metalness = 0.05
          prepared.roughness = 0.75
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0
          prepared.map = null
          prepared.normalMap = null
          prepared.roughnessMap = null
          prepared.metalnessMap = null
          prepared.aoMap = null
          prepared.vertexColors = false
        } else if (isMouseLed) {
          prepared.color.set('#051a05')
          prepared.metalness = 0.1
          prepared.roughness = 0.35
          prepared.emissive.set('#39ff14')
          prepared.emissiveIntensity = 1.4
          prepared.envMapIntensity = 0.05
        } else if (isPlant) {
          prepared.metalness = Math.min(prepared.metalness ?? 0, 0.15)
          prepared.roughness = Math.max(prepared.roughness ?? 0.7, 0.55)
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.35
          prepared.side = THREE.DoubleSide
          prepared.alphaTest = 0.45
          prepared.transparent = false
          prepared.depthWrite = true
          if (prepared.map) prepared.color.set('#ffffff')
        } else if (isRug) {
          // Keep baked fabric maps; soft matte pile under purple LEDs.
          prepared.metalness = 0
          prepared.roughness = 0.94
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.08
          if (prepared.map) prepared.color.set('#ffffff')
          if (prepared.normalMap) {
            prepared.normalScale = new THREE.Vector2(0.55, 0.55)
          }
        } else if (isMattress || (meshName.includes('cube.002') && !name.includes('bed_frame'))) {
          prepared.color.set('#8c8a8e')
          prepared.metalness = 0
          prepared.roughness = 0.9
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.1
          if (prepared.map) prepared.map = null
        } else if (isPoster) {
          prepared.metalness = 0
          prepared.roughness = 0.88
          prepared.envMapIntensity = 0.05
          if (prepared.map) {
            prepared.color.set('#ffffff')
            prepared.emissiveMap = prepared.map
            prepared.emissive.set('#ffffff')
            prepared.emissiveIntensity = 0.16
          }
        } else if (isPictureFrame) {
          prepared.color.set('#141210')
          prepared.metalness = 0.08
          prepared.roughness = 0.55
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.15
        } else if (isPillow || (isBedCover && name.includes('pillow'))) {
          prepared.color.set('#e8e2dc')
          prepared.metalness = 0
          prepared.roughness = 0.88
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.08
          if (prepared.map) prepared.map = null
        } else if (isBlanket || isBedCover) {
          prepared.color.set('#5c4d73')
          prepared.metalness = 0
          prepared.roughness = 0.9
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.08
          if (prepared.map) prepared.map = null
        } else if (isKeyboardLed) {
          prepared.color.set('#1a0828')
          prepared.metalness = 0
          prepared.roughness = 0.45
          prepared.emissive.set('#8b2fd6')
          prepared.emissiveIntensity = 0.55
          prepared.envMapIntensity = 0.05
        } else if (isKeyboardKeys) {
          prepared.color.set('#1c1c20')
          prepared.metalness = 0.05
          prepared.roughness = 0.55
          prepared.emissive.set('#6a28b8')
          prepared.emissiveIntensity = 0.12
          prepared.envMapIntensity = 0.1
        } else if (isKeyboardCase) {
          prepared.color.set('#0a0a0c')
          prepared.metalness = 0.15
          prepared.roughness = 0.7
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.15
        } else if (isWallGray) {
          prepared.color.set('#6c6e73')
          prepared.metalness = 0
          prepared.roughness = 0.88
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.15
        } else if (isWallWhite) {
          prepared.color.set('#ececee')
          prepared.metalness = 0
          prepared.roughness = 0.84
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.12
        } else if (isBezel) {
          prepared.metalness = Math.min(prepared.metalness, 0.25)
          prepared.roughness = Math.max(prepared.roughness, 0.45)
          prepared.emissive.set('#000000')
          prepared.emissiveIntensity = 0
          prepared.envMapIntensity = 0.2
        } else if (isLavaTemplate) {
          if (name.includes('phong3')) {
            restoreLavaHardware(prepared)
            return prepared
          }
          prepared.userData.keepLavaTemplate = true
          prepared.userData.baseEmissiveIntensity = prepared.emissiveIntensity ?? 0
          if (prepared.map) {
            prepared.map.anisotropy = 8
            prepared.map.needsUpdate = true
          }
          prepared.flatShading = false
          return prepared
        } else if (isCoffee) {
          prepared.color.set('#2a1408')
          prepared.metalness = 0.05
          prepared.roughness = 0.2
          prepared.emissive.set('#1a0c04')
          prepared.emissiveIntensity = 0.08
          prepared.envMapIntensity = 0.45
          prepared.map = null
        } else if (isDeskLampBulb) {
          prepared.color.set('#3a322c')
          prepared.metalness = 0.05
          prepared.roughness = 0.45
          prepared.emissive.set('#ffbf59')
          prepared.emissiveIntensity = 2.2
          prepared.envMapIntensity = 0.08
          prepared.userData.isDeskLampBulb = true
        } else if (isShelfLed) {
          prepared.color.set('#12061c')
          prepared.metalness = 0
          prepared.roughness = 0.35
          prepared.emissive.set('#a133ff')
          prepared.emissiveIntensity = 2.4
          prepared.envMapIntensity = 0.05
        } else if (isMonitorPortfolio && screenMap) {
          applyScreenTexture(prepared, screenMap)
        } else if (isScreen) {
          prepared.color.set('#061018')
          prepared.metalness = 0
          prepared.roughness = 0.35
          prepared.emissive.set('#2a5a82')
          prepared.emissiveIntensity = name.includes('laptop') ? 0.25 : 0.4
          prepared.envMapIntensity = 0.1
        }

        const hasRealGlow =
          prepared.emissive.getHex() !== 0 && (prepared.emissiveIntensity ?? 0) > 0.05

        prepared.userData.baseEmissiveIntensity = hasRealGlow
          ? Math.min(prepared.emissiveIntensity ?? 0, 2.5)
          : 0
        prepared.userData.baseEmissive = prepared.emissive.clone()
        prepared.userData.hoverEmissive = hasRealGlow
          ? prepared.emissive.clone()
          : new THREE.Color('#d4e8ff')

        if (!hasRealGlow) {
          prepared.emissive = new THREE.Color('#000000')
          prepared.emissiveIntensity = 0
        } else {
          prepared.emissiveIntensity = prepared.userData.baseEmissiveIntensity
        }

        if (!isPlant) {
          prepared.transparent = false
          prepared.depthWrite = true
          prepared.opacity = 1
        }
        prepared.flatShading = false

        if (prepared.normalMap && !isRug) {
          prepared.normalScale = new THREE.Vector2(0.35, 0.35)
        }
        if (prepared.map) {
          prepared.map.anisotropy = 8
          prepared.map.needsUpdate = true
        }

        if ('transmission' in prepared) {
          const t = prepared as THREE.MeshPhysicalMaterial
          t.transmission = 0
          t.thickness = 0
        }

        return prepared
      })

      mesh.material = Array.isArray(mesh.material) ? preparedMaterials : preparedMaterials[0]

      for (const material of preparedMaterials) {
        const mat = material as THREE.MeshStandardMaterial
        if (mat.userData?.isDeskLampBulb) deskBulbs.current.push(mat)
      }

      entries.push({ mesh, hotspotId })
    })

    meshes.current = entries
    posterEggs.current = setupPosterEggs(root)
    attachDoorKnob(root)
    lavaBlobs.current = setupLavaBlobs(root)
  }, [root, heroMap])

  useCursor(hovered !== null || switchHovered || toyHovered)

  useFrame(({ clock, camera }, delta) => {
    const sw = lightSwitch.current
    if (sw) {
      const targetX = mainLightsOn ? sw.onX : sw.offX
      sw.lever.rotation.x = THREE.MathUtils.damp(sw.lever.rotation.x, targetX, 14, delta)
    }

    const seat = chairSeat.current
    const chair = chairMotion.current
    if (seat) {
      if (!chair.ready) {
        chair.yaw = seat.baseYaw
        chair.rest = seat.baseYaw
        chair.vel = CHAIR_IDLE_SPEED
        chair.dir = 1
        chair.coasting = false
        chair.ready = true
      }
      const dt = Math.min(delta, 0.05)
      if (chair.coasting) {
        chair.yaw += chair.vel * dt
        chair.vel *= Math.exp(-CHAIR_FRICTION * dt)
        if (Math.abs(chair.vel) < CHAIR_STOP) {
          chair.vel = 0
          chair.coasting = false
          chair.rest = chair.yaw
          chair.dir *= -1
          chair.vel = chair.dir * CHAIR_IDLE_SPEED
        }
      } else {
        chair.vel = chair.dir * CHAIR_IDLE_SPEED
        chair.yaw += chair.vel * dt
        const offset = chair.yaw - chair.rest
        if (chair.dir > 0 && offset >= CHAIR_IDLE_SPAN) {
          chair.dir = -1
          chair.vel = -CHAIR_IDLE_SPEED
        } else if (chair.dir < 0 && offset <= 0) {
          chair.dir = 1
          chair.vel = CHAIR_IDLE_SPEED
        }
      }
      seat.pivot.rotation.y = chair.yaw
    }

    coffeeBurst.current = THREE.MathUtils.damp(coffeeBurst.current, 0, 3.2, delta)
    const steam = coffeeSteam.current
    if (steam) {
      const t = clock.elapsedTime
      const burst = coffeeBurst.current
      for (const child of steam.children) {
        const puff = child as THREE.Mesh
        const mat = puff.material as THREE.MeshBasicMaterial
        const phase = puff.userData.phase as number
        const speed = puff.userData.speed as number
        const drift = puff.userData.drift as number
        const cycle = (t * (speed + burst * 0.9) + phase) % 1
        puff.position.y = 0.01 + cycle * (0.09 + burst * 0.05)
        puff.position.x = Math.sin(t * 1.2 + phase) * drift
        puff.position.z = Math.cos(t * 0.9 + phase) * drift
        puff.scale.setScalar(0.7 + cycle * 1.1 + burst * 0.35)
        mat.opacity = Math.sin(cycle * Math.PI) * (0.35 + burst * 0.45)
        puff.quaternion.copy(camera.quaternion)
      }
    }

    const plant = plantToy.current
    if (plant && plant.play > 0) {
      plant.play += delta
      const dur = 1.35
      const u = Math.min(1, plant.play / dur)
      for (let i = 0; i < plant.drops.length; i++) {
        const localT = THREE.MathUtils.clamp((plant.play - i * 0.07) / 0.55, 0, 1)
        const drop = plant.drops[i]
        const origin = plant.origins[i]
        drop.visible = localT > 0 && localT < 1
        drop.position.set(origin.x, THREE.MathUtils.lerp(origin.y, plant.potY, localT), origin.z)
        const mat = drop.material as THREE.MeshBasicMaterial
        mat.opacity = localT > 0 ? Math.sin(localT * Math.PI) * 0.85 : 0
      }
      const fade = 1 - u
      const sway = Math.sin(plant.play * 10) * fade * 0.05
      const pulse = 1 + Math.sin(plant.play * 8) * fade * 0.04
      for (const entry of plant.meshes) {
        entry.mesh.rotation.z = entry.rot.z + sway
        entry.mesh.scale.copy(entry.scale).multiplyScalar(pulse)
      }
      if (u >= 1) {
        plant.play = 0
        for (const entry of plant.meshes) {
          entry.mesh.rotation.copy(entry.rot)
          entry.mesh.scale.copy(entry.scale)
        }
        for (const drop of plant.drops) drop.visible = false
      }
    }

    const eggs = posterEggs.current
    if (eggs) {
      if (eggs.prophet.play > 0) {
        eggs.prophet.play += delta
        const u = Math.min(1, eggs.prophet.play / 3.1)
        const prophetMat = eggs.prophet.mesh.material as THREE.MeshStandardMaterial
        if (u < 0.1) {
          prophetMat.color.set('#fff6dc')
          prophetMat.emissive.set('#fff1c4')
          prophetMat.emissiveIntensity = 2.4
        } else if (u < 0.78) {
          prophetMat.color.set('#ffffff')
          prophetMat.emissive.set('#f0d9a0')
          prophetMat.emissiveIntensity = 0.7 + Math.sin(eggs.prophet.play * 18) * 0.08
        } else {
          const t = (u - 0.78) / 0.22
          prophetMat.emissive.set('#ffffff')
          prophetMat.emissiveIntensity = THREE.MathUtils.lerp(0.7, eggs.prophet.baseIntensity, t)
        }
        if (u >= 1) {
          eggs.prophet.play = 0
          prophetMat.map = eggs.prophet.originalMap
          prophetMat.emissiveMap = eggs.prophet.originalMap
          prophetMat.color.set('#ffffff')
          prophetMat.emissive.set('#ffffff')
          prophetMat.emissiveIntensity = eggs.prophet.baseIntensity
          prophetMat.needsUpdate = true
          eggs.prophet.extraMap?.dispose()
          eggs.prophet.extraMap = null
        }
      }

      if (eggs.spider.play > 0) {
        eggs.spider.play += delta
        const u = Math.min(1, eggs.spider.play / 1.05)
        const shake = (1 - u) * 0.01
        eggs.spider.mesh.position.x = eggs.spider.home.x + Math.sin(eggs.spider.play * 48) * shake
        eggs.spider.mesh.position.y = eggs.spider.home.y + Math.cos(eggs.spider.play * 37) * shake * 0.45
        const spiderMat = eggs.spider.mesh.material as THREE.MeshStandardMaterial
        const flash = [0xff2a4a, 0x00e6ff, 0xffe600]
        spiderMat.emissive.setHex(flash[Math.floor(eggs.spider.play * 18) % 3])
        spiderMat.emissiveIntensity = eggs.spider.baseIntensity + (1 - u) * 1.15
        eggs.spider.ghosts.forEach((ghost, i) => {
          ghost.visible = true
          ghost.position.copy(eggs.spider.mesh.position)
          ghost.position.x += (i === 0 ? -1 : 1) * (0.014 + Math.sin(eggs.spider.play * 28) * 0.01)
          ghost.quaternion.copy(eggs.spider.mesh.quaternion)
          ghost.scale.copy(eggs.spider.mesh.scale)
          const gmat = ghost.material as THREE.MeshBasicMaterial
          gmat.opacity = (1 - u) * 0.5
        })
        if (u >= 1) {
          eggs.spider.play = 0
          eggs.spider.mesh.position.copy(eggs.spider.home)
          spiderMat.emissive.set('#ffffff')
          spiderMat.emissiveIntensity = eggs.spider.baseIntensity
          for (const ghost of eggs.spider.ghosts) {
            ghost.visible = false
            ;(ghost.material as THREE.MeshBasicMaterial).opacity = 0
          }
        }
      }

      if (eggs.hp.play > 0) {
        eggs.hp.play += delta
        const u = Math.min(1, eggs.hp.play / 2.15)
        const hpMat = eggs.hp.mesh.material as THREE.MeshStandardMaterial
        const fade = Math.sin(u * Math.PI)
        hpMat.emissive.set('#ffd56a')
        hpMat.emissiveIntensity = eggs.hp.baseIntensity + fade * 1.05
        if (hpMat.map) {
          hpMat.map.wrapS = THREE.RepeatWrapping
          hpMat.map.wrapT = THREE.RepeatWrapping
          hpMat.map.offset.set(Math.sin(eggs.hp.play * 6.4) * 0.028 * fade, Math.cos(eggs.hp.play * 5.1) * 0.022 * fade)
          hpMat.map.repeat.set(1.06, 1.06)
        }
        const sparkMat = eggs.hp.sparks.material as THREE.PointsMaterial
        const pos = eggs.hp.sparks.geometry.getAttribute('position')
        eggs.hp.sparks.visible = true
        sparkMat.opacity = fade * 0.95
        for (let i = 0; i < eggs.hp.sparkSeeds.length; i++) {
          const seed = eggs.hp.sparkSeeds[i]
          const rise = (eggs.hp.play * (0.35 + seed * 0.45) + seed) % 1
          pos.setXYZ(
            i,
            eggs.hp.sparkHome[i * 3] + Math.sin(eggs.hp.play * 8 + seed * 12) * 0.02,
            eggs.hp.sparkHome[i * 3 + 1] + rise * 0.55 - 0.2,
            0.04,
          )
        }
        pos.needsUpdate = true
        if (u >= 1) {
          eggs.hp.play = 0
          hpMat.emissive.set('#ffffff')
          hpMat.emissiveIntensity = eggs.hp.baseIntensity
          if (hpMat.map) {
            hpMat.map.offset.set(0, 0)
            hpMat.map.repeat.set(1, 1)
          }
          sparkMat.opacity = 0
          eggs.hp.sparks.visible = false
        }
      }
    }

    const lava = lavaBlobs.current
    if (lava) {
      if (!lavaLamp.paused) lavaClock.current += delta
      const t = lavaClock.current
      lavaTint.current.set(LAVA_PALETTE[lavaLamp.colorIndex])
      _lavaGlass.copy(lavaTint.current).multiplyScalar(lavaLamp.paused ? 0.35 : 0.62)
      _lavaWax.copy(lavaTint.current).lerp(_lavaWhite, lavaLamp.paused ? 0.08 : 0.22)
      if (lavaLamp.paused) _lavaWax.multiplyScalar(0.45)
      for (const glassMesh of lava.glassMeshes) {
        tintLavaMesh(glassMesh, _lavaGlass, delta)
      }
      const { glass, _world, _local } = lava
      for (const blob of lava.blobs) {
        const { mesh, baseWorld, baseScale, halfXZ, halfY, phase, speed, squash } = blob
        if (!mesh.parent) continue
        tintLavaMesh(mesh, _lavaWax, delta)

        const w = t * speed + phase
        const rise = Math.sin(w)
        const sway = Math.sin(w * 0.7 + 0.8)

        const span = Math.max(glass.y1 - glass.y0, 1e-5)
        const yLow = glass.y0 + Math.max(halfY * 1.15, span * 0.05)
        const yHigh = Math.max(yLow + 0.012, glass.y1 - Math.max(halfY * 1.25, span * 0.08))
        const wave = (rise + 1) * 0.5
        const targetY = THREE.MathUtils.lerp(yLow, yHigh, wave)

        const roomR = lavaRadiusAt(glass, targetY)
        const fit = Math.min(1, roomR / halfXZ)
        const tipT = THREE.MathUtils.clamp(
          (targetY - glass.y0) / Math.max(glass.y1 - glass.y0, 1e-5),
          0,
          1,
        )
        const s = fit * THREE.MathUtils.lerp(1, 0.85, tipT * tipT)

        const freeR = Math.max(0, roomR - halfXZ * s)
        const drift = Math.min(0.006, freeR * 0.4)

        _world.set(
          THREE.MathUtils.lerp(baseWorld.x, glass.axisX, 0.5) + Math.sin(w * 0.55) * drift,
          targetY,
          THREE.MathUtils.lerp(baseWorld.z, glass.axisZ, 0.5) + sway * drift,
        )
        mesh.parent.worldToLocal(_local.copy(_world))
        mesh.position.copy(_local)

        const stretch = 1 + rise * squash * 0.5
        const fat = (1 - rise * squash * 0.28) * s
        mesh.scale.set(baseScale.x * fat, baseScale.y * stretch * s, baseScale.z * fat)
      }
    }

    const highlightId = active === 'monitors' ? null : (hovered ?? active)
    const target = highlightId ? 1 : 0
    boost.current = THREE.MathUtils.damp(boost.current, target, 8, delta)
    const focusId = highlightId

    for (const entry of meshes.current) {
      if (!entry.hotspotId) continue
      const materials = Array.isArray(entry.mesh.material)
        ? entry.mesh.material
        : [entry.mesh.material]

      for (const material of materials) {
        const mat = material as THREE.MeshStandardMaterial
        if (!mat?.isMeshStandardMaterial) continue
        if (mat.userData.isDeskLampBulb) continue
        const base = mat.userData.baseEmissiveIntensity ?? 0
        const lit = focusId === entry.hotspotId ? boost.current : 0
        const baseColor = (mat.userData.baseEmissive as THREE.Color | undefined) ?? mat.emissive
        mat.emissive.copy(baseColor)
        if (base > 0.02) {
          const extra = entry.hotspotId === 'shelves' ? 1.15 : 0.55
          mat.emissiveIntensity = base + lit * extra
        } else {
          mat.emissiveIntensity = 0
        }
      }
    }

    const bulbTarget = deskLamp.on ? 2.2 : 0
    for (const mat of deskBulbs.current) {
      mat.emissiveIntensity = THREE.MathUtils.damp(mat.emissiveIntensity, bulbTarget, 8, delta)
    }
  })

  return (
    <primitive
      object={root}
      onPointerOver={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        if (!introDone) return
        if (isLightSwitchObject(e.object)) {
          setSwitchHovered(true)
          setToyHovered(false)
          setHovered(null)
          return
        }
        if (isDoorObject(e.object)) {
          setSwitchHovered(false)
          setToyHovered(true)
          setHovered(null)
          setDoorHovered(true)
          return
        }
        if (
          isDeskLampObject(e.object) ||
          isLavaLampObject(e.object) ||
          isPlantObject(e.object) ||
          isMugObject(e.object) ||
          isChairObject(e.object)
        ) {
          setSwitchHovered(false)
          setToyHovered(true)
          setHovered(null)
          setDoorHovered(false)
          return
        }
        setSwitchHovered(false)
        setToyHovered(false)
        setDoorHovered(false)
        const id = resolveHotspotId(e.object)
        if (id) setHovered(id)
      }}
      onPointerOut={(e: ThreeEvent<PointerEvent>) => {
        e.stopPropagation()
        if (isLightSwitchObject(e.object)) setSwitchHovered(false)
        setToyHovered(false)
        setDoorHovered(false)
        setHovered(null)
      }}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        e.stopPropagation()
        if (!introDone) return
        const domTarget = e.nativeEvent.target
        if (domTarget instanceof Element && domTarget.closest('.win-os, .note-bar')) return
        if (isDoorObject(e.object)) {
          setActive(null)
          setDoorHovered(false)
          setIntroDone(false)
          setEntered(false)
          return
        }
        if (isLightSwitchObject(e.object)) {
          toggleMainLights()
          return
        }
        if (isMugObject(e.object)) {
          playSip()
          coffeeBurst.current = 1
          return
        }
        if (isChairObject(e.object)) {
          const chair = chairMotion.current
          chair.coasting = true
          chair.vel = THREE.MathUtils.clamp(chair.vel + chair.dir * CHAIR_SHOVE, -CHAIR_VEL_MAX, CHAIR_VEL_MAX)
          return
        }
        if (isDeskLampObject(e.object)) {
          toggleDeskLamp()
          return
        }
        if (isLavaLampObject(e.object)) {
          cycleLavaLamp()
          return
        }
        if (isPlantObject(e.object)) {
          if (plantToy.current) plantToy.current.play = 0.0001
          return
        }
        const poster = resolvePosterKind(e.object)
        if (poster && posterEggs.current) {
          const eggs = posterEggs.current
          if (poster === 'prophet') {
            const copy = translations[locale].posters
            const extra = makeProphetTexture(copy)
            eggs.prophet.extraMap?.dispose()
            eggs.prophet.extraMap = extra
            const prophetMat = eggs.prophet.mesh.material as THREE.MeshStandardMaterial
            prophetMat.map = extra
            prophetMat.emissiveMap = extra
            prophetMat.color.set('#ffffff')
            prophetMat.needsUpdate = true
            eggs.prophet.play = 0.0001
          } else if (poster === 'spider') {
            eggs.spider.play = 0.0001
          } else {
            eggs.hp.play = 0.0001
          }
          return
        }
        const id = resolveHotspotId(e.object)
        if (active === 'monitors' || active === 'notebook') {
          if (active === 'monitors' && id === 'monitors') return
          setActive(null)
          return
        }
        if (!id || id === 'posters') return
        if (id === 'monitors') {
          setHovered(null)
          setActive('monitors')
          return
        }
        setActive(active === id ? null : id)
      }}
    />
  )
}

useGLTF.preload(ROOM_MODEL_URL)
