import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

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

    return NextResponse.json(data)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
