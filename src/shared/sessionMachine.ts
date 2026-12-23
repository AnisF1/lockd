import { t } from './i18n'
import { isMinutes } from './limits'
import { phaseAt, planMinutes, postponedBreak } from './plan'
import type { Block, Plan, SessionState } from './types'

// State machine sesi:
//   idle → planned → confirmed → studying ⇄ break → ended → (idle | studying via perpanjangan)
//   studying/break → emergency → idle
// Mesin ini murni (tanpa I/O, tanpa jam). Waktu masuk lewat event TICK berisi elapsedMs
// yang diukur dengan jam monotonic oleh pemanggil.

export interface MachineCtx {
  state: SessionState
  plan: Plan | null
  sessionId: number | null
  elapsedMs: number
  minuteMs: number
  requiredMinMinutes: number
}

export type MachineEvent =
  | { type: 'PLAN'; plan: Plan }
  | { type: 'EDIT' }
  | { type: 'CONFIRM' }
  | { type: 'START'; sessionId: number; commitment: string; expectedCommitment: string }
  | { type: 'TICK'; elapsedMs: number }
  | { type: 'EXTEND'; minutes: number }
  | { type: 'POSTPONE_BREAK'; minutes: number }
  | { type: 'EXIT' }
  | { type: 'EMERGENCY_COMPLETE' }
  | { type: 'ABORT' }
  | { type: 'RELEASE' }
  | { type: 'RESUME'; plan: Plan; sessionId: number; elapsedMs: number }

export type MachineEffect =
  | { kind: 'lock' }
  | { kind: 'unlock' }
  | { kind: 'phase-changed'; from: SessionState; to: SessionState; blockIndex: number }
  | { kind: 'time-up' }

export type TransitionResult = { ok: true; ctx: MachineCtx; effects: MachineEffect[] } | { ok: false; error: string; ctx: MachineCtx }

export const LOCKED_STATES: ReadonlySet<SessionState> = new Set(['studying', 'break', 'ended'])

export function initialCtx(minuteMs: number, requiredMinMinutes: number): MachineCtx {
  return { state: 'idle', plan: null, sessionId: null, elapsedMs: 0, minuteMs, requiredMinMinutes }
}

function fail(ctx: MachineCtx, error: string): TransitionResult {
  return { ok: false, error, ctx }
}

function derive(plan: Plan, elapsedMs: number, minuteMs: number): SessionState {
  const p = phaseAt(plan, elapsedMs, minuteMs)
  if (p.done) return 'ended'
  return p.block!.kind === 'break' ? 'break' : 'studying'
}

/** Spasi berlebih dan huruf besar/kecil (Caps Lock) tidak dipermasalahkan; kata-katanya tetap harus sama. */
export function sameCommitment(a: string, b: string): boolean {
  const rapi = (s: string) => s.trim().replace(/\s+/g, ' ').toLowerCase()
  return rapi(a) === rapi(b)
}

