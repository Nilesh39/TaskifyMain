import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const unlockRewardSchema = z.object({
  minutes: z
    .number()
    .int('minutes must be an integer')
    .positive('minutes must be greater than 0'),
  mode: z.enum(['instant', 'inventory'] as const),
})

export async function POST(request: Request) {
  try {
    // 1. Authenticate user
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    // 2. Validate request body with Zod
    const body = await request.json()
    const validation = unlockRewardSchema.safeParse(body)
    if (!validation.success) {
      return handleZodError(validation.error)
    }

    const { minutes, mode } = validation.data

    // 3. Execute atomic unlock procedure via Service Role client
    // Applies 50% bulk discount if minutes >= 60, locks profile, logs reward_spend in wallet_ledger,
    // and creates either an inventory voucher or a running active_session.
    const admin = createAdminClient()
    const { data, error: rpcError } = await admin.rpc('unlock_reward_secure', {
      p_user_id: user.id,
      p_minutes: minutes,
      p_mode: mode,
    })

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 })
    }

    return NextResponse.json(data)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
