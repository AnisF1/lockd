import { t } from '../shared/i18n'
import type { Session } from 'electron'
import { LOOSEN_COOLDOWN_MS } from '../shared/config'
import { PROFILE } from '../shared/profile'
import type { SettingsUpdateResult } from '../shared/ipc'
import { applyEnableRequest, classifyChange, isEnableRequest, legacyToEnableRequest, planDisabledApps, propagateTighten, validateSettingValue, type Settings } from '../shared/settings'
import type { FortressDb } from './db'

// Pengaturan: tidak bisa diubah selama sesi. Di luar sesi, pengetatan berlaku langsung,
// pelonggaran menunggu cooldown (LOOSEN_COOLDOWN_MS). Waktu cooldown diverifikasi dengan header Date dari server
// HTTPS di allowlist (bukan jam laptop), jadi memajukan jam sistem tidak mempercepatnya.
export class SettingsService {
  constructor(
    private readonly db: FortressDb,
    private readonly isLocked: () => boolean,
    private readonly webSession: () => Session | null,
    private readonly log: (m: string) => void,
    /** Demo web: tidak ada yang benar-benar terkunci, jadi mode keluar bisa langsung dicoba. */
    private readonly demo = false
  ) {
    this.migrateLegacyPending()
    // Cooldown pernah 24 jam: antrean lama dipendekkan ke cooldown sekarang (tidak pernah diperpanjang).
    const n = this.db.capPendingEffective(LOOSEN_COOLDOWN_MS)
    if (n) this.log(`${n} perubahan tertunda dipendekkan ke cooldown sekarang`)
  }

  /** Antrean disabledApps bentuk lama (daftar penuh) → daftar app yang dinyalakan, waktu berlaku tetap. */
  private migrateLegacyPending(): void {
    const cur = this.db.getSettings().disabledApps
    for (const p of this.db.listPendingSettings()) {
      if (p.key !== 'disabledApps' || isEnableRequest(p.value) || !Array.isArray(p.value)) continue
      const r = legacyToEnableRequest(cur, p.value as string[])
      if (r.enable.length) this.db.updatePendingValue(p.id, r)
      else this.db.markPending(p.id, 'cancelled')
      this.log(`antrean disabledApps #${p.id} diubah ke bentuk per app: ${JSON.stringify(r.enable)}`)
    }
  }

  /** disabledApps: mematikan langsung berlaku; menyalakan masuk antrean per app (lihat planDisabledApps). */
  private updateDisabledApps(value: string[]): SettingsUpdateResult {
    const cur = this.db.getSettings().disabledApps
    const queued = this.db.listPendingSettings().filter((p) => p.key === 'disabledApps' && isEnableRequest(p.value))
    const plan = planDisabledApps(cur, queued.map((p) => ({ id: p.id, enable: (p.value as { enable: string[] }).enable })), value)
    if (plan.applyNow) {
      this.db.setSetting('disabledApps', plan.applyNow)
      this.db.appendHistory('settings_changed', { key: 'disabledApps', kind: 'tighten', status: 'applied' })
    }
    for (const u of plan.updates) {
      if (u.enable) this.db.updatePendingValue(u.id, { enable: u.enable })
      else this.db.markPending(u.id, 'cancelled')
    }
    if (plan.enqueue.length) {
      const now = Date.now()
      const effectiveAt = now + LOOSEN_COOLDOWN_MS
      const id = this.db.addPendingSetting('disabledApps', { enable: plan.enqueue }, now, effectiveAt, false)
      this.db.appendHistory('settings_changed', { key: 'disabledApps', kind: 'loosen', status: 'pending', effectiveAt })
      this.log(`app ${plan.enqueue.join(', ')} dinyalakan → tertunda sampai ${new Date(effectiveAt).toISOString()}`)
      return { applied: false, pendingId: id, effectiveAt, kind: 'loosen' }
    }
    return { applied: true, kind: plan.applyNow ? 'tighten' : 'neutral' }
  }

  get(): Settings {
    return this.db.getSettings()
  }

  /** Mode keluar boleh dilonggarkan tanpa cooldown sampai sesi terkunci pertama: belum ada komitmen yang dilanggar. */
  exitFree(): boolean {
    return this.demo || !this.db.listHistory().some((e) => e.type === 'session_started')
  }

