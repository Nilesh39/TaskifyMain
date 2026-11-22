'use client'

import React from 'react'
import { 
  BarChart3, 
  TrendingUp, 
  Award, 
  Flame, 
  Target, 
  ShieldCheck, 
  Calendar,
  Zap
} from 'lucide-react'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type DailyStat = Database['public']['Tables']['daily_stats']['Row']
type Task = Database['public']['Tables']['tasks']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']

interface AnalyticsViewProps {
  profile: Profile | null
  dailyStats: DailyStat[]
  tasks: Task[]
  inventory: InventoryItem[]
}

export function AnalyticsView({
  profile,
  dailyStats,
  tasks,
  inventory,
}: AnalyticsViewProps) {
  const lifetimePoints = profile?.lifetime_points ?? 0
  const level = profile?.level ?? 'Beginner'

  // Calculate level progress based on Phase 2 thresholds:
  // 0-500: 'Beginner', 501-2000: 'Pro', 2001+: 'Master'
  let nextThreshold = 500
  let currentLevelMin = 0
  let nextLevelName = 'Pro'

  if (level === 'Beginner') {
    nextThreshold = 500
    currentLevelMin = 0
    nextLevelName = 'Pro'
  } else if (level === 'Pro') {
    nextThreshold = 2000
    currentLevelMin = 500
    nextLevelName = 'Master'
  } else {
    nextThreshold = 5000
    currentLevelMin = 2000
    nextLevelName = 'Grandmaster'
  }

  const levelProgress = Math.min(
    100,
    Math.max(
      0,
      Math.round(((lifetimePoints - currentLevelMin) / (nextThreshold - currentLevelMin)) * 100)
    )
  )

  const completedTasks = tasks.filter((t) => t.status === 'completed')
  const totalGamingMinutesUnlocked = inventory.reduce((acc, i) => acc + i.minutes, 0)

  // Targets met calculation
  const totalDaysTracked = Math.max(1, dailyStats.length)
  const daysTargetMet = dailyStats.filter((d) => d.target_met).length
  const successRate = Math.round((daysTargetMet / totalDaysTracked) * 100)

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-300">
      {/* Header */}
      <div>
        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <BarChart3 className="w-5 h-5 text-amber-400" />
          <span>Productivity & Rank Analytics</span>
        </h2>
        <p className="text-xs text-slate-400">Verifiable performance metrics and level progression.</p>
      </div>

      {/* Level Progression Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#121624] to-[#181d30] border border-[#1e263d] p-5 shadow-xl relative overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-400">
              <Award className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-lg font-black text-white">{level} Tier</span>
                <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                  Current Rank
                </span>
              </div>
              <p className="text-xs text-slate-400">
                {lifetimePoints} Lifetime XP accrued
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs text-slate-400">Target to {nextLevelName}</span>
            <div className="text-sm font-bold text-white">{nextThreshold} XP</div>
          </div>
        </div>

        {/* Level Progress Bar */}
        <div className="space-y-1.5">
          <div className="w-full bg-[#0a0c13] h-2.5 rounded-full overflow-hidden p-0.5 border border-[#1e263d]">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-500 to-indigo-500 transition-all duration-700 shadow-[0_0_10px_rgba(245,158,11,0.5)]"
              style={{ width: `${levelProgress}%` }}
            />
          </div>
          <div className="flex justify-between text-[11px] text-slate-400">
            <span>{currentLevelMin} XP</span>
            <span className="text-amber-400 font-semibold">{levelProgress}% towards {nextLevelName}</span>
            <span>{nextThreshold} XP</span>
          </div>
        </div>
      </div>

      {/* Key Metric Cards */}
      <div className="grid grid-cols-2 gap-3">
        <div className="p-4 rounded-2xl bg-[#111522] border border-[#1e263d]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Target Streak Rate</span>
            <Flame className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-2xl font-black text-white">{successRate}%</div>
          <p className="text-[11px] text-slate-500 mt-1">
            {daysTargetMet} of {totalDaysTracked} days achieved 40+ pts
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111522] border border-[#1e263d]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Quests Completed</span>
            <Target className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-2xl font-black text-white">{completedTasks.length}</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Verified in PostgreSQL
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111522] border border-[#1e263d]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Gaming Time Unlocked</span>
            <Zap className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-2xl font-black text-white">{totalGamingMinutesUnlocked}m</div>
          <p className="text-[11px] text-slate-500 mt-1">
            Guilt-free earned play
          </p>
        </div>

        <div className="p-4 rounded-2xl bg-[#111522] border border-[#1e263d]">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>Anti-Cheat Status</span>
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-lg font-bold text-emerald-400">ENFORCED</div>
          <p className="text-[11px] text-slate-500 mt-1">
            RLS & Service Role Key
          </p>
        </div>
      </div>

      {/* Daily Performance History Table */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-4 space-y-3">
        <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
          <Calendar className="w-4 h-4 text-indigo-400" />
          <span>Daily Stats History (PostgreSQL Generated Target)</span>
        </h3>

        {dailyStats.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No historical daily entries yet. Complete your first quest today to record stats.
          </p>
        ) : (
          <div className="divide-y divide-[#1e263d]">
            {dailyStats.slice(0, 7).map((stat) => (
              <div key={stat.stat_date} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <span className="font-semibold text-white">{stat.stat_date}</span>
                  <span className="text-slate-400 ml-2">Earned {stat.points_earned} pts</span>
                </div>
                <div>
                  {stat.target_met ? (
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold">
                      Target Met (&ge; 40)
                    </span>
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-medium">
                      In Progress ({stat.points_earned}/40)
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
