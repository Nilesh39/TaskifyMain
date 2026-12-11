'use client'

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
  useRef,
  ReactNode,
} from 'react'
import { createClient } from '@/lib/supabase/client'
import { playChime, triggerHaptic } from '@/lib/sound'
import {
  getNotificationPermissionState,
  loadNotifiedKeysForDate,
  needsIosHomeScreenInstall,
  NotificationPermissionState,
  persistNotifiedKeyForDate,
  sendLiveNotification,
  syncPushSubscription,
} from '@/lib/notifications'
import { addDaysToDateString } from '@/lib/ai-scheduling'
import {
  ActiveRestSession,
  loadStoredRestSession,
  saveStoredRestSession,
} from '@/lib/rest-timer'
import {
  ActiveBossBet,
  ActivePointLoan,
  MysteryChestReward,
  PointLoanPrincipal,
  ProofDiaryEntry,
} from '@/lib/gamification-shared'
import {
  applyThemeToDocument,
  DEFAULT_THEME_ID,
  loadStoredTheme,
  TaskifyThemeId,
} from '@/lib/themes'
import { getLeagueProgress, LeagueProgressSnapshot } from '@/lib/leagues'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type Task = Database['public']['Tables']['tasks']['Row']
type DailyStat = Database['public']['Tables']['daily_stats']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']
type ActiveSession = Database['public']['Tables']['active_sessions']['Row']
type LedgerEntry = Database['public']['Tables']['wallet_ledger']['Row']

export interface Toast {
  id: string
  title: string
  message: string
  type: 'success' | 'warning' | 'error' | 'info'
}

