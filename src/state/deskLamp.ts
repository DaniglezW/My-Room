import { useSyncExternalStore } from 'react'

type Snapshot = {
  on: boolean
}

let snapshot: Snapshot = { on: true }
const listeners = new Set<() => void>()

function emit(next: Snapshot) {
  snapshot = next
  listeners.forEach((listener) => listener())
}

export function toggleDeskLamp() {
  emit({ on: !snapshot.on })
}

export function useDeskLamp() {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange)
      return () => listeners.delete(onStoreChange)
    },
    () => snapshot,
  )
}
