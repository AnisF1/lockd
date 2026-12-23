import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { POLICY_KEY, RUN_KEY, SnapshotManager } from '../src/main/lock/snapshot'
import { SessionService, type LockController } from '../src/main/sessionService'
import { buildPlan } from '../src/shared/plan'
import { FakeMono, fakePorts, tempDb, tempDir } from './helpers'

const targets = { runValueName: 'IELTSFortress', taskName: 'IELTSFortress', autostartCommand: '"C:\\app.exe" --autostart' }

describe('snapshot & restore', () => {
  it('restore mengembalikan registry, task, dan taskbar persis seperti semula', async () => {
    const fp = fakePorts({ [POLICY_KEY]: { DisableTaskMgr: { type: 'REG_DWORD', data: '0' } }, [RUN_KEY]: { OneDrive: { type: 'REG_SZ', data: 'od.exe' } } })
    const before = fp.dump()
    const dir = tempDir()
    const sm = new SnapshotManager(dir, fp.ports, targets)
    await sm.applyLock({ autostart: true, hideTaskbar: true })
    expect((await fp.ports.registry.read(POLICY_KEY, 'DisableTaskMgr'))?.data).toBe('1')
    expect(fp.tasks.has('IELTSFortress')).toBe(true)
    expect(fp.shell.taskbar).toBe(false)
    const rep = await sm.restore()
    expect(rep.ok).toBe(true)
    expect(fp.dump()).toBe(before)
    expect(sm.hasSnapshot()).toBe(false) // diarsipkan setelah terverifikasi
  })

  it('key yang aslinya tidak ada dihapus lagi', async () => {
    const fp = fakePorts({ [RUN_KEY]: {} })
    const before = fp.dump()
    const sm = new SnapshotManager(tempDir(), fp.ports, targets)
    await sm.applyLock({ autostart: true, hideTaskbar: true })
    expect(await fp.ports.registry.keyExists(POLICY_KEY)).toBe(true)
    expect((await sm.restore()).ok).toBe(true)
    expect(fp.dump()).toBe(before)
  })

  it('key Policies hanya-baca (tanpa admin): langkah lain tetap jalan, restore tetap persis', async () => {
    const fp = fakePorts({ [POLICY_KEY]: { DisableTaskMgr: { type: 'REG_DWORD', data: '0' } }, [RUN_KEY]: {} })
    const write = fp.ports.registry.write
    fp.ports.registry.write = async (key, name, value) => {
      if (key === POLICY_KEY) throw new Error('ERROR: Access is denied.')
      return write(key, name, value)
    }
    const before = fp.dump()
    const sm = new SnapshotManager(tempDir(), fp.ports, targets)
    const steps = await sm.applyLock({ autostart: true, hideTaskbar: true })
    expect(steps.some((x) => x.includes('DisableTaskMgr=1 GAGAL (butuh hak admin)'))).toBe(true)
    expect((await fp.ports.registry.read(RUN_KEY, 'IELTSFortress'))?.data).toBe(targets.autostartCommand)
    expect(fp.tasks.has('IELTSFortress')).toBe(true)
    expect(fp.shell.taskbar).toBe(false)
    const rep = await sm.restore() // nilai policy tidak berubah → tidak perlu ditulis (yang akan gagal)
    expect(rep.ok).toBe(true)
    expect(fp.dump()).toBe(before)
  })

  it('crash saat terkunci: snapshot lama tidak ditimpa nilai yang sudah diubah', async () => {
    const fp = fakePorts({ [POLICY_KEY]: { DisableTaskMgr: { type: 'REG_DWORD', data: '0' } } })
    const before = fp.dump()
    const dir = tempDir()
    await new SnapshotManager(dir, fp.ports, targets).applyLock({ autostart: true, hideTaskbar: true })
    // proses mati → instance baru (seperti app dibuka lagi) menerapkan kunci lagi
    const sm2 = new SnapshotManager(dir, fp.ports, targets)
    await sm2.applyLock({ autostart: true, hideTaskbar: true })
    expect(sm2.read()!.values.find((v) => v.name === 'DisableTaskMgr')!.value!.data).toBe('0')
    expect((await sm2.restore()).ok).toBe(true)
    expect(fp.dump()).toBe(before)
  })

  it('app dibuka lagi setelah crash tanpa sesi aktif → sistem dipulihkan otomatis', async () => {
    const fp = fakePorts({ [RUN_KEY]: {} })
    const before = fp.dump()
    const dir = tempDir()
    const sm = new SnapshotManager(dir, fp.ports, targets)
    await sm.applyLock({ autostart: true, hideTaskbar: true })
    // crash: sesi tidak aktif (misal sudah selesai) tetapi kunci tertinggal
    const lock: LockController = {
      async engage() {},
      async release() { return sm.restore() },
      async recoverIfNeeded() { return sm.restore() },
      async setBreak() {}
    }
    const svc = new SessionService({ db: tempDb(), lock, monoNow: new FakeMono().now, bootTime: () => 0, minuteMs: 1000 })
    await svc.init()
    expect(fp.dump()).toBe(before)
    expect(existsSync(sm.file)).toBe(false)
  })
})

