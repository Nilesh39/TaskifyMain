'use client'

import React, { useState } from 'react'
import { 
  User, 
  ShieldCheck, 
  Lock, 
  LogOut, 
  FileText, 
  ArrowUpRight, 
  ArrowDownLeft, 
  Coins, 
  Trophy,
  CheckCircle2,
  KeyRound,
  Database as DatabaseIcon
} from 'lucide-react'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type LedgerEntry = Database['public']['Tables']['wallet_ledger']['Row']

interface ProfileViewProps {
  profile: Profile | null
  userEmail?: string
  ledger: LedgerEntry[]
  onSignOut: () => Promise<void>
}

export function ProfileView({
  profile,
  userEmail,
  ledger,
  onSignOut,
}: ProfileViewProps) {
  const [signingOut, setSigningOut] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await onSignOut()
    } finally {
      setSigningOut(false)
    }
  }

  const walletBalance = profile?.wallet_balance ?? 0
  const lifetimePoints = profile?.lifetime_points ?? 0
  const level = profile?.level ?? 'Beginner'

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-300">
      {/* Header */}
      <div>
        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <User className="w-5 h-5 text-purple-400" />
          <span>Player Profile & Ledger</span>
        </h2>
        <p className="text-xs text-slate-400">Account status and cryptographic transaction audit log.</p>
      </div>

      {/* Profile Overview Card */}
      <div className="rounded-2xl bg-gradient-to-br from-[#121624] to-[#1a1f33] border border-[#1e263d] p-5 shadow-xl">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white text-xl font-black shadow-lg shadow-indigo-600/30">
            {userEmail ? userEmail.slice(0, 2).toUpperCase() : 'TK'}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <h3 className="text-base font-bold text-white truncate">
                {userEmail || 'Active Player'}
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                {level}
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono truncate mt-0.5">
              ID: {profile?.id || 'authenticated-user'}
            </p>
          </div>
        </div>

        {/* Stats Strip */}
        <div className="grid grid-cols-2 gap-3 mt-5 pt-4 border-t border-[#1e263d]">
          <div className="bg-[#0b0e17] p-3 rounded-xl border border-[#1e263d]/80">
            <span className="text-[11px] text-slate-400 block mb-1">Available Balance</span>
            <div className="text-xl font-extrabold text-amber-400 flex items-center gap-1.5">
              <Coins className="w-4 h-4" />
              <span>{walletBalance}</span>
              <span className="text-xs text-slate-500">pts</span>
            </div>
          </div>

          <div className="bg-[#0b0e17] p-3 rounded-xl border border-[#1e263d]/80">
            <span className="text-[11px] text-slate-400 block mb-1">Lifetime Accrued</span>
            <div className="text-xl font-extrabold text-indigo-400 flex items-center gap-1.5">
              <Trophy className="w-4 h-4" />
              <span>{lifetimePoints}</span>
              <span className="text-xs text-slate-500">pts</span>
            </div>
          </div>
        </div>
      </div>

      {/* Anti-Cheat Architecture Verification Card */}
      <div className="rounded-2xl bg-[#0f1320] border border-[#1e263d] p-4 space-y-2.5">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <h4 className="text-xs font-bold text-white uppercase tracking-wider">
            Anti-Cheat Integrity Enforced
          </h4>
        </div>
        <p className="text-xs text-slate-400 leading-relaxed">
          Taskify uses strict PostgreSQL Row Level Security (RLS) policies. Direct client-side mutations on <code className="text-indigo-300 bg-indigo-950/40 px-1 py-0.5 rounded">wallet_ledger</code>, <code className="text-indigo-300 bg-indigo-950/40 px-1 py-0.5 rounded">profiles</code>, and <code className="text-indigo-300 bg-indigo-950/40 px-1 py-0.5 rounded">inventory</code> are blocked at the database engine level. All actions execute atomically through server routes using the Supabase Service Role key.
        </p>
      </div>

      {/* Immutable Wallet Ledger Audit Trail */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-purple-400" />
            <span>Immutable Wallet Ledger</span>
          </h3>
          <span className="text-[11px] text-slate-500">
            {ledger.length} entries
          </span>
        </div>

        {ledger.length === 0 ? (
          <p className="text-xs text-slate-500 py-4 text-center">
            No transactions recorded yet in ledger.
          </p>
        ) : (
          <div className="divide-y divide-[#1e263d] max-h-72 overflow-y-auto pr-1">
            {ledger.map((entry) => {
              const isCredit = entry.amount > 0

              return (
                <div key={entry.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className={`p-1.5 rounded-lg shrink-0 ${
                        isCredit
                          ? 'bg-emerald-500/10 text-emerald-400'
                          : 'bg-red-500/10 text-red-400'
                      }`}
                    >
                      {isCredit ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-200 truncate">
                        {entry.note || entry.type}
                      </p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {new Date(entry.created_at).toLocaleString()} • Balance after: {entry.balance_after} pts
                      </p>
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`font-mono font-bold ${
                        isCredit ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {isCredit ? `+${entry.amount}` : entry.amount} pts
                    </span>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Sign Out Button */}
      <div className="pt-2">
        <button
          onClick={handleSignOut}
          disabled={signingOut}
          className="w-full py-2.5 px-4 rounded-xl bg-red-950/30 hover:bg-red-950/60 border border-red-500/30 text-red-300 font-semibold text-sm transition flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
        >
          <LogOut className="w-4 h-4" />
          <span>{signingOut ? 'Signing out...' : 'Sign Out of Taskify'}</span>
        </button>
      </div>
    </div>
  )
}
