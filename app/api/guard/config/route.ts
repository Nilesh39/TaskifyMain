import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'
import {
  ANDROID_PACKAGE_REGEX,
  createGuardToken,
  readAndroidGuardConfig,
} from '@/lib/guard'

const updateConfigSchema = z.object({
  enabled: z.boolean().optional(),
  rule_mode: z.enum(['pass_only', 'quota_or_pass']).optional(),
  blocked_packages: z
    .array(z.string().trim().regex(ANDROID_PACKAGE_REGEX, 'Invalid Android package name'))
    .max(40)
    .optional(),
  regenerate_token: z.boolean().optional(),
})

export async function GET() {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const config = readAndroidGuardConfig(user.user_metadata)
    return NextResponse.json({
      enabled: config.enabled,
      rule_mode: config.rule_mode,
      blocked_packages: config.blocked_packages,
      has_token: Boolean(config.guard_token_hash),
      token_created_at: config.token_created_at,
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
    const parsed = updateConfigSchema.safeParse(body)
    if (!parsed.success) {
      return handleZodError(parsed.error)
    }

    const current = readAndroidGuardConfig(user.user_metadata)
    let rawToken: string | null = null
    let nextHash = current.guard_token_hash
    let nextTokenCreatedAt = current.token_created_at

    if (parsed.data.regenerate_token || !nextHash) {
      const generated = createGuardToken(user.id)
      rawToken = generated.rawToken
      nextHash = generated.hash
      nextTokenCreatedAt = new Date().toISOString()
    }

    const nextConfig = {
      enabled: parsed.data.enabled ?? current.enabled,
      rule_mode: parsed.data.rule_mode ?? current.rule_mode,
      blocked_packages: parsed.data.blocked_packages
        ? Array.from(new Set(parsed.data.blocked_packages))
        : current.blocked_packages,
      guard_token_hash: nextHash,
      token_created_at: nextTokenCreatedAt,
    }

    const admin = createAdminClient()
    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        android_guard: nextConfig,
      },
    })

    return NextResponse.json({
      success: true,
      enabled: nextConfig.enabled,
      rule_mode: nextConfig.rule_mode,
      blocked_packages: nextConfig.blocked_packages,
      has_token: Boolean(nextConfig.guard_token_hash),
      token_created_at: nextConfig.token_created_at,
      new_token: rawToken,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
