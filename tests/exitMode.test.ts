import { describe, expect, it } from 'vitest'
import { SessionService } from '../src/main/sessionService'
import { SettingsService } from '../src/main/settingsService'
import { EXIT_MODES, EXIT_RULES, exitRules, fastestExit, type ExitMode } from '../src/shared/exitMode'
import { inkOn, PROFILE } from '../src/shared/profile'
import { classifyChange, DEFAULT_SETTINGS, validateSettingValue } from '../src/shared/settings'
import type { Plan } from '../src/shared/types'
import { tempDb } from './helpers'

const MENIT = 60_000
const plan: Plan = { preset: 'custom', blocks: [{ kind: 'study', minutes: 120, skill: PROFILE.subjects[0].id }] } as unknown as Plan

/** Layanan sesi tanpa kunci sungguhan; jam digeser lewat maju(). */
function sesi(mode: ExitMode, db = tempDb()) {
  db.setSetting('exitMode', mode)
  let t = 0
  const awal = new Date(2026, 11, 20, 9).getTime()
  let boot = 0
  const buat = () =>
    new SessionService({
      db,
      minuteMs: MENIT,
      monoNow: () => t,
      wallNow: () => awal + t,
      bootTime: () => boot,
      lock: { engage: async () => undefined, release: async () => ({ ok: true, diffs: [] }), recoverIfNeeded: async () => ({ ok: true, restored: false, diffs: [] }), setBreak: async () => undefined }
    })
  const s = buat()
  const mulai = async () => {
    s.plan(plan)
    s.confirm()
    await s.start(s.expectedCommitment())
  }
  return { db, s, buat, mulai, maju: (ms: number) => void (t += ms), reboot: () => void (boot = awal + t) }
}

describe('mode keluar', () => {
  it('makin ketat makin berat, dan selalu ada jalan keluar', () => {
    const r = EXIT_MODES.map((m) => EXIT_RULES[m])
    for (let i = 1; i < r.length; i++) {
      expect(r[i].stages.length).toBeGreaterThan(r[i - 1].stages.length)
      expect(r[i].waitMs).toBeGreaterThan(r[i - 1].waitMs)
      expect(r[i].reasonWords).toBeGreaterThan(r[i - 1].reasonWords)
      expect(fastestExit(r[i].mode)).toBeGreaterThan(fastestExit(r[i - 1].mode))
    }
    for (const x of r) expect(x.stages.at(-1)).toBe(4)
  })

  it('bawaan = sangat ketat; nilai rusak tidak melonggarkan', () => {
    expect(DEFAULT_SETTINGS.exitMode).toBe('sangat')
    expect(exitRules('entah').mode).toBe('sangat')
    expect(() => validateSettingValue('exitMode', 'bebas')).toThrow()
  })

  it('ke yang lebih ketat = mengetatkan, sebaliknya = melonggarkan', () => {
    expect(classifyChange('exitMode', 'santai', 'ketat')).toBe('tighten')
    expect(classifyChange('exitMode', 'ketat', 'sangat')).toBe('tighten')
    expect(classifyChange('exitMode', 'sangat', 'santai')).toBe('loosen')
    expect(classifyChange('exitMode', 'ketat', 'ketat')).toBe('neutral')
  })
})

describe('akibat keluar menurut mode', () => {
  const keluar = async (mode: ExitMode) => {
    const x = sesi(mode)
    await x.mulai()
    x.maju(45 * MENIT)
    expect(x.s.snapshot().exitMode).toBe(mode)
    await x.s.emergencyExit(mode === 'santai' ? { mode } : { mode, reason: 'alasan' })
    return { ...x, akhir: x.db.listHistory().at(-1)!, status: x.db.listSessions(1)[0].status }
  }

  it('tidak ketat: bukan pelanggaran, minimum tetap, menit tersimpan', async () => {
    const { s, db, akhir, status } = await keluar('santai')
    expect(akhir).toMatchObject({ type: 'session_exited', payload: { early: true, elapsedMinutes: 45, plannedMinutes: 120, mode: 'santai' } })
    expect(status).toBe('stopped')
    expect(s.state).toBe('idle')
    expect(s.penalty()).toMatchObject({ violations: 0, penaltyMinutes: 0 })
    expect(Math.round(db.listDaily('0000-00-00').reduce((n, d) => n + d.ms, 0) / MENIT)).toBe(45)
    expect(db.verifyHistory().valid).toBe(true)
  })

  it('ketat: pelanggaran, tetapi sesi berikutnya tidak lebih lama', async () => {
    const { s, akhir, status } = await keluar('ketat')
    expect(akhir).toMatchObject({ type: 'violation', payload: { kind: 'emergency', mode: 'ketat', reason: 'alasan' } })
    expect(akhir.payload).not.toHaveProperty('essay')
    expect(status).toBe('emergency')
    expect(s.penalty()).toMatchObject({ violations: 1, penaltyMinutes: 0 })
  })

  it('sangat ketat: pelanggaran dan sesi berikutnya wajib lebih lama', async () => {
    const { s } = await keluar('sangat')
    expect(s.penalty()).toMatchObject({ violations: 1, penaltyMinutes: 150 })
    expect(s.requiredMin()).toBe(150)
  })

  it('laptop dimatikan saat sesi: pelanggaran, kecuali di mode tidak ketat; sesi tetap berlanjut', async () => {
    for (const mode of EXIT_MODES) {
      const x = sesi(mode)
      await x.mulai()
      x.maju(10 * MENIT)
      x.reboot()
      x.maju(MENIT)
      const baru = x.buat()
      expect((await baru.init()).resumed).toBe(true)
      expect(x.db.listHistory().at(-1)).toMatchObject({ type: mode === 'santai' ? 'incident' : 'violation', payload: { kind: 'reboot' } })
    }
  })
})

