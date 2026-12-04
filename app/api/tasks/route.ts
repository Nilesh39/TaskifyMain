import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

const createTaskSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Task title cannot be empty')
    .max(255, 'Task title cannot exceed 255 characters'),
  points: z
    .number()
    .int('Points must be an integer')
    .positive('Points must be greater than 0'),
  scheduled_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'scheduled_date must be in YYYY-MM-DD format'),
  start_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/, 'start_time must be HH:MM or HH:MM:SS')
    .nullable()
    .optional(),
  end_time: z
    .string()
    .regex(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/, 'end_time must be HH:MM or HH:MM:SS')
    .nullable()
    .optional(),
  local_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, 'local_date must be in YYYY-MM-DD format')
    .optional(),
})

// GET /api/tasks: List tasks for the authenticated user
export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const dateParam = searchParams.get('date')
    const statusParam = searchParams.get('status')

    const supabase = await createClient()
    let query = supabase
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .order('scheduled_date', { ascending: true })
      .order('created_at', { ascending: false })

    if (dateParam) {
      query = query.eq('scheduled_date', dateParam)
    }
    if (statusParam && (statusParam === 'active' || statusParam === 'completed')) {
      query = query.eq('status', statusParam)
    }

    const { data, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ tasks: data || [] })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

// POST /api/tasks: Create a task and evaluate daily planning bonus
export async function POST(request: Request) {
  try {
    // 1. Authenticate user
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    // 2. Validate input with Zod
    const body = await request.json()
    const parseResult = createTaskSchema.safeParse(body)
    if (!parseResult.success) {
      return handleZodError(parseResult.error)
    }

    const { title, points, scheduled_date, start_time, end_time, local_date } = parseResult.data

    // 3. Execute atomic RPC procedure using Supabase Service Role client
    // This locks rows, checks the 5-task daily bonus threshold, updates balance/level,
    // and records login_bonus in wallet_ledger atomically.
    const admin = createAdminClient()
    let { data, error: rpcError } = await admin.rpc('create_task_with_bonus', {
      p_user_id: user.id,
      p_title: title,
      p_points: points,
      p_scheduled_date: scheduled_date,
      p_start_time: start_time || null,
      p_end_time: end_time || null,
      p_local_date: local_date || null,
    })

    // Backward-compatible fallback if DB still has the 6-arg RPC signature
    if (
      rpcError &&
      (rpcError.code === 'PGRST202' || rpcError.message.includes('Could not find the function'))
    ) {
      const retry = await admin.rpc('create_task_with_bonus', {
        p_user_id: user.id,
        p_title: title,
        p_points: points,
        p_scheduled_date: scheduled_date,
        p_start_time: start_time || null,
        p_end_time: end_time || null,
      })
      data = retry.data
      rpcError = retry.error
    }

    if (rpcError) {
      return NextResponse.json({ error: rpcError.message }, { status: 400 })
    }

    return NextResponse.json(data, { status: 201 })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
