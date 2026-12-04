'use client'

/**
 * Plays a lightweight synthesized chime using Web Audio API.
 * Safe to call in browsers where AudioContext may be suspended or unavailable.
 */
export function playChime(variant: 'alert' | 'session-end' = 'alert') {
  if (typeof window === 'undefined') return

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AudioCtx) return

    const ctx = new AudioCtx()
    const now = ctx.currentTime

    const notes =
      variant === 'session-end'
        ? [523.25, 659.25, 783.99, 1046.5] // C5 -> E5 -> G5 -> C6
        : [587.33, 880] // D5 -> A5

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()

      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq, now + idx * 0.12)

      gain.gain.setValueAtTime(0.001, now + idx * 0.12)
      gain.gain.exponentialRampToValueAtTime(0.12, now + idx * 0.12 + 0.02)
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.12 + 0.35)

      osc.connect(gain)
      gain.connect(ctx.destination)

      osc.start(now + idx * 0.12)
      osc.stop(now + idx * 0.12 + 0.38)
    })

    setTimeout(() => {
      ctx.close().catch(() => {})
    }, notes.length * 150 + 500)
  } catch {
    // Ignore autoplay/AudioContext restrictions silently
  }
}
