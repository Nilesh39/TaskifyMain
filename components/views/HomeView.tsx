'use client'

import React, { useState } from 'react'
import { Database } from '@/types/database.types'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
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
  Trash2,
  Edit2,
  Coins,
  Check,
  Zap,
  Target
} from 'lucide-react'
import { TaskModal } from '@/components/modals/TaskModal'
import { ConfirmReversalModal } from '@/components/modals/ConfirmReversalModal'
import { AiTaskSuggester } from '@/components/ai/AiTaskSuggester'

type Task = Database['public']['Tables']['tasks']['Row']

export function HomeView() {
  const {
    profile,
    tasks,
    todayStats,
    completeTask,
    deleteTask,
    claimDailyBonus,
  } = useTaskify()

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false)
  const [taskToEdit, setTaskToEdit] = useState<Task | null>(null)
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null)
  const [claimingBonus, setClaimingBonus] = useState(false)

  const localToday = getLocalTodayDateString()

  // Filter tasks strictly for today's local date
  const todayTasks = tasks.filter((t) => t.scheduled_date === localToday)
  const activeTodayTasks = todayTasks.filter((t) => t.status === 'active')
  const completedTodayTasks = todayTasks.filter((t) => t.status === 'completed')

  // Energy bar logic (40-point benchmark)
  const pointsEarnedToday = todayStats?.points_earned ?? 0
  const isTargetMet = pointsEarnedToday >= 40
  const energyPercentage = Math.min(100, Math.round((pointsEarnedToday / 40) * 100))

  // Planning bonus tracker (5 tasks for today)
  const scheduledTodayCount = todayTasks.length
  const bonusClaimedToday = profile?.last_bonus_date === localToday

  const handleComplete = async (taskId: string) => {
    setCompletingTaskId(taskId)
    try {
      await completeTask(taskId)
    } finally {
      setCompletingTaskId(null)
    }
  }

  const handleEditTask = (task: Task) => {
    setTaskToEdit(task)
    setIsTaskModalOpen(true)
  }

  const handleNewTask = () => {
    setTaskToEdit(null)
    setIsTaskModalOpen(true)
  }

  const handleBonus = async () => {
    setClaimingBonus(true)
    try {
      await claimDailyBonus()
    } finally {
      setClaimingBonus(false)
    }
  }

  const walletBalance = profile?.wallet_balance ?? 0
  const level = profile?.level ?? 'Beginner'

  return (
    <div className="space-y-6 pb-28 lg:pb-6 animate-in fade-in duration-300">
      {/* 1. Mobile Header Bar: Wallet, Level, Daily Planning Bonus Pill (< lg) */}
      <div className="lg:hidden bg-[#111522] border border-[#1e263d] rounded-2xl p-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Live Balance & Rank */}
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/30">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-black text-white">{level} Rank</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {profile?.lifetime_points ?? 0} XP
                </span>
              </div>
              <div className="flex items-center gap-1.5 text-xs text-amber-300 font-extrabold mt-0.5">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>{walletBalance} Points Balance</span>
              </div>
            </div>
          </div>

          {/* Daily Planning Bonus Pill: X/5 tasks today — +10 Bonus */}
          <div
            className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs transition-all ${
              bonusClaimedToday
                ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300'
                : scheduledTodayCount >= 5
                ? 'bg-amber-950/50 border-amber-500/50 text-amber-300 shadow-[0_0_12px_rgba(245,158,11,0.3)] animate-pulse'
                : 'bg-[#151928] border-[#232b45] text-slate-400'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="font-semibold">
              {bonusClaimedToday
                ? '5/5 Planned — +10 Bonus Claimed'
                : `${scheduledTodayCount}/5 tasks today — +10 Bonus`}
            </span>
            {!bonusClaimedToday && scheduledTodayCount >= 5 && (
              <button
                onClick={handleBonus}
                disabled={claimingBonus}
                className="ml-1 px-2 py-0.5 rounded bg-amber-500 text-[#090b10] font-black text-[10px] hover:bg-amber-400 transition"
              >
                {claimingBonus ? '...' : 'Claim'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 2. Top Bento Strip (Mobile: Single Card | Laptop: 8/4 Split with Planning Bonus) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Daily 40-Point Energy Bar */}
        <div
          className={`lg:col-span-8 relative overflow-hidden rounded-2xl border p-5 transition-all duration-500 shadow-2xl ${
            isTargetMet
              ? 'bg-gradient-to-br from-[#0c1c17] to-[#121624] border-emerald-500/60 shadow-[0_0_30px_rgba(16,185,129,0.25)]'
              : 'bg-gradient-to-br from-[#1c1214] to-[#121624] border-amber-500/40'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-2.5 mb-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                className={`p-2.5 rounded-xl border shrink-0 ${
                  isTargetMet
                    ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400 shadow-[0_0_15px_rgba(16,185,129,0.5)]'
                    : 'bg-red-500/10 border-red-500/30 text-amber-400'
                }`}
              >
                <Zap className="w-5 h-5 animate-pulse" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-sm font-black tracking-wide uppercase text-white">
                    Daily 40-Pt Energy Bar
                  </h2>
                  <span
                    className={`text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider border ${
                      isTargetMet
                        ? 'bg-emerald-500 text-black border-emerald-400 font-extrabold shadow-[0_0_10px_rgba(16,185,129,0.8)]'
                        : 'bg-red-950/60 text-red-300 border-red-500/40'
                    }`}
                  >
                    {isTargetMet ? 'SUCCESSFUL' : 'UNSUCCESSFUL'}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5">
                  {isTargetMet
                    ? 'Daily productivity quota satisfied! High performance locked.'
                    : `${Math.max(0, 40 - pointsEarnedToday)} more points needed to hit target.`}
                </p>
              </div>
            </div>

            <div className="text-right shrink-0 ml-auto">
              <span
                className={`text-2xl font-black font-mono ${
                  isTargetMet ? 'text-emerald-400 drop-shadow-[0_0_8px_rgba(16,185,129,0.8)]' : 'text-amber-400'
                }`}
              >
                {pointsEarnedToday}
              </span>
              <span className="text-xs font-semibold text-slate-500"> / 40 pts</span>
            </div>
          </div>

          {/* Energy Progress Meter */}
          <div className="w-full bg-[#0a0c13] h-3.5 rounded-full overflow-hidden p-0.5 border border-[#1e263d]">
            <div
              className={`h-full rounded-full transition-all duration-700 ${
                isTargetMet
                  ? 'bg-gradient-to-r from-emerald-500 via-teal-400 to-green-300 shadow-[0_0_20px_rgba(16,185,129,0.9)]'
                  : 'bg-gradient-to-r from-red-600 via-amber-500 to-yellow-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]'
              }`}
              style={{ width: `${energyPercentage}%` }}
            />
          </div>

          <div className="flex items-center justify-between mt-2.5 text-xs text-slate-400">
            <span>Benchmark: 40 pts/day</span>
            <span className="font-mono font-bold text-slate-300">{energyPercentage}% Completed</span>
          </div>
        </div>

        {/* Desktop Daily Bonus & Quest Telemetry Card (lg+) */}
        <div className="hidden lg:flex lg:col-span-4 flex-col justify-between rounded-2xl bg-[#111522] border border-[#1e263d] p-5 shadow-xl">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400" />
              <span className="text-xs font-extrabold uppercase tracking-wider text-white">
                Planning Bonus
              </span>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono">
              +10 PTS
            </span>
          </div>

          <div className="my-2">
            <div className="flex items-baseline justify-between text-xs mb-1.5">
              <span className="text-slate-400">Quests Scheduled Today</span>
              <span className="font-mono font-black text-white">{scheduledTodayCount} / 5</span>
            </div>
            <div className="w-full bg-[#0a0c13] h-2 rounded-full overflow-hidden border border-[#1e263d]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 transition-all duration-500"
                style={{ width: `${Math.min(100, (scheduledTodayCount / 5) * 100)}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-400">
              {bonusClaimedToday
                ? 'Bonus claimed for today!'
                : scheduledTodayCount >= 5
                ? 'Ready to claim +10 pts!'
                : `Add ${Math.max(0, 5 - scheduledTodayCount)} more quests today`}
            </span>
            {!bonusClaimedToday && scheduledTodayCount >= 5 && (
              <button
                onClick={handleBonus}
                disabled={claimingBonus}
                className="px-3 py-1 rounded-lg bg-amber-500 text-[#090b10] font-black text-xs hover:bg-amber-400 transition shadow-sm"
              >
                {claimingBonus ? '...' : 'Claim +10'}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 3. Main Content Grid (Mobile: AI above Tasks | Laptop: Tasks Left 7 Cols + AI Right 5 Cols) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* AI Task Suggester */}
        <div className="order-1 lg:order-2 lg:col-span-5 lg:sticky lg:top-24">
          <AiTaskSuggester />
        </div>

        {/* Split Task Lists (Strictly Today's Local Date) */}
        <div className="order-2 lg:order-1 lg:col-span-7 space-y-6">
        {/* Section A: ACTIVE TASKS */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                <Target className="w-4 h-4 text-indigo-400" />
                <span>Today&apos;s Focus (Active Quests)</span>
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono font-bold">
                {activeTodayTasks.length}
              </span>
            </div>

            <button
              onClick={handleNewTask}
              className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/25 active:scale-95"
            >
              <Plus className="w-4 h-4" />
              <span>Add Quest</span>
            </button>
          </div>

          {activeTodayTasks.length === 0 ? (
            <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-6 text-center">
              <CheckCircle2 className="w-8 h-8 text-emerald-500/50 mx-auto mb-2" />
              <p className="text-sm font-semibold text-slate-300">All active quests cleared for today!</p>
              <p className="text-xs text-slate-500 mt-1">
                Schedule a new quest or unlock gaming passes in the Reward Store.
              </p>
              <button
                onClick={handleNewTask}
                className="mt-3 inline-flex items-center gap-1 py-1.5 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Schedule Next Quest</span>
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {activeTodayTasks.map((task) => {
                const isCompleting = completingTaskId === task.id

                return (
                  <div
                    key={task.id}
                    className="p-3.5 sm:p-4 rounded-2xl bg-[#111522] hover:bg-[#141928] border border-[#1e263d] transition-all flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      {/* One-tap complete button */}
                      <button
                        onClick={() => handleComplete(task.id)}
                        disabled={isCompleting}
                        className="p-2 rounded-xl text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 border border-transparent hover:border-emerald-500/20 transition active:scale-90 shrink-0"
                        title="One-tap complete quest"
                      >
                        {isCompleting ? (
                          <span className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin inline-block" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>

                      <div className="min-w-0 flex-1">
                        <h4 className="text-sm font-bold text-white truncate">{task.title}</h4>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                          {task.start_time && (
                            <span className="flex items-center gap-1 text-indigo-300 font-mono">
                              <Clock className="w-3 h-3 text-indigo-400" />
                              <span>
                                {task.start_time.slice(0, 5)}
                                {task.end_time ? ` - ${task.end_time.slice(0, 5)}` : ''}
                              </span>
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 font-medium">Today</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 shrink-0 pl-11 sm:pl-0">
                      <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
                        +{task.points} pts
                      </span>

                      <button
                        onClick={() => handleComplete(task.id)}
                        disabled={isCompleting}
                        className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1 active:scale-95 shadow-md shadow-emerald-600/20"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Complete</span>
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Section B: COMPLETED TASKS (Full Edit & Delete Controls with Reversal Warning) */}
        <div className="space-y-3 pt-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
              <span>Completed Quests</span>
            </h3>
            <span className="text-xs text-slate-500 font-semibold font-mono">
              {completedTodayTasks.length} Completed
            </span>
          </div>

          {completedTodayTasks.length === 0 ? (
            <div className="p-4 rounded-xl bg-[#0e111a]/50 border border-[#1a2033] text-center text-xs text-slate-500">
              No completed quests yet today. Tap complete on active quests to bank points!
            </div>
          ) : (
            <div className="space-y-2">
              {completedTodayTasks.map((task) => (
                <div
                  key={task.id}
                  className="p-3.5 rounded-2xl bg-[#0e111a]/60 border border-[#1a2033] flex items-center justify-between gap-3 transition"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0">
                      <h4 className="text-xs font-semibold line-through text-slate-400 truncate">
                        {task.title}
                      </h4>
                      <div className="text-[10px] text-slate-500 font-mono">
                        Verified in PostgreSQL • +{task.points} pts credited
                      </div>
                    </div>
                  </div>

                  {/* Full Edit and Delete Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => handleEditTask(task)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 transition"
                      title="Edit completed quest (warning if points reduced)"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      onClick={() => setTaskToDelete(task)}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                      title="Delete completed quest (triggers point reversal dialog)"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
        </div>
      </div>

      {/* Task Creation / Edit Modal */}
      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false)
          setTaskToEdit(null)
        }}
        taskToEdit={taskToEdit}
      />

      {/* Point Reversal Confirmation Dialog */}
      <ConfirmReversalModal
        isOpen={Boolean(taskToDelete)}
        task={taskToDelete}
        onClose={() => setTaskToDelete(null)}
        onConfirm={async () => {
          if (taskToDelete) {
            await deleteTask(taskToDelete.id)
            setTaskToDelete(null)
          }
        }}
      />
    </div>
  )
}
