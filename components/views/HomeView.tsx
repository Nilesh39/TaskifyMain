'use client'

import React, { useState, useEffect } from 'react'
import { Database } from '@/types/database.types'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import { playChime, triggerHaptic } from '@/lib/sound'
import { sendLiveNotification } from '@/lib/notifications'
import {
  computeGhostRivalProgress,
  MysteryChestReward,
} from '@/lib/gamification-shared'
import {
  Trophy,
  CheckCircle2,
  Circle,
  Plus,
  Clock,
  Sparkles,
  Trash2,
  Edit2,
  Coins,
  Check,
  Zap,
  Target,
  Timer,
  Play,
  Pause,
  Square,
  Repeat,
  ListPlus,
  BookmarkCheck,
  Coffee,
  Flame,
  Gift,
  Ghost,
  Landmark,
  Lock,
} from 'lucide-react'
import { TaskModal } from '@/components/modals/TaskModal'
import { ConfirmReversalModal } from '@/components/modals/ConfirmReversalModal'
import { ProofCheckInModal } from '@/components/modals/ProofCheckInModal'
import { BossBetModal } from '@/components/modals/BossBetModal'
import { MysteryChestModal } from '@/components/modals/MysteryChestModal'
import { AiTaskSuggester } from '@/components/ai/AiTaskSuggester'

type Task = Database['public']['Tables']['tasks']['Row']

