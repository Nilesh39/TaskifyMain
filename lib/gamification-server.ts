import crypto from 'node:crypto'
import { createAdminClient } from './supabase/admin'
import { timeToMinutes } from './ai-scheduling'
import {
  ActiveBossBet,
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

  return {
    combo_date: comboDate,
    combo_count: comboCount,
    last_chest_date: lastChestDate,
    last_chest_reward: lastChestReward,
    active_bets: activeBets.slice(0, 30),
    proof_diary: proofDiary.slice(0, 60),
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
