import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  applyAutoLoanRepaymentServer,
  creditBonusPointsServer,
  isBetDeadlineExpired,
  readGamificationState,
} from '@/lib/gamification-server'
import { evaluateOnTimeCombo, ProofDiaryEntry } from '@/lib/gamification-shared'

const uuidSchema = z.string().uuid('Invalid task ID format (UUID expected)')
const completeBodySchema = z
  .object({
    stat_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'stat_date must be YYYY-MM-DD')
      .optional(),
    current_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)$/)
      .optional(),
    proof_note: z.string().trim().max(240).optional(),
  })
  .optional()

interface RouteParams {
  params: Promise<{ id: string }>
}

export async function POST(request: Request, { params }: RouteParams) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const resolvedParams = await params
    const idValidation = uuidSchema.safeParse(resolvedParams.id)
    if (!idValidation.success) {
      return handleZodError(idValidation.error)
    }

    let statDate: string | null = null
    let currentTime: string | null = null
    let proofNote: string | null = null
    try {
      const text = await request.text()
      if (text) {
        const parsed = completeBodySchema.safeParse(JSON.parse(text))
        if (parsed.success && parsed.data) {
          statDate = parsed.data.stat_date || null
          currentTime = parsed.data.current_time || null
          proofNote = parsed.data.proof_note || null
        }
      }
    } catch {
      // Optional body; ignore malformed/empty body and fall back to server date
    }

    const taskId = idValidation.data
    const admin = createAdminClient()

    // Execute atomic completion procedure with row locking
    let { data, error: rpcError } = await admin.rpc('complete_task_secure', {
      p_task_id: taskId,
      p_user_id: user.id,
      p_stat_date: statDate,
    })

    // Backward-compatible fallback if DB still has the 2-arg RPC signature
    if (
      rpcError &&
      (rpcError.code === 'PGRST202' || rpcError.message.includes('Could not find the function'))
    ) {
      const retry = await admin.rpc('complete_task_secure', {
        p_task_id: taskId,
        p_user_id: user.id,
      })
      data = retry.data
      rpcError = retry.error
    }

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 })
    }

    const effectiveDate = statDate || new Date().toISOString().split('T')[0]
    const effectiveTime = currentTime || new Date().toISOString().slice(11, 16)

    // Fetch task details for Combo Multiplier, Boss Bet settlement, and Proof Diary
    const { data: taskRow } = await admin
      .from('tasks')
      .select('id, title, points, scheduled_date, start_time, end_time')
      .eq('id', taskId)
      .eq('user_id', user.id)
      .maybeSingle()

    const state = readGamificationState(user.user_metadata)
    let comboResult = {
      onTime: false,
      nextComboCount: state.combo_date === effectiveDate ? state.combo_count : 0,
      multiplier: 1,
      bonusPoints: 0,
    }
    let betOutcome: { status: 'won' | 'lost'; stake: number; payout: number } | null = null
    let nextDiary = state.proof_diary
    let nextBets = state.active_bets

    if (taskRow) {
      comboResult = evaluateOnTimeCombo({
        scheduledDate: taskRow.scheduled_date,
        localToday: effectiveDate,
        startTime: taskRow.start_time,
        endTime: taskRow.end_time,
        currentTimeHHMM: effectiveTime,
        prevComboDate: state.combo_date,
        prevComboCount: state.combo_count,
        basePoints: taskRow.points,
      })

      if (comboResult.bonusPoints > 0) {
        await creditBonusPointsServer({
          userId: user.id,
          points: comboResult.bonusPoints,
          statDate: effectiveDate,
          ledgerType: 'task_earn',
          note: `Focus Combo ${comboResult.multiplier}x Bonus: ${taskRow.title}`,
          addToDailyStats: true,
        })
      }

      // Settle Boss Bet if active on this quest
      const betIndex = state.active_bets.findIndex(
        (b) => b.task_id === taskId && b.status === 'active'
      )
      if (betIndex >= 0) {
        const targetBet = state.active_bets[betIndex]
        const expired = isBetDeadlineExpired(targetBet, effectiveDate, effectiveTime)
        if (!expired) {
          await creditBonusPointsServer({
            userId: user.id,
            points: targetBet.payout_points,
            statDate: effectiveDate,
            ledgerType: 'login_bonus',
            note: `Boss Bet WON (1.5x): ${taskRow.title}`,
            addToDailyStats: true,
          })
          nextBets = state.active_bets.map((b, i) =>
            i === betIndex ? { ...b, status: 'won' as const } : b
          )
          betOutcome = {
            status: 'won',
            stake: targetBet.stake_points,
            payout: targetBet.payout_points,
          }
        } else {
          nextBets = state.active_bets.map((b, i) =>
            i === betIndex ? { ...b, status: 'lost' as const } : b
          )
          betOutcome = {
            status: 'lost',
            stake: targetBet.stake_points,
            payout: 0,
          }
        }
      }

      // Append 10-Second AI Proof Check-In entry if provided
      if (proofNote && proofNote.trim().length > 0) {
        const entry: ProofDiaryEntry = {
          id: `${taskRow.id}_${Date.now()}`,
          task_id: taskRow.id,
          title: taskRow.title,
          points: taskRow.points,
          note: proofNote.trim().slice(0, 240),
          date: effectiveDate,
          created_at: new Date().toISOString(),
        }
        nextDiary = [entry, ...state.proof_diary].slice(0, 60)
      }

      const earnedForRepay =
        taskRow.points +
        comboResult.bonusPoints +
        (betOutcome?.status === 'won' ? betOutcome.payout : 0)

      const loanOutcome = await applyAutoLoanRepaymentServer({
        userId: user.id,
        incomingPoints: earnedForRepay,
        currentLoan: state.active_loan,
      })

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          gamification: {
            ...state,
            combo_date: effectiveDate,
            combo_count: comboResult.nextComboCount,
            active_bets: nextBets,
            proof_diary: nextDiary,
            active_loan: loanOutcome.nextLoan,
          },
        },
      })

      const basePayload =
        data && typeof data === 'object' ? (data as Record<string, unknown>) : {}

      return NextResponse.json({
        ...basePayload,
        combo_count: comboResult.nextComboCount,
        combo_multiplier: comboResult.multiplier,
        combo_bonus_points: comboResult.bonusPoints,
        bet_outcome: betOutcome,
        proof_saved: Boolean(proofNote && proofNote.trim().length > 0),
        loan_repayment:
          loanOutcome.paid > 0
            ? {
                paid: loanOutcome.paid,
                remaining_owed: loanOutcome.remainingOwed,
                cleared: loanOutcome.cleared,
              }
            : null,
      })
    }

    const basePayload =
      data && typeof data === 'object' ? (data as Record<string, unknown>) : {}

    return NextResponse.json({
      ...basePayload,
      combo_count: comboResult.nextComboCount,
      combo_multiplier: comboResult.multiplier,
      combo_bonus_points: comboResult.bonusPoints,
      bet_outcome: betOutcome,
      proof_saved: Boolean(proofNote && proofNote.trim().length > 0),
      loan_repayment: null,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
