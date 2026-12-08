'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { Database } from '@/types/database.types'
import { useTaskify } from '@/lib/taskify-context'
import {
  X,
  FileText,
  ArrowDownLeft,
  ArrowUpRight,
  Filter,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'

type LedgerEntry = Database['public']['Tables']['wallet_ledger']['Row']

interface WalletPassbookModalProps {
  isOpen: boolean
  onClose: () => void
}

export function WalletPassbookModal({ isOpen, onClose }: WalletPassbookModalProps) {
  const { dataVersion } = useTaskify()
  const [entries, setEntries] = useState<LedgerEntry[]>([])
  const [filterType, setFilterType] = useState<string>('all')
  const [page, setPage] = useState<number>(1)
  const [totalPages, setTotalPages] = useState<number>(1)
  const [totalCount, setTotalCount] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(false)
  const [error, setError] = useState<string | null>(null)

  const fetchLedger = useCallback(async (p: number, t: string) => {
    setError(null)
    try {
      const res = await fetch(`/api/wallet/ledger?type=${t}&page=${p}&limit=15`)
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to fetch wallet passbook')
      }

      setEntries(json.entries || [])
      setPage(json.pagination.page)
      setTotalPages(json.pagination.totalPages || 1)
      setTotalCount(json.pagination.total || 0)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Error fetching ledger'
      setError(msg)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!isOpen) return
    let active = true
    void Promise.resolve().then(() => {
      if (active) {
        setLoading(true)
        void fetchLedger(page, filterType)
      }
    })
    return () => {
      active = false
    }
  }, [isOpen, page, filterType, dataVersion, fetchLedger])

  if (!isOpen) return null

  const filterOptions = [
    { id: 'all', label: 'All Records' },
    { id: 'task_earn', label: 'Quests (+)' },
    { id: 'login_bonus', label: 'Bonus (+)' },
    { id: 'reward_spend', label: 'Passes (-)' },
    { id: 'top_up', label: 'Top-Up (-)' },
    { id: 'session_refund', label: 'Refund (+)' },
    { id: 'reversal', label: 'Reversal (-)' },
  ]

  const getBadgeStyle = (type: string) => {
    switch (type) {
      case 'task_earn':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
      case 'login_bonus':
      case 'daily_bonus':
        return 'bg-purple-500/10 text-purple-300 border-purple-500/20'
      case 'reward_spend':
        return 'bg-amber-500/10 text-amber-300 border-amber-500/20'
      case 'top_up':
        return 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20'
      case 'session_refund':
        return 'bg-teal-500/10 text-teal-300 border-teal-500/20'
      case 'reversal':
        return 'bg-red-500/10 text-red-400 border-red-500/20'
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700'
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-black/85 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-xl bg-[#111522] border border-[#1e263d] rounded-2xl shadow-2xl flex flex-col max-h-[86dvh] sm:max-h-[90vh] overflow-hidden relative">
        {/* Passbook Header */}
        <div className="p-5 border-b border-[#1e263d] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-bold text-white tracking-tight">
                  Official Wallet Passbook
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  Immutable Ledger
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Every point earned, spent, or reversed recorded with cryptographic guarantees.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 rounded-lg hover:bg-[#1a2135] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Chips Bar */}
        <div className="px-4 sm:px-5 py-3 border-b border-[#1e263d]/70 bg-[#0c0f18]/60 shrink-0 flex flex-wrap items-center gap-1.5">
          <Filter className="w-3.5 h-3.5 text-slate-500 shrink-0 mr-0.5" />
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              onClick={() => {
                setFilterType(opt.id)
                setPage(1)
              }}
              className={`text-[11px] sm:text-xs px-2.5 py-1 rounded-lg font-semibold shrink-0 transition ${
                filterType === opt.id
                  ? 'bg-purple-600 text-white shadow-sm'
                  : 'bg-[#151928] hover:bg-[#1c2236] text-slate-400 hover:text-white border border-[#232b45]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Passbook Table / List Container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 divide-y divide-[#1e263d]/60">
          {error && (
            <div className="p-3 mb-3 rounded-xl bg-red-950/40 border border-red-500/30 text-red-200 text-xs flex items-center justify-between gap-2">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => {
                  setLoading(true)
                  void fetchLedger(page, filterType)
                }}
                className="px-2.5 py-1 rounded-lg bg-red-500/20 hover:bg-red-500/30 text-red-100 font-bold border border-red-500/30 shrink-0 transition"
              >
                Retry
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-16 text-center text-slate-400 text-xs flex flex-col items-center gap-2">
              <span className="w-6 h-6 border-2 border-purple-400 border-t-transparent rounded-full animate-spin" />
              <span>Verifying ledger integrity...</span>
            </div>
          ) : entries.length === 0 ? (
            <div className="py-16 text-center text-slate-500 text-xs">
              No transactions match the selected filter.
            </div>
          ) : (
            entries.map((entry) => {
              const isCredit = entry.amount > 0
              const formattedDate = new Date(entry.created_at).toLocaleString('en-US', {
                month: 'short',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })

              return (
                <div
                  key={entry.id}
                  className="py-3 flex items-center justify-between gap-3 hover:bg-white/[0.01] transition rounded-xl px-2"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`p-2 rounded-xl shrink-0 ${
                        isCredit
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-red-500/10 text-red-400'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-4 h-4" />
                      ) : (
                        <ArrowUpRight className="w-4 h-4" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded border ${getBadgeStyle(
                            entry.type
                          )}`}
                        >
                          {entry.type}
                        </span>
                        <span className="text-xs text-slate-200 font-semibold truncate">
                          {entry.note || 'Point transaction'}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500 font-mono">
                        <span>{formattedDate}</span>
                        <span>•</span>
                        <span className="text-slate-400">Balance: {entry.balance_after} pts</span>
                      </div>
                    </div>
                  </div>

                  {/* Signed Amount */}
                  <div className="text-right shrink-0">
                    <span
                      className={`font-mono text-sm font-black ${
                        isCredit ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {isCredit ? `+${entry.amount}` : entry.amount} pts
                    </span>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Passbook Footer & Pagination Controls */}
        <div className="p-4 border-t border-[#1e263d] bg-[#0c0f18]/90 shrink-0 flex items-center justify-between text-xs">
          <span className="text-slate-400 text-[11px]">
            Page <strong>{page}</strong> of <strong>{totalPages}</strong> ({totalCount} entries)
          </span>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setPage((prev) => Math.max(1, prev - 1))}
              disabled={page <= 1 || loading}
              className="p-1.5 rounded-lg bg-[#151928] hover:bg-[#1f2742] text-slate-300 border border-[#232b45] transition disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              onClick={() => setPage((prev) => Math.min(totalPages, prev + 1))}
              disabled={page >= totalPages || loading}
              className="p-1.5 rounded-lg bg-[#151928] hover:bg-[#1f2742] text-slate-300 border border-[#232b45] transition disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
