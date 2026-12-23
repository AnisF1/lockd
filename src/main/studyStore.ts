import { cached } from './dbCache'
import { LANG, num, t } from '../shared/i18n'
import { ISI } from '../shared/i18n/isi'
import { penerjemah } from '../shared/i18n/terjemah'
import type { DatabaseSync } from 'node:sqlite'
import { cap, maxFor, PROFILE, subjectLabel } from '../shared/profile'
import {
  gradeCard,
  isSkill,
  MISTAKE_SKILLS,
  OWN_MAX,
  SCORE_SKILLS,
  validBand,
  type Deck,
  type Grade,
  type Mistake,
  type MistakeInput,
  type OwnCardInput,
  type OwnSource,
  type ReviewCard,
  type ScoreEntry,
  type ScoreInput,
  type SrsState
} from '../shared/study'

/** Kategori yang dicatat saat app memakai bahasa lain ikut diterjemahkan, supaya pola kesalahan tidak terbelah dua. */
const kategoriDikenal = new Set(PROFILE.subjects.flatMap((s) => s.errorCategories))
const isi = (s: string): string => (kategoriDikenal.has(s) ? s : penerjemah(ISI, LANG)(s))

const SCHEMA = `
CREATE TABLE IF NOT EXISTS mistakes (
  id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, day TEXT NOT NULL, skill TEXT NOT NULL, category TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT '', mine TEXT NOT NULL DEFAULT '', right_text TEXT NOT NULL DEFAULT '', why TEXT NOT NULL DEFAULT '', rule TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS scores (
  id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, day TEXT NOT NULL, skill TEXT NOT NULL, band REAL NOT NULL,
  source TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS own_cards (
  id INTEGER PRIMARY KEY, created_at INTEGER NOT NULL, topic TEXT NOT NULL DEFAULT '', front TEXT NOT NULL, back TEXT NOT NULL, ex TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS srs (
  card_id TEXT PRIMARY KEY, box INTEGER NOT NULL, due TEXT NOT NULL, reviews INTEGER NOT NULL DEFAULT 0, lapses INTEGER NOT NULL DEFAULT 0, last_at INTEGER
);
CREATE TABLE IF NOT EXISTS session_goals (
  session_id INTEGER NOT NULL, idx INTEGER NOT NULL, done_at INTEGER, PRIMARY KEY (session_id, idx)
);
`

type Row = Record<string, unknown>
const BAD_SUBJECT = t('{subjek} tidak valid', { subjek: cap(PROFILE.terms.subject) })
const OTHER = PROFILE.defaults.otherCategory
const str = (v: unknown, max = 2000) => String(v ?? '').trim().slice(0, max)
const sourceName = (v: unknown): string => str(String(v ?? '').replace(/\s+/g, ' '), 100)

/** Lab belajar: Error Log, skor, kartu ulasan. Tabel terpisah dari riwayat sesi (bisa diedit/dihapus). */
export class StudyStore {
  constructor(private readonly raw: DatabaseSync) {
    raw.exec(SCHEMA)
    // Database dari versi sebelumnya belum punya kolom ini.
    if (!(raw.prepare('PRAGMA table_info(own_cards)').all() as Row[]).some((c) => c.name === 'source')) raw.exec("ALTER TABLE own_cards ADD COLUMN source TEXT NOT NULL DEFAULT ''")
  }

  // ---------- kesalahan ----------
  listMistakes(): readonly Mistake[] {
    return cached(this.raw, 'mistakes', () => this.readMistakes())
  }

  private readMistakes(): Mistake[] {
    return (this.raw.prepare('SELECT * FROM mistakes ORDER BY day DESC, id DESC').all() as Row[]).map((r) => ({
      id: Number(r.id),
      createdAt: Number(r.created_at),
      day: String(r.day),
      skill: String(r.skill) as Mistake['skill'],
      category: isi(String(r.category)),
      source: String(r.source),
      mine: String(r.mine),
      right: String(r.right_text),
      why: String(r.why),
      rule: String(r.rule)
    }))
  }

