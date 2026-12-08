'use client'

import React, { useState } from 'react'
import { Database } from '@/types/database.types'
import { useTaskify } from '@/lib/taskify-context'
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Plus,
  Bell,
  BellOff,
  CheckCircle2,
  Info,
  Edit2,
  Trash2,
  Check,
  Repeat,
} from 'lucide-react'
import { TaskModal } from '@/components/modals/TaskModal'
import { ConfirmReversalModal } from '@/components/modals/ConfirmReversalModal'
import { AiTaskSuggester } from '@/components/ai/AiTaskSuggester'

type Task = Database['public']['Tables']['tasks']['Row']

function getNextDayString(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + 1)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function CalendarView() {
  const {
    tasks,
    localToday,
    createTask,
    completeTask,
    deleteTask,
    notificationsEnabled,
    notificationPermission,
    needsIosInstallForAlerts,
    toggleNotifications,
    sendTestNotification,
    addToast,
  } = useTaskify()

  const [selectedDate, setSelectedDate] = useState<string>(localToday)
  const [isTaskModalOpen, setIsTaskModalOpen] = useState(false)
  const [taskToEdit, setTaskToEdit] = useState<Task | null>(null)
  const [taskToDelete, setTaskToDelete] = useState<Task | null>(null)
  const [completingTaskId, setCompletingTaskId] = useState<string | null>(null)
  const [repeatingTaskId, setRepeatingTaskId] = useState<string | null>(null)
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(new Date())

  // Generate Month Matrix
  const year = currentMonthDate.getFullYear()
  const month = currentMonthDate.getMonth()

  const monthName = currentMonthDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

  // First day of month (0 = Sun, 1 = Mon...)
  const firstDayIndex = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const prevMonth = () => {
    setCurrentMonthDate(new Date(year, month - 1, 1))
  }

  const nextMonth = () => {
    setCurrentMonthDate(new Date(year, month + 1, 1))
  }

  // Filter tasks for the selected date
  const tasksForSelectedDate = tasks.filter((t) => t.scheduled_date === selectedDate)
  const plannedPoints = tasksForSelectedDate.reduce((sum, t) => sum + t.points, 0)
  const earnedPoints = tasksForSelectedDate
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + t.points, 0)

  const isFutureDate = selectedDate > localToday
  const isTodaySelected = selectedDate === localToday

  const handleComplete = async (taskId: string) => {
    setCompletingTaskId(taskId)
    try {
      await completeTask(taskId)
    } finally {
      setCompletingTaskId(null)
    }
  }

  const handleOpenNew = () => {
    setTaskToEdit(null)
    setIsTaskModalOpen(true)
  }

  const handleEdit = (task: Task) => {
    setTaskToEdit(task)
    setIsTaskModalOpen(true)
  }

  const handleRepeatNextDay = async (task: Task) => {
    setRepeatingTaskId(task.id)
    try {
      await createTask({
        title: task.title,
        points: task.points,
        scheduled_date: getNextDayString(task.scheduled_date),
        start_time: task.start_time ? task.start_time.slice(0, 5) : '09:00',
        end_time: task.end_time ? task.end_time.slice(0, 5) : '09:30',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not clone quest'
      addToast({ title: 'Repeat Failed', message: msg, type: 'error' })
    } finally {
      setRepeatingTaskId(null)
    }
  }

  return (
    <div className="space-y-6 pb-28 lg:pb-6 animate-in fade-in duration-300">
      {/* Header (Mobile full title, Desktop action bar) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="lg:hidden">
          <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-cyan-400" />
            <span>Future Calendar Planning</span>
          </h2>
          <p className="text-xs text-slate-400">
            Schedule future quests that unlock automatically at 12:00 AM local time.
          </p>
        </div>

        <div className="hidden lg:flex items-center gap-2 text-xs text-slate-400">
          <CalendarIcon className="w-4 h-4 text-cyan-400" />
          <span>Click any date on the matrix to inspect or plan quests.</span>
        </div>

        <button
          onClick={handleOpenNew}
          className="inline-flex items-center gap-1.5 py-1.5 lg:py-2 px-3 lg:px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition shadow-md shadow-cyan-600/25 active:scale-95"
        >
          <Plus className="w-4 h-4" />
          <span>Plan Ahead</span>
        </button>
      </div>

      {/* Desktop 12-Col Split Workspace / Mobile Stack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left on Laptop: Interactive Month Picker & Task Matrix */}
        <div className="order-2 lg:order-1 lg:col-span-7 bg-[#111522] border border-[#1e263d] rounded-2xl p-4 lg:p-5 shadow-xl">
          <div className="flex items-center justify-between mb-4">
            <button
              onClick={prevMonth}
              className="p-1.5 lg:p-2 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 border border-[#232b45] transition"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <span className="text-sm lg:text-base font-extrabold text-white tracking-wide">
              {monthName}
            </span>

            <button
              onClick={nextMonth}
              className="p-1.5 lg:p-2 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 border border-[#232b45] transition"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* Days of week header */}
          <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] lg:text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
            <span>Sun</span>
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
          </div>

          {/* Calendar Grid */}
          <div className="grid grid-cols-7 gap-1.5 lg:gap-2">
            {Array.from({ length: firstDayIndex }).map((_, i) => (
              <div key={`empty-${i}`} className="h-11 lg:h-16" />
            ))}

            {Array.from({ length: daysInMonth }).map((_, i) => {
              const dayNum = i + 1
              const monthStr = String(month + 1).padStart(2, '0')
              const dayStr = String(dayNum).padStart(2, '0')
              const dateIso = `${year}-${monthStr}-${dayStr}`

              const isSelected = selectedDate === dateIso
              const isToday = dateIso === localToday
              const dayTaskCount = tasks.filter((t) => t.scheduled_date === dateIso).length

              return (
                <button
                  key={dateIso}
                  onClick={() => setSelectedDate(dateIso)}
                  className={`min-h-[48px] sm:h-12 lg:h-16 rounded-xl flex flex-col items-center justify-center p-1 transition-all relative ${
                    isSelected
                      ? 'bg-gradient-to-b from-cyan-500 to-indigo-600 text-white font-extrabold shadow-lg shadow-cyan-500/25 ring-2 ring-cyan-300/60 sm:scale-105 z-10'
                      : isToday
                      ? 'bg-[#182035] text-cyan-300 border border-cyan-500/40 font-bold'
                      : 'bg-[#151928] hover:bg-[#1a2135] text-slate-300 border border-[#232b45]/60'
                  }`}
                >
                  <span className="text-xs lg:text-sm">{dayNum}</span>

                  {dayTaskCount > 0 && (
                    <span
                      className={`mt-0.5 text-[9px] lg:text-[10px] font-bold px-1.5 rounded-full leading-tight ${
                        isSelected
                          ? 'bg-black/30 text-white'
                          : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/30'
                      }`}
                    >
                      <span className="sm:hidden">{dayTaskCount}</span>
                      <span className="hidden sm:inline">
                        {dayTaskCount} {dayTaskCount === 1 ? 'quest' : 'quests'}
                      </span>
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Selected Date Summary */}
          <div className="mt-4 pt-3 border-t border-[#1e263d] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-400">Selected:</span>
              <span className="font-bold text-white">{selectedDate}</span>
              {isTodaySelected && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  Today&apos;s Focus
                </span>
              )}
              {isFutureDate && (
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                  Future Planning
                </span>
              )}
            </div>

            <div className="flex items-center gap-3">
              <span className="text-amber-400 font-semibold">Planned: {plannedPoints} pts</span>
              <span className="text-emerald-400 font-semibold">Earned: {earnedPoints} pts</span>
            </div>
          </div>
        </div>

        {/* Right on Laptop / Stacked on Mobile: Notifications + Timeline */}
        <div className="order-1 lg:order-2 lg:col-span-5 space-y-5">
          {/* Web Notifications Permission Card & Toggle */}
          <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-4 flex flex-col gap-3 shadow-lg">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`p-2.5 rounded-xl border ${
                    notificationsEnabled
                      ? 'bg-cyan-500/10 border-cyan-500/20 text-cyan-400'
                      : notificationPermission === 'denied'
                      ? 'bg-red-500/10 border-red-500/20 text-red-400'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {notificationsEnabled ? <Bell className="w-5 h-5 animate-pulse" /> : <BellOff className="w-5 h-5" />}
                </div>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                      Live Laptop &amp; Mobile Alerts
                    </h3>
                    <span
                      className={`text-[9px] font-bold px-2 py-0.5 rounded-full uppercase border ${
                        notificationsEnabled
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                          : notificationPermission === 'denied'
                          ? 'bg-red-500/20 text-red-300 border-red-500/30'
                          : 'bg-slate-800 text-slate-400 border-slate-700'
                      }`}
                    >
                      {notificationsEnabled
                        ? 'Active'
                        : notificationPermission === 'denied'
                        ? 'Blocked'
                        : 'Disabled'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {needsIosInstallForAlerts
                      ? 'On iPhone/iPad, tap Share → "Add to Home Screen" first to unlock mobile push alerts.'
                      : notificationPermission === 'denied'
                      ? 'Blocked in browser settings. Allow Notifications in your address bar site settings.'
                      : notificationsEnabled
                      ? 'Service Worker alerts armed: 5m heads-up, start/end blocks & pass timer warnings.'
                      : 'Enable live alerts for quest start/end reminders and gaming pass warnings.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {notificationsEnabled && (
                  <button
                    type="button"
                    onClick={() => void sendTestNotification()}
                    className="py-2 px-3 rounded-xl text-xs font-bold bg-[#181d2c] hover:bg-[#20273c] text-emerald-300 border border-emerald-500/30 transition active:scale-95"
                  >
                    Test Alert
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => void toggleNotifications()}
                  className={`py-2 px-3.5 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                    notificationsEnabled
                      ? 'bg-[#181d2c] text-cyan-300 border border-[#232b40] hover:bg-[#20273c]'
                      : 'bg-cyan-600 hover:bg-cyan-500 text-white shadow-md shadow-cyan-600/20 active:scale-95'
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" />
                  <span>{notificationsEnabled ? 'Active' : 'Enable'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Future Scheduling Rules Notice */}
          {isFutureDate && (
            <div className="p-3.5 rounded-xl bg-indigo-950/40 border border-indigo-500/30 text-indigo-200 text-xs flex items-start gap-2.5">
              <Info className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <strong>Anti-Cheat Midnight Rule:</strong> Quests scheduled for future dates stay hidden from &ldquo;Today&apos;s Focus&rdquo; and will automatically become available for completion when your local system reaches <strong>12:00 AM</strong> on {selectedDate}.
              </div>
            </div>
          )}

          {/* AI Multi-Day Sprint Planner anchored to Selected Calendar Date */}
          <AiTaskSuggester
            defaultMode="sprint"
            anchorDate={selectedDate}
            titleLabel="AI Multi-Day Sprint Planner"
          />

          {/* Quests Scheduled for Selected Date */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-cyan-400" />
                <span>Scheduled Timelines for {selectedDate}</span>
              </h3>
              <span className="text-xs text-slate-500">
                {tasksForSelectedDate.length} Quests
              </span>
            </div>

            {tasksForSelectedDate.length === 0 ? (
              <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-6 text-center">
                <CalendarIcon className="w-8 h-8 text-slate-600 mx-auto mb-2" />
                <p className="text-xs font-semibold text-slate-300">
                  No quests scheduled for {selectedDate}
                </p>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Schedule quests in advance to plan out your weekly productivity targets.
                </p>
                <button
                  onClick={handleOpenNew}
                  className="mt-3 inline-flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Schedule for {selectedDate}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2.5 lg:max-h-[420px] lg:overflow-y-auto lg:pr-1">
                {tasksForSelectedDate.map((task) => {
                  const isCompleted = task.status === 'completed'
                  const isCompleting = completingTaskId === task.id

                  return (
                    <div
                      key={task.id}
                      className={`p-3.5 sm:p-4 rounded-2xl border transition-all ${
                        isCompleted
                          ? 'bg-[#0e111a]/60 border-[#1a2033] opacity-75'
                          : 'bg-[#111522] hover:bg-[#141928] border-[#1e263d]'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`p-2 rounded-xl shrink-0 ${
                              isCompleted
                                ? 'text-emerald-400 bg-emerald-500/10'
                                : 'text-cyan-400 bg-cyan-500/10 border border-cyan-500/20'
                            }`}
                          >
                            {isCompleted ? <CheckCircle2 className="w-4 h-4" /> : <Clock className="w-4 h-4" />}
                          </div>

                          <div className="min-w-0 flex-1">
                            <h4
                              className={`text-sm font-semibold truncate ${
                                isCompleted ? 'line-through text-slate-400' : 'text-white'
                              }`}
                            >
                              {task.title}
                            </h4>
                            <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                              <span className="font-mono text-cyan-300">
                                {task.start_time ? task.start_time.slice(0, 5) : 'Flexible'}
                                {task.end_time ? ` - ${task.end_time.slice(0, 5)}` : ''}
                              </span>
                              <span className="text-[10px] uppercase font-bold text-slate-500">
                                {task.status}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-1.5 shrink-0 pt-2 sm:pt-0 border-t border-[#1a2238]/60 sm:border-0">
                          <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
                            +{task.points} pts
                          </span>

                          <div className="flex items-center gap-1">

                          {!isCompleted && isTodaySelected && (
                            <button
                              type="button"
                              onClick={() => handleComplete(task.id)}
                              disabled={isCompleting}
                              className="py-1.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold transition flex items-center gap-1 active:scale-95 disabled:opacity-50"
                              title="Complete quest"
                            >
                              {isCompleting ? (
                                <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Done</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleRepeatNextDay(task)}
                            disabled={repeatingTaskId === task.id}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-cyan-300 hover:bg-cyan-500/10 transition disabled:opacity-50"
                            title="Clone quest to next day"
                          >
                            <Repeat className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleEdit(task)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-indigo-300 hover:bg-indigo-500/10 transition"
                            title="Edit quest"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setTaskToDelete(task)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-400 hover:bg-red-500/10 transition"
                            title="Delete quest"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      <TaskModal
        isOpen={isTaskModalOpen}
        onClose={() => {
          setIsTaskModalOpen(false)
          setTaskToEdit(null)
        }}
        taskToEdit={taskToEdit}
        defaultDate={selectedDate}
      />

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
