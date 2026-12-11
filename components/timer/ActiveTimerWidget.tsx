'use client'

import React, { useState, useEffect } from 'react'
import { useTaskify, useTaskifyTimers } from '@/lib/taskify-context'
import { Gamepad2, PlusCircle, XCircle, ShieldCheck } from 'lucide-react'
import { TopUpModal } from '@/components/modals/TopUpModal'
import { CancelSessionModal } from '@/components/modals/CancelSessionModal'

const DEFAULT_PAGE_TITLE = 'Taskify | Gamified Anti-Cheat Productivity'

function formatClock(totalSecs: number): string {
  if (totalSecs <= 0) return '00:00:00'
  const hours = Math.floor(totalSecs / 3600)
  const mins = Math.floor((totalSecs % 3600) / 60)
  const secs = totalSecs % 60
  return `${hours.toString().padStart(2, '0')}:${mins
    .toString()
    .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
}

export function ActiveTimerWidget() {
  const { activeSession, isSessionRunning } = useTaskify()
  const { remainingSeconds } = useTaskifyTimers()
  const [isTopUpOpen, setIsTopUpOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)

  // Reflect live countdown in browser tab title
  useEffect(() => {
    if (isSessionRunning && activeSession && remainingSeconds > 0) {
      const hours = Math.floor(remainingSeconds / 3600)
      const mins = Math.floor((remainingSeconds % 3600) / 60)
      const secs = remainingSeconds % 60
      const compact =
        hours > 0
          ? `${hours}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
          : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
      document.title = `🎮 ${compact} | Taskify`
    } else {
      document.title = DEFAULT_PAGE_TITLE
    }

    return () => {
      document.title = DEFAULT_PAGE_TITLE
    }
  }, [isSessionRunning, activeSession, remainingSeconds])

  if (!isSessionRunning || !activeSession) return null

  const formatTime = formatClock

  return (
    <>
      <div className="w-full bg-gradient-to-r from-[#0d1f1c] via-[#11192b] to-[#1a1226] border-b border-emerald-500/40 px-3 lg:px-8 py-2 lg:py-3 shadow-xl backdrop-blur-md animate-in slide-in-from-top-2">
        <div className="max-w-md lg:max-w-6xl mx-auto flex items-center justify-between gap-3">
          {/* Status & Live Clock */}
          <div className="flex items-center gap-2.5 lg:gap-4 min-w-0">
            <span className="flex h-3 w-3 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>

            <div className="min-w-0 lg:flex lg:items-center lg:gap-4">
              <div className="flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 lg:w-4 lg:h-4 text-emerald-400 shrink-0" />
                <span className="text-[10px] lg:text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                  Gaming Pass Active
                </span>
              </div>
              <div className="text-base lg:text-xl font-black font-mono tracking-tight text-white drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]">
                {formatTime(remainingSeconds)}
              </div>
              <span className="hidden lg:inline-flex items-center gap-1 text-[11px] text-slate-400 bg-[#0b0e17]/80 px-2.5 py-0.5 rounded-full border border-emerald-500/20">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Server-Synced ({activeSession.total_minutes}m pass)
              </span>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1.5 lg:gap-2.5 shrink-0">
            <button
              onClick={() => setIsTopUpOpen(true)}
              className="py-1 lg:py-1.5 px-2.5 lg:px-3.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 border border-indigo-400/40 text-white text-[11px] lg:text-xs font-bold transition flex items-center gap-1.5 shadow-sm active:scale-95"
              title="Add more minutes to timer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Top-Up</span>
            </button>

            <button
              onClick={() => setIsCancelOpen(true)}
              className="py-1 lg:py-1.5 px-2 lg:px-3.5 rounded-lg bg-red-950/40 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-[11px] lg:text-xs font-bold transition flex items-center gap-1.5 active:scale-95"
              title="Cancel session with smart refund"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>Refund</span>
            </button>
          </div>
        </div>
      </div>

      <TopUpModal isOpen={isTopUpOpen} onClose={() => setIsTopUpOpen(false)} />
      <CancelSessionModal isOpen={isCancelOpen} onClose={() => setIsCancelOpen(false)} />
    </>
  )
}
