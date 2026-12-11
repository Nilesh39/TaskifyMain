import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { readGamificationState } from '@/lib/gamification-server'
import { isStoreFrozenByLoan } from '@/lib/gamification-shared'

export async function POST(request: Request) {
  try {
    const userClient = await createClient()
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to purchase reward' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { minutes, cost } = body

    if (!minutes || typeof minutes !== 'number' || minutes <= 0) {
      return NextResponse.json(
        { error: 'Invalid or missing minutes parameter' },
        { status: 400 }
      )
    }

    if (typeof cost !== 'number' || cost < 0) {
      return NextResponse.json(
        { error: 'Invalid or missing cost parameter' },
        { status: 400 }
      )
    }

    // Anti-Cheat: Execute atomic purchase via Service Role
    const state = readGamificationState(user.user_metadata)
    if (isStoreFrozenByLoan(state.active_loan)) {
      return NextResponse.json(
        {
          error: `Reward Store is FROZEN! Repay your remaining ${state.active_loan?.remaining_owed} pts Point Loan debt first.`,
        },
        { status: 400 }
      )
    }

    const adminClient = createAdminClient()

    const { data, error: rpcError } = await adminClient.rpc('unlock_reward_secure', {
      p_user_id: user.id,
      p_minutes: minutes,
      p_mode: 'inventory',
    })

    if (rpcError) {
      return NextResponse.json(
        { error: rpcError.message || 'Reward purchase failed' },
        { status: 400 }
      )
    }

    if (state.active_loan && state.active_loan.remaining_owed > 0 && !state.active_loan.unlocked_during_loan) {
      await adminClient.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          gamification: {
            ...state,
            active_loan: {
              ...state.active_loan,
              unlocked_during_loan: true,
            },
          },
        },
      })
    }

    return NextResponse.json({
      success: true,
      result: data,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
