import test from 'node:test'
import assert from 'node:assert/strict'
import {
  addDaysToDateString,
  estimateFairPoints,
  findNextAvailableSlot,
  minutesToTime,
  timeToMinutes,
} from '../lib/ai-scheduling.ts'
import { getBoxBreathingPhase } from '../lib/rest-timer.ts'
import {
  ANDROID_PACKAGE_REGEX,
  createGuardToken,
  parseGuardBearerToken,
  verifyGuardTokenHash,
} from '../lib/guard.ts'
import { evaluateGuardLockState } from '../lib/guard-shared.ts'
import {
  buildProofCheckInPrompt,
  calculateLoanDebtQuote,
  computeGhostRivalProgress,
  computeLoanRepayment,
  evaluateOnTimeCombo,
  isStoreFrozenByLoan,
} from '../lib/gamification-shared.ts'
import {
  DEFAULT_THEME_ID,
  isValidThemeId,
  TASKIFY_THEMES,
} from '../lib/themes.ts'
import { getLeagueProgress, TASKIFY_LEAGUES } from '../lib/leagues.ts'

test('timeToMinutes and minutesToTime round-trip and clamp safely', () => {
  assert.equal(timeToMinutes('09:30'), 570)
  assert.equal(timeToMinutes('23:59:00'), 1439)
  assert.equal(timeToMinutes('bad'), null)
  assert.equal(minutesToTime(570), '09:30')
  assert.equal(minutesToTime(2000), '23:59')
  assert.equal(minutesToTime(-10), '00:00')
})

test('addDaysToDateString advances across month and year boundaries', () => {
  assert.equal(addDaysToDateString('2026-12-31', 1), '2027-01-01')
  assert.equal(addDaysToDateString('2026-03-01', -1), '2026-02-28')
})

test('findNextAvailableSlot skips booked blocks without overlap', () => {
  const booked = [
    { start: 9 * 60, end: 10 * 60 },
    { start: 10 * 60 + 15, end: 11 * 60 },
  ]
  // 09:00-10:00 booked, 15m gap not enough for 30m -> jumps to 11:00-11:30
  const slot = findNextAvailableSlot(booked, 9 * 60, 30)
  assert.equal(slot.start, '11:00')
  assert.equal(slot.end, '11:30')
})

test('findNextAvailableSlot fits into a wide enough gap between blocks', () => {
  const booked = [
    { start: 9 * 60, end: 9 * 60 + 30 },
    { start: 10 * 60 + 30, end: 11 * 60 },
  ]
  const slot = findNextAvailableSlot(booked, 9 * 60, 45)
  assert.equal(slot.start, '09:30')
  assert.equal(slot.end, '10:15')
})

test('estimateFairPoints scales with duration and effort keywords', () => {
  const quick = estimateFairPoints(15, 'Stretch and organize notes')
  const deep = estimateFairPoints(60, 'System Design Architecture Deep Work')
  assert.ok(quick.recommended >= 5 && quick.recommended <= 15)
  assert.ok(deep.recommended >= 20 && deep.recommended <= 40)
  assert.ok(deep.recommended > quick.recommended)
})

test('getBoxBreathingPhase cycles cleanly through 16-second 4-4-4-4 phases', () => {
  assert.equal(getBoxBreathingPhase(0).phase, 'Inhale')
  assert.equal(getBoxBreathingPhase(0).secondsLeftInPhase, 4)
  assert.equal(getBoxBreathingPhase(5).phase, 'Hold')
  assert.equal(getBoxBreathingPhase(9).phase, 'Exhale')
  assert.equal(getBoxBreathingPhase(13).phase, 'Rest')
  assert.equal(getBoxBreathingPhase(16).phase, 'Inhale')
})

test('guard token creation, parsing, and timing-safe verification work cleanly', () => {
  const userId = '123e4567-e89b-12d3-a456-426614174000'
  const { rawToken, hash } = createGuardToken(userId)

  const parsed = parseGuardBearerToken(`Bearer ${rawToken}`)
  assert.ok(parsed)
  assert.equal(parsed.userId, userId)
  assert.equal(verifyGuardTokenHash(rawToken, hash), true)
  assert.equal(verifyGuardTokenHash(`${rawToken.slice(0, -1)}0`, hash), false)
  assert.equal(parseGuardBearerToken('Bearer invalid_token'), null)
})

test('evaluateGuardLockState enforces pass_only and quota_or_pass rules', () => {
  assert.equal(
    evaluateGuardLockState({
      enabled: true,
      ruleMode: 'pass_only',
      blockedPackagesCount: 2,
      hasActivePass: false,
      dailyPoints: 50,
    }).locked,
    true
  )
  assert.equal(
    evaluateGuardLockState({
      enabled: true,
      ruleMode: 'quota_or_pass',
      blockedPackagesCount: 2,
      hasActivePass: false,
      dailyPoints: 40,
    }).locked,
    false
  )
  assert.equal(
    evaluateGuardLockState({
      enabled: true,
      ruleMode: 'pass_only',
      blockedPackagesCount: 2,
      hasActivePass: true,
      dailyPoints: 0,
    }).locked,
    false
  )
  assert.equal(ANDROID_PACKAGE_REGEX.test('com.google.android.youtube'), true)
  assert.equal(ANDROID_PACKAGE_REGEX.test('not a package'), false)
})

