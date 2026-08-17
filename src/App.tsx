import { useMemo, useState } from 'react'
import { Experience } from '@/components/scene/Experience'
import { EnterGate } from '@/components/ui/EnterGate'
import { Overlay } from '@/components/ui/Overlay'
import type { HotspotId, Locale } from '@/i18n/translations'
import { RoomContext } from '@/state/roomStore'

export default function App() {
  const [locale, setLocale] = useState<Locale>('en')
  const [hovered, setHovered] = useState<HotspotId | null>(null)
  const [active, setActive] = useState<HotspotId | null>(null)
  const [introDone, setIntroDone] = useState(false)
  const [entered, setEntered] = useState(false)
  const [doorHovered, setDoorHovered] = useState(false)
  const [switchHovered, setSwitchHovered] = useState(false)
  const [mainLightsOn, setMainLightsOn] = useState(true)

  const value = useMemo(
    () => ({
      locale,
      setLocale,
      hovered,
      setHovered,
      active,
      setActive,
      introDone,
      setIntroDone,
      entered,
      setEntered,
      doorHovered,
      setDoorHovered,
      switchHovered,
      setSwitchHovered,
      mainLightsOn,
      setMainLightsOn,
      toggleMainLights: () => setMainLightsOn((v) => !v),
    }),
    [locale, hovered, active, introDone, entered, doorHovered, switchHovered, mainLightsOn],
  )

  return (
    <RoomContext.Provider value={value}>
      <Experience />
      <Overlay />
      <EnterGate />
    </RoomContext.Provider>
  )
}
