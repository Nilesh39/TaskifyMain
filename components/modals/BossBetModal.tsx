'use client'

import React, { useState } from 'react'
import { Database } from '@/types/database.types'
import { useTaskify } from '@/lib/taskify-context'
import { X, Flame, Coins, AlertTriangle, Clock } from 'lucide-react'

type Task = Database['public']['Tables']['tasks']['Row']

interface BossBetModalProps {
  task: Task | null
  isOpen: boolean
  onClose: () => void
}

const STAKE_OPTIONS = [10, 15, 20, 30]

export function BossBetModal({ task, isOpen, onClose }: BossBetModalProps) {
  const { profile, placeBossBet } = useTaskify()
  const [stake, setStake] = useState<number>(15)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen || !task) return null

  const walletBalance = profile?.wallet_balance ?? 0
  const payout = Math.round(stake * 1.5)
  const deadline = task.end_time ? task.end_time.slice(0, 5) : '23:59'
  const canAfford = walletBalance >= stake

  const handleConfirmBet = async () => {
    if (!canAfford || submitting) return
    setSubmitting(true)
    setError(null)
    try {
      await placeBossBet(task.id, stake)
      onClose()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to place Boss Bet')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full sm:max-w-md bg-[#0f1320] border border-amber-500/40 rounded-t-3xl sm:rounded-2xl shadow-2xl relative overflow-hidden max-h-[88dvh] pb-[env(safe-area-inset-bottom)] flex flex-col">
        <div className="h-1 w-full bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 shrink-0" />

        <div className="p-5 border-b border-[#1e263d] flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-amber-500/15 border border-amber-500/30 text-amber-300">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                High-Stakes Boss Bet
              </h2>
              <p className="text-[11px] text-slate-400">
                Stake wallet points for a 1.5× deadline payout.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-[#1a2135] transition"
            aria-label="Close boss bet modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 rounded-xl bg-[#090b10] border border-[#1e263d] space-y-1">
            <div className="text-xs font-bold text-white truncate">{task.title}</div>
            <div className="text-[11px] text-cyan-300 font-mono flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              <span>Must complete before {deadline} today</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-300 uppercase tracking-wider">
                Select Stake
              </span>
              <span className="text-slate-400 font-mono">Wallet: {walletBalance} pts</span>
            </div>

            <div className="grid grid-cols-4 gap-2">
              {STAKE_OPTIONS.map((amt) => {
                const selected = stake === amt
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setStake(amt)}
                    className={`py-2.5 px-2 rounded-xl border text-center transition ${
                      selected
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200 font-black'
                        : 'bg-[#131728] border-[#1e263d] text-slate-300 font-bold hover:border-amber-500/30'
                    }`}
                  >
                    <div className="text-xs font-mono">{amt} pts</div>
                    <div className="text-[9px] text-emerald-300 mt-0.5">
                      Win {Math.round(amt * 1.5)}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-950/35 to-rose-950/35 border border-amber-500/30 text-xs space-y-1">
            <div className="flex items-center justify-between font-bold text-white">
              <span>If finished before {deadline}:</span>
              <span className="text-emerald-400 font-mono">+{payout} pts returned</span>
            </div>
            <div className="flex items-center justify-between text-slate-400">
              <span>If deadline missed:</span>
              <span className="text-rose-400 font-mono">-{stake} pts forfeited</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-bold border border-[#232b45]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!canAfford || submitting}
              onClick={() => void handleConfirmBet()}
              className="flex-[1.5] py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:brightness-110 text-[#090b10] text-xs font-black flex items-center justify-center gap-1.5 shadow-lg transition active:scale-95 disabled:opacity-50"
            >
              <Coins className="w-4 h-4" />
              <span>
                {submitting
                  ? 'Locking Bet...'
                  : canAfford
                  ? `Stake ${stake} pts`
                  : `Need ${stake - walletBalance} more pts`}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
