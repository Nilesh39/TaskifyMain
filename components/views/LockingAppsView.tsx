'use client'

import React, { useState, useEffect, useCallback } from 'react'
import {
  Lock,
  Unlock,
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
  KeyRound,
  Copy,
  RefreshCw,
  Plus,
  Trash2,
  ExternalLink,
  ShieldAlert,
} from 'lucide-react'
import { useTaskify, useTaskifyTimers } from '@/lib/taskify-context'
import {
  ANDROID_APP_PRESETS,
  ANDROID_PACKAGE_REGEX,
  evaluateGuardLockState,
  GuardRuleMode,
} from '@/lib/guard-shared'

const PREVIEW_APPS = [
  { name: 'YouTube', category: 'Video', icon: PlayCircle, color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' },
  { name: 'Discord', category: 'Social', icon: MessageSquare, color: 'text-indigo-400', bg: 'bg-indigo-500/10 border-indigo-500/30' },
  { name: 'Steam / Games', category: 'Gaming', icon: Gamepad2, color: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30' },
  { name: 'OTT / Reels', category: 'Streaming', icon: Tv, color: 'text-cyan-400', bg: 'bg-cyan-500/10 border-cyan-500/30' },
]

const STORAGE_KEY = 'taskify_locking_apps_notified'

export function LockingAppsView() {
  const { addToast, isSessionRunning, todayStats } = useTaskify()
  const { remainingSeconds } = useTaskifyTimers()

  const [isAndroid, setIsAndroid] = useState(false)
  const [notified, setNotified] = useState(false)

  // Android Guard live configuration state
  const [loadingConfig, setLoadingConfig] = useState(false)
  const [savingConfig, setSavingConfig] = useState(false)
  const [enabled, setEnabled] = useState(false)
  const [ruleMode, setRuleMode] = useState<GuardRuleMode>('pass_only')
  const [blockedPackages, setBlockedPackages] = useState<string[]>([
    'com.google.android.youtube',
    'com.instagram.android',
  ])
  const [hasToken, setHasToken] = useState(false)
  const [generatedToken, setGeneratedToken] = useState<string | null>(null)
  const [customPackageInput, setCustomPackageInput] = useState('')

  const loadGuardConfig = useCallback(async () => {
    setLoadingConfig(true)
    try {
      const res = await fetch('/api/guard/config', { cache: 'no-store' })
      if (!res.ok) return
      const json = await res.json()
      setEnabled(Boolean(json.enabled))
      setRuleMode(json.rule_mode === 'quota_or_pass' ? 'quota_or_pass' : 'pass_only')
      if (Array.isArray(json.blocked_packages)) {
        setBlockedPackages(json.blocked_packages)
      }
      setHasToken(Boolean(json.has_token))
    } catch {
      // Ignore silent load failures
    } finally {
      setLoadingConfig(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    void Promise.resolve().then(() => {
      if (!active || typeof window === 'undefined') return
      const androidDetected = /\bandroid\b/i.test(window.navigator.userAgent)
      setIsAndroid(androidDetected)
      if (androidDetected) {
        void loadGuardConfig()
      }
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
  }, [loadGuardConfig])

  const saveGuardConfig = async (patch: {
    enabled?: boolean
    rule_mode?: GuardRuleMode
    blocked_packages?: string[]
    regenerate_token?: boolean
  }) => {
    setSavingConfig(true)
    try {
      const res = await fetch('/api/guard/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      })
      const json = await res.json()
      if (!res.ok) {
        throw new Error(json.error || 'Failed to update Android Guard settings')
      }

      setEnabled(Boolean(json.enabled))
      setRuleMode(json.rule_mode === 'quota_or_pass' ? 'quota_or_pass' : 'pass_only')
      setBlockedPackages(Array.isArray(json.blocked_packages) ? json.blocked_packages : [])
      setHasToken(Boolean(json.has_token))

      if (json.new_token) {
        setGeneratedToken(json.new_token)
        addToast({
          title: 'Android Guard Token Ready',
          message: 'Copy the token or tap Pair App to connect Taskify Guard on Android.',
          type: 'success',
        })
      } else {
        addToast({
          title: 'Android Guard Updated',
          message: json.enabled ? 'App Lock policy synced to server.' : 'App Lock guard paused.',
          type: 'success',
        })
      }
    } catch (err: unknown) {
      addToast({
        title: 'Save Failed',
        message: err instanceof Error ? err.message : 'Could not save Guard config',
        type: 'error',
      })
    } finally {
      setSavingConfig(false)
    }
  }

  const handleTogglePreset = (pkg: string) => {
    const next = blockedPackages.includes(pkg)
      ? blockedPackages.filter((p) => p !== pkg)
      : [...blockedPackages, pkg]
    setBlockedPackages(next)
    void saveGuardConfig({ blocked_packages: next })
  }

  const handleAddCustomPackage = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = customPackageInput.trim()
    if (!ANDROID_PACKAGE_REGEX.test(trimmed)) {
      addToast({
        title: 'Invalid Package ID',
        message: 'Use standard Android package format like com.spotify.music',
        type: 'warning',
      })
      return
    }
    if (blockedPackages.includes(trimmed)) {
      setCustomPackageInput('')
      return
    }
    const next = [...blockedPackages, trimmed]
    setBlockedPackages(next)
    setCustomPackageInput('')
    void saveGuardConfig({ blocked_packages: next })
  }

  const handleCopyToken = async () => {
    if (!generatedToken) return
    try {
      await navigator.clipboard.writeText(generatedToken)
      addToast({
        title: 'Token Copied',
        message: 'Paste this Guard Token inside the Taskify Guard Android app.',
        type: 'success',
      })
    } catch {
      addToast({
        title: 'Copy Failed',
        message: 'Select and copy the token manually.',
        type: 'warning',
      })
    }
  }

  const handleStayTuned = () => {
    setNotified(true)
    try {
      localStorage.setItem(STORAGE_KEY, 'true')
    } catch {
      // Ignore storage errors
    }
    addToast({
      title: 'Stay Tuned! 🔒',
      message: 'Locking Apps for Laptop & iOS will release soon. Already live on Android!',
      type: 'info',
    })
  }

  // LAPTOP / DESKTOP / NON-ANDROID VIEW: Strictly show Coming Soon showcase
  if (!isAndroid) {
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
              Distracting desktop and mobile apps will automatically lock until you hit your daily 40-pt quest target or activate a Reward Store pass.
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
                    Verified directly by Taskify&apos;s PostgreSQL server sessions — native Desktop companion release is in progress!
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ANDROID-ONLY INTERACTIVE APP LOCK GUARD VIEW
  const dailyPoints = todayStats?.points_earned ?? 0
  const lockStatus = evaluateGuardLockState({
    enabled,
    ruleMode,
    blockedPackagesCount: blockedPackages.length,
    hasActivePass: isSessionRunning,
    dailyPoints,
  })
  const customPackages = blockedPackages.filter(
    (pkg) => !ANDROID_APP_PRESETS.some((p) => p.packageName === pkg)
  )
  const originUrl = typeof window !== 'undefined' ? window.location.origin : ''
  const pairDeepLink = generatedToken
    ? `taskifyguard://pair?api=${encodeURIComponent(originUrl)}&token=${encodeURIComponent(generatedToken)}`
    : null

  return (
    <div className="space-y-5 pb-28 animate-in fade-in duration-300">
      {/* Live Android Guard Status Card */}
      <div
        className={`rounded-2xl border p-5 shadow-xl space-y-4 ${
          lockStatus.locked
            ? 'bg-gradient-to-br from-[#1d111b] via-[#131729] to-[#0f1320] border-rose-500/45'
            : enabled
            ? 'bg-gradient-to-br from-[#0e201b] via-[#121928] to-[#0f1320] border-emerald-500/45'
            : 'bg-gradient-to-br from-[#121624] to-[#101422] border-[#232b47]'
        }`}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-2xl border ${
                lockStatus.locked
                  ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                  : enabled
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                  : 'bg-slate-800 border-slate-700 text-slate-400'
              }`}
            >
              {lockStatus.locked ? <Lock className="w-6 h-6" /> : <Unlock className="w-6 h-6" />}
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-black text-white tracking-tight">
                  Android Focus Guard
                </h2>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 uppercase">
                  Android Only
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-1">{lockStatus.reason}</p>
            </div>
          </div>

          <button
            type="button"
            disabled={loadingConfig || savingConfig}
            onClick={() => void saveGuardConfig({ enabled: !enabled })}
            className={`px-3.5 py-2 rounded-xl text-xs font-extrabold transition shrink-0 active:scale-95 ${
              enabled
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                : 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-md shadow-indigo-600/25'
            }`}
          >
            {enabled ? 'Guard ON' : 'Enable Guard'}
          </button>
        </div>

        {isSessionRunning && remainingSeconds > 0 && (
          <div className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-xs text-emerald-200 flex items-center justify-between">
            <span>Active Reward Pass Running</span>
            <span className="font-mono font-black">
              {Math.floor(remainingSeconds / 60)}m {remainingSeconds % 60}s left
            </span>
          </div>
        )}

        {/* Rule Mode Selector */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            disabled={savingConfig}
            onClick={() => void saveGuardConfig({ rule_mode: 'pass_only' })}
            className={`p-3 rounded-xl border text-left transition ${
              ruleMode === 'pass_only'
                ? 'bg-indigo-600/20 border-indigo-400 text-white'
                : 'bg-[#0b0e17] border-[#1e263d] text-slate-400'
            }`}
          >
            <div className="text-xs font-extrabold">Strict Pass Only</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Always locked unless Reward Store pass is active
            </div>
          </button>

          <button
            type="button"
            disabled={savingConfig}
            onClick={() => void saveGuardConfig({ rule_mode: 'quota_or_pass' })}
            className={`p-3 rounded-xl border text-left transition ${
              ruleMode === 'quota_or_pass'
                ? 'bg-cyan-600/20 border-cyan-400 text-white'
                : 'bg-[#0b0e17] border-[#1e263d] text-slate-400'
            }`}
          >
            <div className="text-xs font-extrabold">40-Pt Quota or Pass</div>
            <div className="text-[10px] text-slate-400 mt-0.5">
              Unlocks for the day once Energy Bar hits 40/40
            </div>
          </button>
        </div>
      </div>

      {/* Android Distraction App Selector */}
      <div className="rounded-2xl bg-[#111522] border border-[#1e263d] p-4 space-y-3 shadow-xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-cyan-400" />
            <h3 className="text-xs font-black text-white uppercase tracking-wider">
              Apps to Lock on Android ({blockedPackages.length})
            </h3>
          </div>
          {savingConfig && (
            <span className="text-[10px] text-cyan-300 font-mono">Saving...</span>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          {ANDROID_APP_PRESETS.map((app) => {
            const selected = blockedPackages.includes(app.packageName)
            return (
              <button
                key={app.packageName}
                type="button"
                onClick={() => handleTogglePreset(app.packageName)}
                className={`p-2.5 rounded-xl border text-left transition flex items-center justify-between gap-2 ${
                  selected
                    ? 'bg-rose-500/15 border-rose-500/40 text-white'
                    : 'bg-[#0b0e17] border-[#1e263d] text-slate-400'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate">{app.name}</div>
                  <div className="text-[9px] text-slate-500 truncate font-mono">
                    {app.packageName}
                  </div>
                </div>
                {selected ? (
                  <Lock className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                ) : (
                  <Plus className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                )}
              </button>
            )
          })}
        </div>

        {/* Custom Package Name Input */}
        <form onSubmit={handleAddCustomPackage} className="flex items-center gap-2 pt-1">
          <input
            type="text"
            value={customPackageInput}
            onChange={(e) => setCustomPackageInput(e.target.value)}
            placeholder="Add package ID (e.g. com.zhiliaoapp.musically)"
            className="flex-1 bg-[#090b10] border border-[#1e263d] focus:border-cyan-500 text-xs text-white rounded-xl px-3 py-2 outline-none font-mono placeholder:text-slate-600"
          />
          <button
            type="submit"
            disabled={!customPackageInput.trim() || savingConfig}
            className="px-3 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold transition disabled:opacity-50 shrink-0"
          >
            Add
          </button>
        </form>

        {customPackages.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1">
            {customPackages.map((pkg) => (
              <span
                key={pkg}
                className="inline-flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1 rounded-lg bg-[#0b0e17] border border-rose-500/30 text-rose-200"
              >
                <span>{pkg}</span>
                <button
                  type="button"
                  onClick={() => handleTogglePreset(pkg)}
                  className="text-slate-400 hover:text-red-400"
                  aria-label={`Remove ${pkg}`}
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Pair Native Android Companion App */}
      <div className="rounded-2xl bg-[#111522] border border-indigo-500/30 p-4 space-y-3 shadow-xl">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-indigo-400" />
            <h3 className="text-xs font-black text-white uppercase tracking-wider">
              Pair Taskify Guard Android App
            </h3>
          </div>
          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
              hasToken
                ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                : 'bg-slate-800 text-slate-400 border-slate-700'
            }`}
          >
            {hasToken ? 'Token Armed' : 'Not Paired'}
          </span>
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          Generate a secure Guard Token to connect the native <strong>Taskify Guard</strong> Android companion (`android-guard/`). It monitors foreground apps with Android Usage Access and enforces your server-verified lock even offline.
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={savingConfig}
            onClick={() => void saveGuardConfig({ regenerate_token: true })}
            className="py-2 px-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${savingConfig ? 'animate-spin' : ''}`} />
            <span>{hasToken ? 'Rotate Guard Token' : 'Generate Guard Token'}</span>
          </button>

          {pairDeepLink && (
            <a
              href={pairDeepLink}
              className="py-2 px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold flex items-center gap-1.5 transition active:scale-95"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>1-Tap Pair Android App</span>
            </a>
          )}
        </div>

        {generatedToken && (
          <div className="p-3 rounded-xl bg-[#090b10] border border-amber-500/35 space-y-2">
            <div className="flex items-center justify-between text-[10px] font-bold text-amber-300 uppercase">
              <span>One-Time Guard Token (Save Now)</span>
              <button
                type="button"
                onClick={() => void handleCopyToken()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-500/20 hover:bg-amber-500/30 text-amber-200"
              >
                <Copy className="w-3 h-3" />
                <span>Copy</span>
              </button>
            </div>
            <div className="text-[11px] font-mono text-slate-200 break-all select-all">
              {generatedToken}
            </div>
          </div>
        )}

        <div className="p-3 rounded-xl bg-[#0b0e17] border border-[#1e263d] text-[11px] text-slate-400 flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
          <span>
            Required Android permissions in Taskify Guard: <strong>Usage Access</strong> (detect opened apps) and <strong>Display Over Other Apps</strong> (show Taskify lock screen).
          </span>
        </div>
      </div>
    </div>
  )
}
