export type GuardRuleMode = 'pass_only' | 'quota_or_pass'

export const ANDROID_APP_PRESETS = [
  {
    name: 'YouTube',
    packageName: 'com.google.android.youtube',
    category: 'Video',
  },
  {
    name: 'Instagram',
    packageName: 'com.instagram.android',
    category: 'Social',
  },
  {
    name: 'Discord',
    packageName: 'com.discord',
    category: 'Chat',
  },
  {
    name: 'Reddit',
    packageName: 'com.reddit.frontpage',
    category: 'Social',
  },
  {
    name: 'X (Twitter)',
    packageName: 'com.twitter.android',
    category: 'Social',
  },
  {
    name: 'Netflix',
    packageName: 'com.netflix.mediaclient',
    category: 'Streaming',
  },
  {
    name: 'BGMI / PUBG',
    packageName: 'com.pubg.imobile',
    category: 'Gaming',
  },
  {
    name: 'Steam Mobile',
    packageName: 'com.valvesoftware.android.steam.community',
    category: 'Gaming',
  },
] as const

export const ANDROID_PACKAGE_REGEX = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/

export function evaluateGuardLockState(params: {
  enabled: boolean
  ruleMode: GuardRuleMode
  blockedPackagesCount: number
  hasActivePass: boolean
  dailyPoints: number
}): { locked: boolean; reason: string } {
  if (!params.enabled) {
    return { locked: false, reason: 'Guard is turned off' }
  }
  if (params.blockedPackagesCount === 0) {
    return { locked: false, reason: 'No apps selected to lock' }
  }
  if (params.hasActivePass) {
    return { locked: false, reason: 'Unlocked by active Reward Store pass' }
  }
  if (params.ruleMode === 'quota_or_pass' && params.dailyPoints >= 40) {
    return { locked: false, reason: 'Unlocked by completing today’s 40-pt Energy Bar' }
  }
  return {
    locked: true,
    reason:
      params.ruleMode === 'quota_or_pass'
        ? `Locked until you reach 40 pts today (${params.dailyPoints}/40) or activate a Reward Store pass.`
        : 'Locked until you activate a timed Reward Store pass.',
  }
}
