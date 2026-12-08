import crypto from 'node:crypto'
import {
  ANDROID_APP_PRESETS,
  ANDROID_PACKAGE_REGEX,
  evaluateGuardLockState,
  type GuardRuleMode,
} from './guard-shared.ts'

export {
  ANDROID_APP_PRESETS,
  ANDROID_PACKAGE_REGEX,
  evaluateGuardLockState,
}
export type { GuardRuleMode }

export interface AndroidGuardConfig {
  enabled: boolean
  rule_mode: GuardRuleMode
  blocked_packages: string[]
  guard_token_hash: string | null
  token_created_at: string | null
}

export function readAndroidGuardConfig(
  userMetadata: Record<string, unknown> | undefined
): AndroidGuardConfig {
  const raw =
    userMetadata && typeof userMetadata.android_guard === 'object' && userMetadata.android_guard
      ? (userMetadata.android_guard as Record<string, unknown>)
      : {}

  const enabled = typeof raw.enabled === 'boolean' ? raw.enabled : false
  const ruleMode: GuardRuleMode =
    raw.rule_mode === 'quota_or_pass' ? 'quota_or_pass' : 'pass_only'
  const blockedPackages = Array.isArray(raw.blocked_packages)
    ? Array.from(
        new Set(
          raw.blocked_packages
            .filter((p): p is string => typeof p === 'string' && ANDROID_PACKAGE_REGEX.test(p.trim()))
            .map((p) => p.trim())
        )
      ).slice(0, 40)
    : ['com.google.android.youtube', 'com.instagram.android']

  const guardTokenHash =
    typeof raw.guard_token_hash === 'string' && raw.guard_token_hash.length === 64
      ? raw.guard_token_hash
      : null

  const tokenCreatedAt =
    typeof raw.token_created_at === 'string' ? raw.token_created_at : null

  return {
    enabled,
    rule_mode: ruleMode,
    blocked_packages: blockedPackages,
    guard_token_hash: guardTokenHash,
    token_created_at: tokenCreatedAt,
  }
}

export function hashGuardToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex')
}

export function createGuardToken(userId: string): { rawToken: string; hash: string } {
  const secret = crypto.randomBytes(20).toString('hex')
  const rawToken = `tk_${userId}_${secret}`
  return {
    rawToken,
    hash: hashGuardToken(rawToken),
  }
}

export function parseGuardBearerToken(
  authHeader: string | null
): { userId: string; rawToken: string } | null {
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null
  const token = authHeader.slice(7).trim()
  const match = token.match(
    /^tk_([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})_([0-9a-f]{40})$/i
  )
  if (!match) return null
  return { userId: match[1], rawToken: token }
}

export function verifyGuardTokenHash(rawToken: string, expectedHash: string | null): boolean {
  if (!expectedHash || expectedHash.length !== 64) return false
  const actualHash = hashGuardToken(rawToken)
  const a = Buffer.from(actualHash, 'hex')
  const b = Buffer.from(expectedHash, 'hex')
  if (a.length !== b.length) return false
  return crypto.timingSafeEqual(a, b)
}
