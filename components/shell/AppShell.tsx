'use client'

import React, { useState, useEffect, useCallback } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import { Database } from '@/types/database.types'
import { TaskifyProvider, useTaskify, useTaskifyTimers } from '@/lib/taskify-context'
import { usePwaInstall } from '@/lib/use-pwa-install'
import { BottomNav, NavTab } from './BottomNav'
import { DesktopSidebar } from './DesktopSidebar'
import { HomeView } from '../views/HomeView'
import { ActiveTimerWidget } from '../timer/ActiveTimerWidget'
import { ActiveRestWidget } from '../timer/ActiveRestWidget'
import { ToastContainer } from '../notifications/ToastContainer'
import { Gamepad2, Coins, Plus, Calendar as CalendarIcon, WifiOff, Bell, BellOff, Coffee, Palette } from 'lucide-react'
import { TaskModal } from '../modals/TaskModal'
import { ThemePickerModal } from '../theme/ThemeSelector'

function ViewSkeleton() {
  return (
    <div className="space-y-4 py-2 animate-pulse">
      <div className="h-28 rounded-2xl bg-[#111522] border border-[#1e263d]" />
      <div className="h-44 rounded-2xl bg-[#111522] border border-[#1e263d]" />
    </div>
  )
}

const CalendarView = dynamic(
  () => import('../views/CalendarView').then((m) => m.CalendarView),
  { ssr: false, loading: () => <ViewSkeleton /> }
)
const StoreView = dynamic(
  () => import('../views/StoreView').then((m) => m.StoreView),
  { ssr: false, loading: () => <ViewSkeleton /> }
)
const AnalyticsView = dynamic(
  () => import('../views/AnalyticsView').then((m) => m.AnalyticsView),
  { ssr: false, loading: () => <ViewSkeleton /> }
)
const LockingAppsView = dynamic(
  () => import('../views/LockingAppsView').then((m) => m.LockingAppsView),
  { ssr: false, loading: () => <ViewSkeleton /> }
)
const ProfileView = dynamic(
  () => import('../views/ProfileView').then((m) => m.ProfileView),
  { ssr: false, loading: () => <ViewSkeleton /> }
)
const RestView = dynamic(
  () => import('../views/RestView').then((m) => m.RestView),
  { ssr: false, loading: () => <ViewSkeleton /> }
)

