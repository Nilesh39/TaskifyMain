'use client'

import React, { useState } from 'react'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import { 
  Sparkles, 
  ChevronDown, 
  ChevronUp, 
  Plus, 
  Bot, 
  Send, 
  Check, 
  Trophy, 
  Clock, 
  Flame,
  Lightbulb
} from 'lucide-react'

interface SuggestedTask {
  title: string
  points: number
  estimated_minutes?: number
  reason?: string
}

export function AiTaskSuggester() {
  const { createTask, addToast } = useTaskify()

  const [isOpen, setIsOpen] = useState(false)
  const [goal, setGoal] = useState('')
  const [loading, setLoading] = useState(false)
  const [suggestions, setSuggestions] = useState<SuggestedTask[]>([])
  const [addedIndexes, setAddedIndexes] = useState<Set<number>>(new Set())
  const [error, setError] = useState<string | null>(null)

  const exampleGoals = [
    'Prepare for System Design Interview',
    'Finish Next.js Database Migration',
    'Deep Work Focus & Exercise',
  ]

  const handleSuggest = async (targetGoal: string) => {
    if (!targetGoal.trim()) return

    setLoading(true)
    setError(null)
    setAddedIndexes(new Set())

    try {
      const res = await fetch('/api/ai/suggest-tasks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: targetGoal.trim() }),
      })

      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to generate task suggestions')
      }

      setSuggestions(json.tasks || [])
      setIsOpen(true)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'AI task generation error'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }

  const handleAddSuggestion = async (task: SuggestedTask, index: number) => {
    try {
      const now = new Date()
      const startMins = Math.min(23 * 60 + 30, Math.ceil((now.getHours() * 60 + now.getMinutes() + 1) / 5) * 5)
      const duration = Math.max(15, task.estimated_minutes || 30)
      const endMins = Math.min(23 * 60 + 59, startMins + duration)
      const fmt = (m: number) =>
        `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`

      await createTask({
        title: task.title,
        points: task.points,
        scheduled_date: getLocalTodayDateString(),
        start_time: fmt(startMins),
        end_time: fmt(endMins),
      })

      setAddedIndexes((prev) => new Set(prev).add(index))
      addToast({
        title: 'Quest Added to Today',
        message: `"${task.title}" (+${task.points} pts) added to your focus list.`,
        type: 'success',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to add quest'
      addToast({ title: 'Error Adding Quest', message: msg, type: 'error' })
    }
  }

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
                AI Questline Suggester
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300 border border-purple-500/30 font-mono">
                Gemini Powered
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Break down any major goal into bite-sized 5–25 pt daily quests.
            </p>
          </div>
        </div>

        <div className="text-slate-400 p-1 rounded-lg hover:bg-white/10 transition">
          {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      {/* Expanded Content */}
      {isOpen && (
        <div className="p-4 pt-0 border-t border-[#1e263d]/60 space-y-4 animate-in fade-in duration-200">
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
            className="flex flex-col sm:flex-row gap-2 pt-3"
          >
            <div className="relative flex-1">
              <Bot className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={goal}
                onChange={(e) => setGoal(e.target.value)}
                placeholder="Enter a goal (e.g. Master PostgreSQL RLS & Indexes)"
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
                  <span>Breakdown</span>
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
            <div className="space-y-2 pt-2 border-t border-[#1e263d]/50">
              <div className="flex items-center justify-between text-xs text-slate-400 font-semibold px-1">
                <span>Suggested Actionable Quests</span>
                <span>Recommended Points</span>
              </div>

              {suggestions.map((st, idx) => {
                const isAdded = addedIndexes.has(idx)

                return (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-[#0a0c13] border border-[#1e263d] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 hover:border-purple-500/30 transition shadow-sm"
                  >
                    <div className="min-w-0">
                      <h4 className="text-xs font-bold text-white truncate">{st.title}</h4>
                      {st.reason && (
                        <p className="text-[11px] text-slate-400 mt-0.5 line-clamp-1">{st.reason}</p>
                      )}
                      {st.estimated_minutes && (
                        <span className="text-[10px] text-slate-500 flex items-center gap-1 mt-1 font-mono">
                          <Clock className="w-3 h-3" />
                          <span>~{st.estimated_minutes} mins</span>
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-extrabold px-2 py-0.5 rounded-lg bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
                        +{st.points} pts
                      </span>

                      <button
                        type="button"
                        onClick={() => handleAddSuggestion(st, idx)}
                        disabled={isAdded}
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
                            <span>Add to Today</span>
                          </>
                        )}
                      </button>
                    </div>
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
