import { timeToMinutes } from './ai-scheduling.ts'

export interface ActiveBossBet {
  task_id: string
  title: string
  stake_points: number
  payout_points: number
  scheduled_date: string
  deadline_time: string // HH:MM
  status: 'active' | 'won' | 'lost'
  created_at: string
}

export interface ProofDiaryEntry {
  id: string
  task_id: string
  title: string
  points: number
  note: string
  date: string
  created_at: string
}

export interface MysteryChestReward {
  reward_type: 'bonus_points' | 'voucher_15m' | 'voucher_30m' | 'streak_shield'
  label: string
  description: string
  value: number
}

export const POINT_LOAN_TIERS = [15, 30, 45] as const
export type PointLoanPrincipal = (typeof POINT_LOAN_TIERS)[number]
export const POINT_LOAN_INTEREST_MULTIPLIER = 1.5

export interface ActivePointLoan {
  principal: number
  interest_multiplier: number
  total_owed: number
  remaining_owed: number
  unlocked_during_loan: boolean
  taken_at: string
}

export interface GamificationState {
  combo_date: string | null
  combo_count: number
  last_chest_date: string | null
  last_chest_reward: MysteryChestReward | null
  active_bets: ActiveBossBet[]
  proof_diary: ProofDiaryEntry[]
  active_loan: ActivePointLoan | null
}

export function calculateLoanDebtQuote(principal: number): {
  principal: number
  totalOwed: number
  interestFee: number
} {
  const safePrincipal = Math.max(0, Math.floor(Number.isFinite(principal) ? principal : 0))
  const totalOwed = Math.ceil(safePrincipal * POINT_LOAN_INTEREST_MULTIPLIER)
  return {
    principal: safePrincipal,
    totalOwed,
    interestFee: Math.max(0, totalOwed - safePrincipal),
  }
}

export function computeLoanRepayment(
  remainingOwed: number,
  incomingPoints: number
): {
  paidAmount: number
  nextRemainingOwed: number
  cleared: boolean
} {
  const debt = Math.max(0, Math.floor(Number.isFinite(remainingOwed) ? remainingOwed : 0))
  const credit = Math.max(0, Math.floor(Number.isFinite(incomingPoints) ? incomingPoints : 0))
  const paidAmount = Math.min(debt, credit)
  const nextRemainingOwed = Math.max(0, debt - paidAmount)
  return {
    paidAmount,
    nextRemainingOwed,
    cleared: debt > 0 && nextRemainingOwed === 0,
  }
}

export function isStoreFrozenByLoan(loan: ActivePointLoan | null | undefined): boolean {
  return Boolean(loan && loan.remaining_owed > 0 && loan.unlocked_during_loan)
}

export interface GhostRivalSnapshot {
  rivalLabel: string
  bestDate: string | null
  bestDayTotal: number
  ghostTargetNow: number
  userPointsToday: number
  diff: number
  status: 'ahead' | 'tied' | 'behind'
  userPct: number
  ghostPct: number
}

/**
 * Evaluates whether a quest was completed within its scheduled time window
 * (with +-5m grace) and calculates the updated combo count & bonus points.
 */
export function evaluateOnTimeCombo(params: {
  scheduledDate: string
  localToday: string
  startTime?: string | null
  endTime?: string | null
  currentTimeHHMM: string
  prevComboDate: string | null
  prevComboCount: number
  basePoints: number
}): {
  onTime: boolean
  nextComboCount: number
  multiplier: number
  bonusPoints: number
} {
  const sameDay = params.scheduledDate === params.localToday
  const nowMins = timeToMinutes(params.currentTimeHHMM)
  const startMins = timeToMinutes(params.startTime)
  const endMins = timeToMinutes(params.endTime)

  let onTime = false
  if (sameDay && nowMins !== null) {
    if (startMins !== null && endMins !== null && endMins > startMins) {
      // On-time if completed between (start - 15m) and (end + 5m)
      onTime = nowMins >= startMins - 15 && nowMins <= endMins + 5
    } else {
      onTime = true
    }
  }

  const baseCount = params.prevComboDate === params.localToday ? params.prevComboCount : 0
  if (!onTime) {
    return {
      onTime: false,
      nextComboCount: 0,
      multiplier: 1,
      bonusPoints: 0,
    }
  }

  const nextComboCount = baseCount + 1
  const multiplier = nextComboCount >= 3 ? 1.5 : nextComboCount === 2 ? 1.25 : 1
  const bonusPoints =
    multiplier > 1 ? Math.max(1, Math.round(params.basePoints * (multiplier - 1))) : 0

  return {
    onTime: true,
    nextComboCount,
    multiplier,
    bonusPoints,
  }
}

