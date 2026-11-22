import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to create task' },
        { status: 401 }
      )
    }

    const body = await request.json()
    const { title, points, scheduledDate, startTime, endTime } = body

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json(
        { error: 'Task title is required' },
        { status: 400 }
      )
    }

    const pointsNum = Number(points)
    if (!pointsNum || pointsNum <= 0) {
      return NextResponse.json(
        { error: 'Points must be a positive integer' },
        { status: 400 }
      )
    }

    const dateVal = scheduledDate || new Date().toISOString().split('T')[0]

    // Insert task conforming to RLS (status must be 'active', completed_at null)
    const { data, error } = await supabase
      .from('tasks')
      .insert({
        user_id: user.id,
        title: title.trim(),
        points: pointsNum,
        scheduled_date: dateVal,
        start_time: startTime || null,
        end_time: endTime || null,
        status: 'active',
      })
      .select()
      .single()

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    return NextResponse.json({ success: true, task: data })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
