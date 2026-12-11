'use client'

import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Database } from '@/types/database.types'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import { getLeagueProgress, TASKIFY_LEAGUES } from '@/lib/leagues'
import { AiCoachCard } from '@/components/ai/AiCoachCard'
import {
  BarChart3,
  Award,
  Flame,
  Target,
  ChevronLeft,
  ChevronRight,
  Trophy,
} from 'lucide-react'
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ReferenceLine,
  Cell,
} from 'recharts'

type Profile = Database['public']['Tables']['profiles']['Row']
type DailyStat = Database['public']['Tables']['daily_stats']['Row']
type Task = Database['public']['Tables']['tasks']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']

interface MonthlyAnalyticsData {
  month: string
  daily: Array<{
    date: string
    day: number
    points_earned: number
    target_met: boolean
    is_rest_day?: boolean
  }>
  current_streak: number
  longest_streak: number
  total_points_month: number
  days_successful: number
  days_in_month: number
  success_rate: number
}

interface AnalyticsViewProps {
  profile: Profile | null
  dailyStats: DailyStat[]
  tasks: Task[]
  inventory: InventoryItem[]
}

export function AnalyticsView({
  profile,
}: AnalyticsViewProps) {
  const { dataVersion, themeId } = useTaskify()
  const isOrangeBlack = themeId === 'orange-black'
  const now = new Date()
  const initialMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`

  const [selectedMonth, setSelectedMonth] = useState<string>(initialMonth)
  const [monthlyData, setMonthlyData] = useState<MonthlyAnalyticsData | null>(null)
  const [loading, setLoading] = useState<boolean>(true)
  const hasLoadedRef = useRef(false)
  const monthCacheRef = useRef<Map<string, MonthlyAnalyticsData>>(new Map())

  // Fetch monthly analytics with client cache keyed by month + dataVersion
  const fetchMonthlyAnalytics = useCallback(async (m: string, version: number) => {
    const cacheKey = `${m}_${version}`
    const cached = monthCacheRef.current.get(cacheKey)
    if (cached) {
      setMonthlyData(cached)
      setLoading(false)
      hasLoadedRef.current = true
      return
    }
    try {
      const localDate = getLocalTodayDateString()
      const res = await fetch(
        `/api/analytics/monthly?month=${m}&local_date=${localDate}`,
        { cache: 'no-store' }
      )
      if (res.ok) {
        const json = (await res.json()) as MonthlyAnalyticsData
        monthCacheRef.current.set(cacheKey, json)
        setMonthlyData(json)
        hasLoadedRef.current = true
      }
    } catch (e) {
      console.warn('Error fetching monthly analytics:', e)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active) {
        void fetchMonthlyAnalytics(selectedMonth, dataVersion)
      }
    })
    return () => {
      active = false
    }
  }, [selectedMonth, dataVersion, fetchMonthlyAnalytics])

  const handlePrevMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number)
    const prevDate = new Date(y, m - 2, 1)
    if (!hasLoadedRef.current) setLoading(true)
    setSelectedMonth(
      `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`
    )
  }

  const handleNextMonth = () => {
    const [y, m] = selectedMonth.split('-').map(Number)
    const nextDate = new Date(y, m, 1)
    if (!hasLoadedRef.current) setLoading(true)
    setSelectedMonth(
      `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, '0')}`
    )
  }

  // Multi-League Progression (8 Challenging Tiers: Iron Initiate -> Mythic Apex)
  const lifetimePoints = profile?.lifetime_points ?? 0
  const league = getLeagueProgress(lifetimePoints)

  const monthDisplayTitle = new Date(`${selectedMonth}-01T00:00:00`).toLocaleDateString('en-US', {
    month: 'long',
    year: 'numeric',
  })

  return (
    <div className="space-y-6 pb-28 lg:pb-6 animate-in fade-in duration-300">
      {/* Mobile Header (< lg) */}
      <div className="lg:hidden">
        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-amber-400" />
          <span>Productivity & Streak Analytics</span>
        </h2>
        <p className="text-xs text-slate-400">
          Monthly progress graph against the strict 40-pt daily quota.
        </p>
      </div>

      {/* Top Bento Row (Mobile: Stacked | Laptop: League Left 5 Cols + Streaks Right 7 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Multi-League Progression Card */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#121624] to-[#181d30] border border-[#1e263d] p-5 shadow-xl relative overflow-hidden flex flex-col justify-between gap-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400 shrink-0">
                <Award className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-base sm:text-lg font-black text-white">
                    {league.displayName}
                  </span>
                  <span
                    className={`text-[10px] uppercase font-bold px-2 py-0.5 rounded border ${league.currentLeague.badgeClass}`}
                  >
                    {league.currentLeague.difficultyLabel}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {lifetimePoints.toLocaleString()} Lifetime Pts • Tier {league.currentLeague.tier} / {TASKIFY_LEAGUES.length}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0">
              <span className="text-[11px] text-slate-400 block">
                {league.nextLeague ? `Next: ${league.nextLeague.shortName}` : 'Peak League'}
              </span>
              <div className="text-sm font-extrabold text-white font-mono">
                {league.nextLeague
                  ? `${league.nextLeague.minPoints.toLocaleString()} pts`
                  : '20,000+'}
              </div>
            </div>
          </div>

          {/* Animated League Progress Bar */}
          <div className="space-y-2">
            <div className="w-full bg-[#0a0c13] h-2.5 rounded-full overflow-hidden p-0.5 border border-[#1e263d]">
              <div
                className={`h-full rounded-full bg-gradient-to-r ${league.currentLeague.barGradientClass} progress-animated`}
                style={{ width: `${league.progressPercent}%` }}
              />
            </div>
            <div className="flex justify-between text-[11px] text-slate-400">
              <span>{league.currentMin.toLocaleString()} pts</span>
              <span className={`font-semibold ${league.currentLeague.textClass}`}>
                {league.nextLeague
                  ? `${league.progressPercent}% • ${league.pointsToNextLeague.toLocaleString()} pts to go`
                  : 'Mythic Apex Active'}
              </span>
              <span>
                {league.nextLeague ? `${league.nextMin.toLocaleString()} pts` : 'MAX'}
              </span>
            </div>

            {/* Compact 8-League Progress Dots */}
            <div className="grid grid-cols-8 gap-1 pt-1">
              {TASKIFY_LEAGUES.map((tier) => {
                const unlocked = lifetimePoints >= tier.minPoints
                const isCurrent = tier.id === league.currentLeague.id
                return (
                  <div
                    key={tier.id}
                    title={`${tier.name} (${tier.minPoints.toLocaleString()}+ pts) — ${tier.difficultyLabel}`}
                    className={`rounded-lg py-1 px-0.5 text-center border text-[9px] font-bold truncate ${
                      isCurrent
                        ? tier.cardActiveClass
                        : unlocked
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-[#0a0c13] border-[#1e263d] text-slate-500'
                    }`}
                  >
                    {tier.shortName}
                  </div>
                )
              })}
            </div>
          </div>
        </div>

      {/* Streak Summary Cards */}
      <div className="lg:col-span-7 grid grid-cols-3 gap-2 sm:gap-3 lg:gap-4">
        <div className="p-2.5 sm:p-3.5 lg:p-5 rounded-2xl bg-[#111522] border border-[#1e263d] text-center flex flex-col justify-center">
          <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] lg:text-xs text-slate-400 mb-1">
            <Flame className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 text-amber-400 shrink-0" />
            <span className="truncate">Current</span>
          </div>
          <div className="text-xl sm:text-2xl lg:text-3xl font-black text-amber-400 font-mono">
            {monthlyData?.current_streak ?? 0}
          </div>
          <span className="text-[9px] sm:text-[10px] text-slate-500 uppercase font-semibold mt-1">Days &ge; 40</span>
        </div>

        <div className="p-2.5 sm:p-3.5 lg:p-5 rounded-2xl bg-[#111522] border border-[#1e263d] text-center flex flex-col justify-center">
          <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] lg:text-xs text-slate-400 mb-1">
            <Trophy className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 text-emerald-400 shrink-0" />
            <span className="truncate">Best Run</span>
          </div>
          <div className="text-xl sm:text-2xl lg:text-3xl font-black text-emerald-400 font-mono">
            {monthlyData?.longest_streak ?? 0}
          </div>
          <span className="text-[9px] sm:text-[10px] text-slate-500 uppercase font-semibold mt-1">Longest</span>
        </div>

        <div className="p-2.5 sm:p-3.5 lg:p-5 rounded-2xl bg-[#111522] border border-[#1e263d] text-center flex flex-col justify-center">
          <div className="flex items-center justify-center gap-1 text-[10px] sm:text-[11px] lg:text-xs text-slate-400 mb-1">
            <Target className="w-3 h-3 sm:w-3.5 sm:h-3.5 lg:w-4 lg:h-4 text-cyan-400 shrink-0" />
            <span className="truncate">Hit Rate</span>
          </div>
          <div className="text-xl sm:text-2xl lg:text-3xl font-black text-cyan-400 font-mono">
            {monthlyData?.success_rate ?? 0}%
          </div>
          <span className="text-[9px] sm:text-[10px] text-slate-500 uppercase font-semibold mt-1">Monthly</span>
        </div>
      </div>
      </div>

      {/* Monthly Interactive Bar Chart (Recharts with 40-pt Reference Line) */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-4 shadow-xl space-y-4">
        {/* Month Switcher Header */}
        <div className="flex items-center justify-between">
          <button
            onClick={handlePrevMonth}
            className="p-1.5 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 border border-[#232b45] transition"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="text-center">
            <h3 className="text-sm font-extrabold text-white">{monthDisplayTitle}</h3>
            <p className="text-[10px] text-slate-400">
              Total Points: <strong className="text-amber-300">{monthlyData?.total_points_month ?? 0} pts</strong> • {monthlyData?.days_successful ?? 0} Successful Days
            </p>
          </div>

          <button
            onClick={handleNextMonth}
            className="p-1.5 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 border border-[#232b45] transition"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center justify-center gap-4 text-[11px]">
          <div className="flex items-center gap-1.5 text-emerald-400 font-semibold">
            <span className="w-2.5 h-2.5 rounded bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]" />
            <span>&ge; 40 pts (Successful)</span>
          </div>
          <div className="flex items-center gap-1.5 text-teal-400 font-semibold">
            <span className="w-2.5 h-2.5 rounded bg-teal-400" />
            <span>Rest Day (Streak Protected)</span>
          </div>
          <div className="flex items-center gap-1.5 text-red-400 font-semibold">
            <span className="w-2.5 h-2.5 rounded bg-red-500/80" />
            <span>&lt; 40 pts (Unsuccessful)</span>
          </div>
        </div>

        {/* Recharts Bar Container */}
        <div className="h-64 lg:h-80 w-full pt-2">
          {loading ? (
            <div className="h-full flex items-center justify-center text-slate-500 text-xs">
              <span className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin mr-2" />
              Loading chart...
            </div>
          ) : monthlyData && monthlyData.daily.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={monthlyData.daily}
                margin={{ top: 10, right: 5, left: -25, bottom: 5 }}
              >
                <XAxis
                  dataKey="day"
                  stroke={isOrangeBlack ? '#71717a' : '#475569'}
                  fontSize={10}
                  tickLine={false}
                  interval="preserveStartEnd"
                />
                <YAxis
                  stroke={isOrangeBlack ? '#71717a' : '#475569'}
                  fontSize={10}
                  tickLine={false}
                  domain={[0, (dataMax: number) => Math.max(60, dataMax + 10)]}
                />
                <Tooltip
                  content={({ active, payload }) => {
                    if (active && payload && payload.length) {
                      const data = payload[0].payload
                      return (
                        <div className="p-2.5 bg-[#090b10]/95 border border-[#1e263d] rounded-xl shadow-xl text-xs space-y-1">
                          <p className="font-bold text-white">{data.date}</p>
                          <p
                            className={`font-mono font-extrabold ${
                              data.target_met ? 'text-emerald-400' : 'text-red-400'
                            }`}
                          >
                            Earned: {data.points_earned} pts
                          </p>
                          <p className="text-[10px] text-slate-400">
                            Status:{' '}
                            {data.target_met
                              ? 'SUCCESSFUL (>= 40)'
                              : data.is_rest_day
                              ? 'REST DAY (STREAK PROTECTED)'
                              : 'UNSUCCESSFUL (< 40)'}
                          </p>
                        </div>
                      )
                    }
                    return null
                  }}
                />
                {/* 40-pt Reference Line */}
                <ReferenceLine
                  y={40}
                  stroke={isOrangeBlack ? '#fb923c' : '#10b981'}
                  strokeDasharray="3 3"
                  label={{
                    value: '40 pts quota',
                    position: 'insideTopLeft',
                    fill: isOrangeBlack ? '#fb923c' : '#10b981',
                    fontSize: 10,
                  }}
                />
                <Bar dataKey="points_earned" radius={[4, 4, 0, 0]}>
                  {monthlyData.daily.map((entry, index) => (
                    <Cell
                      key={`cell-${index}`}
                      fill={
                        isOrangeBlack
                          ? entry.target_met
                            ? '#f97316'
                            : entry.is_rest_day
                            ? '#fdba74'
                            : '#7c2d12'
                          : entry.target_met
                          ? '#10b981'
                          : entry.is_rest_day
                          ? '#2dd4bf'
                          : '#ef4444'
                      }
                      opacity={entry.points_earned > 0 || entry.is_rest_day ? 0.9 : 0.25}
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-full flex items-center justify-center text-slate-500 text-xs">
              No daily stats recorded for {monthDisplayTitle}.
            </div>
          )}
        </div>
      </div>

      {/* AI Productivity & Streak Coach */}
      <AiCoachCard />
    </div>
  )
}
