'use client'

import React, { useState } from 'react'
import { 
  Trophy, 
  Flame, 
  CheckCircle2, 
  Circle, 
  Plus, 
  Clock, 
  Sparkles, 
  ShieldCheck, 
  Gift, 
  Calendar,
  AlertCircle,
  Trash2
} from 'lucide-react'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type Task = Database['public']['Tables']['tasks']['Row']
type DailyStat = Database['public']['Tables']['daily_stats']['Row']

interface HomeViewProps {
  profile: Profile | null
  tasks: Task[]
  dailyStats: DailyStat | null
  onTaskComplete: (taskId: string) => Promise<void>
  onTaskDelete: (taskId: string) => Promise<void>
  onClaimBonus: () => Promise<void>
  onOpenCreateTask: () => void
  loading?: boolean
}

export function HomeView({
  profile,
  tasks,
  dailyStats,
  onTaskComplete,
  onTaskDelete,
  onClaimBonus,
  onOpenCreateTask,
  loading = false,
}: HomeViewProps) {
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null)
  const [deletingTaskId, setDeletingTaskId] = useState<string | null>(null)
  const [claimingBonus, setClaimingBonus] = useState(false)
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null)

  const pointsToday = dailyStats?.points_earned ?? 0
  const targetMet = dailyStats?.target_met ?? (pointsToday >= 40)
  const targetPercent = Math.min(100, Math.round((pointsToday / 40) * 100))

  const todayStr = new Date().toISOString().split('T')[0]
  const todayTasks = tasks.filter((t) => t.scheduled_date === todayStr || t.status === 'active')
  const completedToday = tasks.filter((t) => t.status === 'completed')

  const bonusClaimedToday = profile?.last_bonus_date === todayStr
  const scheduledTodayCount = tasks.filter((t) => t.scheduled_date === todayStr).length

  const handleComplete = async (taskId: string) => {
    setCompletingTaskId(taskId)
    setFeedbackMsg(null)
    try {
      await onTaskComplete(taskId)
      setFeedbackMsg('Quest completed! Points credited and logged in immutable ledger.')
      setTimeout(() => setFeedbackMsg(null), 3500)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error completing quest'
      setFeedbackMsg(`Anti-Cheat alert: ${message}`)
    } finally {
      setCompletingTaskId(null)
    }
  }

  const handleDelete = async (task: Task) => {
    if (task.status === 'completed') {
      if (
        !confirm(
          `Notice: This quest is COMPLETED. Deleting it will reverse ${task.points} points from your wallet and daily stats. Proceed?`
        )
      ) {
        return
      }
    }

    setDeletingTaskId(task.id)
    try {
      await onTaskDelete(task.id)
      setFeedbackMsg(
        task.status === 'completed'
          ? `Quest deleted. Reversal of ${task.points} pts executed atomically.`
          : 'Quest deleted successfully.'
      )
      setTimeout(() => setFeedbackMsg(null), 3500)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error deleting quest'
      setFeedbackMsg(`Reversal error: ${message}`)
    } finally {
      setDeletingTaskId(null)
    }
  }

  const handleBonus = async () => {
    setClaimingBonus(true)
    setFeedbackMsg(null)
    try {
      await onClaimBonus()
      setFeedbackMsg('Daily bonus of 10-15 pts secured!')
      setTimeout(() => setFeedbackMsg(null), 3500)
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error claiming bonus'
      setFeedbackMsg(`Bonus error: ${message}`)
    } finally {
      setClaimingBonus(false)
    }
  }

  return (
    <div className="space-y-5 pb-24 animate-in fade-in duration-300">
      {/* Banner / Feedback */}
      {feedbackMsg && (
        <div className="p-3.5 rounded-xl bg-indigo-950/60 border border-indigo-500/40 text-indigo-200 text-xs flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-400 shrink-0" />
            <span>{feedbackMsg}</span>
          </div>
          <button onClick={() => setFeedbackMsg(null)} className="text-slate-400 hover:text-white text-xs">
            ✕
          </button>
        </div>
      )}

      {/* Daily Planning Bonus Notification Banner (5+ tasks for today) */}
      {scheduledTodayCount >= 5 && !bonusClaimedToday && (
        <div className="p-3.5 rounded-xl bg-amber-950/50 border border-amber-500/40 text-amber-200 text-xs flex items-center justify-between shadow-lg">
          <div className="flex items-center gap-2">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              <strong>Planning Milestone:</strong> You have {scheduledTodayCount} quests scheduled for today! +10 bonus pts will be automatically awarded on next quest creation or bonus claim.
            </span>
          </div>
        </div>
      )}

      {/* Daily Target Progress Card (Anti-Cheat 40 Pts Goal) */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#121624] to-[#171d30] border border-[#1e263d] p-5 shadow-xl">
        <div className="absolute -top-12 -right-12 w-36 h-36 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />

        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <div className={`p-2 rounded-xl ${targetMet ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' : 'bg-amber-500/20 text-amber-400 border border-amber-500/30'}`}>
              <Flame className="w-5 h-5 animate-pulse" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-white tracking-wide uppercase">Daily Target Goal</h2>
              <p className="text-xs text-slate-400">Target threshold: 40 points</p>
            </div>
          </div>

          <div className="text-right">
            <span className={`text-xl font-extrabold ${targetMet ? 'text-emerald-400' : 'text-amber-400'}`}>
              {pointsToday}
            </span>
            <span className="text-xs text-slate-400 font-semibold"> / 40 pts</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[#0a0c13] h-3 rounded-full overflow-hidden p-0.5 border border-[#1e263d]">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              targetMet
                ? 'bg-gradient-to-r from-emerald-500 to-teal-400 shadow-[0_0_12px_rgba(16,185,129,0.5)]'
                : 'bg-gradient-to-r from-amber-500 to-indigo-500 shadow-[0_0_10px_rgba(245,158,11,0.4)]'
            }`}
            style={{ width: `${targetPercent}%` }}
          />
        </div>

        <div className="flex items-center justify-between mt-3 text-xs">
          {targetMet ? (
            <span className="text-emerald-400 font-semibold flex items-center gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Target Met! Streak status computed by PostgreSQL.
            </span>
          ) : (
            <span className="text-slate-400">
              Need <strong className="text-amber-400">{Math.max(0, 40 - pointsToday)} more points</strong> to hit the daily benchmark.
            </span>
          )}
          <span className="font-mono text-slate-400">{targetPercent}%</span>
        </div>
      </div>

      {/* Daily Streak Bonus Claimer */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
            <Gift className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">Daily Planning & Streak Bonus</h3>
            <p className="text-xs text-slate-400">
              {bonusClaimedToday
                ? 'Claimed for today. Resets at 00:00 UTC.'
                : 'Schedule 5+ quests or claim daily check-in bonus.'}
            </p>
          </div>
        </div>

        <button
          onClick={handleBonus}
          disabled={bonusClaimedToday || claimingBonus}
          className={`py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
            bonusClaimedToday
              ? 'bg-[#181d2c] text-slate-500 border border-[#232b40] cursor-not-allowed'
              : 'bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white shadow-md shadow-purple-600/20 active:scale-95'
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>{bonusClaimedToday ? 'Claimed' : claimingBonus ? 'Securing...' : 'Claim Bonus'}</span>
        </button>
      </div>

      {/* Today's Quests / Tasks Section */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <h2 className="text-base font-bold text-white tracking-tight">Today&apos;s Quests</h2>
            <span className="text-xs px-2 py-0.5 rounded-full bg-[#171d30] text-indigo-300 border border-[#232b45] font-mono">
              {todayTasks.filter((t) => t.status === 'active').length} Active
            </span>
          </div>

          <button
            onClick={onOpenCreateTask}
            className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition active:scale-95 shadow-md shadow-indigo-600/20"
          >
            <Plus className="w-4 h-4" />
            <span>New Quest</span>
          </button>
        </div>

        {todayTasks.length === 0 ? (
          <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-8 text-center">
            <Trophy className="w-10 h-10 text-slate-600 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-white">No quests scheduled for today</h3>
            <p className="text-xs text-slate-400 mt-1 max-w-xs mx-auto">
              Schedule 5 quests to earn an automatic +10 daily planning bonus!
            </p>
            <button
              onClick={onOpenCreateTask}
              className="mt-4 inline-flex items-center gap-1.5 py-2 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
            >
              <Plus className="w-4 h-4" />
              <span>Create First Quest</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {todayTasks.map((task) => {
              const isCompleted = task.status === 'completed'
              const isProcessing = completingTaskId === task.id
              const isDeleting = deletingTaskId === task.id

              return (
                <div
                  key={task.id}
                  className={`p-4 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 ${
                    isCompleted
                      ? 'bg-[#0e111a]/60 border-[#1a2033] opacity-60'
                      : 'bg-[#111522] hover:bg-[#141928] border-[#1e263d]'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      onClick={() => !isCompleted && handleComplete(task.id)}
                      disabled={isCompleted || isProcessing}
                      className={`p-1.5 rounded-xl transition ${
                        isCompleted
                          ? 'text-emerald-400 bg-emerald-500/10'
                          : 'text-slate-400 hover:text-indigo-400 hover:bg-indigo-500/10 active:scale-90'
                      }`}
                      title={isCompleted ? 'Completed' : 'Click to complete quest'}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                      ) : isProcessing ? (
                        <span className="w-5 h-5 border-2 border-indigo-400 border-t-transparent rounded-full animate-spin inline-block" />
                      ) : (
                        <Circle className="w-5 h-5" />
                      )}
                    </button>

                    <div className="min-w-0">
                      <h4
                        className={`text-sm font-medium truncate ${
                          isCompleted ? 'line-through text-slate-500' : 'text-white'
                        }`}
                      >
                        {task.title}
                      </h4>
                      <div className="flex items-center gap-2 mt-1 text-xs text-slate-400">
                        {task.start_time && (
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-slate-500" />
                            <span>
                              {task.start_time.slice(0, 5)}
                              {task.end_time ? ` - ${task.end_time.slice(0, 5)}` : ''}
                            </span>
                          </span>
                        )}
                        <span className="inline-block w-1 h-1 rounded-full bg-slate-600" />
                        <span className="flex items-center gap-1 text-slate-400">
                          <Calendar className="w-3 h-3" />
                          <span>{task.scheduled_date}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                        isCompleted
                          ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-300 border-amber-500/20'
                      }`}
                    >
                      +{task.points} pts
                    </span>

                    {!isCompleted && (
                      <button
                        onClick={() => handleComplete(task.id)}
                        disabled={isProcessing}
                        className="py-1 px-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold transition active:scale-95 disabled:opacity-50"
                      >
                        {isProcessing ? 'Verifying...' : 'Complete'}
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(task)}
                      disabled={isDeleting}
                      className="p-1.5 rounded-lg text-slate-500 hover:text-red-400 hover:bg-red-950/30 transition active:scale-90"
                      title={isCompleted ? 'Delete completed quest (reverses points)' : 'Delete quest'}
                    >
                      {isDeleting ? (
                        <span className="w-3.5 h-3.5 border-2 border-red-400 border-t-transparent rounded-full animate-spin inline-block" />
                      ) : (
                        <Trash2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Completed summary banner */}
      {completedToday.length > 0 && (
        <div className="p-3.5 rounded-xl bg-[#0c101a] border border-[#1e263d] flex items-center justify-between text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>
              <strong>{completedToday.length}</strong> quests completed & points verified in ledger.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}
