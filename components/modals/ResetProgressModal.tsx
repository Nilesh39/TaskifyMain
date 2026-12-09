'use client'

import React, { useState } from 'react'
import { AlertTriangle, Loader2, RotateCcw, ShieldAlert, X } from 'lucide-react'

interface ResetProgressModalProps {
  isOpen: boolean
  onClose: () => void
  onConfirmReset: (mode: 'stats_only' | 'full_wipe') => Promise<void>
  currentLeagueName: string
  lifetimePoints: number
  walletBalance: number
}

export function ResetProgressModal({
  isOpen,
  onClose,
  onConfirmReset,
  currentLeagueName,
  lifetimePoints,
  walletBalance,
}: ResetProgressModalProps) {
  const [mode, setMode] = useState<'stats_only' | 'full_wipe'>('stats_only')
  const [confirmText, setConfirmText] = useState('')
  const [isResetting, setIsResetting] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  if (!isOpen) return null

  const canSubmit = confirmText.trim().toUpperCase() === 'RESET' && !isResetting

  const handleClose = () => {
    if (isResetting) return
    setConfirmText('')
    setErrorMsg(null)
    onClose()
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit) return
    setIsResetting(true)
    setErrorMsg(null)
    try {
      await onConfirmReset(mode)
      setConfirmText('')
      onClose()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset progress')
    } finally {
      setIsResetting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="w-full max-w-md rounded-2xl bg-[#111522] border border-red-500/40 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#1e263d] bg-red-950/20">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-red-500/15 border border-red-500/30 text-red-400">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-extrabold text-white">Reset Player Progress</h3>
              <p className="text-[11px] text-red-300/80">
                Permanent reset of PostgreSQL progress & league rank
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isResetting}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-[#1a2033] transition disabled:opacity-40"
            aria-label="Close reset dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Current Snapshot */}
          <div className="p-3 rounded-xl bg-[#0a0c13] border border-[#1e263d] text-xs space-y-1">
            <div className="flex items-center justify-between text-slate-400">
              <span>Current League</span>
              <span className="font-bold text-white">{currentLeagueName}</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Lifetime XP → Will reset to</span>
              <span className="font-mono font-bold text-red-300">{lifetimePoints} → 0 XP</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>Wallet Points → Will reset to</span>
              <span className="font-mono font-bold text-red-300">{walletBalance} → 0 pts</span>
            </div>
          </div>

          {/* Scope Selector */}
          <div className="space-y-2">
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
              Choose Reset Scope
            </label>

            <button
              type="button"
              onClick={() => setMode('stats_only')}
              className={`w-full p-3 rounded-xl border text-left transition ${
                mode === 'stats_only'
                  ? 'bg-amber-500/10 border-amber-500/50 text-white'
                  : 'bg-[#0b0e17] border-[#1e263d] text-slate-300 hover:border-slate-500/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">Reset Stats, Wallet & League (Recommended)</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300">
                  Keep Quests
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Zeros points, Iron Initiate league, streaks, ledger, passes, shields, and active timers while keeping your scheduled quests.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setMode('full_wipe')}
              className={`w-full p-3 rounded-xl border text-left transition ${
                mode === 'full_wipe'
                  ? 'bg-red-500/15 border-red-500/60 text-white'
                  : 'bg-[#0b0e17] border-[#1e263d] text-slate-300 hover:border-slate-500/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold">Full Fresh Start (Wipe Quests Too)</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-red-500/20 text-red-300">
                  Total Wipe
                </span>
              </div>
              <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                Resets all points, league rank, streaks, ledger, inventory, AND deletes every active & completed quest.
              </p>
            </button>
          </div>

          {/* Warning */}
          <div className="p-3 rounded-xl bg-red-950/30 border border-red-500/30 flex items-start gap-2 text-[11px] text-red-200/90">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>
              This action is irreversible inside PostgreSQL. Export an Offline Data Backup first if you want a copy.
            </span>
          </div>

          {/* Type RESET */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-300 block">
              Type <code className="px-1.5 py-0.5 rounded bg-red-950/60 text-red-300 font-mono">RESET</code> to confirm
            </label>
            <input
              type="text"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="Type RESET"
              autoComplete="off"
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#090b10] border border-[#1e263d] focus:border-red-500 focus:outline-none text-sm font-mono text-white placeholder:text-slate-600"
            />
          </div>

          {errorMsg && (
            <div className="p-2.5 rounded-xl bg-red-950/50 border border-red-500/40 text-xs text-red-300">
              {errorMsg}
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleClose}
              disabled={isResetting}
              className="px-4 py-2 rounded-xl bg-[#161b2c] hover:bg-[#1e253b] border border-[#1e263d] text-xs font-bold text-slate-300 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!canSubmit}
              className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold transition flex items-center gap-1.5 shadow-lg shadow-red-600/25 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isResetting ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Resetting...</span>
                </>
              ) : (
                <>
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Confirm Reset</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
