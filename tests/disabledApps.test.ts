import { describe, expect, it } from 'vitest'
import { applyEnableRequest, legacyToEnableRequest, planDisabledApps, propagateTighten } from '../src/shared/settings'
import { SettingsService } from '../src/main/settingsService'
import { tempDb as freshDb, tempDb as tempDb2 } from './helpers'

describe('app yang dimatikan: antrean per app', () => {
  it('menyalakan app → antrean; mematikan → langsung', () => {
    expect(planDisabledApps(['wa', 'claude'], [], ['wa'])).toEqual({ applyNow: null, updates: [], enqueue: ['claude'] })
    expect(planDisabledApps([], [], ['zoom'])).toEqual({ applyNow: ['zoom'], updates: [], enqueue: [] })
  })
  it('klik ulang tidak membuat antrean baru dan tidak menghapus antrean app lain', () => {
    const q = [{ id: 1, enable: ['claude'] }]
    // UI meminta keadaan yang sama lagi (claude tetap ingin menyala)
    expect(planDisabledApps(['wa', 'claude'], q, ['wa'])).toEqual({ applyNow: null, updates: [], enqueue: [] })
    // lalu WhatsApp juga dinyalakan: antrean sendiri, antrean claude tidak disentuh
    expect(planDisabledApps(['wa', 'claude'], q, [])).toEqual({ applyNow: null, updates: [], enqueue: ['wa'] })
  })
  it('mematikan lagi app yang sedang mengantre membatalkan antreannya saja', () => {
    const q = [{ id: 1, enable: ['claude', 'wa'] }]
    expect(planDisabledApps(['wa', 'claude'], q, ['claude'])).toEqual({ applyNow: null, updates: [{ id: 1, enable: ['wa'] }], enqueue: [] })
    expect(planDisabledApps(['wa', 'claude'], [{ id: 2, enable: ['claude'] }], ['claude', 'wa'])).toEqual({ applyNow: null, updates: [{ id: 2, enable: null }], enqueue: [] })
  })
  it('saat berlaku, hanya app di antrean yang menyala; app yang dimatikan setelahnya tetap mati (celah tertutup)', () => {
    expect(applyEnableRequest(['wa', 'claude', 'zoom'], { enable: ['claude'] })).toEqual(['wa', 'zoom'])
  })
  it('antrean bentuk lama diubah tanpa kehilangan arti', () => {
    expect(legacyToEnableRequest(['whatsapp', 'claude'], ['whatsapp'])).toEqual({ enable: ['claude'] })
  })
  it('pengetatan daftar lain ikut diterapkan ke perubahan tertunda', () => {
    expect(propagateTighten(['a.com', 'b.com', 'c.com'], ['a.com', 'b.com'], ['a.com'])).toEqual(['a.com', 'c.com'])
  })
})

describe('SettingsService: skenario nyata', () => {
  const mk = () => {
    const db = freshDb()
    const svc = new SettingsService(db, () => false, () => null, () => {})
    return { db, svc }
  }
  it('klik berkali-kali: satu antrean per app, waktu tidak bergeser, WhatsApp tidak hilang', () => {
    const { db, svc } = mk()
    svc.update('disabledApps', ['whatsapp', 'claude'])
    expect(db.getSettings().disabledApps).toEqual(['whatsapp', 'claude'])
    const r1 = svc.update('disabledApps', ['whatsapp']) // nyalakan Claude
    expect(r1.applied).toBe(false)
    const t1 = db.listPendingSettings()[0].effectiveAt
    svc.update('disabledApps', ['whatsapp']) // klik ulang
    svc.update('disabledApps', []) // nyalakan WhatsApp juga
    const p = db.listPendingSettings()
    expect(p.map((x) => x.value)).toEqual([{ enable: ['claude'] }, { enable: ['whatsapp'] }])
    expect(p[0].effectiveAt).toBe(t1)
    expect(db.getSettings().disabledApps).toEqual(['whatsapp', 'claude']) // belum menyala sebelum 6 jam
  })
  it('perubahan domain tertunda tidak mengembalikan domain yang dihapus setelahnya', () => {
    const { db, svc } = mk()
    const base = db.getSettings().allowDomains
    svc.update('allowDomains', [...base, 'new-site.com']) // longgar → tertunda
    const victim = base[0]
    svc.update('allowDomains', base.filter((d) => d !== victim)) // ketat → langsung
    const pend = db.listPendingSettings().find((x) => x.key === 'allowDomains')!
    expect(pend.value as string[]).toContain('new-site.com')
    expect(pend.value as string[]).not.toContain(victim)
  })
  it('antrean lama di database diubah saat app dibuka', () => {
    const db = freshDb()
    db.setSetting('disabledApps', ['whatsapp', 'claude'])
    db.addPendingSetting('disabledApps', ['whatsapp'], 1, 2)
    new SettingsService(db, () => false, () => null, () => {})
    expect(db.listPendingSettings()[0].value).toEqual({ enable: ['claude'] })
    expect(db.listPendingSettings()[0].effectiveAt).toBe(2)
  })
})

describe('cooldown 6 jam', () => {
  it('antrean 24 jam yang lama dipendekkan ke 6 jam saat app dibuka', async () => {
    const { LOOSEN_COOLDOWN_MS } = await import('../src/shared/config')
    expect(LOOSEN_COOLDOWN_MS).toBe(6 * 3600_000)
    const db = tempDb2()
    db.addPendingSetting('allowDomains', ['x.com'], 1000, 1000 + 24 * 3600_000)
    db.addPendingSetting('baseMinMinutes', 30, 2000, 2000 + 3600_000)
    new SettingsService(db, () => false, () => null, () => {})
    const p = db.listPendingSettings()
    expect(p.find((x) => x.key === 'allowDomains')!.effectiveAt).toBe(1000 + 6 * 3600_000)
    expect(p.find((x) => x.key === 'baseMinMinutes')!.effectiveAt).toBe(2000 + 3600_000) // tidak diperpanjang
  })
})
