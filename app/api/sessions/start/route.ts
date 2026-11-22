import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

export async function POST(request: Request) {
  try {
    const userClient = await createClient()
    const {
      data: { user },
      error: authError,
    } = await userClient.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to start session' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { inventoryId } = body

    if (!inventoryId) {
      return NextResponse.json(
        { error: 'Missing inventoryId parameter' },
        { status: 400 }
      )
    }

    // Anti-Cheat: Execute atomic session start via Service Role
    const adminClient = createAdminClient()

    const { data, error: rpcError } = await adminClient.rpc('start_session_secure', {
      p_user_id: user.id,
      p_inventory_id: inventoryId,
    })

    if (rpcError) {
      return NextResponse.json(
        { error: rpcError.message || 'Session activation failed' },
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
