import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const cancelSessionSchema = z.object({
  sessionId: z.string().uuid('Invalid sessionId format (UUID expected)'),
})

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const validation = cancelSessionSchema.safeParse(body)
    if (!validation.success) {
      return handleZodError(validation.error)
    }

    const { sessionId } = validation.data
    const admin = createAdminClient()

    // Atomically cancel session with smart refund formula and row locking
    const { data, error: rpcError } = await admin.rpc('cancel_session_secure', {
      p_user_id: user.id,
      p_session_id: sessionId,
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