  async trustedNow(): Promise<number | null> {
    const ses = this.webSession()
    for (const url of PROFILE.web.timeUrls) {
      try {
        const r = ses ? await ses.fetch(url, { method: 'HEAD' }) : await fetch(url, { method: 'HEAD' })
        const d = r.headers.get('date')
        if (d) {
          const t = Date.parse(d)
          if (Number.isFinite(t)) return t
        }
      } catch {}
    }
    return null
  }

  update<K extends keyof Settings>(key: K, raw: unknown): SettingsUpdateResult {
    // Tanggal tes & target band tidak memengaruhi penguncian, jadi boleh diubah saat sesi berjalan.
    if (this.isLocked() && key !== 'testDate' && key !== 'targetBand' && key !== 'theme') throw new Error(t('Pengaturan terkunci selama sesi berjalan'))
    const value = validateSettingValue(key, raw)
    if (key === 'disabledApps') return this.updateDisabledApps(value as string[])
    const cur = this.db.getSettings()
    const kind = classifyChange(key, cur[key], value)
    if (kind === 'loosen' && !(key === 'exitMode' && this.exitFree())) {
      const now = Date.now()
      const effectiveAt = now + LOOSEN_COOLDOWN_MS
      const id = this.db.addPendingSetting(key, value, now, effectiveAt)
      this.db.appendHistory('settings_changed', { key, kind, status: 'pending', effectiveAt })
      this.log(`pengaturan ${key} dilonggarkan → tertunda sampai ${new Date(effectiveAt).toISOString()}`)
      return { applied: false, pendingId: id, effectiveAt, kind }
    }
    this.db.setSetting(key, value)
    // Pilihan baru menggantikan pelonggaran mode yang masih menunggu.
    if (key === 'exitMode') for (const p of this.db.listPendingSettings()) if (p.key === key) this.db.markPending(p.id, 'cancelled')
    if (kind === 'loosen') this.db.appendHistory('settings_changed', { key, kind, status: 'applied' })
    if (kind === 'tighten') {
      this.db.appendHistory('settings_changed', { key, kind, status: 'applied' })
      // Daftar yang diketatkan: perubahan tertunda untuk kunci ini ikut diketatkan, supaya saat berlaku
      // nanti ia tidak mengembalikan item yang baru dihapus tanpa cooldown.
      if (Array.isArray(value)) {
        for (const p of this.db.listPendingSettings()) {
          if (p.key !== key || !Array.isArray(p.value)) continue
          const next = propagateTighten(p.value as unknown[], cur[key] as unknown[], value as unknown[])
          if (classifyChange(key, value, next as Settings[K]) !== 'loosen') this.db.markPending(p.id, 'cancelled')
          else if (next.length !== (p.value as unknown[]).length) this.db.updatePendingValue(p.id, next)
        }
      }
    }
    return { applied: true, kind }
  }

  cancel(id: number): void {
    this.db.markPending(id, 'cancelled')
  }

  /** Ada perubahan tertunda yang menurut jam laptop sudah waktunya (murah; kepastiannya tetap dari waktu server). */
  hasDue(): boolean {
    return !this.isLocked() && this.db.listPendingSettings().some((p) => p.effectiveAt <= Date.now())
  }

  /** Terapkan perubahan tertunda yang cooldown-nya sudah lewat (menurut waktu server). */
  async applyDue(): Promise<number> {
    if (this.isLocked()) return 0
    const pending = this.db.listPendingSettings()
    if (!pending.length) return 0
    const now = await this.trustedNow()
    // Sesi bisa saja dimulai selama menunggu jawaban server: aturan tidak boleh melonggar di tengah sesi.
    if (this.isLocked()) return 0
    if (now == null) {
      this.log('cooldown: waktu server tidak tersedia (offline), perubahan tetap tertunda')
      return 0
    }
    let n = 0
    for (const p of pending) {
      if (p.effectiveAt <= now && p.requestedAt <= now) {
        if (p.key === 'disabledApps' && isEnableRequest(p.value)) this.db.setSetting('disabledApps', applyEnableRequest(this.db.getSettings().disabledApps, p.value))
        else this.db.setSetting(p.key as keyof Settings, p.value as never)
        this.db.markPending(p.id, 'applied')
        this.db.appendHistory('settings_changed', { key: p.key, kind: 'loosen', status: 'applied' })
        n++
      }
    }
    return n
  }
}
