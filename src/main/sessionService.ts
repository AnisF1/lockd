import { t } from '../shared/i18n'
import { EventEmitter } from 'node:events'
import { COMMITMENT_TEMPLATE, IS_DEV, MINUTE_MS, WATCHDOG_GRACE_MS } from '../shared/config'
import { MonotonicStopwatch, type MonoNow } from '../shared/clock'
import { exitRules, type ExitMode } from '../shared/exitMode'
import { computeStreak, dayKey, replayPenalty, requiredMinimum } from '../shared/penalty'
import { formatHours, phaseAt, planMinutes, skillTimeSoFar } from '../shared/plan'
import { LOCKED_STATES, initialCtx, transition, type MachineCtx, type MachineEffect, type MachineEvent } from '../shared/sessionMachine'
import type { Plan, SessionSnapshot, Skill, ViolationKind } from '../shared/types'
import type { FortressDb } from './db'
import type { EmergencyRecord } from './emergencyFlow'

export interface LockController {
  engage(): Promise<void>
  release(): Promise<{ ok: boolean; diffs: string[] }>
  /** Dipanggil saat start bila tidak ada sesi aktif: pulihkan sisa snapshot dari crash sebelumnya. */
  recoverIfNeeded(): Promise<{ ok: boolean; restored: boolean; diffs: string[] }>
  /** Istirahat: komputer bebas dipakai (kunci dijeda, sesi & autostart tetap). false = kunci lagi. */
  setBreak(on: boolean): Promise<void>
}

export interface SessionDeps {
  db: FortressDb
  lock: LockController
  monoNow?: MonoNow
  wallNow?: () => number
  /** Waktu boot OS (ms epoch). */
  bootTime?: () => number
  minuteMs?: number
  log?: (m: string) => void
  /** Event pemulihan dari PEMULIHAN_SISTEM.bat yang belum diproses. */
  takeRecoveryEvents?: () => Array<{ ts: number }>
  /** Waktu Lockd sengaja memulai ulang dirinya (pemulihan proses), sekali baca. null = tidak ada. */
  takePlannedRestart?: () => number | null
}

/** Restart pemulihan dianggap insiden walau jedanya panjang (mis. laptop sleep saat dimulai ulang). */
export const PLANNED_RESTART_VALID_MS = 30 * 60_000

export interface ResumeInfo {
  resumed: boolean
  violation: ViolationKind | null
  incident: string | null
}

const CHECKPOINT_MS = 2000

export class SessionService extends EventEmitter {
  private ctx: MachineCtx
  private stopwatch: MonotonicStopwatch
  private readonly monoNow: MonoNow
  private readonly wallNow: () => number
  private readonly bootTime: () => number
  private readonly minuteMs: number
  private readonly log: (m: string) => void
  private lastCheckpointMono = 0
  private lastCheckpointElapsed = 0
  private timer: NodeJS.Timeout | null = null
  private busy = false
  /** Detik yang terakhir dikirim ke layar (lihat tick). */
  private shown = ''

  constructor(private readonly deps: SessionDeps) {
    super()
    this.monoNow = deps.monoNow ?? (() => performance.now())
    this.wallNow = deps.wallNow ?? (() => Date.now())
    this.bootTime = deps.bootTime ?? (() => Date.now() - 0)
    this.minuteMs = deps.minuteMs ?? MINUTE_MS
    this.log = deps.log ?? (() => {})
    this.ctx = initialCtx(this.minuteMs, this.requiredMin())
    this.stopwatch = new MonotonicStopwatch(0, this.monoNow)
  }

  get db(): FortressDb {
    return this.deps.db
  }

  requiredMin(): number {
    return requiredMinimum(this.deps.db.listHistory(), this.deps.db.getSettings().baseMinMinutes)
  }

  /** Database yang tidak terbaca (disk bermasalah) tidak boleh menahan layar waktu habis atau pelepasan kunci. */
  private refreshMin(): void {
    this.quiet('syarat waktu minimal', () => (this.ctx = { ...this.ctx, requiredMinMinutes: this.requiredMin() }))
  }

  /** Tidak bisa berubah selama sesi: pengaturan terkunci sampai sesi selesai. */
  private exitMode(): ExitMode {
    return exitRules(this.deps.db.settingsSnapshot().exitMode).mode
  }

