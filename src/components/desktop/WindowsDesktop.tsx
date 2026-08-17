import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { DESKTOP_APPS, DESKTOP_PROFILE, type DesktopAppId } from '@/config/desktop'
import { translations, type Locale } from '@/i18n/translations'
import { consumeOrbitGesture } from '@/state/cameraGesture'
import { toggleNightRadio, useNightRadio } from '@/state/nightRadio'
import { AppIcon } from './AppIcon'
import { TerminalApp } from './apps/TerminalApp'
import './desktop.css'

type WinState = {
  id: DesktopAppId
  x: number
  y: number
  z: number
  w: number
  h: number
  minimized: boolean
  maximized: boolean
}

const DEFAULTS: Record<DesktopAppId, { x: number; y: number; w: number; h: number }> = {
  cv: { x: 360, y: 36, w: 720, h: 560 },
  mail: { x: 420, y: 70, w: 560, h: 420 },
  terminal: { x: 280, y: 80, w: 760, h: 430 },
  projects: { x: 390, y: 90, w: 640, h: 360 },
  about: { x: 380, y: 48, w: 620, h: 460 },
  bin: { x: 500, y: 160, w: 420, h: 240 },
}

export function WindowsDesktop({
  locale,
  interactive,
  onShutdown,
  compact = false,
}: {
  locale: Locale
  interactive: boolean
  onShutdown: () => void
  compact?: boolean
}) {
  const t = translations[locale].desktop
  const radio = useNightRadio()
  const [windows, setWindows] = useState<WinState[]>([])
  const [focus, setFocus] = useState<DesktopAppId | null>(null)
  const [startOpen, setStartOpen] = useState(false)
  const [selected, setSelected] = useState<DesktopAppId | null>(null)
  const zRef = useRef(10)
  const rootRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: DesktopAppId; ox: number; oy: number } | null>(null)

  const toLocal = (clientX: number, clientY: number) => {
    const el = rootRef.current
    if (!el) return { x: 0, y: 0 }
    const r = el.getBoundingClientRect()
    return {
      x: ((clientX - r.left) / Math.max(r.width, 1)) * 1600,
      y: ((clientY - r.top) / Math.max(r.height, 1)) * 732,
    }
  }

  const clock = useClock(locale)

  const openApp = (id: DesktopAppId) => {
    setStartOpen(false)
    setSelected(id)
    setWindows((prev) => {
      const existing = prev.find((w) => w.id === id)
      zRef.current += 1
      if (existing) {
        return prev.map((w) =>
          w.id === id
            ? { ...w, z: zRef.current, minimized: false }
            : w,
        )
      }
      const d = DEFAULTS[id]
      return [...prev, { id, ...d, z: zRef.current, minimized: false, maximized: compact }]
    })
    setFocus(id)
  }

  const closeApp = (id: DesktopAppId) => {
    setWindows((prev) => prev.filter((w) => w.id !== id))
    setFocus((cur) => (cur === id ? null : cur))
  }

  const minimizeApp = (id: DesktopAppId) => {
    setWindows((prev) => prev.map((w) => (w.id === id ? { ...w, minimized: true } : w)))
    setFocus((cur) => (cur === id ? null : cur))
  }

  const maximizeApp = (id: DesktopAppId) => {
    setWindows((prev) =>
      prev.map((w) => (w.id === id ? { ...w, maximized: !w.maximized, minimized: false } : w)),
    )
    setFocus(id)
  }

  const raise = (id: DesktopAppId) => {
    zRef.current += 1
    setFocus(id)
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id ? { ...w, z: zRef.current, minimized: false } : w,
      ),
    )
  }

  const onTitleDown = (e: ReactPointerEvent<HTMLDivElement>, id: DesktopAppId) => {
    if (!interactive) return
    if ((e.target as HTMLElement).closest('.win-winbtns')) return
    const win = windows.find((w) => w.id === id)
    if (!win || win.maximized) return
    raise(id)
    const local = toLocal(e.clientX, e.clientY)
    drag.current = { id, ox: local.x - win.x, oy: local.y - win.y }
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onTitleMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    const { id, ox, oy } = drag.current
    const local = toLocal(e.clientX, e.clientY)
    setWindows((prev) =>
      prev.map((w) =>
        w.id === id
          ? {
              ...w,
              x: Math.min(1180, Math.max(8, local.x - ox)),
              y: Math.min(620, Math.max(8, local.y - oy)),
            }
          : w,
      ),
    )
  }

  const onTitleUp = (e: ReactPointerEvent<HTMLDivElement>) => {
    drag.current = null
    try {
      e.currentTarget.releasePointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  return (
    <div
      ref={rootRef}
      className={compact ? 'win-os is-compact' : 'win-os'}
      onPointerDown={(e) => {
        e.stopPropagation()
        if (!interactive) return
        setStartOpen(false)
        setSelected(null)
      }}
      onPointerUp={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      <aside className="win-sticky">{t.sticky}</aside>

      <div className="win-icons">
        {DESKTOP_APPS.map((app) => (
          <button
            key={app.id}
            type="button"
            className="win-icon"
            data-selected={selected === app.id}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => {
              if (!interactive || consumeOrbitGesture()) return
              setSelected(app.id)
              openApp(app.id)
            }}
          >
            <span className="win-icon-glyph">
              <AppIcon name={app.icon} />
            </span>
            <span>{t.icons[app.id]}</span>
          </button>
        ))}
      </div>

      {windows.map((win) => (
        <article
          key={win.id}
          className="win-window"
          data-maximized={win.maximized}
          style={
            win.minimized
              ? { display: 'none' }
              : win.maximized
                ? compact
                  ? { inset: '0 0 var(--win-bar) 0', width: 'auto', height: 'auto', zIndex: win.z, borderRadius: 0 }
                  : { left: 0, top: 0, width: 1600, height: 684, zIndex: win.z, borderRadius: 0 }
                : { left: win.x, top: win.y, width: win.w, height: win.h, zIndex: win.z }
          }
          onPointerDown={(e) => {
            e.stopPropagation()
            raise(win.id)
          }}
        >
          <div
            className="win-titlebar"
            onPointerDown={(e) => onTitleDown(e, win.id)}
            onPointerMove={onTitleMove}
            onPointerUp={onTitleUp}
          >
            <strong>{t.windows[win.id]}</strong>
            <div
              className="win-winbtns"
              onPointerDown={(e) => e.stopPropagation()}
              onPointerUp={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                aria-label="Minimize"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  minimizeApp(win.id)
                }}
              >
                –
              </button>
              <button
                type="button"
                aria-label="Maximize"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  maximizeApp(win.id)
                }}
              >
                {win.maximized ? '❐' : '□'}
              </button>
              <button
                type="button"
                className="win-x"
                aria-label="Close"
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation()
                  closeApp(win.id)
                }}
              >
                ×
              </button>
            </div>
          </div>
          <div className="win-body">
            <AppBody
              id={win.id}
              locale={locale}
              onOpen={openApp}
              onShutdown={onShutdown}
              onExit={() => closeApp(win.id)}
            />
          </div>
        </article>
      ))}

      {startOpen && (
        <div className="win-start" onPointerDown={(e) => e.stopPropagation()}>
          <h4>{t.pinned}</h4>
          <div className="win-start-grid">
            {DESKTOP_APPS.map((app) => (
              <button key={app.id} type="button" className="win-start-app" onClick={() => openApp(app.id)}>
                <AppIcon name={app.icon} />
                {t.icons[app.id]}
              </button>
            ))}
          </div>
          <div className="win-start-foot">
            <div className="win-user">
              <span className="win-avatar">{t.user.slice(0, 1)}</span>
              {t.user}
            </div>
            <button type="button" className="win-power" onClick={onShutdown}>
              {t.shutdown}
            </button>
          </div>
        </div>
      )}

      <nav className="win-taskbar" onPointerDown={(e) => e.stopPropagation()}>
        <div className="win-tb-center">
          <button
            type="button"
            className="win-tb-btn"
            data-open={startOpen}
            aria-label={t.start}
            onClick={() => setStartOpen((v) => !v)}
          >
            <AppIcon name="start" />
          </button>
          <div className="win-search">
            <AppIcon name="search" />
            {t.search}
          </div>
          {windows.map((win) => (
            <button
              key={win.id}
              type="button"
              className="win-tb-btn"
              data-active={focus === win.id && !win.minimized}
              aria-label={t.windows[win.id]}
              onClick={() => {
                if (win.minimized || focus !== win.id) raise(win.id)
                else minimizeApp(win.id)
              }}
            >
              <AppIcon name={DESKTOP_APPS.find((a) => a.id === win.id)?.icon ?? 'folder'} />
            </button>
          ))}
        </div>
        <div className="win-tray">
          <span title={t.trayWifi}>Wi-Fi</span>
          <button
            type="button"
            className="win-tray-sound"
            title={t.traySound}
            aria-pressed={radio.playing}
            onClick={(e) => {
              e.stopPropagation()
              toggleNightRadio()
            }}
          >
            {radio.playing ? '♪' : '♫'}
          </button>
          <div className="win-clock">
            {clock.time}
            <small>{clock.date}</small>
          </div>
        </div>
      </nav>
    </div>
  )
}

