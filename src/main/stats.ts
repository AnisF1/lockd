import type { DashboardData } from '../shared/ipc'
import { dayKey } from '../shared/penalty'
import { SKILLS, type Skill } from '../shared/types'
import type { FortressDb } from './db'
import type { SessionService } from './sessionService'

function zero(): Record<Skill, number> {
  return Object.fromEntries(SKILLS.map((s) => [s, 0])) as Record<Skill, number>
}

export function dashboard(db: FortressDb, svc: SessionService, now = Date.now()): DashboardData {
  const today = dayKey(now)
  const since = dayKey(now - 83 * 86400_000)
  const weekSince = dayKey(now - 6 * 86400_000)
  const daily = db.listDaily('0000-00-00')
  const perDay = new Map<string, number>()
  const skillMinutes = zero()
  const skillMinutesWeek = zero()
  let total = 0
  for (const d of daily) {
    const min = d.ms / 60_000
    total += min
    skillMinutes[d.skill] = (skillMinutes[d.skill] ?? 0) + min
    if (d.day >= weekSince) skillMinutesWeek[d.skill] = (skillMinutesWeek[d.skill] ?? 0) + min
    if (d.day >= since) perDay.set(d.day, (perDay.get(d.day) ?? 0) + min)
  }
  const heatmap: DashboardData['heatmap'] = []
  for (let i = 83; i >= 0; i--) {
    const k = dayKey(now - i * 86400_000)
    heatmap.push({ day: k, minutes: Math.round(perDay.get(k) ?? 0) })
  }
  const history = db.listHistory()
  const sessions = db.listSessions(12)
  const pen = svc.penalty()
  const tamperRaw = db.getMeta('tamper_detected')
  const tamper = tamperRaw ? (JSON.parse(tamperRaw) as { at: number; reason: string | null }) : null
  return {
    todayMinutes: Math.round(perDay.get(today) ?? 0),
    todaySessions: sessions.filter((s) => dayKey(s.createdAt) === today).length,
    streak: svc.streak(),
    requiredMinMinutes: svc.requiredMin(),
    penaltyMinutes: pen.penaltyMinutes,
    violations: pen.violations,
    heatmap,
    skillMinutes,
    skillMinutesWeek,
    recentSessions: sessions.map((s) => ({
      id: s.id,
      createdAt: s.createdAt,
      status: s.status,
      plannedMinutes: s.plannedMinutes,
      elapsedMinutes: Math.round(s.elapsedMs / svc.snapshot().minuteMs),
      preset: s.plan.preset
    })),
    recentViolations: history
      .filter((e) => e.type === 'violation')
      .slice(-10)
      .reverse()
      .map((e) => ({ ts: e.ts, kind: String(e.payload.kind), sessionId: (e.payload.sessionId as number) ?? null })),
    tampered: tamper,
    totalMinutes: Math.round(total)
  }
}
