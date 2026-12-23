import { num } from './i18n'
import { MAX_CYCLES, wholeMinutes } from './limits'
import { PROFILE } from './profile'
import type { PresetDef } from './profileCore'
import { SKILLS, type Block, type Plan, type PresetId, type SessionGoal, type Skill } from './types'

const FIRST = PROFILE.defaults.planSubjects[0]
export const PRESETS: PresetDef[] = PROFILE.presets

export interface PlanInput {
  preset: PresetId
  studyMin: number
  breakMin: number
  cycles: number
  skills: Skill[]
  goals?: SessionGoal[]
}

/** Maks. 8 target, masing-masing 1–120 karakter. */
export function cleanGoals(goals: unknown): SessionGoal[] {
  if (!Array.isArray(goals)) return []
  const out: SessionGoal[] = []
  for (const g of goals) {
    const text = String((g as SessionGoal)?.text ?? '').trim().slice(0, 120)
    const skill = String((g as SessionGoal)?.skill ?? FIRST)
    if (text && SKILLS.includes(skill)) out.push({ text, skill })
    if (out.length >= 8) break
  }
  return out
}

const EXAM_BLOCKS: Array<[Skill, number]> = PROFILE.examDay.blocks.map((b) => [b.subject, b.minutes])

export function buildPlan(input: PlanInput): Plan {
  const blocks: Block[] = []
  const rest = wholeMinutes(input.breakMin, 0, 0)
  if (input.preset === 'exam') {
    EXAM_BLOCKS.forEach(([skill, minutes], i) => {
      blocks.push({ kind: 'study', minutes, skill })
      if (i < EXAM_BLOCKS.length - 1 && rest > 0) blocks.push({ kind: 'break', minutes: rest })
    })
    return withGoals({ preset: 'exam', blocks }, input)
  }
  const cycles = Math.min(MAX_CYCLES, Math.max(1, Math.floor(input.cycles) || 1))
  const study = wholeMinutes(input.studyMin, 1, 1)
  for (let i = 0; i < cycles; i++) {
    const skill = input.skills[i % Math.max(1, input.skills.length)] ?? FIRST
    blocks.push({ kind: 'study', minutes: study, skill })
    if (i < cycles - 1 && rest > 0) blocks.push({ kind: 'break', minutes: rest })
  }
  return withGoals({ preset: input.preset, blocks }, input)
}

function withGoals(plan: Plan, input: PlanInput): Plan {
  const goals = cleanGoals(input.goals)
  return goals.length ? { ...plan, goals } : plan
}

export function planMinutes(plan: Plan): number {
  return plan.blocks.reduce((s, b) => s + b.minutes, 0)
}

export function studyMinutes(plan: Plan): number {
  return plan.blocks.filter((b) => b.kind === 'study').reduce((s, b) => s + b.minutes, 0)
}

/** Istirahat yang baru terpakai kurang dari ini tetap utuh saat ditunda; selebihnya tinggal sisanya. */
export const BREAK_GRACE_MINUTES = 3
/** Sisa istirahat di bawah ini tidak dipindah lagi: sebentar lagi habis dengan sendirinya. */
const MIN_BREAK_REST = 1

/**
 * Istirahat sedang berjalan lalu ditunda: berapa menit istirahat yang didapat nanti.
 * Waktu terpakai dijumlah dari semua penundaan, jadi istirahat 2 menit berkali-kali tidak menambah jatah.
 * null = sisanya terlalu sedikit untuk ditunda.
 */
export function postponedBreak(b: Block, usedMinutes: number): { minutes: number; whole: boolean; used: number; full: number } | null {
  const full = b.full ?? b.minutes
  const used = (b.used ?? 0) + usedMinutes
  if (used < BREAK_GRACE_MINUTES) return { minutes: full, whole: true, used, full }
  const rest = full - used
  return rest < MIN_BREAK_REST ? null : { minutes: rest, whole: false, used, full }
}

export interface PhaseInfo {
  index: number
  block: Block | null
  next: Block | null
  blockStartMs: number
  blockEndMs: number
  blockRemainingMs: number
  totalMs: number
  done: boolean
}

/** Fase sesi murni dari waktu berjalan (bukan jam dinding). */
export function phaseAt(plan: Plan, elapsedMs: number, minuteMs: number): PhaseInfo {
  let start = 0
  const totalMs = planMinutes(plan) * minuteMs
  for (let i = 0; i < plan.blocks.length; i++) {
    const b = plan.blocks[i]
    const end = start + b.minutes * minuteMs
    if (elapsedMs < end) {
      return {
        index: i,
        block: b,
        next: plan.blocks[i + 1] ?? null,
        blockStartMs: start,
        blockEndMs: end,
        blockRemainingMs: end - elapsedMs,
        totalMs,
        done: false
      }
    }
    start = end
  }
  return { index: plan.blocks.length, block: null, next: null, blockStartMs: totalMs, blockEndMs: totalMs, blockRemainingMs: 0, totalMs, done: true }
}

/** Waktu belajar per skill yang sudah dijalani (ms nyata). */
export function skillTimeSoFar(plan: Plan, elapsedMs: number, minuteMs: number): Partial<Record<Skill, number>> {
  const out: Partial<Record<Skill, number>> = {}
  let start = 0
  for (const b of plan.blocks) {
    const len = b.minutes * minuteMs
    const used = Math.max(0, Math.min(len, elapsedMs - start))
    if (b.kind === 'study' && b.skill && used > 0) out[b.skill] = (out[b.skill] ?? 0) + used
    start += len
  }
  return out
}

export function formatHours(minutes: number): string {
  const h = minutes / 60
  return Number.isInteger(h) ? String(h) : num(h.toFixed(1))
}