function AppBody({
  id,
  locale,
  onOpen,
  onShutdown,
  onExit,
}: {
  id: DesktopAppId
  locale: Locale
  onOpen: (id: DesktopAppId) => void
  onShutdown: () => void
  onExit: () => void
}) {
  const t = translations[locale].desktop

  if (id === 'terminal') {
    return <TerminalApp locale={locale} onOpen={onOpen} onShutdown={onShutdown} onExit={onExit} />
  }

  if (id === 'cv') {
    const cv = t.cv
    return (
      <div className="win-cv">
        <div className="win-cv-kicker">{cv.kicker}</div>
        <h2>{cv.title}</h2>
        <p className="role">{cv.role}</p>
        <p>{cv.summary}</p>
        <h3>{cv.experience}</h3>
        {cv.jobs.map((job) => (
          <div className="win-job" key={job.role}>
            <div>
              <strong>{job.role}</strong>
              <div>{job.place}</div>
            </div>
            <span>{job.years}</span>
          </div>
        ))}
        <h3>{cv.stack}</h3>
        <div className="win-tags">
          {cv.tags.map((tag) => (
            <span key={tag}>{tag}</span>
          ))}
        </div>
        <a href={DESKTOP_PROFILE.portfolio[locale]} target="_blank" rel="noreferrer">
          {cv.open}
        </a>
      </div>
    )
  }

  if (id === 'mail') {
    return <MailApp locale={locale} />
  }

  if (id === 'projects') {
    const p = t.projects
    return (
      <div className="win-projects">
        {p.items.map((item) => (
          <div className="win-project" key={item.name}>
            <div>
              <h3>{item.name}</h3>
              <p>{item.blurb}</p>
            </div>
            <a href={DESKTOP_PROFILE.portfolio[locale]} target="_blank" rel="noreferrer">
              {p.open}
            </a>
          </div>
        ))}
      </div>
    )
  }

  if (id === 'about') {
    return <NotepadApp locale={locale} />
  }

  return (
    <div className="win-bin">
      <h2>{t.bin.empty}</h2>
      <p>{t.bin.hint}</p>
    </div>
  )
}

