import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const uuidSchema = z.string().uuid('Invalid inventory ID format (UUID expected)')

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

    const inventoryId = idValidation.data
    const admin = createAdminClient()

    // Atomically convert inventory item to running session (blocks if another session is running)
    const { data, error: rpcError } = await admin.rpc('use_inventory_secure', {
      p_user_id: user.id,
      p_inventory_id: inventoryId,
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
