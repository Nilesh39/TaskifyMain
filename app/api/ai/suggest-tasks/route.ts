import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getAuthenticatedUser, handleZodError } from '@/lib/api-helpers'

const suggestSchema = z.object({
  goal: z
    .string()
    .trim()
    .min(3, 'Goal must be at least 3 characters')
    .max(300, 'Goal cannot exceed 300 characters'),
})

// Basic in-memory rate limiting: user_id -> timestamp array
const rateLimitMap = new Map<string, number[]>()

function checkRateLimit(userId: string): boolean {
  const now = Date.now()
  const windowMs = 60 * 1000 // 1 minute window
  const maxRequests = 6

  const timestamps = rateLimitMap.get(userId) || []
  const validTimestamps = timestamps.filter((t) => now - t < windowMs)

  if (validTimestamps.length >= maxRequests) {
    return false
  }

  validTimestamps.push(now)
  rateLimitMap.set(userId, validTimestamps)
  return true
}

function stripJsonFences(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim()
}

export async function POST(request: Request) {
  try {
    // 1. Authenticate user
    const { user, error: authError } = await getAuthenticatedUser()
    if (authError || !user) {
      return NextResponse.json({ error: authError || 'Unauthorized' }, { status: 401 })
    }

    // 2. Rate limiting check
    if (!checkRateLimit(user.id)) {
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please wait a minute before requesting more AI suggestions.' },
        { status: 429 }
      )
    }

    // 3. Validate input
    const body = await request.json()
    const validation = suggestSchema.safeParse(body)
    if (!validation.success) {
      return handleZodError(validation.error)
    }

    const { goal } = validation.data
    const apiKey = process.env.GEMINI_API_KEY?.trim()

    // Invoke Gemini 2.5 Flash server-side (key passed in header, never exposed to client or URL)
    if (apiKey) {
      try {
        const prompt = `You are the Taskify Gamified Productivity AI Assistant.
Break down the following user goal into 3 to 5 actionable, achievable, bite-sized productivity tasks for today.
Assign each task an integer point value between 5 and 25 based on focus and effort.
The user goal is: "${goal.replace(/"/g, '\\"')}"

Return ONLY a valid JSON object matching this exact schema:
{
  "tasks": [
    {
      "title": "Clear action-oriented task title",
      "points": 15,
      "estimated_minutes": 30,
      "reason": "Brief explanation of why this step is valuable"
    }
  ]
}`

        const geminiRes = await fetch(
          'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent',
          {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': apiKey,
            },
            signal: AbortSignal.timeout(15000),
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: {
                temperature: 0.3,
                responseMimeType: 'application/json',
              },
            }),
          }
        )

        if (geminiRes.ok) {
          const geminiData = await geminiRes.json()
          const rawText = geminiData.candidates?.[0]?.content?.parts?.[0]?.text

          if (rawText) {
            const parsed = JSON.parse(stripJsonFences(rawText))
            if (Array.isArray(parsed.tasks) && parsed.tasks.length > 0) {
              const cleanedTasks = parsed.tasks
                .slice(0, 5)
                .map(
                  (t: {
                    title?: unknown
                    points?: unknown
                    estimated_minutes?: unknown
                    reason?: unknown
                  }) => ({
                    title: String(t.title || 'Focus task').trim().slice(0, 120),
                    points: Math.min(25, Math.max(5, Math.round(Number(t.points) || 15))),
                    estimated_minutes: Math.min(
                      180,
                      Math.max(10, Math.round(Number(t.estimated_minutes) || 30))
                    ),
                    reason: String(t.reason || 'Core milestone toward goal').trim().slice(0, 200),
                  })
                )

              return NextResponse.json({ tasks: cleanedTasks, source: 'gemini' })
            }
          }
        }
      } catch {
        // Silent fallback so raw API errors or secrets never leak in logs or responses
      }
    }

    // Graceful Intelligent Fallback (if API key not configured or temporarily unavailable)
    const fallbackTasks = [
      {
        title: `Define scope & clear plan for "${goal.slice(0, 40)}"`,
        points: 10,
        estimated_minutes: 20,
        reason: 'Eliminate friction by structuring requirements first',
      },
      {
        title: 'Execute 45-min deep focus session on core components',
        points: 20,
        estimated_minutes: 45,
        reason: 'Tackle the highest-effort barrier while willpower is high',
      },
      {
        title: 'Review progress, verify deliverables & test milestones',
        points: 15,
        estimated_minutes: 25,
        reason: 'Ensure quality standards and close outstanding blockers',
      },
      {
        title: 'Organize notes & plan follow-up questline',
        points: 10,
        estimated_minutes: 15,
        reason: 'Lock in retention and set up momentum for tomorrow',
      },
    ]

    return NextResponse.json({ tasks: fallbackTasks, source: 'heuristic' })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Internal Server Error'
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
