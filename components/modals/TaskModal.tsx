'use client'

import React, { useState, useEffect } from 'react'
import { Database } from '@/types/database.types'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import { X, Sparkles, Clock, Calendar as CalendarIcon, Trophy, AlertTriangle } from 'lucide-react'

type Task = Database['public']['Tables']['tasks']['Row']

interface TaskModalProps {
  isOpen: boolean
  onClose: () => void
  taskToEdit?: Task | null
}

export function TaskModal({ isOpen, onClose, taskToEdit }: TaskModalProps) {
  const { createTask, updateTask } = useTaskify()

  const [title, setTitle] = useState('')
  const [points, setPoints] = useState<number>(15)
  const [scheduledDate, setScheduledDate] = useState<string>(getLocalTodayDateString())
  const [startTime, setStartTime] = useState<string>('')
  const [endTime, setEndTime] = useState<string>('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const isEditing = Boolean(taskToEdit)
  const isCompleted = taskToEdit?.status === 'completed'

  useEffect(() => {
    if (taskToEdit) {
      setTitle(taskToEdit.title)
      setPoints(taskToEdit.points)
      setScheduledDate(taskToEdit.scheduled_date)
      setStartTime(taskToEdit.start_time ? taskToEdit.start_time.slice(0, 5) : '')
      setEndTime(taskToEdit.end_time ? taskToEdit.end_time.slice(0, 5) : '')
    } else {
      setTitle('')
      setPoints(15)
      setScheduledDate(getLocalTodayDateString())
      setStartTime('')
      setEndTime('')
    }
    setError(null)
  }, [taskToEdit, isOpen])

  if (!isOpen) return null

  const isLoweringPointsOnCompleted = isCompleted && taskToEdit && points < taskToEdit.points

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!title.trim()) {
      setError('Please enter a quest title')
      return
    }

    if (points <= 0) {
      setError('Points must be greater than 0')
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
          start_time: startTime || null,
          end_time: endTime || null,
        })
      } else {
        await createTask({
          title: title.trim(),
          points,
          scheduled_date: scheduledDate,
          start_time: startTime || null,
          end_time: endTime || null,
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md bg-[#111522] border border-[#1e263d] rounded-2xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#1a2135] transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-white">
              {isEditing ? 'Edit Productivity Quest' : 'Schedule New Quest'}
            </h2>
            <p className="text-xs text-slate-400">
              {isEditing
                ? 'Update quest scheduling or point value.'
                : 'Plan your focus blocks and earn verifiable reward points.'}
            </p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs">
            {error}
          </div>
        )}

        {isLoweringPointsOnCompleted && taskToEdit && (
          <div className="mb-4 p-3 rounded-xl bg-amber-950/40 border border-amber-500/40 text-amber-200 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Point Reversal Warning:</strong> This quest is marked as completed. Reducing points from {taskToEdit.points} to {points} will immediately deduct {taskToEdit.points - points} points from your wallet and daily stats.
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
              Quest Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Complete Systems Architecture Chapter 4"
              className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-sm text-white rounded-xl px-3.5 py-2.5 transition outline-none placeholder:text-slate-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Points Value</span>
              </label>
              <select
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-amber-300 font-bold rounded-xl px-3 py-2.5 outline-none"
              >
                <option value={5}>5 Points (Quick Win)</option>
                <option value={10}>10 Points (Standard)</option>
                <option value={15}>15 Points (Focused Session)</option>
                <option value={20}>20 Points (Deep Work)</option>
                <option value={30}>30 Points (Boss Quest)</option>
                <option value={40}>40 Points (Daily Target In One)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-indigo-400" />
                <span>Scheduled Date</span>
              </label>
              <input
                type="date"
                required
                value={scheduledDate}
                onChange={(e) => setScheduledDate(e.target.value)}
                className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-white rounded-xl px-3 py-2.5 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>Start Time</span>
              </label>
              <input
                type="time"
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-white rounded-xl px-3 py-2.5 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-400" />
                <span>End Time</span>
              </label>
              <input
                type="time"
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-white rounded-xl px-3 py-2.5 outline-none"
              />
            </div>
          </div>

          <div className="pt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-semibold transition border border-[#232b45]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 text-white font-semibold text-xs transition shadow-lg shadow-indigo-600/25 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isEditing ? 'Save Changes' : 'Schedule Quest'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