function RestHeaderButton({
  variant,
  isActive,
  onClick,
}: {
  variant: 'mobile' | 'desktop'
  isActive: boolean
  onClick: () => void
}) {
  const { restRemainingSeconds } = useTaskifyTimers()
  const isResting = restRemainingSeconds > 0

  if (variant === 'mobile') {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`p-1.5 rounded-xl border transition active:scale-95 ${
          isActive || isResting
            ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
            : 'bg-[#121624] border-[#1e263d] text-slate-300 hover:text-teal-300'
        }`}
        title="Rest & Recovery Lounge"
        aria-label="Open Rest and Recovery"
      >
        <Coffee className="w-4 h-4" />
      </button>
    )
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold transition active:scale-95 ${
        isActive || isResting
          ? 'bg-teal-500/15 border-teal-500/40 text-teal-300'
          : 'bg-[#121624] hover:bg-[#171d30] border-[#1e263d] text-slate-300 hover:text-teal-300'
      }`}
      title="Open Rest & Recovery Lounge (Shortcut: R)"
    >
      <Coffee className="w-3.5 h-3.5 text-teal-300" />
      <span>{isResting ? 'Resting' : 'Rest'}</span>
    </button>
  )
}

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

const TAB_META: Record<NavTab, { title: string; subtitle: string }> = {
  home: {
    title: "Today's Focus Command",
    subtitle: 'Complete quests, hit the 40-pt daily benchmark, and decompose goals with AI.',
  },
  calendar: {
    title: 'Future Calendar Planner',
    subtitle: 'Plan upcoming quests and manage local notification time blocks.',
  },
  store: {
    title: 'Reward Store & Inventory',
    subtitle: 'Unlock gaming passes with 50% bulk savings or activate saved vouchers.',
  },
  rest: {
    title: 'Rest & Recovery Lounge',
    subtitle: 'Guided recharge breaks, box breathing, and Streak Shield rest-day protection.',
  },
  analytics: {
    title: 'Productivity & Streak Analytics',
    subtitle: 'Track consecutive 40-pt days, monthly output, and rank progression.',
  },
  'locking-apps': {
    title: 'Locking Apps (Focus Guard)',
    subtitle: 'Automated app blocking synced with your daily quest quota & Reward Store.',
  },
  profile: {
    title: 'Player Dossier & Passbook',
    subtitle: 'Review immutable ledger transactions, rank milestones, and JSON backups.',
  },
}

function InnerAppShell() {
  const router = useRouter()
  const supabase = createClient()
  const {
    profile,
    inventory,
    tasks,
    dailyStats,
    todayStats,
    ledger,
    userEmail,
    localToday,
    liveStatus,
    notificationsEnabled,
    notificationPermission,
    toggleNotifications,
    leagueProgress,
    addToast,
  } = useTaskify()
  const { canPromptInstall, isInstalled, isIos, triggerInstall } = usePwaInstall()

  const [activeTab, setActiveTabState] = useState<NavTab>('home')
  const [visitedTabs, setVisitedTabs] = useState<NavTab[]>(['home'])
  const [isQuickCreateOpen, setIsQuickCreateOpen] = useState(false)
  const [isThemeModalOpen, setIsThemeModalOpen] = useState(false)
  const [isOnline, setIsOnline] = useState<boolean>(true)

  const setActiveTab = useCallback((tab: NavTab) => {
    setActiveTabState(tab)
    setVisitedTabs((prev) => (prev.includes(tab) ? prev : [...prev, tab]))
  }, [])

  useEffect(() => {
    if (typeof window === 'undefined') return
    let active = true
    void Promise.resolve().then(() => {
      if (active && typeof navigator.onLine === 'boolean') {
        setIsOnline(navigator.onLine)
      }
    })
    const goOnline = () => setIsOnline(true)
    const goOffline = () => setIsOnline(false)
    window.addEventListener('online', goOnline)
    window.addEventListener('offline', goOffline)
    return () => {
      active = false
      window.removeEventListener('online', goOnline)
      window.removeEventListener('offline', goOffline)
    }
  }, [])

  // Desktop keyboard shortcuts (1-7 tabs, N new quest, R rest lounge)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const target = e.target as HTMLElement | null
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return
      }

      const key = e.key.toLowerCase()
      if (key === 'n') {
        e.preventDefault()
        setIsQuickCreateOpen(true)
      } else if (key === 'r') {
        e.preventDefault()
        setActiveTab('rest')
      } else if (key === '1') setActiveTab('home')
      else if (key === '2') setActiveTab('calendar')
      else if (key === '3') setActiveTab('store')
      else if (key === '4') setActiveTab('rest')
      else if (key === '5') setActiveTab('analytics')
      else if (key === '6') setActiveTab('locking-apps')
      else if (key === '7') setActiveTab('profile')
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [setActiveTab])

  const handleInstallApp = async () => {
    const outcome = await triggerInstall()
    if (outcome === 'accepted') {
      addToast({
        title: 'Taskify Installed!',
        message: 'You can now launch Taskify directly from your Home Screen or App Drawer.',
        type: 'success',
      })
    } else if (outcome === 'ios') {
      addToast({
        title: 'Install on iPhone / iPad',
        message: 'Tap the Share button in Safari, then choose "Add to Home Screen".',
        type: 'info',
      })
    } else if (outcome === 'unavailable') {
      addToast({
        title: 'Install Taskify App',
        message: 'Open your browser menu (⋮) and select "Install app" or "Add to Home screen".',
        type: 'info',
      })
    }
  }

  const walletBalance = profile?.wallet_balance ?? 0
  const lifetimePoints = profile?.lifetime_points ?? 0
  const level = profile?.level ?? 'Beginner'
  const pointsEarnedToday = todayStats?.points_earned ?? 0
  const availableVoucherCount = inventory.filter((i) => i.status === 'available').length

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-[#090b10] text-slate-100 flex flex-col lg:flex-row selection:bg-indigo-500 selection:text-white relative">
      {/* LAPTOP / DESKTOP PERSISTENT SIDEBAR (lg+) */}
      <DesktopSidebar
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        inventoryCount={availableVoucherCount}
        walletBalance={walletBalance}
        level={level}
        leagueDisplayName={leagueProgress.displayName}
        difficultyLabel={leagueProgress.currentLeague.difficultyLabel}
        lifetimePoints={lifetimePoints}
        pointsEarnedToday={pointsEarnedToday}
        userEmail={userEmail}
        onNewQuest={() => setIsQuickCreateOpen(true)}
        onSignOut={handleSignOut}
        canInstallApp={canPromptInstall && !isInstalled}
        onInstallApp={handleInstallApp}
      />

      {/* MAIN CONTENT SHELL (Full width on mobile, offset by sidebar on laptop) */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-72">
        {/* UNIFIED STICKY TOP STACK (Zero overlap between Header and ActiveTimerWidget) */}
        <div className="sticky top-0 z-40">
          {/* MOBILE TOP BAR (< lg) */}
          <header className="lg:hidden bg-[#0c0f18]/95 backdrop-blur-md border-b border-[#1e263d] px-3 py-2.5 shadow-md">
            <div className="max-w-2xl mx-auto flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <div className="p-1.5 rounded-xl bg-gradient-to-tr from-indigo-600 to-purple-600 text-white shadow-md shadow-indigo-600/30 shrink-0">
                  <Gamepad2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-sm font-black tracking-tight text-white truncate">TASKIFY</span>
                    <span className="hidden sm:inline-block text-[10px] font-bold px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300 border border-indigo-500/30 font-mono shrink-0">
                      {leagueProgress.currentLeague.shortName}
                    </span>
                  </div>
                  <div className="flex items-center gap-1 text-[10px] font-medium truncate">
                    <span
                      className={`inline-block w-1.5 h-1.5 rounded-full shrink-0 ${
                        liveStatus === 'offline'
                          ? 'bg-red-400'
                          : liveStatus === 'syncing'
                          ? 'bg-amber-400 animate-ping'
                          : 'bg-emerald-400 animate-pulse'
                      }`}
                    />
                    <span className={liveStatus === 'offline' ? 'text-red-300' : 'text-emerald-400 truncate'}>
                      {liveStatus === 'offline' ? 'Offline' : liveStatus === 'syncing' ? 'Syncing...' : 'Live'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsThemeModalOpen(true)}
                  className="p-1.5 rounded-xl border bg-[#121624] border-[#1e263d] text-slate-300 hover:text-indigo-300 transition active:scale-95"
                  title="Switch App Theme"
                  aria-label="Open theme selector"
                >
                  <Palette className="w-4 h-4" />
                </button>

                <RestHeaderButton
                  variant="mobile"
                  isActive={activeTab === 'rest'}
                  onClick={() => setActiveTab('rest')}
                />

                <button
                  type="button"
                  onClick={() => void toggleNotifications()}
                  className={`p-1.5 rounded-xl border transition active:scale-95 ${
                    notificationsEnabled
                      ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
                      : notificationPermission === 'denied'
                      ? 'bg-red-950/40 border-red-500/30 text-red-300'
                      : 'bg-[#121624] border-[#1e263d] text-slate-300 hover:text-cyan-300'
                  }`}
                  title={
                    notificationsEnabled
                      ? 'Live Alerts Active (Tap to test)'
                      : notificationPermission === 'denied'
                      ? 'Alerts Blocked in Browser'
                      : 'Enable Live Mobile & Laptop Alerts'
                  }
                  aria-label="Toggle live notifications"
                >
                  {notificationsEnabled ? (
                    <Bell className="w-4 h-4 animate-pulse" />
                  ) : (
                    <BellOff className="w-4 h-4" />
                  )}
                </button>

                <button
                  onClick={() => setActiveTab('store')}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-[#121624] hover:bg-[#171d30] border border-[#1e263d] transition active:scale-95 group"
                  title="View Reward Store & Balance"
                >
                  <Coins className="w-3.5 h-3.5 text-amber-400 group-hover:rotate-12 transition-transform shrink-0" />
                  <span className="text-xs font-extrabold text-amber-300">{walletBalance}</span>
                  <span className="hidden sm:inline text-[10px] uppercase font-bold text-slate-500">pts</span>
                </button>

                <button
                  onClick={() => setIsQuickCreateOpen(true)}
                  className="p-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white transition active:scale-95 shadow-md shadow-indigo-600/25"
                  title="Add Quest"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          </header>

          {/* LAPTOP / DESKTOP TOP WORKSPACE HEADER (lg+) */}
          <header className="hidden lg:flex bg-[#0b0e17]/90 backdrop-blur-md border-b border-[#1e263d] px-8 py-4 items-center justify-between">
            <div>
              <h1 className="text-xl font-black tracking-tight text-white">
                {TAB_META[activeTab].title}
              </h1>
              <p className="text-xs text-slate-400 mt-0.5">{TAB_META[activeTab].subtitle}</p>
            </div>

            <div className="flex items-center gap-3">
              <div
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-[11px] font-bold ${
                  liveStatus === 'offline'
                    ? 'bg-red-950/40 border-red-500/30 text-red-300'
                    : liveStatus === 'syncing'
                    ? 'bg-amber-950/40 border-amber-500/30 text-amber-300'
                    : 'bg-emerald-950/30 border-emerald-500/30 text-emerald-300'
                }`}
                title="Real-time database & cross-tab synchronization active"
              >
                <span
                  className={`w-2 h-2 rounded-full ${
                    liveStatus === 'offline'
                      ? 'bg-red-400'
                      : liveStatus === 'syncing'
                      ? 'bg-amber-400 animate-ping'
                      : 'bg-emerald-400 animate-pulse'
                  }`}
                />
                <span>
                  {liveStatus === 'offline' ? 'Offline' : liveStatus === 'syncing' ? 'Syncing' : 'Live'}
                </span>
              </div>

              <button
                type="button"
                onClick={() => setIsThemeModalOpen(true)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border bg-[#121624] hover:bg-[#171d30] border-[#1e263d] text-[11px] font-bold text-slate-300 hover:text-indigo-300 transition active:scale-95"
                title="Switch App Color Theme"
              >
                <Palette className="w-3.5 h-3.5 text-indigo-400" />
                <span>Theme</span>
              </button>

              <RestHeaderButton
                variant="desktop"
                isActive={activeTab === 'rest'}
                onClick={() => setActiveTab('rest')}
              />

              <button
                type="button"
                onClick={() => void toggleNotifications()}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-[11px] font-bold whitespace-nowrap shrink-0 transition active:scale-95 ${
                  notificationsEnabled
                    ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/20'
                    : notificationPermission === 'denied'
                    ? 'bg-red-950/40 border-red-500/30 text-red-300'
                    : 'bg-[#121624] hover:bg-[#171d30] border-[#1e263d] text-slate-300 hover:text-cyan-300'
                }`}
                title={
                  notificationsEnabled
                    ? 'Live desktop & mobile notifications active (click to test)'
                    : 'Enable live quest & timer notifications'
                }
              >
                {notificationsEnabled ? (
                  <Bell className="w-3.5 h-3.5 text-cyan-300 animate-pulse" />
                ) : (
                  <BellOff className="w-3.5 h-3.5 text-slate-400" />
                )}
                <span>
                  {notificationsEnabled
                    ? 'Alerts On'
                    : notificationPermission === 'denied'
                    ? 'Alerts Blocked'
                    : 'Enable Alerts'}
                </span>
              </button>

              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#121624] border border-[#1e263d] text-xs text-slate-300 font-mono whitespace-nowrap shrink-0">
                <CalendarIcon className="w-3.5 h-3.5 text-cyan-400" />
                <span>{localToday}</span>
              </div>

              <button
                onClick={() => setActiveTab('store')}
                className="flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-[#121624] hover:bg-[#171d30] border border-[#1e263d] transition group whitespace-nowrap shrink-0"
                title="Open Reward Store"
              >
                <Coins className="w-4 h-4 text-amber-400 group-hover:rotate-12 transition-transform" />
                <span className="text-sm font-black text-amber-300">{walletBalance}</span>
                <span className="text-[11px] uppercase font-bold text-slate-500">pts</span>
              </button>

              <button
                onClick={() => setIsQuickCreateOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold transition shadow-md shadow-indigo-600/25 active:scale-95 whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>New Quest</span>
              </button>
            </div>
          </header>

          {/* Persistent Strict Anti-Cheat Active Timer HUD */}
          <ActiveTimerWidget />

          {/* Persistent Guided Rest Break HUD */}
          <ActiveRestWidget />

          {/* Offline Mode Notice Banner */}
          {!isOnline && (
            <div className="w-full bg-amber-950/90 border-b border-amber-500/40 px-4 py-1.5 text-center text-[11px] font-bold text-amber-200 flex items-center justify-center gap-2">
              <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Offline Mode — Reconnect to verify quests, points &amp; rewards.</span>
            </div>
          )}
        </div>

        {/* Main View Container (Lazy-loaded once visited; kept mounted so Focus timers & tab state persist) */}
        <main className="flex-1 w-full max-w-2xl lg:max-w-6xl mx-auto px-4 lg:px-8 pt-4 lg:py-6">
          <div className={activeTab === 'home' ? 'block' : 'hidden'}>
            <HomeView />
          </div>

          {visitedTabs.includes('calendar') && (
            <div className={activeTab === 'calendar' ? 'block' : 'hidden'}>
              <CalendarView />
            </div>
          )}

          {visitedTabs.includes('store') && (
            <div className={activeTab === 'store' ? 'block' : 'hidden'}>
              <StoreView />
            </div>
          )}

          {visitedTabs.includes('rest') && (
            <div className={activeTab === 'rest' ? 'block' : 'hidden'}>
              <RestView />
            </div>
          )}

          {visitedTabs.includes('analytics') && (
            <div className={activeTab === 'analytics' ? 'block' : 'hidden'}>
              <AnalyticsView
                profile={profile}
                dailyStats={dailyStats}
                tasks={tasks}
                inventory={inventory}
              />
            </div>
          )}

          {visitedTabs.includes('locking-apps') && (
            <div className={activeTab === 'locking-apps' ? 'block' : 'hidden'}>
              <LockingAppsView />
            </div>
          )}

          {visitedTabs.includes('profile') && (
            <div className={activeTab === 'profile' ? 'block' : 'hidden'}>
              <ProfileView
                profile={profile}
                userEmail={userEmail}
                ledger={ledger}
                onSignOut={handleSignOut}
              />
            </div>
          )}
        </main>
      </div>

      {/* MOBILE BOTTOM PILL NAVIGATION BAR (< lg) */}
      <BottomNav
        activeTab={activeTab}
        onTabChange={(tab) => setActiveTab(tab)}
        inventoryCount={availableVoucherCount}
        onNewQuest={() => setIsQuickCreateOpen(true)}
        showInstallOption={!isInstalled && (canPromptInstall || isIos)}
        onInstallApp={handleInstallApp}
      />

      {/* Global In-App Toast Container */}
      <ToastContainer />

      {/* Quick Quest Creator Modal */}
      <TaskModal
        isOpen={isQuickCreateOpen}
        onClose={() => setIsQuickCreateOpen(false)}
      />

      {/* Multi-Theme Picker Modal */}
      <ThemePickerModal
        isOpen={isThemeModalOpen}
        onClose={() => setIsThemeModalOpen(false)}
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
