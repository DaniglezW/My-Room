import { useEffect, useRef, useState } from 'react'
import { DESKTOP_PROFILE } from '@/config/desktop'
import type { DesktopAppId } from '@/config/desktop'
import { translations, type Locale } from '@/i18n/translations'

type Line = { kind: 'sys' | 'out' | 'err' | 'in'; text: string }

export function TerminalApp({
  locale,
  onOpen,
  onShutdown,
  onExit,
}: {
  locale: Locale
  onOpen: (id: DesktopAppId) => void
  onShutdown: () => void
  onExit: () => void
}) {
  const t = translations[locale].desktop.terminal
  const [lines, setLines] = useState<Line[]>([])
  const [value, setValue] = useState('')
  const [booted, setBooted] = useState(false)
  const scroller = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const intro: Line[] = [
      { kind: 'sys', text: t.banner },
      { kind: 'sys', text: t.copyright },
      { kind: 'out', text: '' },
    ]
    setLines(intro)
    const id = window.setTimeout(() => setBooted(true), 280)
    return () => window.clearTimeout(id)
  }, [t.banner, t.copyright])

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight })
  }, [lines, booted])

  const run = (raw: string) => {
    const cmd = raw.trim()
    const shown = cmd.length === 0 ? '' : cmd
    setLines((prev) => [...prev, { kind: 'in', text: `${t.prompt} ${shown}` }])
    if (!cmd) return

    const key = cmd.toLowerCase()
    if (key === 'help' || key === '?' || key === 'ayuda') {
      setLines((prev) => [...prev, ...t.help.map((text) => ({ kind: 'out' as const, text }))])
      return
    }
    if (key === 'whoami') {
      setLines((prev) => [...prev, { kind: 'out', text: t.whoami }])
      return
    }
    if (key === 'dir' || key === 'ls') {
      setLines((prev) => [
        ...prev,
        { kind: 'out', text: ` Directory of C:\\Users\\${DESKTOP_PROFILE.handle}` },
        { kind: 'out', text: '' },
        ...t.dir.map((text) => ({ kind: 'out' as const, text })),
      ])
      return
    }
    if (key === 'clear' || key === 'cls') {
      setLines([])
      return
    }
    if (key === 'cv') {
      onOpen('cv')
      setLines((prev) => [...prev, { kind: 'out', text: 'opening CV.pdf ...' }])
      return
    }
    if (key === 'contact' || key === 'mail') {
      onOpen('mail')
      setLines((prev) => [...prev, { kind: 'out', text: 'drafting mail ...' }])
      return
    }
    if (key === 'about') {
      onOpen('about')
      setLines((prev) => [...prev, { kind: 'out', text: t.whoami }])
      return
    }
    if (key === 'neofetch') {
      setLines((prev) => [...prev, ...t.neofetch.map((text) => ({ kind: 'out' as const, text }))])
      return
    }
    if (key === 'exit') {
      onExit()
      return
    }
    if (key === 'shutdown') {
      onShutdown()
      return
    }
    setLines((prev) => [...prev, { kind: 'err', text: `'${cmd}' ${t.unknown}` }])
  }

  return (
    <div
      className="win-term"
      ref={scroller}
      onClick={() => inputRef.current?.focus()}
    >
      {lines.map((line, i) =>
        line.kind === 'in' ? (
          <div className="win-term-line" key={`${i}-${line.text.slice(0, 12)}`}>
            {line.text}
          </div>
        ) : (
          <div className="win-term-line" data-kind={line.kind} key={`${i}-${line.text.slice(0, 18)}`}>
            {line.text || '\u00a0'}
          </div>
        ),
      )}
      {booted && (
        <div className="win-term-row">
          <span className="prompt">{t.prompt}</span>
          <input
            ref={inputRef}
            value={value}
            autoFocus
            spellCheck={false}
            aria-label="Command"
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return
              e.preventDefault()
              const next = value
              setValue('')
              run(next)
            }}
          />
        </div>
      )}
    </div>
  )
}
