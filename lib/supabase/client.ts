import { createBrowserClient } from '@supabase/ssr'
import { Database } from '@/types/database.types'

export function createClient() {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!

  return createBrowserClient<Database>(supabaseUrl, supabaseAnonKey)
}

export function formatAuthError(err: unknown, fallback: string): string {
  const message = err instanceof Error ? err.message : fallback
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || ''

  if (
    message.toLowerCase().includes('failed to fetch') ||
    url.includes('mockproject.supabase.co') ||
    url.includes('your-supabase-project')
  ) {
    return 'Cannot connect to Supabase (Failed to fetch). Please set your real NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, and SUPABASE_SERVICE_ROLE_KEY in .env.local and restart the dev server.'
  }

  return message
}
