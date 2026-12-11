import crypto from 'node:crypto'
import { createAdminClient } from './supabase/admin'
import { timeToMinutes } from './ai-scheduling'
import {
  ActiveBossBet,
  ActivePointLoan,
  computeLoanRepayment,
  GamificationState,
  MysteryChestReward,
  ProofDiaryEntry,
} from './gamification-shared'

export function calculateLevel(lifetimePoints: number): 'Beginner' | 'Pro' | 'Master' {
  if (lifetimePoints > 2000) return 'Master'
  if (lifetimePoints > 500) return 'Pro'
  return 'Beginner'
}

export function readGamificationState(
  userMetadata: Record<string, unknown> | undefined
): GamificationState {
  const raw =
    userMetadata &&
    typeof userMetadata.gamification === 'object' &&
    userMetadata.gamification
      ? (userMetadata.gamification as Record<string, unknown>)
      : {}

  const comboDate = typeof raw.combo_date === 'string' ? raw.combo_date : null
  const comboCount =
    typeof raw.combo_count === 'number' && Number.isFinite(raw.combo_count)
      ? Math.max(0, Math.floor(raw.combo_count))
      : 0

  const lastChestDate =
    typeof raw.last_chest_date === 'string' ? raw.last_chest_date : null
  const lastChestReward =
    raw.last_chest_reward && typeof raw.last_chest_reward === 'object'
      ? (raw.last_chest_reward as MysteryChestReward)
      : null

  const activeBets = Array.isArray(raw.active_bets)
    ? (raw.active_bets as ActiveBossBet[]).filter(
        (b) => b && typeof b.task_id === 'string' && typeof b.stake_points === 'number'
      )
    : []

  const proofDiary = Array.isArray(raw.proof_diary)
    ? (raw.proof_diary as ProofDiaryEntry[]).filter(
        (p) => p && typeof p.title === 'string' && typeof p.note === 'string'
      )
    : []

  let activeLoan: ActivePointLoan | null = null
  if (raw.active_loan && typeof raw.active_loan === 'object') {
    const candidate = raw.active_loan as Record<string, unknown>
    const remainingOwed =
      typeof candidate.remaining_owed === 'number' && Number.isFinite(candidate.remaining_owed)
        ? Math.max(0, Math.floor(candidate.remaining_owed))
        : 0
    if (remainingOwed > 0) {
      const principal =
        typeof candidate.principal === 'number' && Number.isFinite(candidate.principal)
          ? Math.max(1, Math.floor(candidate.principal))
          : remainingOwed
      const totalOwed =
        typeof candidate.total_owed === 'number' && Number.isFinite(candidate.total_owed)
          ? Math.max(remainingOwed, Math.floor(candidate.total_owed))
          : remainingOwed
      activeLoan = {
        principal,
        interest_multiplier:
          typeof candidate.interest_multiplier === 'number' &&
          Number.isFinite(candidate.interest_multiplier)
            ? candidate.interest_multiplier
            : 1.5,
        total_owed: totalOwed,
        remaining_owed: remainingOwed,
        unlocked_during_loan: Boolean(candidate.unlocked_during_loan),
        taken_at:
          typeof candidate.taken_at === 'string'
            ? candidate.taken_at
            : new Date().toISOString(),
      }
    }
  }

  return {
    combo_date: comboDate,
    combo_count: comboCount,
    last_chest_date: lastChestDate,
    last_chest_reward: lastChestReward,
    active_bets: activeBets.slice(0, 30),
    proof_diary: proofDiary.slice(0, 60),
    active_loan: activeLoan,
  }
}

