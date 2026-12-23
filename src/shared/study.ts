import { t } from './i18n'
import { cleanNumber, maxFor, PROFILE, roundScore, SCORED_IDS, SUBJECT_IDS, subjectLabel, subjectOf } from './profile'
import type { StrategyDef } from './profileCore'

// ---------- Lab belajar: Error Log, skor band, kartu ulasan (pengulangan berjarak) ----------
// Aturan dari setiap kesalahan otomatis jadi kartu ulasan, dan jadwal ulasan dipadatkan menjelang tanggal ujian.

/** ID subjek (profil: subjects[]). Yang punya nilai: scored. */
export type ScoreSkill = string
export const SCORE_SKILLS: ScoreSkill[] = SCORED_IDS
export type MistakeSkill = string
export const MISTAKE_SKILLS: MistakeSkill[] = SUBJECT_IDS

export interface Mistake {
  id: number
  createdAt: number
  day: string
  skill: MistakeSkill
  category: string
  source: string
  /** Jawaban/tulisan saya (yang salah). */
  mine: string
  /** Versi yang benar. */
  right: string
  why: string
  /** Aturan yang dipelajari: jadi kartu ulasan. */
  rule: string
}
export type MistakeInput = Omit<Mistake, 'id' | 'createdAt'>

export interface ScoreEntry {
  id: number
  createdAt: number
  day: string
  skill: ScoreSkill
  band: number
  source: string
  note: string
}
export type ScoreInput = Omit<ScoreEntry, 'id' | 'createdAt'>

/** ID dek: dek dari profil, lalu dua dek bawaan ('aturan' dari Error Log, 'milik' buatan sendiri). */
export type Deck = string
type Tone = 'accent' | 'ok' | 'warn' | 'danger' | 'neutral'
export const DECK_LABEL: Record<Deck, string> = {
  ...Object.fromEntries(PROFILE.decks.map((d) => [d.id, d.label])),
  ...(PROFILE.features.errorLog ? { aturan: t('Aturan dari kesalahan') } : {}),
  milik: t('Kartu saya')
}
export const DECK_TONE: Record<Deck, Tone> = { ...Object.fromEntries(PROFILE.decks.map((d) => [d.id, d.tone])), aturan: 'danger', milik: 'warn' }

export interface ReviewCard {
  id: string
  deck: Deck
  topic: string
  /** Sisi depan (yang harus diingat jawabannya). */
  front: string
  /** Petunjuk kecil di sisi depan. */
  hint: string
  back: string
  ex: string
  /** Materi asal kartu sendiri (nama berkas atau nama yang ditulis pengguna); kosong = kartu satuan. */
  source: string
  box: number
  due: string | null
  reviews: number
  lapses: number
}

/** Pilihan dek yang berisi materi sendiri: awalan ini lalu nama materinya (beberapa dipisah baris baru). */
const SOURCE = 'sumber:'
export const sourceDeck = (...names: string[]): string => SOURCE + names.join('\n')
export const deckSources = (deck: string): string[] => (deck.startsWith(SOURCE) ? deck.slice(SOURCE.length).split('\n') : [])
export function inDeck(c: ReviewCard, deck: string): boolean {
  return deck === 'all' || (deck.startsWith(SOURCE) ? c.deck === 'milik' && deckSources(deck).includes(c.source) : c.deck === deck)
}
/** Materi sendiri diulas sebanyak ini per putaran, bukan ratusan kartu sekaligus. */
export const SOURCE_ROUND = 30
/** Batas kartu sendiri, supaya daftar kartu tetap ringan di laptop lama. */
export const OWN_MAX = 5000

export interface OwnSource {
  name: string
  cards: number
}
export interface OwnCardInput {
  topic?: string
  front: string
  back: string
  ex?: string
}

export interface SrsState {
  box: number
  due: string
  reviews: number
  lapses: number
}

/** Interval (hari) per kotak Leitner. Kotak terakhir = dikuasai. */
export const SRS_INTERVALS: number[] = PROFILE.srs.intervals
export const MAX_BOX = SRS_INTERVALS.length - 1
export const NEW_PER_DAY: number = PROFILE.srs.newPerDay

export type Grade = 0 | 1 | 2 // lupa, ragu, ingat

export function addDays(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number)
  const dt = new Date(y, m - 1, d + n)
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
}

export function daysBetween(a: string, b: string): number {
  const [y1, m1, d1] = a.split('-').map(Number)
  const [y2, m2, d2] = b.split('-').map(Number)
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86_400_000)
}

/**
 * Nilai kartu. Bila tanggal tes diketahui dan jadwal berikutnya jatuh setelah H-1, kartu dijadwalkan ulang
 * paling lambat H-1, supaya semuanya sempat diulang sekali lagi sebelum tes.
 */
