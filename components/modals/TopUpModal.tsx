'use client'

import React, { useState } from 'react'
import { useTaskify } from '@/lib/taskify-context'
import { X, PlusCircle, Coins, Flame, Clock } from 'lucide-react'

interface TopUpModalProps {
  isOpen: boolean
  onClose: () => void
}

export function TopUpModal({ isOpen, onClose }: TopUpModalProps) {
  const { activeSession, profile, topUpSession } = useTaskify()
  const [minutes, setMinutes] = useState<number>(30)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen || !activeSession) return null

  const walletBalance = profile?.wallet_balance ?? 0

  const calculateCost = (mins: number) => {
    return mins >= 60 ? Math.ceil(mins * 0.5) : mins
  }

  const cost = calculateCost(minutes)
  const canAfford = walletBalance >= cost
  const isDiscounted = minutes >= 60

  const presets = [15, 30, 60, 90, 120]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canAfford) {
      setError(`Insufficient balance. You need ${cost} points.`)
      return
    }

    setSubmitting(true)
    setError(null)

    try {
      await topUpSession(activeSession.id, minutes)
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Top-up failed'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-[#111522] border border-[#1e263d] rounded-2xl p-6 shadow-2xl relative">
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#1a2135] transition"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center gap-2 mb-4">
          <div className="p-2.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-indigo-400">
            <PlusCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Top-Up Active Session</h2>
            <p className="text-xs text-slate-400">Add uninterrupted minutes to your clock.</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs">
            {error}
          </div>
        )}

        {/* Presets */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-2">
            Choose Minutes
          </label>
          <div className="grid grid-cols-3 gap-2">
            {presets.map((p) => {
              const isSelected = minutes === p
              const pCost = calculateCost(p)
              const hasBulkDiscount = p >= 60

              return (
                <button
                  type="button"
                  key={p}
                  onClick={() => setMinutes(p)}
                  className={`p-2.5 rounded-xl border flex flex-col items-center justify-center transition-all ${
                    isSelected
                      ? 'bg-gradient-to-b from-indigo-600 to-indigo-700 text-white border-indigo-400 shadow-md shadow-indigo-600/30'
                      : 'bg-[#151928] hover:bg-[#1c2236] border-[#232b45] text-slate-300'
                  }`}
                >
                  <span className="text-sm font-extrabold">+{p}m</span>
                  <span className="text-[10px] font-semibold text-amber-300 flex items-center gap-0.5 mt-0.5">
                    {pCost} pts
                  </span>
                  {hasBulkDiscount && (
                    <span className="text-[8px] font-bold text-emerald-300 mt-0.5">
                      50% OFF
                    </span>
                  )}
                </button>
              )
            })}
          </div>
        </div>

        {/* Custom Input */}
        <div className="mb-4">
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span>Custom Minutes</span>
            {isDiscounted && (
              <span className="text-[10px] text-emerald-400 font-bold flex items-center gap-1">
                <Flame className="w-3 h-3 text-amber-400" />
                50% Bulk Discount Applied!
              </span>
            )}
          </label>
          <div className="relative">
            <Clock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              min={1}
              max={360}
              value={minutes}
              onChange={(e) => setMinutes(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-white rounded-xl pl-10 pr-3.5 py-2.5 outline-none font-bold"
            />
          </div>
        </div>

        {/* Cost & Balance Strip */}
        <div className="p-3.5 rounded-xl bg-[#0a0c13] border border-[#1e263d] mb-5 flex items-center justify-between text-xs">
          <div>
            <span className="text-slate-400 block text-[11px]">Cost to Deduct:</span>
            <div className="text-base font-extrabold text-amber-300 flex items-center gap-1">
              <Coins className="w-4 h-4" />
              <span>{cost} pts</span>
              {isDiscounted && (
                <span className="text-xs line-through text-slate-500 font-normal ml-1">
                  {minutes} pts
                </span>
              )}
            </div>
          </div>

          <div className="text-right">
            <span className="text-slate-400 block text-[11px]">Your Wallet Balance:</span>
            <span className={`font-bold ${canAfford ? 'text-slate-200' : 'text-red-400'}`}>
              {walletBalance} pts
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-semibold transition border border-[#232b45]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={!canAfford || submitting}
            className={`flex-1 py-2.5 px-4 rounded-xl text-xs font-bold transition shadow-lg ${
              canAfford
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 text-white shadow-indigo-600/30 active:scale-95'
                : 'bg-[#1a2135] text-slate-500 border border-[#232b45] cursor-not-allowed'
            }`}
          >
            {submitting ? 'Extending...' : canAfford ? `Confirm (+${minutes}m)` : 'Insufficient Pts'}
          </button>
        </div>
      </div>
    </div>
  )
}
