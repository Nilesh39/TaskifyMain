import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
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
      const windowDate = new Date()
      windowDate.setDate(windowDate.getDate() - 45)
      const windowStartStr = windowDate.toISOString().split('T')[0]

      // Execute all initial dashboard queries in parallel (1 round-trip instead of 6 sequential queries)
      const [
        profileRes,
        tasksRes,
        statsRes,
        invRes,
        sessionRes,
        ledgerRes,
      ] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', user.id).single(),
        supabase
          .from('tasks')
          .select('*')
          .eq('user_id', user.id)
          .gte('scheduled_date', windowStartStr)
          .order('scheduled_date', { ascending: true })
          .order('created_at', { ascending: false }),
        supabase
          .from('daily_stats')
          .select('*')
          .eq('user_id', user.id)
          .order('stat_date', { ascending: false })
          .limit(60),
        supabase
          .from('inventory')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false }),
        supabase
          .from('active_sessions')
          .select('*')
          .eq('user_id', user.id)
          .eq('status', 'running')
          .order('created_at', { ascending: false })
          .limit(1),
        supabase
          .from('wallet_ledger')
          .select('*')
          .eq('user_id', user.id)
          .order('created_at', { ascending: false })
          .limit(25),
      ])

      profile = profileRes.data
      tasks = tasksRes.data || []
      dailyStats = statsRes.data || []
      inventory = invRes.data || []
      activeSession =
        sessionRes.data && sessionRes.data.length > 0 ? sessionRes.data[0] : null
      ledger = ledgerRes.data || []

      // Ensure authenticated users always have a real DB profile row (never fake client data)
      if (!profile) {
        const admin = createAdminClient()
        const { data: createdProfile } = await admin
          .from('profiles')
          .upsert(
            {
              id: user.id,
              wallet_balance: 0,
              lifetime_points: 0,
              level: 'Beginner',
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single()
        profile = createdProfile
      }
    }
  } catch (err) {
    console.warn('Supabase fetch notice:', err)
  }

  // Fallback object only if DB read failed unexpectedly — never inject fake tasks/points/vouchers for logged-in users
  if (!profile) {
    profile = {
      id: user?.id || 'unauthenticated',
      wallet_balance: 0,
      lifetime_points: 0,
      level: 'Beginner',
      last_bonus_date: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }
  }

  return (
    <AppShell
      initialProfile={profile}
      initialTasks={tasks}
      initialDailyStats={dailyStats}
      initialInventory={inventory}
      initialActiveSession={activeSession}
      initialLedger={ledger}
      userEmail={user?.email || ''}
    />
  )
}