export async function applyAutoLoanRepaymentServer(params: {
  userId: string
  incomingPoints: number
  currentLoan: ActivePointLoan | null
}): Promise<{
  paid: number
  remainingOwed: number
  cleared: boolean
  nextLoan: ActivePointLoan | null
  walletBalance: number | null
}> {
  if (!params.currentLoan || params.currentLoan.remaining_owed <= 0 || params.incomingPoints <= 0) {
    return {
      paid: 0,
      remainingOwed: params.currentLoan?.remaining_owed ?? 0,
      cleared: false,
      nextLoan: params.currentLoan,
      walletBalance: null,
    }
  }

  const admin = createAdminClient()
  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('wallet_balance')
    .eq('id', params.userId)
    .single()

  if (profErr || !profile) {
    return {
      paid: 0,
      remainingOwed: params.currentLoan.remaining_owed,
      cleared: false,
      nextLoan: params.currentLoan,
      walletBalance: null,
    }
  }

  const maxRepayable = Math.min(profile.wallet_balance, params.incomingPoints)
  const calc = computeLoanRepayment(params.currentLoan.remaining_owed, maxRepayable)
  if (calc.paidAmount <= 0) {
    return {
      paid: 0,
      remainingOwed: params.currentLoan.remaining_owed,
      cleared: false,
      nextLoan: params.currentLoan,
      walletBalance: profile.wallet_balance,
    }
  }

  const newBalance = Math.max(0, profile.wallet_balance - calc.paidAmount)
  const { error: updErr } = await admin
    .from('profiles')
    .update({
      wallet_balance: newBalance,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId)
    .gte('wallet_balance', calc.paidAmount)

  if (updErr) {
    return {
      paid: 0,
      remainingOwed: params.currentLoan.remaining_owed,
      cleared: false,
      nextLoan: params.currentLoan,
      walletBalance: profile.wallet_balance,
    }
  }

  await admin.from('wallet_ledger').insert({
    user_id: params.userId,
    type: 'reversal',
    amount: -calc.paidAmount,
    balance_after: newBalance,
    note: calc.cleared
      ? 'Point Loan Debt Cleared (1.5x Auto-Repayment)'
      : `Auto Point Loan Repayment (${calc.nextRemainingOwed} pts debt left)`,
  })

  const nextLoan: ActivePointLoan | null = calc.cleared
    ? null
    : {
        ...params.currentLoan,
        remaining_owed: calc.nextRemainingOwed,
      }

  return {
    paid: calc.paidAmount,
    remainingOwed: calc.nextRemainingOwed,
    cleared: calc.cleared,
    nextLoan,
    walletBalance: newBalance,
  }
}

export async function creditBonusPointsServer(params: {
  userId: string
  points: number
  statDate: string
  ledgerType: 'login_bonus' | 'task_earn' | 'daily_bonus'
  note: string
  addToDailyStats?: boolean
}): Promise<{ wallet_balance: number; lifetime_points: number; level: string }> {
  const admin = createAdminClient()
  const { data: profile, error: profErr } = await admin
    .from('profiles')
    .select('wallet_balance, lifetime_points')
    .eq('id', params.userId)
    .single()

  if (profErr || !profile) {
    throw new Error('Profile not found')
  }

  const newBalance = profile.wallet_balance + params.points
  const newLifetime = profile.lifetime_points + params.points
  const newLevel = calculateLevel(newLifetime)

  const { error: updErr } = await admin
    .from('profiles')
    .update({
      wallet_balance: newBalance,
      lifetime_points: newLifetime,
      level: newLevel,
      updated_at: new Date().toISOString(),
    })
    .eq('id', params.userId)

  if (updErr) {
    throw new Error(updErr.message)
  }

  await admin.from('wallet_ledger').insert({
    user_id: params.userId,
    type: params.ledgerType,
    amount: params.points,
    balance_after: newBalance,
    note: params.note,
  })

  if (params.addToDailyStats) {
    const { data: existingStat } = await admin
      .from('daily_stats')
      .select('points_earned')
      .eq('user_id', params.userId)
      .eq('stat_date', params.statDate)
      .maybeSingle()

    const nextDaily = (existingStat?.points_earned ?? 0) + params.points
    await admin.from('daily_stats').upsert(
      {
        user_id: params.userId,
        stat_date: params.statDate,
        points_earned: nextDaily,
      },
      { onConflict: 'user_id,stat_date' }
    )
  }

  return {
    wallet_balance: newBalance,
    lifetime_points: newLifetime,
    level: newLevel,
  }
}

export function rollMysteryChestReward(): MysteryChestReward {
  const roll = crypto.randomInt(0, 100)
  if (roll < 45) {
    const bonusChoices = [10, 15, 20]
    const pts = bonusChoices[crypto.randomInt(0, bonusChoices.length)]
    return {
      reward_type: 'bonus_points',
      label: `+${pts} Bonus Points`,
      description: 'Credited straight into your anti-cheat wallet & lifetime XP!',
      value: pts,
    }
  }
  if (roll < 70) {
    return {
      reward_type: 'voucher_15m',
      label: 'Free 15m Gaming Voucher',
      description: 'Saved to your Reward Store Inventory — activate anytime!',
      value: 15,
    }
  }
  if (roll < 85) {
    return {
      reward_type: 'voucher_30m',
      label: 'Free 30m Gaming Voucher',
      description: 'Rare drop! Added directly to your Reward Store Inventory.',
      value: 30,
    }
  }
  return {
    reward_type: 'streak_shield',
    label: '+1 Streak Shield',
    description: 'Protects your streak on any future Recovery Rest Day!',
    value: 1,
  }
}

export function isBetDeadlineExpired(
  bet: ActiveBossBet,
  localToday: string,
  currentTimeHHMM: string
): boolean {
  if (bet.scheduled_date < localToday) return true
  if (bet.scheduled_date > localToday) return false
  const nowMins = timeToMinutes(currentTimeHHMM)
  const endMins = timeToMinutes(bet.deadline_time)
  if (nowMins === null || endMins === null) return false
  return nowMins > endMins + 2
}
