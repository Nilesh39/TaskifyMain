'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { Database } from '@/types/database.types'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import {
  estimateFairPoints,
  findNextAvailableSlot,
  getRoundedNowMinutes,
  TimeInterval,
  timeToMinutes,
} from '@/lib/ai-scheduling'
import {
  X,
  Sparkles,
  Clock,
  Calendar as CalendarIcon,
  Trophy,
  AlertTriangle,
  Zap,
  CheckCircle2,
  Timer,
  Wand2,
} from 'lucide-react'

type Task = Database['public']['Tables']['tasks']['Row']

interface TaskModalProps {
  isOpen: boolean
  onClose: () => void
  taskToEdit?: Task | null
  defaultDate?: string
}

const POINT_PRESETS = [
  { value: 5, label: 'Quick', color: 'text-slate-200' },
  { value: 10, label: 'Standard', color: 'text-cyan-300' },
  { value: 15, label: 'Focus', color: 'text-indigo-300' },
  { value: 20, label: 'Deep', color: 'text-purple-300' },
  { value: 30, label: 'Boss', color: 'text-amber-300' },
  { value: 40, label: 'Full Quota', color: 'text-emerald-300' },
]

const QUICK_TITLES = [
  'Deep Work Session',
  'System Architecture Study',
  'Code Review & Refactor',
  'Workout & Mobility',
]

function addMinutesToTime(timeStr: string, minsToAdd: number): string {
  const [hStr, mStr] = timeStr.split(':')
  const h = parseInt(hStr, 10)
  const m = parseInt(mStr, 10)
  if (isNaN(h) || isNaN(m)) return ''
  const total = Math.min(23 * 60 + 59, h * 60 + m + minsToAdd)
  const nh = Math.floor(total / 60)
  const nm = total % 60
  return `${String(nh).padStart(2, '0')}:${String(nm).padStart(2, '0')}`
}

function getSmartDefaultTimes(): { start: string; end: string } {
  const now = new Date()
  const totalMins = now.getHours() * 60 + now.getMinutes()
  // Round up to next 5 minutes
  const roundedStart = Math.min(23 * 60 + 40, Math.ceil((totalMins + 1) / 5) * 5)
  const roundedEnd = Math.min(23 * 60 + 59, roundedStart + 30)
  const format = (mins: number) =>
    `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`
  return { start: format(roundedStart), end: format(roundedEnd) }
}

