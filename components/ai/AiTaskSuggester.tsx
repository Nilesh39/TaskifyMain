'use client'

import React, { useState, useMemo } from 'react'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import {
  findNextAvailableSlot,
  getRoundedNowMinutes,
  minutesToTime,
  TimeInterval,
  timeToMinutes,
} from '@/lib/ai-scheduling'
import {
  Sparkles,
  ChevronDown,
  ChevronUp,
  Plus,
  Bot,
  Send,
  Check,
  Clock,
  Lightbulb,
  CalendarRange,
  Zap,
  Edit2,
  ListPlus,
  CheckCheck,
} from 'lucide-react'

interface SuggestedTask {
  title: string
  points: number
  estimated_minutes: number
  reason?: string
  day_offset?: number
  scheduled_date?: string
  recommended_start?: string
  recommended_end?: string
}

interface AiTaskSuggesterProps {
  defaultOpen?: boolean
  defaultMode?: 'today' | 'sprint'
  anchorDate?: string
  titleLabel?: string
}

export function AiTaskSuggester({
  defaultOpen = false,
  defaultMode = 'today',
  anchorDate,
  titleLabel,
}: AiTaskSuggesterProps) {
  const { tasks, todayStats, profile, localToday, createTask, addToast } = useTaskify()

  const [isOpen, setIsOpen] = useState(defaultOpen)
  const [mode, setMode] = useState<'today' | 'sprint'>(defaultMode)
  const [sprintDays, setSprintDays] = useState<number>(3)
  const [goal, setGoal] = useState('')
  const [loading, setLoading] = useState(false)
  const [addingAll, setAddingAll] = useState(false)
  const [suggestions, setSuggestions] = useState<SuggestedTask[]>([])
  const [addedIndexes, setAddedIndexes] = useState<Set<number>>(new Set())
  const [editingIndex, setEditingIndex] = useState<number | null>(null)
  const [sourceMeta, setSourceMeta] = useState<{
    source: 'gemini' | 'heuristic'
    cached?: boolean
  } | null>(null)
  const [error, setError] = useState<string | null>(null)

  const todayTasks = useMemo(
    () => tasks.filter((t) => t.scheduled_date === localToday),
    [tasks, localToday]
  )
  const pointsEarnedToday = todayStats?.points_earned ?? 0
  const quotaRemaining = Math.max(0, 40 - pointsEarnedToday)
  const bonusClaimedToday = profile?.last_bonus_date === localToday

  const exampleGoals =
    mode === 'sprint'
      ? [
          'Prepare for System Design Interview',
          'Ship Portfolio Full-Stack Upgrade',
          'Master PostgreSQL Indexes & RLS',
        ]
      : [
          'Finish Next.js Database Migration',
          'Prepare for System Design Interview',
          'Deep Work Focus & Exercise',
        ]

  const getCurrentLocalHHMM = () => {
    const now = new Date()
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
  }

  const handleSuggest = async (targetGoal: string, overrideMode?: 'today' | 'sprint') => {
    if (!targetGoal.trim()) return
    const activeMode = overrideMode || mode

    setLoading(true)
    setError(null)
    setAddedIndexes(new Set())
    setEditingIndex(null)

    try {
      const res = await fetch('/api/ai/suggest-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          goal: targetGoal.trim(),
          local_date: getLocalTodayDateString(),
          target_date: anchorDate || getLocalTodayDateString(),
          current_time: getCurrentLocalHHMM(),
          mode: activeMode,
          sprint_days: sprintDays,
        }),
      })

      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to generate task suggestions')
      }

      setSuggestions(json.tasks || [])
      setSourceMeta({
        source: json.source === 'gemini' ? 'gemini' : 'heuristic',
        cached: Boolean(json.cached),
      })
      setIsOpen(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI task generation error'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  const getBookedIntervalsForDate = (
    dateStr: string,
    extraBlocks: TimeInterval[] = []
  ): TimeInterval[] => {
    const existing = tasks
      .filter((t) => t.scheduled_date === dateStr)
      .map((t) => {
        const s = timeToMinutes(t.start_time)
        const e = timeToMinutes(t.end_time)
        return s !== null && e !== null && e > s ? { start: s, end: e } : null
      })
      .filter((x): x is TimeInterval => x !== null)

    return [...existing, ...extraBlocks]
  }

  const resolveTaskSlot = (
    task: SuggestedTask,
    extraBlocksByDate?: Map<string, TimeInterval[]>
  ) => {
    const targetDate = task.scheduled_date || anchorDate || getLocalTodayDateString()
    const extra = extraBlocksByDate?.get(targetDate) || []
    const booked = getBookedIntervalsForDate(targetDate, extra)

    const explicitStart = timeToMinutes(task.recommended_start)
    const explicitEnd = timeToMinutes(task.recommended_end)
    const duration = Math.max(15, task.estimated_minutes || 30)

    const hasConflict =
      explicitStart !== null &&
      explicitEnd !== null &&
      explicitEnd > explicitStart &&
      booked.some((b) => explicitStart < b.end && explicitEnd > b.start)

    if (
      explicitStart !== null &&
      explicitEnd !== null &&
      explicitEnd > explicitStart &&
      !hasConflict
    ) {
      return {
        scheduled_date: targetDate,
        start_time: minutesToTime(explicitStart),
        end_time: minutesToTime(explicitEnd),
        interval: { start: explicitStart, end: explicitEnd },
      }
    }

    const minStart = targetDate === localToday ? getRoundedNowMinutes() : 9 * 60
    const slot = findNextAvailableSlot(booked, minStart, duration)
    return {
      scheduled_date: targetDate,
      start_time: slot.start,
      end_time: slot.end,
      interval: { start: slot.startMins, end: slot.endMins },
    }
  }

  const handleAddSuggestion = async (task: SuggestedTask, index: number) => {
    try {
      const slot = resolveTaskSlot(task)
      await createTask({
        title: task.title,
        points: task.points,
        scheduled_date: slot.scheduled_date,
        start_time: slot.start_time,
        end_time: slot.end_time,
      })

      setAddedIndexes((prev) => new Set(prev).add(index))
      if (editingIndex === index) setEditingIndex(null)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add quest'
      addToast({ title: 'Error Adding Quest', message: msg, type: 'error' })
    }
  }

  const handleAddAllRemaining = async () => {
    const pendingEntries = suggestions
      .map((st, idx) => ({ st, idx }))
      .filter(({ idx }) => !addedIndexes.has(idx))

    if (pendingEntries.length === 0) return

    setAddingAll(true)
    const extraBlocksByDate = new Map<string, TimeInterval[]>()
    const newlyAdded = new Set(addedIndexes)
    let addedCount = 0

    try {
      for (const { st, idx } of pendingEntries) {
        const slot = resolveTaskSlot(st, extraBlocksByDate)
        await createTask({
          title: st.title,
          points: st.points,
          scheduled_date: slot.scheduled_date,
          start_time: slot.start_time,
          end_time: slot.end_time,
        })

        const arr = extraBlocksByDate.get(slot.scheduled_date) || []
        arr.push(slot.interval)
        extraBlocksByDate.set(slot.scheduled_date, arr)

        newlyAdded.add(idx)
        addedCount++
      }

      setAddedIndexes(newlyAdded)
      setEditingIndex(null)
      addToast({
        title: `Added ${addedCount} AI Quests`,
        message: 'All quests scheduled into non-overlapping time blocks!',
        type: 'success',
      })
    } catch (err: unknown) {
      setAddedIndexes(newlyAdded)
      const msg = err instanceof Error ? err.message : 'Failed while adding quests'
      addToast({ title: 'Batch Add Interrupted', message: msg, type: 'error' })
    } finally {
      setAddingAll(false)
    }
  }

  const updateSuggestionField = (
    idx: number,
    patch: Partial<SuggestedTask>
  ) => {
    setSuggestions((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item))
    )
  }

  const remainingCount = suggestions.filter((_, idx) => !addedIndexes.has(idx)).length
  const todayPendingCount = suggestions.filter(
    (st, idx) =>
      !addedIndexes.has(idx) &&
      (st.scheduled_date || anchorDate || localToday) === localToday
  ).length
  const willTriggerBonus =
    !bonusClaimedToday && todayTasks.length < 5 && todayTasks.length + todayPendingCount >= 5

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#121624] via-[#161a2c] to-[#121624] border border-[#1e263d] overflow-hidden shadow-xl transition-all">
      {/* Collapsible Header */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-4 flex items-center justify-between text-left hover:bg-white/[0.02] transition"
      >
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-tr from-purple-600 to-indigo-600 text-white shadow-md shadow-indigo-600/30">
            <Sparkles className="w-5 h-5 text-amber-300 animate-pulse" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                {titleLabel || 'AI Questline Suggester'}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                Context-Aware
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              {quotaRemaining > 0
                ? `${quotaRemaining} pts left for today’s 40-pt goal • Non-overlapping slots`
                : 'Daily 40-pt quota met! Plan bonus XP or a multi-day sprint.'}
            </p>
          </div>
        </div>

        <div className="text-slate-400 p-1 rounded-lg hover:bg-white/10 transition">
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Expanded Content */}
      {isOpen && (
        <div className="p-4 pt-0 border-t border-[#1e263d]/60 space-y-3.5 animate-in fade-in duration-200">
          {/* Context Telemetry & Mode Switcher */}
          <div className="pt-3 flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-1 rounded-xl bg-[#0a0c13] border border-[#1e263d]">
              <button
                type="button"
                onClick={() => setMode('today')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                  mode === 'today'
                    ? 'bg-purple-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <Zap className="w-3 h-3" />
                <span>Single Day</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('sprint')}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold flex items-center gap-1 transition ${
                  mode === 'sprint'
                    ? 'bg-cyan-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                <CalendarRange className="w-3 h-3" />
                <span>Multi-Day Sprint</span>
              </button>
            </div>

            {mode === 'sprint' ? (
              <div className="flex items-center gap-1">
                {[2, 3, 5, 7].map((days) => (
                  <button
                    key={days}
                    type="button"
                    onClick={() => setSprintDays(days)}
                    className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border transition ${
                      sprintDays === days
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : 'bg-[#0a0c13] text-slate-400 border-[#1e263d] hover:text-white'
                    }`}
                  >
                    {days}d
                  </button>
                ))}
              </div>
            ) : (
              <span className="text-[10px] font-mono text-slate-400 bg-[#0a0c13] px-2.5 py-1 rounded-lg border border-[#1e263d]">
                Planned today: <strong className="text-amber-300">{todayTasks.length}/5</strong>
              </span>
            )}
          </div>

          {error && (
            <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs">
              {error}
            </div>
          )}

          {/* Goal Input Field */}
          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleSuggest(goal)
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Bot className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder={
                  mode === 'sprint'
                    ? `Plan a ${sprintDays}-day sprint (e.g. Build SaaS MVP)`
                    : 'Enter a goal (e.g. Master PostgreSQL RLS & Indexes)'
                }
                className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-purple-500 text-xs text-white rounded-xl pl-10 pr-3.5 py-2.5 outline-none placeholder:text-slate-600 font-medium"
              />
            </div>

            <button
              type="submit"
              disabled={loading || !goal.trim()}
              className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 text-white text-xs font-bold transition shadow-md shadow-purple-600/25 flex items-center justify-center gap-1.5 active:scale-95 disabled:opacity-50 shrink-0"
            >
              {loading ? (
                <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              ) : (
                <>
                  <Send className="w-3.5 h-3.5" />
                  <span>{mode === 'sprint' ? `Plan ${sprintDays}d` : 'Breakdown'}</span>
                </>
              )}
            </button>
          </form>

          {/* Example Quick Goal Chips */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-[11px] text-slate-500 flex items-center gap-1 font-semibold">
              <Lightbulb className="w-3 h-3 text-amber-400" />
              Try:
            </span>
            {exampleGoals.map((eg) => (
              <button
                key={eg}
                type="button"
                onClick={() => {
                  setGoal(eg)
                  handleSuggest(eg)
                }}
                className="text-[11px] px-2.5 py-1 rounded-lg bg-[#0e111a] hover:bg-[#1a2135] text-slate-400 hover:text-purple-300 border border-[#1e263d] transition active:scale-95"
              >
                {eg}
              </button>
            ))}
          </div>

          {/* Suggestions List */}
          {suggestions.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#1e263d]/50">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-300 font-bold">
                    {mode === 'sprint' ? `${sprintDays}-Day Questline` : 'Suggested Quests'}
                  </span>
                  {sourceMeta && (
                    <span
                      className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        sourceMeta.source === 'gemini'
                          ? 'bg-purple-500/15 text-purple-300 border-purple-500/30'
                          : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      }`}
                    >
                      {sourceMeta.source === 'gemini' ? 'Gemini 2.5 Flash' : 'Smart Heuristic'}
                      {sourceMeta.cached ? ' • Cached' : ''}
                    </span>
                  )}
                </div>

                {remainingCount > 0 && (
                  <button
                    type="button"
                    onClick={handleAddAllRemaining}
                    disabled={addingAll}
                    className="py-1 px-2.5 rounded-lg bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white text-[11px] font-bold flex items-center gap-1 shadow-sm active:scale-95 disabled:opacity-50"
                  >
                    {addingAll ? (
                      <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <ListPlus className="w-3.5 h-3.5" />
                    )}
                    <span>
                      Add All ({remainingCount})
                      {willTriggerBonus ? ' +10 Bonus!' : ''}
                    </span>
                  </button>
                )}
                {remainingCount === 0 && (
                  <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                    <CheckCheck className="w-3.5 h-3.5" />
                    All Scheduled
                  </span>
                )}
              </div>

              {suggestions.map((st, idx) => {
                const isAdded = addedIndexes.has(idx)
                const isEditing = editingIndex === idx

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#0a0c13] border border-[#1e263d] space-y-2 hover:border-purple-500/30 transition shadow-sm"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <h4 className="text-xs font-bold text-white truncate">{st.title}</h4>
                        {st.reason && (
                          <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">
                            {st.reason}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-400 font-mono">
                          {st.scheduled_date && (
                            <span className="text-cyan-300">{st.scheduled_date}</span>
                          )}
                          {st.recommended_start && st.recommended_end && (
                            <span>
                              {st.recommended_start}–{st.recommended_end}
                            </span>
                          )}
                          {st.estimated_minutes && (
                            <span className="flex items-center gap-1 text-slate-500">
                              <Clock className="w-3 h-3" />
                              <span>~{st.estimated_minutes}m</span>
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-extrabold px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
                          +{st.points} pts
                        </span>

                        {!isAdded && (
                          <button
                            type="button"
                            onClick={() => setEditingIndex(isEditing ? null : idx)}
                            className="p-1.5 rounded-lg bg-[#141928] hover:bg-[#1e263d] text-slate-400 hover:text-indigo-300 border border-[#1e263d] transition"
                            title="Quick-edit title, date, or time"
                          >
                            <Edit2 className="w-3 h-3" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleAddSuggestion(st, idx)}
                          disabled={isAdded || addingAll}
                          className={`py-1.5 px-2.5 rounded-lg text-xs font-bold transition flex items-center gap-1 active:scale-95 ${
                            isAdded
                              ? 'bg-emerald-950/60 text-emerald-400 border border-emerald-500/30 cursor-default'
                              : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm'
                          }`}
                        >
                          {isAdded ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Added</span>
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              <span>Add</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* Inline Quick-Edit Drawer */}
                    {isEditing && !isAdded && (
                      <div className="pt-2 border-t border-[#1e263d] grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <input
                          type="text"
                          value={st.title}
                          maxLength={120}
                          onChange={(e) => updateSuggestionField(idx, { title: e.target.value })}
                          className="col-span-2 sm:col-span-4 bg-[#111522] border border-[#232b45] rounded-lg px-2.5 py-1.5 text-white outline-none focus:border-purple-500"
                          placeholder="Quest title"
                        />
                        <input
                          type="date"
                          value={st.scheduled_date || anchorDate || localToday}
                          onChange={(e) =>
                            updateSuggestionField(idx, { scheduled_date: e.target.value })
                          }
                          className="bg-[#111522] border border-[#232b45] rounded-lg px-2 py-1 text-slate-200 outline-none font-mono"
                        />
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={st.points}
                          onChange={(e) =>
                            updateSuggestionField(idx, {
                              points: Math.max(1, Math.min(100, Number(e.target.value) || 5)),
                            })
                          }
                          className="bg-[#111522] border border-[#232b45] rounded-lg px-2 py-1 text-amber-300 outline-none font-mono"
                        />
                        <input
                          type="time"
                          value={st.recommended_start || '09:00'}
                          onChange={(e) =>
                            updateSuggestionField(idx, { recommended_start: e.target.value })
                          }
                          className="bg-[#111522] border border-[#232b45] rounded-lg px-2 py-1 text-slate-200 outline-none font-mono"
                        />
                        <input
                          type="time"
                          value={st.recommended_end || '09:30'}
                          onChange={(e) =>
                            updateSuggestionField(idx, { recommended_end: e.target.value })
                          }
                          className="bg-[#111522] border border-[#232b45] rounded-lg px-2 py-1 text-slate-200 outline-none font-mono"
                        />
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
