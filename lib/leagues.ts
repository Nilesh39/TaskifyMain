export type LeagueId =
  | 'iron-initiate'
  | 'bronze-striker'
  | 'silver-vanguard'
  | 'gold-sovereign'
  | 'platinum-tactician'
  | 'diamond-warden'
  | 'obsidian-titan'
  | 'mythic-apex'

export type LeagueDivision = 'III' | 'II' | 'I' | 'APEX'

export interface LeagueTier {
  id: LeagueId
  tier: number
  name: string
  shortName: string
  minPoints: number
  maxPoints: number | null
  difficultyLabel: string
  tagline: string
  badgeClass: string
  textClass: string
  barGradientClass: string
  cardActiveClass: string
  dotColorClass: string
}

export const TASKIFY_LEAGUES: readonly LeagueTier[] = [
  {
    id: 'iron-initiate',
    tier: 1,
    name: 'Iron Initiate',
    shortName: 'Iron',
    minPoints: 0,
    maxPoints: 299,
    difficultyLabel: 'Hard I',
    tagline: 'Prove daily consistency before entering competitive ranked ladders.',
    badgeClass: 'bg-slate-500/20 text-slate-200 border-slate-400/30',
    textClass: 'text-slate-300',
    barGradientClass: 'from-slate-500 via-zinc-300 to-slate-400',
    cardActiveClass: 'bg-slate-500/15 border-slate-400/50 text-white',
    dotColorClass: 'bg-slate-400',
  },
  {
    id: 'bronze-striker',
    tier: 2,
    name: 'Bronze Striker',
    shortName: 'Bronze',
    minPoints: 300,
    maxPoints: 899,
    difficultyLabel: 'Hard+ II',
    tagline: 'Sustained multi-week grind clearing strict 40-pt benchmarks.',
    badgeClass: 'bg-amber-700/25 text-amber-300 border-amber-500/40',
    textClass: 'text-amber-400',
    barGradientClass: 'from-amber-700 via-orange-500 to-amber-400',
    cardActiveClass: 'bg-amber-700/20 border-amber-500/50 text-amber-200',
    dotColorClass: 'bg-amber-500',
  },
  {
    id: 'silver-vanguard',
    tier: 3,
    name: 'Silver Vanguard',
    shortName: 'Silver',
    minPoints: 900,
    maxPoints: 1999,
    difficultyLabel: 'Intense III',
    tagline: 'Weeks of sharp time-blocked execution separate serious contenders.',
    badgeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/40',
    textClass: 'text-sky-300',
    barGradientClass: 'from-slate-400 via-sky-300 to-cyan-400',
    cardActiveClass: 'bg-sky-500/15 border-sky-400/50 text-sky-100',
    dotColorClass: 'bg-sky-400',
  },
  {
    id: 'gold-sovereign',
    tier: 4,
    name: 'Gold Sovereign',
    shortName: 'Gold',
    minPoints: 2000,
    maxPoints: 3999,
    difficultyLabel: 'Ruthless IV',
    tagline: 'High-discipline operator commanding multi-month focus streaks.',
    badgeClass: 'bg-yellow-500/20 text-yellow-200 border-yellow-400/45',
    textClass: 'text-yellow-300',
    barGradientClass: 'from-amber-500 via-yellow-400 to-amber-300',
    cardActiveClass: 'bg-yellow-500/15 border-yellow-400/50 text-yellow-100',
    dotColorClass: 'bg-yellow-400',
  },
  {
    id: 'platinum-tactician',
    tier: 5,
    name: 'Platinum Tactician',
    shortName: 'Platinum',
    minPoints: 4000,
    maxPoints: 7499,
    difficultyLabel: 'Brutal V',
    tagline: 'Relentless focus precision where missed days are no longer an option.',
    badgeClass: 'bg-teal-500/20 text-teal-200 border-teal-400/45',
    textClass: 'text-teal-300',
    barGradientClass: 'from-teal-500 via-emerald-400 to-cyan-300',
    cardActiveClass: 'bg-teal-500/15 border-teal-400/50 text-teal-100',
    dotColorClass: 'bg-teal-400',
  },
  {
    id: 'diamond-warden',
    tier: 6,
    name: 'Diamond Warden',
    shortName: 'Diamond',
    minPoints: 7500,
    maxPoints: 12499,
    difficultyLabel: 'Elite VI',
    tagline: 'Top-tier productivity architect fueled by tough quests and combos.',
    badgeClass: 'bg-cyan-500/20 text-cyan-200 border-cyan-400/50',
    textClass: 'text-cyan-300',
    barGradientClass: 'from-cyan-500 via-blue-400 to-indigo-400',
    cardActiveClass: 'bg-cyan-500/15 border-cyan-400/50 text-cyan-100',
    dotColorClass: 'bg-cyan-400',
  },
  {
    id: 'obsidian-titan',
    tier: 7,
    name: 'Obsidian Titan',
    shortName: 'Obsidian',
    minPoints: 12500,
    maxPoints: 19999,
    difficultyLabel: 'Legend VII',
    tagline: 'Unbreakable endurance forged across thousands of hard-earned points.',
    badgeClass: 'bg-purple-500/20 text-purple-200 border-purple-400/50',
    textClass: 'text-purple-300',
    barGradientClass: 'from-purple-600 via-fuchsia-500 to-pink-400',
    cardActiveClass: 'bg-purple-500/15 border-purple-400/50 text-purple-100',
    dotColorClass: 'bg-purple-400',
  },
  {
    id: 'mythic-apex',
    tier: 8,
    name: 'Mythic Apex',
    shortName: 'Apex',
    minPoints: 20000,
    maxPoints: null,
    difficultyLabel: 'Mythic VIII',
    tagline: 'Absolute mastery — immortal status above 20,000 lifetime points.',
    badgeClass: 'bg-orange-500/25 text-orange-200 border-orange-400/55',
    textClass: 'text-orange-400',
    barGradientClass: 'from-orange-600 via-rose-500 to-amber-400',
    cardActiveClass: 'bg-orange-500/20 border-orange-400/60 text-orange-100',
    dotColorClass: 'bg-orange-400',
  },
] as const

