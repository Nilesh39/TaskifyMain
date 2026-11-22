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
  Ticket
} from 'lucide-react'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']
type ActiveSession = Database['public']['Tables']['active_sessions']['Row']

interface StoreViewProps {
  profile: Profile | null
  inventory: InventoryItem[]
  activeSession: ActiveSession | null
  onPurchaseReward: (minutes: number, cost: number) => Promise<void>
  onStartSession: (inventoryId: string) => Promise<void>
}

export function StoreView({
  profile,
  inventory,
  activeSession,
  onPurchaseReward,
  onStartSession,
}: StoreViewProps) {
  const [purchasingCost, setPurchasingCost] = useState<number | null>(null)
  const [activatingId, setActivatingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [remainingTime, setRemainingTime] = useState<string>('')

  const walletBalance = profile?.wallet_balance ?? 0

  const storeItems = [
    {
      minutes: 30,
      cost: 20,
      title: '30-Min Gaming Pass',
      badge: 'Quick Break',
      desc: 'Unlock 30 minutes of guilt-free gaming or social media.',
      color: 'from-blue-600 to-indigo-600',
    },
    {
      minutes: 60,
      cost: 40,
      title: '60-Min Focus & Play',
      badge: 'Most Popular',
      desc: 'Full 1 hour uninterrupted session pass unlocked by honest points.',
      color: 'from-indigo-600 to-purple-600',
      popular: true,
    },
    {
      minutes: 120,
      cost: 75,
      title: '120-Min Gamer Marathon',
      badge: 'Best Value (Save 5 pts)',
      desc: '2 hours of unrestricted high-productivity gaming celebration.',
      color: 'from-purple-600 to-pink-600',
    },
  ]

  // Active Session Countdown Timer
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') {
      setRemainingTime('')
      return
    }

    const interval = setInterval(() => {
      const now = new Date().getTime()
      const end = new Date(activeSession.ends_at).getTime()
      const diff = end - now

      if (diff <= 0) {
        setRemainingTime('Session Concluded')
        clearInterval(interval)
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
    }, 1000)

    return () => clearInterval(interval)
  }, [activeSession])

  const handlePurchase = async (minutes: number, cost: number) => {
    if (walletBalance < cost) {
      setErrorMsg(`Insufficient balance. You need ${cost} points, but have ${walletBalance}. Complete quests to earn points!`)
      setTimeout(() => setErrorMsg(null), 4000)
      return
    }

    setPurchasingCost(cost)
    setErrorMsg(null)
    setFeedback(null)

    try {
      await onPurchaseReward(minutes, cost)
      setFeedback(`Successfully purchased ${minutes}-min pass! Item stored in your inventory.`)
      setTimeout(() => setFeedback(null), 3500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Purchase failed'
      setErrorMsg(`Anti-Cheat rejection: ${msg}`)
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setPurchasingCost(null)
    }
  }

  const handleStart = async (invId: string) => {
    setActivatingId(invId)
    setErrorMsg(null)
    setFeedback(null)

    try {
      await onStartSession(invId)
      setFeedback('Session initiated! Timer running under PostgreSQL tamper-proof monitoring.')
      setTimeout(() => setFeedback(null), 3500)
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Activation failed'
      setErrorMsg(`Activation error: ${msg}`)
      setTimeout(() => setErrorMsg(null), 4000)
    } finally {
      setActivatingId(null)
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
            <span>Rewards & Inventory</span>
          </h2>
          <p className="text-xs text-slate-400">Trade verified quest points for guilt-free unlocks.</p>
        </div>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#111522] border border-[#1e263d]">
          <Coins className="w-4 h-4 text-amber-400" />
          <span className="text-sm font-bold text-white">{walletBalance}</span>
          <span className="text-[10px] uppercase font-semibold text-slate-400">pts</span>
        </div>
      </div>

      {/* Notifications */}
      {feedback && (
        <div className="p-3.5 rounded-xl bg-emerald-950/60 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Live Active Session HUD (if running) */}
      {activeSession && activeSession.status === 'running' && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-emerald-950/80 to-[#121624] border-2 border-emerald-500/50 p-5 shadow-2xl">
          <div className="absolute top-0 right-0 p-3">
            <span className="flex h-3 w-3 relative">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
              <span className="relative inline-flex rounded-full h-3 w-3 bg-emerald-500"></span>
            </span>
          </div>

          <div className="flex items-center gap-2 mb-2">
            <Gamepad2 className="w-5 h-5 text-emerald-400 animate-pulse" />
            <span className="text-xs font-extrabold tracking-wider text-emerald-400 uppercase">
              Active Session Live
            </span>
          </div>

          <div className="my-2">
            <div className="text-3xl font-black font-mono tracking-tight text-white">
              {remainingTime || 'Calculating...'}
            </div>
            <p className="text-xs text-slate-400 mt-1">
              {activeSession.total_minutes} min authorized gaming pass. Recorded in session audit logs.
            </p>
          </div>

          <div className="mt-3 pt-3 border-t border-emerald-500/20 flex items-center justify-between text-xs text-slate-400">
            <span>Started: {new Date(activeSession.started_at).toLocaleTimeString()}</span>
            <span>Ends: {new Date(activeSession.ends_at).toLocaleTimeString()}</span>
          </div>
        </div>
      )}

      {/* Store Packages Grid */}
      <div className="space-y-3">
        <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
          <span>Available Unlock Passes</span>
        </h3>

        <div className="grid grid-cols-1 gap-3">
          {storeItems.map((item) => {
            const canAfford = walletBalance >= item.cost
            const isBuying = purchasingCost === item.cost

            return (
              <div
                key={item.minutes}
                className={`rounded-2xl p-4 border transition-all ${
                  item.popular
                    ? 'bg-gradient-to-br from-[#121624] to-[#181e32] border-indigo-500/40 shadow-lg'
                    : 'bg-[#111522] border-[#1e263d]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h4 className="text-sm font-bold text-white">{item.title}</h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                        {item.badge}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">{item.desc}</p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-extrabold text-amber-400 flex items-center justify-end gap-1">
                      <Coins className="w-4 h-4" />
                      <span>{item.cost}</span>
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
                    onClick={() => handlePurchase(item.minutes, item.cost)}
                    disabled={!canAfford || isBuying}
                    className={`py-1.5 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                      canAfford
                        ? 'bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white shadow-md shadow-emerald-600/20 active:scale-95'
                        : 'bg-[#171d30] text-slate-500 border border-[#232b45] cursor-not-allowed'
                    }`}
                  >
                    {isBuying ? (
                      <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    ) : (
                      <>
                        <ShoppingBag className="w-3.5 h-3.5" />
                        <span>{canAfford ? 'Unlock Pass' : 'Need More Pts'}</span>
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
              Unlock a gaming pass above when you earn enough quest points.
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
                        onClick={() => handleStart(inv.id)}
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

      {/* Anti-cheat disclaimer */}
      <div className="p-3.5 rounded-xl bg-[#0e121e] border border-[#1e263d] text-[11px] text-slate-400 flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
        <span>
          <strong>Anti-Cheat Security:</strong> All unlocks run through Supabase Service Role atomic RPC. Direct client wallet manipulation is impossible.
        </span>
      </div>
    </div>
  )
}
