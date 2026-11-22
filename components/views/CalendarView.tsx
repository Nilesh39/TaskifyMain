'use client'

import React, { useState } from 'react'
import { 
  Calendar as CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Clock, 
  CheckCircle2, 
  Circle, 
  Plus, 
  Trophy,
  Sparkles
} from 'lucide-react'
import { Database } from '@/types/database.types'

type Task = Database['public']['Tables']['tasks']['Row']

interface CalendarViewProps {
  tasks: Task[]
  onOpenCreateTask: () => void
  onTaskComplete: (taskId: string) => Promise<void>
}

export function CalendarView({
  tasks,
  onOpenCreateTask,
  onTaskComplete,
}: CalendarViewProps) {
  const [selectedDate, setSelectedDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  )
  const [completingId, setCompletingId] = useState<string | null>(null)

  // Generate 7-day strip around today
  const getDayStrip = () => {
    const days = []
    const base = new Date()
    for (let i = -3; i <= 3; i++) {
      const d = new Date(base)
      d.setDate(base.getDate() + i)
      const iso = d.toISOString().split('T')[0]
      days.push({
        iso,
        dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
        dayNum: d.getDate(),
        isToday: i === 0,
      })
    }
    return days
  }

  const dayStrip = getDayStrip()

  const tasksForSelectedDate = tasks.filter((t) => t.scheduled_date === selectedDate)
  const plannedPoints = tasksForSelectedDate.reduce((sum, t) => sum + t.points, 0)
  const earnedPoints = tasksForSelectedDate
    .filter((t) => t.status === 'completed')
    .reduce((sum, t) => sum + t.points, 0)

  const handleComplete = async (taskId: string) => {
    setCompletingId(taskId)
    try {
      await onTaskComplete(taskId)
    } finally {
      setCompletingId(null)
    }
  }

  return (
    <div className="space-y-5 pb-24 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <CalendarIcon className="w-5 h-5 text-cyan-400" />
            <span>Quest Calendar</span>
          </h2>
          <p className="text-xs text-slate-400">Plan tasks and review schedule timelines.</p>
        </div>

        <button
          onClick={onOpenCreateTask}
          className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold transition active:scale-95 shadow-md shadow-cyan-600/20"
        >
          <Plus className="w-4 h-4" />
          <span>Plan Quest</span>
        </button>
      </div>

      {/* Week Date Strip */}
      <div className="bg-[#111522] border border-[#1e263d] rounded-2xl p-3 shadow-lg">
        <div className="flex items-center justify-between gap-1 overflow-x-auto py-1">
          {dayStrip.map((day) => {
            const isSelected = selectedDate === day.iso
            const dayTaskCount = tasks.filter((t) => t.scheduled_date === day.iso).length

            return (
              <button
                key={day.iso}
                onClick={() => setSelectedDate(day.iso)}
                className={`flex-1 min-w-[50px] py-2.5 px-2 rounded-xl flex flex-col items-center justify-center transition-all ${
                  isSelected
                    ? 'bg-gradient-to-b from-cyan-500 to-indigo-600 text-white font-bold shadow-md shadow-cyan-500/25 scale-105'
                    : 'bg-[#151928] hover:bg-[#1a2135] text-slate-400 hover:text-white border border-[#232b45]'
                }`}
              >
                <span className="text-[10px] uppercase font-semibold tracking-wider">
                  {day.dayName}
                </span>
                <span className="text-base font-extrabold my-0.5">{day.dayNum}</span>
                {dayTaskCount > 0 && (
                  <span
                    className={`text-[9px] px-1.5 rounded-full font-bold ${
                      isSelected ? 'bg-black/30 text-white' : 'bg-cyan-500/20 text-cyan-300'
                    }`}
                  >
                    {dayTaskCount}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Date summary badge */}
        <div className="mt-3 pt-3 border-t border-[#1e263d] flex items-center justify-between text-xs px-1">
          <span className="text-slate-400">
            Selected: <strong className="text-white">{selectedDate}</strong>
          </span>
          <div className="flex items-center gap-3">
            <span className="text-amber-400 font-semibold">Planned: {plannedPoints} pts</span>
            <span className="text-emerald-400 font-semibold">Earned: {earnedPoints} pts</span>
          </div>
        </div>
      </div>

      {/* Task List for Selected Date */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-300 uppercase tracking-wider flex items-center justify-between">
          <span>Scheduled Timelines</span>
          <span className="text-xs text-slate-500 font-normal">
            {tasksForSelectedDate.length} {tasksForSelectedDate.length === 1 ? 'task' : 'tasks'}
          </span>
        </h3>

        {tasksForSelectedDate.length === 0 ? (
          <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-8 text-center">
            <CalendarIcon className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-300">No quests scheduled for {selectedDate}</p>
            <p className="text-xs text-slate-500 mt-1">Schedule a quest to maintain your streak.</p>
            <button
              onClick={onOpenCreateTask}
              className="mt-4 inline-flex items-center gap-1.5 py-1.5 px-3.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition"
            >
              <Plus className="w-4 h-4" />
              <span>Schedule Now</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {tasksForSelectedDate.map((task) => {
              const isCompleted = task.status === 'completed'
              const isProcessing = completingId === task.id

              return (
                <div
                  key={task.id}
                  className={`p-4 rounded-2xl border transition-all ${
                    isCompleted
                      ? 'bg-[#0e111a]/60 border-[#1a2033] opacity-60'
                      : 'bg-[#111522] hover:bg-[#141928] border-[#1e263d]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => !isCompleted && handleComplete(task.id)}
                        disabled={isCompleted || isProcessing}
                        className={`mt-0.5 p-1 rounded-lg transition ${
                          isCompleted
                            ? 'text-emerald-400'
                            : 'text-slate-400 hover:text-cyan-400'
                        }`}
                      >
                        {isCompleted ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-400" />
                        ) : isProcessing ? (
                          <span className="w-5 h-5 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin inline-block" />
                        ) : (
                          <Circle className="w-5 h-5" />
                        )}
                      </button>

                      <div>
                        <h4
                          className={`text-sm font-semibold ${
                            isCompleted ? 'line-through text-slate-500' : 'text-white'
                          }`}
                        >
                          {task.title}
                        </h4>
                        <div className="flex items-center gap-2 mt-1.5 text-xs text-slate-400">
                          <Clock className="w-3.5 h-3.5 text-cyan-400" />
                          <span>
                            {task.start_time ? task.start_time.slice(0, 5) : 'Anytime'}
                            {task.end_time ? ` - ${task.end_time.slice(0, 5)}` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-bold px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20">
                        +{task.points} pts
                      </span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
