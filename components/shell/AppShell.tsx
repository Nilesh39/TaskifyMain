'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Database } from '@/types/database.types'
import { TaskifyProvider, useTaskify } from '@/lib/taskify-context'
import { BottomNav, NavTab } from './BottomNav'
import { HomeView } from '../views/HomeView'
import { CalendarView } from '../views/CalendarView'
import { StoreView } from '../views/StoreView'
import { AnalyticsView } from '../views/AnalyticsView'
import { ProfileView } from '../views/ProfileView'
import { ActiveTimerWidget } from '../timer/ActiveTimerWidget'
import { ToastContainer } from '../notifications/ToastContainer'
import { Gamepad2, Coins, ShieldCheck, Plus } from 'lucide-react'
import { TaskModal } from '../modals/TaskModal'

type Profile = Database['public']['Tables']['profiles']['Row']
type Task = Database['public']['Tables']['tasks']['Row']
type DailyStat = Database['public']['Tables']['daily_stats']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']
type ActiveSession = Database['public']['Tables']['active_sessions']['Row']
type LedgerEntry = Database['public']['Tables']['wallet_ledger']['Row']

interface AppShellProps {
  initialProfile?: Profile | null
  initialTasks?: Task[]
  initialDailyStats?: DailyStat[]
  initialInventory?: InventoryItem[]
  initialActiveSession?: ActiveSession | null
  initialLedger?: LedgerEntry[]
  userEmail?: string
}

function InnerAppShell() {
  const router = useRouter()
  const supabase = createClient()
  const { profile, inventory, tasks, dailyStats, ledger, userEmail } = useTaskify()

  const [activeTab, setActiveTab] = useState<NavTab>('home')
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false)

  const walletBalance = profile?.wallet_balance ?? 0
  const level = profile?.level ?? 'Beginner'
  const availableVoucherCount = inventory.filter((i) => i.status === 'available').length

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white relative">
      {/* Persistent Gamer Top Header */}
      <header className="sticky top-0 z-40 bg-[#0c0f18]/95 backdrop-blur-md border-b border-[#1e263d] px-4 py-3 shadow-md">
        <div className="max-w-md mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/30">
              <Gamepad2 className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-base font-black tracking-tight text-white">TASKIFY</span>
                <span className="text-[10px] font-bold px-1.5 py-0.2 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono">
                  {level}
                </span>
              </div>
              <div className="flex items-center gap-1 text-[10px] text-emerald-400 font-medium">
                <ShieldCheck className="w-3 h-3" />
                <span>Anti-Cheat Economy Guarded</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('store')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121624] hover:bg-[#171d30] border border-[#1e263d] transition active:scale-95 group"
              title="View Reward Store & Balance"
            >
              <Coins className="w-4 h-4 text-amber-400 group-hover:rotate-12 transition-transform" />
              <span className="text-sm font-extrabold text-amber-300">{walletBalance}</span>
              <span className="text-[10px] uppercase font-bold text-slate-500">pts</span>
            </button>

            <button
              onClick={() => setIsQuickCreateOpen(true)}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition active:scale-95 shadow-md shadow-indigo-600/25"
              title="Add Quest"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Persistent Strict Anti-Cheat Active Timer HUD (Always visible when a session runs) */}
      <ActiveTimerWidget />

      {/* Main View Container (Switches views without full page reloads) */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 pt-4">
        {activeTab === 'home' && <HomeView />}

        {activeTab === 'calendar' && <CalendarView />}

        {activeTab === 'store' && <StoreView />}

        {activeTab === 'analytics' && (
          <AnalyticsView
            profile={profile}
            dailyStats={dailyStats}
            tasks={tasks}
            inventory={inventory}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={profile}
            userEmail={userEmail}
            ledger={ledger}
            onSignOut={handleSignOut}
          />
        )}
      </main>

      {/* Persistent Bottom Navigation Bar */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        inventoryCount={availableVoucherCount}
      />

      {/* Global In-App Toast Container */}
      <ToastContainer />

      {/* Quick Quest Creator Modal */}
      <TaskModal
        isOpen={isQuickCreateOpen}
        onClose={() => setIsQuickCreateOpen(false)}
      />
    </div>
  )
}

export function AppShell(props: AppShellProps) {
  return (
    <TaskifyProvider {...props}>
      <InnerAppShell />
    </TaskifyProvider>
  )
}
