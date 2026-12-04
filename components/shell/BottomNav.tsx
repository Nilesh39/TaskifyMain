'use client'

import React from 'react'
import { 
  Home, 
  Calendar, 
  ShoppingBag, 
  BarChart3, 
  User 
} from 'lucide-react'

export type NavTab = 'home' | 'calendar' | 'store' | 'analytics' | 'profile'

interface BottomNavProps {
  activeTab: NavTab
  onTabChange: (tab: NavTab) => void
  inventoryCount?: number
}

export function BottomNav({ activeTab, onTabChange, inventoryCount = 0 }: BottomNavProps) {
  const navItems = [
    {
      id: 'home' as NavTab,
      label: 'Home',
      icon: Home,
      glowColor: 'group-hover:text-indigo-400',
    },
    {
      id: 'calendar' as NavTab,
      label: 'Calendar',
      icon: Calendar,
      glowColor: 'group-hover:text-cyan-400',
    },
    {
      id: 'store' as NavTab,
      label: 'Store',
      icon: ShoppingBag,
      badge: inventoryCount > 0 ? inventoryCount : undefined,
      glowColor: 'group-hover:text-emerald-400',
    },
    {
      id: 'analytics' as NavTab,
      label: 'Analytics',
      icon: BarChart3,
      glowColor: 'group-hover:text-amber-400',
    },
    {
      id: 'profile' as NavTab,
      label: 'Profile',
      icon: User,
      glowColor: 'group-hover:text-purple-400',
    },
  ]

  return (
    <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-[#0c0f18]/95 backdrop-blur-lg border-t border-[#1e263d] px-2 py-1.5 md:py-2">
      <div className="max-w-md mx-auto flex items-center justify-around">
        {navItems.map((item) => {
          const Icon = item.icon
          const isActive = activeTab === item.id

          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`relative flex flex-col items-center justify-center flex-1 py-1 px-2 rounded-xl transition-all duration-200 group active:scale-95 ${
                isActive
                  ? 'text-indigo-400'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {/* Active Tab Glow pill indicator on top */}
              {isActive && (
                <span className="absolute -top-1.5 w-8 h-1 bg-gradient-to-r from-indigo-500 to-cyan-400 rounded-full shadow-[0_0_8px_rgba(99,102,241,0.8)] animate-pulse" />
              )}

              <div className="relative">
                <Icon
                  className={`w-5 h-5 transition-transform duration-200 ${
                    isActive ? 'scale-110 text-indigo-400 drop-shadow-[0_0_8px_rgba(99,102,241,0.5)]' : item.glowColor
                  }`}
                />
                {item.badge !== undefined && (
                  <span className="absolute -top-1 -right-2 bg-emerald-500 text-[#090b10] text-[10px] font-black rounded-full w-4 h-4 flex items-center justify-center border border-[#0c0f18] animate-bounce">
                    {item.badge}
                  </span>
                )}
              </div>

              <span
                className={`text-[11px] font-medium mt-1 tracking-tight transition-colors duration-200 ${
                  isActive ? 'text-white font-bold' : 'text-slate-400'
                }`}
              >
                {item.label}
              </span>
            </button>
          )
        })}
      </div>
    </nav>
  )
}
