type IconName = 'cv' | 'mail' | 'terminal' | 'folder' | 'about' | 'bin' | 'start' | 'search'

export function AppIcon({ name }: { name: IconName }) {
  switch (name) {
    case 'start':
      return (
        <svg viewBox="0 0 24 24" aria-hidden>
          <rect x="3" y="3" width="8" height="8" rx="1.2" fill="#78d4ff" />
          <rect x="13" y="3" width="8" height="8" rx="1.2" fill="#4cc2ff" />
          <rect x="3" y="13" width="8" height="8" rx="1.2" fill="#3aa0e8" />
          <rect x="13" y="13" width="8" height="8" rx="1.2" fill="#2b89d6" />
        </svg>
      )
    case 'search':
      return (
        <svg viewBox="0 0 24 24" fill="none" aria-hidden>
          <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
          <path d="M16 16.5 20 20.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
      )
    case 'cv':
      return (
        <svg viewBox="0 0 48 48" aria-hidden>
          <rect x="10" y="6" width="28" height="36" rx="3" fill="#e3483a" />
          <path d="M27 6v9.5c0 .8.7 1.5 1.5 1.5H38" fill="#c62828" />
          <rect x="16" y="22" width="16" height="2.2" rx="1" fill="#fff" opacity="0.92" />
          <rect x="16" y="27" width="12" height="2.2" rx="1" fill="#fff" opacity="0.7" />
          <rect x="16" y="32" width="14" height="2.2" rx="1" fill="#fff" opacity="0.55" />
          <text x="24" y="18" textAnchor="middle" fontSize="8" fontWeight="700" fill="#fff">
            PDF
          </text>
        </svg>
      )
    case 'mail':
      return (
        <svg viewBox="0 0 48 48" aria-hidden>
          <rect x="6" y="12" width="36" height="24" rx="4" fill="#3b82f6" />
          <path d="M8 14.5 24 26 40 14.5" fill="none" stroke="#dbeafe" strokeWidth="2.4" />
        </svg>
      )
    case 'terminal':
      return (
        <svg viewBox="0 0 48 48" aria-hidden>
          <rect x="5" y="8" width="38" height="32" rx="4" fill="#111" stroke="#3f3f46" />
          <path d="M12 18l7 6-7 6" fill="none" stroke="#4ade80" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M22 30h12" stroke="#a1a1aa" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      )
    case 'folder':
      return (
        <svg viewBox="0 0 48 48" aria-hidden>
          <path d="M6 16.5c0-1.7 1.4-3 3-3h9.2l3.2 3.2H39c1.7 0 3 1.3 3 3V34c0 1.7-1.3 3-3 3H9c-1.6 0-3-1.3-3-3V16.5Z" fill="#f5c542" />
          <path d="M6 21h36v13c0 1.7-1.3 3-3 3H9c-1.6 0-3-1.3-3-3V21Z" fill="#e3b230" />
        </svg>
      )
    case 'about':
      return (
        <svg viewBox="0 0 48 48" aria-hidden>
          <rect x="10" y="6" width="28" height="36" rx="2" fill="#fff8dc" stroke="#c4b896" />
          <rect x="10" y="6" width="28" height="7" rx="2" fill="#3b82f6" />
          <rect x="10" y="10" width="28" height="3" fill="#3b82f6" />
          <rect x="16" y="18" width="16" height="1.8" rx="0.6" fill="#7a6a4a" />
          <rect x="16" y="23" width="16" height="1.8" rx="0.6" fill="#7a6a4a" />
          <rect x="16" y="28" width="12" height="1.8" rx="0.6" fill="#7a6a4a" />
          <rect x="16" y="33" width="14" height="1.8" rx="0.6" fill="#7a6a4a" />
        </svg>
      )
    case 'bin':
      return (
        <svg viewBox="0 0 48 48" aria-hidden>
          <path d="M16 14h16l-1.4 24H17.4L16 14Z" fill="#94a3b8" />
          <path d="M14 14h20" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M20 10h8" stroke="#cbd5e1" strokeWidth="2.4" strokeLinecap="round" />
        </svg>
      )
  }
}
