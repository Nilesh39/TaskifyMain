import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  evaluateGuardLockState,
  parseGuardBearerToken,
  readAndroidGuardConfig,
  verifyGuardTokenHash,
} from '@/lib/guard'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const admin = createAdminClient()
    let targetUserId: string | null = null
    let userMetadata: Record<string, unknown> | undefined

    // 1. Check Bearer Guard Token (used by native Android Companion App)
    const bearer = parseGuardBearerToken(request.headers.get('authorization'))
    if (bearer) {
      const { data, error } = await admin.auth.admin.getUserById(bearer.userId)
      if (error || !data?.user) {
        return NextResponse.json({ error: 'Invalid Guard token' }, { status: 401 })
      }
      const config = readAndroidGuardConfig(data.user.user_metadata)
      if (!verifyGuardTokenHash(bearer.rawToken, config.guard_token_hash)) {
        return NextResponse.json({ error: 'Guard token expired or revoked' }, { status: 401 })
      }
      targetUserId = data.user.id
      userMetadata = data.user.user_metadata
    } else {
      // 2. Fallback to authenticated Supabase web session
      const { user, error: authError } = await getAuthenticatedUser()
      if (authError || !user) {
        return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
      }
      targetUserId = user.id
      userMetadata = user.user_metadata
    }

    const { searchParams } = new URL(request.url)
    const localDateParam = searchParams.get('local_date')
    const todayStr =
      localDateParam && /^\d{4}-\d{2}-\d{2}$/.test(localDateParam)
        ? localDateParam
        : new Date().toISOString().split('T')[0]

    const config = readAndroidGuardConfig(userMetadata)

    const [sessionRpc, dailyStatRes] = await Promise.all([
      admin.rpc('get_active_session_secure', { p_user_id: targetUserId }),
      admin
        .from('daily_stats')
        .select('points_earned, target_met')
        .eq('user_id', targetUserId)
        .eq('stat_date', todayStr)
        .maybeSingle(),
    ])

    const sessionData = sessionRpc.data as
      | {
          session?: { status?: string; ends_at?: string; total_minutes?: number } | null
          server_now?: string
          remaining_seconds?: number
        }
      | null

    const activeSession = sessionData?.session
    const hasActivePass = Boolean(activeSession && activeSession.status === 'running')
    const unlockExpiresAt = hasActivePass ? activeSession?.ends_at || null : null
    const remainingSeconds = hasActivePass ? Number(sessionData?.remaining_seconds ?? 0) : 0
    const dailyPoints = dailyStatRes.data?.points_earned ?? 0

    const lockEval = evaluateGuardLockState({
      enabled: config.enabled,
      ruleMode: config.rule_mode,
      blockedPackagesCount: config.blocked_packages.length,
      hasActivePass,
      dailyPoints,
    })

    return NextResponse.json({
      locked: lockEval.locked,
      reason: lockEval.reason,
      enabled: config.enabled,
      rule_mode: config.rule_mode,
      blocked_packages: config.blocked_packages,
      has_active_pass: hasActivePass,
      unlock_expires_at: unlockExpiresAt,
      remaining_seconds: remainingSeconds,
      daily_points: dailyPoints,
      daily_target_met: dailyPoints >= 40,
      server_now: sessionData?.server_now || new Date().toISOString(),
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
