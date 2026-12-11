'use client'

import React, { useState } from 'react'
import { useTaskify } from '@/lib/taskify-context'
import {
  calculateLoanDebtQuote,
  isStoreFrozenByLoan,
  POINT_LOAN_TIERS,
  PointLoanPrincipal,
} from '@/lib/gamification-shared'
import { 
  ShoppingBag,
  Sparkles,
  Clock,
  Play,
  Coins,
  Ticket,
  Flame,
  ShieldCheck,
  Package,
  Bot,
  Landmark,
  Lock,
  AlertTriangle,
} from 'lucide-react'

export function StoreView() {
  const {
    profile,
    inventory,
    tasks,
    todayStats,
    localToday,
    activeSession,
    gamification,
    unlockReward,
    activateInventory,
    takePointLoan,
    repayPointLoan,
    addToast,
  } = useTaskify()

  const [selectedMinutes, setSelectedMinutes] = useState<number>(60)
  const [customInput, setCustomInput] = useState<string>('60')
  const [submittingMode, setSubmittingMode] = useState<'instant' | 'inventory' | null>(null)
  const [activatingId, setActivatingId] = useState<string | null>(null)
  const [loanBusy, setLoanBusy] = useState(false)

  const walletBalance = profile?.wallet_balance ?? 0
  const activeLoan = gamification.active_loan
  const storeFrozen = isStoreFrozenByLoan(activeLoan)

  // 1 pt = 1 min, 50% discount if minutes >= 60
  const calculateCost = (mins: number) => {
    return mins >= 60 ? Math.ceil(mins * 0.5) : mins
  }

  const cost = calculateCost(selectedMinutes)
  const canAfford = walletBalance >= cost
  const isBulkDiscount = selectedMinutes >= 60

  const presets = [15, 30, 60, 90]

  const handlePresetSelect = (mins: number) => {
    setSelectedMinutes(mins)
    setCustomInput(mins.toString())
  }

  const handleCustomChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value
    setCustomInput(val)
    const parsed = parseInt(val, 10)
    if (!isNaN(parsed) && parsed > 0) {
      setSelectedMinutes(Math.min(720, parsed)) // Max 12 hours
    }
  }

  const handleUnlock = async (mode: 'instant' | 'inventory') => {
    if (!canAfford || storeFrozen) return
    setSubmittingMode(mode)
    try {
      await unlockReward(selectedMinutes, mode)
    } catch (err: unknown) {
      addToast({
        title: 'Store Unlock Blocked',
        message: err instanceof Error ? err.message : 'Unable to unlock pass',
        type: 'warning',
      })
    } finally {
      setSubmittingMode(null)
    }
  }

  const handleTakeLoan = async (principal: PointLoanPrincipal) => {
    if (loanBusy) return
    setLoanBusy(true)
    try {
      await takePointLoan(principal)
    } catch (err: unknown) {
      addToast({
        title: 'Loan Request Rejected',
        message: err instanceof Error ? err.message : 'Unable to issue Point Loan',
        type: 'error',
      })
    } finally {
      setLoanBusy(false)
    }
  }

  const handleRepayLoan = async () => {
    if (loanBusy) return
    setLoanBusy(true)
    try {
      await repayPointLoan()
    } catch (err: unknown) {
      addToast({
        title: 'Debt Repayment Notice',
        message: err instanceof Error ? err.message : 'Unable to apply repayment',
        type: 'warning',
      })
    } finally {
      setLoanBusy(false)
    }
  }

  const handleUseVoucher = async (invId: string) => {
    setActivatingId(invId)
    try {
      await activateInventory(invId)
    } finally {
      setActivatingId(null)
    }
  }

  const availableVouchers = inventory.filter((i) => i.status === 'available')
  const usedVouchers = inventory.filter((i) => i.status === 'used')

  const pointsEarnedToday = todayStats?.points_earned ?? 0
  const activeTodayQuests = tasks.filter(
    (t) => t.scheduled_date === localToday && t.status === 'active'
  )
  const ptsNeededForBulk60 = Math.max(0, 30 - walletBalance)

  let advisorTitle = 'Optimal Pass Strategy'
  let advisorBody =
    'Your 40-pt daily benchmark is unlocked. Pick a 60m+ pass for 50% bulk savings or bank a voucher for tonight.'
  let recommendedPreset: number | null = 60

  if (walletBalance < 30 && ptsNeededForBulk60 <= 15 && activeTodayQuests.length > 0) {
    advisorTitle = 'Save for 50% Bulk Discount'
    advisorBody = `You are only ${ptsNeededForBulk60} pts away from 30 pts — enough for a 60-min pass (50% off) instead of 30 pts for 30m. Finish "${activeTodayQuests[0].title}" first!`
    recommendedPreset = 60
  } else if (pointsEarnedToday < 40 && activeTodayQuests.length > 0) {
    advisorTitle = 'Protect Your 40-Pt Streak First'
    advisorBody = `${40 - pointsEarnedToday} pts left for today's Energy Bar. Take a quick 15m recharge break or save to Inventory until your daily target is locked.`
    recommendedPreset = 15
  } else if (availableVouchers.length > 0 && !activeSession) {
    advisorTitle = 'Unused Voucher Ready'
    advisorBody = `You already have ${availableVouchers.length} saved voucher${
      availableVouchers.length > 1 ? 's' : ''
    } in Inventory—activate one below without spending more wallet points.`
    recommendedPreset = null
  }

  return (
    <div className="space-y-6 pb-28 lg:pb-6 animate-in fade-in duration-300">
      {/* Mobile Header Bar (< lg) */}
      <div className="lg:hidden flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <span>Reward Store & Pass Unlocker</span>
          </h2>
          <p className="text-xs text-slate-400">
            Exchange verified quest points for guilt-free gaming sessions.
          </p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111522] border border-[#1e263d]">
          <Coins className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-bold text-white">{walletBalance}</span>
          <span className="text-[10px] uppercase font-semibold text-slate-400">pts</span>
        </div>
      </div>

      {/* Desktop 2-Column Storefront / Mobile Stack */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left on Laptop: Reward Unlocker + Emergency Point Loan Card */}
        <div className="lg:col-span-6 space-y-5">
        <div className="rounded-2xl bg-gradient-to-br from-[#121624] to-[#181d30] border border-[#1e263d] p-5 lg:p-6 shadow-2xl relative overflow-hidden">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-amber-400" />
            <h3 className="text-sm font-black text-white uppercase tracking-wider">
              Select Time Duration
            </h3>
          </div>

          {isBulkDiscount && (
            <span className="text-[10px] font-black px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 flex items-center gap-1 animate-pulse">
              <Flame className="w-3 h-3 text-amber-400" />
              50% BULK DISCOUNT APPLIED
            </span>
          )}
        </div>

        {/* Quick Presets: 15m, 30m, 60m, 90m */}
        <div className="grid grid-cols-4 gap-2 mb-4">
          {presets.map((p) => {
            const isSelected = selectedMinutes === p
            const pCost = calculateCost(p)
            const hasDiscount = p >= 60

            return (
              <button
                type="button"
                key={p}
                onClick={() => handlePresetSelect(p)}
                className={`py-2.5 sm:py-3 px-1.5 sm:px-2 rounded-xl border flex flex-col items-center justify-center transition-all ${
                  isSelected
                    ? 'bg-gradient-to-b from-indigo-600 to-indigo-700 text-white border-indigo-400 shadow-lg shadow-indigo-600/30 ring-1 ring-indigo-300/60 sm:scale-105 z-10'
                    : 'bg-[#151928] hover:bg-[#1c2236] text-slate-300 border-[#232b45]'
                }`}
              >
                <span className="text-sm font-extrabold">{p}m</span>
                <span className="text-[11px] font-bold text-amber-300 mt-0.5">
                  {pCost} pts
                </span>
                {hasDiscount && (
                  <span className="text-[8px] font-black text-emerald-300 uppercase mt-0.5">
                    50% Off
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Custom Minute Input */}
        <div className="mb-5">
          <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1.5 flex items-center justify-between">
            <span>Custom Minutes</span>
            <span className="text-[10px] text-slate-500">Base Rate: 1 pt = 1 min</span>
          </label>
          <div className="relative">
            <Clock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="number"
              min={1}
              max={720}
              value={customInput}
              onChange={handleCustomChange}
              placeholder="Enter minutes (e.g. 45, 120)"
              className="w-full bg-[#0a0c13] border border-[#1e263d] focus:border-indigo-500 text-sm text-white rounded-xl pl-10 pr-3.5 py-2.5 outline-none font-bold"
            />
          </div>
        </div>

        {/* Live Cost Preview */}
        <div className="p-4 rounded-xl bg-[#0a0c13] border border-[#1e263d] mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-slate-400 text-xs block">Required Unlock Cost:</span>
            <div className="text-xl font-black text-amber-300 flex items-center gap-1.5">
              <Coins className="w-5 h-5 text-amber-400" />
              <span>{cost} Points</span>
              {isBulkDiscount && (
                <span className="text-xs line-through text-slate-500 font-normal ml-1">
                  {selectedMinutes} pts
                </span>
              )}
            </div>
            {isBulkDiscount && (
              <span className="text-[11px] text-emerald-400 font-bold block mt-0.5">
                Saved {selectedMinutes - cost} points with 50% bulk tier!
              </span>
            )}
          </div>

          <div className="text-right">
            <span className="text-slate-400 text-xs block">Your Balance:</span>
            <span className={`text-base font-extrabold ${canAfford ? 'text-white' : 'text-red-400'}`}>
              {walletBalance} pts
            </span>
            {!canAfford && (
              <span className="text-[10px] text-red-400 block font-semibold">
                Need {cost - walletBalance} more pts
              </span>
            )}
          </div>
        </div>

        {storeFrozen && activeLoan && (
          <div className="mb-3 p-3 rounded-xl bg-red-950/40 border border-red-500/40 flex items-start gap-2.5 text-xs text-red-200">
            <Lock className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <span className="font-black text-red-300 block">
                Reward Store Frozen — Repay {activeLoan.remaining_owed} pts Debt
              </span>
              <span className="text-[11px] text-red-200/80 block mt-0.5">
                Emergency credit was spent. Complete quests in Today&apos;s Focus to pay down debt automatically and unlock the Store.
              </span>
            </div>
          </div>
        )}

        {/* Two Actions: "Start Immediately" & "Save to Inventory" */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => handleUnlock('instant')}
            disabled={!canAfford || storeFrozen || submittingMode !== null}
            className={`py-3 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg ${
              canAfford && !storeFrozen
                ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 text-white shadow-indigo-600/30 active:scale-95'
                : 'bg-[#1a2135] text-slate-500 border border-[#232b45] cursor-not-allowed'
            }`}
          >
            {submittingMode === 'instant' ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : storeFrozen ? (
              <>
                <Lock className="w-4 h-4" />
                <span>Store Frozen (Debt)</span>
              </>
            ) : (
              <>
                <Play className="w-4 h-4 fill-current" />
                <span>Start Immediately</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => handleUnlock('inventory')}
            disabled={!canAfford || storeFrozen || submittingMode !== null}
            className={`py-3 px-4 rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-lg ${
              canAfford && !storeFrozen
                ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 text-white shadow-emerald-600/30 active:scale-95'
                : 'bg-[#1a2135] text-slate-500 border border-[#232b45] cursor-not-allowed'
            }`}
          >
            {submittingMode === 'inventory' ? (
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
            ) : storeFrozen ? (
              <>
                <Lock className="w-4 h-4" />
                <span>Store Frozen (Debt)</span>
              </>
            ) : (
              <>
                <Ticket className="w-4 h-4" />
                <span>Save to Inventory</span>
              </>
            )}
          </button>
        </div>
        </div>

        {/* Emergency Point Loan & Debt Recovery Card (1.5x Interest) */}
        <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-5 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 rounded-xl bg-amber-500/10 border border-amber-500/25 text-amber-400">
                <Landmark className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-extrabold text-white">
                  Emergency Point Loan
                </h3>
                <p className="text-[11px] text-slate-400">
                  Anti-impulse credit at <strong className="text-amber-300">1.5× debt interest</strong>
                </p>
              </div>
            </div>
            <span
              className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full border ${
                activeLoan && activeLoan.remaining_owed > 0
                  ? 'bg-red-500/15 text-red-300 border-red-500/35'
                  : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
              }`}
            >
              {activeLoan && activeLoan.remaining_owed > 0 ? 'Debt Active' : '1.5× Rate'}
            </span>
          </div>

          {activeLoan && activeLoan.remaining_owed > 0 ? (
            (() => {
              const paidSoFar = Math.max(0, activeLoan.total_owed - activeLoan.remaining_owed)
              const paidPct = Math.min(
                100,
                Math.round((paidSoFar / Math.max(1, activeLoan.total_owed)) * 100)
              )
              return (
                <div className="space-y-3">
                  <div className="p-3 rounded-xl bg-[#0a0c13] border border-red-500/30 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-400">Remaining Debt</span>
                      <span className="font-black font-mono text-red-300">
                        {activeLoan.remaining_owed} / {activeLoan.total_owed} pts
                      </span>
                    </div>
                    <div className="w-full bg-[#111522] h-2 rounded-full overflow-hidden border border-[#1e263d]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-red-500 via-amber-400 to-emerald-400 progress-animated"
                        style={{ width: `${Math.max(4, paidPct)}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                      <span>{activeLoan.unlocked_during_loan ? 'Store Frozen' : '1 Pass Allowance Ready'}</span>
                      <span className="text-amber-300">{paidPct}% Paid</span>
                    </div>
                  </div>

                  {walletBalance > 0 && (
                    <button
                      type="button"
                      disabled={loanBusy}
                      onClick={() => void handleRepayLoan()}
                      className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center justify-center gap-2 active:scale-95 disabled:opacity-50"
                    >
                      <span>
                        {loanBusy
                          ? 'Applying Payment...'
                          : `Pay ${Math.min(walletBalance, activeLoan.remaining_owed)} pts From Wallet`}
                      </span>
                    </button>
                  )}
                </div>
              )
            })()
          ) : (
            <div className="space-y-3">
              <div className="p-2.5 rounded-xl bg-amber-500/5 border border-amber-500/20 flex items-start gap-2 text-[11px] text-amber-200/90">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>
                  Borrow points for 1 urgent break pass now — Store freezes immediately afterward until your quests pay back 1.5× debt. Never adds League XP.
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {POINT_LOAN_TIERS.map((tier) => {
                  const quote = calculateLoanDebtQuote(tier)
                  return (
                    <button
                      key={tier}
                      type="button"
                      disabled={loanBusy}
                      onClick={() => void handleTakeLoan(tier)}
                      className="p-2.5 rounded-xl bg-[#0e121e] hover:bg-[#161c2e] border border-[#1e263d] hover:border-amber-500/50 text-center transition active:scale-95 disabled:opacity-50"
                    >
                      <span className="text-sm font-black text-amber-300 block">
                        +{quote.principal} pts
                      </span>
                      <span className="text-[10px] font-mono text-red-300/90 block mt-0.5">
                        {quote.totalOwed} debt
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Right on Laptop: Inventory & Anti-Cheat Protection */}
      <div className="lg:col-span-6 space-y-5">
        {/* Inventory Section: List Available Time Passes with "Use Now" */}
        <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Ticket className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-bold text-white tracking-tight">
              My Inventory Time Passes
            </h3>
          </div>
          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-mono font-bold">
            {availableVouchers.length} Ready
          </span>
        </div>

        {availableVouchers.length === 0 ? (
          <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-6 text-center">
            <Package className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-semibold text-slate-300">
              No available time vouchers in inventory.
            </p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Select a duration above and click &ldquo;Save to Inventory&rdquo; to bank passes for later use.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {availableVouchers.map((item) => {
              const isActivating = activatingId === item.id

              return (
                <div
                  key={item.id}
                  className="p-4 rounded-2xl bg-[#111522] border border-[#1e263d] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 shadow-md transition hover:border-emerald-500/40"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 shrink-0">
                      <Ticket className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="text-sm font-bold text-white">
                        {item.minutes} Minutes Gaming Voucher
                      </h4>
                      <p className="text-xs text-slate-400">
                        Paid: <strong className="text-amber-300">{item.points_paid} pts</strong> • Created {new Date(item.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => handleUseVoucher(item.id)}
                    disabled={isActivating || Boolean(activeSession && activeSession.status === 'running')}
                    className="py-1.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20 active:scale-95 disabled:opacity-50 shrink-0"
                  >
                    {isActivating ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Use Now</span>
                      </>
                    )}
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* Used Vouchers History */}
        {usedVouchers.length > 0 && (
          <div className="mt-4 pt-3 border-t border-[#1e263d]">
            <h4 className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              Recently Used Passes ({usedVouchers.length})
            </h4>
            <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
              {usedVouchers.slice(0, 5).map((v) => (
                <div
                  key={v.id}
                  className="p-2.5 rounded-xl bg-[#0e111a]/50 border border-[#1a2033] flex items-center justify-between text-xs text-slate-500"
                >
                  <span>{v.minutes} Min Pass</span>
                  <span className="text-[10px] uppercase font-bold px-1.5 py-0.5 rounded bg-slate-800 text-slate-400">
                    Concluded
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Anti-cheat & Smart Refund Info */}
      <div className="p-3.5 rounded-xl bg-[#0e121e] border border-[#1e263d] text-[11px] text-slate-400 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="text-slate-200 font-semibold">Strict Anti-Cheat Timer Protection:</span> Active passes run against the PostgreSQL database server time. Closing the browser or locking your phone will never pause or cheat the clock.
        </div>
      </div>

      {/* Smart Break & Pass Advisor */}
      <div className="p-4 rounded-2xl bg-gradient-to-br from-[#13172b] to-[#101522] border border-purple-500/30 shadow-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="p-2 rounded-xl bg-purple-500/15 border border-purple-500/30 text-purple-300 shrink-0 mt-0.5">
            <Bot className="w-4 h-4" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-extrabold text-white">{advisorTitle}</span>
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30 uppercase">
                AI Advisor
              </span>
            </div>
            <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">{advisorBody}</p>
          </div>
        </div>
        {recommendedPreset !== null && (
          <button
            type="button"
            onClick={() => handlePresetSelect(recommendedPreset)}
            className="px-3 py-1.5 rounded-xl bg-purple-600/80 hover:bg-purple-500 text-white text-[11px] font-bold shrink-0 transition active:scale-95"
          >
            Select {recommendedPreset}m
          </button>
        )}
      </div>
      </div>
      </div>
    </div>
  )
}