  streak(): number {
    return computeStreak(this.deps.db.listHistory(), this.wallNow())
  }

  penalty() {
    return replayPenalty(this.deps.db.listHistory())
  }

  get state() {
    return this.ctx.state
  }

  get locked(): boolean {
    return LOCKED_STATES.has(this.ctx.state)
  }

  expectedCommitment(plan: Plan | null = this.ctx.plan): string {
    const n = plan ? planMinutes(plan) : 0
    return COMMITMENT_TEMPLATE(formatHours(n), n)
  }

  snapshot(): SessionSnapshot {
    const plan = this.ctx.plan
    const elapsed = this.ctx.state === 'studying' || this.ctx.state === 'break' ? this.stopwatch.elapsed() : this.ctx.elapsedMs
    const ph = plan ? phaseAt(plan, elapsed, this.minuteMs) : null
    return {
      state: this.ctx.state,
      sessionId: this.ctx.sessionId,
      plan,
      elapsedMs: elapsed,
      totalMs: ph?.totalMs ?? 0,
      blockIndex: ph?.index ?? 0,
      blockRemainingMs: ph?.blockRemainingMs ?? 0,
      nextBlock: ph?.next ?? null,
      currentBlock: ph?.block ?? null,
      minuteMs: this.minuteMs,
      locked: this.locked,
      requiredMinMinutes: this.ctx.requiredMinMinutes,
      penalized: this.ctx.requiredMinMinutes > this.deps.db.settingsSnapshot().baseMinMinutes,
      exitMode: this.exitMode(),
      isDev: IS_DEV
    }
  }

  private apply(ev: MachineEvent): MachineEffect[] {
    const r = transition(this.ctx, ev)
    if (!r.ok) throw new Error(r.error)
    const from = this.ctx.state
    this.ctx = r.ctx
    if (from !== this.ctx.state) this.log(`state: ${from} → ${this.ctx.state} (${ev.type})`)
    return r.effects
  }

  private emitState(): void {
    this.shown = ''
    this.emit('state', this.snapshot())
  }

  /**
   * Penulisan riwayat yang gagal (disk penuh, disk tua yang bermasalah) dicatat di log, tidak menghentikan alur: istirahat
   * tetap datang, waktu habis tetap tampil, dan yang terpenting kunci selalu bisa dilepas.
   */
  private quiet(what: string, fn: () => void): void {
    try {
      fn()
    } catch (e) {
      this.log(`${what} gagal disimpan: ${(e as Error).message}`)
    }
  }

  // ------------------------------------------------------------------ startup

