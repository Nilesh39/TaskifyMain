import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const resetProgressSchema = z.object({
  mode: z.enum(['stats_only', 'full_wipe']).default('stats_only'),
  confirm: z.literal('RESET'),
})

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: authError || 'Unauthorized: Valid session required' },
        { status: 401 }
      )
    }

    let body: unknown
    try {
      body = await request.json()
    } catch {
      return NextResponse.json({ error: 'Invalid JSON request body' }, { status: 400 })
    }

    const parsed = resetProgressSchema.safeParse(body)
    if (!parsed.success) {
      return handleZodError(parsed.error)
    }

    const { mode } = parsed.data
    const admin = createAdminClient()
    const nowIso = new Date().toISOString()

    // Reset primary progression & wallet tables strictly for this authenticated user
    const deleteResults = await Promise.all([
      admin.from('daily_stats').delete().eq('user_id', user.id),
      admin.from('wallet_ledger').delete().eq('user_id', user.id),
      admin.from('inventory').delete().eq('user_id', user.id),
      admin.from('active_sessions').delete().eq('user_id', user.id),
    ])

    for (const res of deleteResults) {
      if (res.error) {
        return NextResponse.json(
          { error: `Failed clearing progress records: ${res.error.message}` },
          { status: 500 }
        )
      }
    }

    if (mode === 'full_wipe') {
      const { error: tasksErr } = await admin.from('tasks').delete().eq('user_id', user.id)
      if (tasksErr) {
        return NextResponse.json(
          { error: `Failed clearing quests: ${tasksErr.message}` },
          { status: 500 }
        )
      }
    }

    const { data: resetProfile, error: profileErr } = await admin
      .from('profiles')
      .update({
        wallet_balance: 0,
        lifetime_points: 0,
        level: 'Beginner',
        last_bonus_date: null,
        updated_at: nowIso,
      })
      .eq('id', user.id)
      .select('*')
      .single()

    if (profileErr || !resetProfile) {
      return NextResponse.json(
        { error: profileErr?.message || 'Failed resetting profile metrics' },
        { status: 500 }
      )
    }

    // Reset rest & gamification metadata while preserving non-progress keys (e.g. android_guard)
    const { error: metaErr } = await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...(user.user_metadata || {}),
        streak_shields: 0,
        rest_days: [],
        rest_sessions_count: 0,
        rest_minutes_total: 0,
        gamification: {
          combo_date: null,
          combo_count: 0,
          last_chest_date: null,
          last_chest_reward: null,
          active_bets: [],
          proof_diary: [],
          active_loan: null,
        },
      },
    })

    if (metaErr) {
      return NextResponse.json(
        { error: `Failed clearing user progress metadata: ${metaErr.message}` },
        { status: 500 }
      )
    }

    return NextResponse.json({
      success: true,
      mode,
      profile: resetProfile,
      reset_at: nowIso,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
