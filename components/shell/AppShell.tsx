'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Database } from '@/types/database.types'
import { BottomNav, NavTab } from './BottomNav'
import { HomeView } from '../views/HomeView'
import { CalendarView } from '../views/CalendarView'
import { StoreView } from '../views/StoreView'
import { AnalyticsView } from '../views/AnalyticsView'
import { ProfileView } from '../views/ProfileView'
import { CreateTaskModal } from '../modals/CreateTaskModal'
import { 
  Gamepad2, 
  Coins, 
  ShieldCheck, 
  Sparkles, 
  Plus, 
  User,
  Zap
} from 'lucide-react'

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

export function AppShell({
  initialProfile = null,
  initialTasks = [],
  initialDailyStats = [],
  initialInventory = [],
  initialActiveSession = null,
  initialLedger = [],
  userEmail,
}: AppShellProps) {
  const router = useRouter()
  const supabase = createClient()

  // Persistent Tab Switcher State (Zero page reloads)
  const [activeTab, setActiveTab] = useState<NavTab>('home')
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false)
  const [loading, setLoading] = useState(false)

  // Client Data States
  const [profile, setProfile] = useState<Profile | null>(initialProfile)
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [dailyStats, setDailyStats] = useState<DailyStat[]>(initialDailyStats)
  const [inventory, setInventory] = useState<InventoryItem[]>(initialInventory)
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(initialActiveSession)
  const [ledger, setLedger] = useState<LedgerEntry[]>(initialLedger)
  const [currentUserEmail, setCurrentUserEmail] = useState<string | undefined>(userEmail)

  // Fetch / Refresh data from Supabase
  const refreshData = useCallback(async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      setCurrentUserEmail(user.email)

      // Fetch Profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()
      if (profileData) setProfile(profileData)

      // Fetch Tasks
      const { data: tasksData } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (tasksData) setTasks(tasksData)

      // Fetch Daily Stats
      const todayStr = new Date().toISOString().split('T')[0]
      const { data: statsData } = await supabase
        .from('daily_stats')
        .select('*')
        .eq('user_id', user.id)
        .order('stat_date', { ascending: false })
      if (statsData) setDailyStats(statsData)

      // Fetch Inventory
      const { data: invData } = await supabase
        .from('inventory')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (invData) setInventory(invData)

      // Fetch Active Sessions
      const { data: sessionData } = await supabase
        .from('active_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'running')
        .order('created_at', { ascending: false })
        .limit(1)
      if (sessionData && sessionData.length > 0) {
        setActiveSession(sessionData[0])
      } else {
        setActiveSession(null)
      }

      // Fetch Ledger
      const { data: ledgerData } = await supabase
        .from('wallet_ledger')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (ledgerData) setLedger(ledgerData)
    } catch (e) {
      console.warn('Using client state or initial demo state:', e)
    }
  }, [supabase])

  useEffect(() => {
    refreshData()
  }, [refreshData])

  // Get current today stat
  const todayStr = new Date().toISOString().split('T')[0]
  const todayStat = dailyStats.find((s) => s.stat_date === todayStr) || null

  // 1. Task Completion (Secure Server-Side API)
  const handleTaskComplete = async (taskId: string) => {
    const res = await fetch('/api/tasks/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ taskId }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to complete task')
    }

    // Refresh data atomically
    await refreshData()
  }

  // 2. Claim Daily Bonus (Secure Server-Side API)
  const handleClaimBonus = async () => {
    const res = await fetch('/api/daily-bonus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to claim daily bonus')
    }

    await refreshData()
  }

  // 3. Purchase Reward (Secure Server-Side API)
  const handlePurchaseReward = async (minutes: number, cost: number) => {
    const res = await fetch('/api/rewards/purchase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes, cost }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to purchase reward')
    }

    await refreshData()
  }

  // 4. Start Session (Secure Server-Side API)
  const handleStartSession = async (inventoryId: string) => {
    const res = await fetch('/api/sessions/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ inventoryId }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to start session')
    }

    await refreshData()
  }

  // 5. Create New Quest
  const handleTaskCreated = async (newTask: {
    title: string
    points: number
    scheduledDate: string
    startTime?: string
    endTime?: string
  }) => {
    const res = await fetch('/api/tasks/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTask),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to create task')
    }

    await refreshData()
  }

  // 6. Sign Out
  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  const walletBalance = profile?.wallet_balance ?? 0
  const level = profile?.level ?? 'Beginner'
  const availableVoucherCount = inventory.filter((i) => i.status === 'available').length

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 flex flex-col justify-between selection:bg-indigo-500 selection:text-white">
      {/* Persistent Top Gamer Header */}
      <header className="sticky top-0 z-40 bg-[#0c0f18]/90 backdrop-blur-md border-b border-[#1e263d] px-4 py-3">
        <div className="max-w-md mx-auto flex items-center justify-between">
          {/* Brand Logo & Rank */}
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
                <span>Anti-Cheat RLS Guarded</span>
              </div>
            </div>
          </div>

          {/* Quick Wallet Points Pill */}
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('store')}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121624] hover:bg-[#171d30] border border-[#1e263d] transition active:scale-95 group"
            >
              <Coins className="w-4 h-4 text-amber-400 group-hover:rotate-12 transition-transform" />
              <span className="text-sm font-extrabold text-amber-300">{walletBalance}</span>
              <span className="text-[10px] uppercase font-bold text-slate-500">pts</span>
            </button>

            <button
              onClick={() => setIsCreateModalOpen(true)}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition active:scale-95 shadow-md shadow-indigo-600/25"
              title="Quick Add Quest"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main View Container (Switches views without full page reloads) */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 pt-4">
        {activeTab === 'home' && (
          <HomeView
            profile={profile}
            tasks={tasks}
            dailyStats={todayStat}
            onTaskComplete={handleTaskComplete}
            onClaimBonus={handleClaimBonus}
            onOpenCreateTask={() => setIsCreateModalOpen(true)}
            loading={loading}
          />
        )}

        {activeTab === 'calendar' && (
          <CalendarView
            tasks={tasks}
            onOpenCreateTask={() => setIsCreateModalOpen(true)}
            onTaskComplete={handleTaskComplete}
          />
        )}

        {activeTab === 'store' && (
          <StoreView
            profile={profile}
            inventory={inventory}
            activeSession={activeSession}
            onPurchaseReward={handlePurchaseReward}
            onStartSession={handleStartSession}
          />
        )}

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
            userEmail={currentUserEmail}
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

      {/* Create Task Modal */}
      <CreateTaskModal
        isOpen={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        onTaskCreated={handleTaskCreated}
      />
    </div>
  )
}
