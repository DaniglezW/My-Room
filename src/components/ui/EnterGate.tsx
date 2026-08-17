import { useProgress } from '@react-three/drei'
import { useEffect, useState } from 'react'
import { HOTSPOT_OBJECT_NAMES, ROOM_MODEL_URL } from '@/config/roomModel'
import { useModelAvailability } from '@/hooks/useModelAvailability'
import { useTouchUi } from '@/hooks/useTouchUi'
import { translations, type Locale } from '@/i18n/translations'
import { startNightRadio, toggleNightRadio, useNightRadio } from '@/state/nightRadio'
import { useRoom } from '@/state/roomStore'

export function EnterGate() {
  const { locale, setLocale, entered, setEntered } = useRoom()
  const radio = useNightRadio()
  const { ready: modelReady, checking } = useModelAvailability()
  const { progress, active } = useProgress()
  const t = translations[locale]
  const touch = useTouchUi()

  const [sceneReady, setSceneReady] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const [gone, setGone] = useState(false)

  const pct = Math.min(100, Math.round(progress))
  const ring = sceneReady ? 360 : (pct / 100) * 360

  useEffect(() => {
    if (!modelReady) return
    if (active || pct < 100) return
    const id = window.setTimeout(() => setSceneReady(true), 700)
    return () => window.clearTimeout(id)
  }, [modelReady, active, pct])

  useEffect(() => {
    if (!modelReady || sceneReady) return
    const id = window.setTimeout(() => setSceneReady(true), 4500)
    return () => window.clearTimeout(id)
  }, [modelReady, sceneReady])

  useEffect(() => {
    if (entered) return
    setLeaving(false)
    setGone(false)
  }, [entered])

  const enter = () => {
    if (!sceneReady || leaving) return
    startNightRadio()
    setLeaving(true)
    setEntered(true)
  }

  if (gone) return null

  return (
    <div
      className={`enter-gate ${leaving ? 'is-leaving' : ''} ${touch ? 'is-touch' : ''}`}
      onTransitionEnd={(e) => {
        if (e.propertyName === 'opacity' && leaving) setGone(true)
      }}
    >
      <div className="enter-gate-scanlines" aria-hidden />
      <div className="enter-gate-grid" aria-hidden />

      <span className="enter-corner enter-corner-tl" aria-hidden />
      <span className="enter-corner enter-corner-tr" aria-hidden />
      <span className="enter-corner enter-corner-bl" aria-hidden />
      <span className="enter-corner enter-corner-br" aria-hidden />

      <header className="enter-gate-top">
        <p className="enter-kicker">{t.enterKicker}</p>
        <div className="enter-top-actions">
          <button
            type="button"
            className="enter-sound"
            data-active={radio.playing}
            onClick={() => toggleNightRadio()}
            aria-pressed={radio.playing}
            title={radio.playing ? t.enterSoundOn : t.enterSoundOff}
          >
            {radio.playing ? t.enterSoundOn : t.enterSoundOff}
          </button>
          <div className="lang-toggle enter-lang" role="group" aria-label="Language">
            {(['en', 'es'] as Locale[]).map((code) => (
              <button
                key={code}
                type="button"
                data-active={locale === code}
                onClick={() => setLocale(code)}
              >
                {code.toUpperCase()}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="enter-gate-center">
        <p className="enter-brand">{t.enterBrand}</p>
        <h1 className="enter-title">
          <span>DANIEL</span>
          <span>GONZALEZ</span>
        </h1>
        <p className="enter-sub">{t.enterSub}</p>

        {!checking && !modelReady ? (
          <section className="enter-waiting" aria-live="polite">
            <h2>{t.waitingTitle}</h2>
            <p>{t.waitingBody}</p>
            <code>{ROOM_MODEL_URL}</code>
            <ul>
              {Object.values(HOTSPOT_OBJECT_NAMES).map((name) => (
                <li key={name}>
                  <code>{name}</code>
                </li>
              ))}
            </ul>
          </section>
        ) : (
          <button
            type="button"
            className={`enter-orb ${sceneReady ? 'is-ready' : ''}`}
            style={{ ['--p' as string]: `${ring}deg` }}
            onClick={enter}
            disabled={!sceneReady}
            aria-label={sceneReady ? t.enterCta : t.enterLoading}
          >
            <span className="enter-orb-core">
              {sceneReady ? t.enterCta : `${pct}%`}
            </span>
          </button>
        )}
      </div>

      <p className="enter-status">
        {checking
          ? t.enterBoot
          : !modelReady
            ? t.waitingTitle
            : sceneReady
              ? touch
                ? t.enterReadyTouch
                : t.enterReady
              : `${t.enterLoading} ${pct}%`}
      </p>
    </div>
  )
}
