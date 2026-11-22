'use client'

import React, { useState, useEffect } from 'react'
import { useTaskify } from '@/lib/taskify-context'
import { AlertTriangle, X, ShieldCheck, Coins } from 'lucide-react'

interface CancelSessionModalProps {
  isOpen: boolean
  onClose: () => void
}

export function CancelSessionModal({ isOpen, onClose }: CancelSessionModalProps) {
  const { activeSession, cancelSession } = useTaskify()
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Live timer for smart refund calculation
  const [elapsed, setElapsed] = useState<number>(0)
  const [remaining, setRemaining] = useState<number>(0)

  useEffect(() => {
    if (!isOpen || !activeSession) return

    const updateTimes = () => {
      const now = Date.now()
      const start = new Date(activeSession.started_at).getTime()
      const end = new Date(activeSession.ends_at).getTime()

      const e = Math.max(0, Math.floor((now - start) / 1000))
      const r = Math.max(0, Math.floor((end - now) / 1000))

      setElapsed(e)
      setRemaining(r)
    }

    updateTimes()
    const interval = setInterval(updateTimes, 1000)
    return () => clearInterval(interval)
  }, [isOpen, activeSession])

  if (!isOpen || !activeSession) return null

  // Smart refund formula preview
  const isGracePeriod = elapsed < 120
  const totalSeconds = activeSession.total_minutes * 60
  let estimatedRefund = 0

  if (isGracePeriod) {
    estimatedRefund = activeSession.points_paid
  } else if (remaining > 0) {
    estimatedRefund = Math.floor(activeSession.points_paid * (remaining / totalSeconds))
  } else {
    estimatedRefund = 0
  }

  estimatedRefund = Math.min(activeSession.points_paid, Math.max(0, estimatedRefund))

  const handleConfirm = async () => {
    setSubmitting(true)
    setError(null)
    try {
      await cancelSession(activeSession.id)
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Cancellation failed'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  const formatSecs = (s: number) => {
    const mins = Math.floor(s / 60)
    const secs = s % 60
    return `${mins}m ${secs}s`
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-[#111522] border border-[#1e263d] rounded-2xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#1a2135] transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-3">
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
            <AlertTriangle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Cancel Session & Refund</h2>
            <p className="text-xs text-slate-400">Anti-Cheat Smart Refund Preview.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs">
            {error}
          </div>
        )}

        <div className="space-y-3 mb-5">
          <div className="p-3.5 rounded-xl bg-[#0a0c13] border border-[#1e263d] space-y-2 text-xs">
            <div className="flex justify-between text-slate-400">
              <span>Time Elapsed:</span>
              <span className="font-mono text-white font-semibold">{formatSecs(elapsed)}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Time Remaining:</span>
              <span className="font-mono text-white font-semibold">{formatSecs(remaining)}</span>
            </div>
            <div className="flex justify-between text-slate-400">
              <span>Points Originally Paid:</span>
              <span className="font-mono text-white font-semibold">{activeSession.points_paid} pts</span>
            </div>
          </div>

          {/* Refund Breakdown Card */}
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between ${
              isGracePeriod
                ? 'bg-emerald-950/40 border-emerald-500/40'
                : 'bg-amber-950/40 border-amber-500/40'
            }`}
          >
            <div>
              <span
                className={`text-[11px] font-bold uppercase tracking-wider block ${
                  isGracePeriod ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                {isGracePeriod ? '⚡ 100% Grace Period Refund' : '⚖️ Pro-Rata Refund'}
              </span>
              <p className="text-[11px] text-slate-300 mt-0.5">
                {isGracePeriod
                  ? 'Under 2 minutes elapsed. 100% of points returned!'
                  : 'Refund calculated from unused minutes.'}
              </p>
            </div>

            <div className="text-right shrink-0">
              <div
                className={`text-lg font-black flex items-center justify-end gap-1 ${
                  isGracePeriod ? 'text-emerald-400' : 'text-amber-300'
                }`}
              >
                <Coins className="w-4 h-4" />
                <span>+{estimatedRefund}</span>
              </div>
              <span className="text-[10px] text-slate-400">TO REFUND</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-semibold transition border border-[#232b45]"
          >
            Keep Session
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition shadow-lg shadow-red-600/30 active:scale-95 disabled:opacity-50"
          >
            {submitting ? 'Cancelling...' : `Confirm & Refund`}
          </button>
        </div>
      </div>
    </div>
  )
}