describe('melanjutkan sesi setelah mati tidak wajar', () => {
  async function crashedSession(gapMs: number, rebootAfterHeartbeat: boolean, plannedAt?: (hb: number) => number) {
    const db = tempDb()
    const mono = new FakeMono()
    let wall = new Date(2026, 11, 15, 9).getTime()
    let engaged = 0
    const lock: LockController = {
      async engage() { engaged++ },
      async release() { return { ok: true, diffs: [] } },
      async recoverIfNeeded() { return { ok: true, restored: false, diffs: [] } },
      async setBreak() {}
    }
    const svc = new SessionService({ db, lock, monoNow: mono.now, wallNow: () => wall, bootTime: () => 0, minuteMs: 1000 })
    await svc.init()
    svc.plan(buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Listening'] }))
    svc.confirm()
    await svc.start(svc.expectedCommitment())
    mono.advance(20_000)
    svc.tick()
    svc.checkpoint()
    const hb = wall
    // --- proses mati ---
    wall += gapMs
    const svc2 = new SessionService({ db, lock, monoNow: new FakeMono().now, wallNow: () => wall, bootTime: () => (rebootAfterHeartbeat ? hb + 1000 : hb - 3600_000), minuteMs: 1000, takePlannedRestart: plannedAt ? () => plannedAt(hb) : undefined })
    const info = await svc2.init()
    return { info, svc2, db, engaged }
  }

  it('restart oleh watchdog (celah pendek) → sesi lanjut, dicatat sebagai insiden tanpa penalti', async () => {
    const { info, svc2, db, engaged } = await crashedSession(3000, false)
    expect(info).toEqual({ resumed: true, violation: null, incident: 'watchdog_restart' })
    expect(svc2.state).toBe('studying')
    expect(Math.round(svc2.snapshot().elapsedMs)).toBe(20_000)
    expect(engaged).toBe(2)
    expect(db.listHistory().some((e) => e.type === 'violation')).toBe(false)
  })

  it('reboot → sesi lanjut + pelanggaran + penalti + streak 0', async () => {
    const { info, svc2 } = await crashedSession(120_000, true)
    expect(info.violation).toBe('reboot')
    expect(svc2.state).toBe('studying')
    expect(svc2.requiredMin()).toBe(140) // 110 menit → max(137.5, 140)
    expect(svc2.streak()).toBe(0)
  })

  it('Lockd memulai ulang dirinya (pemulihan) lalu laptop sleep lama → tetap insiden, bukan pelanggaran', async () => {
    const { info, db } = await crashedSession(4 * 60_000, false, (hb) => hb + 500)
    expect(info).toEqual({ resumed: true, violation: null, incident: 'self_heal' })
    expect(db.listHistory().some((e) => e.type === 'violation')).toBe(false)
  })

  it('penanda pemulihan yang basi tidak menghapus pelanggaran', async () => {
    const { info } = await crashedSession(10 * 60_000, false, (hb) => hb - 3_600_000)
    expect(info.violation).toBe('abnormal_exit')
  })

  it('dimatikan paksa lama (tanpa reboot) → abnormal_exit', async () => {
    const { info } = await crashedSession(10 * 60_000, false)
    expect(info.violation).toBe('abnormal_exit')
  })

  it('PEMULIHAN_SISTEM.bat saat sesi aktif → pelanggaran recovery_script, sesi dihentikan', async () => {
    const db = tempDb()
    const mono = new FakeMono()
    const lock: LockController = { async engage() {}, async release() { return { ok: true, diffs: [] } }, async recoverIfNeeded() { return { ok: true, restored: true, diffs: [] } }, async setBreak() {} }
    const svc = new SessionService({ db, lock, monoNow: mono.now, bootTime: () => 0, minuteMs: 1000 })
    await svc.init()
    svc.plan(buildPlan({ preset: 'deep', studyMin: 90, breakMin: 15, cycles: 2, skills: ['Writing'] }))
    svc.confirm()
    await svc.start(svc.expectedCommitment())
    const svc2 = new SessionService({ db, lock, monoNow: mono.now, bootTime: () => 0, minuteMs: 1000, takeRecoveryEvents: () => [{ ts: Date.now() }] })
    const info = await svc2.init()
    expect(info.resumed).toBe(false)
    expect(svc2.state).toBe('idle')
    const v = db.listHistory().find((e) => e.type === 'violation')
    expect(v?.payload.kind).toBe('recovery_script')
    expect(db.getActiveSession()).toBeNull()
  })
})