function NotepadApp({ locale }: { locale: Locale }) {
  const about = translations[locale].desktop.about
  const [text, setText] = useState<string>(about.body)

  useEffect(() => {
    setText(about.body)
  }, [about.body])

  return (
    <div className="win-notepad">
      <div className="np-menubar" aria-hidden>
        <span>File</span>
        <span>Edit</span>
        <span>Format</span>
        <span>View</span>
        <span>Help</span>
      </div>
      <textarea
        className="np-paper"
        value={text}
        spellCheck={false}
        onChange={(e) => setText(e.target.value)}
        aria-label={about.filename}
      />
      <div className="np-status">
        <span>Ln 1, Col 1</span>
        <span>UTF-8</span>
        <span>Windows (CRLF)</span>
      </div>
    </div>
  )
}

function MailApp({ locale }: { locale: Locale }) {
  const t = translations[locale].desktop.mail
  const [to, setTo] = useState<string>(DESKTOP_PROFILE.email)
  const [subject, setSubject] = useState<string>(t.subjectValue)
  const [body, setBody] = useState<string>(t.bodyValue)

  const href = useMemo(() => {
    return `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }, [to, subject, body])

  return (
    <form
      className="win-mail"
      onSubmit={(e) => {
        e.preventDefault()
        window.location.href = href
      }}
    >
      <label className="win-field">
        {t.to}
        <input value={to} placeholder={t.toPlaceholder} onChange={(e) => setTo(e.target.value)} />
      </label>
      <label className="win-field">
        {t.subject}
        <input value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label className="win-field">
        {t.body}
        <textarea value={body} onChange={(e) => setBody(e.target.value)} />
      </label>
      <div className="win-mail-actions">
        <p>{t.hint}</p>
        <button className="win-send" type="submit">
          {t.send}
        </button>
      </div>
    </form>
  )
}

function useClock(locale: Locale) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(id)
  }, [])
  const loc = locale === 'es' ? 'es-ES' : 'en-GB'
  return {
    time: now.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' }),
    date: now.toLocaleDateString(loc, { day: '2-digit', month: '2-digit', year: 'numeric' }),
  }
}
