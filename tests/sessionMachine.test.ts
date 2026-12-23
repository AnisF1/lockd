import { describe, expect, it } from 'vitest'
import { initialCtx, transition, type MachineCtx, type MachineEvent } from '../src/shared/sessionMachine'
import { buildPlan, phaseAt, planMinutes, skillTimeSoFar } from '../src/shared/plan'
import { MAX_MINUTES, minuteDigits } from '../src/shared/limits'
import { COMMITMENT_TEMPLATE } from '../src/shared/config'
import { PROFILE } from '../src/shared/profile'
import { normalizeProfile } from '../src/shared/profileCore'

const M = 1000
const plan = buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Reading', 'Writing'] })
const commit = 'Saya berkomitmen belajar IELTS selama 1,8 jam'

function run(ctx: MachineCtx, ...evs: MachineEvent[]) {
  for (const ev of evs) {
    const r = transition(ctx, ev)
    if (!r.ok) throw new Error(r.error)
    ctx = r.ctx
  }
  return ctx
}

describe('plan', () => {
  it('pomodoro 2 siklus = 50+10+50', () => {
    expect(plan.blocks.map((b) => [b.kind, b.minutes])).toEqual([['study', 50], ['break', 10], ['study', 50]])
    expect(planMinutes(plan)).toBe(110)
  })
  it('exam day mengikuti urutan L/R/W/S', () => {
    const p = buildPlan({ preset: 'exam', studyMin: 0, breakMin: 10, cycles: 0, skills: [] })
    expect(p.blocks.filter((b) => b.kind === 'study').map((b) => b.skill)).toEqual(['Listening', 'Reading', 'Writing', 'Speaking'])
  })
  it('phaseAt menghitung blok dan sisa waktu', () => {
    const p = phaseAt(plan, 55 * M, M)
    expect(p.index).toBe(1)
    expect(p.block?.kind).toBe('break')
    expect(p.blockRemainingMs).toBe(5 * M)
    expect(phaseAt(plan, 110 * M, M).done).toBe(true)
  })
})

describe('state machine', () => {
  const base = initialCtx(M, 60)

  it('alur penuh idle → planned → confirmed → studying ⇄ break → ended → idle', () => {
    let ctx = run(base, { type: 'PLAN', plan }, { type: 'CONFIRM' })
    expect(ctx.state).toBe('confirmed')
    const r = transition(ctx, { type: 'START', sessionId: 1, commitment: commit, expectedCommitment: commit })
    expect(r.ok && r.effects.map((e) => e.kind)).toEqual(['lock', 'phase-changed'])
    ctx = (r as { ctx: MachineCtx }).ctx
    expect(ctx.state).toBe('studying')
    ctx = run(ctx, { type: 'TICK', elapsedMs: 50 * M })
    expect(ctx.state).toBe('break')
    ctx = run(ctx, { type: 'TICK', elapsedMs: 60 * M })
    expect(ctx.state).toBe('studying')
    const end = transition(ctx, { type: 'TICK', elapsedMs: 110 * M })
    expect(end.ok && end.effects.some((e) => e.kind === 'time-up')).toBe(true)
    ctx = end.ctx
    expect(ctx.state).toBe('ended')
    const exit = transition(ctx, { type: 'EXIT' })
    expect(exit.ok && exit.ctx.state).toBe('idle')
    expect(exit.ok && exit.effects).toEqual([{ kind: 'unlock' }])
  })

  it('menolak transisi yang tidak valid', () => {
    expect(transition(base, { type: 'CONFIRM' }).ok).toBe(false)
    expect(transition(base, { type: 'EXIT' }).ok).toBe(false)
    expect(transition(base, { type: 'EMERGENCY_COMPLETE' }).ok).toBe(false)
    const planned = run(base, { type: 'PLAN', plan })
    expect(transition(planned, { type: 'START', sessionId: 1, commitment: commit, expectedCommitment: commit }).ok).toBe(false)
  })

  it('kalimat komitmen: Caps Lock dan spasi berlebih tidak masalah, kata yang kurang atau beda ditolak', () => {
    const ctx = run(base, { type: 'PLAN', plan }, { type: 'CONFIRM' })
    expect(transition(ctx, { type: 'START', sessionId: 1, commitment: 'saya berkomitmen', expectedCommitment: commit }).ok).toBe(false)
    expect(transition(ctx, { type: 'START', sessionId: 1, commitment: '  Saya berkomitmen  belajar IELTS selama 1,8 jam ', expectedCommitment: commit }).ok).toBe(true)
    for (const x of [commit.toUpperCase(), commit.toLowerCase(), 'sAYA BERKOMITMEN BELAJAR ielts SELAMA 1,8 JAM']) expect(transition(ctx, { type: 'START', sessionId: 1, commitment: x, expectedCommitment: commit }).ok).toBe(true)
    for (const x of ['', commit.replace('1,8', '18'), commit + ' ya']) expect(transition(ctx, { type: 'START', sessionId: 1, commitment: x, expectedCommitment: commit }).ok).toBe(false)
  })

  it('"Ubah" dari konfirmasi kembali ke idle', () => {
    const ctx = run(base, { type: 'PLAN', plan }, { type: 'CONFIRM' }, { type: 'EDIT' })
    expect(ctx.state).toBe('idle')
  })

  it('durasi di bawah minimum (penalti) ditolak', () => {
    const strict = initialCtx(M, 150)
    const r = transition(strict, { type: 'PLAN', plan })
    expect(r.ok).toBe(false)
  })

  it('waktu tidak boleh mundur', () => {
    let ctx = run(base, { type: 'PLAN', plan }, { type: 'CONFIRM' }, { type: 'START', sessionId: 1, commitment: commit, expectedCommitment: commit }, { type: 'TICK', elapsedMs: 10 * M })
    expect(transition(ctx, { type: 'TICK', elapsedMs: 5 * M }).ok).toBe(false)
  })

  it('perpanjangan diisi sendiri setelah waktu habis lalu kembali ke pilihan', () => {
    let ctx = run(base, { type: 'PLAN', plan }, { type: 'CONFIRM' }, { type: 'START', sessionId: 1, commitment: commit, expectedCommitment: commit }, { type: 'TICK', elapsedMs: 110 * M })
    for (const minutes of [0, -5, 2.5, NaN, MAX_MINUTES + 1]) expect(transition(ctx, { type: 'EXTEND', minutes }).ok).toBe(false)
    for (const minutes of [1, 7, 500, MAX_MINUTES]) expect(planMinutes(run(ctx, { type: 'EXTEND', minutes }).plan!)).toBe(110 + minutes)
    ctx = run(ctx, { type: 'EXTEND', minutes: 15 })
    expect(ctx.state).toBe('studying')
    expect(ctx.elapsedMs).toBe(110 * M)
    expect(planMinutes(ctx.plan!)).toBe(125)
    ctx = run(ctx, { type: 'TICK', elapsedMs: 125 * M })
    expect(ctx.state).toBe('ended')
  })

  it('emergency hanya saat sesi berjalan, lalu RELEASE ke idle', () => {
    let ctx = run(base, { type: 'PLAN', plan }, { type: 'CONFIRM' }, { type: 'START', sessionId: 1, commitment: commit, expectedCommitment: commit })
    const r = transition(ctx, { type: 'EMERGENCY_COMPLETE' })
    expect(r.ok && r.ctx.state).toBe('emergency')
    ctx = run(r.ctx, { type: 'RELEASE' })
    expect(ctx.state).toBe('idle')
  })

  it('RESUME menurunkan fase dari elapsed', () => {
    expect(run(base, { type: 'RESUME', plan, sessionId: 3, elapsedMs: 52 * M }).state).toBe('break')
    expect(run(base, { type: 'RESUME', plan, sessionId: 3, elapsedMs: 70 * M }).state).toBe('studying')
  })
})