export function getLocalTodayDateString(): string {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export interface RestState {
  streak_shields: number
  rest_days: string[]
  rest_sessions_count: number
  rest_minutes_total: number
  shield_cost: number
  free_weekly_available: boolean
  is_today_rest: boolean
}

export interface GamificationOverview {
  combo_count: number
  combo_multiplier: number
  active_bets: ActiveBossBet[]
  chest_ready: boolean
  last_chest_date: string | null
  last_chest_reward: MysteryChestReward | null
  proof_diary: ProofDiaryEntry[]
  active_loan: ActivePointLoan | null
}

interface TaskifyContextType {
  profile: Profile | null
  tasks: Task[]
  dailyStats: DailyStat[]
  todayStats: DailyStat | null
  inventory: InventoryItem[]
  activeSession: ActiveSession | null
  isSessionRunning: boolean
  ledger: LedgerEntry[]
  userEmail?: string
  toasts: Toast[]
  localToday: string
  dataVersion: number
  liveStatus: 'live' | 'syncing' | 'offline'
  notificationsEnabled: boolean
  notificationPermission: NotificationPermissionState
  needsIosInstallForAlerts: boolean
  toggleNotifications: () => Promise<boolean>
  sendTestNotification: () => Promise<boolean>
  addToast: (toast: Omit<Toast, 'id'>) => void
  removeToast: (id: string) => void
  refreshData: () => Promise<void>
  createTask: (data: {
    title: string
    points: number
    scheduled_date: string
    start_time?: string | null
    end_time?: string | null
  }) => Promise<void>
  completeTask: (taskId: string, proofNote?: string) => Promise<void>
  updateTask: (
    taskId: string,
    data: {
      title?: string
      points?: number
      scheduled_date?: string
      start_time?: string | null
      end_time?: string | null
      status?: 'active' | 'completed'
    }
  ) => Promise<void>
  deleteTask: (taskId: string) => Promise<void>
  unlockReward: (minutes: number, mode: 'instant' | 'inventory') => Promise<void>
  activateInventory: (inventoryId: string) => Promise<void>
  topUpSession: (sessionId: string, extraMinutes: number) => Promise<void>
  cancelSession: (sessionId: string) => Promise<{ refundPoints: number }>
  claimDailyBonus: () => Promise<void>
  restSession: ActiveRestSession | null
  restState: RestState
  startRestBreak: (minutes: number, label?: string) => void
  stopRestBreak: () => void
  buyStreakShield: () => Promise<void>
  activateRestDay: () => Promise<void>
  gamification: GamificationOverview
  refreshGamification: () => Promise<void>
  placeBossBet: (taskId: string, stakePoints: number) => Promise<void>
  openMysteryChest: () => Promise<MysteryChestReward>
  takePointLoan: (principal: PointLoanPrincipal) => Promise<void>
  repayPointLoan: () => Promise<void>
  leagueProgress: LeagueProgressSnapshot
  resetProgress: (mode: 'stats_only' | 'full_wipe') => Promise<void>
  themeId: TaskifyThemeId
  setTheme: (themeId: TaskifyThemeId) => void
}

const TaskifyContext = createContext<TaskifyContextType | undefined>(undefined)

interface TaskifyTimerContextType {
  remainingSeconds: number
  restRemainingSeconds: number
}

const TaskifyTimerContext = createContext<TaskifyTimerContextType | undefined>(undefined)

export function useTaskify() {
  const context = useContext(TaskifyContext)
  if (!context) {
    throw new Error('useTaskify must be used within a TaskifyProvider')
  }
  return context
}

export function useTaskifyTimers() {
  const context = useContext(TaskifyTimerContext)
  if (!context) {
    throw new Error('useTaskifyTimers must be used within a TaskifyProvider')
  }
  return context
}

interface TaskifyProviderProps {
  children: ReactNode
  initialProfile?: Profile | null
  initialTasks?: Task[]
  initialDailyStats?: DailyStat[]
  initialInventory?: InventoryItem[]
  initialActiveSession?: ActiveSession | null
  initialLedger?: LedgerEntry[]
  userEmail?: string
}

export function TaskifyProvider({
  children,
  initialProfile = null,
  initialTasks = [],
  initialDailyStats = [],
  initialInventory = [],
  initialActiveSession = null,
  initialLedger = [],
  userEmail,
}: TaskifyProviderProps) {
  const supabase = useMemo(() => createClient(), [])

  const [profile, setProfile] = useState<Profile | null>(initialProfile)
  const [tasks, setTasks] = useState<Task[]>(initialTasks)
  const [dailyStats, setDailyStats] = useState<DailyStat[]>(initialDailyStats)
  const [inventory, setInventory] = useState<InventoryItem[]>(initialInventory)
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(initialActiveSession)
  const [ledger, setLedger] = useState<LedgerEntry[]>(initialLedger)
  const [currentUserEmail, setCurrentUserEmail] = useState<string | undefined>(userEmail)

  // Timer state (initialized deterministically at 0 to prevent SSR hydration drift; synced immediately on mount)
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(false)
  const [notificationPermission, setNotificationPermission] =
    useState<NotificationPermissionState>('default')
  const [needsIosInstallForAlerts, setNeedsIosInstallForAlerts] = useState<boolean>(false)
  const [localToday, setLocalToday] = useState<string>(getLocalTodayDateString)
  const [dataVersion, setDataVersion] = useState<number>(0)
  const [liveStatus, setLiveStatus] = useState<'live' | 'syncing' | 'offline'>('live')
  const [restSession, setRestSession] = useState<ActiveRestSession | null>(null)
  const [restRemainingSeconds, setRestRemainingSeconds] = useState<number>(0)
  const [restState, setRestState] = useState<RestState>({
    streak_shields: 0,
    rest_days: [],
    rest_sessions_count: 0,
    rest_minutes_total: 0,
    shield_cost: 30,
    free_weekly_available: true,
    is_today_rest: false,
  })
  const [gamification, setGamification] = useState<GamificationOverview>({
    combo_count: 0,
    combo_multiplier: 1,
    active_bets: [],
    chest_ready: false,
    last_chest_date: null,
    last_chest_reward: null,
    proof_diary: [],
    active_loan: null,
  })
  const [themeId, setThemeId] = useState<TaskifyThemeId>(DEFAULT_THEME_ID)

  // Server time offset tracking & stable refs to avoid effect re-fetch loops
  const serverOffsetMsRef = useRef<number>(0)
  const notifiedTasksRef = useRef<Set<string>>(new Set())
  const notifiedTasksDateRef = useRef<string>('')
  const notifiedSessionKeysRef = useRef<Set<string>>(new Set())
  const activeSessionRef = useRef<ActiveSession | null>(initialActiveSession)
  const hasInitialSSRDataRef = useRef<boolean>(Boolean(initialProfile))
  const broadcastRef = useRef<BroadcastChannel | null>(null)
  const isRefreshingRef = useRef<boolean>(false)
  const isSyncingSessionRef = useRef<boolean>(false)
  const lastSyncAtRef = useRef<number>(0)
  const cachedUserIdRef = useRef<string | null>(
    initialProfile?.id && initialProfile.id !== 'unauthenticated' ? initialProfile.id : null
  )

  useEffect(() => {
    activeSessionRef.current = activeSession
  }, [activeSession])

  useEffect(() => {
    if (profile?.id && profile.id !== 'unauthenticated') {
      cachedUserIdRef.current = profile.id
    }
  }, [profile?.id])

  const notifyOtherTabs = useCallback(() => {
    try {
      broadcastRef.current?.postMessage({ type: 'sync', ts: Date.now() })
    } catch {
      // Ignore BroadcastChannel errors on older browsers
    }
  }, [])

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = Math.random().toString(36).substring(2, 9)
    const newToast: Toast = { ...toast, id }
    setToasts((prev) => [...prev, newToast])
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id))
    }, 4500)
  }, [])

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  // Sync session and server time (stable callback — uses refs so duplicate ticks never overlap)
  const syncActiveSession = useCallback(async () => {
    if (isSyncingSessionRef.current) return
    isSyncingSessionRef.current = true
    try {
      const res = await fetch('/api/sessions/active', { cache: 'no-store' })
      if (!res.ok) return
      const data = await res.json()

      if (data.session && data.session.status === 'running') {
        setActiveSession(data.session)
        const serverNow = new Date(data.server_now).getTime()
        const clientNow = Date.now()
        serverOffsetMsRef.current = serverNow - clientNow

        const endsAtMs = new Date(data.session.ends_at).getTime()
        const diffSecs = Math.max(0, Math.floor((endsAtMs - serverNow) / 1000))
        setRemainingSeconds(diffSecs)
      } else {
        if (activeSessionRef.current) {
          playChime('session-end')
          triggerHaptic([40, 60, 40])
          addToast({
            title: 'Session Concluded',
            message: 'Your gaming pass has ended. Complete quests to unlock more time!',
            type: 'info',
          })
          void sendLiveNotification('Gaming Pass Concluded | Taskify', {
            body: 'Your active pass has ended. Time to get back to focus!',
            tag: `session-ended-${activeSessionRef.current.id}`,
            requireInteraction: true,
          })
        }
        setActiveSession(null)
        setRemainingSeconds(0)
      }
    } catch (err) {
      console.warn('Session sync error:', err)
    } finally {
      isSyncingSessionRef.current = false
    }
  }, [addToast])

  // Full data refresh (parallelized for single round-trip latency; avoids redundant auth.getUser() HTTPS calls)
  const refreshData = useCallback(
    async (options?: { broadcast?: boolean; silent?: boolean }) => {
      if (isRefreshingRef.current) return
      isRefreshingRef.current = true
      if (!options?.silent) {
        setLiveStatus((prev) => (prev === 'offline' ? 'offline' : 'syncing'))
      }

      try {
        let uid = cachedUserIdRef.current
        if (!uid) {
          const {
            data: { user },
          } = await supabase.auth.getUser()
          if (!user) return
          uid = user.id
          cachedUserIdRef.current = uid
          setCurrentUserEmail(user.email)
        }

        const windowStart = addDaysToDateString(getLocalTodayDateString(), -45)
        const [profileRes, tasksRes, statsRes, invRes, ledgerRes] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).single(),
          supabase
            .from('tasks')
            .select('*')
            .eq('user_id', uid)
            .gte('scheduled_date', windowStart)
            .order('scheduled_date', { ascending: true })
            .order('created_at', { ascending: false }),
          supabase
            .from('daily_stats')
            .select('*')
            .eq('user_id', uid)
            .order('stat_date', { ascending: false })
            .limit(60),
          supabase
            .from('inventory')
            .select('*')
            .eq('user_id', uid)
            .order('created_at', { ascending: false }),
          supabase
            .from('wallet_ledger')
            .select('*')
            .eq('user_id', uid)
            .order('created_at', { ascending: false })
            .limit(25),
          syncActiveSession(),
        ])

        if (profileRes.data) setProfile(profileRes.data)
        if (tasksRes.data) setTasks(tasksRes.data)
        if (statsRes.data) setDailyStats(statsRes.data)
        if (invRes.data) setInventory(invRes.data)
        if (ledgerRes.data) setLedger(ledgerRes.data)

        lastSyncAtRef.current = Date.now()
        setDataVersion((v) => v + 1)
        setLiveStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'live')

        if (options?.broadcast) {
          notifyOtherTabs()
        }
      } catch (e) {
        console.warn('Background sync notice:', e)
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          setLiveStatus('offline')
        }
      } finally {
        isRefreshingRef.current = false
      }
    },
    [supabase, syncActiveSession, notifyOtherTabs]
  )

  const syncAndBroadcast = useCallback(async () => {
    await refreshData({ broadcast: true, silent: true })
  }, [refreshData])

  const refreshRestState = useCallback(async () => {
    try {
      const today = getLocalTodayDateString()
      const res = await fetch(`/api/rest?local_date=${today}`, { cache: 'no-store' })
      if (res.ok) {
        const json = (await res.json()) as Partial<RestState>
        setRestState((prev) => ({ ...prev, ...json }))
      }
    } catch {
      // Ignore background rest state sync error
    }
  }, [])

  const refreshGamification = useCallback(async () => {
    try {
      const now = new Date()
      const today = getLocalTodayDateString()
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(
        now.getMinutes()
      ).padStart(2, '0')}`
      const res = await fetch(
        `/api/gamification?local_date=${today}&current_time=${hhmm}`,
        { cache: 'no-store' }
      )
      if (res.ok) {
        const json = await res.json()
        setGamification({
          combo_count: Number(json.combo_count ?? 0),
          combo_multiplier: Number(json.combo_multiplier ?? 1),
          active_bets: Array.isArray(json.active_bets) ? json.active_bets : [],
          chest_ready: Boolean(json.chest_ready),
          last_chest_date: json.last_chest_date || null,
          last_chest_reward: json.last_chest_reward || null,
          proof_diary: Array.isArray(json.proof_diary) ? json.proof_diary : [],
          active_loan: json.active_loan || null,
        })
      }
    } catch {
      // Ignore background gamification sync error
    }
  }, [])

  const setTheme = useCallback((nextTheme: TaskifyThemeId) => {
    setThemeId(nextTheme)
    applyThemeToDocument(nextTheme)
  }, [])

  // Initial mount: SSR already loaded profile/tasks/stats/inventory/ledger;
  // only sync active timer if a session is running, or fetch if SSR didn't provide data.
  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      const storedTheme = loadStoredTheme()
      setThemeId(storedTheme)
      applyThemeToDocument(storedTheme)
      void refreshRestState()
      void refreshGamification()
      if (!hasInitialSSRDataRef.current) {
        void refreshData()
      } else if (activeSessionRef.current?.status === 'running') {
        const endsAtMs = new Date(activeSessionRef.current.ends_at).getTime()
        setRemainingSeconds(Math.max(0, Math.floor((endsAtMs - Date.now()) / 1000)))
        void syncActiveSession()
      }
    })
    return () => {
      active = false
    }
  }, [refreshData, syncActiveSession, refreshRestState, refreshGamification])

  // Midnight local date rollover check (auto-unlocks future quests at 12:00 AM without refresh)
  useEffect(() => {
    const checkDateInterval = setInterval(() => {
      const current = getLocalTodayDateString()
      setLocalToday((prev) => (prev !== current ? current : prev))
    }, 15000)
    return () => clearInterval(checkDateInterval)
  }, [])

  // Cross-tab BroadcastChannel + online/offline + visible-tab live heartbeat
  useEffect(() => {
    if (typeof window === 'undefined') return

    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel('taskify-live-sync')
      broadcastRef.current = channel
      channel.onmessage = () => {
        refreshData({ silent: true })
      }
    }

    const handleOnline = () => {
      setLiveStatus('live')
      refreshData({ silent: true })
    }
    const handleOffline = () => {
      setLiveStatus('offline')
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    const heartbeat = setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine) {
        refreshData({ silent: true })
      }
    }, 90000)

    return () => {
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
      clearInterval(heartbeat)
      broadcastRef.current?.close()
      broadcastRef.current = null
    }
  }, [refreshData])

  // Supabase Realtime WebSocket subscription across all user tables
  const userId = profile?.id && profile.id !== 'unauthenticated' ? profile.id : null
  useEffect(() => {
    if (!userId) return

    const channel = supabase
      .channel(`taskify-realtime-${userId}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'profiles', filter: `id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
            setProfile(payload.new as Profile)
            setDataVersion((v) => v + 1)
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'tasks', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const incoming = payload.new as Task
            setTasks((prev) =>
              prev.some((t) => t.id === incoming.id) ? prev : [incoming, ...prev]
            )
          } else if (payload.eventType === 'UPDATE') {
            const updated = payload.new as Task
            setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
          } else if (payload.eventType === 'DELETE') {
            const removed = payload.old as { id?: string }
            if (removed?.id) {
              setTasks((prev) => prev.filter((t) => t.id !== removed.id))
            }
          }
          setDataVersion((v) => v + 1)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'daily_stats', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
            const stat = payload.new as DailyStat
            setDailyStats((prev) => {
              const exists = prev.some((s) => s.stat_date === stat.stat_date)
              if (exists) {
                return prev.map((s) => (s.stat_date === stat.stat_date ? stat : s))
              }
              return [stat, ...prev]
            })
            setDataVersion((v) => v + 1)
          }
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'inventory', filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            const item = payload.new as InventoryItem
            setInventory((prev) =>
              prev.some((i) => i.id === item.id) ? prev : [item, ...prev]
            )
          } else if (payload.eventType === 'UPDATE') {
            const item = payload.new as InventoryItem
            setInventory((prev) => prev.map((i) => (i.id === item.id ? item : i)))
          } else if (payload.eventType === 'DELETE') {
            const oldItem = payload.old as { id?: string }
            if (oldItem?.id) {
              setInventory((prev) => prev.filter((i) => i.id !== oldItem.id))
            }
          }
          setDataVersion((v) => v + 1)
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'active_sessions', filter: `user_id=eq.${userId}` },
        () => {
          syncActiveSession()
          setDataVersion((v) => v + 1)
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'wallet_ledger', filter: `user_id=eq.${userId}` },
        (payload) => {
          const entry = payload.new as LedgerEntry
          setLedger((prev) =>
            prev.some((l) => l.id === entry.id) ? prev : [entry, ...prev].slice(0, 25)
          )
          setDataVersion((v) => v + 1)
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          setLiveStatus(typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'live')
        }
      })

    return () => {
      supabase.removeChannel(channel)
    }
  }, [supabase, userId, syncActiveSession])

  // Strict anti-cheat timer loop:
  // Derived strictly from ends_at - (Date.now() + serverOffsetMs)
  useEffect(() => {
    if (!activeSession || activeSession.status !== 'running') {
      return
    }

    const interval = setInterval(() => {
      const endsAtMs = new Date(activeSession.ends_at).getTime()
      const currentServerTime = Date.now() + serverOffsetMsRef.current
      const diffSecs = Math.max(0, Math.floor((endsAtMs - currentServerTime) / 1000))

      setRemainingSeconds(diffSecs)

      if (diffSecs === 300 || (diffSecs < 300 && diffSecs > 240)) {
        const warn5Key = `warn5_${activeSession.id}`
        if (!notifiedSessionKeysRef.current.has(warn5Key)) {
          notifiedSessionKeysRef.current.add(warn5Key)
          playChime('alert')
          addToast({
            title: '5 Minutes Remaining',
            message: 'Your active gaming pass wraps up in 5 minutes.',
            type: 'warning',
          })
          void sendLiveNotification('5 Minutes Left on Gaming Pass', {
            body: 'Wrap up soon or Top-Up in Taskify.',
            tag: warn5Key,
          })
        }
      } else if (diffSecs === 60 || (diffSecs < 60 && diffSecs > 15)) {
        const warn1Key = `warn1_${activeSession.id}`
        if (!notifiedSessionKeysRef.current.has(warn1Key)) {
          notifiedSessionKeysRef.current.add(warn1Key)
          playChime('alert')
          triggerHaptic([30, 40, 30])
          addToast({
            title: '1 Minute Remaining!',
            message: 'Your gaming pass ends in under 60 seconds.',
            type: 'warning',
          })
          void sendLiveNotification('1 Minute Left on Gaming Pass', {
            body: 'Your pass ends in 60 seconds. Get ready to lock back in!',
            tag: warn1Key,
          })
        }
      }

      if (diffSecs <= 0) {
        syncActiveSession()
      }
    }, 1000)

    return () => clearInterval(interval)
  }, [activeSession, syncActiveSession, addToast])

  // Rest & Recovery persisted countdown loop
  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      const stored = loadStoredRestSession()
      if (stored) {
        setRestSession(stored)
        setRestRemainingSeconds(Math.max(0, Math.floor((stored.endsAtMs - Date.now()) / 1000)))
      }
    })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!restSession) return

    const tick = () => {
      const secs = Math.max(0, Math.floor((restSession.endsAtMs - Date.now()) / 1000))
      setRestRemainingSeconds(secs)
      if (secs <= 0) {
        const completedMins = Math.max(1, Math.round(restSession.totalSeconds / 60))
        const label = restSession.label
        saveStoredRestSession(null)
        setRestSession(null)
        setRestRemainingSeconds(0)
        playChime('session-end')
        triggerHaptic([30, 50, 30])
        addToast({
          title: 'Rest Break Complete 🌿',
          message: `${label} (${completedMins}m) finished. Mind refreshed — ready to lock in!`,
          type: 'success',
        })
        void sendLiveNotification('Rest Complete — Ready to Focus!', {
          body: `Your ${completedMins}m ${label} finished. Jump back into your next quest!`,
          tag: `rest-done-${restSession.startedAtMs}`,
        })
        void fetch('/api/rest', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'log_break', minutes: completedMins }),
        }).then(() => refreshRestState())
      }
    }

    const timer = setInterval(tick, 1000)
    return () => clearInterval(timer)
  }, [restSession, addToast, refreshRestState])

  // Visibility and focus listeners to re-sync with server clock (throttled to prevent 3x request bursts)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        if (Date.now() - lastSyncAtRef.current >= 4000) {
          void refreshData({ silent: true })
        }
      }
    }

    const handleFocus = () => {
      if (Date.now() - lastSyncAtRef.current >= 4000 && !isRefreshingRef.current) {
        void syncActiveSession()
      }
    }

    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('focus', handleFocus)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      window.removeEventListener('focus', handleFocus)
    }
  }, [syncActiveSession, refreshData])

  // Web Notifications Permission & Service Worker Live Alert Sync (Laptop + Mobile)
  useEffect(() => {
    if (typeof window === 'undefined') return

    const syncPermissionState = () => {
      const perm = getNotificationPermissionState()
      setNotificationPermission(perm)
      setNotificationsEnabled(perm === 'granted')
      setNeedsIosInstallForAlerts(needsIosHomeScreenInstall())
      if (perm === 'granted') {
        void syncPushSubscription()
      }
    }

    syncPermissionState()

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {})
    }

    window.addEventListener('focus', syncPermissionState)
    return () => window.removeEventListener('focus', syncPermissionState)
  }, [])

  const sendTestNotification = useCallback(async (): Promise<boolean> => {
    if (getNotificationPermissionState() !== 'granted') {
      addToast({
        title: 'Enable Alerts First',
        message: 'Grant notification permission so Taskify can push live alerts to this device.',
        type: 'warning',
      })
      return false
    }

    playChime('alert')
    triggerHaptic([25, 40, 25])
    const delivered = await sendLiveNotification('Taskify Live Alerts Active! ⚡', {
      body: 'Laptop & mobile notifications are armed for quest start/end times and timers.',
      tag: 'taskify-test-alert',
      renotify: true,
    })

    if (delivered) {
      addToast({
        title: 'Live Alert Dispatched',
        message: 'Check your device notification tray to confirm delivery.',
        type: 'success',
      })
    } else {
      addToast({
        title: 'In-App Alerts Active',
        message: 'System notification blocked by OS focus mode; in-app chimes and toasts remain active.',
        type: 'info',
      })
    }
    return delivered
  }, [addToast])

  const toggleNotifications = async (): Promise<boolean> => {
    if (needsIosHomeScreenInstall()) {
      setNeedsIosInstallForAlerts(true)
      addToast({
        title: 'Install PWA on iPhone/iPad',
        message: 'Tap Share → "Add to Home Screen", then open Taskify from your Home Screen to enable mobile alerts.',
        type: 'warning',
      })
      return false
    }

    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported')
      addToast({
        title: 'Notifications Unsupported',
        message: 'This browser does not support Web Notifications. In-app audio & toasts are active.',
        type: 'warning',
      })
      return false
    }

    if (Notification.permission === 'granted') {
      setNotificationPermission('granted')
      setNotificationsEnabled(true)
      await sendTestNotification()
      return true
    }

    if (Notification.permission === 'denied') {
      setNotificationPermission('denied')
      setNotificationsEnabled(false)
      addToast({
        title: 'Notifications Blocked in Browser',
        message: 'Click the lock/settings icon in your browser address bar and allow Notifications for Taskify.',
        type: 'warning',
      })
      return false
    }

    try {
      const permission = await Notification.requestPermission()
      const granted = permission === 'granted'
      setNotificationPermission(permission)
      setNotificationsEnabled(granted)
      if (granted) {
        void syncPushSubscription()
        await sendLiveNotification('Taskify Alerts Armed! 🔔', {
          body: 'You will receive live reminders 5m before quests, at start/end times, and when passes finish.',
          tag: 'taskify-welcome-alert',
        })
        addToast({
          title: 'Live Notifications Enabled',
          message: 'Armed for quest heads-up, start/end blocks, and pass timers on this device.',
          type: 'success',
        })
      } else {
        addToast({
          title: 'Permission Not Granted',
          message: 'Notifications were declined. In-app chimes & toasts will be used while open.',
          type: 'warning',
        })
      }
      return granted
    } catch {
      return false
    }
  }

  // Schedule task reminders based on local start_time & end_time with 5-min heads-up + background wake catch-up
  useEffect(() => {
    const evaluateDueReminders = () => {
      const todayStr = getLocalTodayDateString()
      if (notifiedTasksDateRef.current !== todayStr) {
        notifiedTasksDateRef.current = todayStr
        notifiedTasksRef.current = loadNotifiedKeysForDate(todayStr)
      }

      const todayActiveTasks = tasks.filter(
        (t) => t.scheduled_date === todayStr && t.status === 'active'
      )
      if (todayActiveTasks.length === 0) return

      const now = new Date()
      const nowMinutes = now.getHours() * 60 + now.getMinutes()

      const parseMinutes = (timeStr: string): number | null => {
        const [h, m] = timeStr.slice(0, 5).split(':').map(Number)
        if (isNaN(h) || isNaN(m)) return null
        return h * 60 + m
      }

      const triggerReminder = (title: string, body: string, tag: string) => {
        playChime('alert')
        triggerHaptic([30, 50, 30])
        addToast({ title, message: body, type: 'info' })
        if (notificationsEnabled && getNotificationPermissionState() === 'granted') {
          void sendLiveNotification(title, { body, tag })
        }
      }

      todayActiveTasks.forEach((task) => {
        if (task.start_time) {
          const startTimeStr = task.start_time.slice(0, 5)
          const startMins = parseMinutes(startTimeStr)
          if (startMins !== null) {
            // 5-minute heads-up alert (between 5m and 1m before start)
            const preDiff = startMins - nowMinutes
            const preKey = `pre_${task.id}_${startTimeStr}`
            if (preDiff > 0 && preDiff <= 5 && !notifiedTasksRef.current.has(preKey)) {
              persistNotifiedKeyForDate(todayStr, preKey, notifiedTasksRef.current)
              triggerReminder(
                `Starting in ${preDiff}m: ${task.title}`,
                `Focus block begins at ${startTimeStr} (+${task.points} pts).`,
                preKey
              )
            }

            // Start time alert (with 5-min catch-up grace window for sleeping mobile/background tabs)
            const startDelay = nowMinutes - startMins
            const startKey = `start_${task.id}_${startTimeStr}`
            if (startDelay >= 0 && startDelay <= 5 && !notifiedTasksRef.current.has(startKey)) {
              persistNotifiedKeyForDate(todayStr, startKey, notifiedTasksRef.current)
              triggerReminder(
                `Quest Starting: ${task.title}`,
                `Scheduled for ${startTimeStr}. Lock in to earn +${task.points} pts!`,
                startKey
              )
            }
          }
        }

        if (task.end_time) {
          const endTimeStr = task.end_time.slice(0, 5)
          const endMins = parseMinutes(endTimeStr)
          if (endMins !== null) {
            const endDelay = nowMinutes - endMins
            const endKey = `end_${task.id}_${endTimeStr}`
            if (endDelay >= 0 && endDelay <= 5 && !notifiedTasksRef.current.has(endKey)) {
              persistNotifiedKeyForDate(todayStr, endKey, notifiedTasksRef.current)
              triggerReminder(
                `Quest Time Up: ${task.title}`,
                `Focus block ended at ${endTimeStr}. Mark complete to claim +${task.points} pts!`,
                endKey
              )
            }
          }
        }
      })
    }

    evaluateDueReminders()
    const checkInterval = setInterval(evaluateDueReminders, 10000)

    const onWake = () => {
      if (document.visibilityState === 'visible') {
        evaluateDueReminders()
      }
    }
    document.addEventListener('visibilitychange', onWake)
    window.addEventListener('focus', evaluateDueReminders)

    return () => {
      clearInterval(checkInterval)
      document.removeEventListener('visibilitychange', onWake)
      window.removeEventListener('focus', evaluateDueReminders)
    }
  }, [tasks, notificationsEnabled, addToast])

  // 1. Task Operations
  const createTask = async (data: {
    title: string
    points: number
    scheduled_date: string
    start_time?: string | null
    end_time?: string | null
  }) => {
    const res = await fetch('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...data,
        local_date: getLocalTodayDateString(),
      }),
    })

    const json = await res.json()
    if (!res.ok) {
      const detail = Array.isArray(json.details) && json.details[0]?.message
      throw new Error(detail || json.error || 'Failed to create task')
    }

    if (json.bonus_awarded) {
      addToast({
        title: '🎉 Daily Planning Bonus Awarded!',
        message: `+${json.bonus_points} pts credited for scheduling 5+ quests today!`,
        type: 'success',
      })
    } else {
      addToast({
        title: 'Quest Created',
        message: `"${data.title}" scheduled for ${data.scheduled_date}.`,
        type: 'success',
      })
    }

    await syncAndBroadcast()
  }

  const completeTask = async (taskId: string, proofNote?: string) => {
    const localToday = getLocalTodayDateString()
    const now = new Date()
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`
    // Optimistic UI update
    const targetTask = tasks.find((t) => t.id === taskId)
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId ? { ...t, status: 'completed', completed_at: new Date().toISOString() } : t
      )
    )

    if (targetTask && profile) {
      const debtAbsorbed = Math.min(
        targetTask.points,
        gamification.active_loan?.remaining_owed ?? 0
      )
      setProfile({
        ...profile,
        wallet_balance: profile.wallet_balance + Math.max(0, targetTask.points - debtAbsorbed),
        lifetime_points: profile.lifetime_points + targetTask.points,
      })

      setDailyStats((prev) => {
        const existing = prev.find((s) => s.stat_date === localToday)
        if (existing) {
          const nextPts = existing.points_earned + targetTask.points
          return prev.map((s) =>
            s.stat_date === localToday
              ? { ...s, points_earned: nextPts, target_met: nextPts >= 40 }
              : s
          )
        }
        return [
          {
            user_id: profile.id,
            stat_date: localToday,
            points_earned: targetTask.points,
            target_met: targetTask.points >= 40,
          },
          ...prev,
        ]
      })
    }

    try {
      const res = await fetch(`/api/tasks/${taskId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          stat_date: localToday,
          current_time: currentHHMM,
          proof_note: proofNote?.trim() || undefined,
        }),
      })

      const json = await res.json()
      if (!res.ok) {
        const detail = Array.isArray(json.details) && json.details[0]?.message
        throw new Error(detail || json.error || 'Failed to complete task')
      }

      const prevTodayPoints = dailyStats.find((s) => s.stat_date === localToday)?.points_earned ?? 0
      const crossedTarget = prevTodayPoints < 40 && Boolean(json.daily_target_met)
      const comboBonus = Number(json.combo_bonus_points ?? 0)
      const comboMult = Number(json.combo_multiplier ?? 1)
      const betWon = json.bet_outcome?.status === 'won' ? Number(json.bet_outcome.payout ?? 0) : 0
      const loanPaid = Number(json.loan_repayment?.paid ?? 0)
      const loanRemaining = Number(json.loan_repayment?.remaining_owed ?? 0)
      const loanCleared = Boolean(json.loan_repayment?.cleared)
      const extraParts: string[] = []
      if (comboBonus > 0) extraParts.push(`+${comboBonus} Combo (${comboMult}x)`)
      if (betWon > 0) extraParts.push(`+${betWon} Boss Bet WON!`)
      if (loanPaid > 0) {
        extraParts.push(
          loanCleared
            ? `Loan Paid -${loanPaid} (DEBT CLEARED!)`
            : `Auto-Paid -${loanPaid} Debt (${loanRemaining} left)`
        )
      }
      const extraSummary = extraParts.length > 0 ? ` (${extraParts.join(' • ')})` : ''

      if (crossedTarget) {
        triggerHaptic([35, 60, 35, 60, 80])
        playChime('milestone')
        addToast({
          title: 'Daily 40-Pt Quota & Mystery Chest Unlocked! 🎁',
          message: `+${json.points_awarded} pts verified${extraSummary}. Open your Daily Loot Chest!`,
          type: 'success',
        })
        void sendLiveNotification('Daily 40-Pt Quota Unlocked! ⚡', {
          body: `Energy bar is 100% SUCCESSFUL (+${json.points_awarded} pts)! Mystery Chest ready in Taskify.`,
          tag: `quota-unlocked-${localToday}`,
        })
      } else {
        triggerHaptic([20, 40, 20])
        addToast({
          title: betWon > 0 ? 'Quest & Boss Bet Won! 🔥' : 'Quest Completed! 🎉',
          message: `+${json.points_awarded} pts verified${extraSummary}.`,
          type: 'success',
        })
      }

      await Promise.all([syncAndBroadcast(), refreshGamification()])
    } catch (err: unknown) {
      await refreshData({ silent: true })
      const message = err instanceof Error ? err.message : 'Error completing quest'
      addToast({ title: 'Completion Failed', message, type: 'error' })
      throw err
    }
  }

  const updateTask = async (
    taskId: string,
    data: {
      title?: string
      points?: number
      scheduled_date?: string
      start_time?: string | null
      end_time?: string | null
      status?: 'active' | 'completed'
    }
  ) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to update task')
    }

    addToast({
      title: 'Quest Updated',
      message: 'Changes saved successfully.',
      type: 'success',
    })

    await syncAndBroadcast()
  }

  const deleteTask = async (taskId: string) => {
    const res = await fetch(`/api/tasks/${taskId}`, {
      method: 'DELETE',
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to delete task')
    }

    if (json.was_completed) {
      addToast({
        title: 'Quest Deleted & Points Reversed',
        message: `Reversed ${json.points_reversed} points from wallet and daily stats.`,
        type: 'warning',
      })
    } else {
      addToast({
        title: 'Quest Deleted',
        message: 'Quest removed from schedule.',
        type: 'info',
      })
    }

    await syncAndBroadcast()
  }

  // 2. Rewards & Session Operations
  const unlockReward = async (minutes: number, mode: 'instant' | 'inventory') => {
    const res = await fetch('/api/rewards/unlock', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ minutes, mode }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to unlock reward')
    }

    triggerHaptic(25)
    addToast({
      title: mode === 'instant' ? 'Session Started Live' : 'Voucher Saved to Inventory',
      message: `Unlocked ${minutes} mins session. Deducted ${json.points_paid} pts.`,
      type: 'success',
    })

    await Promise.all([syncAndBroadcast(), refreshGamification()])
  }

  const activateInventory = async (inventoryId: string) => {
    const res = await fetch(`/api/inventory/${inventoryId}/use`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to activate voucher')
    }

    triggerHaptic(25)
    addToast({
      title: 'Voucher Activated',
      message: `Running session started for ${json.total_minutes} mins!`,
      type: 'success',
    })

    await syncAndBroadcast()
  }

  const topUpSession = async (sessionId: string, extraMinutes: number) => {
    const res = await fetch('/api/sessions/top-up', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId, extraMinutes }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to top up session')
    }

    addToast({
      title: 'Session Extended',
      message: `Added +${extraMinutes} mins. New total: ${json.total_minutes} mins.`,
      type: 'success',
    })

    await syncAndBroadcast()
  }

  const cancelSession = async (sessionId: string) => {
    const res = await fetch('/api/sessions/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId }),
    })

    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to cancel session')
    }

    addToast({
      title: 'Session Cancelled',
      message: `Smart refund: ${json.refund_points} pts credited back to your wallet.`,
      type: 'warning',
    })

    await syncAndBroadcast()
    return { refundPoints: json.refund_points }
  }

  const claimDailyBonus = async () => {
    const res = await fetch('/api/daily-bonus', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ local_date: getLocalTodayDateString() }),
    })

    const json = await res.json()
    if (!res.ok) {
      const msg = json.error || 'Failed to claim daily bonus'
      addToast({ title: 'Bonus Claim Failed', message: msg, type: 'error' })
      throw new Error(msg)
    }

    addToast({
      title: 'Daily Bonus Claimed! 🎉',
      message: `+${json.points_awarded ?? 10} planning bonus points credited!`,
      type: 'success',
    })

    await syncAndBroadcast()
  }

  const startRestBreak = useCallback(
    (minutes: number, label = 'Guided Rest Break') => {
      const safeMins = Math.min(120, Math.max(1, Math.round(minutes)))
      const totalSeconds = safeMins * 60
      const startedAtMs = Date.now()
      const nextSession: ActiveRestSession = {
        startedAtMs,
        endsAtMs: startedAtMs + totalSeconds * 1000,
        totalSeconds,
        label,
      }
      saveStoredRestSession(nextSession)
      setRestSession(nextSession)
      setRestRemainingSeconds(totalSeconds)
      triggerHaptic([20, 30])
      addToast({
        title: `Rest Break Started (${safeMins}m)`,
        message: `${label} — step back, hydrate, and breathe.`,
        type: 'info',
      })
    },
    [addToast]
  )

  const stopRestBreak = useCallback(() => {
    saveStoredRestSession(null)
    setRestSession(null)
    setRestRemainingSeconds(0)
  }, [])

  const buyStreakShield = async () => {
    const res = await fetch('/api/rest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'buy_shield' }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Could not purchase Streak Shield')
    }
    triggerHaptic([25, 45, 25])
    addToast({
      title: 'Streak Shield Acquired 🛡️',
      message: `30 pts spent. You now hold ${json.streak_shields} Streak Shield(s).`,
      type: 'success',
    })
    await Promise.all([syncAndBroadcast(), refreshRestState()])
  }

  const activateRestDay = async () => {
    const today = getLocalTodayDateString()
    const res = await fetch('/api/rest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'activate_rest_day', local_date: today }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Could not activate Rest Day')
    }
    triggerHaptic([25, 45, 25])
    addToast({
      title: 'Recovery Rest Day Active 🌿',
      message: json.used_free_weekly
        ? 'Weekly free Rest Day applied! Your streak is protected today.'
        : 'Streak Shield consumed! Your streak is safely protected today.',
      type: 'success',
    })
    await Promise.all([syncAndBroadcast(), refreshRestState()])
  }

  const placeBossBet = async (taskId: string, stakePoints: number) => {
    const now = new Date()
    const currentHHMM = `${String(now.getHours()).padStart(2, '0')}:${String(
      now.getMinutes()
    ).padStart(2, '0')}`
    const res = await fetch('/api/gamification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'place_bet',
        task_id: taskId,
        stake_points: stakePoints,
        local_date: getLocalTodayDateString(),
        current_time: currentHHMM,
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to place Boss Bet')
    }
    triggerHaptic([25, 45, 25])
    addToast({
      title: 'Boss Bet Locked In! 🔥',
      message: `Staked ${stakePoints} pts — finish before ${json.bet.deadline_time} to win +${json.bet.payout_points} pts!`,
      type: 'warning',
    })
    await Promise.all([syncAndBroadcast(), refreshGamification()])
  }

  const openMysteryChest = async (): Promise<MysteryChestReward> => {
    const res = await fetch('/api/gamification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'open_chest',
        local_date: getLocalTodayDateString(),
      }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Could not open Mystery Chest')
    }
    playChime('milestone')
    triggerHaptic([35, 50, 35, 70])
    await Promise.all([syncAndBroadcast(), refreshRestState(), refreshGamification()])
    return json.reward as MysteryChestReward
  }

  const takePointLoan = async (principal: PointLoanPrincipal) => {
    const res = await fetch('/api/gamification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'take_loan', principal }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Could not approve Point Loan')
    }
    triggerHaptic([20, 40])
    addToast({
      title: 'Emergency Point Loan Issued 💳',
      message: `+${principal} pts added to wallet (${json.loan.total_owed} pts 1.5x debt to repay).`,
      type: 'warning',
    })
    await Promise.all([syncAndBroadcast(), refreshGamification()])
  }

  const repayPointLoan = async () => {
    const res = await fetch('/api/gamification', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'repay_loan' }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Could not repay Point Loan')
    }
    triggerHaptic([25, 45])
    if (json.cleared) {
      playChime('milestone')
    }
    addToast({
      title: json.cleared ? 'Loan Debt Cleared! Store Unlocked 🎉' : 'Debt Payment Applied',
      message: json.cleared
        ? `Paid -${json.paid} pts. Reward Store is open again!`
        : `Paid -${json.paid} pts • ${json.remaining_owed} pts debt remaining.`,
      type: json.cleared ? 'success' : 'info',
    })
    await Promise.all([syncAndBroadcast(), refreshGamification()])
  }

  const resetProgress = async (mode: 'stats_only' | 'full_wipe') => {
    const res = await fetch('/api/progress/reset', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, confirm: 'RESET' }),
    })
    const json = await res.json()
    if (!res.ok) {
      throw new Error(json.error || 'Failed to reset progress')
    }

    saveStoredRestSession(null)
    setRestSession(null)
    setRestRemainingSeconds(0)

    await Promise.all([syncAndBroadcast(), refreshRestState(), refreshGamification()])
    triggerHaptic([30, 40])
    addToast({
      title: 'Progress Reset Complete',
      message:
        mode === 'full_wipe'
          ? 'All quests, points, league tier, and stats restarted from 0.'
          : 'Points, league tier, ledger, and stats restarted from 0 (quests kept).',
      type: 'info',
    })
  }

  // Today's Stats (uses reactive localToday so midnight rollover updates live)
  const todayStats = dailyStats.find((s) => s.stat_date === localToday) || null
  const isSessionRunning = Boolean(activeSession && activeSession.status === 'running')
  const effectiveRemainingSeconds = isSessionRunning ? remainingSeconds : 0
  const leagueProgress = getLeagueProgress(profile?.lifetime_points ?? 0)

  const timerContextValue = useMemo(
    () => ({
      remainingSeconds: effectiveRemainingSeconds,
      restRemainingSeconds,
    }),
    [effectiveRemainingSeconds, restRemainingSeconds]
  )

  return (
    <TaskifyContext.Provider
      value={{
        profile,
        tasks,
        dailyStats,
        todayStats,
        inventory,
        activeSession,
        isSessionRunning,
        ledger,
        userEmail: currentUserEmail,
        toasts,
        localToday,
        dataVersion,
        liveStatus,
        notificationsEnabled,
        notificationPermission,
        needsIosInstallForAlerts,
        toggleNotifications,
        sendTestNotification,
        addToast,
        removeToast,
        refreshData,
        createTask,
        completeTask,
        updateTask,
        deleteTask,
        unlockReward,
        activateInventory,
        topUpSession,
        cancelSession,
        claimDailyBonus,
        restSession,
        restState,
        startRestBreak,
        stopRestBreak,
        buyStreakShield,
        activateRestDay,
        gamification,
        refreshGamification,
        placeBossBet,
        openMysteryChest,
        takePointLoan,
        repayPointLoan,
        leagueProgress,
        resetProgress,
        themeId,
        setTheme,
      }}
    >
      <TaskifyTimerContext.Provider value={timerContextValue}>
        {children}
      </TaskifyTimerContext.Provider>
    </TaskifyContext.Provider>
  )
}
