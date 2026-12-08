'use client'

import React, { useState, useEffect } from 'react'
import { Database } from '@/types/database.types'
import { buildProofCheckInPrompt } from '@/lib/gamification-shared'
import { X, Sparkles, CheckCircle2, ShieldCheck } from 'lucide-react'

type Task = Database['public']['Tables']['tasks']['Row']

interface ProofCheckInModalProps {
  task: Task | null
  isOpen: boolean
  onClose: () => void
  onConfirmComplete: (proofNote?: string) => Promise<void>
}

export function ProofCheckInModal({
  task,
  isOpen,
  onClose,
  onConfirmComplete,
}: ProofCheckInModalProps) {
  const [note, setNote] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    if (!isOpen) return
    let active = true
    void Promise.resolve().then(() => {
      if (active) setNote('')
    })
    return () => {
      active = false
    }
  }, [isOpen, task?.id])

  if (!isOpen || !task) return null

  const promptData = buildProofCheckInPrompt(task.title)

  const handleCompleteWithProof = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!note.trim()) return
    setSubmitting(true)
    try {
      await onConfirmComplete(note.trim())
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  const handleSkipProof = async () => {
    setSubmitting(true)
    try {
      await onConfirmComplete(undefined)
      onClose()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full sm:max-w-md bg-[#0f1320] border border-indigo-500/40 rounded-t-3xl sm:rounded-2xl shadow-2xl relative overflow-hidden max-h-[88dvh] pb-[env(safe-area-inset-bottom)] flex flex-col">
        <div className="h-1 w-full bg-gradient-to-r from-indigo-500 via-purple-500 to-emerald-400 shrink-0" />

        <div className="p-5 border-b border-[#1e263d] flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/15 border border-indigo-500/30 text-indigo-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                10-Second AI Proof Check-In
              </h2>
              <p className="text-[11px] text-slate-400">
                Save a quick takeaway to your Verified Knowledge Diary.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-[#1a2135] transition"
            aria-label="Close proof check-in"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCompleteWithProof} className="p-5 space-y-4 overflow-y-auto">
          <div className="p-3 rounded-xl bg-[#090b10] border border-[#1e263d] flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-white truncate">{task.title}</span>
            <span className="text-xs font-black font-mono text-amber-300 shrink-0">
              +{task.points} pts
            </span>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-semibold text-indigo-200 flex items-start gap-1.5 leading-relaxed">
              <Sparkles className="w-3.5 h-3.5 text-amber-300 shrink-0 mt-0.5" />
              <span>{promptData.question}</span>
            </label>

            <textarea
              rows={2}
              maxLength={240}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Write 1 sentence on what you shipped or learned..."
              className="w-full bg-[#090b10] border border-[#1e263d] focus:border-indigo-500 text-xs text-white rounded-xl p-3 outline-none resize-none placeholder:text-slate-600"
            />

            <div className="flex flex-wrap gap-1.5">
              {promptData.quickChips.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setNote(chip)}
                  className="text-[10px] px-2.5 py-1 rounded-lg bg-[#151a2c] hover:bg-[#1d253d] text-slate-300 hover:text-indigo-200 border border-[#232b45] transition"
                >
                  + {chip}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2.5 pt-1">
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleSkipProof()}
              className="flex-1 py-2.5 px-3 rounded-xl bg-[#171d30] hover:bg-[#1f2742] text-slate-300 text-xs font-bold border border-[#232b45] transition disabled:opacity-50"
            >
              Quick Complete
            </button>
            <button
              type="submit"
              disabled={submitting || note.trim().length < 3}
              className="flex-[1.5] py-2.5 px-4 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 text-white text-xs font-extrabold flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/25 transition active:scale-95 disabled:opacity-50"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{submitting ? 'Saving...' : 'Save Proof & Claim'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