function getTomorrowDateString(): string {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function TaskModal({ isOpen, onClose, taskToEdit, defaultDate }: TaskModalProps) {
  const { tasks, localToday, createTask, updateTask } = useTaskify()

  const [title, setTitle] = useState('')
  const [points, setPoints] = useState<number>(15)
  const [scheduledDate, setScheduledDate] = useState<string>(getLocalTodayDateString())
  const [startTime, setStartTime] = useState<string>('')
  const [endTime, setEndTime] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [magicInput, setMagicInput] = useState('')
  const [magicLoading, setMagicLoading] = useState(false)
  const [magicNote, setMagicNote] = useState<string | null>(null)

  const isEditing = Boolean(taskToEdit)
  const isCompleted = taskToEdit?.status === 'completed'

  useEffect(() => {
    if (!isOpen) return

    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      if (taskToEdit) {
        setTitle(taskToEdit.title)
        setPoints(taskToEdit.points)
        setScheduledDate(taskToEdit.scheduled_date)
        const defaults = getSmartDefaultTimes()
        setStartTime(taskToEdit.start_time ? taskToEdit.start_time.slice(0, 5) : defaults.start)
        setEndTime(taskToEdit.end_time ? taskToEdit.end_time.slice(0, 5) : defaults.end)
      } else {
        const defaults = getSmartDefaultTimes()
        setTitle('')
        setPoints(15)
        setScheduledDate(defaultDate || getLocalTodayDateString())
        setStartTime(defaults.start)
        setEndTime(defaults.end)
      }
      setMagicInput('')
      setMagicNote(null)
      setError(null)
    })

    return () => {
      active = false
    }
  }, [taskToEdit, isOpen, defaultDate])

  const durationMinutes = useMemo(() => {
    if (!startTime || !endTime) return null
    const [sh, sm] = startTime.split(':').map(Number)
    const [eh, em] = endTime.split(':').map(Number)
    if ([sh, sm, eh, em].some(isNaN)) return null
    return eh * 60 + em - (sh * 60 + sm)
  }, [startTime, endTime])

  const fairEstimate = useMemo(
    () => estimateFairPoints(durationMinutes, title),
    [durationMinutes, title]
  )

  const bookedForDate = useMemo<TimeInterval[]>(() => {
    return tasks
      .filter((t) => t.scheduled_date === scheduledDate && t.id !== taskToEdit?.id)
      .map((t) => {
        const s = timeToMinutes(t.start_time)
        const e = timeToMinutes(t.end_time)
        return s !== null && e !== null && e > s ? { start: s, end: e } : null
      })
      .filter((x): x is TimeInterval => x !== null)
  }, [tasks, scheduledDate, taskToEdit?.id])

  const conflictingTask = useMemo(() => {
    const curStart = timeToMinutes(startTime)
    const curEnd = timeToMinutes(endTime)
    if (curStart === null || curEnd === null || curEnd <= curStart) return null
    return (
      tasks.find((t) => {
        if (t.scheduled_date !== scheduledDate || t.id === taskToEdit?.id) return false
        const s = timeToMinutes(t.start_time)
        const e = timeToMinutes(t.end_time)
        return s !== null && e !== null && curStart < e && curEnd > s
      }) || null
    )
  }, [tasks, scheduledDate, startTime, endTime, taskToEdit?.id])

  const handleUseNextFreeSlot = () => {
    const mins = durationMinutes && durationMinutes > 0 ? durationMinutes : 30
    const minStart = scheduledDate === localToday ? getRoundedNowMinutes() : 9 * 60
    const slot = findNextAvailableSlot(bookedForDate, minStart, mins)
    setStartTime(slot.start)
    setEndTime(slot.end)
  }

  const handleMagicParse = async () => {
    if (!magicInput.trim() || magicLoading) return
    setMagicLoading(true)
    setError(null)
    setMagicNote(null)

    try {
      const now = new Date()
      const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`
      const res = await fetch('/api/ai/parse-quest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: magicInput.trim(),
          local_date: getLocalTodayDateString(),
          current_time: currentHHMM,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Could not parse quest text')
      }

      if (json.quest) {
        setTitle(json.quest.title || '')
        setPoints(json.quest.points || 15)
        setScheduledDate(json.quest.scheduled_date || getLocalTodayDateString())
        setStartTime(json.quest.start_time || '09:00')
        setEndTime(json.quest.end_time || '09:30')
        setMagicNote(
          `${json.quest.confidence_note || 'Auto-filled'} (${
            json.source === 'gemini' ? 'Gemini' : 'Smart Parser'
          })`
        )
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Magic Fill failed')
    } finally {
      setMagicLoading(false)
    }
  }

  if (!isOpen) return null

  const isLoweringPointsOnCompleted = isCompleted && taskToEdit && points < taskToEdit.points
  const todayStr = getLocalTodayDateString()
  const tomorrowStr = getTomorrowDateString()

  const handleDurationPreset = (mins: number) => {
    const baseStart = startTime || getSmartDefaultTimes().start
    setStartTime(baseStart)
    setEndTime(addMinutesToTime(baseStart, mins))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!title.trim()) {
      setError('Quest Title is mandatory.')
      return
    }
    if (!points || !Number.isInteger(points) || points <= 0 || points > 100) {
      setError('Points Value is mandatory and must be between 1 and 100.')
      return
    }
    if (!scheduledDate) {
      setError('Scheduled Date is mandatory.')
      return
    }
    if (!startTime) {
      setError('Start Time is mandatory.')
      return
    }
    if (!endTime) {
      setError('End Time is mandatory.')
      return
    }
    if (durationMinutes === null || durationMinutes <= 0) {
      setError('End Time must be strictly after Start Time.')
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      if (isEditing && taskToEdit) {
        await updateTask(taskToEdit.id, {
          title: title.trim(),
          points,
          scheduled_date: scheduledDate,
          start_time: startTime,
          end_time: endTime,
        })
      } else {
        await createTask({
          title: title.trim(),
          points,
          scheduled_date: scheduledDate,
          start_time: startTime,
          end_time: endTime,
        })
      }
      onClose()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Operation failed'
      setError(message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full sm:max-w-lg bg-[#0f1320] border border-[#232c47] rounded-t-3xl sm:rounded-2xl shadow-[0_0_50px_rgba(79,70,229,0.2)] relative overflow-hidden max-h-[88dvh] pb-[env(safe-area-inset-bottom)] flex flex-col">
        {/* Top Neon Accent Bar */}
        <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-cyan-400 shrink-0" />

        {/* Header */}
        <div className="p-5 pb-3 border-b border-[#1e263d] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600/30 to-purple-600/30 border border-indigo-500/30 text-indigo-300 shadow-inner">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-white">
                  {isEditing ? 'Edit Quest' : 'Create New Quest'}
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-300 border border-indigo-500/30 uppercase tracking-wider">
                  {isEditing ? 'Update' : 'Mandatory Setup'}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5">
                All fields marked <span className="text-rose-400 font-bold">*</span> are required for verified focus tracking.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-[#1a2135] transition"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {isLoweringPointsOnCompleted && taskToEdit && (
            <div className="p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Point Reversal Warning:</strong> Reducing points from {taskToEdit.points} to {points} on a completed quest deducts {taskToEdit.points - points} pts from your wallet and daily stats.
              </div>
            </div>
          )}

          {!isEditing && (
            <div className="p-3 rounded-2xl bg-gradient-to-r from-purple-950/40 via-[#121629] to-indigo-950/40 border border-purple-500/30 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-extrabold text-purple-200 flex items-center gap-1.5 uppercase tracking-wider">
                  <Wand2 className="w-3.5 h-3.5 text-amber-300" />
                  <span>AI Magic Fill</span>
                </span>
                <span className="text-[10px] text-slate-400">Type naturally to auto-fill</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={magicInput}
                  onChange={(e) => setMagicInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      void handleMagicParse()
                    }
                  }}
                  placeholder="e.g. Revise System Design tomorrow 4pm for 45m"
                  className="flex-1 bg-[#090b10] border border-[#232b45] focus:border-purple-500 text-xs text-white rounded-xl px-3 py-2 outline-none placeholder:text-slate-600"
                />
                <button
                  type="button"
                  onClick={() => void handleMagicParse()}
                  disabled={magicLoading || magicInput.trim().length < 3}
                  className="px-3 py-2 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold transition disabled:opacity-50 shrink-0"
                >
                  {magicLoading ? '...' : 'Fill'}
                </button>
              </div>
              {magicNote && (
                <p className="text-[10px] text-emerald-300 font-medium">{magicNote}</p>
              )}
            </div>
          )}

          {/* 1. Quest Title */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider">
                Quest Title <span className="text-rose-400">*</span>
              </label>
              <span className="text-[10px] font-mono text-slate-500">{title.length}/120</span>
            </div>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Complete Systems Architecture Chapter 4"
              className="w-full bg-[#090b10] border border-[#1e263d] focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 text-sm text-white rounded-xl px-3.5 py-2.5 transition outline-none placeholder:text-slate-600"
            />
            {!isEditing && !title && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_TITLES.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => setTitle(sample)}
                    className="text-[10px] px-2 py-0.5 rounded-lg bg-[#161b2c] hover:bg-[#1e253b] text-slate-400 hover:text-indigo-300 border border-[#232b45] transition"
                  >
                    + {sample}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 2. Points Value (Tier Grid + Custom Input) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Points Reward <span className="text-rose-400">*</span></span>
              </label>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] text-slate-400">Custom:</span>
                <input
                  type="number"
                  required
                  min={1}
                  max={100}
                  value={points || ''}
                  onChange={(e) => setPoints(Math.max(0, Math.min(100, Number(e.target.value))))}
                  className="w-16 bg-[#090b10] border border-[#1e263d] focus:border-amber-400 text-xs text-amber-300 font-black font-mono text-center rounded-lg py-1 outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
              {POINT_PRESETS.map((preset) => {
                const isSelected = points === preset.value
                return (
                  <button
                    key={preset.value}
                    type="button"
                    onClick={() => setPoints(preset.value)}
                    className={`py-2 px-1.5 rounded-xl border flex flex-col items-center justify-center transition-all ${
                      isSelected
                        ? 'bg-indigo-600/25 border-indigo-400 shadow-[0_0_12px_rgba(99,102,241,0.25)] sm:scale-[1.03]'
                        : 'bg-[#121624] hover:bg-[#181e33] border-[#1e263d]'
                    }`}
                  >
                    <span className={`text-xs font-black font-mono ${preset.color}`}>
                      +{preset.value}
                    </span>
                    <span className="text-[9px] text-slate-400 font-medium mt-0.5">
                      {preset.label}
                    </span>
                  </button>
                )
              })}
            </div>

            {durationMinutes !== null && durationMinutes > 0 && (
              <div
                className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border text-[11px] ${
                  points > fairEstimate.max
                    ? 'bg-amber-950/40 border-amber-500/35 text-amber-200'
                    : 'bg-[#0b0e17] border-[#1e263d] text-slate-400'
                }`}
              >
                <span>
                  {points > fairEstimate.max
                    ? `High reward for ${durationMinutes}m — fair guide is ~${fairEstimate.recommended} pts`
                    : `Effort guide for ${durationMinutes}m: ~${fairEstimate.recommended} pts (${fairEstimate.label})`}
                </span>
                {points !== fairEstimate.recommended && (
                  <button
                    type="button"
                    onClick={() => setPoints(fairEstimate.recommended)}
                    className="px-2 py-0.5 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 text-indigo-300 border border-indigo-500/30 font-bold shrink-0 transition"
                  >
                    Use +{fairEstimate.recommended}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* 3. Scheduled Date + Quick Chips */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span>Scheduled Date <span className="text-rose-400">*</span></span>
              </label>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setScheduledDate(todayStr)}
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border transition ${
                    scheduledDate === todayStr
                      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                      : 'bg-[#151a2b] text-slate-400 border-[#232b45] hover:text-white'
                  }`}
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => setScheduledDate(tomorrowStr)}
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-lg border transition ${
                    scheduledDate === tomorrowStr
                      ? 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'
                      : 'bg-[#151a2b] text-slate-400 border-[#232b45] hover:text-white'
                  }`}
                >
                  Tomorrow
                </button>
              </div>
            </div>
            <input
              type="date"
              required
              value={scheduledDate}
              onChange={(e) => setScheduledDate(e.target.value)}
              className="w-full bg-[#090b10] border border-[#1e263d] focus:border-cyan-500 text-sm text-white rounded-xl px-3.5 py-2.5 outline-none"
            />
          </div>

          {/* 4. Mandatory Time Window + Duration Pills */}
          <div className="p-3.5 rounded-2xl bg-[#0b0e17] border border-[#1e263d] space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 text-emerald-400" />
                <span>Focus Time Block <span className="text-rose-400">*</span></span>
              </span>

              {durationMinutes !== null && (
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                    durationMinutes > 0
                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      : 'bg-red-500/15 text-red-300 border-red-500/30'
                  }`}
                >
                  {durationMinutes > 0 ? `${durationMinutes} min block` : 'Invalid range'}
                </span>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-indigo-400" />
                  <span>Start Time <span className="text-rose-400">*</span></span>
                </label>
                <input
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full min-w-0 bg-[#121624] border border-[#232b45] focus:border-indigo-500 text-sm text-white rounded-xl px-2.5 sm:px-3 py-2 outline-none font-mono"
                />
              </div>

              <div className="min-w-0">
                <label className="block text-[11px] font-semibold text-slate-400 mb-1 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-cyan-400" />
                  <span>End Time <span className="text-rose-400">*</span></span>
                </label>
                <input
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full min-w-0 bg-[#121624] border border-[#232b45] focus:border-cyan-500 text-sm text-white rounded-xl px-2.5 sm:px-3 py-2 outline-none font-mono"
                />
              </div>
            </div>

            {/* Quick Duration Setters */}
            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[10px] text-slate-500 font-semibold">Quick length:</span>
              <div className="flex items-center gap-1.5">
                {[15, 30, 60, 90].map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => handleDurationPreset(mins)}
                    className={`text-[10px] font-bold px-2 py-1 rounded-lg border transition ${
                      durationMinutes === mins
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                        : 'bg-[#141928] text-slate-400 border-[#232b45] hover:text-white'
                    }`}
                  >
                    +{mins}m
                  </button>
                ))}
              </div>
            </div>

            {conflictingTask && (
              <div className="p-2.5 rounded-xl bg-amber-950/40 border border-amber-500/35 text-amber-200 text-[11px] flex items-center justify-between gap-2">
                <span className="truncate">
                  Overlaps &ldquo;{conflictingTask.title}&rdquo; (
                  {conflictingTask.start_time?.slice(0, 5)}–{conflictingTask.end_time?.slice(0, 5)})
                </span>
                <button
                  type="button"
                  onClick={handleUseNextFreeSlot}
                  className="px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-200 border border-amber-500/40 font-bold shrink-0 transition"
                >
                  Next Free Slot
                </button>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="pt-1 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-bold transition border border-[#232b45]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-[1.5] py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 via-purple-600 to-indigo-600 hover:from-indigo-500 hover:to-purple-500 text-white font-extrabold text-xs transition shadow-lg shadow-indigo-600/30 active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {submitting ? (
                <>
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Saving Quest...</span>
                </>
              ) : (
                <>
                  {isEditing ? <CheckCircle2 className="w-4 h-4" /> : <Zap className="w-4 h-4" />}
                  <span>{isEditing ? 'Save Changes' : `Add Quest (+${points} pts)`}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
