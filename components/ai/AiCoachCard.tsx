'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { getLocalTodayDateString, useTaskify } from '@/lib/taskify-context'
import {
  findNextAvailableSlot,
  getRoundedNowMinutes,
  TimeInterval,
  timeToMinutes,
} from '@/lib/ai-scheduling'
import {
  BrainCircuit,
  RefreshCw,
  Clock,
  Flame,
  Sparkles,
  Plus,
  Check,
  Lightbulb,
} from 'lucide-react'

interface CoachReport {
  headline: string
  momentum_label: 'On Fire' | 'Rising' | 'Steady' | 'Needs Spark'
  best_focus_window: string
  streak_insight: string
  actionable_tips: string[]
  recommended_quest: {
    title: string
    points: number
    estimated_minutes: number
    reason: string
  }
}

export function AiCoachCard() {
  const { tasks, localToday, dataVersion, createTask, addToast } = useTaskify()

  const [report, setReport] = useState<CoachReport | null>(null)
  const [source, setSource] = useState<'gemini' | 'heuristic' | null>(null)
  const [loading, setLoading] = useState(true)
  const [addingQuest, setAddingQuest] = useState(false)
  const [questAdded, setQuestAdded] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const loadCoachReport = useCallback(async (forceRefresh = false) => {
    setError(null)
    try {
      const res = await fetch('/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          local_date: getLocalTodayDateString(),
          force_refresh: forceRefresh,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Could not load AI Coach insights')
      }
      setReport(json.report || null)
      setSource(json.source === 'gemini' ? 'gemini' : 'heuristic')
      if (forceRefresh) setQuestAdded(false)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'AI Coach error')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void (async () => {
      await Promise.resolve()
      if (active) {
        await loadCoachReport(false)
      }
    })()
    return () => {
      active = false
    }
  }, [loadCoachReport, dataVersion])

  const handleManualRefresh = () => {
    setLoading(true)
    void loadCoachReport(true)
  }

  const handleScheduleRecommended = async () => {
    if (!report?.recommended_quest || addingQuest || questAdded) return
    setAddingQuest(true)
    try {
      const booked: TimeInterval[] = tasks
        .filter((t) => t.scheduled_date === localToday)
        .map((t) => {
          const s = timeToMinutes(t.start_time)
          const e = timeToMinutes(t.end_time)
          return s !== null && e !== null && e > s ? { start: s, end: e } : null
        })
        .filter((x): x is TimeInterval => x !== null)

      const slot = findNextAvailableSlot(
        booked,
        getRoundedNowMinutes(),
        report.recommended_quest.estimated_minutes
      )

      await createTask({
        title: report.recommended_quest.title,
        points: report.recommended_quest.points,
        scheduled_date: localToday,
        start_time: slot.start,
        end_time: slot.end,
      })
      setQuestAdded(true)
    } catch (err: unknown) {
      addToast({
        title: 'Schedule Error',
        message: err instanceof Error ? err.message : 'Could not add quest',
        type: 'error',
      })
    } finally {
      setAddingQuest(false)
    }
  }

  const momentumBadgeClass =
    report?.momentum_label === 'On Fire'
      ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
      : report?.momentum_label === 'Rising'
      ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
      : report?.momentum_label === 'Needs Spark'
      ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
      : 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40'

  return (
    <div className="rounded-2xl bg-gradient-to-br from-[#121627] via-[#151a2e] to-[#101422] border border-[#232b47] p-5 shadow-xl space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-cyan-600 text-white shadow-md shadow-indigo-600/25">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-black text-white uppercase tracking-wider">
                AI Productivity Coach
              </h3>
              {report && (
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${momentumBadgeClass}`}
                >
                  {report.momentum_label}
                </span>
              )}
              {source && (
                <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                  {source === 'gemini' ? 'Gemini 2.5 Flash' : 'Data Heuristic'}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Personalized insights from your 30-day 40-pt quota &amp; focus history.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          disabled={loading}
          className="py-1.5 px-3 rounded-xl bg-[#181f36] hover:bg-[#202946] border border-[#263152] text-xs font-bold text-slate-200 flex items-center gap-1.5 transition disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-xs text-red-200">
          {error}
        </div>
      )}

      {loading && !report ? (
        <div className="py-6 flex items-center justify-center text-xs text-slate-400 gap-2">
          <span className="w-4 h-4 border-2 border-cyan-400 border-t-transparent rounded-full animate-spin" />
          <span>Analyzing your 30-day focus patterns...</span>
        </div>
      ) : report ? (
        <div className="space-y-4">
          {/* Headline */}
          <div className="p-3.5 rounded-xl bg-[#0a0d16] border border-[#1e263d] text-sm font-bold text-white flex items-center gap-2.5">
            <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
            <span>{report.headline}</span>
          </div>

          {/* Focus Window + Streak Insight Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="p-3.5 rounded-xl bg-[#0c101b] border border-[#1e263d] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-cyan-300 uppercase tracking-wider">
                <Clock className="w-3.5 h-3.5" />
                <span>Peak Focus Window</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{report.best_focus_window}</p>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0c101b] border border-[#1e263d] space-y-1">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                <Flame className="w-3.5 h-3.5" />
                <span>Streak &amp; Consistency</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">{report.streak_insight}</p>
            </div>
          </div>

          {/* Actionable Tips */}
          {report.actionable_tips.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                <Lightbulb className="w-3.5 h-3.5 text-amber-400" />
                <span>Coach Recommendations</span>
              </div>
              <ul className="space-y-1.5">
                {report.actionable_tips.map((tip, i) => (
                  <li
                    key={i}
                    className="text-xs text-slate-300 bg-[#0c101b] border border-[#1a2238] rounded-xl px-3 py-2 flex items-start gap-2"
                  >
                    <span className="text-indigo-400 font-black">•</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 1-Click Recommended Quest */}
          <div className="p-3.5 rounded-xl bg-gradient-to-r from-indigo-950/50 to-purple-950/40 border border-indigo-500/35 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase tracking-wider text-indigo-300 block">
                Recommended Next Quest
              </span>
              <h4 className="text-xs sm:text-sm font-bold text-white truncate">
                {report.recommended_quest.title}
              </h4>
              <p className="text-[11px] text-slate-400 mt-0.5">
                {report.recommended_quest.reason} • ~{report.recommended_quest.estimated_minutes}m
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="text-xs font-extrabold px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-300 border border-amber-500/30 font-mono">
                +{report.recommended_quest.points} pts
              </span>
              <button
                type="button"
                onClick={() => void handleScheduleRecommended()}
                disabled={addingQuest || questAdded}
                className={`py-1.5 px-3 rounded-xl text-xs font-bold flex items-center gap-1.5 transition active:scale-95 ${
                  questAdded
                    ? 'bg-emerald-950/60 text-emerald-300 border border-emerald-500/40 cursor-default'
                    : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/25'
                }`}
              >
                {questAdded ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Scheduled Today</span>
                  </>
                ) : addingQuest ? (
                  <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add to Today</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
