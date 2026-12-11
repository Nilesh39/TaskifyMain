'use client'

import React from 'react'
import { useTaskify, useTaskifyTimers } from '@/lib/taskify-context'
import { getBoxBreathingPhase } from '@/lib/rest-timer'
import { Wind, Square, Coffee } from 'lucide-react'

function formatRestClock(secs: number): string {
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

export function ActiveRestWidget() {
  const { restSession, stopRestBreak } = useTaskify()
  const { restRemainingSeconds } = useTaskifyTimers()

  if (!restSession || restRemainingSeconds <= 0) return null

  const elapsed = Math.max(0, restSession.totalSeconds - restRemainingSeconds)
  const breath = getBoxBreathingPhase(elapsed)

  return (
    <div className="w-full bg-gradient-to-r from-[#0b1f24] via-[#101c2c] to-[#111a28] border-b border-teal-500/40 px-3 lg:px-8 py-2 shadow-lg backdrop-blur-md animate-in slide-in-from-top-2">
      <div className="max-w-md lg:max-w-6xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 lg:gap-4 min-w-0">
          <div className="p-1.5 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 shrink-0">
            <Coffee className="w-4 h-4 animate-pulse" />
          </div>

          <div className="min-w-0 flex flex-wrap items-center gap-x-3 gap-y-0.5">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-teal-300">
              {restSession.label}
            </span>
            <span className="text-base lg:text-lg font-black font-mono text-white">
              {formatRestClock(restRemainingSeconds)}
            </span>
            <span className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-cyan-200 bg-[#081218]/90 px-2.5 py-0.5 rounded-full border border-teal-500/30 font-medium">
              <Wind className="w-3 h-3 text-teal-300" />
              <span>
                {breath.phase} • {breath.secondsLeftInPhase}s
              </span>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={stopRestBreak}
          className="py-1 px-2.5 lg:px-3 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-600/50 text-slate-200 text-[11px] font-bold flex items-center gap-1.5 transition shrink-0 active:scale-95"
        >
          <Square className="w-3 h-3" />
          <span>End Rest</span>
        </button>
      </div>
    </div>
  )
}
