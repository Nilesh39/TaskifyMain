'use client'

import React, { useState } from 'react'
import { useTaskify } from '@/lib/taskify-context'
import { Gamepad2, PlusCircle, XCircle, ShieldCheck } from 'lucide-react'
import { TopUpModal } from '@/components/modals/TopUpModal'
import { CancelSessionModal } from '@/components/modals/CancelSessionModal'

export function ActiveTimerWidget() {
  const { activeSession, remainingSeconds, isSessionRunning } = useTaskify()
  const [isTopUpOpen, setIsTopUpOpen] = useState(false)
  const [isCancelOpen, setIsCancelOpen] = useState(false)

  if (!isSessionRunning || !activeSession) return null

  // Format seconds into HH:MM:SS
  const formatTime = (totalSecs: number) => {
    if (totalSecs <= 0) return '00:00:00'
    const hours = Math.floor(totalSecs / 3600)
    const mins = Math.floor((totalSecs % 3600) / 60)
    const secs = totalSecs % 60

    return `${hours.toString().padStart(2, '0')}:${mins
      .toString()
      .padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  return (
    <>
      <div className="sticky top-[61px] z-30 w-full bg-gradient-to-r from-[#0d1f1c] via-[#11192b] to-[#1a1226] border-b border-emerald-500/40 px-3 py-2 shadow-xl backdrop-blur-md animate-in slide-in-from-top-2">
        <div className="max-w-md mx-auto flex items-center justify-between gap-3">
          {/* Status & Live Clock */}
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="flex h-3 w-3 relative shrink-0">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <Gamepad2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                  Gaming Pass Active
                </span>
              </div>
              <div className="text-base font-black font-mono tracking-tight text-white drop-shadow-[0_0_8px_rgba(16,185,129,0.6)]">
                {formatTime(remainingSeconds)}
              </div>
            </div>
          </div>

          {/* Quick Actions */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={() => setIsTopUpOpen(true)}
              className="py-1 px-2.5 rounded-lg bg-indigo-600/80 hover:bg-indigo-600 border border-indigo-400/40 text-white text-[11px] font-bold transition flex items-center gap-1 shadow-sm active:scale-95"
              title="Add more minutes to timer"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>Top-Up</span>
            </button>

            <button
              onClick={() => setIsCancelOpen(true)}
              className="py-1 px-2 rounded-lg bg-red-950/40 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-[11px] font-bold transition flex items-center gap-1 active:scale-95"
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
