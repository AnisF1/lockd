import { DatabaseSync } from 'node:sqlite'
import { cached } from './dbCache'
import { GENESIS_HASH, computeHash, verifyChain, type ChainVerdict } from '../shared/hashChain'
import { DEFAULT_SETTINGS, type Settings } from '../shared/settings'
import { DEFAULT_ALLOW_DOMAINS } from '../shared/urlPolicy'
import type { HistoryEntry, HistoryType, Plan, Skill } from '../shared/types'

// Database lokal (node:sqlite, API sinkron seperti better-sqlite3, tanpa modul native).
// Riwayat bersifat append-only: trigger SQLite menolak UPDATE/DELETE, dan tiap entri
// menyimpan hash SHA-256 entri sebelumnya.

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA synchronous = NORMAL;
CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS pending_settings (
  id INTEGER PRIMARY KEY, key TEXT NOT NULL, value TEXT NOT NULL,
  requested_at INTEGER NOT NULL, effective_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'pending'
);
CREATE TABLE IF NOT EXISTS sessions (
  id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, started_at INTEGER, ended_at INTEGER,
  status TEXT NOT NULL, plan TEXT NOT NULL, planned_minutes INTEGER NOT NULL,
  elapsed_ms INTEGER NOT NULL DEFAULT 0, heartbeat_at INTEGER, clean_shutdown INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS history (
  id INTEGER PRIMARY KEY, ts INTEGER NOT NULL, type TEXT NOT NULL, payload TEXT NOT NULL,
  prev_hash TEXT NOT NULL, hash TEXT NOT NULL UNIQUE
);
CREATE TRIGGER IF NOT EXISTS history_no_update BEFORE UPDATE ON history BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
CREATE TRIGGER IF NOT EXISTS history_no_delete BEFORE DELETE ON history BEGIN SELECT RAISE(ABORT, 'history is append-only'); END;
CREATE TABLE IF NOT EXISTS progress (
  path TEXT PRIMARY KEY, position REAL NOT NULL DEFAULT 0, duration REAL NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0, favorite INTEGER NOT NULL DEFAULT 0, opened_at INTEGER
);
CREATE TABLE IF NOT EXISTS notes (id INTEGER PRIMARY KEY, path TEXT NOT NULL UNIQUE, title TEXT NOT NULL, content TEXT NOT NULL, updated_at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS daily (day TEXT NOT NULL, skill TEXT NOT NULL, ms INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, skill));
`

export type SessionStatus = 'active' | 'completed' | 'exited' | 'stopped' | 'emergency' | 'aborted'

export interface SessionRow {
  id: number
  createdAt: number
  startedAt: number | null
  endedAt: number | null
  status: SessionStatus
  plan: Plan
  plannedMinutes: number
  elapsedMs: number
  heartbeatAt: number | null
  cleanShutdown: boolean
}

export interface ProgressRow {
  path: string
  position: number
  duration: number
  completed: boolean
  favorite: boolean
  openedAt: number | null
}

export interface NoteRow {
  id: number
  path: string
  title: string
  content: string
  updatedAt: number
}

type Row = Record<string, unknown>

export class FortressDb {
  readonly raw: DatabaseSync

  constructor(file: string) {
    this.raw = new DatabaseSync(file)
    try {
      this.raw.exec(SCHEMA)
      this.migrate()
    } catch (e) {
      // Pegangan berkas dilepas, supaya berkas yang rusak bisa disisihkan (lihat dbSafe.ts).
      this.raw.close()
      throw e
    }
  }

  /** Pembaruan versi app: domain bawaan baru ditambahkan ke daftar yang sudah tersimpan (sekali). */
  private migrate(): void {
    this.migrateV2()
    if (this.getMeta('settings_v3') == null) {
      const row = this.raw.prepare(`SELECT value FROM settings WHERE key = 'allowDomains'`).get() as Row | undefined
      if (row) this.setSetting('allowDomains', [...new Set([...(JSON.parse(String(row.value)) as string[]), ...DEFAULT_ALLOW_DOMAINS])])
      this.setMeta('settings_v3', String(Date.now()))
    }
  }

  private migrateV2(): void {
    if (this.getMeta('settings_v2') != null) return
    const row = this.raw.prepare(`SELECT value FROM settings WHERE key = 'allowDomains'`).get() as Row | undefined
    if (row) {
      const cur = JSON.parse(String(row.value)) as string[]
      const merged = [...new Set([...cur, ...DEFAULT_ALLOW_DOMAINS])]
      this.setSetting('allowDomains', merged)
    }
    // Zoom/Spotify kini bagian katalog app; daftar tambahan lama tidak perlu menyimpannya lagi.
    const apps = this.raw.prepare(`SELECT value FROM settings WHERE key = 'allowApps'`).get() as Row | undefined
    if (apps) this.setSetting('allowApps', (JSON.parse(String(apps.value)) as string[]).filter((a) => !['zoom.exe', 'spotify.exe'].includes(a)))
    this.setMeta('settings_v2', String(Date.now()))
  }

  close(): void {
    this.raw.close()
  }

  private tx<T>(fn: () => T): T {
    this.raw.exec('BEGIN IMMEDIATE')
    try {
      const r = fn()
      this.raw.exec('COMMIT')
      return r
    } catch (e) {
      this.raw.exec('ROLLBACK')
      throw e
    }
  }

  // ---------- meta ----------
  getMeta(key: string): string | null {
    const r = this.raw.prepare('SELECT value FROM meta WHERE key = ?').get(key) as Row | undefined
    return r ? String(r.value) : null
  }
  setMeta(key: string, value: string): void {
    this.raw.prepare('INSERT INTO meta(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, value)
  }

  // ---------- history (hash-chain) ----------
  appendHistory(type: HistoryType, payload: Record<string, unknown>, ts = Date.now()): HistoryEntry {
    return this.tx(() => {
      const last = this.raw.prepare('SELECT hash FROM history ORDER BY id DESC LIMIT 1').get() as Row | undefined
      const prevHash = last ? String(last.hash) : GENESIS_HASH
      const clean = JSON.parse(JSON.stringify(payload)) as Record<string, unknown>
      const hash = computeHash(prevHash, ts, type, clean)
      const r = this.raw.prepare('INSERT INTO history(ts, type, payload, prev_hash, hash) VALUES(?, ?, ?, ?, ?)').run(ts, type, JSON.stringify(clean), prevHash, hash)
      return { id: Number(r.lastInsertRowid), ts, type, payload: clean, prevHash, hash }
    })
  }

  /** Dipakai berkali-kali tiap Dashboard dibuka (streak, penalti, level), jadi hasilnya disimpan selama tidak ada yang berubah. */
  listHistory(): readonly HistoryEntry[] {
    return cached(this.raw, 'history', () => this.readHistory())
  }

  private readHistory(): HistoryEntry[] {
    const rows = this.raw.prepare('SELECT * FROM history ORDER BY id ASC').all() as Row[]
    return rows.map((r) => {
      let payload: Record<string, unknown>
      try {
        payload = JSON.parse(String(r.payload))
      } catch {
        payload = { __corrupt: String(r.payload) }
      }
      return { id: Number(r.id), ts: Number(r.ts), type: String(r.type) as HistoryType, payload, prevHash: String(r.prev_hash), hash: String(r.hash) }
    })
  }

  verifyHistory(): ChainVerdict {
    return verifyChain(this.readHistory())
  }

  previousEmergencyEssays(): string[] {
    return this.listHistory()
      .filter((e) => e.type === 'violation' && typeof e.payload.essay === 'string')
      .map((e) => String(e.payload.essay))
  }

  // ---------- settings ----------
  /** Pengaturan dibaca sekali lalu disimpan di memori; dibatalkan setiap kali setSetting menulis. */
  private settingsCache: Settings | null = null

  private loadSettings(): Settings {
    if (this.settingsCache) return this.settingsCache
    const rows = this.raw.prepare('SELECT key, value FROM settings').all() as Row[]
    const s: Settings = structuredClone(DEFAULT_SETTINGS)
    for (const r of rows) {
      const k = String(r.key) as keyof Settings
      if (k in s) (s as unknown as Record<string, unknown>)[k] = JSON.parse(String(r.value))
    }
    this.settingsCache = s
    return s
  }

  /** Salinan pengaturan (boleh diubah pemanggil). */
  getSettings(): Settings {
    return structuredClone(this.loadSettings())
  }

  /** Pengaturan tanpa disalin, untuk jalur panas (filter web dipanggil di setiap permintaan jaringan). JANGAN diubah. */
  settingsSnapshot(): Readonly<Settings> {
    return this.loadSettings()
  }

  setSetting<K extends keyof Settings>(key: K, value: Settings[K]): void {
    this.raw.prepare('INSERT INTO settings(key, value) VALUES(?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, JSON.stringify(value))
    this.settingsCache = null
  }
  addPendingSetting(key: string, value: unknown, requestedAt: number, effectiveAt: number, supersede = true): number {
    // Umumnya satu perubahan tertunda per kunci: yang baru menggantikan yang lama (dan cooldown mulai lagi).
    // disabledApps memakai antrean per app (supersede = false).
    if (supersede) this.raw.prepare(`UPDATE pending_settings SET status = 'superseded' WHERE key = ? AND status = 'pending'`).run(key)
    const r = this.raw.prepare('INSERT INTO pending_settings(key, value, requested_at, effective_at) VALUES(?, ?, ?, ?)').run(key, JSON.stringify(value), requestedAt, effectiveAt)
    return Number(r.lastInsertRowid)
  }
  listPendingSettings(): Array<{ id: number; key: string; value: unknown; requestedAt: number; effectiveAt: number }> {
    return (this.raw.prepare(`SELECT * FROM pending_settings WHERE status = 'pending' ORDER BY id`).all() as Row[]).map((r) => ({
      id: Number(r.id),
      key: String(r.key),
      value: JSON.parse(String(r.value)),
      requestedAt: Number(r.requested_at),
      effectiveAt: Number(r.effective_at)
    }))
  }
  /** Waktu berlaku perubahan tertunda dibatasi maksimal requested_at + cooldownMs. Mengembalikan jumlah baris yang diubah. */
  capPendingEffective(cooldownMs: number): number {
    const r = this.raw.prepare(`UPDATE pending_settings SET effective_at = requested_at + ? WHERE status = 'pending' AND effective_at > requested_at + ?`).run(cooldownMs, cooldownMs)
    return Number(r.changes)
  }
  /** Ubah isi perubahan tertunda tanpa mengubah waktu berlakunya. */
  updatePendingValue(id: number, value: unknown): void {
    this.raw.prepare(`UPDATE pending_settings SET value = ? WHERE id = ? AND status = 'pending'`).run(JSON.stringify(value), id)
  }
  markPending(id: number, status: 'applied' | 'cancelled'): void {
    this.raw.prepare('UPDATE pending_settings SET status = ? WHERE id = ?').run(status, id)
  }

  // ---------- sessions ----------
  private mapSession(r: Row): SessionRow {
    return {
      id: Number(r.id),
      createdAt: Number(r.created_at),
      startedAt: r.started_at == null ? null : Number(r.started_at),
      endedAt: r.ended_at == null ? null : Number(r.ended_at),
      status: String(r.status) as SessionStatus,
      plan: JSON.parse(String(r.plan)),
      plannedMinutes: Number(r.planned_minutes),
      elapsedMs: Number(r.elapsed_ms),
      heartbeatAt: r.heartbeat_at == null ? null : Number(r.heartbeat_at),
      cleanShutdown: Number(r.clean_shutdown) === 1
    }
  }
  createSession(plan: Plan, plannedMinutes: number, now = Date.now()): number {
    const r = this.raw
      .prepare(`INSERT INTO sessions(created_at, started_at, status, plan, planned_minutes, elapsed_ms, heartbeat_at) VALUES(?, ?, 'active', ?, ?, 0, ?)`)
      .run(now, now, JSON.stringify(plan), plannedMinutes, now)
    return Number(r.lastInsertRowid)
  }
  getActiveSession(): SessionRow | null {
    const r = this.raw.prepare(`SELECT * FROM sessions WHERE status = 'active' ORDER BY id DESC LIMIT 1`).get() as Row | undefined
    return r ? this.mapSession(r) : null
  }
  getSession(id: number): SessionRow | null {
    const r = this.raw.prepare('SELECT * FROM sessions WHERE id = ?').get(id) as Row | undefined
    return r ? this.mapSession(r) : null
  }
  listSessions(limit = 50): SessionRow[] {
    return (this.raw.prepare('SELECT * FROM sessions ORDER BY id DESC LIMIT ?').all(limit) as Row[]).map((r) => this.mapSession(r))
  }
  checkpoint(id: number, elapsedMs: number, now = Date.now()): void {
    this.raw.prepare('UPDATE sessions SET elapsed_ms = ?, heartbeat_at = ?, clean_shutdown = 0 WHERE id = ?').run(Math.round(elapsedMs), now, id)
  }
  updatePlan(id: number, plan: Plan, plannedMinutes: number): void {
    this.raw.prepare('UPDATE sessions SET plan = ?, planned_minutes = ? WHERE id = ?').run(JSON.stringify(plan), plannedMinutes, id)
  }
  setSessionStatus(id: number, status: SessionStatus, now = Date.now()): void {
    const ended = status === 'active' ? null : now
    this.raw.prepare('UPDATE sessions SET status = ?, ended_at = ? WHERE id = ?').run(status, ended, id)
  }
  markCleanShutdown(id: number): void {
    this.raw.prepare('UPDATE sessions SET clean_shutdown = 1 WHERE id = ?').run(id)
  }

  // ---------- statistik harian ----------
  addDaily(day: string, skill: Skill, ms: number): void {
    if (ms <= 0) return
    this.raw.prepare('INSERT INTO daily(day, skill, ms) VALUES(?, ?, ?) ON CONFLICT(day, skill) DO UPDATE SET ms = ms + excluded.ms').run(day, skill, Math.round(ms))
  }
  listDaily(sinceDay: string): Array<{ day: string; skill: Skill; ms: number }> {
    return (this.raw.prepare('SELECT day, skill, ms FROM daily WHERE day >= ? ORDER BY day').all(sinceDay) as Row[]).map((r) => ({ day: String(r.day), skill: String(r.skill) as Skill, ms: Number(r.ms) }))
  }

  // ---------- progress library ----------
  private mapProgress(r: Row): ProgressRow {
    return {
      path: String(r.path),
      position: Number(r.position),
      duration: Number(r.duration),
      completed: Number(r.completed) === 1,
      favorite: Number(r.favorite) === 1,
      openedAt: r.opened_at == null ? null : Number(r.opened_at)
    }
  }
  getProgress(path: string): ProgressRow | null {
    const r = this.raw.prepare('SELECT * FROM progress WHERE path = ?').get(path) as Row | undefined
    return r ? this.mapProgress(r) : null
  }
  allProgress(): ProgressRow[] {
    return (this.raw.prepare('SELECT * FROM progress').all() as Row[]).map((r) => this.mapProgress(r))
  }
  saveProgress(path: string, patch: Partial<Omit<ProgressRow, 'path'>>): ProgressRow {
    const cur = this.getProgress(path) ?? { path, position: 0, duration: 0, completed: false, favorite: false, openedAt: null }
    const next = { ...cur, ...patch }
    this.raw
      .prepare(
        `INSERT INTO progress(path, position, duration, completed, favorite, opened_at) VALUES(?, ?, ?, ?, ?, ?)
         ON CONFLICT(path) DO UPDATE SET position = excluded.position, duration = excluded.duration, completed = excluded.completed, favorite = excluded.favorite, opened_at = excluded.opened_at`
      )
      .run(path, next.position, next.duration, next.completed ? 1 : 0, next.favorite ? 1 : 0, next.openedAt)
    return next
  }

  // ---------- catatan ----------
  getNote(path: string): NoteRow | null {
    const r = this.raw.prepare('SELECT * FROM notes WHERE path = ?').get(path) as Row | undefined
    return r ? { id: Number(r.id), path: String(r.path), title: String(r.title), content: String(r.content), updatedAt: Number(r.updated_at) } : null
  }
  listNotes(): NoteRow[] {
    return (this.raw.prepare('SELECT * FROM notes ORDER BY updated_at DESC').all() as Row[]).map((r) => ({
      id: Number(r.id),
      path: String(r.path),
      title: String(r.title),
      content: String(r.content),
      updatedAt: Number(r.updated_at)
    }))
  }
  saveNote(path: string, title: string, content: string, now = Date.now()): void {
    if (!content.trim()) {
      this.raw.prepare('DELETE FROM notes WHERE path = ?').run(path)
      return
    }
    this.raw
      .prepare('INSERT INTO notes(path, title, content, updated_at) VALUES(?, ?, ?, ?) ON CONFLICT(path) DO UPDATE SET title = excluded.title, content = excluded.content, updated_at = excluded.updated_at')
      .run(path, title, content, now)
  }
}
