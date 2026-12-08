'use client'

import React, { useState, useEffect } from 'react'
import {
  Lock,
  ShieldCheck,
  Sparkles,
  Smartphone,
  Gamepad2,
  PlayCircle,
  MessageSquare,
  Tv,
  Bell,
  Clock,
  Zap,
  CheckCircle2,
} from 'lucide-react'
import { useTaskify } from '@/lib/taskify-context'

const PREVIEW_APPS = [
  { name: 'YouTube', category: 'Video', icon: PlayCircle, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' },
  { name: 'Discord', category: 'Social', icon: MessageSquare, color: 'text-indigo-400', bg: 'bg-indigo-500/10 border-indigo-500/30' },
  { name: 'Steam / Games', category: 'Gaming', icon: Gamepad2, color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  { name: 'OTT / Reels', category: 'Streaming', icon: Tv, color: 'text-cyan-400', bg: 'bg-cyan-500/10 border-cyan-500/30' },
]

const STORAGE_KEY = 'taskify_locking_apps_notified'

export function LockingAppsView() {
  const { addToast } = useTaskify()
  const [notified, setNotified] = useState(false)

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active) return
      try {
        if (localStorage.getItem(STORAGE_KEY) === 'true') {
          setNotified(true)
        }
      } catch {
        // Ignore storage errors
      }
    })
    return () => {
      active = false
    }
  }, [])

  const handleStayTuned = () => {
    setNotified(true)
    try {
      localStorage.setItem(STORAGE_KEY, 'true')
    } catch {
      // Ignore storage errors
    }
    addToast({
      title: 'Stay Tuned! 🔒',
      message: 'Locking Apps will release soon on the Taskify app. You are on the early-access radar!',
      type: 'info',
    })
  }

  return (
    <div className="space-y-6 pb-28 lg:pb-8 animate-in fade-in duration-300">
      {/* Hero Animated Showcase Card */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#0e1322] via-[#13182b] to-[#0d101c] border border-[#242e4f] p-6 sm:p-10 shadow-[0_0_60px_rgba(99,102,241,0.16)] text-center">
        {/* Ambient Glowing Blobs */}
        <div className="absolute -top-24 -left-24 w-64 h-64 bg-indigo-600/15 rounded-full blur-3xl pointer-events-none animate-pulse" />
        <div className="absolute -bottom-24 -right-24 w-64 h-64 bg-cyan-500/15 rounded-full blur-3xl pointer-events-none animate-pulse" />

        {/* Rotating Cyber-Lock Orbital Visual */}
        <div className="relative mx-auto w-48 h-48 sm:w-56 sm:h-56 flex items-center justify-center my-2">
          {/* Outer dashed rotating orbit */}
          <div className="absolute inset-0 rounded-full border border-dashed border-indigo-500/35 animate-orbit-slow">
            <span className="absolute -top-2 left-1/2 -translate-x-1/2 p-1.5 rounded-xl bg-[#111524] border border-red-500/40 text-red-400 shadow-lg">
              <PlayCircle className="w-3.5 h-3.5" />
            </span>
            <span className="absolute -bottom-2 left-1/2 -translate-x-1/2 p-1.5 rounded-xl bg-[#111524] border border-emerald-500/40 text-emerald-400 shadow-lg">
              <Gamepad2 className="w-3.5 h-3.5" />
            </span>
          </div>

          {/* Inner reverse rotating orbit */}
          <div className="absolute inset-6 rounded-full border border-cyan-500/30 animate-orbit-reverse">
            <span className="absolute top-1/2 -left-2.5 -translate-y-1/2 p-1.5 rounded-xl bg-[#111524] border border-indigo-500/40 text-indigo-400 shadow-lg">
              <MessageSquare className="w-3.5 h-3.5" />
            </span>
            <span className="absolute top-1/2 -right-2.5 -translate-y-1/2 p-1.5 rounded-xl bg-[#111524] border border-cyan-500/40 text-cyan-400 shadow-lg">
              <Tv className="w-3.5 h-3.5" />
            </span>
          </div>

          {/* Pulsing Halo */}
          <div className="absolute w-24 h-24 rounded-full bg-indigo-500/20 animate-ping" style={{ animationDuration: '2.6s' }} />

          {/* Center Floating Shield Lock Core */}
          <div className="relative z-10 w-24 h-24 rounded-3xl bg-gradient-to-br from-indigo-600 via-purple-600 to-cyan-600 p-[2px] shadow-[0_0_35px_rgba(99,102,241,0.55)] animate-float-slow">
            <div className="w-full h-full rounded-[22px] bg-[#0b0f1b] flex flex-col items-center justify-center gap-1">
              <Lock className="w-9 h-9 text-cyan-300 drop-shadow-[0_0_12px_rgba(34,211,238,0.7)]" />
              <span className="text-[9px] font-black tracking-widest uppercase text-indigo-300">
                GUARD
              </span>
            </div>
          </div>
        </div>

        {/* Release Soon Banner & Typography */}
        <div className="relative z-10 max-w-xl mx-auto space-y-3 mt-4">
          <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full bg-gradient-to-r from-indigo-500/20 via-purple-500/20 to-cyan-500/20 border border-indigo-400/40 text-xs font-extrabold text-cyan-300 shadow-sm">
            <Sparkles className="w-3.5 h-3.5 text-amber-300 animate-pulse" />
            <span className="tracking-wide uppercase">Coming Soon</span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white via-indigo-200 to-cyan-300">
            It Will Release Soon On App
          </h2>

          <p className="text-base sm:text-lg font-extrabold text-amber-300 tracking-wide flex items-center justify-center gap-2">
            <span>Stay Tuned!</span>
            <span className="inline-flex h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
          </p>

          <p className="text-xs sm:text-sm text-slate-400 leading-relaxed max-w-md mx-auto">
            Distracting mobile and desktop apps will automatically lock until you hit your daily 40-pt quest target or activate a Reward Store pass.
          </p>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleStayTuned}
              className={`px-5 py-2.5 rounded-2xl text-xs font-extrabold transition flex items-center gap-2 shadow-lg active:scale-95 ${
                notified
                  ? 'bg-emerald-600/20 text-emerald-300 border border-emerald-500/40'
                  : 'bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-600 hover:brightness-110 text-white shadow-indigo-600/30'
              }`}
            >
              {notified ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  <span>Stay Tuned Confirmed!</span>
                </>
              ) : (
                <>
                  <Bell className="w-4 h-4 animate-bounce" />
                  <span>Notify Me When Live</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Preview Grid: Upcoming App Blocker Capabilities */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Locked Apps Preview List */}
        <div className="lg:col-span-6 rounded-2xl bg-[#111522] border border-[#1e263d] p-5 space-y-4 shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-cyan-400" />
              <h3 className="text-sm font-extrabold text-white">App Lock Preview</h3>
            </div>
            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/30 uppercase">
              Preview Mode
            </span>
          </div>

          <div className="space-y-2.5">
            {PREVIEW_APPS.map((app) => {
              const Icon = app.icon
              return (
                <div
                  key={app.name}
                  className="p-3 rounded-xl bg-[#0b0e17] border border-[#1e263d] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2 rounded-xl border ${app.bg} ${app.color} shrink-0`}>
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{app.name}</div>
                      <div className="text-[10px] text-slate-500">{app.category}</div>
                    </div>
                  </div>

                  <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-lg bg-slate-800/80 text-slate-300 border border-slate-700 shrink-0">
                    <Lock className="w-3 h-3 text-indigo-400" />
                    <span>Soon</span>
                  </span>
                </div>
              )
            })}
          </div>
        </div>

        {/* Right: How It Connects to Taskify */}
        <div className="lg:col-span-6 rounded-2xl bg-[#111522] border border-[#1e263d] p-5 space-y-4 shadow-xl">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <h3 className="text-sm font-extrabold text-white">How App Locking Will Work</h3>
          </div>

          <div className="space-y-3">
            <div className="p-3.5 rounded-xl bg-[#0b0e17] border border-[#1e263d] flex items-start gap-3">
              <Zap className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white">40-Point Quota Gate</h4>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Entertainment apps stay locked while your Daily Energy Bar is below 40 pts.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0b0e17] border border-[#1e263d] flex items-start gap-3">
              <Clock className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white">Synced With Reward Store Passes</h4>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Starting a timed pass in the Reward Store will auto-unlock your selected apps and re-lock them when the server timer hits 00:00:00.
                </p>
              </div>
            </div>

            <div className="p-3.5 rounded-xl bg-[#0b0e17] border border-[#1e263d] flex items-start gap-3">
              <Lock className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
              <div>
                <h4 className="text-xs font-bold text-white">Zero Client-Side Bypass</h4>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
                  Verified directly by Taskify&apos;s PostgreSQL server sessions — native Android &amp; Desktop companion release is in progress!
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
