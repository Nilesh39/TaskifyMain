import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  applyAutoLoanRepaymentServer,
  creditBonusPointsServer,
  isBetDeadlineExpired,
  readGamificationState,
  rollMysteryChestReward,
} from '@/lib/gamification-server'
import {
  ActiveBossBet,
  ActivePointLoan,
  calculateLoanDebtQuote,
  POINT_LOAN_INTEREST_MULTIPLIER,
} from '@/lib/gamification-shared'

export const dynamic = 'force-dynamic'

const postSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('place_bet'),
    task_id: z.string().uuid(),
    stake_points: z.number().int().min(5).max(50),
    local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    current_time: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/),
  }),
  z.object({
    action: z.literal('open_chest'),
    local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
  z.object({
    action: z.literal('take_loan'),
    principal: z.union([z.literal(15), z.literal(30), z.literal(45)]),
  }),
  z.object({
    action: z.literal('repay_loan'),
  }),
])

function getTodayFallback(): string {
  return new Date().toISOString().split('T')[0]
}

export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const localDate = searchParams.get('local_date') || getTodayFallback()
    const currentTime =
      searchParams.get('current_time') ||
      new Date().toISOString().slice(11, 16)

    const admin = createAdminClient()
    const state = readGamificationState(user.user_metadata)

    // Auto-settle expired active bets
    let expiredChanged = false
    const lostBets: ActiveBossBet[] = []
    const updatedBets = state.active_bets.map((bet) => {
      if (bet.status === 'active' && isBetDeadlineExpired(bet, localDate, currentTime)) {
        expiredChanged = true
        const lost: ActiveBossBet = { ...bet, status: 'lost' }
        lostBets.push(lost)
        return lost
      }
      return bet
    })

    if (expiredChanged) {
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          gamification: {
            ...state,
            active_bets: updatedBets,
          },
        },
      })
    }

    const { data: todayStat } = await admin
      .from('daily_stats')
      .select('points_earned, target_met')
      .eq('user_id', user.id)
      .eq('stat_date', localDate)
      .maybeSingle()

    const pointsEarnedToday = todayStat?.points_earned ?? 0
    const chestReady =
      pointsEarnedToday >= 40 && state.last_chest_date !== localDate

    const activeComboCount =
      state.combo_date === localDate ? state.combo_count : 0
    const comboMultiplier =
      activeComboCount >= 3 ? 1.5 : activeComboCount === 2 ? 1.25 : 1

    return NextResponse.json({
      combo_count: activeComboCount,
      combo_multiplier: comboMultiplier,
      active_bets: updatedBets.filter((b) => b.status === 'active'),
      recent_bets: updatedBets.slice(0, 10),
      lost_bets_settled: lostBets,
      chest_ready: chestReady,
      last_chest_date: state.last_chest_date,
      last_chest_reward: state.last_chest_reward,
      proof_diary: state.proof_diary,
      active_loan: state.active_loan,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = postSchema.safeParse(body)
    if (!parsed.success) {
      return handleZodError(parsed.error)
    }

    const admin = createAdminClient()
    const state = readGamificationState(user.user_metadata)
    const data = parsed.data

    if (data.action === 'take_loan') {
      if (state.active_loan && state.active_loan.remaining_owed > 0) {
        return NextResponse.json(
          {
            error: `Active loan debt (${state.active_loan.remaining_owed} pts) must be cleared before borrowing again.`,
          },
          { status: 400 }
        )
      }

      const { data: profile, error: profErr } = await admin
        .from('profiles')
        .select('wallet_balance')
        .eq('id', user.id)
        .single()

      if (profErr || !profile) {
        return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
      }

      const quote = calculateLoanDebtQuote(data.principal)
      const newBalance = profile.wallet_balance + quote.principal

      // Anti-cheat: Loan only adds wallet points; NEVER increments lifetime_points or daily_stats
      const { error: updErr } = await admin
        .from('profiles')
        .update({
          wallet_balance: newBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)

      if (updErr) {
        return NextResponse.json({ error: updErr.message }, { status: 500 })
      }

      await admin.from('wallet_ledger').insert({
        user_id: user.id,
        type: 'top_up',
        amount: quote.principal,
        balance_after: newBalance,
        note: `Emergency Point Loan (+${quote.principal} pts • 1.5x Debt: ${quote.totalOwed} pts)`,
      })

      const newLoan: ActivePointLoan = {
        principal: quote.principal,
        interest_multiplier: POINT_LOAN_INTEREST_MULTIPLIER,
        total_owed: quote.totalOwed,
        remaining_owed: quote.totalOwed,
        unlocked_during_loan: false,
        taken_at: new Date().toISOString(),
      }

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          gamification: {
            ...state,
            active_loan: newLoan,
          },
        },
      })

      return NextResponse.json({
        success: true,
        loan: newLoan,
        wallet_balance: newBalance,
      })
    }

    if (data.action === 'repay_loan') {
      if (!state.active_loan || state.active_loan.remaining_owed <= 0) {
        return NextResponse.json(
          { error: 'No active Point Loan debt to repay.' },
          { status: 400 }
        )
      }

      const { data: profile, error: profErr } = await admin
        .from('profiles')
        .select('wallet_balance')
        .eq('id', user.id)
        .single()

      if (profErr || !profile || profile.wallet_balance <= 0) {
        return NextResponse.json(
          { error: 'Complete quests first — need points in wallet to pay down debt.' },
          { status: 400 }
        )
      }

      const repayOutcome = await applyAutoLoanRepaymentServer({
        userId: user.id,
        incomingPoints: profile.wallet_balance,
        currentLoan: state.active_loan,
      })

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          gamification: {
            ...state,
            active_loan: repayOutcome.nextLoan,
          },
        },
      })

      return NextResponse.json({
        success: true,
        paid: repayOutcome.paid,
        remaining_owed: repayOutcome.remainingOwed,
        cleared: repayOutcome.cleared,
        wallet_balance: repayOutcome.walletBalance ?? profile.wallet_balance,
      })
    }

    if (data.action === 'place_bet') {
      if (state.active_loan && state.active_loan.remaining_owed > 0) {
        return NextResponse.json(
          {
            error: `Repay your ${state.active_loan.remaining_owed} pts Point Loan debt before staking Boss Bets.`,
          },
          { status: 400 }
        )
      }
      const existingActive = state.active_bets.find(
        (b) => b.task_id === data.task_id && b.status === 'active'
      )
      if (existingActive) {
        return NextResponse.json(
          { error: 'A Boss Bet is already active on this quest.' },
          { status: 400 }
        )
      }

      const { data: task, error: taskErr } = await admin
        .from('tasks')
        .select('id, title, scheduled_date, end_time, status')
        .eq('id', data.task_id)
        .eq('user_id', user.id)
        .single()

      if (taskErr || !task) {
        return NextResponse.json({ error: 'Quest not found' }, { status: 404 })
      }
      if (task.status !== 'active') {
        return NextResponse.json(
          { error: 'Cannot stake a Boss Bet on a completed quest.' },
          { status: 400 }
        )
      }

      const deadlineTime = task.end_time ? task.end_time.slice(0, 5) : '23:59'
      const candidateBet: ActiveBossBet = {
        task_id: task.id,
        title: task.title,
        stake_points: data.stake_points,
        payout_points: Math.round(data.stake_points * 1.5),
        scheduled_date: task.scheduled_date,
        deadline_time: deadlineTime,
        status: 'active',
        created_at: new Date().toISOString(),
      }

      if (isBetDeadlineExpired(candidateBet, data.local_date, data.current_time)) {
        return NextResponse.json(
          { error: 'This quest’s deadline has already passed. Extend its end time first.' },
          { status: 400 }
        )
      }

      const { data: profile, error: profErr } = await admin
        .from('profiles')
        .select('wallet_balance')
        .eq('id', user.id)
        .single()

      if (profErr || !profile || profile.wallet_balance < data.stake_points) {
        return NextResponse.json(
          { error: `Need ${data.stake_points} pts in wallet to place this Boss Bet.` },
          { status: 400 }
        )
      }

      const newBalance = profile.wallet_balance - data.stake_points
      const { data: updRows, error: updErr } = await admin
        .from('profiles')
        .update({
          wallet_balance: newBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
        .gte('wallet_balance', data.stake_points)
        .select('wallet_balance')

      if (updErr || !updRows || updRows.length === 0) {
        return NextResponse.json(
          { error: updErr?.message || 'Insufficient wallet balance' },
          { status: 400 }
        )
      }

      await admin.from('wallet_ledger').insert({
        user_id: user.id,
        type: 'reward_spend',
        amount: -data.stake_points,
        balance_after: newBalance,
        note: `Boss Bet staked on: ${task.title} (win ${candidateBet.payout_points} pts by ${deadlineTime})`,
      })

      const nextBets = [candidateBet, ...state.active_bets].slice(0, 30)
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          gamification: {
            ...state,
            active_bets: nextBets,
          },
        },
      })

      return NextResponse.json({
        success: true,
        bet: candidateBet,
        wallet_balance: newBalance,
      })
    }

    // action === 'open_chest'
    if (state.active_loan && state.active_loan.remaining_owed > 0) {
      return NextResponse.json(
        {
          error: `Repay your ${state.active_loan.remaining_owed} pts Point Loan debt before opening Mystery Chests.`,
        },
        { status: 400 }
      )
    }
    if (state.last_chest_date === data.local_date) {
      return NextResponse.json(
        { error: 'Today’s 40-Pt Mystery Loot Chest has already been opened!' },
        { status: 400 }
      )
    }

    const { data: stat } = await admin
      .from('daily_stats')
      .select('points_earned')
      .eq('user_id', user.id)
      .eq('stat_date', data.local_date)
      .maybeSingle()

    if ((stat?.points_earned ?? 0) < 40) {
      return NextResponse.json(
        { error: 'Reach 40/40 points today to unlock the Mystery Loot Chest!' },
        { status: 400 }
      )
    }

    const reward = rollMysteryChestReward()
    let updatedShields =
      typeof user.user_metadata?.streak_shields === 'number'
        ? Math.max(0, Math.floor(user.user_metadata.streak_shields))
        : 0

    if (reward.reward_type === 'bonus_points') {
      await creditBonusPointsServer({
        userId: user.id,
        points: reward.value,
        statDate: data.local_date,
        ledgerType: 'daily_bonus',
        note: `Mystery Loot Chest Reward (+${reward.value} pts)`,
        addToDailyStats: false,
      })
    } else if (reward.reward_type === 'voucher_15m' || reward.reward_type === 'voucher_30m') {
      await admin.from('inventory').insert({
        user_id: user.id,
        minutes: reward.value,
        points_paid: 0,
        status: 'available',
      })
    } else if (reward.reward_type === 'streak_shield') {
      updatedShields += reward.value
    }

    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        streak_shields: updatedShields,
        gamification: {
          ...state,
          last_chest_date: data.local_date,
          last_chest_reward: reward,
        },
      },
    })

    return NextResponse.json({
      success: true,
      reward,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
