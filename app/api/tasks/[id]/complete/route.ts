import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const uuidSchema = z.string().uuid('Invalid task ID format (UUID expected)')
const completeBodySchema = z
  .object({
    stat_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'stat_date must be YYYY-MM-DD')
      .optional(),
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
    try {
      const text = await request.text()
      if (text) {
        const parsed = completeBodySchema.safeParse(JSON.parse(text))
        if (parsed.success && parsed.data?.stat_date) {
          statDate = parsed.data.stat_date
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

    return NextResponse.json(data)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
