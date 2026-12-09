'use client'

import React from 'react'
import {
  Home,
  Calendar,
  ShoppingBag,
  BarChart3,
  User,
  Lock,
  Gamepad2,
  ShieldCheck,
  Coins,
  Plus,
  LogOut,
  Zap,
  Trophy,
  Download,
  Coffee,
} from 'lucide-react'
import { NavTab } from './BottomNav'

interface DesktopSidebarProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  inventoryCount?: number
  walletBalance: number
  level: string
  leagueDisplayName?: string
  difficultyLabel?: string
  lifetimePoints: number
  pointsEarnedToday: number
  userEmail?: string
  onNewQuest: () => void
  onSignOut: () => Promise<void>
  canInstallApp?: boolean
  onInstallApp?: () => void
}

export function DesktopSidebar({
  activeTab,
  onTabChange,
  inventoryCount = 0,
  walletBalance,
  level,
  leagueDisplayName,
  difficultyLabel,
  lifetimePoints,
  pointsEarnedToday,
  userEmail,
  onNewQuest,
  onSignOut,
  canInstallApp = false,
  onInstallApp,
}: DesktopSidebarProps) {
  const navItems = [
    {
      id: 'home' as NavTab,
      label: "Today's Focus",
      sublabel: 'Quests & 40-pt Energy',
      icon: Home,
      activeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/40 shadow-[0_0_20px_rgba(99,102,241,0.12)]',
      iconActiveClass: 'text-indigo-400',
    },
    {
      id: 'calendar' as NavTab,
      label: 'Calendar Planner',
      sublabel: 'Schedule & Reminders',
      icon: Calendar,
      activeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.12)]',
      iconActiveClass: 'text-cyan-400',
    },
    {
      id: 'store' as NavTab,
      label: 'Reward Store',
      sublabel: 'Passes & Inventory',
      icon: ShoppingBag,
      badge: inventoryCount > 0 ? inventoryCount : undefined,
      activeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40 shadow-[0_0_20px_rgba(16,185,129,0.12)]',
      iconActiveClass: 'text-emerald-400',
    },
    {
      id: 'rest' as NavTab,
      label: 'Rest & Recovery',
      sublabel: 'Breaks & Streak Shield',
      icon: Coffee,
      activeClass: 'bg-teal-500/15 text-teal-300 border-teal-500/40 shadow-[0_0_20px_rgba(20,184,166,0.12)]',
      iconActiveClass: 'text-teal-400',
    },
    {
      id: 'analytics' as NavTab,
      label: 'Analytics & Streaks',
      sublabel: 'Monthly Quota Graph',
      icon: BarChart3,
      activeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40 shadow-[0_0_20px_rgba(245,158,11,0.12)]',
      iconActiveClass: 'text-amber-400',
    },
    {
      id: 'locking-apps' as NavTab,
      label: 'Locking Apps',
      sublabel: 'Focus App Blocker',
      icon: Lock,
      tag: 'Soon',
      activeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40 shadow-[0_0_20px_rgba(6,182,212,0.12)]',
      iconActiveClass: 'text-cyan-400',
    },
    {
      id: 'profile' as NavTab,
      label: 'Profile & Passbook',
      sublabel: 'Rank, Ledger & Backup',
      icon: User,
      activeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/40 shadow-[0_0_20px_rgba(168,85,247,0.12)]',
      iconActiveClass: 'text-purple-400',
    },
  ]

  const isTargetMet = pointsEarnedToday >= 40
  const quotaPct = Math.min(100, Math.round((pointsEarnedToday / 40) * 100))

  return (
    <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 bg-[#0b0e17] border-r border-[#1e263d] z-40 select-none">
      {/* Brand Header */}
      <div className="p-5 border-b border-[#1e263d]">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white shadow-lg shadow-indigo-600/30">
            <Gamepad2 className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-black tracking-tight text-white">TASKIFY</span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
                DESKTOP
              </span>
            </div>
            <div className="flex items-center gap-1 text-[11px] text-emerald-400 font-medium mt-0.5">
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Anti-Cheat Economy Active</span>
            </div>
          </div>
        </div>
      </div>

      {/* Live Player Economy Snapshot */}
      <div className="p-4 border-b border-[#1e263d] space-y-3 bg-[#0d111c]/60">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Trophy className="w-4 h-4 text-indigo-400 shrink-0" />
            <span className="text-xs font-extrabold text-white truncate">
              {leagueDisplayName || `${level} Rank`}
            </span>
          </div>
          <span className="text-[11px] font-mono text-indigo-300 font-semibold shrink-0">
            {lifetimePoints} XP
          </span>
        </div>
        {difficultyLabel && (
          <div className="flex items-center justify-between text-[10px]">
            <span className="text-slate-400">League Difficulty</span>
            <span className="font-bold px-2 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
              {difficultyLabel}
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => onTabChange('store')}
            className="p-2.5 rounded-xl bg-[#121624] hover:bg-[#171d30] border border-[#1e263d] text-left transition group"
          >
            <span className="text-[10px] text-slate-400 block">Wallet</span>
            <div className="flex items-center gap-1 text-sm font-black text-amber-300 mt-0.5">
              <Coins className="w-3.5 h-3.5 text-amber-400 group-hover:rotate-12 transition-transform" />
              <span>{walletBalance}</span>
              <span className="text-[10px] text-slate-500 font-semibold">pts</span>
            </div>
          </button>

          <button
            onClick={() => onTabChange('home')}
            className="p-2.5 rounded-xl bg-[#121624] hover:bg-[#171d30] border border-[#1e263d] text-left transition"
          >
            <span className="text-[10px] text-slate-400 block">Daily Quota</span>
            <div className="flex items-center gap-1 text-sm font-black mt-0.5">
              <Zap
                className={`w-3.5 h-3.5 ${
                  isTargetMet ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span className={isTargetMet ? 'text-emerald-400' : 'text-white'}>
                {pointsEarnedToday}
              </span>
              <span className="text-[10px] text-slate-500 font-semibold">/ 40</span>
            </div>
          </button>
        </div>

        <div className="w-full bg-[#07090f] h-1.5 rounded-full overflow-hidden border border-[#1e263d]">
          <div
            className={`h-full rounded-full progress-animated ${
              isTargetMet
                ? 'bg-gradient-to-r from-emerald-500 to-teal-300'
                : 'bg-gradient-to-r from-red-500 to-amber-400'
            }`}
            style={{ width: `${quotaPct}%` }}
          />
        </div>
      </div>

      {/* Vertical Navigation */}
      <nav className="flex-1 p-3 space-y-1.5 overflow-y-auto">
        <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Command Views
        </div>
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`w-full flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl border text-left transition-all ${
                isActive
                  ? item.activeClass
                  : 'border-transparent text-slate-400 hover:text-slate-100 hover:bg-[#121624]/80'
              }`}
            >
              <div className="flex items-center gap-3 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? item.iconActiveClass : 'text-slate-400'
                  }`}
                />
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{item.label}</div>
                  <div className="text-[10px] text-slate-500 truncate">{item.sublabel}</div>
                </div>
              </div>

              {item.badge !== undefined && (
                <span className="bg-emerald-500 text-[#090b10] text-[10px] font-black rounded-full min-w-5 h-5 px-1.5 flex items-center justify-center">
                  {item.badge}
                </span>
              )}
              {'tag' in item && item.tag && (
                <span className="text-[9px] font-black px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 uppercase tracking-wider">
                  {item.tag}
                </span>
              )}
            </button>
          )
        })}

        <div className="pt-3 px-1 space-y-2">
          <button
            onClick={onNewQuest}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-extrabold transition flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/25 active:scale-95"
          >
            <Plus className="w-4 h-4" />
            <span>Create New Quest</span>
          </button>

          {canInstallApp && onInstallApp && (
            <button
              onClick={onInstallApp}
              className="w-full py-2 px-4 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition flex items-center justify-center gap-2 active:scale-95"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Install Desktop App</span>
            </button>
          )}
        </div>
      </nav>

      {/* Player Footer */}
      <div className="p-4 border-t border-[#1e263d] bg-[#0a0d15]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 flex items-center justify-center text-white text-xs font-black shrink-0">
              {userEmail ? userEmail.slice(0, 2).toUpperCase() : 'TK'}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-200 truncate">
                {userEmail || 'Player'}
              </p>
              <p className="text-[10px] text-slate-500 font-mono">RLS Verified</p>
            </div>
          </div>

          <button
            onClick={onSignOut}
            className="p-2 rounded-xl text-slate-400 hover:text-red-400 hover:bg-red-950/40 border border-transparent hover:border-red-500/30 transition"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </aside>
  )
}
