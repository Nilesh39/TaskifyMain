'use client'

export type NotificationPermissionState = NotificationPermission | 'unsupported'

export interface LiveNotificationOptions {
  body: string
  tag?: string
  renotify?: boolean
  requireInteraction?: boolean
  url?: string
  vibrate?: number[]
}

export function isNotificationSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window
}

export function isIosDevice(): boolean {
  if (typeof navigator === 'undefined') return false
  return /iphone|ipad|ipod/i.test(navigator.userAgent)
}

export function isStandalonePwa(): boolean {
  if (typeof window === 'undefined') return false
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  )
}

export function getNotificationPermissionState(): NotificationPermissionState {
  if (!isNotificationSupported()) return 'unsupported'
  return Notification.permission
}

export function needsIosHomeScreenInstall(): boolean {
  return isIosDevice() && !isStandalonePwa()
}

async function getReadyServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null
  }

  try {
    const existing = await navigator.serviceWorker.getRegistration()
    if (existing) return existing

    const registered = await navigator.serviceWorker.register('/sw.js')
    return registered
  } catch {
    return null
  }
}

/**
 * Sends a native OS / mobile notification.
 * Uses ServiceWorkerRegistration.showNotification first (mandatory on Android Chrome & iOS PWAs,
 * and reliable across Desktop Chrome/Edge/Firefox), falling back to window.Notification if needed.
 */
export async function sendLiveNotification(
  title: string,
  options: LiveNotificationOptions
): Promise<boolean> {
  if (!isNotificationSupported() || Notification.permission !== 'granted') {
    return false
  }

  const swOptions: NotificationOptions & { vibrate?: number[]; renotify?: boolean } = {
    body: options.body,
    icon: '/icons/icon-192.png',
    badge: '/icons/icon-192.png',
    tag: options.tag || `taskify-${Date.now()}`,
    renotify: options.renotify ?? true,
    requireInteraction: options.requireInteraction ?? false,
    vibrate: options.vibrate ?? [120, 60, 120],
    data: { url: options.url || '/' },
  }

  // 1. Prefer Service Worker notification (works on both Mobile PWAs & Desktop browsers)
  try {
    const registration = await Promise.race<ServiceWorkerRegistration | null>([
      getReadyServiceWorker(),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
    ])

    if (registration && 'showNotification' in registration) {
      await registration.showNotification(title, swOptions)
      return true
    }
  } catch {
    // Fall back to window.Notification on desktop browsers if SW call fails
  }

  // 2. Desktop fallback
  try {
    new Notification(title, {
      body: options.body,
      icon: '/icons/icon-192.png',
      tag: options.tag,
    })
    return true
  } catch {
    return false
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4)
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/')
  const rawData = window.atob(base64)
  const outputArray = new Uint8Array(rawData.length)
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i)
  }
  return outputArray
}

/**
 * Registers the browser with Web Push if NEXT_PUBLIC_VAPID_PUBLIC_KEY is configured,
 * storing the PushSubscription server-side for background delivery when the app is closed.
 */
export async function syncPushSubscription(): Promise<boolean> {
  if (typeof window === 'undefined' || !('PushManager' in window)) return false
  const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim()
  if (!vapidKey) return false

  try {
    const registration = await getReadyServiceWorker()
    if (!registration) return false

    let subscription = await registration.pushManager.getSubscription()
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidKey) as BufferSource,
      })
    }

    const json = subscription.toJSON()
    if (!json.endpoint) return false

    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        endpoint: json.endpoint,
        keys: json.keys,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}

const STORAGE_PREFIX = 'taskify_notified_'

export function loadNotifiedKeysForDate(dateStr: string): Set<string> {
  if (typeof window === 'undefined') return new Set()
  try {
    // Prune older date keys so localStorage stays clean
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (key && key.startsWith(STORAGE_PREFIX) && key !== `${STORAGE_PREFIX}${dateStr}`) {
        localStorage.removeItem(key)
      }
    }
    const raw = localStorage.getItem(`${STORAGE_PREFIX}${dateStr}`)
    if (!raw) return new Set()
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? new Set(parsed.map(String)) : new Set()
  } catch {
    return new Set()
  }
}

export function persistNotifiedKeyForDate(dateStr: string, key: string, currentSet: Set<string>) {
  currentSet.add(key)
  if (typeof window === 'undefined') return
  try {
    localStorage.setItem(`${STORAGE_PREFIX}${dateStr}`, JSON.stringify(Array.from(currentSet)))
  } catch {
    // Ignore quota errors
  }
}