export interface LeagueProgressSnapshot {
  points: number
  currentLeague: LeagueTier
  nextLeague: LeagueTier | null
  division: LeagueDivision
  displayName: string
  currentMin: number
  nextMin: number
  pointsIntoLeague: number
  pointsToNextLeague: number
  progressPercent: number
  isMaxLeague: boolean
}

export function getLeagueProgress(rawPoints: number): LeagueProgressSnapshot {
  const points =
    typeof rawPoints === 'number' && Number.isFinite(rawPoints)
      ? Math.max(0, Math.floor(rawPoints))
      : 0

  let currentIndex = 0
  for (let i = TASKIFY_LEAGUES.length - 1; i >= 0; i--) {
    if (points >= TASKIFY_LEAGUES[i].minPoints) {
      currentIndex = i
      break
    }
  }

  const currentLeague = TASKIFY_LEAGUES[currentIndex]
  const nextLeague =
    currentIndex + 1 < TASKIFY_LEAGUES.length ? TASKIFY_LEAGUES[currentIndex + 1] : null

  if (!nextLeague) {
    const apexCycleSpan = 5000
    const pointsOverApex = points - currentLeague.minPoints
    const progressPercent =
      pointsOverApex === 0
        ? 100
        : Math.min(100, Math.round(((pointsOverApex % apexCycleSpan) / apexCycleSpan) * 100) || 100)
    return {
      points,
      currentLeague,
      nextLeague: null,
      division: 'APEX',
      displayName: currentLeague.name,
      currentMin: currentLeague.minPoints,
      nextMin: currentLeague.minPoints,
      pointsIntoLeague: pointsOverApex,
      pointsToNextLeague: 0,
      progressPercent,
      isMaxLeague: true,
    }
  }

  const span = Math.max(1, nextLeague.minPoints - currentLeague.minPoints)
  const pointsIntoLeague = Math.max(0, points - currentLeague.minPoints)
  const ratio = pointsIntoLeague / span
  const progressPercent = Math.min(100, Math.max(0, Math.round(ratio * 100)))
  const pointsToNextLeague = Math.max(0, nextLeague.minPoints - points)

  let division: LeagueDivision = 'III'
  if (ratio >= 2 / 3) {
    division = 'I'
  } else if (ratio >= 1 / 3) {
    division = 'II'
  }

  return {
    points,
    currentLeague,
    nextLeague,
    division,
    displayName: `${currentLeague.name} ${division}`,
    currentMin: currentLeague.minPoints,
    nextMin: nextLeague.minPoints,
    pointsIntoLeague,
    pointsToNextLeague,
    progressPercent,
    isMaxLeague: false,
  }
}
