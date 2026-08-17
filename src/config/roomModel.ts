import type { HotspotId } from '@/i18n/translations'
import * as THREE from 'three'

/** Drop your Blender export here: `public/models/room.glb` */
export const ROOM_MODEL_URL = '/models/room.glb?v=52'

/**
 * Name objects (or empty parents) in Blender exactly like this.
 * Children inherit the hotspot from the nearest named ancestor.
 */
export const HOTSPOT_OBJECT_NAMES: Record<Exclude<HotspotId, 'notebook'>, string> = {
  monitors: 'Interact_Monitors',
  laptop: 'Interact_Laptop',
  shelves: 'Interact_Frames',
  posters: 'Interact_BedFrames',
}

/** Extra Blender object names that map to an existing hotspot */
export const HOTSPOT_ALIASES: Record<string, HotspotId> = {}

/**
 * Left monitor glass (iso-left, Cube.009). Three.js Y-up.
 * PlaneGeometry faces +Z; yaw aims it into the room (mostly +X).
 */
export const LEFT_MONITOR = {
  position: new THREE.Vector3(-3.5705, 2.025, 2.1129),
  yaw: Math.PI / 2 + 0.052359,
  width: 1.2094,
  height: 0.5533,
}

export const RIGHT_MONITOR = {
  position: new THREE.Vector3(-3.5647, 2.025, 0.872),
  yaw: Math.PI / 2 - 0.052359,
  width: 1.2094,
  height: 0.5533,
}

/** Desktop CSS pixels mapped onto LEFT_MONITOR via drei Html `distanceFactor`. */
export const DESKTOP_RESOLUTION = { width: 1600, height: 732 } as const

export const DESKTOP_DISTANCE_FACTOR =
  (400 * LEFT_MONITOR.width) / DESKTOP_RESOLUTION.width

export const CAMERA_HOME_FOV = 33
/** Wider pull-back lens during the enter dolly. */
export const CAMERA_INTRO_FOV = 44
/** Flatter lens when sitting in front of the left screen. */
export const CAMERA_MONITOR_FOV = 26
/** Tight look-down when writing on the desk notebook. */
export const CAMERA_NOTEBOOK_FOV = 26

/** Open notebook on the main desk (procedural, not in the GLB). */
export const NOTEBOOK = {
  // Desk top is Cube.004 Y=1.473; sits between the mug (z≈2.17) and lava (z≈3.19).
  position: new THREE.Vector3(-2.76, 1.473, 2.68),
  yaw: Math.PI / 2,
}

const CAMERA_HOME_POSITION = new THREE.Vector3(5.52, 4.68, 3.95)
const CAMERA_HOME_TARGET = new THREE.Vector3(-1.12, 1.62, -0.78)

function introFromAlongLook(scale: number, lift = 0) {
  const from = CAMERA_HOME_POSITION.clone()
    .sub(CAMERA_HOME_TARGET)
    .multiplyScalar(scale)
    .add(CAMERA_HOME_TARGET)
  from.y += lift
  return from
}

/**
 * Centered isometric framing (glTF Y-up).
 * Open corner is +X/+Z; walls on -X/-Z. Target sits between desk and bed.
 * introFrom sits farther on the same look axis so ENTER dollies in.
 */
export const CAMERA_HOME = {
  position: CAMERA_HOME_POSITION,
  target: CAMERA_HOME_TARGET,
  introFrom: introFromAlongLook(2.58, 0.65),
  introFov: CAMERA_INTRO_FOV,
  introDuration: 3.5,
  fov: CAMERA_HOME_FOV,
}

function monitorFocusFromFront(yaw: number, screen: THREE.Vector3, distance: number) {
  const normal = new THREE.Vector3(Math.sin(yaw), 0, Math.cos(yaw))
  return {
    position: screen.clone().add(normal.multiplyScalar(distance)),
    target: screen.clone(),
    fov: CAMERA_MONITOR_FOV,
  }
}

export const CAMERA_FOCUS: Record<
  HotspotId,
  { position: THREE.Vector3; target: THREE.Vector3; fov?: number }
> = {
  monitors: monitorFocusFromFront(LEFT_MONITOR.yaw, LEFT_MONITOR.position, 1.48),
  laptop: {
    position: new THREE.Vector3(0.8, 2.35, 3.0),
    target: new THREE.Vector3(-1.8, 1.35, 1.5),
  },
  shelves: {
    position: new THREE.Vector3(0.35, 3.25, 2.55),
    target: new THREE.Vector3(-3.55, 3.35, 0.25),
  },
  posters: {
    position: new THREE.Vector3(1.35, 3.2, 0.55),
    target: new THREE.Vector3(-1.7, 2.55, -2.85),
  },
  notebook: {
    position: new THREE.Vector3(-2.28, 1.90, 2.68),
    target: new THREE.Vector3(-2.76, 1.49, 2.68),
    fov: CAMERA_NOTEBOOK_FOV,
  },
}

export const CAMERA_LIMITS = {
  polarMin: 1.05,
  polarMax: 1.28,
  azimutMin: 0.82,
  azimutMax: 1.24,
  radiusMin: 7.3,
  /** Pull back far enough to read the room as an object in the void. */
  radiusMax: 28,
  /** Wider lens only when zoomed way out. */
  zoomOutFov: 40,
}

/**
 * Phone orbit: yaw from the bed wall (theta 0, looking along -Z)
 * to the desk wall (theta π/2, looking along -X). Pitch down to horizontal.
 * Stop when the camera is square to each wall — not behind it.
 */
export const CAMERA_LIMITS_TOUCH = {
  polarMin: 0.55,
  polarMax: Math.PI / 2,
  azimutMin: 0,
  azimutMax: Math.PI / 2,
  radiusMin: 9.4,
  radiusMax: 24,
  zoomOutFov: 50,
}

/**
 * Last line before the real walls (desk ≈ -3.57 X, bed ≈ -2.85 Z).
 * Loose enough to reach axis-aligned views; tight enough not to clip through.
 */
export const CAMERA_TOUCH_WALLS = {
  minX: -1.85,
  minZ: -1.15,
}

const SHELF_BOARD_RE = /^Cube[._]?01[345]([._]|$)/i

export function matchHotspotName(name: string): HotspotId | null {
  const normalized = name.trim()
  if (
    SHELF_BOARD_RE.test(normalized) ||
    /^ShelfBook_/i.test(normalized) ||
    normalized === 'Plant_Shelf' ||
    normalized.startsWith('Plant_Shelf.') ||
    normalized === 'Figurine_Eevee' ||
    normalized.startsWith('Figurine_Eevee.')
  ) {
    return 'shelves'
  }
  for (const [id, objectName] of Object.entries(HOTSPOT_OBJECT_NAMES) as [
    HotspotId,
    string,
  ][]) {
    if (normalized === objectName || normalized.startsWith(`${objectName}.`)) {
      return id
    }
  }
  for (const [objectName, id] of Object.entries(HOTSPOT_ALIASES)) {
    if (normalized === objectName || normalized.startsWith(`${objectName}.`)) {
      return id
    }
  }
  return null
}
