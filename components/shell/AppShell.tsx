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
  Plus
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

  // Persistent Tab Switcher State (Zero full-page reloads)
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

  // Refresh data from Supabase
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
        .order('scheduled_date', { ascending: true })
        .order('created_at', { ascending: false })
      if (tasksData) setTasks(tasksData)

      // Fetch Daily Stats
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

      // Fetch Active Session via server route for anti-cheat expiry check
      try {
        const sessionRes = await fetch('/api/sessions/active')
        if (sessionRes.ok) {
          const sessionJson = await sessionRes.json()
          setActiveSession(sessionJson.session || null)
        }
      } catch {
        // Fallback to direct select
        const { data: sessionData } = await supabase
          .from('active_sessions')
          .select('*')
          .eq('user_id', user.id)
          .eq('status', 'running')
          .limit(1)
        if (sessionData && sessionData.length > 0) {
          setActiveSession(sessionData[0])
        } else {
          setActiveSession(null)
        }
      }

      // Fetch Ledger
      const { data: ledgerData } = await supabase
        .from('wallet_ledger')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      if (ledgerData) setLedger(ledgerData)
    } catch (e) {
      console.warn('Refresh notice (using local/demo state):', e)
    }
  }, [supabase])

  useEffect(() => {
    refreshData()
  }, [refreshData])

  // Periodic active session check
  useEffect(() => {
    const timer = setInterval(() => {
      if (activeSession && activeSession.status === 'running') {
        refreshData()
      }
    }, 15000)
    return () => clearInterval(timer)
  }, [activeSession, refreshData])

  const todayStr = new Date().toISOString().split('T')[0]
  const todayStat = dailyStats.find((s) => s.stat_date === todayStr) || null

  // 1. Task Creation (POST /api/tasks with Daily Planning Bonus check)
  const handleTaskCreated = async (newTask: {
    title: string
    points: number
    scheduledDate: string
    startTime?: string
    endTime?: string
  }) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: newTask.title,
        points: newTask.points,
        scheduled_date: newTask.scheduledDate,
        start_time: newTask.startTime || null,
        end_time: newTask.endTime || null,
      }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to create task')
    }

    if (json.bonus_awarded) {
      alert(`🎉 Milestone Unlocked: +${json.bonus_points} Daily Planning Bonus points awarded for scheduling 5+ quests today!`)
    }

    await refreshData()
  }

  // 2. Task Completion (POST /api/tasks/[id]/complete)
  const handleTaskComplete = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to complete task')
    }

    await refreshData()
  }

  // 3. Task Deletion (DELETE /api/tasks/[id] with reversal)
  const handleTaskDelete = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'DELETE',
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to delete task')
    }

    await refreshData()
  }

  // 4. Reward Unlock (POST /api/rewards/unlock)
  const handleUnlockReward = async (minutes: number, mode: 'instant' | 'inventory') => {
    const res = await fetch('/api/rewards/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes, mode }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to unlock reward')
    }

    await refreshData()
  }

  // 5. Use Inventory Voucher (POST /api/inventory/[id]/use)
  const handleUseInventory = async (inventoryId: string) => {
    const res = await fetch(`/api/inventory/${inventoryId}/use`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to activate voucher')
    }

    await refreshData()
  }

  // 6. Top-Up Active Session (POST /api/sessions/top-up)
  const handleTopUpSession = async (sessionId: string, extraMinutes: number) => {
    const res = await fetch('/api/sessions/top-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, extraMinutes }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to top up session')
    }

    await refreshData()
  }

  // 7. Cancel Session with Smart Refund (POST /api/sessions/cancel)
  const handleCancelSession = async (sessionId: string) => {
    const res = await fetch('/api/sessions/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to cancel session')
    }

    await refreshData()
    return { refundPoints: json.refund_points }
  }

  // 8. Daily Bonus Manual Claim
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

  // 9. Sign Out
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
      {/* Top Header */}
      <header className="sticky top-0 z-40 bg-[#0c0f18]/90 backdrop-blur-md border-b border-[#1e263d] px-4 py-3">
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
                <span>Anti-Cheat Economy Engine</span>
              </div>
            </div>
          </div>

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

      {/* Main Content Area */}
      <main className="flex-1 w-full max-w-md mx-auto px-4 pt-4">
        {activeTab === 'home' && (
          <HomeView
            profile={profile}
            tasks={tasks}
            dailyStats={todayStat}
            onTaskComplete={handleTaskComplete}
            onTaskDelete={handleTaskDelete}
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
            onUnlockReward={handleUnlockReward}
            onUseInventory={handleUseInventory}
            onTopUpSession={handleTopUpSession}
            onCancelSession={handleCancelSession}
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
