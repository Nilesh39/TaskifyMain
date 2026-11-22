import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/api-helpers'
import { createClient } from '@/lib/supabase/server'

export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const typeParam = searchParams.get('type') || 'all'
    const pageParam = parseInt(searchParams.get('page') || '1', 10)
    const limitParam = parseInt(searchParams.get('limit') || '25', 10)

    const page = Math.max(1, isNaN(pageParam) ? 1 : pageParam)
    const limit = Math.min(100, Math.max(1, isNaN(limitParam) ? 25 : limitParam))
    const offset = (page - 1) * limit

    const supabase = await createClient()

    let query = supabase
      .from('wallet_ledger')
      .select('*', { count: 'exact' })
      .eq('user_id', user.id)

    if (typeParam && typeParam !== 'all') {
      query = query.eq('type', typeParam)
    }

    query = query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1)

    const { data, count, error } = await query

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 400 })
    }

    const total = count || 0
    const totalPages = Math.ceil(total / limit)

    return NextResponse.json({
      entries: data || [],
      pagination: {
        page,
        limit,
        total,
        totalPages,
      },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
