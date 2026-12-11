import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { readGamificationState } from '@/lib/gamification-server'
import { isStoreFrozenByLoan } from '@/lib/gamification-shared'

const topUpSchema = z.object({
  sessionId: z.string().uuid('Invalid sessionId format (UUID expected)'),
  extraMinutes: z
    .number()
    .int('extraMinutes must be an integer')
    .positive('extraMinutes must be greater than 0'),
})

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validation = topUpSchema.safeParse(body)
    if (!validation.success) {
      return handleZodError(validation.error)
    }

    const { sessionId, extraMinutes } = validation.data
    const state = readGamificationState(user.user_metadata)
    if (isStoreFrozenByLoan(state.active_loan)) {
      return NextResponse.json(
        {
          error: `Store & session top-ups are FROZEN until you repay your ${state.active_loan?.remaining_owed} pts loan debt!`,
        },
        { status: 400 }
      )
    }

    const admin = createAdminClient()

    // Atomically top up running session with 50% bulk discount logic and row locking
    const { data, error: rpcError } = await admin.rpc('top_up_session_secure', {
      p_user_id: user.id,
      p_session_id: sessionId,
      p_extra_minutes: extraMinutes,
    })

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 })
    }

    if (state.active_loan && state.active_loan.remaining_owed > 0 && !state.active_loan.unlocked_during_loan) {
      await admin.auth.admin.updateUserById(user.id, {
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

    return NextResponse.json(data)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
