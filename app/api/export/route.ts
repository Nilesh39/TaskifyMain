import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/api-helpers'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const supabase = await createClient()

    // 1. Fetch Profile
    const { data: profile } = await supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .single()

    // 2. Fetch Tasks
    const { data: tasks } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    // 3. Fetch Wallet Ledger (Immutable audit logs)
    const { data: wallet_ledger } = await supabase
      .from('wallet_ledger')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    // 4. Fetch Daily Stats
    const { data: daily_stats } = await supabase
      .from('daily_stats')
      .select('*')
      .eq('user_id', user.id)
      .order('stat_date', { ascending: false })

    // 5. Fetch Inventory
    const { data: inventory } = await supabase
      .from('inventory')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    // 6. Fetch Active Sessions
    const { data: active_sessions } = await supabase
      .from('active_sessions')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })

    const now = new Date()
    const dateStr = now.toISOString().split('T')[0]

    const exportPayload = {
      export_version: '1.0',
      exported_at: now.toISOString(),
      user_id: user.id,
      user_email: user.email,
      anti_cheat_notice:
        'Taskify backup file. Intentionally export-only to prevent local balance manipulation or tampering.',
      profile: profile || null,
      tasks: tasks || [],
      wallet_ledger: wallet_ledger || [],
      daily_stats: daily_stats || [],
      inventory: inventory || [],
      active_sessions: active_sessions || [],
    }

    return new Response(JSON.stringify(exportPayload, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="taskify-backup-${dateStr}.json"`,
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
