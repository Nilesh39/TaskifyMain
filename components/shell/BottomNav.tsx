'use client'

import React, { useState, useEffect } from 'react'
import {
  Home,
  Calendar,
  ShoppingBag,
  BarChart3,
  User,
  Lock,
  MoreHorizontal,
  Plus,
  X,
  ChevronRight,
  Download,
  Coffee,
} from 'lucide-react'

export type NavTab =
  | 'home'
  | 'calendar'
  | 'store'
  | 'rest'
  | 'analytics'
  | 'locking-apps'
  | 'profile'

interface BottomNavProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  inventoryCount?: number
  onNewQuest?: () => void
  showInstallOption?: boolean
  onInstallApp?: () => void
}

export function BottomNav({
  activeTab,
  onTabChange,
  inventoryCount = 0,
  onNewQuest,
  showInstallOption = false,
  onInstallApp,
}: BottomNavProps) {
  const [isMoreOpen, setIsMoreOpen] = useState(false)
  const [isAndroid, setIsAndroid] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (active && typeof window !== 'undefined') {
        setIsAndroid(/\bandroid\b/i.test(window.navigator.userAgent))
      }
    })
    return () => {
      active = false
    }
  }, [])

  const primaryItems = [
    {
      id: 'home' as NavTab,
      label: 'Home',
      icon: Home,
    },
    {
      id: 'calendar' as NavTab,
      label: 'Calendar',
      icon: Calendar,
    },
    {
      id: 'store' as NavTab,
      label: 'Store',
      icon: ShoppingBag,
      badge: inventoryCount > 0 ? inventoryCount : undefined,
    },
  ]

  const isMoreTabActive =
    activeTab === 'rest' ||
    activeTab === 'analytics' ||
    activeTab === 'locking-apps' ||
    activeTab === 'profile'

  const handleSelectPrimary = (tab: NavTab) => {
    setIsMoreOpen(false)
    onTabChange(tab)
  }

  const handleSelectMoreItem = (tab: NavTab) => {
    setIsMoreOpen(false)
    onTabChange(tab)
  }

  return (
    <>
      {/* Backdrop to dismiss More sheet when tapping outside */}
      {isMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-black/50 backdrop-blur-[2px] animate-in fade-in duration-150"
          onClick={() => setIsMoreOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Floating Pill Mobile Bottom Navigation (< lg) */}
      <div className="lg:hidden fixed bottom-3 left-3 right-3 z-50 pointer-events-none pb-[env(safe-area-inset-bottom)]">
        <div className="max-w-md mx-auto relative pointer-events-auto">
          {/* Upward Popover Menu for "More" */}
          {isMoreOpen && (
            <div className="absolute bottom-[calc(100%+12px)] right-0 w-64 max-h-[calc(100dvh-150px)] overflow-y-auto rounded-2xl bg-[#111626]/95 backdrop-blur-xl border border-[#263152] shadow-[0_16px_40px_rgba(0,0,0,0.7)] p-2 space-y-1 animate-in slide-in-from-bottom-3 fade-in duration-150">
              <div className="px-3 py-1.5 flex items-center justify-between border-b border-[#1e263d] mb-1">
                <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
                  More Options
                </span>
                <button
                  type="button"
                  onClick={() => setIsMoreOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:text-white hover:bg-white/5 transition"
                  aria-label="Close more menu"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => handleSelectMoreItem('rest')}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                  activeTab === 'rest'
                    ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                    : 'text-slate-300 hover:bg-[#192036]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Coffee className="w-4 h-4 text-teal-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Rest &amp; Recovery</div>
                    <div className="text-[10px] text-slate-400">Break timer &amp; Streak Shield</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => handleSelectMoreItem('analytics')}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                  activeTab === 'analytics'
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'text-slate-300 hover:bg-[#192036]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <BarChart3 className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Analytics & Streaks</div>
                    <div className="text-[10px] text-slate-400">Monthly 40-pt chart</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => handleSelectMoreItem('locking-apps')}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                  activeTab === 'locking-apps'
                    ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                    : 'text-slate-300 hover:bg-[#192036]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Lock className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-bold">Locking Apps</span>
                      <span
                        className={`text-[9px] font-black px-1.5 py-0.2 rounded border uppercase ${
                          isAndroid
                            ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                            : 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30'
                        }`}
                      >
                        {isAndroid ? 'Android' : 'Soon'}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">Focus app blocker</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => handleSelectMoreItem('profile')}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left transition ${
                  activeTab === 'profile'
                    ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                    : 'text-slate-300 hover:bg-[#192036]'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <User className="w-4 h-4 text-purple-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Profile & Passbook</div>
                    <div className="text-[10px] text-slate-400">Rank, Ledger & Backup</div>
                  </div>
                </div>
                <ChevronRight className="w-3.5 h-3.5 text-slate-500" />
              </button>

              {showInstallOption && onInstallApp && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false)
                    onInstallApp()
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-left text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 transition"
                >
                  <div className="flex items-center gap-2.5">
                    <Download className="w-4 h-4 text-emerald-400 shrink-0" />
                    <div>
                      <div className="text-xs font-bold">Install Taskify App</div>
                      <div className="text-[10px] text-emerald-300/80">Add to Home Screen</div>
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-emerald-400" />
                </button>
              )}

              {onNewQuest && (
                <button
                  type="button"
                  onClick={() => {
                    setIsMoreOpen(false)
                    onNewQuest()
                  }}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2.5 mt-1 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white text-xs font-extrabold shadow-md shadow-indigo-600/25 active:scale-95 transition"
                >
                  <Plus className="w-4 h-4" />
                  <span>Add New Quest</span>
                </button>
              )}
            </div>
          )}

          {/* 4-Slot Pill Bar (Home, Calendar, Store, More) */}
          <nav
            aria-label="Mobile Navigation"
            className="grid grid-cols-4 items-center gap-1 p-1.5 rounded-full bg-[#0e1320]/95 backdrop-blur-xl border border-[#25304f] shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
          >
            {primaryItems.map((item) => {
              const Icon = item.icon
              const isActive = activeTab === item.id && !isMoreOpen

              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectPrimary(item.id)}
                  className={`relative flex flex-col items-center justify-center py-2 px-2 rounded-full transition-all duration-200 active:scale-95 ${
                    isActive
                      ? 'bg-gradient-to-r from-indigo-600/90 to-purple-600/90 text-white shadow-[0_4px_16px_rgba(99,102,241,0.45)]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <div className="relative">
                    <Icon className="w-4 h-4" />
                    {item.badge !== undefined && (
                      <span className="absolute -top-1.5 -right-2.5 bg-emerald-500 text-[#090b10] text-[9px] font-black rounded-full min-w-4 h-4 px-1 flex items-center justify-center border border-[#0e1320]">
                        {item.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[10px] font-bold mt-0.5 leading-none tracking-tight truncate max-w-full">
                    {item.label}
                  </span>
                </button>
              )
            })}

            {/* 4th Pill Item: More */}
            <button
              type="button"
              onClick={() => setIsMoreOpen((prev) => !prev)}
              aria-expanded={isMoreOpen}
              className={`relative flex flex-col items-center justify-center py-2 px-2 rounded-full transition-all duration-200 active:scale-95 ${
                isMoreOpen || isMoreTabActive
                  ? 'bg-gradient-to-r from-purple-600/90 to-indigo-600/90 text-white shadow-[0_4px_16px_rgba(168,85,247,0.4)]'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <div className="relative">
                <MoreHorizontal className="w-4 h-4" />
                {isMoreTabActive && !isMoreOpen && (
                  <span className="absolute -top-0.5 -right-1.5 w-2 h-2 rounded-full bg-amber-400 border border-[#0e1320]" />
                )}
              </div>
              <span className="text-[10px] font-bold mt-0.5 leading-none tracking-tight">
                {activeTab === 'rest'
                  ? 'Rest'
                  : activeTab === 'analytics'
                  ? 'Stats'
                  : activeTab === 'locking-apps'
                  ? 'Locking'
                  : activeTab === 'profile'
                  ? 'Profile'
                  : 'More'}
              </span>
            </button>
          </nav>
        </div>
      </div>
    </>
  )
}