function getTomorrowDateString(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function getQuestFocusMinutes(task: Task): number {
  if (task.start_time && task.end_time) {
    const [sh, sm] = task.start_time.split(':').map(Number)
    const [eh, em] = task.end_time.split(':').map(Number)
    const diff = eh * 60 + em - (sh * 60 + sm)
    if (diff > 0) return Math.min(120, Math.max(5, diff))
  }
  return 25
}

export function HomeView() {
  const {
    profile,
    tasks,
    dailyStats,
    todayStats,
    localToday,
    isSessionRunning,
    createTask,
    completeTask,
    deleteTask,
    claimDailyBonus,
    startRestBreak,
    gamification,
    openMysteryChest,
    repayPointLoan,
    leagueProgress,
    addToast,
  } = useTaskify()

  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false)
  const [taskToEdit, setTaskToEdit] = useState<Task | null>(null)
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [proofTask, setProofTask] = useState<Task | null>(null)
  const [betTask, setBetTask] = useState<Task | null>(null)
  const [openingChest, setOpeningChest] = useState(false)
  const [chestRewardModal, setChestRewardModal] = useState<MysteryChestReward | null>(null)
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null)
  const [claimingBonus, setClaimingBonus] = useState(false)
  const [repeatingId, setRepeatingId] = useState<string | null>(null)
  const [addingRoutine, setAddingRoutine] = useState(false)
  const [repayingDebt, setRepayingDebt] = useState(false)
  const [nowMinutesOfDay, setNowMinutesOfDay] = useState<number>(12 * 60)

  useEffect(() => {
    const syncMins = () => {
      const d = new Date()
      setNowMinutesOfDay(d.getHours() * 60 + d.getMinutes())
    }
    let active = true
    void Promise.resolve().then(() => {
      if (active) syncMins()
    })
    const t = setInterval(syncMins, 60_000)
    return () => {
      active = false
      clearInterval(t)
    }
  }, [])

  // Deep-Work Quest Focus Timer State (persisted in localStorage across refreshes)
  const [focusTask, setFocusTask] = useState<Task | null>(null)
  const [focusTotalSeconds, setFocusTotalSeconds] = useState(0)
  const [focusSecondsLeft, setFocusSecondsLeft] = useState(0)
  const [focusPaused, setFocusPaused] = useState(false)
  const [focusEndsAtMs, setFocusEndsAtMs] = useState<number | null>(null)
  const focusCompletedNotifiedRef = React.useRef<string | null>(null)

  const FOCUS_STORAGE_KEY = 'taskify_focus_session_v1'
  const ROUTINE_STORAGE_KEY = 'taskify_custom_routine_v1'

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active || typeof window === 'undefined') return
      try {
        const raw = localStorage.getItem(FOCUS_STORAGE_KEY)
        if (!raw) return
        const saved = JSON.parse(raw) as {
          task?: Task
          totalSeconds?: number
          endsAtMs?: number
          paused?: boolean
          pausedRemaining?: number
        }
        if (!saved.task || !saved.totalSeconds) return
        const remaining = saved.paused
          ? Math.max(0, saved.pausedRemaining ?? 0)
          : Math.max(0, Math.floor(((saved.endsAtMs ?? 0) - Date.now()) / 1000))
        if (remaining > 0) {
          setFocusTask(saved.task)
          setFocusTotalSeconds(saved.totalSeconds)
          setFocusSecondsLeft(remaining)
          setFocusPaused(Boolean(saved.paused))
          setFocusEndsAtMs(saved.paused ? null : (saved.endsAtMs ?? null))
        } else {
          localStorage.removeItem(FOCUS_STORAGE_KEY)
        }
      } catch {
        // Ignore storage errors
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!focusTask || focusPaused || !focusEndsAtMs) return

    const timer = setInterval(() => {
      const nextLeft = Math.max(0, Math.floor((focusEndsAtMs - Date.now()) / 1000))
      setFocusSecondsLeft(nextLeft)
    }, 1000)

    return () => clearInterval(timer)
  }, [focusTask, focusPaused, focusEndsAtMs])

  useEffect(() => {
    if (!focusTask || isSessionRunning) return
    if (focusSecondsLeft > 0) {
      const mins = Math.floor(focusSecondsLeft / 60)
      const secs = focusSecondsLeft % 60
      document.title = `⏱️ ${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} | Taskify`
      return () => {
        document.title = 'Taskify | Gamified Anti-Cheat Productivity'
      }
    }
  }, [focusTask, focusSecondsLeft, isSessionRunning])

  useEffect(() => {
    if (!focusTask || focusTotalSeconds <= 0 || focusSecondsLeft > 0) return
    if (focusCompletedNotifiedRef.current === focusTask.id) return
    focusCompletedNotifiedRef.current = focusTask.id
    try {
      localStorage.removeItem(FOCUS_STORAGE_KEY)
    } catch {
      // Ignore storage error
    }

    playChime('session-end')
    triggerHaptic([40, 60, 40])
    addToast({
      title: 'Focus Block Complete! 🎯',
      message: `"${focusTask.title}" timer finished. Tap Done to claim +${focusTask.points} pts!`,
      type: 'success',
    })
    void sendLiveNotification(`Focus Complete: ${focusTask.title}`, {
      body: `Tap Done in Taskify to claim +${focusTask.points} pts!`,
      tag: `focus-done-${focusTask.id}`,
    })
  }, [focusTask, focusTotalSeconds, focusSecondsLeft, addToast])

  const startFocusSession = (task: Task) => {
    const mins = getQuestFocusMinutes(task)
    const totalSecs = mins * 60
    const endsAt = Date.now() + totalSecs * 1000
    focusCompletedNotifiedRef.current = null
    setFocusTask(task)
    setFocusTotalSeconds(totalSecs)
    setFocusSecondsLeft(totalSecs)
    setFocusPaused(false)
    setFocusEndsAtMs(endsAt)
    try {
      localStorage.setItem(
        FOCUS_STORAGE_KEY,
        JSON.stringify({
          task,
          totalSeconds: totalSecs,
          endsAtMs: endsAt,
          paused: false,
        })
      )
    } catch {
      // Ignore storage errors
    }
    triggerHaptic(20)
  }

  const toggleFocusPause = () => {
    if (!focusTask) return
    if (focusPaused) {
      const nextEnds = Date.now() + focusSecondsLeft * 1000
      setFocusPaused(false)
      setFocusEndsAtMs(nextEnds)
      try {
        localStorage.setItem(
          FOCUS_STORAGE_KEY,
          JSON.stringify({
            task: focusTask,
            totalSeconds: focusTotalSeconds,
            endsAtMs: nextEnds,
            paused: false,
          })
        )
      } catch {
        // Ignore
      }
    } else {
      setFocusPaused(true)
      setFocusEndsAtMs(null)
      try {
        localStorage.setItem(
          FOCUS_STORAGE_KEY,
          JSON.stringify({
            task: focusTask,
            totalSeconds: focusTotalSeconds,
            paused: true,
            pausedRemaining: focusSecondsLeft,
          })
        )
      } catch {
        // Ignore
      }
    }
  }

  const stopFocusSession = () => {
    setFocusTask(null)
    setFocusSecondsLeft(0)
    setFocusTotalSeconds(0)
    setFocusPaused(false)
    setFocusEndsAtMs(null)
    try {
      localStorage.removeItem(FOCUS_STORAGE_KEY)
    } catch {
      // Ignore
    }
    if (!isSessionRunning) {
      document.title = 'Taskify | Gamified Anti-Cheat Productivity'
    }
  }

  const handleRepeatTomorrow = async (task: Task) => {
    setRepeatingId(task.id)
    try {
      await createTask({
        title: task.title,
        points: task.points,
        scheduled_date: getTomorrowDateString(),
        start_time: task.start_time ? task.start_time.slice(0, 5) : '09:00',
        end_time: task.end_time ? task.end_time.slice(0, 5) : '09:30',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to clone quest'
      addToast({ title: 'Repeat Failed', message: msg, type: 'error' })
    } finally {
      setRepeatingId(null)
    }
  }

  const handleLoadDailyRoutine = async () => {
    setAddingRoutine(true)
    const today = getLocalTodayDateString()
    let routineQuests = [
      { title: 'Morning Deep Work Session', points: 20, start_time: '09:00', end_time: '10:00' },
      { title: 'Skill Study & Practice', points: 15, start_time: '14:00', end_time: '14:45' },
      { title: 'Workout & Mobility', points: 10, start_time: '18:00', end_time: '18:30' },
    ]
    try {
      const saved = localStorage.getItem(ROUTINE_STORAGE_KEY)
      if (saved) {
        const parsed = JSON.parse(saved)
        if (Array.isArray(parsed) && parsed.length > 0) {
          routineQuests = parsed
        }
      }
    } catch {
      // Use default routine
    }
    try {
      for (const rq of routineQuests) {
        await createTask({ ...rq, scheduled_date: today })
      }
      triggerHaptic([20, 40, 20])
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not add routine'
      addToast({ title: 'Routine Error', message: msg, type: 'error' })
    } finally {
      setAddingRoutine(false)
    }
  }

  const handleSaveCurrentAsRoutine = () => {
    if (todayTasks.length === 0) return
    const template = todayTasks.slice(0, 6).map((t) => ({
      title: t.title,
      points: t.points,
      start_time: t.start_time ? t.start_time.slice(0, 5) : '09:00',
      end_time: t.end_time ? t.end_time.slice(0, 5) : '09:30',
    }))
    try {
      localStorage.setItem(ROUTINE_STORAGE_KEY, JSON.stringify(template))
      addToast({
        title: 'Custom Routine Saved',
        message: `Saved ${template.length} quests as your 1-tap Daily Routine!`,
        type: 'success',
      })
    } catch {
      addToast({
        title: 'Could Not Save Routine',
        message: 'Local storage is unavailable in this browser mode.',
        type: 'warning',
      })
    }
  }

  // Filter tasks strictly for today's local date (auto-updates at 12:00 AM via context)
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

  const executeCompleteTask = async (taskId: string, proofNote?: string) => {
    setCompletingTaskId(taskId)
    try {
      await completeTask(taskId, proofNote)
    } finally {
      setCompletingTaskId(null)
    }
  }

  const handleComplete = async (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId)
    const hasBet = gamification.active_bets.some(
      (b) => b.task_id === taskId && b.status === 'active'
    )
    if (target && (target.points >= 20 || hasBet)) {
      setProofTask(target)
      return
    }
    await executeCompleteTask(taskId)
  }

  const handleOpenChest = async () => {
    if (openingChest) return
    setOpeningChest(true)
    try {
      const reward = await openMysteryChest()
      setChestRewardModal(reward)
    } catch (err: unknown) {
      addToast({
        title: 'Chest Unavailable',
        message: err instanceof Error ? err.message : 'Could not open chest',
        type: 'warning',
      })
    } finally {
      setOpeningChest(false)
    }
  }

  const handlePayLoanFromWallet = async () => {
    if (repayingDebt) return
    setRepayingDebt(true)
    try {
      await repayPointLoan()
    } catch (err: unknown) {
      addToast({
        title: 'Debt Payment Failed',
        message: err instanceof Error ? err.message : 'Could not apply repayment',
        type: 'error',
      })
    } finally {
      setRepayingDebt(false)
    }
  }

  const ghostRival = computeGhostRivalProgress({
    dailyStats,
    localToday,
    currentMinutesOfDay: nowMinutesOfDay,
  })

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
  const lifetimePoints = profile?.lifetime_points ?? 0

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
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-black text-white">{leagueProgress.displayName}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${leagueProgress.currentLeague.badgeClass}`}
                >
                  {leagueProgress.currentLeague.difficultyLabel}
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  {lifetimePoints} XP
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
              className={`h-full rounded-full progress-animated ${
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
                className="h-full rounded-full bg-gradient-to-r from-amber-500 to-yellow-300 progress-animated"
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

      {/* 2B. Ghost Rival Race + Mystery Loot Chest Strip */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        {/* Ghost Rival Racing Bar */}
        <div
          className={`${
            gamification.chest_ready || gamification.last_chest_date === localToday
              ? 'lg:col-span-8'
              : 'lg:col-span-12'
          } rounded-2xl bg-[#111522] border border-[#1e263d] p-4 shadow-lg space-y-2.5`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Ghost className="w-4 h-4 text-purple-400" />
              <span className="text-xs font-black uppercase tracking-wider text-white">
                Ghost Rival Race
              </span>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                {ghostRival.rivalLabel}
              </span>
            </div>

            <span
              className={`text-[11px] font-bold font-mono ${
                ghostRival.status === 'ahead'
                  ? 'text-emerald-400'
                  : ghostRival.status === 'behind'
                  ? 'text-amber-300'
                  : 'text-cyan-300'
              }`}
            >
              {ghostRival.status === 'ahead'
                ? `+${ghostRival.diff} pts ahead of Ghost!`
                : ghostRival.status === 'behind'
                ? `${Math.abs(ghostRival.diff)} pts behind Ghost (${ghostRival.ghostTargetNow} pts now)`
                : `Tied with Ghost (${ghostRival.ghostTargetNow} pts)`}
            </span>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[10px] font-mono">
              <span className="w-12 text-emerald-300 font-bold shrink-0">YOU</span>
              <div className="flex-1 bg-[#090b10] h-2 rounded-full overflow-hidden border border-[#1e263d]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-emerald-400 progress-animated"
                  style={{ width: `${ghostRival.userPct}%` }}
                />
              </div>
              <span className="w-12 text-right text-white font-bold shrink-0">
                {ghostRival.userPointsToday}p
              </span>
            </div>

            <div className="flex items-center gap-2 text-[10px] font-mono">
              <span className="w-12 text-purple-300 font-bold shrink-0">GHOST</span>
              <div className="flex-1 bg-[#090b10] h-2 rounded-full overflow-hidden border border-[#1e263d]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-purple-500/80 to-pink-400/80 progress-animated"
                  style={{ width: `${ghostRival.ghostPct}%` }}
                />
              </div>
              <span className="w-12 text-right text-slate-400 font-bold shrink-0">
                {ghostRival.ghostTargetNow}p
              </span>
            </div>
          </div>
        </div>

        {/* Daily 40-Pt Mystery Loot Chest */}
        {(gamification.chest_ready || gamification.last_chest_date === localToday) && (
          <div className="lg:col-span-4 rounded-2xl bg-gradient-to-br from-[#1b1633] via-[#131729] to-[#0f1320] border border-amber-500/40 p-4 shadow-lg flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-500/35 text-amber-300 shrink-0">
                <Gift className={`w-5 h-5 ${gamification.chest_ready ? 'animate-bounce' : ''}`} />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-black text-white truncate">
                  {gamification.chest_ready ? 'Mystery Chest Ready!' : 'Today’s Chest Opened'}
                </div>
                <p className="text-[11px] text-slate-300 truncate">
                  {gamification.chest_ready
                    ? 'Roll bonus pts, voucher or shield'
                    : gamification.last_chest_reward?.label || 'Reward claimed today'}
                </p>
              </div>
            </div>

            {gamification.chest_ready && (
              <button
                type="button"
                disabled={openingChest}
                onClick={() => void handleOpenChest()}
                className="px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-[#090b10] text-xs font-black shrink-0 shadow-md active:scale-95 disabled:opacity-50"
              >
                {openingChest ? 'Opening...' : 'Open'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Loan Debt Recovery HUD (Shows whenever Point Loan debt is active) */}
      {gamification.active_loan && gamification.active_loan.remaining_owed > 0 && (() => {
        const loan = gamification.active_loan
        const paidSoFar = Math.max(0, loan.total_owed - loan.remaining_owed)
        const paidPct = Math.min(100, Math.round((paidSoFar / Math.max(1, loan.total_owed)) * 100))
        return (
          <div className="rounded-2xl bg-gradient-to-r from-[#1f1016] via-[#171222] to-[#121521] border border-red-500/40 p-4 shadow-lg space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/35 text-red-400 shrink-0">
                  <Landmark className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-black text-white uppercase tracking-wider">
                      Point Loan Debt Recovery
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/35 inline-flex items-center gap-1">
                      <Lock className="w-2.5 h-2.5" />
                      <span>{loan.unlocked_during_loan ? 'Store Frozen' : '1.5x Debt Active'}</span>
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 mt-0.5">
                    First quest points earned auto-repay this debt before entering your wallet.
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right">
                  <span className="text-xs font-black font-mono text-red-300">
                    {loan.remaining_owed} / {loan.total_owed} pts left
                  </span>
                </div>
                {walletBalance > 0 && (
                  <button
                    type="button"
                    disabled={repayingDebt}
                    onClick={() => void handlePayLoanFromWallet()}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition active:scale-95 disabled:opacity-50"
                  >
                    {repayingDebt
                      ? 'Paying...'
                      : `Pay ${Math.min(walletBalance, loan.remaining_owed)}p`}
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-1">
              <div className="w-full bg-[#090b10] h-2.5 rounded-full overflow-hidden p-0.5 border border-[#1e263d]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400 progress-animated transition-all duration-500"
                  style={{ width: `${Math.max(4, paidPct)}%` }}
                />
              </div>
              <div className="flex justify-between text-[10px] font-mono text-slate-400">
                <span>Borrowed +{loan.principal} pts</span>
                <span className="text-amber-300 font-bold">{paidPct}% Repaid</span>
                <span>Total 1.5x Owed: {loan.total_owed} pts</span>
              </div>
            </div>
          </div>
        )
      })()}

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
          {/* Active Deep-Work Focus Timer Card */}
          {focusTask && (
            <div className="rounded-2xl bg-gradient-to-br from-[#101830] via-[#141a33] to-[#0f172a] border border-cyan-500/40 p-4 shadow-[0_0_25px_rgba(6,182,212,0.18)] space-y-3 animate-in fade-in duration-200">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="p-2 rounded-xl bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 shrink-0">
                    <Timer className="w-4 h-4 animate-pulse" />
                  </span>
                  <div className="min-w-0">
                    <span className="text-[10px] font-black uppercase tracking-wider text-cyan-300 block">
                      Deep-Work Focus Mode
                    </span>
                    <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                      {focusTask.title}
                    </h4>
                  </div>
                </div>

                <div className="text-xl sm:text-2xl font-black font-mono text-white tracking-tight">
                  {String(Math.floor(focusSecondsLeft / 60)).padStart(2, '0')}:
                  {String(focusSecondsLeft % 60).padStart(2, '0')}
                </div>
              </div>

              <div className="w-full bg-[#090b10] h-2 rounded-full overflow-hidden border border-[#1e263d]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-indigo-500 to-cyan-400 progress-animated"
                  style={{
                    width: `${
                      focusTotalSeconds > 0
                        ? Math.round(((focusTotalSeconds - focusSecondsLeft) / focusTotalSeconds) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={toggleFocusPause}
                  className="py-1.5 px-3 rounded-xl bg-[#182038] hover:bg-[#1f2a48] border border-[#283354] text-slate-200 text-xs font-bold flex items-center gap-1.5 transition"
                >
                  {focusPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                  <span>{focusPaused ? 'Resume' : 'Pause'}</span>
                </button>

                <button
                  type="button"
                  onClick={stopFocusSession}
                  className="py-1.5 px-3 rounded-xl bg-red-950/40 hover:bg-red-900/60 border border-red-500/30 text-red-300 text-xs font-bold flex items-center gap-1.5 transition"
                >
                  <Square className="w-3 h-3" />
                  <span>Stop</span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const id = focusTask.id
                    stopFocusSession()
                    await handleComplete(id)
                  }}
                  className="py-1.5 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-emerald-600/25 transition active:scale-95"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Finish &amp; Claim +{focusTask.points} pts</span>
                </button>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-extrabold text-white tracking-tight flex items-center gap-2">
                <Target className="w-4 h-4 text-indigo-400" />
                <span>Today&apos;s Focus (Active Quests)</span>
              </h3>
              <span className="text-xs px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono font-bold">
                {activeTodayTasks.length}
              </span>
              {gamification.combo_count >= 1 && (
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded-full border font-mono ${
                    gamification.combo_count >= 2
                      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40 animate-pulse'
                      : 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30'
                  }`}
                  title="Complete quests within their scheduled window to build a 1.25x–1.5x point combo!"
                >
                  {gamification.combo_count}x On-Time Combo
                  {gamification.combo_multiplier > 1
                    ? ` (${gamification.combo_multiplier}×)`
                    : ''}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => startRestBreak(5, '5m Micro Rest')}
                className="inline-flex items-center gap-1 py-1.5 px-2.5 rounded-xl bg-[#122026] hover:bg-[#162b33] text-teal-300 border border-teal-500/30 text-xs font-bold transition active:scale-95"
                title="Take a 5-minute guided recharge break"
              >
                <Coffee className="w-3.5 h-3.5" />
                <span>5m Rest</span>
              </button>

              {todayTasks.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveCurrentAsRoutine}
                  className="inline-flex items-center gap-1 py-1.5 px-2 rounded-xl bg-[#151b2e] hover:bg-[#1c243d] text-slate-300 hover:text-amber-300 border border-[#232b45] text-xs font-bold transition active:scale-95"
                  title="Save today's schedule as your custom 1-tap Routine"
                >
                  <BookmarkCheck className="w-3.5 h-3.5" />
                </button>
              )}

              <button
                type="button"
                onClick={handleLoadDailyRoutine}
                disabled={addingRoutine}
                className="inline-flex items-center gap-1.5 py-1.5 px-2.5 rounded-xl bg-[#151b2e] hover:bg-[#1c243d] text-cyan-300 border border-cyan-500/30 text-xs font-bold transition active:scale-95 disabled:opacity-50"
                title="Load your daily routine quests"
              >
                <ListPlus className="w-3.5 h-3.5" />
                <span>{addingRoutine ? 'Adding...' : 'Routine'}</span>
              </button>

              <button
                onClick={handleNewTask}
                className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/25 active:scale-95"
              >
                <Plus className="w-4 h-4" />
                <span>Add Quest</span>
              </button>
            </div>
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
                    className="p-3.5 sm:p-4 rounded-2xl bg-[#111522] hover:bg-[#141928] border border-[#1e263d] transition-all flex flex-col gap-3 shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3 min-w-0">
                      <div className="flex items-start gap-3 min-w-0 flex-1">
                        {/* One-tap complete button */}
                        <button
                          onClick={() => handleComplete(task.id)}
                          disabled={isCompleting}
                          className="p-2 rounded-xl text-slate-400 hover:text-emerald-400 hover:bg-emerald-500/10 border border-transparent hover:border-emerald-500/20 transition active:scale-90 shrink-0 mt-0.5"
                          title="One-tap complete quest"
                        >
                          {isCompleting ? (
                            <span className="w-5 h-5 border-2 border-emerald-400 border-t-transparent rounded-full animate-spin inline-block" />
                          ) : (
                            <Circle className="w-5 h-5" />
                          )}
                        </button>

                        <div className="min-w-0 flex-1">
                          <h4 className="text-sm font-bold text-white break-words leading-snug">
                            {task.title}
                          </h4>
                          <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                            {task.start_time && (
                              <span className="flex items-center gap-1 text-indigo-300 font-mono whitespace-nowrap">
                                <Clock className="w-3 h-3 text-indigo-400 shrink-0" />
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

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono whitespace-nowrap">
                          +{task.points} pts
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-[#1a2238]/70">
                      <div className="flex items-center gap-1.5 shrink-0">
                        {(() => {
                          const activeBet = gamification.active_bets.find(
                            (b) => b.task_id === task.id && b.status === 'active'
                          )
                          if (activeBet) {
                            return (
                              <span
                                className="text-[10px] font-black px-2 py-1 rounded-lg bg-orange-500/20 text-orange-300 border border-orange-500/40 font-mono flex items-center gap-1 whitespace-nowrap"
                                title={`Boss Bet active: Win +${activeBet.payout_points} pts if finished by ${activeBet.deadline_time}`}
                              >
                                <Flame className="w-3 h-3 shrink-0" />
                                <span>Bet +{activeBet.payout_points}</span>
                              </span>
                            )
                          }
                          return (
                            <button
                              type="button"
                              onClick={() => setBetTask(task)}
                              className="py-1.5 px-2.5 rounded-lg bg-[#161b2e] hover:bg-amber-500/15 text-amber-300/80 hover:text-amber-300 border border-amber-500/25 text-[11px] font-bold transition flex items-center gap-1 active:scale-95 whitespace-nowrap"
                              title="Stake points in a High-Stakes Boss Bet (1.5x payout)"
                            >
                              <Flame className="w-3 h-3 shrink-0" />
                              <span>Bet</span>
                            </button>
                          )
                        })()}
                      </div>

                      <div className="flex items-center gap-1.5 ml-auto shrink-0">
                        <button
                          type="button"
                          onClick={() => startFocusSession(task)}
                          className="py-1.5 px-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition flex items-center gap-1 active:scale-95 whitespace-nowrap"
                          title="Start deep-work focus timer for this quest"
                        >
                          <Timer className="w-3.5 h-3.5 shrink-0" />
                          <span>Focus</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleRepeatTomorrow(task)}
                          disabled={repeatingId === task.id}
                          className="p-1.5 rounded-xl text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 border border-transparent hover:border-indigo-500/20 transition disabled:opacity-50"
                          title="Repeat quest tomorrow"
                        >
                          <Repeat className="w-3.5 h-3.5" />
                        </button>

                        <button
                          onClick={() => handleComplete(task.id)}
                          disabled={isCompleting}
                          className="py-1.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1 active:scale-95 shadow-md shadow-emerald-600/20 whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>Complete</span>
                        </button>
                      </div>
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
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <h4 className="text-xs font-semibold line-through text-slate-400 truncate">
                        {task.title}
                      </h4>
                      <div className="text-[10px] text-slate-500 font-mono">
                        Verified in PostgreSQL • +{task.points} pts credited
                      </div>
                    </div>
                  </div>

                  {/* Repeat Tomorrow, Edit & Delete Controls */}
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleRepeatTomorrow(task)}
                      disabled={repeatingId === task.id}
                      className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10 transition disabled:opacity-50"
                      title="Schedule this quest again tomorrow"
                    >
                      <Repeat className="w-3.5 h-3.5" />
                    </button>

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

      {/* 10-Second AI Proof Check-In Modal */}
      <ProofCheckInModal
        isOpen={Boolean(proofTask)}
        task={proofTask}
        onClose={() => setProofTask(null)}
        onConfirmComplete={async (proofNote) => {
          if (proofTask) {
            await executeCompleteTask(proofTask.id, proofNote)
          }
        }}
      />

      {/* High-Stakes Boss Bet Modal */}
      <BossBetModal
        isOpen={Boolean(betTask)}
        task={betTask}
        onClose={() => setBetTask(null)}
      />

      {/* 40/40 Daily Mystery Chest Modal */}
      <MysteryChestModal
        isOpen={Boolean(chestRewardModal)}
        reward={chestRewardModal}
        onClose={() => setChestRewardModal(null)}
      />
    </div>
  )
}