describe('tunda istirahat', () => {
  const start = () => {
    const ctx = run(initialCtx(M, 60), { type: 'PLAN', plan }, { type: 'CONFIRM' })
    return run(ctx, { type: 'START', sessionId: 1, commitment: commit, expectedCommitment: commit })
  }
  it('saat belajar: istirahat berikutnya mundur N menit, total sesi bertambah N', () => {
    let ctx = run(start(), { type: 'TICK', elapsedMs: 20 * M })
    const r = transition(ctx, { type: 'POSTPONE_BREAK', minutes: 10 })
    expect(r.ok).toBe(true)
    ctx = r.ctx
    expect(ctx.state).toBe('studying')
    expect(ctx.plan!.blocks.map((b) => b.minutes)).toEqual([60, 10, 50])
    expect(phaseAt(ctx.plan!, 55 * M, M).block?.kind).toBe('study')
    expect(phaseAt(ctx.plan!, 60 * M, M).block?.kind).toBe('break')
  })
  it('saat istirahat: kembali belajar sekarang, istirahat dipindah', () => {
    let ctx = run(start(), { type: 'TICK', elapsedMs: 52 * M })
    expect(ctx.state).toBe('break')
    const r = transition(ctx, { type: 'POSTPONE_BREAK', minutes: 5 })
    expect(r.ok && r.effects).toEqual([{ kind: 'phase-changed', from: 'break', to: 'studying', blockIndex: 2 }])
    ctx = r.ctx
    expect(ctx.state).toBe('studying')
    expect(run(ctx, { type: 'TICK', elapsedMs: 57 * M - 1 }).state).toBe('studying')
    ctx = run(ctx, { type: 'TICK', elapsedMs: 57 * M })
    expect(ctx.state).toBe('break')
  })
  /** Istirahat 10 menit mulai menit ke-50; ditunda 5 menit setelah terpakai `used` menit. */
  const postponed = (used: number, from = start()) => transition(run(from, { type: 'TICK', elapsedMs: (50 + used) * M }), { type: 'POSTPONE_BREAK', minutes: 5 }).ctx
  it('baru istirahat < 3 menit: istirahat nanti tetap utuh; 3 menit atau lebih: tinggal sisanya', () => {
    const later = (used: number) => postponed(used).plan!.blocks[3]
    expect(postponed(2).plan!.blocks.map((b) => [b.kind, b.minutes])).toEqual([['study', 50], ['break', 2], ['study', 5], ['break', 10], ['study', 50]])
    expect(later(2.99).minutes).toBe(10)
    expect(later(3).minutes).toBe(7)
    expect(later(8).minutes).toBe(2)
    // belajar 5 menit mulai sekarang, berapa pun istirahat yang sudah terpakai
    expect(phaseAt(postponed(8).plan!, 58 * M, M)).toMatchObject({ index: 2, blockRemainingMs: 5 * M })
  })
  it('waktu istirahat yang terpakai dijumlah, jadi menunda berkali-kali tidak menambah jatah', () => {
    // 2 menit (utuh lagi) → belajar 5 → 2 menit lagi: totalnya 4, sisa 6
    const once = postponed(2)
    const twice = transition(run(once, { type: 'TICK', elapsedMs: 59 * M }), { type: 'POSTPONE_BREAK', minutes: 5 }).ctx
    expect(twice.plan!.blocks.filter((b) => b.kind === 'break').map((b) => b.minutes)).toEqual([2, 2, 6])
    expect(skillTimeSoFar(twice.plan!, 59 * M, M)).toEqual({ [twice.plan!.blocks[0].skill!]: 55 * M }) // istirahat tidak terhitung belajar
  })
  it('pecahan menit tetap tepat: jumlah blok sama dengan total sesi', () => {
    const ctx = postponed(4.123456)
    const [a, , b] = [ctx.plan!.blocks[1], ctx.plan!.blocks[2], ctx.plan!.blocks[3]]
    expect(a.minutes + b.minutes).toBe(10)
    expect(planMinutes(ctx.plan!)).toBe(115)
    expect(ctx.state).toBe('studying')
  })
  it('ditolak bila sisa istirahat < 1 menit, tidak ada istirahat lagi, atau di luar sesi', () => {
    const inBreak = run(start(), { type: 'TICK', elapsedMs: 59.5 * M })
    expect(transition(inBreak, { type: 'POSTPONE_BREAK', minutes: 5 }).ok).toBe(false)
    const last = run(start(), { type: 'TICK', elapsedMs: 70 * M })
    expect(transition(last, { type: 'POSTPONE_BREAK', minutes: 5 }).ok).toBe(false)
    expect(transition(initialCtx(M, 60), { type: 'POSTPONE_BREAK', minutes: 5 }).ok).toBe(false)
    expect(transition(start(), { type: 'POSTPONE_BREAK', minutes: 0 }).ok).toBe(false)
    expect(transition(start(), { type: 'POSTPONE_BREAK', minutes: NaN }).ok).toBe(false)
    expect(transition(start(), { type: 'POSTPONE_BREAK', minutes: 600 }).ok).toBe(true)
  })
})

