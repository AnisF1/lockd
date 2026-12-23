import { describe, expect, it } from 'vitest'
import { buildPlan } from '../src/shared/plan'
import { SessionService, type LockController } from '../src/main/sessionService'
import { FakeMono, tempDb } from './helpers'

// Istirahat = komputer bebas; habis istirahat = terkunci lagi. Diuji lewat SessionService
// dengan LockController palsu yang mencatat panggilan.
function setup() {
  const calls: string[] = []
  const lock: LockController = {
    async engage() { calls.push('engage') },
    async release() { calls.push('release'); return { ok: true, diffs: [] } },
    async recoverIfNeeded() { return { ok: true, restored: false, diffs: [] } },
    async setBreak(on) { calls.push(on ? 'break-on' : 'break-off') }
  }
  const mono = new FakeMono()
  const db = tempDb()
  const svc = new SessionService({ db, lock, monoNow: mono.now, wallNow: () => Date.now(), bootTime: () => 0, minuteMs: 1000 })
  return { calls, mono, db, svc, lock }
}

async function startSession(svc: SessionService) {
  await svc.init()
  svc.plan(buildPlan({ preset: 'custom', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Reading'] }))
  svc.confirm()
  await svc.start(svc.expectedCommitment())
}

describe('istirahat melepas & memasang kunci', () => {
  it('masuk istirahat → setBreak(true); istirahat habis → setBreak(false)', async () => {
    const { calls, mono, svc } = setup()
    await startSession(svc)
    expect(calls).toEqual(['engage'])
    mono.advance(50_000)
    svc.tick()
    expect(svc.state).toBe('break')
    expect(calls).toEqual(['engage', 'break-on'])
    mono.advance(10_000)
    svc.tick()
    expect(svc.state).toBe('studying')
    expect(calls).toEqual(['engage', 'break-on', 'break-off'])
  })

  it('tunda saat istirahat → langsung terkunci lagi, istirahat datang N menit kemudian', async () => {
    const { calls, mono, svc, db } = setup()
    await startSession(svc)
    mono.advance(51_000)
    svc.tick()
    expect(svc.state).toBe('break')
    const snap = svc.postponeBreak(5)
    expect(snap.state).toBe('studying')
    expect(calls.slice(-1)).toEqual(['break-off'])
    expect(db.listHistory().some((e) => e.type === 'break_postponed' && e.payload.minutes === 5)).toBe(true)
    mono.advance(4_500)
    svc.tick()
    expect(svc.state).toBe('studying')
    mono.advance(1_000)
    svc.tick()
    expect(svc.state).toBe('break')
    expect(calls.slice(-1)).toEqual(['break-on'])
    expect(svc.snapshot().blockRemainingMs).toBe(9_500) // baru 1 menit terpakai: istirahat utuh lagi, 56–66
  })

  it('app mati saat istirahat → lanjut dalam mode istirahat setelah dinyalakan ulang', async () => {
    const a = setup()
    await startSession(a.svc)
    a.mono.advance(52_000)
    a.svc.tick()
    a.svc.checkpoint()
    // proses baru, database sama
    const calls: string[] = []
    const lock: LockController = {
      async engage() { calls.push('engage') },
      async release() { return { ok: true, diffs: [] } },
      async recoverIfNeeded() { return { ok: true, restored: false, diffs: [] } },
      async setBreak(on) { calls.push(on ? 'break-on' : 'break-off') }
    }
    const svc2 = new SessionService({ db: a.db, lock, monoNow: new FakeMono().now, wallNow: () => Date.now(), bootTime: () => 0, minuteMs: 1000 })
    const info = await svc2.init()
    expect(info.resumed).toBe(true)
    expect(svc2.state).toBe('break')
    expect(calls).toEqual(['engage', 'break-on'])
  })
})
