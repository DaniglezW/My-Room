import { useEffect } from 'react'
import { translations, type HotspotId, type Locale } from '@/i18n/translations'
import { NOTE_TOOLS, requestNoteClear, setNoteTool, useNotePad } from '@/state/notebookPad'
import { useRoom } from '@/state/roomStore'

export function Overlay() {
  const { locale, setLocale, active, setActive, hovered, entered, doorHovered } = useRoom()
  const t = translations[locale]
  const atDesk = active === 'monitors'
  const atNotebook = active === 'notebook'
  const hideChrome = atDesk || atNotebook
  const hoverCopy =
    doorHovered && !active
      ? t.door
      : hovered && !active
        ? t[hovered]
        : null
  const pad = useNotePad()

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
            <p>{t.tagline}</p>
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

      {hoverCopy && 'hoverTitle' in hoverCopy && (
        <div className="hover-card">
          <strong>{hoverCopy.hoverTitle}</strong>
          <p>{hoverCopy.hoverLine}</p>
        </div>
      )}

      {active && active !== 'monitors' && active !== 'notebook' && (
        <InfoPanel id={active} locale={locale} onClose={() => setActive(null)} />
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

function InfoPanel({
  id,
  locale,
  onClose,
}: {
  id: HotspotId
  locale: Locale
  onClose: () => void
}) {
  const t = translations[locale]
  const content = t[id]
  const linkHref = 'linkHref' in content ? content.linkHref : null
  const linkLabel = 'linkLabel' in content ? content.linkLabel : null

  return (
    <aside className="panel" role="dialog" aria-label={content.title}>
      <button className="panel-close" type="button" onClick={onClose} aria-label={t.close}>
        ×
      </button>
      <h2>{content.title}</h2>
      <p>{content.body}</p>
      {linkHref && linkLabel && (
        <a className="panel-link" href={linkHref} target="_blank" rel="noreferrer">
          {linkLabel}
        </a>
      )}
    </aside>
  )
}
