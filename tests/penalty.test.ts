import { describe, expect, it } from 'vitest'
import { computeStreak, penaltyAfter, replayPenalty, requiredMinimum } from '../src/shared/penalty'
import type { HistoryType } from '../src/shared/types'

const ev = (type: HistoryType, payload: Record<string, unknown> = {}, ts = 0) => ({ type, payload, ts })

describe('penalti', () => {
  it('max(L×1.25, L+30)', () => {
    expect(penaltyAfter(60)).toBe(90) // 75 vs 90
    expect(penaltyAfter(120)).toBe(150) // 150 vs 150
    expect(penaltyAfter(240)).toBe(300) // 300 vs 270
    expect(penaltyAfter(100)).toBe(130)
  })

  it('pelanggaran menaikkan minimum sesi berikutnya', () => {
    const h = [ev('session_started', { plannedMinutes: 120 }), ev('violation', { kind: 'emergency', sessionPlannedMinutes: 120 })]
    expect(requiredMinimum(h, 60)).toBe(150)
  })

  it('bertumpuk kalau terjadi lagi', () => {
    const h = [
      ev('session_started', { plannedMinutes: 120 }),
      ev('violation', { sessionPlannedMinutes: 120 }),
      ev('session_started', { plannedMinutes: 150 }),
      ev('violation', { sessionPlannedMinutes: 150 })
    ]
    expect(replayPenalty(h).penaltyMinutes).toBe(188) // 150 → max(187.5, 180) = 188
    // pelanggaran berturut-turut tanpa sesi baru tetap menumpuk dari minimum aktif
    const h2 = [...h, ev('violation', { kind: 'reboot', sessionPlannedMinutes: 150 })]
    expect(replayPenalty(h2).penaltyMinutes).toBe(235)
  })

  it('lunas setelah sesi ≥ minimum selesai normal', () => {
    const h = [
      ev('session_started', { plannedMinutes: 120 }),
      ev('violation', { sessionPlannedMinutes: 120 }),
      ev('session_started', { plannedMinutes: 150 }),
      ev('session_completed', { plannedMinutes: 150 })
    ]
    expect(requiredMinimum(h, 60)).toBe(60)
  })

  it('sesi yang lebih pendek dari minimum tidak melunasi', () => {
    const h = [ev('session_started', { plannedMinutes: 120 }), ev('violation', {}), ev('session_completed', { plannedMinutes: 100 })]
    expect(requiredMinimum(h, 60)).toBe(150)
  })
})

describe('streak', () => {
  const day = (d: number, h = 10) => new Date(2026, 11, d, h).getTime()
  it('hari berturut-turut', () => {
    const h = [ev('session_completed', {}, day(12)), ev('session_completed', {}, day(13)), ev('session_completed', {}, day(14))]
    expect(computeStreak(h, day(14, 20))).toBe(3)
    expect(computeStreak(h, day(15, 9))).toBe(3) // hari ini belum belajar, kemarin masih dihitung
    expect(computeStreak(h, day(16, 9))).toBe(0)
  })
  it('pelanggaran mereset streak ke 0', () => {
    const h = [ev('session_completed', {}, day(12)), ev('session_completed', {}, day(13)), ev('violation', {}, day(13, 15))]
    expect(computeStreak(h, day(13, 20))).toBe(0)
    const h2 = [...h, ev('session_completed', {}, day(14))]
    expect(computeStreak(h2, day(14, 20))).toBe(1)
  })
})
