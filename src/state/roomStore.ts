import { createContext, useContext } from 'react'
import type { HotspotId, Locale } from '@/i18n/translations'

export type RoomState = {
  locale: Locale
  setLocale: (locale: Locale) => void
  hovered: HotspotId | null
  setHovered: (id: HotspotId | null) => void
  active: HotspotId | null
  setActive: (id: HotspotId | null) => void
  introDone: boolean
  setIntroDone: (done: boolean) => void
  entered: boolean
  setEntered: (entered: boolean) => void
  doorHovered: boolean
  setDoorHovered: (hovered: boolean) => void
  switchHovered: boolean
  setSwitchHovered: (hovered: boolean) => void
  /** Ceiling / ambient fill — off makes LEDs & lava pop. */
  mainLightsOn: boolean
  setMainLightsOn: (on: boolean) => void
  toggleMainLights: () => void
}

export const RoomContext = createContext<RoomState | null>(null)

export function useRoom() {
  const ctx = useContext(RoomContext)
  if (!ctx) throw new Error('useRoom must be used within RoomProvider')
  return ctx
}
