import crypto from 'node:crypto'

export type AiFallbackReason =
  | 'missing_api_key'
  | 'upstream_error'
  | 'timeout'
  | 'invalid_json'

interface RateLimitBucket {
  timestamps: number[]
}

interface CacheEntry<T> {
  value: T
  expiresAt: number
}

const globalStore = globalThis as unknown as {
  __taskifyAiRateLimit?: Map<string, RateLimitBucket>
  __taskifyAiCache?: Map<string, CacheEntry<unknown>>
}

function getRateLimitMap(): Map<string, RateLimitBucket> {
  if (!globalStore.__taskifyAiRateLimit) {
    globalStore.__taskifyAiRateLimit = new Map()
  }
  return globalStore.__taskifyAiRateLimit
}

function getCacheMap(): Map<string, CacheEntry<unknown>> {
  if (!globalStore.__taskifyAiCache) {
    globalStore.__taskifyAiCache = new Map()
  }
  return globalStore.__taskifyAiCache
}

/**
 * Sliding-window per-user rate limiter with automatic stale-key pruning.
 */
export function checkAiRateLimit(
  userId: string,
  scope: string,
  maxRequests = 12,
  windowMs = 60_000
): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
  const map = getRateLimitMap()
  const now = Date.now()
  const key = `${scope}:${userId}`

  // Prune expired buckets occasionally to keep memory bounded
  if (map.size > 500) {
    for (const [k, bucket] of map.entries()) {
      const fresh = bucket.timestamps.filter((t) => now - t < windowMs)
      if (fresh.length === 0) {
        map.delete(k)
      } else {
        bucket.timestamps = fresh
      }
    }
  }

  const existing = map.get(key)?.timestamps ?? []
  const valid = existing.filter((t) => now - t < windowMs)

  if (valid.length >= maxRequests) {
    const oldest = valid[0] ?? now
    const retryAfterSeconds = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000))
    map.set(key, { timestamps: valid })
    return { allowed: false, retryAfterSeconds, remaining: 0 }
  }

  valid.push(now)
  map.set(key, { timestamps: valid })
  return {
    allowed: true,
    retryAfterSeconds: 0,
    remaining: Math.max(0, maxRequests - valid.length),
  }
}

export function makeAiCacheKey(parts: unknown[]): string {
  const raw = JSON.stringify(parts)
  return crypto.createHash('sha256').update(raw).digest('hex').slice(0, 32)
}

export function getCachedAiResponse<T>(key: string): T | null {
  const cache = getCacheMap()
  const entry = cache.get(key)
  if (!entry) return null
  if (Date.now() > entry.expiresAt) {
    cache.delete(key)
    return null
  }
  return entry.value as T
}

export function setCachedAiResponse<T>(key: string, value: T, ttlMs = 5 * 60_000) {
  const cache = getCacheMap()
  if (cache.size > 250) {
    const now = Date.now()
    for (const [k, entry] of cache.entries()) {
      if (now > entry.expiresAt) cache.delete(k)
    }
    if (cache.size > 250) {
      const oldestKey = cache.keys().next().value
      if (oldestKey) cache.delete(oldestKey)
    }
  }
  cache.set(key, { value, expiresAt: Date.now() + ttlMs })
}

function stripJsonFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

export interface GeminiJsonCallOptions {
  systemInstruction: string
  userPrompt: string
  responseSchema: Record<string, unknown>
  temperature?: number
  timeoutMs?: number
  tag?: string
}

export type GeminiJsonResult<T> =
  | { ok: true; data: T; latencyMs: number; model: string }
  | { ok: false; reason: AiFallbackReason; status?: number; latencyMs: number }

const GEMINI_MODEL = 'gemini-2.5-flash'
const GEMINI_ENDPOINT = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`

/**
 * Calls Google Gemini 2.5 Flash server-side with isolated systemInstruction and
 * strict responseSchema JSON output. Never logs API keys or raw user secrets.
 */
export async function callGeminiJson<T>(
  options: GeminiJsonCallOptions
): Promise<GeminiJsonResult<T>> {
  const startedAt = Date.now()
  const apiKey = process.env.GEMINI_API_KEY?.trim()
  if (!apiKey) {
    return { ok: false, reason: 'missing_api_key', latencyMs: 0 }
  }

  const tag = options.tag || 'ai'
  try {
    const res = await fetch(GEMINI_ENDPOINT, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: AbortSignal.timeout(options.timeoutMs ?? 15_000),
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: options.systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: options.userPrompt }],
          },
        ],
        generationConfig: {
          temperature: options.temperature ?? 0.25,
          responseMimeType: 'application/json',
          responseSchema: options.responseSchema,
        },
      }),
    })

    const latencyMs = Date.now() - startedAt
    if (!res.ok) {
      console.warn(`[taskify:${tag}] Gemini returned HTTP ${res.status} in ${latencyMs}ms`)
      return { ok: false, reason: 'upstream_error', status: res.status, latencyMs }
    }

    const payload = await res.json()
    const rawText = payload?.candidates?.[0]?.content?.parts?.[0]?.text
    if (typeof rawText !== 'string' || !rawText.trim()) {
      console.warn(`[taskify:${tag}] Gemini returned empty text candidate in ${latencyMs}ms`)
      return { ok: false, reason: 'invalid_json', latencyMs }
    }

    const parsed = JSON.parse(stripJsonFences(rawText)) as T
    return { ok: true, data: parsed, latencyMs, model: GEMINI_MODEL }
  } catch (err: unknown) {
    const latencyMs = Date.now() - startedAt
    const isTimeout =
      err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')
    console.warn(
      `[taskify:${tag}] Gemini ${isTimeout ? 'timeout' : 'error'} after ${latencyMs}ms`
    )
    return {
      ok: false,
      reason: isTimeout ? 'timeout' : 'upstream_error',
      latencyMs,
    }
  }
}