  addMistake(x: MistakeInput, now = Date.now()): number {
    const skill = String(x.skill)
    if (!(MISTAKE_SKILLS as string[]).includes(skill)) throw new Error(BAD_SUBJECT)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.day))) throw new Error(t('Tanggal tidak valid'))
    const m = { mine: str(x.mine), right: str(x.right), why: str(x.why), rule: str(x.rule) }
    if (!m.mine && !m.why && !m.rule) throw new Error(t('Isi minimal jawaban saya, alasan, atau aturan'))
    const r = this.raw
      .prepare('INSERT INTO mistakes(created_at, day, skill, category, source, mine, right_text, why, rule) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .run(now, String(x.day), skill, str(x.category, 80) || OTHER, str(x.source, 200), m.mine, m.right, m.why, m.rule)
    return Number(r.lastInsertRowid)
  }

  updateMistake(id: number, x: MistakeInput): void {
    if (!(MISTAKE_SKILLS as string[]).includes(String(x.skill))) throw new Error(BAD_SUBJECT)
    this.raw
      .prepare('UPDATE mistakes SET day = ?, skill = ?, category = ?, source = ?, mine = ?, right_text = ?, why = ?, rule = ? WHERE id = ?')
      .run(String(x.day), String(x.skill), str(x.category, 80) || OTHER, str(x.source, 200), str(x.mine), str(x.right), str(x.why), str(x.rule), Number(id))
  }

  deleteMistake(id: number): void {
    this.raw.prepare('DELETE FROM mistakes WHERE id = ?').run(Number(id))
    this.raw.prepare('DELETE FROM srs WHERE card_id = ?').run(`m${Number(id)}`)
  }

  // ---------- skor ----------
  listScores(): ScoreEntry[] {
    return (this.raw.prepare('SELECT * FROM scores ORDER BY day ASC, id ASC').all() as Row[]).map((r) => ({
      id: Number(r.id),
      createdAt: Number(r.created_at),
      day: String(r.day),
      skill: String(r.skill) as ScoreEntry['skill'],
      band: Number(r.band),
      source: String(r.source),
      note: String(r.note)
    }))
  }

  addScore(x: ScoreInput, now = Date.now()): number {
    if (!(SCORE_SKILLS as string[]).includes(String(x.skill))) throw new Error(BAD_SUBJECT)
    const band = Number(x.band)
    if (!validBand(band, String(x.skill))) {
      const { min, step } = PROFILE.score
      throw new Error(t('{nilai} harus {min}–{max}, kelipatan {step}', { nilai: cap(PROFILE.terms.score), min, max: maxFor(String(x.skill)), step: num(step) }))
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(x.day))) throw new Error(t('Tanggal tidak valid'))
    const r = this.raw.prepare('INSERT INTO scores(created_at, day, skill, band, source, note) VALUES(?, ?, ?, ?, ?, ?)').run(now, String(x.day), String(x.skill), band, str(x.source, 200), str(x.note, 500))
    return Number(r.lastInsertRowid)
  }

  deleteScore(id: number): void {
    this.raw.prepare('DELETE FROM scores WHERE id = ?').run(Number(id))
  }

  // ---------- kartu ----------
  private ownCard(x: OwnCardInput): { topic: string; front: string; back: string; ex: string } {
    const front = str(x?.front, 300)
    const back = str(x?.back, 300)
    if (!front || !back) throw new Error(t('Isi kedua sisi kartu'))
    return { topic: str(x.topic, 60) || t('Kartu saya'), front, back, ex: str(x.ex, 400) }
  }

  addOwnCard(x: OwnCardInput & { source?: string }, now = Date.now()): number {
    const c = this.ownCard(x)
    const { n } = this.raw.prepare('SELECT COUNT(*) AS n FROM own_cards').get() as { n: number }
    if (Number(n) >= OWN_MAX) throw new Error(t('Sudah ada {n} kartu sendiri. Hapus materi yang tidak dipakai dulu.', { n: OWN_MAX }))
    const r = this.raw.prepare('INSERT INTO own_cards(created_at, topic, front, back, ex, source) VALUES(?, ?, ?, ?, ?, ?)').run(now, c.topic, c.front, c.back, c.ex, sourceName(x.source))
    return Number(r.lastInsertRowid)
  }

  /** Satu materi sekaligus. Materi bernama sama ditambah isinya; kartu yang sisi depannya sudah ada tidak digandakan. */
  addOwnCards(source: string, list: OwnCardInput[], now = Date.now()): { name: string; added: number; same: number } {
    const name = sourceName(source)
    if (!name || !Array.isArray(list)) throw new Error(t('Beri nama materinya dulu'))
    const seen = new Set((this.raw.prepare('SELECT front FROM own_cards WHERE source = ?').all(name) as Row[]).map((r) => String(r.front).toLowerCase()))
    let [added, same] = [0, 0]
    this.raw.exec('BEGIN')
    try {
      for (const x of list) {
        const front = str(x?.front, 300).toLowerCase()
        if (seen.has(front)) same++
        else {
          this.addOwnCard({ ...x, source: name }, now)
          seen.add(front)
          added++
        }
      }
      this.raw.exec('COMMIT')
    } catch (e) {
      this.raw.exec('ROLLBACK')
      throw e
    }
    return { name, added, same }
  }

  updateOwnCard(id: number, x: OwnCardInput): void {
    const c = this.ownCard(x)
    this.raw.prepare('UPDATE own_cards SET topic = ?, front = ?, back = ?, ex = ? WHERE id = ?').run(c.topic, c.front, c.back, c.ex, Number(id))
  }

  /** Materi sendiri, yang terbaru dulu. */
  ownSources(): OwnSource[] {
    return (this.raw.prepare("SELECT source, COUNT(*) AS n FROM own_cards WHERE source != '' GROUP BY source ORDER BY MAX(id) DESC").all() as Row[]).map((r) => ({ name: String(r.source), cards: Number(r.n) }))
  }

  deleteOwnSource(name: string): void {
    this.raw.prepare("DELETE FROM srs WHERE card_id IN (SELECT 'o' || id FROM own_cards WHERE source = ?)").run(sourceName(name))
    this.raw.prepare("DELETE FROM own_cards WHERE source = ? AND source != ''").run(sourceName(name))
  }

  deleteOwnCard(id: number): void {
    this.raw.prepare('DELETE FROM own_cards WHERE id = ?').run(Number(id))
    this.raw.prepare('DELETE FROM srs WHERE card_id = ?').run(`o${Number(id)}`)
  }

  private srsMap(): Map<string, SrsState> {
    const m = new Map<string, SrsState>()
    for (const r of this.raw.prepare('SELECT * FROM srs').all() as Row[]) m.set(String(r.card_id), { box: Number(r.box), due: String(r.due), reviews: Number(r.reviews), lapses: Number(r.lapses) })
    return m
  }

  /** Semua kartu: dek dari profil, aturan dari Error Log, dan kartu buatan sendiri. */
  allCards(): readonly ReviewCard[] {
    return cached(this.raw, 'cards', () => this.readCards())
  }

  private readCards(): ReviewCard[] {
    const srs = this.srsMap()
    const mk = (id: string, deck: Deck, topic: string, front: string, hint: string, back: string, ex: string, source = ''): ReviewCard => {
      const s = srs.get(id)
      return { id, deck, topic, front, hint, back, ex, source, box: s?.box ?? 0, due: s?.due ?? null, reviews: s?.reviews ?? 0, lapses: s?.lapses ?? 0 }
    }
    const out: ReviewCard[] = []
    const seen = new Set<string>()
    for (const d of PROFILE.decks)
      for (const c of d.cards) {
        // ID tetap dari kunci kartu: progres ulasan bertahan walau urutan atau isi sisi belakang diubah.
        const id = str(`${d.prefix ?? d.id}:${(c.key ?? c.front).toLowerCase()}`, 300)
        if (seen.has(id)) continue
        seen.add(id)
        out.push(mk(id, d.id, c.topic, c.front, d.hint, c.back, c.ex ?? ''))
      }
    if (PROFILE.features.errorLog) for (const m of this.listMistakes()) {
      if (!m.rule) continue
      const front = m.mine ? `${m.mine}` : m.category
      const hint = m.mine ? t('{skill} · {category}: apa yang salah dan aturannya?', { skill: subjectLabel(m.skill), category: m.category }) : t('{skill}: sebutkan aturannya', { skill: subjectLabel(m.skill) })
      const back = [m.right && `✓ ${m.right}`, m.rule].filter(Boolean).join('\n')
      out.push(mk(`m${m.id}`, 'aturan', `${subjectLabel(m.skill)} · ${m.category}`, front, hint, back, m.why))
    }
    for (const r of this.raw.prepare('SELECT * FROM own_cards ORDER BY id').all() as Row[])
      out.push(mk(`o${Number(r.id)}`, 'milik', String(r.topic), String(r.front), t('Ingat sisi belakangnya'), String(r.back), String(r.ex), String(r.source)))
    return out
  }

  grade(cardId: string, g: Grade, today: string, testDay: string | null, now = Date.now()): SrsState {
    const id = str(cardId, 300)
    if (![0, 1, 2].includes(g)) throw new Error(t('Nilai tidak valid'))
    if (!this.allCards().some((c) => c.id === id)) throw new Error(t('Kartu tidak ditemukan'))
    const prev = this.srsMap().get(id) ?? null
    const next = gradeCard(prev, g, today, testDay)
    this.raw
      .prepare('INSERT INTO srs(card_id, box, due, reviews, lapses, last_at) VALUES(?, ?, ?, ?, ?, ?) ON CONFLICT(card_id) DO UPDATE SET box = excluded.box, due = excluded.due, reviews = excluded.reviews, lapses = excluded.lapses, last_at = excluded.last_at')
      .run(id, next.box, next.due, next.reviews, next.lapses, now)
    return next
  }

  reviewedToday(dayStartMs: number): number {
    const r = this.raw.prepare('SELECT COUNT(*) AS n FROM srs WHERE last_at >= ?').get(dayStartMs) as Row
    return Number(r.n)
  }

  // ---------- target sesi ----------
  goalsDone(sessionId: number): number[] {
    return (this.raw.prepare('SELECT idx FROM session_goals WHERE session_id = ? AND done_at IS NOT NULL ORDER BY idx').all(sessionId) as Row[]).map((r) => Number(r.idx))
  }

  setGoal(sessionId: number, idx: number, done: boolean, now = Date.now()): number[] {
    this.raw
      .prepare('INSERT INTO session_goals(session_id, idx, done_at) VALUES(?, ?, ?) ON CONFLICT(session_id, idx) DO UPDATE SET done_at = excluded.done_at')
      .run(Number(sessionId), Number(idx), done ? now : null)
    return this.goalsDone(sessionId)
  }
}

export { isSkill }
