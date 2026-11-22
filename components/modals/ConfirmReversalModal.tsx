'use client'

import React, { useState } from 'react'
import { Database } from '@/types/database.types'
import { AlertTriangle, X, ShieldAlert, Coins } from 'lucide-react'

type Task = Database['public']['Tables']['tasks']['Row']

interface ConfirmReversalModalProps {
  task: Task | null
  isOpen: boolean
  onClose: () => void
  onConfirm: () => Promise<void>
}

export function ConfirmReversalModal({
  task,
  isOpen,
  onClose,
  onConfirm,
}: ConfirmReversalModalProps) {
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  if (!isOpen || !task) return null

  const handleConfirm = async () => {
    setSubmitting(true)
    setError(null)
    try {
      await onConfirm()
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Deletion failed'
      setError(msg)
    } finally {
      setSubmitting(false)
    }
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

        <div className="flex items-center gap-2.5 mb-3">
          <div className="p-2.5 rounded-xl bg-red-500/10 border border-red-500/20 text-red-400">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Reverse Earned Points?</h2>
            <p className="text-xs text-slate-400">Completed Quest Deletion Warning</p>
          </div>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs">
            {error}
          </div>
        )}

        <div className="p-4 rounded-xl bg-[#0a0c13] border border-[#1e263d] mb-4 space-y-2 text-xs">
          <div className="text-slate-300 font-medium truncate">
            &ldquo;{task.title}&rdquo;
          </div>
          <div className="flex items-center justify-between pt-2 border-t border-[#1e263d]">
            <span className="text-slate-400">Points to be Deducted:</span>
            <span className="text-amber-400 font-extrabold flex items-center gap-1 font-mono">
              <Coins className="w-3.5 h-3.5" />
              -{task.points} pts
            </span>
          </div>
        </div>

        <p className="text-xs text-amber-200/90 bg-amber-950/30 border border-amber-500/30 p-3 rounded-xl mb-5 leading-relaxed">
          Because this quest was already marked <strong>completed</strong>, deleting it triggers an anti-cheat atomic reversal that subtracts <strong>{task.points} points</strong> from your current wallet balance and daily stats.
        </p>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-2.5 px-4 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-semibold transition border border-[#232b45]"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={submitting}
            className="flex-1 py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-bold transition shadow-lg shadow-red-600/30 active:scale-95 disabled:opacity-50"
          >
            {submitting ? 'Reversing...' : 'Confirm Reversal'}
          </button>
        </div>
      </div>
    </div>
  )
}
