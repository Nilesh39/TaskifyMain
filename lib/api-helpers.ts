import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { ZodError } from 'zod'

export async function getAuthenticatedUser() {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (error || !user) {
      return { user: null, error: 'Unauthorized: Valid Supabase session required' }
    }

    return { user, error: null }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Authentication check failed'
    return { user: null, error: message }
  }
}

export function handleZodError(error: ZodError) {
  return NextResponse.json(
    {
      error: 'Validation failed',
      details: error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    },
    { status: 400 }
  )
}
