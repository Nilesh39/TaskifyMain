import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/api-helpers'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const now = new Date()
    const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
    const monthParam = searchParams.get('month') || defaultMonth

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)) {
      return NextResponse.json(
        { error: 'Invalid month format. Expected YYYY-MM.' },
        { status: 400 }
      )
    }

    const [yearStr, monthStr] = monthParam.split('-')
    const year = parseInt(yearStr, 10)
    const month = parseInt(monthStr, 10) // 1-indexed

    const daysInMonth = new Date(year, month, 0).getDate()
    const startDate = `${monthParam}-01`
    const endDate = `${monthParam}-${String(daysInMonth).padStart(2, '0')}`

    const supabase = await createClient()

    // 1. Fetch daily stats for the selected month
    const { data: monthStats, error: monthError } = await supabase
      .from('daily_stats')
      .select('*')
      .eq('user_id', user.id)
      .gte('stat_date', startDate)
      .lte('stat_date', endDate)

    if (monthError) {
      return NextResponse.json({ error: monthError.message }, { status: 400 })
    }

    // 2. Fetch all daily stats to compute all-time current_streak and longest_streak
    const { data: allStats, error: allError } = await supabase
      .from('daily_stats')
      .select('stat_date, points_earned, target_met')
      .eq('user_id', user.id)
      .order('stat_date', { ascending: true })

    if (allError) {
      return NextResponse.json({ error: allError.message }, { status: 400 })
    }

    // Map month stats by date
    const statMap = new Map<string, { points_earned: number; target_met: boolean }>()
    monthStats?.forEach((s) => {
      statMap.set(s.stat_date, {
        points_earned: s.points_earned,
        target_met: s.target_met,
      })
    })

    // Construct array for all days of the month
    const daily = []
    let totalPointsMonth = 0
    let daysSuccessful = 0

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = `${monthParam}-${String(day).padStart(2, '0')}`
      const stat = statMap.get(dateStr)
      const points = stat ? stat.points_earned : 0
      const targetMet = stat ? stat.target_met : points >= 40

      if (targetMet) daysSuccessful++
      totalPointsMonth += points

      daily.push({
        date: dateStr,
        day,
        points_earned: points,
        target_met: targetMet,
      })
    }

    // Compute Streaks across all recorded dates
    // A day is considered meeting the streak if points_earned >= 40 or target_met is true
    let longestStreak = 0
    let currentStreakCount = 0
    let prevDate: Date | null = null

    const successfulDates = (allStats || [])
      .filter((s) => s.target_met || s.points_earned >= 40)
      .map((s) => s.stat_date)
      .sort()

    // Deduplicate and process consecutive calendar days
    for (const dStr of successfulDates) {
      const d = new Date(dStr + 'T00:00:00')
      if (!prevDate) {
        currentStreakCount = 1
      } else {
        const diffDays = Math.round((d.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24))
        if (diffDays === 1) {
          currentStreakCount++
        } else if (diffDays > 1) {
          currentStreakCount = 1
        }
      }
      prevDate = d
      if (currentStreakCount > longestStreak) {
        longestStreak = currentStreakCount
      }
    }

    // Compute current active streak ending today or yesterday
    let currentStreak = 0
    if (prevDate) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const diffFromToday = Math.round((today.getTime() - prevDate.getTime()) / (1000 * 60 * 60 * 24))
      if (diffFromToday <= 1) {
        currentStreak = currentStreakCount
      } else {
        currentStreak = 0
      }
    }

    return NextResponse.json({
      month: monthParam,
      daily,
      current_streak: currentStreak,
      longest_streak: longestStreak,
      total_points_month: totalPointsMonth,
      days_successful: daysSuccessful,
      days_in_month: daysInMonth,
      success_rate: Math.round((daysSuccessful / daysInMonth) * 100),
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
