import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createClient } from '@/lib/supabase/server'
import {
  callGeminiJson,
  checkAiRateLimit,
  getCachedAiResponse,
  makeAiCacheKey,
  setCachedAiResponse,
} from '@/lib/ai-server'
import { addDaysToDateString } from '@/lib/ai-scheduling'

const coachRequestSchema = z.object({
  local_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  force_refresh: z.boolean().optional().default(false),
})

interface CoachReport {
  headline: string
  momentum_label: 'Rising' | 'Steady' | 'Needs Spark' | 'On Fire'
  best_focus_window: string
  streak_insight: string
  actionable_tips: string[]
  recommended_quest: {
    title: string
    points: number
    estimated_minutes: number
    reason: string
  }
}

const COACH_SCHEMA = {
  type: 'OBJECT',
  properties: {
    headline: { type: 'STRING' },
    momentum_label: {
      type: 'STRING',
      enum: ['On Fire', 'Rising', 'Steady', 'Needs Spark'],
    },
    best_focus_window: { type: 'STRING' },
    streak_insight: { type: 'STRING' },
    actionable_tips: {
      type: 'ARRAY',
      items: { type: 'STRING' },
    },
    recommended_quest: {
      type: 'OBJECT',
      properties: {
        title: { type: 'STRING' },
        points: { type: 'INTEGER' },
        estimated_minutes: { type: 'INTEGER' },
        reason: { type: 'STRING' },
      },
      required: ['title', 'points', 'estimated_minutes', 'reason'],
    },
  },
  required: [
    'headline',
    'momentum_label',
    'best_focus_window',
    'streak_insight',
    'actionable_tips',
    'recommended_quest',
  ],
}