export function gradeCard(prev: SrsState | null, g: Grade, today: string, testDay?: string | null): SrsState {
  const box0 = prev?.box ?? 0
  let box: number
  let days: number
  if (g === 0) {
    box = 1
    days = 1
  } else if (g === 1) {
    box = Math.max(1, box0)
    days = Math.max(1, Math.floor(SRS_INTERVALS[box] / 2))
  } else {
    // Kartu baru yang langsung diingat tidak perlu mulai dari kotak 1.
    box = Math.min(MAX_BOX, box0 === 0 ? 2 : box0 + 1)
    days = Math.max(1, SRS_INTERVALS[box])
  }
  let due = addDays(today, days)
  if (testDay && daysBetween(today, testDay) > 1 && daysBetween(due, testDay) < 1) due = addDays(testDay, -1)
  return { box, due, reviews: (prev?.reviews ?? 0) + 1, lapses: (prev?.lapses ?? 0) + (g === 0 ? 1 : 0) }
}

/** Antrean hari ini: kartu jatuh tempo (paling lama dulu), lalu kartu aturan baru, lalu kartu baru lain (maks. NEW_PER_DAY). */
export function buildQueue(cards: readonly ReviewCard[], today: string, newLimit = NEW_PER_DAY): ReviewCard[] {
  const due = cards.filter((c) => c.due && c.due <= today).sort((a, b) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : a.box - b.box))
  const fresh = cards.filter((c) => !c.due)
  // Kartu yang ditulis satu per satu didahulukan; hasil dari berkas ikut jatah kartu baru harian.
  const own = (c: ReviewCard) => c.deck === 'aturan' || (c.deck === 'milik' && !c.source)
  const rules = fresh.filter(own)
  const others = fresh.filter((c) => !own(c))
  return [...due, ...rules, ...others.slice(0, Math.max(0, newLimit - rules.length))]
}

export function boxCounts(cards: readonly ReviewCard[]): number[] {
  const out = SRS_INTERVALS.map(() => 0)
  for (const c of cards) out[c.due ? Math.min(MAX_BOX, Math.max(0, c.box)) : 0]++
  return out
}

// ---------- skor ----------

/** Pembulatan nilai ke kelipatan langkah profil (IELTS: rata-rata .25 → naik ke .5, .75 → naik ke band berikutnya). */
export function roundBand(x: number): number {
  return roundScore(x)
}

export function validBand(b: number, skill?: string): boolean {
  const { min, max, step } = PROFILE.score
  const k = (b - min) / step
  return Number.isFinite(b) && b >= min && b <= (skill ? maxFor(skill) : max) && Math.abs(k - Math.round(k)) < 1e-6
}

/** Skor terbaru per subjek dan nilai gabungan (hanya bila semua subjek yang dinilai punya skor). */
export function latestBands(scores: ScoreEntry[]): { bySkill: Partial<Record<ScoreSkill, ScoreEntry>>; overall: number | null } {
  const bySkill: Partial<Record<ScoreSkill, ScoreEntry>> = {}
  for (const s of [...scores].sort((a, b) => (a.day === b.day ? a.createdAt - b.createdAt : a.day < b.day ? -1 : 1))) bySkill[s.skill] = s
  const vals = SCORE_SKILLS.map((k) => bySkill[k]?.band)
  if (!vals.length || !vals.every((v) => typeof v === 'number')) return { bySkill, overall: null }
  const sum = (vals as number[]).reduce((a, b) => a + b, 0)
  return { bySkill, overall: PROFILE.score.aggregate === 'sum' ? cleanNumber(sum) : roundBand(sum / vals.length) }
}

/** Jumlah jawaban benar → nilai: dari tabel konversi subjek (profil: subjects[].raw.table), atau proporsional bila tidak ada tabel. */
export function rawToBand(skill: ScoreSkill, raw: number): number {
  const def = subjectOf(skill).raw
  const { min } = PROFILE.score
  if (!def) return min
  if (def.table?.length) {
    for (const [least, band] of def.table) if (raw >= least) return band
    return min
  }
  return roundScore(min + (Math.min(def.total, Math.max(0, raw)) / def.total) * (maxFor(skill) - min))
}

// ---------- pola kesalahan ----------

export function mistakePatterns(list: readonly Mistake[], sinceDay?: string): Array<{ key: string; skill: MistakeSkill; category: string; count: number }> {
  const m = new Map<string, { key: string; skill: MistakeSkill; category: string; count: number }>()
  for (const x of list) {
    if (sinceDay && x.day < sinceDay) continue
    const key = `${subjectLabel(x.skill)} · ${x.category}`
    const e = m.get(key) ?? { key, skill: x.skill, category: x.category, count: 0 }
    e.count++
    m.set(key, e)
  }
  return [...m.values()].sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
}

export function mistakesCsv(list: readonly Mistake[]): string {
  const rows = [['tanggal', PROFILE.terms.subject, 'kategori', 'sumber', t('jawaban saya'), t('yang benar'), 'kenapa', 'aturan'], ...list.map((e) => [e.day, subjectLabel(e.skill), e.category, e.source, e.mine, e.right, e.why, e.rule])]
  return '﻿' + rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\r\n')
}

// ---------- strategi ("Jurus") ----------

export type Jurus = StrategyDef

/** Jurus pertama yang pola regex-nya cocok dengan jalur materi (urutan = prioritas). */
export function jurusFor(list: Jurus[], rel: string): Jurus | null {
  for (const j of list) {
    try {
      if (new RegExp(j.m, 'i').test(rel)) return j
    } catch {
      /* pola rusak dilewati */
    }
  }
  return null
}

export function isSkill(x: string): boolean {
  return SUBJECT_IDS.includes(x)
}
