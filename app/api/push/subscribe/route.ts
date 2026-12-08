import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'
import { createAdminClient } from '@/lib/supabase/admin'

const subscriptionSchema = z.object({
  endpoint: z.string().url(),
  keys: z
    .object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    })
    .optional(),
})

const deleteSchema = z.object({
  endpoint: z.string().url(),
})

type StoredSubscription = z.infer<typeof subscriptionSchema> & {
  updated_at: string
}

function getStoredSubscriptions(userMetadata: Record<string, unknown> | undefined): StoredSubscription[] {
  const raw = userMetadata?.push_subscriptions
  if (!Array.isArray(raw)) return []
  return raw.filter(
    (s): s is StoredSubscription =>
      Boolean(s) && typeof s === 'object' && typeof (s as { endpoint?: unknown }).endpoint === 'string'
  )
}

export async function POST(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = subscriptionSchema.safeParse(body)
    if (!parsed.success) {
      return handleZodError(parsed.error)
    }

    const existing = getStoredSubscriptions(user.user_metadata).filter(
      (s) => s.endpoint !== parsed.data.endpoint
    )
    const nextList: StoredSubscription[] = [
      { ...parsed.data, updated_at: new Date().toISOString() },
      ...existing,
    ].slice(0, 5)

    const admin = createAdminClient()
    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        push_subscriptions: nextList,
      },
    })

    return NextResponse.json({ success: true, count: nextList.length })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  try {
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json()
    const parsed = deleteSchema.safeParse(body)
    if (!parsed.success) {
      return handleZodError(parsed.error)
    }

    const nextList = getStoredSubscriptions(user.user_metadata).filter(
      (s) => s.endpoint !== parsed.data.endpoint
    )

    const admin = createAdminClient()
    await admin.auth.admin.updateUserById(user.id, {
      user_metadata: {
        ...user.user_metadata,
        push_subscriptions: nextList,
      },
    })

    return NextResponse.json({ success: true, count: nextList.length })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