function getFallbackDate(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`
}

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const rate = checkAiRateLimit(user.id, 'coach', 8, 60_000)
    if (!rate.allowed) {
      return NextResponse.json(
        { error: `Please wait ${rate.retryAfterSeconds}s before refreshing AI insights.` },
        { status: 429, headers: { 'Retry-After': String(rate.retryAfterSeconds) } }
      )
    }

    const body = await request.json().catch(() => ({}))
    const validation = coachRequestSchema.safeParse(body)
    if (!validation.success) {
      return handleZodError(validation.error)
    }

    const localToday = validation.data.local_date || getFallbackDate()
    const forceRefresh = validation.data.force_refresh

    const supabase = await createClient()
    const thirtyDaysAgo = addDaysToDateString(localToday, -30)

    const [profileRes, statsRes, tasksRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('level, lifetime_points, wallet_balance')
        .eq('id', user.id)
        .single(),
      supabase
        .from('daily_stats')
        .select('stat_date, points_earned, target_met')
        .eq('user_id', user.id)
        .gte('stat_date', thirtyDaysAgo)
        .order('stat_date', { ascending: true }),
      supabase
        .from('tasks')
        .select('title, points, scheduled_date, start_time, end_time, status, completed_at')
        .eq('user_id', user.id)
        .gte('scheduled_date', thirtyDaysAgo)
        .order('scheduled_date', { ascending: false })
        .limit(120),
    ])

    const stats = statsRes.data || []
    const tasks = tasksRes.data || []
    const profile = profileRes.data

    // Deterministic telemetry extraction
    const completedTasks = tasks.filter((t) => t.status === 'completed')
    const activeToday = tasks.filter((t) => t.scheduled_date === localToday && t.status === 'active')
    const todayEarned = stats.find((s) => s.stat_date === localToday)?.points_earned ?? 0
    const quotaRemaining = Math.max(0, 40 - todayEarned)

    const totalDaysTracked = Math.max(1, stats.length)
    const successDays = stats.filter((s) => s.target_met || s.points_earned >= 40).length
    const hitRate30d = Math.round((successDays / totalDaysTracked) * 100)

    // Weekday vs weekend hit rate
    let weekdayTotal = 0
    let weekdaySuccess = 0
    let weekendTotal = 0
    let weekendSuccess = 0
    for (const s of stats) {
      const [y, m, d] = s.stat_date.split('-').map(Number)
      const dow = new Date(y, m - 1, d).getDay()
      const met = s.target_met || s.points_earned >= 40
      if (dow === 0 || dow === 6) {
        weekendTotal++
        if (met) weekendSuccess++
      } else {
        weekdayTotal++
        if (met) weekdaySuccess++
      }
    }
    const weekdayRate = weekdayTotal > 0 ? Math.round((weekdaySuccess / weekdayTotal) * 100) : 0
    const weekendRate = weekendTotal > 0 ? Math.round((weekendSuccess / weekendTotal) * 100) : 0

    // Peak focus bucket from start_time (or completed_at hour)
    const buckets: Record<string, number> = {
      'Morning (06:00-11:59)': 0,
      'Afternoon (12:00-16:59)': 0,
      'Evening (17:00-20:59)': 0,
      'Night (21:00-05:59)': 0,
    }
    for (const t of completedTasks) {
      let hour: number | null = null
      if (t.start_time) {
        hour = parseInt(t.start_time.slice(0, 2), 10)
      } else if (t.completed_at) {
        hour = new Date(t.completed_at).getHours()
      }
      if (hour === null || Number.isNaN(hour)) continue
      if (hour >= 6 && hour < 12) buckets['Morning (06:00-11:59)']++
      else if (hour >= 12 && hour < 17) buckets['Afternoon (12:00-16:59)']++
      else if (hour >= 17 && hour < 21) buckets['Evening (17:00-20:59)']++
      else buckets['Night (21:00-05:59)']++
    }
    const sortedBuckets = Object.entries(buckets).sort((a, b) => b[1] - a[1])
    const topBucket =
      sortedBuckets[0] && sortedBuckets[0][1] > 0
        ? sortedBuckets[0][0]
        : 'Morning (09:00-11:30)'

    // Streak calculation (last 30d)
    const recentDates = stats
      .filter((s) => s.target_met || s.points_earned >= 40)
      .map((s) => s.stat_date)
      .sort()
    let currentStreak = 0
    for (let i = 0; i < 30; i++) {
      const checkDate = addDaysToDateString(localToday, -i)
      if (recentDates.includes(checkDate)) {
        currentStreak++
      } else if (i === 0) {
        // Today not met yet — check yesterday streak continuation
        continue
      } else {
        break
      }
    }

    const cacheKey = makeAiCacheKey([
      'coach-v1',
      user.id,
      localToday,
      todayEarned,
      completedTasks.length,
      tasks.length,
    ])
    if (!forceRefresh) {
      const cached = getCachedAiResponse<Record<string, unknown>>(cacheKey)
      if (cached) {
        return NextResponse.json({ ...cached, cached: true })
      }
    }

    const metricsSummary = {
      level: profile?.level ?? 'Beginner',
      lifetime_points: profile?.lifetime_points ?? 0,
      wallet_balance: profile?.wallet_balance ?? 0,
      today_earned: todayEarned,
      quota_remaining_today: quotaRemaining,
      active_quests_remaining_today: activeToday.length,
      completed_quests_30d: completedTasks.length,
      total_quests_30d: tasks.length,
      days_tracked_30d: stats.length,
      days_met_40pt_30d: successDays,
      hit_rate_percent: hitRate30d,
      weekday_hit_rate_percent: weekdayRate,
      weekend_hit_rate_percent: weekendRate,
      peak_focus_window: topBucket,
      current_streak_days: currentStreak,
      recent_completed_titles: completedTasks.slice(0, 6).map((t) => t.title),
    }

    const systemInstruction = `You are the Taskify Gamified Productivity Coach.
Analyze the player's real 30-day metrics and give sharp, encouraging, concrete coaching.
Rules:
- Keep headline under 80 characters.
- momentum_label must be one of: "On Fire", "Rising", "Steady", "Needs Spark".
- best_focus_window should cite their strongest window and why.
- streak_insight should address their weekday vs weekend consistency or 40-pt streak trajectory.
- actionable_tips: 2 or 3 specific, short tips tailored to Taskify's 40-pt daily benchmark and 5-quest (+10 pt) planning bonus.
- recommended_quest: 1 realistic quest they can add to Today right now (5-25 pts, 15-60 mins).`

    const geminiResult = await callGeminiJson<CoachReport>({
      systemInstruction,
      userPrompt: JSON.stringify(metricsSummary),
      responseSchema: COACH_SCHEMA,
      temperature: 0.35,
      tag: 'coach',
    })

    if (geminiResult.ok && geminiResult.data.headline) {
      const d = geminiResult.data
      const report: CoachReport = {
        headline: String(d.headline).trim().slice(0, 100),
        momentum_label: d.momentum_label || 'Steady',
        best_focus_window: String(d.best_focus_window || topBucket).trim().slice(0, 160),
        streak_insight: String(d.streak_insight || '').trim().slice(0, 220),
        actionable_tips: Array.isArray(d.actionable_tips)
          ? d.actionable_tips.slice(0, 3).map((tip) => String(tip).trim().slice(0, 160))
          : [],
        recommended_quest: {
          title: String(d.recommended_quest?.title || 'Focused 30m Power Block')
            .trim()
            .slice(0, 120),
          points: Math.min(25, Math.max(5, Math.round(Number(d.recommended_quest?.points) || 15))),
          estimated_minutes: Math.min(
            90,
            Math.max(15, Math.round(Number(d.recommended_quest?.estimated_minutes) || 30))
          ),
          reason: String(d.recommended_quest?.reason || 'Closes your daily quota gap')
            .trim()
            .slice(0, 180),
        },
      }

      const payload = {
        report,
        metrics: metricsSummary,
        source: 'gemini' as const,
        model: geminiResult.model,
        cached: false,
      }
      setCachedAiResponse(cacheKey, payload, 3 * 60_000)
      return NextResponse.json(payload)
    }

    // Data-driven statistical heuristic fallback
    const momentum: CoachReport['momentum_label'] =
      currentStreak >= 5
        ? 'On Fire'
        : hitRate30d >= 60
        ? 'Rising'
        : tasks.length > 0
        ? 'Steady'
        : 'Needs Spark'

    const weekendGap = weekdayRate - weekendRate
    const streakInsight =
      stats.length === 0
        ? 'Complete your first 40-pt day today to start tracking weekday vs weekend streak velocity.'
        : weekendTotal > 0 && weekendGap >= 20
        ? `Weekdays hit ${weekdayRate}% vs ${weekendRate}% on weekends — schedule two light 15-pt quests on Sat/Sun to protect your streak.`
        : `You hit the 40-pt quota on ${hitRate30d}% of tracked days (${currentStreak}-day active streak). Keep each quest under 45 mins to stay consistent.`

    const tips: string[] = [
      quotaRemaining > 0
        ? `You need ${quotaRemaining} more pts today to turn the Energy Bar green (40/40).`
        : 'Today’s 40-pt benchmark is locked — bank spare wallet points toward a 60m+ 50%-off pass.',
      activeToday.length < 5
        ? `Schedule ${5 - Math.min(5, tasks.filter((t) => t.scheduled_date === localToday).length)} more quests today to trigger the +10 pt Daily Planning Bonus.`
        : 'Your 5-quest daily schedule is full — use Deep-Work Focus mode on your highest-point quest next.',
      `Most of your completed quests happen in ${topBucket}; anchor your hardest 20-pt quest there.`,
    ]

    const recPts = quotaRemaining > 0 ? Math.min(25, Math.max(10, quotaRemaining)) : 15
    const recMins = recPts >= 20 ? 45 : 30

    const report: CoachReport = {
      headline:
        quotaRemaining > 0
          ? `${quotaRemaining} pts left today — one focused block puts you on target`
          : `40-pt benchmark secured! Maintain your ${currentStreak}-day momentum`,
      momentum_label: momentum,
      best_focus_window: `Peak output observed in ${topBucket} (${completedTasks.length} quests completed in last 30 days).`,
      streak_insight: streakInsight,
      actionable_tips: tips,
      recommended_quest: {
        title:
          quotaRemaining > 0
            ? `Deep Focus Sprint (${recPts}-pt Quota Closer)`
            : 'Skill Consolidation & Tomorrow Prep',
        points: recPts,
        estimated_minutes: recMins,
        reason:
          quotaRemaining > 0
            ? `Bridges your remaining ${quotaRemaining}-pt gap to hit 40 pts today.`
            : 'Builds XP toward your next rank while keeping tomorrow friction-free.',
      },
    }

    return NextResponse.json({
      report,
      metrics: metricsSummary,
      source: 'heuristic' as const,
      fallback_reason: geminiResult.ok ? 'invalid_json' : geminiResult.reason,
      cached: false,
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