/**
 * Computes a live Ghost Rival pace from the player's historical best day
 * (or 40-pt Daily Champion baseline if no past day >= 40 exists).
 */
export function computeGhostRivalProgress(params: {
  dailyStats: Array<{ stat_date: string; points_earned: number }>
  localToday: string
  currentMinutesOfDay: number
}): GhostRivalSnapshot {
  const userPointsToday =
    params.dailyStats.find((s) => s.stat_date === params.localToday)?.points_earned ?? 0

  const pastDays = params.dailyStats.filter((s) => s.stat_date !== params.localToday)
  let bestDay: { stat_date: string; points_earned: number } | null = null
  for (const d of pastDays) {
    if (!bestDay || d.points_earned > bestDay.points_earned) {
      bestDay = d
    }
  }

  const hasPersonalBest = Boolean(bestDay && bestDay.points_earned >= 40)
  const bestDayTotal = hasPersonalBest && bestDay ? bestDay.points_earned : 40
  const bestDate = hasPersonalBest && bestDay ? bestDay.stat_date : null
  const rivalLabel = bestDate ? `Best-Day Ghost (${bestDate})` : '40-Pt Champion Ghost'

  // Active day window: 08:00 (480) to 22:00 (1320) -> 840 mins
  const startDay = 8 * 60
  const endDay = 22 * 60
  const clamped = Math.max(startDay, Math.min(endDay, params.currentMinutesOfDay))
  const paceRatio = (clamped - startDay) / (endDay - startDay)
  const ghostTargetNow = Math.max(5, Math.round(bestDayTotal * paceRatio))

  const scaleMax = Math.max(bestDayTotal, userPointsToday, 40)
  const userPct = Math.min(100, Math.round((userPointsToday / scaleMax) * 100))
  const ghostPct = Math.min(100, Math.round((ghostTargetNow / scaleMax) * 100))
  const diff = userPointsToday - ghostTargetNow

  return {
    rivalLabel,
    bestDate,
    bestDayTotal,
    ghostTargetNow,
    userPointsToday,
    diff,
    status: diff > 0 ? 'ahead' : diff < 0 ? 'behind' : 'tied',
    userPct,
    ghostPct,
  }
}

export function buildProofCheckInPrompt(title: string): {
  question: string
  quickChips: string[]
} {
  const lower = title.toLowerCase()
  if (/(study|read|learn|chapter|course|sql|postgres|react|system design|dsa|code)/i.test(lower)) {
    return {
      question: `10-sec Proof: What is 1 key concept or takeaway you locked in from "${title}"?`,
      quickChips: [
        'Completed notes & core examples',
        'Solved practice problems cleanly',
        'Understood edge cases & tradeoffs',
      ],
    }
  }
  if (/(workout|run|gym|mobility|walk|exercise|stretch)/i.test(lower)) {
    return {
      question: `10-sec Proof: How did "${title}" go today?`,
      quickChips: [
        'Finished full set & hydrated',
        'Hit target reps / pace',
        'Completed stretch & cooldown',
      ],
    }
  }
  return {
    question: `10-sec Proof: What concrete deliverable did you ship or finish for "${title}"?`,
    quickChips: [
      'Shipped deliverable & verified',
      'Cleared main blocker cleanly',
      'Completed full focus block',
    ],
  }
}
