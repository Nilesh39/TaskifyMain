import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  applyAutoLoanRepaymentServer,
  readGamificationState,
} from '@/lib/gamification-server'

export async function POST(request: Request) {
  try {
    // 1. Authenticate the caller using user session cookies
    const userClient = await createClient()
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to complete task' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { taskId } = body

    if (!taskId) {
      return NextResponse.json(
        { error: 'Missing taskId parameter' },
        { status: 400 }
      )
    }

    // 2. Anti-Cheat Enforcement:
    // Execute atomic stored procedure using Supabase Service Role client.
    // This locks rows, verifies ownership, updates balance/level, logs to immutable ledger,
    // and upserts daily stats in a single ACID transaction.
    const adminClient = createAdminClient()

    const { data, error: rpcError } = await adminClient.rpc('complete_task_secure', {
      p_task_id: taskId,
      p_user_id: user.id,
    })

    if (rpcError) {
      return NextResponse.json(
        { error: rpcError.message || 'Failed to complete task' },
        { status: 400 }
      )
    }

    const state = readGamificationState(user.user_metadata)
    let loanRepayment = null
    if (state.active_loan && state.active_loan.remaining_owed > 0) {
      const { data: taskRow } = await adminClient
        .from('tasks')
        .select('points')
        .eq('id', taskId)
        .eq('user_id', user.id)
        .maybeSingle()

      if (taskRow && taskRow.points > 0) {
        const loanOutcome = await applyAutoLoanRepaymentServer({
          userId: user.id,
          incomingPoints: taskRow.points,
          currentLoan: state.active_loan,
        })
        await adminClient.auth.admin.updateUserById(user.id, {
          user_metadata: {
            ...user.user_metadata,
            gamification: {
              ...state,
              active_loan: loanOutcome.nextLoan,
            },
          },
        })
        if (loanOutcome.paid > 0) {
          loanRepayment = {
            paid: loanOutcome.paid,
            remaining_owed: loanOutcome.remainingOwed,
            cleared: loanOutcome.cleared,
          }
        }
      }
    }

    return NextResponse.json({
      success: true,
      result: data,
      loan_repayment: loanRepayment,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