test('evaluateOnTimeCombo awards 1.25x on 2nd and 1.5x on 3rd on-time quest, resets if late', () => {
  const second = evaluateOnTimeCombo({
    scheduledDate: '2026-12-08',
    localToday: '2026-12-08',
    startTime: '10:00',
    endTime: '11:00',
    currentTimeHHMM: '10:45',
    prevComboDate: '2026-12-08',
    prevComboCount: 1,
    basePoints: 20,
  })
  assert.equal(second.onTime, true)
  assert.equal(second.nextComboCount, 2)
  assert.equal(second.multiplier, 1.25)
  assert.equal(second.bonusPoints, 5)

  const third = evaluateOnTimeCombo({
    scheduledDate: '2026-12-08',
    localToday: '2026-12-08',
    startTime: '11:00',
    endTime: '12:00',
    currentTimeHHMM: '11:50',
    prevComboDate: '2026-12-08',
    prevComboCount: 2,
    basePoints: 20,
  })
  assert.equal(third.nextComboCount, 3)
  assert.equal(third.multiplier, 1.5)
  assert.equal(third.bonusPoints, 10)

  const late = evaluateOnTimeCombo({
    scheduledDate: '2026-12-08',
    localToday: '2026-12-08',
    startTime: '09:00',
    endTime: '10:00',
    currentTimeHHMM: '12:00',
    prevComboDate: '2026-12-08',
    prevComboCount: 2,
    basePoints: 20,
  })
  assert.equal(late.onTime, false)
  assert.equal(late.nextComboCount, 0)
  assert.equal(late.bonusPoints, 0)
})

test('computeGhostRivalProgress compares today against personal best day pace', () => {
  const ghost = computeGhostRivalProgress({
    dailyStats: [
      { stat_date: '2026-12-05', points_earned: 60 },
      { stat_date: '2026-12-08', points_earned: 45 },
    ],
    localToday: '2026-12-08',
    currentMinutesOfDay: 15 * 60, // midpoint of 08:00..22:00 (50% -> 30 pts)
  })
  assert.equal(ghost.bestDate, '2026-12-05')
  assert.equal(ghost.ghostTargetNow, 30)
  assert.equal(ghost.status, 'ahead')
  assert.equal(ghost.diff, 15)

  const prompt = buildProofCheckInPrompt('Study PostgreSQL Indexes')
  assert.ok(prompt.question.includes('PostgreSQL Indexes'))
  assert.equal(prompt.quickChips.length, 3)
})

test('TASKIFY_THEMES includes orange-black and validates theme ids', () => {
  assert.equal(DEFAULT_THEME_ID, 'cyber-indigo')
  assert.ok(TASKIFY_THEMES.length >= 5)
  const orangeBlack = TASKIFY_THEMES.find((t) => t.id === 'orange-black')
  assert.ok(orangeBlack, 'orange-black theme must exist')
  assert.equal(isValidThemeId('orange-black'), true)
  assert.equal(isValidThemeId('cyber-indigo'), true)
  assert.equal(isValidThemeId('unknown-theme'), false)
})

test('getLeagueProgress enforces 8 tough leagues with divisions III/II/I and clamps safely', () => {
  assert.equal(TASKIFY_LEAGUES.length, 8)
  const start = getLeagueProgress(-25)
  assert.equal(start.points, 0)
  assert.equal(start.currentLeague.id, 'iron-initiate')
  assert.equal(start.division, 'III')
  assert.equal(start.pointsToNextLeague, 300)

  const midIron = getLeagueProgress(130)
  assert.equal(midIron.currentLeague.id, 'iron-initiate')
  assert.equal(midIron.division, 'II')
  assert.equal(midIron.displayName, 'Iron Initiate II')
  assert.equal(midIron.nextLeague?.id, 'bronze-striker')
  assert.equal(midIron.pointsToNextLeague, 170)

  const plat = getLeagueProgress(6500)
  assert.equal(plat.currentLeague.id, 'platinum-tactician')
  assert.equal(plat.division, 'I')
  assert.equal(plat.nextLeague?.id, 'diamond-warden')

  const apex = getLeagueProgress(21500)
  assert.equal(apex.currentLeague.id, 'mythic-apex')
  assert.equal(apex.division, 'APEX')
  assert.equal(apex.isMaxLeague, true)
  assert.equal(apex.pointsToNextLeague, 0)
})

test('Point Loan quote (1.5x interest), debt repayment, and Store freeze state work accurately', () => {
  const q15 = calculateLoanDebtQuote(15)
  assert.equal(q15.totalOwed, 23)
  assert.equal(q15.interestFee, 8)

  const q30 = calculateLoanDebtQuote(30)
  assert.equal(q30.totalOwed, 45)
  assert.equal(q30.interestFee, 15)

  assert.equal(
    isStoreFrozenByLoan({
      principal: 30,
      interest_multiplier: 1.5,
      total_owed: 45,
      remaining_owed: 45,
      unlocked_during_loan: false,
      taken_at: '2026-12-11T00:00:00Z',
    }),
    false
  )

  assert.equal(
    isStoreFrozenByLoan({
      principal: 30,
      interest_multiplier: 1.5,
      total_owed: 45,
      remaining_owed: 25,
      unlocked_during_loan: true,
      taken_at: '2026-12-11T00:00:00Z',
    }),
    true
  )

  const partial = computeLoanRepayment(45, 20)
  assert.equal(partial.paidAmount, 20)
  assert.equal(partial.nextRemainingOwed, 25)
  assert.equal(partial.cleared, false)

  const cleared = computeLoanRepayment(25, 40)
  assert.equal(cleared.paidAmount, 25)
  assert.equal(cleared.nextRemainingOwed, 0)
  assert.equal(cleared.cleared, true)
})
