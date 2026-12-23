import type { DatabaseSync } from 'node:sqlite'
import { BADGES, chestXp, gameState, newBadges, xpGain, XP_PER_QUEST, type ActivityKind, type ActivityRow, type GameState } from '../shared/game'
import { t } from '../shared/i18n'
import type { GameEvent, Task, TaskInput } from '../shared/ipc'
import { dayKey } from '../shared/penalty'
import { normalizePrefs, type Prefs } from '../shared/prefs'
import { on, SUBJECT_IDS } from '../shared/profile'
import { MAX_BOX } from '../shared/study'
import type { FortressDb } from './db'

const SCHEMA = `
CREATE TABLE IF NOT EXISTS activity (day TEXT NOT NULL, kind TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, xp INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, kind));
CREATE TABLE IF NOT EXISTS activity_ref (day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, PRIMARY KEY (day, kind, ref));
CREATE TABLE IF NOT EXISTS badges (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, title TEXT NOT NULL, subject TEXT NOT NULL DEFAULT '', due TEXT, done_at INTEGER
);
`
type Row = Record<string, unknown>
/** Kiriman waktu fokus paling panjang sekali kirim (tampilan mengirim tiap ±20 detik). */
const FOCUS_STEP_MS = 120_000

/**
 * Motivasi belajar: kegiatan harian, XP, lencana, tugas, dan selera tampilan. Terpisah dari riwayat sesi (hash-chain):
 * isi tabel ini tidak ikut menentukan penalti atau aturan kunci.
 */
export class GameStore {
  /** Dipanggil saat XP, level, atau lencana berubah. */
  onEvent: (e: GameEvent) => void = () => {}
  private focusMark: number

  constructor(
    private readonly raw: DatabaseSync,
    private readonly db: FortressDb,
    private readonly now: () => number = Date.now
  ) {
    raw.exec(SCHEMA)
    this.focusMark = now()
  }

  private today(): string {
    return dayKey(this.now())
  }

  // ---------- selera tampilan ----------
  prefs(): Prefs {
    try {
      return normalizePrefs(JSON.parse(this.db.getMeta('prefs') ?? '{}'))
    } catch {
      return normalizePrefs({})
    }
  }
  setPrefs(patch: unknown): Prefs {
    const next = normalizePrefs({ ...this.prefs(), ...(patch && typeof patch === 'object' ? patch : {}) })
    this.db.setMeta('prefs', JSON.stringify(next))
    return next
  }

  // ---------- kegiatan ----------
  private row(day: string, kind: string): { n: number; xp: number } {
    const r = this.raw.prepare('SELECT n, xp FROM activity WHERE day = ? AND kind = ?').get(day, kind) as Row | undefined
    return { n: Number(r?.n ?? 0), xp: Number(r?.xp ?? 0) }
  }
  private add(day: string, kind: string, n: number, xp: number): void {
    this.raw.prepare('INSERT INTO activity(day, kind, n, xp) VALUES(?, ?, ?, ?) ON CONFLICT(day, kind) DO UPDATE SET n = n + excluded.n, xp = xp + excluded.xp').run(day, kind, n, xp)
  }

  private log(kind: ActivityKind, n = 1): number {
    const day = this.today()
    const xp = xpGain(kind, n, this.row(day, kind).xp)
    this.add(day, kind, n, xp)
    return xp
  }

  bump(kind: ActivityKind, n = 1): number {
    const xp = this.log(kind, n)
    this.sync(xp)
    return xp
  }

  /** Sekali per hari untuk satu benda (catatan, tugas, materi yang sama tidak dihitung dua kali). */
  bumpOnce(kind: ActivityKind, ref: string): number {
    const r = this.raw.prepare('INSERT OR IGNORE INTO activity_ref(day, kind, ref) VALUES(?, ?, ?)').run(this.today(), kind, ref.slice(0, 400))
    return r.changes ? this.bump(kind) : 0
  }

  /** Satu kartu dinilai (Ulasan atau Kilat). */
  card(right: boolean): number {
    const xp = this.log('card') + (right ? this.log('right') : 0)
    this.sync(xp)
    return xp
  }

  round(right: number, total: number, combo: number): number {
    const day = this.today()
    const best = this.row(day, 'combo').n
    if (combo > best) this.add(day, 'combo', Math.min(500, Math.round(combo)) - best, 0)
    if (total < 5) return 0
    return this.bump('round')
  }

  /**
   * Waktu fokus dari timer biasa (tanpa kunci). Total yang diterima tidak pernah melebihi waktu nyata yang berlalu,
   * jadi angka di statistik tetap jujur walau tampilan mengirim angka yang salah.
   */
  focus(subject: string, ms: number, day = this.today()): number {
    const now = this.now()
    const ok = Math.round(Math.max(0, Math.min(Number(ms) || 0, FOCUS_STEP_MS, now - this.focusMark)))
    this.focusMark = now
    if (ok <= 0) return 0
    this.db.addDaily(day, SUBJECT_IDS.includes(subject) ? subject : SUBJECT_IDS[0], ok)
    this.sync(0)
    return ok
  }

