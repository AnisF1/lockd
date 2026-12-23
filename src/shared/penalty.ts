import type { HistoryEntry } from './types'

// Aturan penalti (dihitung ulang dari riwayat hash-chain, jadi tidak bisa diakali dengan
// mengubah satu angka di database):
//   setelah pelanggaran: minimum = max(L × 1.25, L + 30), dengan L = sesi terakhir
//   (atau minimum penalti yang sedang aktif bila lebih besar → bertumpuk).
//   Mode keluar 'ketat' hanya mereset streak; mode 'santai' tidak pernah mencatat pelanggaran.
//   Penalti lunas setelah satu sesi dengan durasi rencana ≥ minimum selesai normal.

export function penaltyAfter(lastMinutes: number): number {
  return Math.ceil(Math.max(lastMinutes * 1.25, lastMinutes + 30))
}

export interface PenaltyState {
  lastSessionMinutes: number
  penaltyMinutes: number
  violations: number
}

export function replayPenalty(entries: readonly Pick<HistoryEntry, 'type' | 'payload'>[]): PenaltyState {
  let lastSessionMinutes = 0
  let penaltyMinutes = 0
  let violations = 0
  for (const e of entries) {
    const p = e.payload as Record<string, unknown>
    if (e.type === 'session_started') {
      lastSessionMinutes = Number(p.plannedMinutes) || 0
    } else if (e.type === 'violation') {
      violations++
      if (p.mode === 'ketat') continue
      const L = Math.max(lastSessionMinutes, Number(p.sessionPlannedMinutes) || 0, penaltyMinutes)
      penaltyMinutes = penaltyAfter(L)
    } else if (e.type === 'session_completed') {
      const planned = Number(p.plannedMinutes) || 0
      if (penaltyMinutes > 0 && planned >= penaltyMinutes) penaltyMinutes = 0
    }
  }
  return { lastSessionMinutes, penaltyMinutes, violations }
}

export function requiredMinimum(entries: readonly Pick<HistoryEntry, 'type' | 'payload'>[], baseMinMinutes: number): number {
  return Math.max(baseMinMinutes, replayPenalty(entries).penaltyMinutes)
}

/** Kunci tanggal lokal YYYY-MM-DD. */
export function dayKey(ts: number): string {
  const d = new Date(ts)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function prevDay(key: string): string {
  const [y, m, d] = key.split('-').map(Number)
  return dayKey(new Date(y, m - 1, d - 1, 12).getTime())
}

/** Streak = jumlah hari berturut-turut (berakhir hari ini atau kemarin) dengan ≥1 sesi selesai,
 *  dihitung hanya setelah pelanggaran terakhir (pelanggaran mereset streak ke 0). */
export function computeStreak(entries: readonly Pick<HistoryEntry, 'type' | 'ts'>[], now: number): number {
  let lastViolationTs = -Infinity
  for (const e of entries) if (e.type === 'violation') lastViolationTs = Math.max(lastViolationTs, e.ts)
  const days = new Set<string>()
  for (const e of entries) if (e.type === 'session_completed' && e.ts > lastViolationTs) days.add(dayKey(e.ts))
  let cursor = dayKey(now)
  if (!days.has(cursor)) cursor = prevDay(cursor)
  let streak = 0
  while (days.has(cursor)) {
    streak++
    cursor = prevDay(cursor)
  }
  return streak
}
