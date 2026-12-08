export type TaskifyThemeId =
  | 'cyber-indigo'
  | 'orange-black'
  | 'emerald-matrix'
  | 'crimson-forge'
  | 'arctic-cyan'

export interface TaskifyThemeMeta {
  id: TaskifyThemeId
  name: string
  tagline: string
  bgHex: string
  cardHex: string
  accentHex: string
  secondaryHex: string
}

export const TASKIFY_THEMES: readonly TaskifyThemeMeta[] = [
  {
    id: 'cyber-indigo',
    name: 'Cyber Indigo',
    tagline: 'Default neon indigo & violet',
    bgHex: '#090b10',
    cardHex: '#111522',
    accentHex: '#6366f1',
    secondaryHex: '#06b6d4',
  },
  {
    id: 'orange-black',
    name: 'Orange & Black',
    tagline: 'Obsidian pitch-black & ember orange',
    bgHex: '#050507',
    cardHex: '#0c0c10',
    accentHex: '#f97316',
    secondaryHex: '#fb923c',
  },
  {
    id: 'emerald-matrix',
    name: 'Emerald Matrix',
    tagline: 'Dark stealth green & mint glow',
    bgHex: '#060c09',
    cardHex: '#0d1712',
    accentHex: '#10b981',
    secondaryHex: '#2dd4bf',
  },
  {
    id: 'crimson-forge',
    name: 'Crimson Forge',
    tagline: 'Midnight charcoal & ruby crimson',
    bgHex: '#0c0608',
    cardHex: '#160c10',
    accentHex: '#f43f5e',
    secondaryHex: '#fb923c',
  },
  {
    id: 'arctic-cyan',
    name: 'Arctic Cyan',
    tagline: 'Deep navy slate & electric sky',
    bgHex: '#050a11',
    cardHex: '#0c1523',
    accentHex: '#06b6d4',
    secondaryHex: '#38bdf8',
  },
] as const

export const THEME_STORAGE_KEY = 'taskify_theme_v1'
export const DEFAULT_THEME_ID: TaskifyThemeId = 'cyber-indigo'

export function isValidThemeId(value: unknown): value is TaskifyThemeId {
  return (
    typeof value === 'string' &&
    TASKIFY_THEMES.some((theme) => theme.id === value)
  )
}

export function loadStoredTheme(): TaskifyThemeId {
  if (typeof window === 'undefined') return DEFAULT_THEME_ID
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    return isValidThemeId(raw) ? raw : DEFAULT_THEME_ID
  } catch {
    return DEFAULT_THEME_ID
  }
}

export function applyThemeToDocument(themeId: TaskifyThemeId) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  if (themeId === DEFAULT_THEME_ID) {
    root.removeAttribute('data-theme')
  } else {
    root.setAttribute('data-theme', themeId)
  }
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId)
  } catch {
    // Ignore storage errors
  }
}