  // ---------- keadaan ----------
  private read(): GameState {
    const history = this.db.listHistory()
    const violation = history.filter((e) => e.type === 'violation').at(-1)
    const count = (sql: string, ...a: number[]) => Number((this.raw.prepare(sql).get(...a) as Row).n)
    return gameState({
      today: this.today(),
      daily: this.db.listDaily('0000-00-00'),
      activity: (this.raw.prepare('SELECT * FROM activity').all() as Row[]).map((r) => ({ day: String(r.day), kind: String(r.kind), n: Number(r.n), xp: Number(r.xp) }) satisfies ActivityRow),
      sessionDays: history.filter((e) => e.type === 'session_completed').map((e) => dayKey(e.ts)),
      lastViolationDay: violation ? dayKey(violation.ts) : null,
      badges: Object.fromEntries((this.raw.prepare('SELECT * FROM badges').all() as Row[]).map((r) => [String(r.id), Number(r.at)])),
      scores: count('SELECT COUNT(*) AS n FROM scores'),
      mistakes: count('SELECT COUNT(*) AS n FROM mistakes'),
      mastered: count('SELECT COUNT(*) AS n FROM srs WHERE box >= ?', MAX_BOX),
      goalMin: this.prefs().goalMin,
      enabled: (f) => on(f as Parameters<typeof on>[0])
    })
  }

  /** Catat lencana baru dan kenaikan level, lalu kabari tampilan. */
  private sync(gained: number): GameState {
    let g = this.read()
    const fresh = newBadges(g)
    if (fresh.length) {
      const at = this.now()
      for (const id of fresh) this.raw.prepare('INSERT OR IGNORE INTO badges(id, at) VALUES(?, ?)').run(id, at)
      g = { ...g, badges: g.badges.map((b) => (fresh.includes(b.id) ? { ...b, at } : b)) }
    }
    const seen = Number(this.db.getMeta('level_seen') ?? 1)
    if (g.level !== seen) this.db.setMeta('level_seen', String(g.level))
    const levelUp = g.level > seen ? g.level : null
    if (gained || fresh.length || levelUp) this.onEvent({ gained, levelUp, title: g.title, badges: BADGES.filter((b) => fresh.includes(b.id)).map(({ id, name, desc, icon, tone }) => ({ id, name, desc, icon, tone })) })
    return g
  }

  state(): GameState {
    return this.sync(0)
  }

  claimQuest(id: string): { xp: number; state: GameState } {
    const q = this.read().quests.find((x) => x.id === id)
    if (!q || !q.done) throw new Error(t('Misi ini belum selesai'))
    if (q.claimed) throw new Error(t('Hadiah misi ini sudah kamu ambil'))
    this.add(this.today(), `misi:${id}`, 1, XP_PER_QUEST)
    return { xp: XP_PER_QUEST, state: this.sync(XP_PER_QUEST) }
  }

  openChest(): { xp: number; state: GameState } {
    const g = this.read()
    if (!g.chest.ready) throw new Error(t('Ambil dulu hadiah ketiga misinya'))
    if (g.chest.opened) throw new Error(t('Peti hari ini sudah dibuka'))
    const xp = chestXp()
    this.add(this.today(), 'chest', 1, xp)
    return { xp, state: this.sync(xp) }
  }

  // ---------- tugas ----------
  tasks(): Task[] {
    return (this.raw.prepare('SELECT * FROM tasks ORDER BY done_at IS NOT NULL, due IS NULL, due, id').all() as Row[]).map((r) => ({
      id: Number(r.id),
      createdAt: Number(r.created_at),
      title: String(r.title),
      subject: String(r.subject),
      due: r.due == null ? null : String(r.due),
      doneAt: r.done_at == null ? null : Number(r.done_at)
    }))
  }
  private clean(x: TaskInput): { title: string; subject: string; due: string | null } {
    const title = String(x?.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
    if (!title) throw new Error(t('Isi nama tugasnya'))
    const due = x.due ? String(x.due) : null
    if (due && !/^\d{4}-\d{2}-\d{2}$/.test(due)) throw new Error(t('Tanggal nggak valid'))
    return { title, subject: SUBJECT_IDS.includes(String(x.subject)) ? String(x.subject) : '', due }
  }
  addTask(x: TaskInput): Task[] {
    const v = this.clean(x)
    this.raw.prepare('INSERT INTO tasks(created_at, title, subject, due) VALUES(?, ?, ?, ?)').run(this.now(), v.title, v.subject, v.due)
    return this.tasks()
  }
  updateTask(id: number, x: TaskInput): Task[] {
    const v = this.clean(x)
    this.raw.prepare('UPDATE tasks SET title = ?, subject = ?, due = ? WHERE id = ?').run(v.title, v.subject, v.due, Number(id))
    return this.tasks()
  }
  doneTask(id: number, done: boolean): Task[] {
    const r = this.raw.prepare('UPDATE tasks SET done_at = ? WHERE id = ?').run(done ? this.now() : null, Number(id))
    if (done && r.changes) this.bumpOnce('task', String(Number(id)))
    return this.tasks()
  }
  deleteTask(id: number): Task[] {
    this.raw.prepare('DELETE FROM tasks WHERE id = ?').run(Number(id))
    return this.tasks()
  }
}