export function transition(ctx: MachineCtx, ev: MachineEvent): TransitionResult {
  switch (ev.type) {
    case 'PLAN': {
      if (ctx.state !== 'idle' && ctx.state !== 'planned') return fail(ctx, t('PLAN nggak valid dari {state}', { state: ctx.state }))
      if (!ev.plan.blocks.length || ev.plan.blocks[0].kind !== 'study') return fail(ctx, t('Rencana harus mulai dari blok belajar'))
      const total = planMinutes(ev.plan)
      if (total < ctx.requiredMinMinutes) return fail(ctx, t('Durasi minimum sekarang {requiredMinMinutes} menit', { requiredMinMinutes: ctx.requiredMinMinutes }))
      return { ok: true, ctx: { ...ctx, state: 'planned', plan: ev.plan }, effects: [] }
    }
    case 'EDIT': {
      if (ctx.state !== 'planned' && ctx.state !== 'confirmed') return fail(ctx, t('EDIT nggak valid dari {state}', { state: ctx.state }))
      return { ok: true, ctx: { ...ctx, state: 'idle' }, effects: [] }
    }
    case 'CONFIRM': {
      if (ctx.state !== 'planned') return fail(ctx, t('CONFIRM nggak valid dari {state}', { state: ctx.state }))
      return { ok: true, ctx: { ...ctx, state: 'confirmed' }, effects: [] }
    }
    case 'START': {
      if (ctx.state !== 'confirmed' || !ctx.plan) return fail(ctx, t('START nggak valid dari {state}', { state: ctx.state }))
      if (!sameCommitment(ev.commitment, ev.expectedCommitment)) return fail(ctx, t('Kalimat janjinya belum sama'))
      return {
        ok: true,
        ctx: { ...ctx, state: 'studying', sessionId: ev.sessionId, elapsedMs: 0 },
        effects: [{ kind: 'lock' }, { kind: 'phase-changed', from: 'confirmed', to: 'studying', blockIndex: 0 }]
      }
    }
    case 'RESUME': {
      if (ctx.state !== 'idle') return fail(ctx, t('RESUME nggak valid dari {state}', { state: ctx.state }))
      const state = derive(ev.plan, ev.elapsedMs, ctx.minuteMs)
      return { ok: true, ctx: { ...ctx, state, plan: ev.plan, sessionId: ev.sessionId, elapsedMs: ev.elapsedMs }, effects: [{ kind: 'lock' }] }
    }
    case 'TICK': {
      if (ctx.state !== 'studying' && ctx.state !== 'break') return { ok: true, ctx, effects: [] }
      if (ev.elapsedMs < ctx.elapsedMs) return fail(ctx, t('Waktu nggak boleh mundur'))
      const plan = ctx.plan!
      const next = derive(plan, ev.elapsedMs, ctx.minuteMs)
      const effects: MachineEffect[] = []
      if (next !== ctx.state) {
        effects.push({ kind: 'phase-changed', from: ctx.state, to: next, blockIndex: phaseAt(plan, ev.elapsedMs, ctx.minuteMs).index })
        if (next === 'ended') effects.push({ kind: 'time-up' })
      }
      return { ok: true, ctx: { ...ctx, state: next, elapsedMs: ev.elapsedMs }, effects }
    }
    case 'EXTEND': {
      if (ctx.state !== 'ended' || !ctx.plan) return fail(ctx, t('Tambah waktu cuma bisa setelah waktunya habis'))
      if (!isMinutes(ev.minutes)) return fail(ctx, t('Isi tambahan waktunya pakai angka menit, mulai dari 1'))
      const last = [...ctx.plan.blocks].reverse().find((b) => b.kind === 'study')
      // Mulai perpanjangan tepat di akhir rencana lama, berapa pun waktu yang lewat saat menunggu pilihan.
      const oldTotal = planMinutes(ctx.plan) * ctx.minuteMs
      const plan: Plan = { ...ctx.plan, blocks: [...ctx.plan.blocks, { kind: 'study', minutes: ev.minutes, skill: last?.skill, extension: true }] }
      return {
        ok: true,
        ctx: { ...ctx, state: 'studying', plan, elapsedMs: oldTotal },
        effects: [{ kind: 'phase-changed', from: 'ended', to: 'studying', blockIndex: plan.blocks.length - 1 }]
      }
    }
    case 'POSTPONE_BREAK': {
      // Saat belajar: blok belajar tepat sebelum istirahat berikutnya diperpanjang N menit.
      // Saat istirahat: belajar lagi N menit mulai sekarang, lalu istirahat utuh atau sisanya (lihat postponedBreak).
      if ((ctx.state !== 'studying' && ctx.state !== 'break') || !ctx.plan) return fail(ctx, t('Istirahat cuma bisa ditunda pas sesi jalan'))
      const m = Math.round(ev.minutes)
      if (!isMinutes(m)) return fail(ctx, t('Isi lama nundanya pakai angka menit, mulai dari 1'))
      const ph = phaseAt(ctx.plan, ctx.elapsedMs, ctx.minuteMs)
      const breakIdx = ctx.state === 'break' ? ph.index : ctx.plan.blocks.findIndex((b, i) => i > ph.index && b.kind === 'break')
      if (breakIdx < 0) return fail(ctx, t('Nggak ada istirahat lagi di sesi ini'))
      const study = ctx.plan.blocks[breakIdx - 1]
      if (study?.kind !== 'study') return fail(ctx, t('Rencana nggak valid'))
      const longer: Block = { ...study, minutes: study.minutes + m }
      let blocks: Block[] = ctx.plan.blocks.map((b) => (b === study ? longer : b))
      if (ctx.state === 'break') {
        // Dibulatkan ke 1/256 menit (±0,2 dtk): pecahan biner, jadi jumlah semua blok tetap tepat.
        const taken = Math.floor(((ctx.elapsedMs - ph.blockStartMs) / ctx.minuteMs) * 256) / 256
        const br = ctx.plan.blocks[breakIdx]
        const later = postponedBreak(br, taken)
        if (!later) return fail(ctx, t('Sisa istirahatmu kurang dari 1 menit, jadi nggak bisa ditunda lagi'))
        const rest: Block = { kind: 'break', minutes: later.minutes, full: later.full, used: later.used }
        const before = ctx.plan.blocks.slice(0, breakIdx)
        const after = ctx.plan.blocks.slice(breakIdx + 1)
        blocks = taken > 0 ? [...before, { kind: 'break', minutes: taken }, { kind: 'study', minutes: m, skill: study.skill }, rest, ...after] : [...before.slice(0, -1), longer, rest, ...after]
      }
      const plan: Plan = { ...ctx.plan, blocks }
      const next = derive(plan, ctx.elapsedMs, ctx.minuteMs)
      const effects: MachineEffect[] = next !== ctx.state ? [{ kind: 'phase-changed', from: ctx.state, to: next, blockIndex: phaseAt(plan, ctx.elapsedMs, ctx.minuteMs).index }] : []
      return { ok: true, ctx: { ...ctx, plan, state: next }, effects }
    }
    case 'EXIT': {
      if (ctx.state !== 'ended') return fail(ctx, t('Keluar biasa cuma bisa setelah waktu sesi habis'))
      return { ok: true, ctx: { ...ctx, state: 'idle', plan: null, sessionId: null, elapsedMs: 0 }, effects: [{ kind: 'unlock' }] }
    }
    case 'EMERGENCY_COMPLETE':
    case 'ABORT': {
      if (ctx.state !== 'studying' && ctx.state !== 'break') return fail(ctx, t('{type} cuma bisa pas sesi jalan', { type: ev.type }))
      return { ok: true, ctx: { ...ctx, state: 'emergency' }, effects: [{ kind: 'unlock' }] }
    }
    case 'RELEASE': {
      if (ctx.state !== 'emergency') return fail(ctx, t('RELEASE cuma dari emergency'))
      return { ok: true, ctx: { ...ctx, state: 'idle', plan: null, sessionId: null, elapsedMs: 0 }, effects: [] }
    }
  }
}
