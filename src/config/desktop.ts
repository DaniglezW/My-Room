export const DESKTOP_PROFILE = {
  name: 'Daniel González Lorenzo',
  handle: 'daniel',
  role: {
    en: 'Full-stack developer',
    es: 'Desarrollador full-stack',
  },
  portfolio: {
    en: 'https://daniel-gonzalez-lorenzo.vercel.app/en',
    es: 'https://daniel-gonzalez-lorenzo.vercel.app/es',
  },
  /** Used by Mail -> Send. Prefilled so visitors can write to Daniel. */
  email: 'dani.flex.work@gmail.com',
} as const

export type DesktopAppId = 'cv' | 'mail' | 'terminal' | 'projects' | 'about' | 'bin'

export const DESKTOP_APPS: {
  id: DesktopAppId
  icon: 'cv' | 'mail' | 'terminal' | 'folder' | 'about' | 'bin'
}[] = [
  { id: 'cv', icon: 'cv' },
  { id: 'mail', icon: 'mail' },
  { id: 'terminal', icon: 'terminal' },
  { id: 'projects', icon: 'folder' },
  { id: 'about', icon: 'about' },
  { id: 'bin', icon: 'bin' },
]
