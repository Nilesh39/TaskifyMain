import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import { addDaysToDateString } from '@/lib/ai-scheduling'

const SHIELD_COST = 30

const restPostSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('buy_shield'),
  }),
  z.object({
    action: z.literal('activate_rest_day'),
    local_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'local_date must be YYYY-MM-DD'),
  }),
  z.object({
    action: z.literal('log_break'),
    minutes: z.number().int().min(1).max(120),
  }),
])

export interface RestMetadataState {
  streak_shields: number
  rest_days: string[]
  rest_sessions_count: number
  rest_minutes_total: number
}

function readRestMeta(userMetadata: Record<string, unknown> | undefined): RestMetadataState {
  const raw = userMetadata || {}
  const shields =
    typeof raw.streak_shields === 'number' && Number.isFinite(raw.streak_shields)
      ? Math.max(0, Math.floor(raw.streak_shields))
      : 0
  const restDays = Array.isArray(raw.rest_days)
    ? Array.from(
        new Set(
          raw.rest_days
            .filter((d): d is string => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d))
        )
      ).sort()
    : []
  const count =
    typeof raw.rest_sessions_count === 'number' && Number.isFinite(raw.rest_sessions_count)
      ? Math.max(0, Math.floor(raw.rest_sessions_count))
      : 0
  const mins =
    typeof raw.rest_minutes_total === 'number' && Number.isFinite(raw.rest_minutes_total)
      ? Math.max(0, Math.floor(raw.rest_minutes_total))
      : 0

  return {
    streak_shields: shields,
    rest_days: restDays,
    rest_sessions_count: count,
    rest_minutes_total: mins,
  }
}

function hasFreeWeeklyRestAvailable(restDays: string[], localDate: string): boolean {
  const sevenDaysAgo = addDaysToDateString(localDate, -6)
  return !restDays.some((d) => d >= sevenDaysAgo && d <= localDate)
}

export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const today =
      searchParams.get('local_date') || new Date().toISOString().split('T')[0]

    const meta = readRestMeta(user.user_metadata)
    return NextResponse.json({
      ...meta,
      shield_cost: SHIELD_COST,
      free_weekly_available: hasFreeWeeklyRestAvailable(meta.rest_days, today),
      is_today_rest: meta.rest_days.includes(today),
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = restPostSchema.safeParse(body)
    if (!parsed.success) {
      return handleZodError(parsed.error)
    }

    const admin = createAdminClient()
    const currentMeta = readRestMeta(user.user_metadata)
    const payload = parsed.data

    if (payload.action === 'buy_shield') {
      const { data: profile, error: profErr } = await admin
        .from('profiles')
        .select('wallet_balance')
        .eq('id', user.id)
        .single()

      if (profErr || !profile) {
        return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
      }
      if (profile.wallet_balance < SHIELD_COST) {
        return NextResponse.json(
          { error: `Need ${SHIELD_COST} pts to unlock a Streak Shield (you have ${profile.wallet_balance} pts).` },
          { status: 400 }
        )
      }

      const newBalance = profile.wallet_balance - SHIELD_COST
      const { data: updatedRows, error: updateErr } = await admin
        .from('profiles')
        .update({
          wallet_balance: newBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)
        .gte('wallet_balance', SHIELD_COST)
        .select('wallet_balance')

      if (updateErr || !updatedRows || updatedRows.length === 0) {
        return NextResponse.json(
          { error: updateErr?.message || 'Insufficient wallet balance' },
          { status: 400 }
        )
      }

      await admin.from('wallet_ledger').insert({
        user_id: user.id,
        type: 'reward_spend',
        amount: -SHIELD_COST,
        balance_after: newBalance,
        note: 'Purchased Streak Shield (Rest Day Protection)',
      })

      const nextShields = currentMeta.streak_shields + 1
      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          streak_shields: nextShields,
        },
      })

      return NextResponse.json({
        success: true,
        streak_shields: nextShields,
        wallet_balance: newBalance,
      })
    }

    if (payload.action === 'activate_rest_day') {
      const targetDate = payload.local_date
      const serverToday = new Date().toISOString().split('T')[0]
      const minDate = addDaysToDateString(serverToday, -1)
      const maxDate = addDaysToDateString(serverToday, 1)
      if (targetDate < minDate || targetDate > maxDate) {
        return NextResponse.json(
          { error: 'Rest Day can only be activated for today.' },
          { status: 400 }
        )
      }

      if (currentMeta.rest_days.includes(targetDate)) {
        return NextResponse.json({
          success: true,
          already_active: true,
          used_free_weekly: false,
          ...currentMeta,
        })
      }

      const freeWeekly = hasFreeWeeklyRestAvailable(currentMeta.rest_days, targetDate)
      if (!freeWeekly && currentMeta.streak_shields <= 0) {
        return NextResponse.json(
          {
            error:
              'Weekly free Rest Day already used. Unlock a Streak Shield (30 pts) to protect another rest day.',
          },
          { status: 400 }
        )
      }

      const nextShields = freeWeekly
        ? currentMeta.streak_shields
        : Math.max(0, currentMeta.streak_shields - 1)
      const nextRestDays = [...currentMeta.rest_days, targetDate].slice(-90)

      await admin.auth.admin.updateUserById(user.id, {
        user_metadata: {
          ...user.user_metadata,
          streak_shields: nextShields,
          rest_days: nextRestDays,
        },
      })

      return NextResponse.json({
        success: true,
        used_free_weekly: freeWeekly,
        streak_shields: nextShields,
        rest_days: nextRestDays,
        rest_sessions_count: currentMeta.rest_sessions_count,
        rest_minutes_total: currentMeta.rest_minutes_total,
      })
    }

    // action === 'log_break'
    const nextCount = currentMeta.rest_sessions_count + 1
    const nextMinutes = currentMeta.rest_minutes_total + payload.minutes

    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        rest_sessions_count: nextCount,
        rest_minutes_total: nextMinutes,
      },
    })

    return NextResponse.json({
      success: true,
      rest_sessions_count: nextCount,
      rest_minutes_total: nextMinutes,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
