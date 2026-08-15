import { useSyncExternalStore } from 'react'

export const LAVA_PALETTE = ['#ff4db8', '#ff7a1a', '#3dffb0', '#7a6bff'] as const

type Snapshot = {
  colorIndex: number
  paused: boolean
}

let snapshot: Snapshot = { colorIndex: 0, paused: false }
const listeners = new Set<() => void>()

function emit(next: Snapshot) {
  snapshot = next
  listeners.forEach((listener) => listener())
}

export function cycleLavaLamp() {
  if (snapshot.paused) {
    emit({ colorIndex: (snapshot.colorIndex + 1) % LAVA_PALETTE.length, paused: false })
    return
  }
  if (snapshot.colorIndex >= LAVA_PALETTE.length - 1) {
    emit({ ...snapshot, paused: true })
    return
  }
  emit({ colorIndex: snapshot.colorIndex + 1, paused: false })
}

export function getLavaColor() {
  return LAVA_PALETTE[snapshot.colorIndex]
}

export function useLavaLamp() {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange)
      return () => listeners.delete(onStoreChange)
    },
    () => snapshot,
  )
}
