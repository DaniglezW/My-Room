import { useSyncExternalStore } from 'react'

export type NoteTool = 'graphite' | 'red' | 'blue' | 'pink' | 'eraser'

export const NOTE_TOOLS: { id: NoteTool; color: string }[] = [
  { id: 'graphite', color: '#2a2a2a' },
  { id: 'red', color: '#c4453c' },
  { id: 'blue', color: '#2c6cb0' },
  { id: 'pink', color: '#e85aad' },
  { id: 'eraser', color: '#f3ead8' },
]

type Snapshot = {
  tool: NoteTool
  clearSeq: number
}

let snapshot: Snapshot = { tool: 'graphite', clearSeq: 0 }
const listeners = new Set<() => void>()

function emit(next: Snapshot) {
  snapshot = next
  listeners.forEach((listener) => listener())
}

export function setNoteTool(tool: NoteTool) {
  if (snapshot.tool === tool) return
  emit({ ...snapshot, tool })
}

export function requestNoteClear() {
  emit({ ...snapshot, clearSeq: snapshot.clearSeq + 1 })
}

let suppressCanvasMiss = false

/** Ignore the pointer-up miss that happens after focusing a 3D object. */
export function suppressNextCanvasMiss() {
  suppressCanvasMiss = true
}

export function takeCanvasMissSuppression() {
  const skip = suppressCanvasMiss
  suppressCanvasMiss = false
  return skip
}

export function useNotePad() {
  return useSyncExternalStore(
    (onStoreChange) => {
      listeners.add(onStoreChange)
      return () => listeners.delete(onStoreChange)
    },
    () => snapshot,
  )
}
