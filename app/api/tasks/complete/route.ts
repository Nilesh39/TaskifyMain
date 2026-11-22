import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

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

    return NextResponse.json({
      success: true,
      result: data,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
