'use client'

import React, { useState } from 'react'
import { X, Sparkles, Clock, Calendar as CalendarIcon, Trophy } from 'lucide-react'

interface CreateTaskModalProps {
  isOpen: boolean
  onClose: () => void
  onTaskCreated: (task: {
    title: string
    points: number
    scheduledDate: string
    startTime?: string
    endTime?: string
  }) => Promise<void>
}

export function CreateTaskModal({ isOpen, onClose, onTaskCreated }: CreateTaskModalProps) {
  const [title, setTitle] = useState('')
  const [points, setPoints] = useState<number>(15)
  const [scheduledDate, setScheduledDate] = useState<string>(
    new Date().toISOString().split('T')[0]
  )
  const [startTime, setStartTime] = useState<string>('09:00')
  const [endTime, setEndTime] = useState<string>('10:00')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen) return null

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
      await onTaskCreated({
        title: title.trim(),
        points,
        scheduledDate,
        startTime: startTime || undefined,
        endTime: endTime || undefined,
      })
      setTitle('')
      setPoints(15)
      onClose()
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to create task'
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
            <h2 className="text-lg font-bold text-white">Create New Quest</h2>
            <p className="text-xs text-slate-400">Complete tasks to earn verifiable unlock points.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs">
            {error}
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
              placeholder="e.g. Complete System Design Chapter 4"
              className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500 text-sm text-white rounded-xl px-3.5 py-2.5 transition outline-none placeholder:text-slate-600"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <Trophy className="w-3.5 h-3.5 text-amber-400" />
                <span>Points Reward</span>
              </label>
              <select
                value={points}
                onChange={(e) => setPoints(Number(e.target.value))}
                className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-amber-300 font-bold rounded-xl px-3 py-2.5 outline-none"
              >
                <option value={5}>5 Points (Quick)</option>
                <option value={10}>10 Points (Standard)</option>
                <option value={15}>15 Points (Focused)</option>
                <option value={20}>20 Points (Deep Work)</option>
                <option value={30}>30 Points (Boss Task)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                <CalendarIcon className="w-3.5 h-3.5 text-indigo-400" />
                <span>Date</span>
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
              className="flex-1 py-2.5 px-4 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-sm font-semibold transition border border-[#232b45]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white font-semibold text-sm transition shadow-lg shadow-indigo-600/25 disabled:opacity-50"
            >
              {submitting ? 'Saving...' : 'Add Quest'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
