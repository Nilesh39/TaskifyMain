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
  Download,
  ChevronRight,
  Database as DatabaseIcon,
  Loader2,
  BookOpenCheck,
  Palette,
} from 'lucide-react'
import { Database } from '@/types/database.types'
import { useTaskify } from '@/lib/taskify-context'
import { WalletPassbookModal } from '@/components/passbook/WalletPassbookModal'
import { ThemeSelectorGrid } from '@/components/theme/ThemeSelector'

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
  const { addToast, gamification } = useTaskify()
  const [signingOut, setSigningOut] = useState(false)
  const [isPassbookOpen, setIsPassbookOpen] = useState(false)
  const [isExporting, setIsExporting] = useState(false)

  const handleSignOut = async () => {
    setSigningOut(true)
    try {
      await onSignOut()
    } finally {
      setSigningOut(false)
    }
  }

  const handleExportData = async () => {
    setIsExporting(true)
    try {
      const res = await fetch('/api/export')
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}))
        throw new Error(errJson.error || 'Backup export failed')
      }

      const blob = await res.blob()
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      const dateStr = new Date().toISOString().split('T')[0]
      a.href = url
      a.download = `taskify-backup-${dateStr}.json`
      document.body.appendChild(a)
      a.click()
      a.remove()
      window.URL.revokeObjectURL(url)

      addToast({
        title: 'Backup Downloaded',
        message: `Saved offline archive: taskify-backup-${dateStr}.json`,
        type: 'success',
      })
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Export failed'
      addToast({
        title: 'Export Failed',
        message: msg,
        type: 'error',
      })
    } finally {
      setIsExporting(false)
    }
  }

  const walletBalance = profile?.wallet_balance ?? 0
  const lifetimePoints = profile?.lifetime_points ?? 0
  const level = profile?.level ?? 'Beginner'

  // Level Progression Calculation
  // Beginner: 0 - 500 XP
  // Pro: 501 - 2,000 XP
  // Master: 2,001+ XP
  let nextRankName = 'Pro'
  let nextRankXP = 501
  let progressPercent = 0
  let xpNeeded = 0

  if (lifetimePoints <= 500) {
    nextRankName = 'Pro'
    nextRankXP = 501
    progressPercent = Math.min(100, Math.round((lifetimePoints / 500) * 100))
    xpNeeded = Math.max(0, 501 - lifetimePoints)
  } else if (lifetimePoints <= 2000) {
    nextRankName = 'Master'
    nextRankXP = 2001
    progressPercent = Math.min(100, Math.round(((lifetimePoints - 500) / 1500) * 100))
    xpNeeded = Math.max(0, 2001 - lifetimePoints)
  } else {
    nextRankName = 'Apex Master'
    nextRankXP = 2001
    progressPercent = 100
    xpNeeded = 0
  }

  return (
    <div className="space-y-6 pb-28 lg:pb-6 animate-in fade-in duration-300">
      {/* Mobile Header (< lg) */}
      <div className="lg:hidden">
        <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
          <User className="w-5 h-5 text-purple-400" />
          <span>Player Profile & Passbook</span>
        </h2>
        <p className="text-xs text-slate-400">
          Rank progression, cryptographic audit trail, and offline data backup.
        </p>
      </div>

      {/* Desktop 12-Column Dossier / Mobile Stack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column on Laptop (5 cols): Profile, Rank, Integrity, Sign Out */}
        <div className="lg:col-span-5 space-y-5">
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
              <span className="text-xs text-slate-500">XP</span>
            </div>
          </div>
        </div>
      </div>

      {/* 1. Level Progress Card (Phase 4 Requirement) */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-5 shadow-xl relative overflow-hidden">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2.5 rounded-xl bg-purple-500/10 border border-purple-500/20 text-purple-400">
              <Trophy className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold text-white">Rank Progression</span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  {level}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {level === 'Master'
                  ? 'Maximum competitive tier unlocked. Legendary status active.'
                  : `${xpNeeded} XP needed to ascend to ${nextRankName}.`}
              </p>
            </div>
          </div>

          <div className="text-right">
            <span className="text-xs font-mono font-bold text-slate-300">{lifetimePoints}</span>
            <span className="text-xs text-slate-500"> / {nextRankXP} XP</span>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full bg-[#0a0c13] h-3 rounded-full overflow-hidden p-0.5 border border-[#1e263d] my-3">
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 transition-all duration-700 shadow-[0_0_15px_rgba(168,85,247,0.7)]"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Milestone Markers */}
        <div className="grid grid-cols-3 text-center text-[11px] pt-1 border-t border-[#1e263d]/50 text-slate-400">
          <div className={`flex flex-col items-center ${level === 'Beginner' ? 'text-indigo-400 font-bold' : ''}`}>
            <span>Beginner</span>
            <span className="text-[10px] text-slate-500 font-mono">0 - 500 XP</span>
          </div>
          <div className={`flex flex-col items-center ${level === 'Pro' ? 'text-purple-400 font-bold' : ''}`}>
            <span>Pro</span>
            <span className="text-[10px] text-slate-500 font-mono">501 - 2,000 XP</span>
          </div>
          <div className={`flex flex-col items-center ${level === 'Master' ? 'text-pink-400 font-bold' : ''}`}>
            <span>Master</span>
            <span className="text-[10px] text-slate-500 font-mono">2,001+ XP</span>
          </div>
        </div>
      </div>

          {/* 4. Anti-Cheat Security Architecture Verification (Visible here on Desktop, bottom on Mobile) */}
          <div className="hidden lg:block rounded-2xl bg-[#0f1320] border border-[#1e263d] p-4 space-y-2.5">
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
        </div>

        {/* Right Column on Laptop (7 cols): Passbook & Offline Backup */}
        <div className="lg:col-span-7 space-y-5">
          {/* 2. Wallet Passbook (Bank-Style Immutable Audit History) */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-5 space-y-4 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <FileText className="w-4 h-4 text-purple-400" />
            <h3 className="text-sm font-extrabold text-white">Wallet Passbook</h3>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/10 text-purple-300 border border-purple-500/20">
              Immutable Ledger
            </span>
          </div>

          <button
            onClick={() => setIsPassbookOpen(true)}
            className="inline-flex items-center gap-1.5 py-1.5 px-3 rounded-xl bg-purple-600/20 hover:bg-purple-600/30 text-purple-300 border border-purple-500/30 text-xs font-bold transition active:scale-95"
          >
            <span>View Full Passbook</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <p className="text-xs text-slate-400">
          Every point earned or spent is cryptographically recorded in PostgreSQL ledger with running balance verification.
        </p>

        {ledger.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center border-t border-[#1e263d]">
            No transactions recorded yet in ledger.
          </p>
        ) : (
          <div className="divide-y divide-[#1e263d] border-t border-[#1e263d]">
            {ledger.slice(0, 6).map((entry) => {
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
                        {new Date(entry.created_at).toLocaleDateString()} • Balance: {entry.balance_after} pts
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

      {/* 2B. Verified Wins & Proof Diary */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-5 space-y-3 shadow-xl">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BookOpenCheck className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-white">Verified Proof Diary</h3>
          </div>
          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/20">
            {gamification.proof_diary.length} Entries
          </span>
        </div>

        <p className="text-xs text-slate-400">
          Your 10-second takeaways logged upon completing high-value Boss Quests.
        </p>

        {gamification.proof_diary.length === 0 ? (
          <p className="text-xs text-slate-500 py-3 text-center border-t border-[#1e263d]">
            Complete a 20+ pt quest with AI Proof Check-In to build your learning &amp; win log.
          </p>
        ) : (
          <div className="space-y-2 border-t border-[#1e263d] pt-3 max-h-60 overflow-y-auto pr-1">
            {gamification.proof_diary.slice(0, 8).map((item) => (
              <div
                key={item.id}
                className="p-3 rounded-xl bg-[#0a0d16] border border-[#1a2238] space-y-1"
              >
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-white truncate">{item.title}</span>
                  <span className="text-[10px] font-mono text-amber-300 shrink-0">
                    {item.date} • +{item.points}p
                  </span>
                </div>
                <p className="text-[11px] text-emerald-200/90 leading-relaxed">{item.note}</p>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Theme Studio */}
      <div className="rounded-2xl bg-[#0f1320] border border-[#1e263d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Palette className="w-4 h-4 text-indigo-400" />
            <h4 className="text-sm font-extrabold text-white">Theme Studio</h4>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/10 text-indigo-300 border border-indigo-500/20">
            Instant Switch
          </span>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Pick your visual atmosphere — includes high-contrast Orange & Black along with Cyber, Emerald, Crimson, and Arctic palettes.
        </p>

        <ThemeSelectorGrid />
      </div>

      {/* 3. Offline Data Backup & Anti-Cheat Notice */}
      <div className="rounded-2xl bg-[#0f1320] border border-[#1e263d] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <DatabaseIcon className="w-4 h-4 text-cyan-400" />
            <h4 className="text-sm font-extrabold text-white">Offline Data Backup</h4>
          </div>
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
            Export Only
          </span>
        </div>

        <p className="text-xs text-slate-400 leading-relaxed">
          Download a complete, timestamped JSON archive of your profile, tasks, ledger transactions, daily stats, and inventory vouchers.
        </p>

        {/* Anti-cheat disclaimer */}
        <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-2.5 text-xs text-amber-300/90">
          <Lock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <p>
            <strong className="text-amber-300 font-bold">Anti-Cheat Safety:</strong> Taskify does not provide client-side JSON import. Because balances, levels, and timers are secured inside atomic PostgreSQL functions, client-side re-import is intentionally disallowed to prevent local state tampering.
          </p>
        </div>

        <button
          onClick={handleExportData}
          disabled={isExporting}
          className="w-full py-2.5 px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs transition flex items-center justify-center gap-2 shadow-lg shadow-cyan-600/20 active:scale-95 disabled:opacity-50"
        >
          {isExporting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Generating JSON Backup...</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>Export Data (.json)</span>
            </>
          )}
        </button>
      </div>

      {/* 4. Anti-Cheat Security Architecture Verification (Mobile only — Desktop renders in left column) */}
      <div className="lg:hidden rounded-2xl bg-[#0f1320] border border-[#1e263d] p-4 space-y-2.5">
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

      {/* Sign Out Button (Mobile only — Desktop sidebar has Sign Out) */}
      <div className="lg:hidden pt-2">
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
      </div>

      {/* Full Passbook Modal */}
      <WalletPassbookModal
        isOpen={isPassbookOpen}
        onClose={() => setIsPassbookOpen(false)}
      />
    </div>
  )
}
