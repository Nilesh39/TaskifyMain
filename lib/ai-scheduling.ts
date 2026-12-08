export interface TimeInterval {
  start: number // minutes since 00:00
  end: number
}

export function timeToMinutes(timeStr?: string | null): number | null {
  if (!timeStr) return null
  const [hStr, mStr] = timeStr.slice(0, 5).split(':')
  const h = Number(hStr)
  const m = Number(mStr)
  if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
    return null
  }
  return h * 60 + m
}

export function minutesToTime(totalMins: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMins)))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function addDaysToDateString(dateStr: string, offsetDays: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + offsetDays)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function getRoundedNowMinutes(date = new Date()): number {
  const mins = date.getHours() * 60 + date.getMinutes()
  return Math.min(23 * 60 + 40, Math.ceil((mins + 1) / 5) * 5)
}

/**
 * Finds the earliest non-overlapping [start, end] slot on or after `minStartMins`.
 * Guarantees `end > start` and stays within 00:00–23:59 so tasks pass strict API validation.
 */
export function findNextAvailableSlot(
  bookedIntervals: TimeInterval[],
  minStartMins: number,
  durationMins: number
): { start: string; end: string; startMins: number; endMins: number } {
  const safeDuration = Math.max(10, Math.min(180, Math.round(durationMins)))
  const sorted = [...bookedIntervals]
    .filter((b) => b.end > b.start)
    .sort((a, b) => a.start - b.start)

  let candidateStart = Math.max(0, Math.min(23 * 60 + 40, Math.ceil(minStartMins / 5) * 5))
  const maxDayEnd = 23 * 60 + 59

  for (const block of sorted) {
    if (block.end <= candidateStart) continue
    if (candidateStart + safeDuration <= block.start) {
      break
    }
    candidateStart = Math.max(candidateStart, Math.ceil(block.end / 5) * 5)
  }

  if (candidateStart >= maxDayEnd - 5) {
    candidateStart = Math.max(0, maxDayEnd - Math.min(safeDuration, 30))
  }

  const candidateEnd = Math.min(maxDayEnd, candidateStart + safeDuration)
  return {
    start: minutesToTime(candidateStart),
    end: minutesToTime(Math.max(candidateStart + 5, candidateEnd)),
    startMins: candidateStart,
    endMins: Math.max(candidateStart + 5, candidateEnd),
  }
}

const HIGH_EFFORT_REGEX =
  /\b(system design|architecture|deep work|migration|refactor|interview|algorithm|dsa|debug|deploy|exam|project|build|study|research)\b/i
const LOW_EFFORT_REGEX = /\b(plan|outline|notes|organize|review|email|stretch|walk|read|hydrate)\b/i

/**
 * Computes a fair anti-cheat point recommendation from block duration and effort keywords.
 */
export function estimateFairPoints(
  durationMinutes: number | null | undefined,
  title?: string
): { recommended: number; min: number; max: number; label: string } {
  const mins = Math.max(10, Math.min(180, durationMinutes || 30))
  // Base ~1 pt per 3 minutes, clamped to 5..40
  let base = Math.round(mins / 3)
  if (title && HIGH_EFFORT_REGEX.test(title)) base += 3
  if (title && LOW_EFFORT_REGEX.test(title)) base -= 2

  const recommended = Math.max(5, Math.min(40, Math.round(base / 5) * 5 || 5))
  const min = Math.max(5, recommended - 5)
  const max = Math.min(45, recommended + 10)
  const label =
    recommended >= 30 ? 'Boss Focus' : recommended >= 20 ? 'Deep Work' : recommended >= 15 ? 'Focus' : 'Quick Win'

  return { recommended, min, max, label }
}
