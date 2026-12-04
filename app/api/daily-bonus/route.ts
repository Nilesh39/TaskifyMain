import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const bodySchema = z
  .object({
    local_date: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
  })
  .optional()

function calculateLevel(lifetimePoints: number): 'Beginner' | 'Pro' | 'Master' {
  if (lifetimePoints > 2000) return 'Master'
  if (lifetimePoints > 500) return 'Pro'
  return 'Beginner'
}

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized: Valid session required to claim bonus' },
        { status: 401 }
      )
    }

    let localDate: string | null = null
    try {
      const text = await request.text()
      if (text) {
        const parsed = bodySchema.safeParse(JSON.parse(text))
        if (parsed.success && parsed.data?.local_date) {
          localDate = parsed.data.local_date
        }
      }
    } catch {
      // Optional body
    }

    const adminClient = createAdminClient()
    const { data, error: rpcError } = await adminClient.rpc('claim_daily_bonus_secure', {
      p_user_id: user.id,
      p_local_date: localDate,
    })

    // Fallback if claim_daily_bonus_secure RPC has not been migrated into DB yet
    if (
      rpcError &&
      (rpcError.code === 'PGRST202' || rpcError.message.includes('Could not find the function'))
    ) {
      const today = localDate || new Date().toISOString().split('T')[0]

      const [{ count }, { data: profile }] = await Promise.all([
        adminClient
          .from('tasks')
          .select('id', { count: 'exact', head: true })
          .eq('user_id', user.id)
          .eq('scheduled_date', today),
        adminClient.from('profiles').select('*').eq('id', user.id).single(),
      ])

      if ((count ?? 0) < 5) {
        return NextResponse.json(
          { error: `Schedule at least 5 quests for today to claim bonus (${count ?? 0}/5)` },
          { status: 400 }
        )
      }

      if (!profile) {
        return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
      }

      if (profile.last_bonus_date && profile.last_bonus_date >= today) {
        return NextResponse.json(
          { error: 'Daily planning bonus already claimed today' },
          { status: 400 }
        )
      }

      const bonusPoints = 10
      const newBalance = profile.wallet_balance + bonusPoints
      const newLifetime = profile.lifetime_points + bonusPoints
      const newLevel = calculateLevel(newLifetime)

      const { error: updateErr } = await adminClient
        .from('profiles')
        .update({
          wallet_balance: newBalance,
          lifetime_points: newLifetime,
          level: newLevel,
          last_bonus_date: today,
          updated_at: new Date().toISOString(),
        })
        .eq('id', user.id)

      if (updateErr) {
        return NextResponse.json({ error: updateErr.message }, { status: 400 })
      }

      await adminClient.from('wallet_ledger').insert({
        user_id: user.id,
        type: 'login_bonus',
        amount: bonusPoints,
        balance_after: newBalance,
        note: 'Daily planning bonus (5+ quests scheduled for today)',
      })

      return NextResponse.json({
        success: true,
        points_awarded: bonusPoints,
        wallet_balance: newBalance,
        lifetime_points: newLifetime,
        level: newLevel,
      })
    }

    if (rpcError) {
      return NextResponse.json(
        { error: rpcError.message || 'Daily bonus claim failed' },
        { status: 400 }
      )
    }

    return NextResponse.json(data)
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
