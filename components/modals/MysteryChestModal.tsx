'use client'

import React from 'react'
import { MysteryChestReward } from '@/lib/gamification-shared'
import { Gift, Sparkles, X, Coins, Ticket, Shield } from 'lucide-react'

interface MysteryChestModalProps {
  reward: MysteryChestReward | null
  isOpen: boolean
  onClose: () => void
}

export function MysteryChestModal({ reward, isOpen, onClose }: MysteryChestModalProps) {
  if (!isOpen || !reward) return null

  const Icon =
    reward.reward_type === 'bonus_points'
      ? Coins
      : reward.reward_type === 'streak_shield'
      ? Shield
      : Ticket

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full max-w-sm bg-gradient-to-br from-[#16132b] via-[#111522] to-[#0e1b22] border border-amber-400/50 rounded-3xl p-6 text-center shadow-[0_0_50px_rgba(245,158,11,0.3)] relative">
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-white/10 transition"
          aria-label="Close reward chest"
        >
          <X className="w-4 h-4" />
        </button>

        <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-tr from-amber-500 to-purple-600 p-[2px] shadow-lg shadow-amber-500/30 mb-4">
          <div className="w-full h-full rounded-[14px] bg-[#0c0f1a] flex items-center justify-center">
            <Gift className="w-8 h-8 text-amber-300 animate-bounce" />
          </div>
        </div>

        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-500/35 text-[10px] font-black text-amber-300 uppercase tracking-wider mb-2">
          <Sparkles className="w-3 h-3" />
          <span>40/40 Daily Mystery Chest</span>
        </div>

        <h2 className="text-xl font-black text-white mt-1 flex items-center justify-center gap-2">
          <Icon className="w-5 h-5 text-emerald-400" />
          <span>{reward.label}</span>
        </h2>

        <p className="text-xs text-slate-300 mt-2 leading-relaxed">{reward.description}</p>

        <button
          type="button"
          onClick={onClose}
          className="mt-5 w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:brightness-110 text-[#090b10] text-xs font-black transition active:scale-95"
        >
          Awesome, Claimed!
        </button>
      </div>
    </div>
  )
}
