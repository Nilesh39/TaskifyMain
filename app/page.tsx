import { createClient } from '@/lib/supabase/server'
import { AppShell } from '@/components/shell/AppShell'
import { Database } from '@/types/database.types'

type Profile = Database['public']['Tables']['profiles']['Row']
type Task = Database['public']['Tables']['tasks']['Row']
type DailyStat = Database['public']['Tables']['daily_stats']['Row']
type InventoryItem = Database['public']['Tables']['inventory']['Row']
type ActiveSession = Database['public']['Tables']['active_sessions']['Row']
type LedgerEntry = Database['public']['Tables']['wallet_ledger']['Row']

export const dynamic = 'force-dynamic'

export default async function HomePage() {
  const supabase = await createClient()

  let user = null
  let profile: Profile | null = null
  let tasks: Task[] = []
  let dailyStats: DailyStat[] = []
  let inventory: InventoryItem[] = []
  let activeSession: ActiveSession | null = null
  let ledger: LedgerEntry[] = []

  try {
    const {
      data: { user: authUser },
    } = await supabase.auth.getUser()
    user = authUser

    if (user) {
      // 1. Fetch Profile
      const { data: profileData } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', user.id)
        .single()
      profile = profileData

      // 2. Fetch Tasks
      const { data: tasksData } = await supabase
        .from('tasks')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      tasks = tasksData || []

      // 3. Fetch Daily Stats
      const { data: statsData } = await supabase
        .from('daily_stats')
        .select('*')
        .eq('user_id', user.id)
        .order('stat_date', { ascending: false })
      dailyStats = statsData || []

      // 4. Fetch Inventory
      const { data: invData } = await supabase
        .from('inventory')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      inventory = invData || []

      // 5. Fetch Active Sessions
      const { data: sessionData } = await supabase
        .from('active_sessions')
        .select('*')
        .eq('user_id', user.id)
        .eq('status', 'running')
        .order('created_at', { ascending: false })
        .limit(1)
      activeSession = sessionData && sessionData.length > 0 ? sessionData[0] : null

      // 6. Fetch Wallet Ledger
      const { data: ledgerData } = await supabase
        .from('wallet_ledger')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false })
      ledger = ledgerData || []
    }
  } catch (err) {
    console.warn('Supabase fetch notice (using defaults if uninitialized):', err)
  }

  // If in local development or demo without populated tables, provide initial demo seed
  const todayStr = new Date().toISOString().split('T')[0]
  if (!profile) {
    profile = {
      id: user?.id || 'demo-player-001',
      wallet_balance: 65,
      lifetime_points: 145,
      level: 'Beginner',
      last_bonus_date: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  }

  if (tasks.length === 0) {
    tasks = [
      {
        id: 't-1',
        user_id: profile.id,
        title: 'Complete System Architecture Review',
        points: 20,
        scheduled_date: todayStr,
        start_time: '09:00:00',
        end_time: '10:30:00',
        status: 'completed',
        completed_at: new Date().toISOString(),
        created_at: new Date().toISOString(),
      },
      {
        id: 't-2',
        user_id: profile.id,
        title: 'Deep Work: Implement Anti-Cheat RLS Policies',
        points: 20,
        scheduled_date: todayStr,
        start_time: '11:00:00',
        end_time: '12:30:00',
        status: 'active',
        completed_at: null,
        created_at: new Date().toISOString(),
      },
      {
        id: 't-3',
        user_id: profile.id,
        title: 'Code Review & Security Audit Test Cases',
        points: 15,
        scheduled_date: todayStr,
        start_time: '14:00:00',
        end_time: '15:00:00',
        status: 'active',
        completed_at: null,
        created_at: new Date().toISOString(),
      },
    ]
  }

  if (dailyStats.length === 0) {
    dailyStats = [
      {
        user_id: profile.id,
        stat_date: todayStr,
        points_earned: 20,
        target_met: false,
      },
    ]
  }

  if (inventory.length === 0) {
    inventory = [
      {
        id: 'inv-1',
        user_id: profile.id,
        minutes: 30,
        points_paid: 20,
        status: 'available',
        created_at: new Date().toISOString(),
      },
    ]
  }

  if (ledger.length === 0) {
    ledger = [
      {
        id: 'led-1',
        user_id: profile.id,
        type: 'task_completion',
        amount: 20,
        balance_after: 65,
        note: 'Completed task: Complete System Architecture Review',
        created_at: new Date().toISOString(),
      },
    ]
  }

  return (
    <AppShell
      initialProfile={profile}
      initialTasks={tasks}
      initialDailyStats={dailyStats}
      initialInventory={inventory}
      initialActiveSession={activeSession}
      initialLedger={ledger}
      userEmail={user?.email || 'player@taskify.gg'}
    />
  )
}
