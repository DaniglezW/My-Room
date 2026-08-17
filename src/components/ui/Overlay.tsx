import { useEffect } from 'react'
import { useTouchUi } from '@/hooks/useTouchUi'
import { translations, type Locale } from '@/i18n/translations'
import { NOTE_TOOLS, requestNoteClear, setNoteTool, useNotePad } from '@/state/notebookPad'
import { useRoom } from '@/state/roomStore'

export function Overlay() {
  const {
    locale,
    setLocale,
    active,
    setActive,
    hovered,
    entered,
    doorHovered,
    switchHovered,
  } = useRoom()
  const t = translations[locale]
  const touch = useTouchUi()
  const atDesk = active === 'monitors'
  const atNotebook = active === 'notebook'
  const hideChrome = atDesk || atNotebook
  const labelTitle = hideChrome
    ? null
    : active
      ? t[active].hoverTitle
      : doorHovered
        ? t.door.hoverTitle
        : switchHovered
          ? t.lights.hoverTitle
          : hovered
            ? t[hovered].hoverTitle
            : null
  const pad = useNotePad()
  const showBack = Boolean(active) && (touch || active === 'shelves') && !atNotebook

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActive(null)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [setActive])

  if (!entered) return null

  return (
    <div className="ui-layer">
      {!hideChrome && (
        <div className="top-bar">
          <div className="brand">
            <p className="brand-kicker">{t.kicker}</p>
            <h1>{t.brand}</h1>
            {!touch && <p>{t.tagline}</p>}
          </div>
          <div className="lang-toggle" role="group" aria-label="Language">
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
      )}

      {labelTitle && (
        <div className="hover-card">
          <strong>{labelTitle}</strong>
        </div>
      )}

      {!active && (
        <p className="hint room-hint">{touch ? t.hintTouch : t.hint}</p>
      )}

      {atDesk && touch && (
        <p className="hint room-hint desk-zoom-hint">{t.deskZoomHint}</p>
      )}

      {showBack && (
        <button type="button" className="focus-back" onClick={() => setActive(null)}>
          {t.close}
        </button>
      )}

      {atNotebook && (
        <div className="note-bar" role="toolbar" aria-label={t.notebook.title}>
          <span className="note-hint">{t.notebook.drawHint}</span>
          {NOTE_TOOLS.map((tool) => (
            <button
              key={tool.id}
              type="button"
              className="note-swatch"
              data-active={pad.tool === tool.id}
              data-tool={tool.id}
              style={{ background: tool.color }}
              aria-label={t.notebook[tool.id]}
              title={t.notebook[tool.id]}
              onClick={() => setNoteTool(tool.id)}
            />
          ))}
          <button type="button" className="note-clear" onClick={requestNoteClear}>
            {t.notebook.clear}
          </button>
          <button type="button" className="note-leave" onClick={() => setActive(null)}>
            {t.close}
          </button>
        </div>
      )}
    </div>
  )
}
