import { describe, expect, it } from 'vitest'
import { GENESIS_HASH, canonical, computeHash, verifyChain } from '../src/shared/hashChain'
import { tempDb } from './helpers'

describe('hash-chain riwayat', () => {
  it('rantai valid dan setiap entri menyimpan hash sebelumnya', () => {
    const db = tempDb()
    const a = db.appendHistory('session_started', { sessionId: 1, plannedMinutes: 120 }, 1)
    const b = db.appendHistory('violation', { kind: 'emergency', reason: 'x' }, 2)
    expect(a.prevHash).toBe(GENESIS_HASH)
    expect(b.prevHash).toBe(a.hash)
    expect(b.hash).toBe(computeHash(a.hash, 2, 'violation', { kind: 'emergency', reason: 'x' }))
    expect(db.verifyHistory().valid).toBe(true)
  })

  it('UPDATE dan DELETE ditolak trigger append-only', () => {
    const db = tempDb()
    db.appendHistory('incident', { a: 1 })
    expect(() => db.raw.exec(`UPDATE history SET payload = '{}'`)).toThrow(/append-only/)
    expect(() => db.raw.exec(`DELETE FROM history`)).toThrow(/append-only/)
  })

  it('mengubah isi entri terdeteksi', () => {
    const db = tempDb()
    db.appendHistory('session_started', { plannedMinutes: 120 })
    db.appendHistory('violation', { kind: 'emergency' })
    db.appendHistory('session_completed', { plannedMinutes: 150 })
    db.raw.exec('DROP TRIGGER history_no_update') // simulasi manipulasi dari luar app
    db.raw.exec(`UPDATE history SET payload = '{"kind":"incident"}' WHERE id = 2`)
    const v = db.verifyHistory()
    expect(v.valid).toBe(false)
    expect(v.brokenAt).toBe(2)
  })

  it('menghapus entri terdeteksi', () => {
    const db = tempDb()
    db.appendHistory('session_started', { plannedMinutes: 120 })
    db.appendHistory('violation', { kind: 'emergency' })
    db.appendHistory('session_completed', { plannedMinutes: 150 })
    db.raw.exec('DROP TRIGGER history_no_delete')
    db.raw.exec('DELETE FROM history WHERE id = 2')
    expect(db.verifyHistory()).toMatchObject({ valid: false, brokenAt: 3 })
  })

  it('menulis ulang hash entri terakhir tetap terdeteksi', () => {
    const db = tempDb()
    db.appendHistory('violation', { kind: 'emergency' })
    db.raw.exec('DROP TRIGGER history_no_update')
    db.raw.exec(`UPDATE history SET hash = '${'f'.repeat(64)}'`)
    expect(db.verifyHistory().valid).toBe(false)
  })

  it('serialisasi kanonik tidak bergantung urutan kunci', () => {
    expect(canonical({ b: 1, a: [2, { d: 3, c: 4 }] })).toBe(canonical({ a: [2, { c: 4, d: 3 }], b: 1 }))
    expect(verifyChain([])).toEqual({ valid: true, brokenAt: null, reason: null })
  })
})