  /** Dipanggil sekali saat app start. Melanjutkan sesi aktif atau memulihkan sistem. */
  async init(): Promise<ResumeInfo> {
    const db = this.deps.db
    const verdict = db.verifyHistory()
    if (!verdict.valid && db.getMeta('tamper_detected') == null) {
      db.setMeta('tamper_detected', JSON.stringify({ at: this.wallNow(), brokenAt: verdict.brokenAt, reason: verdict.reason }))
      this.log(`RIWAYAT DIMANIPULASI: ${verdict.reason} (entri ${verdict.brokenAt})`)
    }

    let active = db.getActiveSession()
    const recovery = this.deps.takeRecoveryEvents?.() ?? []
    if (recovery.length && active) {
      // PEMULIHAN_SISTEM.bat dijalankan saat sesi aktif → pelanggaran, sesi dihentikan.
      this.recordViolation('recovery_script', active.id, active.plannedMinutes, { recoveryAt: recovery[0].ts })
      db.setSessionStatus(active.id, 'aborted', this.wallNow())
      active = null
    }

    this.ctx = initialCtx(this.minuteMs, this.requiredMin())
    if (!active) {
      const rec = await this.deps.lock.recoverIfNeeded()
      if (rec.restored) this.log(`startup: sisa kunci dipulihkan ok=${rec.ok} ${rec.diffs.join(', ')}`)
      this.emitState()
      return { resumed: false, violation: null, incident: null }
    }

    // Sesi aktif ditemukan → proses sebelumnya mati tidak wajar. Tentukan jenisnya.
    const now = this.wallNow()
    const hb = active.heartbeatAt ?? active.startedAt ?? now
    let violation: ViolationKind | null = null
    let incident: string | null = null
    const planned = this.deps.takePlannedRestart?.() ?? null
    if (this.bootTime() > hb) {
      violation = 'reboot'
    } else if (planned != null && planned >= hb - 60_000 && now - planned <= PLANNED_RESTART_VALID_MS) {
      // Lockd sendiri yang keluar untuk memulihkan proses halaman: bukan pelanggaran.
      incident = 'self_heal'
    } else if (now - hb > WATCHDOG_GRACE_MS) {
      violation = 'abnormal_exit'
    } else {
      incident = 'watchdog_restart'
    }
    if (violation && !exitRules(this.exitMode()).violation) {
      incident = violation
      violation = null
    }
    if (violation) this.recordViolation(violation, active.id, active.plannedMinutes, { gapMs: now - hb })
    if (incident) db.appendHistory('incident', { kind: incident, sessionId: active.id, gapMs: now - hb }, now)

    this.apply({ type: 'RESUME', plan: active.plan, sessionId: active.id, elapsedMs: active.elapsedMs })
    this.stopwatch = new MonotonicStopwatch(active.elapsedMs, this.monoNow)
    this.lastCheckpointElapsed = active.elapsedMs
    if (this.ctx.state === 'ended') {
      // Waktu sudah habis tepat sebelum mati: tandai selesai seperti biasa.
      this.onTimeUp()
    } else {
      this.stopwatch.start()
    }
    await this.deps.lock.engage()
    if (this.ctx.state === 'break') await this.deps.lock.setBreak(true)
    this.emitState()
    this.log(`resume: sesi #${active.id} elapsed=${active.elapsedMs}ms violation=${violation} incident=${incident}`)
    return { resumed: true, violation, incident }
  }

  private recordViolation(kind: ViolationKind, sessionId: number | null, plannedMinutes: number, extra: Record<string, unknown> = {}): void {
    const mode = this.exitMode()
    // Mode 'santai': dicatat sebagai insiden, tanpa akibat ke streak dan sesi berikutnya.
    const type = exitRules(mode).violation ? 'violation' : 'incident'
    this.deps.db.appendHistory(type, { kind, sessionId, sessionPlannedMinutes: plannedMinutes, mode, ...extra }, this.wallNow())
    this.log(`${type === 'violation' ? 'PELANGGARAN' : 'insiden'}: ${kind} sesi #${sessionId} (mode ${mode})`)
  }

  // ------------------------------------------------------------------ alur planner

  plan(plan: Plan): SessionSnapshot {
    this.refreshMin()
    if (this.ctx.state === 'planned') this.apply({ type: 'EDIT' })
    this.apply({ type: 'PLAN', plan })
    this.emitState()
    return this.snapshot()
  }

  edit(): SessionSnapshot {
    this.apply({ type: 'EDIT' })
    this.emitState()
    return this.snapshot()
  }

  confirm(): SessionSnapshot {
    this.apply({ type: 'CONFIRM' })
    this.emitState()
    return this.snapshot()
  }

  async start(commitment: string): Promise<SessionSnapshot> {
    if (this.ctx.state !== 'confirmed' || !this.ctx.plan) throw new Error(t('Sesinya belum dikonfirmasi'))
    const expected = this.expectedCommitment()
    const plan = this.ctx.plan
    const minutes = planMinutes(plan)
    // Validasi kalimat dulu (tanpa efek samping), baru buat baris sesi.
    const probe = transition(this.ctx, { type: 'START', sessionId: -1, commitment, expectedCommitment: expected })
    if (!probe.ok) throw new Error(probe.error)
    const id = this.deps.db.createSession(plan, minutes, this.wallNow())
    this.apply({ type: 'START', sessionId: id, commitment, expectedCommitment: expected })
    this.quiet('mulai sesi', () => this.deps.db.appendHistory('session_started', { sessionId: id, plannedMinutes: minutes, preset: plan.preset, blocks: plan.blocks.length, dev: IS_DEV }, this.wallNow()))
    this.stopwatch = new MonotonicStopwatch(0, this.monoNow)
    this.stopwatch.start()
    this.lastCheckpointElapsed = 0
    this.lastCheckpointMono = this.monoNow()
    await this.deps.lock.engage()
    this.emitState()
    return this.snapshot()
  }

