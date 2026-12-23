import { afterEach, describe, expect, it, vi } from 'vitest'
import { MonotonicCountdown, MonotonicStopwatch } from '../src/shared/clock'
import { buildPlan } from '../src/shared/plan'
import { SessionService, type LockController } from '../src/main/sessionService'
import { FakeMono, tempDb } from './helpers'

const noLock: LockController = {
  async engage() {},
  async release() { return { ok: true, diffs: [] } },
  async recoverIfNeeded() { return { ok: true, restored: false, diffs: [] } },
  async setBreak() {}
}

afterEach(() => vi.useRealTimers())

describe('kebal terhadap perubahan jam sistem', () => {
  it('stopwatch hanya memakai jam monotonic', () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date(2026, 11, 15, 10))
    const mono = new FakeMono()
    const sw = new MonotonicStopwatch(5000, mono.now)
    sw.start()
    mono.advance(1000)
    vi.setSystemTime(new Date(2030, 0, 1)) // jam dimajukan 3 tahun
    expect(sw.elapsed()).toBe(6000)
    vi.setSystemTime(new Date(2000, 0, 1)) // jam dimundurkan
    mono.advance(500)
    expect(sw.elapsed()).toBe(6500)
  })

  it('hitung mundur emergency tidak bisa dipercepat lewat jam sistem', () => {
    vi.useFakeTimers()
    const mono = new FakeMono()
    const cd = new MonotonicCountdown(15 * 60_000, mono.now)
    vi.setSystemTime(Date.now() + 24 * 3600_000)
    expect(cd.remaining()).toBe(15 * 60_000)
    expect(cd.done()).toBe(false)
    mono.advance(15 * 60_000)
    expect(cd.done()).toBe(true)
  })

  it('sesi tidak selesai lebih cepat ketika jam dinding dimajukan', async () => {
    const mono = new FakeMono()
    let wall = new Date(2026, 11, 15, 9).getTime()
    const svc = new SessionService({ db: tempDb(), lock: noLock, monoNow: mono.now, wallNow: () => wall, bootTime: () => 0, minuteMs: 1000 })
    await svc.init()
    const plan = buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Reading'] })
    svc.plan(plan)
    svc.confirm()
    await svc.start(svc.expectedCommitment())
    mono.advance(10_000)
    wall += 365 * 24 * 3600_000 // pengguna memajukan jam 1 tahun
    svc.tick()
    expect(svc.state).toBe('studying')
    expect(Math.round(svc.snapshot().elapsedMs)).toBe(10_000)
    mono.advance(45_000)
    svc.tick()
    expect(svc.state).toBe('break')
  })
})
