'use client'

import React, { useState, useEffect } from 'react'
import { 
  ShoppingBag, 
  Gamepad2, 
  Sparkles, 
  Clock, 
  CheckCircle2, 
  Play, 
  ShieldCheck, 
  AlertCircle,
  Coins,
  Ticket,
  PlusCircle,
  XCircle,
  Flame,
  ArrowRight
} from 'lucide-react'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']
type ActiveSession = Database['public']['Tables']['active_sessions']['Row']

interface StoreViewProps {
  profile: Profile | null
  inventory: InventoryItem[]
  activeSession: ActiveSession | null
  onUnlockReward: (minutes: number, mode: 'instant' | 'inventory') => Promise<void>
  onUseInventory: (inventoryId: string) => Promise<void>
  onTopUpSession: (sessionId: string, extraMinutes: number) => Promise<void>
  onCancelSession: (sessionId: string) => Promise<{ refundPoints?: number } | void>
}

export function StoreView({
  profile,
  inventory,
  activeSession,
  onUnlockReward,
  onUseInventory,
  onTopUpSession,
  onCancelSession,
}: StoreViewProps) {
  const [unlockMode, setUnlockMode] = useState<'instant' | 'inventory'>('instant')
  const [purchasingMins, setPurchasingMins] = useState<number | null>(null)
  const [activatingId, setActivatingId] = useState<string | null>(null)
  const [toppingUp, setToppingUp] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [remainingTime, setRemainingTime] = useState<string>('')
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0)

  const walletBalance = profile?.wallet_balance ?? 0

  // Pricing formula: 1 pt = 1 min, 50% bulk discount if minutes >= 60
  const calculateCost = (mins: number) => {
    return mins >= 60 ? Math.ceil(mins * 0.5) : mins
  }

  const packages = [
    {
      minutes: 30,
      cost: calculateCost(30),
      title: '30-Min Quick Session',
      badge: 'Standard',
      desc: 'Base rate 1 pt/min. Fast gaming or social relaxation break.',
    },
    {
      minutes: 60,
      cost: calculateCost(60), // 30 pts
      originalCost: 60,
      title: '60-Min Focus & Play',
      badge: '🔥 50% BULK DISCOUNT',
      desc: '1 Hour unlocked for only 30 pts! Massive 50% savings.',
      popular: true,
    },
    {
      minutes: 120,
      cost: calculateCost(120), // 60 pts
      originalCost: 120,
      title: '120-Min Gamer Marathon',
      badge: '🔥 50% BULK DISCOUNT',
      desc: '2 Hours unlocked for only 60 pts! Maximum reward value.',
    },
  ]

  // Active Session Live Timer
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') {
      setRemainingTime('')
      return
    }

    const updateTimer = () => {
      const now = new Date().getTime()
      const start = new Date(activeSession.started_at).getTime()
      const end = new Date(activeSession.ends_at).getTime()
      const diff = end - now
      const elapsed = Math.max(0, Math.floor((now - start) / 1000))
      setElapsedSeconds(elapsed)

      if (diff <= 0) {
        setRemainingTime('Session Concluded')
      } else {
        const mins = Math.floor((diff / (1000 * 60)) % 60)
        const secs = Math.floor((diff / 1000) % 60)
        const hours = Math.floor(diff / (1000 * 60 * 60))
        setRemainingTime(
          `${hours > 0 ? `${hours}h ` : ''}${mins.toString().padStart(2, '0')}m ${secs
            .toString()
            .padStart(2, '0')}s`
        )
      }
    }

    updateTimer()
    const interval = setInterval(updateTimer, 1000)
    return () => clearInterval(interval)
  }, [activeSession])

  const handleUnlock = async (minutes: number) => {
    const cost = calculateCost(minutes)
    if (walletBalance < cost) {
      setErrorMsg(`Insufficient balance! You need ${cost} pts, but have ${walletBalance} pts.`)
      setTimeout(() => setErrorMsg(null), 4000)
      return
    }

    if (unlockMode === 'instant' && activeSession && activeSession.status === 'running') {
      setErrorMsg('A session is already running. You can top-up the existing session or choose "Store in Inventory"!')
      setTimeout(() => setErrorMsg(null), 4500)
      return
    }

    setPurchasingMins(minutes)
    setErrorMsg(null)
    setFeedback(null)

    try {
      await onUnlockReward(minutes, unlockMode)
      setFeedback(
        unlockMode === 'instant'
          ? `🎉 Instant session for ${minutes} mins started! Deducted ${cost} pts (50% discount applied if >= 60m).`
          : `🎉 Voucher for ${minutes} mins saved to inventory! Deducted ${cost} pts.`
      )
      setTimeout(() => setFeedback(null), 4000)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unlock failed'
      setErrorMsg(`Anti-Cheat alert: ${msg}`)
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setPurchasingMins(null)
    }
  }

  const handleActivate = async (invId: string) => {
    setActivatingId(invId)
    setErrorMsg(null)
    setFeedback(null)

    try {
      await onUseInventory(invId)
      setFeedback('Voucher activated! Running timer started with server-side validation.')
      setTimeout(() => setFeedback(null), 3500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Activation failed'
      setErrorMsg(msg)
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setActivatingId(null)
    }
  }

  const handleTopUp = async (extraMins: number) => {
    if (!activeSession) return
    const cost = calculateCost(extraMins)
    if (walletBalance < cost) {
      setErrorMsg(`Insufficient balance for top-up. Need ${cost} pts, have ${walletBalance} pts.`)
      setTimeout(() => setErrorMsg(null), 4000)
      return
    }

    setToppingUp(true)
    setErrorMsg(null)
    setFeedback(null)

    try {
      await onTopUpSession(activeSession.id, extraMins)
      setFeedback(`Session extended by +${extraMins} mins! Cost: ${cost} pts.`)
      setTimeout(() => setFeedback(null), 3500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Top-up failed'
      setErrorMsg(msg)
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setToppingUp(false)
    }
  }

  const handleCancel = async () => {
    if (!activeSession) return
    if (!confirm('Are you sure you want to cancel this session? You will receive a smart refund for unused time.')) {
      return
    }

    setCancelling(true)
    setErrorMsg(null)
    setFeedback(null)

    try {
      const result = await onCancelSession(activeSession.id)
      const refunded = (result && 'refundPoints' in result) ? result.refundPoints : undefined
      setFeedback(
        refunded !== undefined
          ? `Session cancelled! Smart refund: ${refunded} points credited back to your wallet.`
          : 'Session cancelled! Smart refund credited back to your wallet.'
      )
      setTimeout(() => setFeedback(null), 4000)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Cancel failed'
      setErrorMsg(msg)
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setCancelling(false)
    }
  }

  const availableVouchers = inventory.filter((i) => i.status === 'available')

  return (
    <div className="space-y-6 pb-24 animate-in fade-in duration-300">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-extrabold text-white tracking-tight flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-emerald-400" />
            <span>Reward Economy & Sessions</span>
          </h2>
          <p className="text-xs text-slate-400">Unlock gaming time with 50% bulk discounts.</p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111522] border border-[#1e263d]">
          <Coins className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-bold text-white">{walletBalance}</span>
          <span className="text-[10px] uppercase font-semibold text-slate-400">pts</span>
        </div>
      </div>

      {/* Notifications */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2 shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2 shadow-lg">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Active Session HUD (with Top-Up & Smart Refund) */}
      {activeSession && activeSession.status === 'running' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-950/90 to-[#121624] border-2 border-emerald-500/50 p-5 shadow-2xl">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <span className="flex h-3 w-3 relative">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-black tracking-wider text-emerald-400 uppercase">
                ACTIVE GAMING SESSION
              </span>
            </div>

            <div className="text-[11px] font-mono text-slate-400">
              Elapsed: {elapsedSeconds}s {elapsedSeconds < 120 ? '(100% Grace Period)' : '(Pro-rata Refund)'}
            </div>
          </div>

          <div className="my-2">
            <div className="text-3xl font-black font-mono tracking-tight text-white drop-shadow-[0_0_12px_rgba(16,185,129,0.5)]">
              {remainingTime || 'Calculating...'}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Total {activeSession.total_minutes} mins unlocked • Paid {activeSession.points_paid} pts. Runs continuously in background.
            </p>
          </div>

          {/* Action buttons: Top-Up & Smart Cancel */}
          <div className="mt-4 pt-3 border-t border-emerald-500/20 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleTopUp(30)}
                disabled={toppingUp || walletBalance < calculateCost(30)}
                className="py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1 active:scale-95 disabled:opacity-50"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>+30m ({calculateCost(30)}p)</span>
              </button>

              <button
                onClick={() => handleTopUp(60)}
                disabled={toppingUp || walletBalance < calculateCost(60)}
                className="py-1.5 px-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition flex items-center gap-1 active:scale-95 disabled:opacity-50"
              >
                <Flame className="w-3.5 h-3.5 text-amber-400" />
                <span>+60m (30p 50% off)</span>
              </button>
            </div>

            <button
              onClick={handleCancel}
              disabled={cancelling}
              className="py-1.5 px-3 rounded-xl bg-red-950/50 hover:bg-red-900/60 border border-red-500/40 text-red-300 text-xs font-bold transition flex items-center gap-1 active:scale-95 disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{cancelling ? 'Refunding...' : 'Cancel & Refund'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Unlock Mode Switcher (Instant Play vs Save to Inventory) */}
      <div className="bg-[#111522] p-1.5 rounded-2xl border border-[#1e263d] flex items-center gap-1">
        <button
          onClick={() => setUnlockMode('instant')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            unlockMode === 'instant'
              ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 text-white shadow-md shadow-indigo-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Instant Start</span>
        </button>

        <button
          onClick={() => setUnlockMode('inventory')}
          className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
            unlockMode === 'inventory'
              ? 'bg-gradient-to-r from-emerald-600 to-teal-500 text-white shadow-md shadow-emerald-600/30'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Ticket className="w-3.5 h-3.5" />
          <span>Save to Inventory</span>
        </button>
      </div>

      {/* Package Options */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-amber-400" />
            <span>Gaming Time Packages</span>
          </h3>
          <span className="text-[11px] text-amber-400 font-semibold">
            50% OFF at 60m+
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3">
          {packages.map((item) => {
            const canAfford = walletBalance >= item.cost
            const isBuying = purchasingMins === item.minutes

            return (
              <div
                key={item.minutes}
                className={`rounded-2xl p-4 border transition-all ${
                  item.popular
                    ? 'bg-gradient-to-br from-[#121624] to-[#181e32] border-indigo-500/50 shadow-lg'
                    : 'bg-[#111522] border-[#1e263d]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-white">{item.title}</h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{item.desc}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-extrabold text-amber-400 flex items-center justify-end gap-1">
                      <Coins className="w-4 h-4" />
                      <span>{item.cost}</span>
                      {item.originalCost && (
                        <span className="text-xs line-through text-slate-500 font-normal ml-1">
                          {item.originalCost}
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-slate-500">POINTS</span>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between pt-3 border-t border-[#1e263d]">
                  <div className="flex items-center gap-1.5 text-xs text-slate-400">
                    <Clock className="w-3.5 h-3.5 text-slate-500" />
                    <span>{item.minutes} mins timer</span>
                  </div>

                  <button
                    onClick={() => handleUnlock(item.minutes)}
                    disabled={!canAfford || isBuying}
                    className={`py-1.5 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      canAfford
                        ? unlockMode === 'instant'
                          ? 'bg-gradient-to-r from-indigo-600 to-indigo-500 hover:from-indigo-500 hover:to-indigo-400 text-white shadow-md shadow-indigo-600/20 active:scale-95'
                          : 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-md shadow-emerald-600/20 active:scale-95'
                        : 'bg-[#171d30] text-slate-500 border border-[#232b45] cursor-not-allowed'
                    }`}
                  >
                    {isBuying ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <span>{canAfford ? (unlockMode === 'instant' ? 'Start Now' : 'Add to Inventory') : 'Need Points'}</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* User Inventory Section */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
            <Ticket className="w-3.5 h-3.5 text-emerald-400" />
            <span>My Inventory Vouchers</span>
          </h3>
          <span className="text-xs text-slate-400">
            {availableVouchers.length} ready to use
          </span>
        </div>

        {inventory.length === 0 ? (
          <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-6 text-center">
            <Ticket className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-xs text-slate-400">Your inventory is currently empty.</p>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Unlock a gaming pass with &quot;Save to Inventory&quot; to bank time for later.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {inventory.map((inv) => {
              const isAvailable = inv.status === 'available'
              const isActivating = activatingId === inv.id

              return (
                <div
                  key={inv.id}
                  className={`p-3.5 rounded-2xl border transition flex items-center justify-between gap-3 ${
                    isAvailable
                      ? 'bg-[#111522] border-[#1e263d]'
                      : 'bg-[#0e111a]/50 border-[#192033] opacity-50'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`p-2 rounded-xl ${
                        isAvailable
                          ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20'
                          : 'bg-slate-800 text-slate-500'
                      }`}
                    >
                      <Ticket className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="text-xs font-bold text-white">
                        {inv.minutes} Minutes Gaming Pass
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Paid: {inv.points_paid} pts • Created {new Date(inv.created_at).toLocaleDateString()}
                      </p>
                    </div>
                  </div>

                  <div>
                    {isAvailable ? (
                      <button
                        onClick={() => handleActivate(inv.id)}
                        disabled={isActivating || Boolean(activeSession && activeSession.status === 'running')}
                        className="py-1 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-1 active:scale-95 disabled:opacity-50"
                      >
                        {isActivating ? (
                          <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        ) : (
                          <>
                            <Play className="w-3 h-3 fill-current" />
                            <span>Activate</span>
                          </>
                        )}
                      </button>
                    ) : (
                      <span className="text-[10px] font-semibold uppercase px-2 py-0.5 rounded bg-slate-800 text-slate-400 border border-slate-700">
                        Used
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Anti-cheat & Smart Refund Info */}
      <div className="p-3.5 rounded-xl bg-[#0e121e] border border-[#1e263d] text-[11px] text-slate-400 flex items-start gap-2.5">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
        <div className="leading-relaxed">
          <span className="text-slate-200 font-semibold">Anti-Cheat Smart Refund Protection:</span> If you cancel within 2 minutes of starting, 100% of your points are refunded. After 2 minutes, points are refunded pro-rata for unused remaining minutes.
        </div>
      </div>
    </div>
  )
}