  // ------------------------------------------------------------------ tick

  startTicking(intervalMs = 250): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), intervalMs)
  }

  stopTicking(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  tick(): void {
    if (this.busy) return
    if (this.ctx.state !== 'studying' && this.ctx.state !== 'break') return
    const elapsed = this.stopwatch.elapsed()
    const effects = this.apply({ type: 'TICK', elapsedMs: elapsed })
    const now = this.monoNow()
    if (now - this.lastCheckpointMono >= CHECKPOINT_MS || effects.length) this.quiet('waktu belajar', () => this.checkpoint())
    this.handleEffects(effects)
    // Semua jendela menggambar ulang setiap kali menerima status, jadi dikirim hanya saat angka detiknya berganti
    // (di build dev satu menit rencana hanya satu detik, jadi dikirim lebih sering).
    const step = Math.min(1000, Math.max(250, this.minuteMs / 60))
    const ph = this.ctx.plan ? phaseAt(this.ctx.plan, elapsed, this.minuteMs) : null
    const shown = `${this.ctx.state}:${Math.floor(elapsed / step)}:${Math.ceil((ph?.blockRemainingMs ?? 0) / step)}`
    if (!effects.length && shown === this.shown) return
    this.emitState()
    this.shown = shown
  }

  private handleEffects(effects: MachineEffect[]): void {
    for (const e of effects) {
      if (e.kind === 'phase-changed') {
        this.emit('phase', e)
        if (e.to === 'break') void this.deps.lock.setBreak(true)
        else if (e.from === 'break') void this.deps.lock.setBreak(false)
      }
      if (e.kind === 'time-up') this.onTimeUp()
    }
  }

  /** Tunda istirahat berikutnya (atau yang sedang berjalan) sebanyak N menit. */
  postponeBreak(minutes: number): SessionSnapshot {
    const id = this.ctx.sessionId
    if (this.ctx.state === 'studying' || this.ctx.state === 'break') this.ctx = { ...this.ctx, elapsedMs: this.stopwatch.elapsed() }
    const effects = this.apply({ type: 'POSTPONE_BREAK', minutes })
    const plan = this.ctx.plan
    if (id != null && plan)
      this.quiet('tunda istirahat', () => {
        this.deps.db.updatePlan(id, plan, this.deps.db.getSession(id)?.plannedMinutes ?? planMinutes(plan))
        this.deps.db.appendHistory('break_postponed', { sessionId: id, minutes: Math.round(minutes) }, this.wallNow())
      })
    this.handleEffects(effects)
    this.emitState()
    return this.snapshot()
  }

  checkpoint(): void {
    const id = this.ctx.sessionId
    if (id == null || !this.ctx.plan) return
    const elapsed = Math.min(this.stopwatch.elapsed(), planMinutes(this.ctx.plan) * this.minuteMs)
    this.deps.db.checkpoint(id, elapsed, this.wallNow())
    // Statistik per skill: tambahkan selisih waktu belajar sejak checkpoint terakhir.
    const before = skillTimeSoFar(this.ctx.plan, this.lastCheckpointElapsed, this.minuteMs)
    const after = skillTimeSoFar(this.ctx.plan, elapsed, this.minuteMs)
    const day = dayKey(this.wallNow())
    for (const [skill, ms] of Object.entries(after)) {
      // Dev: skala ke menit nyata agar statistik tidak bias (1 dtk = 1 "menit rencana").
      const delta = (ms ?? 0) - (before[skill as Skill] ?? 0)
      this.deps.db.addDaily(day, skill as Skill, (delta * 60_000) / this.minuteMs)
    }
    this.lastCheckpointElapsed = elapsed
    this.lastCheckpointMono = this.monoNow()
  }

  private onTimeUp(): void {
    const id = this.ctx.sessionId
    if (id == null || !this.ctx.plan) return
    const plan = this.ctx.plan
    this.stopwatch.pause()
    this.quiet('waktu belajar', () => this.checkpoint())
    this.quiet('sesi selesai', () => {
      const row = this.deps.db.getSession(id)
      this.deps.db.setSessionStatus(id, 'completed', this.wallNow())
      if (this.deps.db.listHistory().some((e) => e.type === 'session_completed' && e.payload.sessionId === id)) return
      this.deps.db.appendHistory('session_completed', { sessionId: id, plannedMinutes: row?.plannedMinutes ?? planMinutes(plan), totalMinutes: Math.round(planMinutes(plan)) }, this.wallNow())
    })
    this.refreshMin()
    this.emit('time-up', this.snapshot())
  }

  // ------------------------------------------------------------------ setelah waktu habis

  extend(minutes: number): SessionSnapshot {
    const id = this.ctx.sessionId
    this.apply({ type: 'EXTEND', minutes })
    this.stopwatch = new MonotonicStopwatch(this.ctx.elapsedMs, this.monoNow)
    this.stopwatch.start()
    this.lastCheckpointElapsed = this.ctx.elapsedMs
    const plan = this.ctx.plan
    if (id != null && plan)
      this.quiet('tambah waktu', () => {
        this.deps.db.updatePlan(id, plan, this.deps.db.getSession(id)?.plannedMinutes ?? planMinutes(plan))
        this.deps.db.setSessionStatus(id, 'active')
        this.deps.db.checkpoint(id, this.ctx.elapsedMs, this.wallNow())
        this.deps.db.appendHistory('session_extended', { sessionId: id, minutes }, this.wallNow())
      })
    this.emitState()
    return this.snapshot()
  }

  async exit(): Promise<{ ok: boolean; diffs: string[] }> {
    const id = this.ctx.sessionId
    this.apply({ type: 'EXIT' })
    if (id != null)
      this.quiet('keluar sesi', () => {
        this.deps.db.setSessionStatus(id, 'exited', this.wallNow())
        this.deps.db.markCleanShutdown(id)
        this.deps.db.appendHistory('session_exited', { sessionId: id }, this.wallNow())
      })
    const rep = await this.deps.lock.release()
    this.refreshMin()
    this.emitState()
    return rep
  }

  /** Hitung mundur keluar selesai: catat sesuai mode (pelanggaran, atau keluar lebih awal), lepas kunci. */
  async emergencyExit(data: EmergencyRecord): Promise<{ ok: boolean; diffs: string[] }> {
    const id = this.ctx.sessionId
    this.busy = true
    try {
      this.quiet('waktu belajar', () => this.checkpoint())
      this.apply({ type: 'EMERGENCY_COMPLETE' })
      this.stopwatch.pause()
      const elapsedMinutes = Math.round(this.stopwatch.elapsed() / this.minuteMs)
      const violation = exitRules(data.mode).violation
      // Status sesi ditulis terpisah dari riwayat: bila satu gagal, yang lain tetap mencegah sesi ini dilanjutkan lagi.
      if (id != null) this.quiet('status sesi', () => this.deps.db.setSessionStatus(id, violation ? 'emergency' : 'stopped', this.wallNow()))
      this.quiet('keluar darurat', () => {
        const plannedMinutes = (id != null ? this.deps.db.getSession(id)?.plannedMinutes : null) ?? 0
        if (violation) this.recordViolation('emergency', id, plannedMinutes, { ...data, elapsedMinutes })
        else this.deps.db.appendHistory('session_exited', { sessionId: id, early: true, mode: data.mode, plannedMinutes, elapsedMinutes }, this.wallNow())
      })
      const rep = await this.deps.lock.release()
      this.apply({ type: 'RELEASE' })
      this.refreshMin()
      this.emitState()
      return rep
    } finally {
      this.busy = false
    }
  }

  /** Khusus build dev (dipanggil hanya dari cabang `if (__DEV_BUILD__)`). */
  async devExit(): Promise<{ ok: boolean; diffs: string[] }> {
    const id = this.ctx.sessionId
    if (id != null)
      this.quiet('keluar dev', () => {
        this.checkpoint()
        this.deps.db.setSessionStatus(id, 'exited', this.wallNow())
        this.deps.db.markCleanShutdown(id)
        this.deps.db.appendHistory('dev_exit', { sessionId: id }, this.wallNow())
      })
    this.stopwatch.pause()
    this.ctx = initialCtx(this.minuteMs, this.requiredMin())
    const rep = await this.deps.lock.release()
    this.emitState()
    return rep
  }
}
