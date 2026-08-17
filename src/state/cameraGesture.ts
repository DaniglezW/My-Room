/** True after an orbit/pinch so the following click does not open a hotspot. */
let orbitConsumed = false

export function markOrbitGesture() {
  orbitConsumed = true
}

export function consumeOrbitGesture() {
  if (!orbitConsumed) return false
  orbitConsumed = false
  return true
}