describe('waktu belajar diisi sendiri', () => {
  const isi = (studyMin: number, breakMin: number, cycles: number, preset = 'custom') => buildPlan({ preset, studyMin, breakMin, cycles, skills: ['Reading'] })
  it('berapa pun menitnya dipakai apa adanya, dari 1 menit sampai berhari-hari', () => {
    expect(isi(1, 0, 1).blocks).toEqual([{ kind: 'study', minutes: 1, skill: 'Reading' }])
    expect(planMinutes(isi(600, 90, 3))).toBe(1980)
    expect(planMinutes(isi(MAX_MINUTES, 0, 1))).toBe(MAX_MINUTES)
    expect(isi(5, 5, 40).blocks).toHaveLength(79)
  })
  it('isian kosong atau aneh tidak pernah menghasilkan rencana rusak', () => {
    for (const x of [NaN, -3, 0, Infinity, '12' as never]) for (const b of isi(x, x, x).blocks) expect(Number.isInteger(b.minutes) && b.minutes >= 1).toBe(true)
    expect(isi(0, 0, 0, 'exam').blocks.some((b) => b.kind === 'break')).toBe(false) // istirahat 0 = tanpa istirahat
    expect([minuteDigits('1a2b'), minuteDigits('1234567'), minuteDigits('-5')]).toEqual(['12', '12345', '5'])
  })
  it('bawaannya tidak ada durasi minimum, jadi sesi 1 menit bisa direncanakan', () => {
    const min = normalizeProfile({}, {}).lock.minMinutes
    expect(min).toBe(1)
    expect(transition(initialCtx(M, min), { type: 'PLAN', plan: isi(1, 0, 1) }).ok).toBe(true)
  })
  it('kalimat komitmen sesi pendek memakai menit, bukan "0,1 jam"', () => {
    const [a, b] = PROFILE.text.commitment.split('{jam}')
    expect(COMMITMENT_TEMPLATE('2', 120)).toBe(a + '2' + b)
    const x = COMMITMENT_TEMPLATE('0,1', 5)
    expect(x.startsWith(a + '5 ')).toBe(true)
    expect(x).not.toMatch(/0,1|\{jam\}|jam$|hours$/)
  })
})
