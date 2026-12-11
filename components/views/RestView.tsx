'use client'

import React, { useState } from 'react'
import { useTaskify, useTaskifyTimers } from '@/lib/taskify-context'
import {
  getBoxBreathingPhase,
  RECOVERY_CHECKLIST,
  REST_PRESETS,
} from '@/lib/rest-timer'
import {
  Coffee,
  Wind,
  Shield,
  Sparkles,
  CheckCircle2,
  Circle,
  Play,
  Square,
  Coins,
  HeartPulse,
  Clock,
  CalendarCheck,
} from 'lucide-react'

function formatMMSS(totalSecs: number): string {
  const m = Math.floor(totalSecs / 60)
  const s = totalSecs % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function RestView() {
  const {
    profile,
    restSession,
    restState,
    startRestBreak,
    stopRestBreak,
    buyStreakShield,
    activateRestDay,
    addToast,
  } = useTaskify()
  const { restRemainingSeconds } = useTaskifyTimers()

  const [customMinutes, setCustomMinutes] = useState<string>('12')
  const [checkedSteps, setCheckedSteps] = useState<Set<number>>(new Set())
  const [buyingShield, setBuyingShield] = useState(false)
  const [activatingRest, setActivatingRest] = useState(false)

  const walletBalance = profile?.wallet_balance ?? 0
  const isResting = Boolean(restSession && restRemainingSeconds > 0)
  const elapsed = restSession ? Math.max(0, restSession.totalSeconds - restRemainingSeconds) : 0
  const breath = getBoxBreathingPhase(elapsed)
  const progressPct =
    restSession && restSession.totalSeconds > 0
      ? Math.round(((restSession.totalSeconds - restRemainingSeconds) / restSession.totalSeconds) * 100)
      : 0

  const toggleChecklistItem = (idx: number) => {
    setCheckedSteps((prev) => {
      const next = new Set(prev)
      if (next.has(idx)) next.delete(idx)
      else next.add(idx)
      return next
    })
  }

  const handleCustomStart = (e: React.FormEvent) => {
    e.preventDefault()
    const mins = parseInt(customMinutes, 10)
    if (!Number.isFinite(mins) || mins < 1 || mins > 120) {
      addToast({
        title: 'Invalid Duration',
        message: 'Choose between 1 and 120 minutes for a rest break.',
        type: 'warning',
      })
      return
    }
    startRestBreak(mins, 'Custom Recovery Break')
  }

  const handleBuyShield = async () => {
    setBuyingShield(true)
    try {
      await buyStreakShield()
    } catch (err: unknown) {
      addToast({
        title: 'Purchase Failed',
        message: err instanceof Error ? err.message : 'Could not buy Streak Shield',
        type: 'error',
      })
    } finally {
      setBuyingShield(false)
    }
  }

  const handleActivateRestDay = async () => {
    setActivatingRest(true)
    try {
      await activateRestDay()
    } catch (err: unknown) {
      addToast({
        title: 'Activation Failed',
        message: err instanceof Error ? err.message : 'Could not activate Rest Day',
        type: 'error',
      })
    } finally {
      setActivatingRest(false)
    }
  }

  const ringScale =
    !isResting
      ? 'scale-100'
      : breath.phase === 'Inhale'
      ? 'scale-110'
      : breath.phase === 'Hold'
      ? 'scale-110'
      : breath.phase === 'Exhale'
      ? 'scale-95'
      : 'scale-95'

  return (
    <div className="space-y-6 pb-28 lg:pb-8 animate-in fade-in duration-300">
      {/* Mobile Header */}
      <div className="lg:hidden">
        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <Coffee className="w-5 h-5 text-teal-400" />
          <span>Rest &amp; Recovery Lounge</span>
        </h2>
        <p className="text-xs text-slate-400">
          Take guided recharge breaks or protect your 40-pt streak with a Rest Day.
        </p>
      </div>

      {/* Top Bento: Guided Break Timer + Box Breathing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left 7 Cols: Rest Timer & Presets */}
        <div className="lg:col-span-7 rounded-2xl bg-gradient-to-br from-[#0e1b22] via-[#111929] to-[#101422] border border-teal-500/30 p-5 lg:p-6 shadow-xl space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300">
                <HeartPulse className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  Guided Recharge Break
                </h3>
                <p className="text-xs text-slate-400">
                  Persisted countdown with live laptop &amp; mobile completion chime.
                </p>
              </div>
            </div>

            {isResting && (
              <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-teal-500/20 text-teal-300 border border-teal-500/40 uppercase animate-pulse">
                Resting Live
              </span>
            )}
          </div>

          {isResting && restSession ? (
            <div className="p-5 rounded-2xl bg-[#081016] border border-teal-500/35 space-y-4 text-center">
              <div className="text-xs font-bold uppercase tracking-wider text-teal-300">
                {restSession.label}
              </div>
              <div className="text-4xl sm:text-5xl font-black font-mono text-white tracking-tight">
                {formatMMSS(restRemainingSeconds)}
              </div>
              <div className="w-full bg-[#0d161f] h-2.5 rounded-full overflow-hidden border border-[#1d2c3b]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-teal-400 to-cyan-400 progress-animated"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={stopRestBreak}
                  className="py-2 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-600/50 flex items-center gap-1.5 transition active:scale-95"
                >
                  <Square className="w-3.5 h-3.5" />
                  <span>End Break Early</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {REST_PRESETS.map((preset) => (
                <button
                  key={preset.minutes}
                  type="button"
                  onClick={() => startRestBreak(preset.minutes, preset.label)}
                  className="p-3.5 rounded-2xl bg-[#0b111b] hover:bg-[#121c2c] border border-[#1e2c42] hover:border-teal-500/45 text-left transition group active:scale-[0.98]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-lg font-black font-mono text-teal-300">
                      {preset.minutes}m
                    </span>
                    <Play className="w-4 h-4 text-slate-500 group-hover:text-teal-300 transition" />
                  </div>
                  <div className="text-xs font-bold text-white mt-1">{preset.label}</div>
                  <div className="text-[10px] text-slate-400 mt-0.5">{preset.subtitle}</div>
                </button>
              ))}
            </div>
          )}

          {/* Custom Rest Duration */}
          <form onSubmit={handleCustomStart} className="flex items-center gap-2 pt-1">
            <div className="relative flex-1">
              <Clock className="w-4 h-4 text-teal-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="number"
                min={1}
                max={120}
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                placeholder="Custom rest minutes (1–120)"
                className="w-full bg-[#090d14] border border-[#1e263d] focus:border-teal-500 text-xs text-white rounded-xl pl-9 pr-3 py-2.5 outline-none font-mono"
              />
            </div>
            <button
              type="submit"
              className="py-2.5 px-4 rounded-xl bg-gradient-to-r from-teal-600 to-cyan-600 hover:from-teal-500 hover:to-cyan-500 text-white text-xs font-bold transition shadow-md shadow-teal-600/20 shrink-0 active:scale-95"
            >
              Start Rest
            </button>
          </form>
        </div>

        {/* Right 5 Cols: Box Breathing & Recovery Checklist */}
        <div className="lg:col-span-5 rounded-2xl bg-[#111522] border border-[#1e263d] p-5 shadow-xl flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Wind className="w-4 h-4 text-cyan-400" />
              <h3 className="text-xs font-black text-white uppercase tracking-wider">
                4-4-4-4 Box Breathing
              </h3>
            </div>
            <span className="text-[10px] text-slate-400 font-mono">
              {isResting ? `${breath.phase} (${breath.secondsLeftInPhase}s)` : 'Start a break to sync'}
            </span>
          </div>

          <div className="flex items-center justify-center py-3">
            <div
              className={`w-32 h-32 rounded-full bg-gradient-to-tr from-teal-500/20 to-indigo-500/20 border-2 border-teal-400/50 flex flex-col items-center justify-center transition-transform duration-1000 shadow-[0_0_30px_rgba(20,184,166,0.2)] ${ringScale}`}
            >
              <span className="text-sm font-black text-teal-300">
                {isResting ? breath.phase : 'Breathe'}
              </span>
              <span className="text-[11px] font-mono text-slate-300 mt-0.5">
                {isResting ? `${breath.secondsLeftInPhase}s` : '4 • 4 • 4 • 4'}
              </span>
            </div>
          </div>

          {/* Recovery Checklist */}
          <div className="space-y-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
              Quick Reset Checklist
            </span>
            {RECOVERY_CHECKLIST.map((item, idx) => {
              const checked = checkedSteps.has(idx)
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => toggleChecklistItem(idx)}
                  className={`w-full text-left px-3 py-2 rounded-xl border text-[11px] flex items-center gap-2 transition ${
                    checked
                      ? 'bg-emerald-950/35 border-emerald-500/35 text-emerald-200 line-through'
                      : 'bg-[#0b0e17] border-[#1e263d] text-slate-300 hover:border-teal-500/30'
                  }`}
                >
                  {checked ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  ) : (
                    <Circle className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  )}
                  <span>{item}</span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {/* Bottom Row: Rest Day / Streak Shield Protection + Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-7 rounded-2xl bg-gradient-to-br from-[#14172b] to-[#111522] border border-indigo-500/30 p-5 shadow-xl space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="p-2.5 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-black text-white uppercase tracking-wider">
                  Rest Day &amp; Streak Shield
                </h3>
                <p className="text-xs text-slate-400">
                  Protect your 40-pt streak when taking a genuine recovery day.
                </p>
              </div>
            </div>

            {restState.is_today_rest && (
              <span className="text-[10px] font-black px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 uppercase">
                Today Protected
              </span>
            )}
          </div>

          <p className="text-xs text-slate-300 leading-relaxed bg-[#0a0d16] border border-[#1e263d] rounded-xl p-3.5">
            Every player gets <strong>1 free Recovery Rest Day every 7 days</strong>, or you can unlock extra <strong>Streak Shields ({restState.shield_cost} pts each)</strong> using earned points. Active Rest Days bridge your consecutive streak in Analytics without resetting to 0.
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="px-2.5 py-1 rounded-lg bg-[#0b0e17] border border-[#1e263d] text-indigo-300 font-bold">
                Shields Owned: {restState.streak_shields}
              </span>
              <span
                className={`px-2.5 py-1 rounded-lg border font-bold ${
                  restState.free_weekly_available
                    ? 'bg-emerald-950/40 border-emerald-500/30 text-emerald-300'
                    : 'bg-slate-900 border-slate-700 text-slate-400'
                }`}
              >
                {restState.free_weekly_available
                  ? 'Free Weekly Rest Ready'
                  : 'Weekly Free Rest Used'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleBuyShield()}
                disabled={buyingShield || walletBalance < restState.shield_cost}
                className="py-2 px-3.5 rounded-xl bg-[#181f36] hover:bg-[#212b4a] border border-amber-500/30 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition disabled:opacity-50"
              >
                <Coins className="w-3.5 h-3.5" />
                <span>
                  {buyingShield
                    ? 'Buying...'
                    : `Buy Shield (${restState.shield_cost} pts)`}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void handleActivateRestDay()}
                disabled={
                  activatingRest ||
                  restState.is_today_rest ||
                  (!restState.free_weekly_available && restState.streak_shields <= 0)
                }
                className="py-2 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-teal-600 hover:from-indigo-500 hover:to-teal-500 text-white text-xs font-bold flex items-center gap-1.5 shadow-md transition active:scale-95 disabled:opacity-50"
              >
                <CalendarCheck className="w-3.5 h-3.5" />
                <span>
                  {restState.is_today_rest
                    ? 'Rest Day Active'
                    : activatingRest
                    ? 'Activating...'
                    : restState.free_weekly_available
                    ? 'Take Free Rest Day'
                    : 'Use Shield Today'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Recovery Telemetry */}
        <div className="lg:col-span-5 grid grid-cols-3 gap-2 sm:gap-3">
          <div className="p-2.5 sm:p-4 rounded-2xl bg-[#111522] border border-[#1e263d] text-center flex flex-col justify-center">
            <Sparkles className="w-4 h-4 text-teal-400 mx-auto mb-1" />
            <div className="text-xl sm:text-2xl font-black font-mono text-teal-300">
              {restState.rest_sessions_count}
            </div>
            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 mt-1">
              Breaks Taken
            </span>
          </div>

          <div className="p-2.5 sm:p-4 rounded-2xl bg-[#111522] border border-[#1e263d] text-center flex flex-col justify-center">
            <Clock className="w-4 h-4 text-cyan-400 mx-auto mb-1" />
            <div className="text-xl sm:text-2xl font-black font-mono text-cyan-300">
              {restState.rest_minutes_total}m
            </div>
            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 mt-1">
              Rest Logged
            </span>
          </div>

          <div className="p-2.5 sm:p-4 rounded-2xl bg-[#111522] border border-[#1e263d] text-center flex flex-col justify-center">
            <Shield className="w-4 h-4 text-indigo-400 mx-auto mb-1" />
            <div className="text-xl sm:text-2xl font-black font-mono text-indigo-300">
              {restState.rest_days.length}
            </div>
            <span className="text-[9px] sm:text-[10px] uppercase font-bold text-slate-400 mt-1">
              Rest Days
            </span>
          </div>
        </div>
      </div>
    </div>
  )
}
