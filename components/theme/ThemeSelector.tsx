'use client'

import React from 'react'
import { useTaskify } from '@/lib/taskify-context'
import { TASKIFY_THEMES, TaskifyThemeId } from '@/lib/themes'
import { Check, Palette, X } from 'lucide-react'

interface ThemeSelectorGridProps {
  onSelected?: (themeId: TaskifyThemeId) => void
}

export function ThemeSelectorGrid({ onSelected }: ThemeSelectorGridProps) {
  const { themeId, setTheme } = useTaskify()

  const handleSelect = (id: TaskifyThemeId) => {
    setTheme(id)
    onSelected?.(id)
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
      {TASKIFY_THEMES.map((t) => {
        const isActive = themeId === t.id
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => handleSelect(t.id)}
            className={`p-3 rounded-xl border text-left transition flex items-center justify-between gap-3 active:scale-[0.98] ${
              isActive
                ? 'border-amber-400/70 bg-white/[0.06] shadow-md'
                : 'border-[#1e263d] bg-[#0a0c13] hover:bg-[#141826]'
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              {/* Dual Color Swatch */}
              <div
                className="w-9 h-9 rounded-xl border border-white/15 shrink-0 flex items-center justify-center shadow-inner"
                style={{
                  background: `linear-gradient(135deg, ${t.bgHex} 45%, ${t.accentHex} 100%)`,
                }}
              >
                <span
                  className="w-3 h-3 rounded-full border border-white/30"
                  style={{ backgroundColor: t.accentHex }}
                />
              </div>

              <div className="min-w-0">
                <div className="text-xs font-extrabold text-white flex items-center gap-1.5 truncate">
                  <span>{t.name}</span>
                  {t.id === 'orange-black' && (
                    <span className="text-[9px] font-black px-1.5 py-0.2 rounded bg-orange-500/20 text-orange-300 border border-orange-500/40 uppercase">
                      Hot
                    </span>
                  )}
                </div>
                <div className="text-[10px] text-slate-400 truncate mt-0.5">{t.tagline}</div>
              </div>
            </div>

            {isActive && (
              <span className="p-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shrink-0">
                <Check className="w-3.5 h-3.5" />
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

interface ThemePickerModalProps {
  isOpen: boolean
  onClose: () => void
}

export function ThemePickerModal({ isOpen, onClose }: ThemePickerModalProps) {
  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
      <div className="w-full sm:max-w-lg bg-[#0f1320] border border-[#232c47] rounded-t-3xl sm:rounded-2xl shadow-2xl relative overflow-hidden max-h-[85dvh] pb-[env(safe-area-inset-bottom)] flex flex-col">
        <div className="p-5 border-b border-[#1e263d] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-xl bg-orange-500/15 border border-orange-500/30 text-orange-300">
              <Palette className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white">
                Taskify Color Themes
              </h2>
              <p className="text-[11px] text-slate-400">
                Switch between Cyber Indigo, Orange &amp; Black, Matrix, Crimson, or Arctic.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1.5 rounded-xl hover:bg-[#1a2135] transition"
            aria-label="Close theme picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto">
          <ThemeSelectorGrid onSelected={() => onClose()} />
        </div>
      </div>
    </div>
  )
}
