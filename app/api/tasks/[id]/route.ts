import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const uuidSchema = z.string().uuid('Invalid task ID format (UUID expected)')

const updateTaskSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, 'Task title cannot be empty')
      .max(255, 'Task title cannot exceed 255 characters')
      .optional(),
    points: z
      .number()
      .int('Points must be an integer')
      .min(1, 'Points must be greater than 0')
      .max(100, 'Points cannot exceed 100')
      .optional(),
    scheduled_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'scheduled_date must be in YYYY-MM-DD format')
      .optional(),
    start_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/, 'start_time must be HH:MM or HH:MM:SS')
      .optional(),
    end_time: z
      .string()
      .regex(/^([01]\d|2[0-3]):([0-5]\d)(:([0-5]\d))?$/, 'end_time must be HH:MM or HH:MM:SS')
      .optional(),
    status: z.enum(['active', 'completed'] as const).optional(),
  })
  .refine(
    (data) =>
      !(data.start_time && data.end_time) ||
      data.end_time.slice(0, 5) > data.start_time.slice(0, 5),
    {
      message: 'End time must be after start time',
      path: ['end_time'],
    }
  )

interface RouteParams {
  params: Promise<{ id: string }>
}

// PATCH /api/tasks/[id]: Edit task (supports both active and completed tasks with atomic reversal)
export async function PATCH(request: Request, { params }: RouteParams) {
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

    const taskId = idValidation.data

    const body = await request.json()
    const bodyValidation = updateTaskSchema.safeParse(body)
    if (!bodyValidation.success) {
      return handleZodError(bodyValidation.error)
    }

    const { title, points, scheduled_date, start_time, end_time, status } = bodyValidation.data

    const admin = createAdminClient()
    const { data, error: rpcError } = await admin.rpc('update_task_secure', {
      p_task_id: taskId,
      p_user_id: user.id,
      p_title: title ?? null,
      p_points: points ?? null,
      p_scheduled_date: scheduled_date ?? null,
      p_start_time: start_time ?? null,
      p_end_time: end_time ?? null,
      p_status: status ?? null,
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

// DELETE /api/tasks/[id]: Delete task (supports both active and completed tasks with atomic reversal)
export async function DELETE(request: Request, { params }: RouteParams) {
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

    const taskId = idValidation.data
    const admin = createAdminClient()

    const { data, error: rpcError } = await admin.rpc('delete_task_secure', {
      p_task_id: taskId,
      p_user_id: user.id,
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