describe('mengganti mode', () => {
  const buat = (demo = false) => {
    const db = tempDb()
    let terkunci = false
    const s = new SettingsService(db, () => terkunci, () => null, () => undefined, demo)
    return { db, s, kunci: (v: boolean) => void (terkunci = v), mode: () => db.getSettings().exitMode }
  }

  it('bebas sebelum sesi pertama, sesudahnya melonggarkan menunggu cooldown', () => {
    const { db, s, mode } = buat()
    expect(s.exitFree()).toBe(true)
    expect(s.update('exitMode', 'santai')).toMatchObject({ applied: true, kind: 'loosen' })
    expect(s.update('exitMode', 'sangat')).toMatchObject({ applied: true, kind: 'tighten' })
    db.appendHistory('session_started', { plannedMinutes: 60 })
    expect(s.exitFree()).toBe(false)
    const r = s.update('exitMode', 'ketat')
    expect(r.applied).toBe(false)
    expect(r.effectiveAt! - Date.now()).toBeGreaterThan(5.9 * 3600_000)
    expect(mode()).toBe('sangat')
  })

  it('mengetatkan membatalkan pelonggaran yang masih menunggu', () => {
    const { db, s, mode } = buat()
    s.update('exitMode', 'ketat')
    db.appendHistory('session_started', { plannedMinutes: 60 })
    s.update('exitMode', 'santai')
    expect(db.listPendingSettings()).toHaveLength(1)
    s.update('exitMode', 'sangat')
    expect(mode()).toBe('sangat')
    expect(db.listPendingSettings()).toHaveLength(0)
  })

  it('ditolak selama sesi, dan cooldown yang habis saat sesi baru dimulai tidak berlaku', async () => {
    const { db, s, kunci, mode } = buat()
    db.appendHistory('session_started', { plannedMinutes: 60 })
    db.addPendingSetting('exitMode', 'santai', 1, 2)
    expect(s.hasDue()).toBe(true)
    // Sesi dimulai tepat saat menunggu jawaban waktu server.
    s.trustedNow = async () => (kunci(true), Date.now())
    expect(await s.applyDue()).toBe(0)
    expect(mode()).toBe('sangat')
    expect(s.hasDue()).toBe(false)
    expect(() => s.update('exitMode', 'sangat')).toThrow()
    kunci(false)
    s.trustedNow = async () => Date.now()
    expect(await s.applyDue()).toBe(1)
    expect(mode()).toBe('santai')
  })

  it('demo web: selalu bebas, tetapi aturan lain tetap menunggu', () => {
    const { db, s, mode } = buat(true)
    db.appendHistory('session_started', { plannedMinutes: 60 })
    s.update('exitMode', 'santai')
    expect(mode()).toBe('santai')
    expect(s.update('baseMinMinutes', 15).applied).toBe(false)
  })
})

describe('tulisan di atas warna subjek', () => {
  const terang = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  it('selalu kontras minimal 4,5 untuk warna apa pun', () => {
    for (let i = 0; i < 4096; i++) {
      const hex = '#' + [i >> 8, (i >> 4) & 15, i & 15].map((x) => (x * 17).toString(16).padStart(2, '0')).join('')
      const [a, b] = [terang(hex), terang(inkOn(hex))].sort((x, y) => y - x)
      expect((a + 0.05) / (b + 0.05), hex).toBeGreaterThanOrEqual(4.5)
    }
  })
})
