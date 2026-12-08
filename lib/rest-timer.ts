export interface ActiveRestSession {
  startedAtMs: number
  endsAtMs: number
  totalSeconds: number
  label: string
}

export const REST_PRESETS = [
  { minutes: 5, label: 'Micro Stretch', subtitle: 'Neck, shoulders & eyes' },
  { minutes: 10, label: 'Mind Reset', subtitle: 'Box breathing & water' },
  { minutes: 15, label: 'Walk & Hydrate', subtitle: 'Step away from screen' },
  { minutes: 25, label: 'Deep Recovery', subtitle: 'Power nap / quiet rest' },
] as const

export const RECOVERY_CHECKLIST = [
  'Look 20 ft away for 20 seconds (20-20-20 eye rule)',
  'Drink a full glass of water',
  'Roll shoulders back & stretch wrists',
  'Take 4 slow box-breathing cycles',
] as const

const REST_STORAGE_KEY = 'taskify_active_rest_v1'

export function loadStoredRestSession(): ActiveRestSession | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem(REST_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<ActiveRestSession>
    if (
      typeof parsed.endsAtMs === 'number' &&
      typeof parsed.startedAtMs === 'number' &&
      typeof parsed.totalSeconds === 'number' &&
      parsed.endsAtMs > Date.now()
    ) {
      return {
        startedAtMs: parsed.startedAtMs,
        endsAtMs: parsed.endsAtMs,
        totalSeconds: parsed.totalSeconds,
        label: typeof parsed.label === 'string' ? parsed.label : 'Rest Break',
      }
    }
    localStorage.removeItem(REST_STORAGE_KEY)
    return null
  } catch {
    return null
  }
}

export function saveStoredRestSession(session: ActiveRestSession | null) {
  if (typeof window === 'undefined') return
  try {
    if (!session) {
      localStorage.removeItem(REST_STORAGE_KEY)
    } else {
      localStorage.setItem(REST_STORAGE_KEY, JSON.stringify(session))
    }
  } catch {
    // Ignore storage errors
  }
}

export function getBoxBreathingPhase(elapsedSeconds: number): {
  phase: 'Inhale' | 'Hold' | 'Exhale' | 'Rest'
  secondsLeftInPhase: number
  progressPct: number
} {
  const cyclePos = ((elapsedSeconds % 16) + 16) % 16
  const phaseIndex = Math.floor(cyclePos / 4)
  const inPhase = cyclePos % 4
  const phases: Array<'Inhale' | 'Hold' | 'Exhale' | 'Rest'> = [
    'Inhale',
    'Hold',
    'Exhale',
    'Rest',
  ]
  return {
    phase: phases[phaseIndex],
    secondsLeftInPhase: 4 - inPhase,
    progressPct: Math.round(((inPhase + 1) / 4) * 100),
  }
}
