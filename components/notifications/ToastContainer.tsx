'use client'

import React from 'react'
import { useTaskify } from '@/lib/taskify-context'
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react'

export function ToastContainer() {
  const { toasts, removeToast } = useTaskify()

  if (toasts.length === 0) return null

  return (
    <div className="fixed bottom-[84px] lg:bottom-auto lg:top-4 left-3 right-3 lg:left-auto lg:right-4 z-[70] flex flex-col gap-2.5 lg:max-w-sm lg:w-full pointer-events-none">
      {toasts.map((toast) => {
        const isSuccess = toast.type === 'success'
        const isWarning = toast.type === 'warning'
        const isError = toast.type === 'error'

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto p-3.5 rounded-2xl border shadow-2xl backdrop-blur-md flex items-start gap-3 transition-all duration-300 animate-in slide-in-from-top-3 ${
              isSuccess
                ? 'bg-[#0f1a18]/95 border-emerald-500/40 text-emerald-200'
                : isWarning
                ? 'bg-[#1f160e]/95 border-amber-500/40 text-amber-200'
                : isError
                ? 'bg-[#1f0e12]/95 border-red-500/40 text-red-200'
                : 'bg-[#111522]/95 border-indigo-500/40 text-indigo-200'
            }`}
          >
            <div className="shrink-0 mt-0.5">
              {isSuccess && <CheckCircle2 className="w-5 h-5 text-emerald-400" />}
              {isWarning && <AlertTriangle className="w-5 h-5 text-amber-400" />}
              {isError && <AlertCircle className="w-5 h-5 text-red-400" />}
              {toast.type === 'info' && <Info className="w-5 h-5 text-indigo-400" />}
            </div>

            <div className="min-w-0 flex-1">
              <h5 className="text-xs font-bold tracking-tight text-white">{toast.title}</h5>
              <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">{toast.message}</p>
            </div>

            <button
              onClick={() => removeToast(toast.id)}
              className="shrink-0 text-slate-400 hover:text-white p-1 rounded-lg hover:bg-white/10 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
