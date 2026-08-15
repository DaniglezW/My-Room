export const DESKTOP_PROFILE = {
  name: 'Daniel Gonzalez',
  handle: 'daniel',
  role: {
    en: 'Full-stack developer',
    es: 'Desarrollador full-stack',
  },
  portfolio: 'https://daniel-gonzalez-lorenzo.vercel.app/en',
  /** Used by Mail -> Send. Leave empty to let the visitor type a recipient. */
  email: '',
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
