// Profil aktif. Diisi SEBELUM modul ini dimuat:
//  - proses utama: src/main/profileBoot.ts (impor pertama di index.ts) membaca profil.json + konten.json + kustom.json
//  - tampilan: preload menitipkan salinannya di window.fortress.profile
//  - tes: tests/setup.ts
// Tanpa itu semua dipakai profil dasar yang netral, supaya tidak pernah gagal dimuat.
import { normalizeProfile, overallMax, subjectMax, type Profile, type SubjectDef } from './profileCore'

interface Injected {
  __FORTRESS_PROFILE__?: Profile
  fortress?: { profile?: string }
}

function active(): Profile {
  const g = globalThis as unknown as Injected
  if (g.__FORTRESS_PROFILE__) return g.__FORTRESS_PROFILE__
  if (typeof g.fortress?.profile === 'string') {
    try {
      return JSON.parse(g.fortress.profile) as Profile
    } catch {
      /* pakai profil dasar */
    }
  }
  return normalizeProfile()
}

export const PROFILE: Profile = active()

export const SUBJECTS: SubjectDef[] = PROFILE.subjects
export const SUBJECT_IDS: string[] = SUBJECTS.map((s) => s.id)
export const SCORED_IDS: string[] = SUBJECTS.filter((s) => s.scored).map((s) => s.id)
const BY_ID = new Map(SUBJECTS.map((s) => [s.id, s]))

/** Subjek yang sudah dihapus dari profil tetap punya nama & warna, supaya riwayat lama tidak rusak. */
export function subjectOf(id: string | null | undefined): SubjectDef {
  return (id != null && BY_ID.get(id)) || { id: id ?? '', label: id || '—', short: (id ?? '').slice(0, 1).toUpperCase(), color: '#94a3b8', scored: false, errorCategories: [] }
}
export const subjectLabel = (id: string | null | undefined): string => subjectOf(id).label
export const subjectColor = (id: string | null | undefined): string => subjectOf(id).color
export const subjectBar = (id: string | null | undefined): string => {
  const s = subjectOf(id)
  return s.barColor || s.color
}
/** Warna tulisan yang selalu terbaca (WCAG ≥ 4,5) di atas warna subjek mana pun, termasuk warna pilihan pengguna. */
export function inkOn(hex: string): string {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex)
  if (!m) return '#ffffff'
  const [r, g, b] = m.slice(1).map((x) => {
    const c = parseInt(x, 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  const l = 0.2126 * r + 0.7152 * g + 0.0722 * b
  return 1.05 / (l + 0.05) >= 4.5 ? '#ffffff' : '#000000'
}
export const categoriesFor = (id: string): string[] => [...new Set([...subjectOf(id).errorCategories, PROFILE.defaults.otherCategory])]

export const maxFor = (id: string): number => subjectMax(PROFILE, id)
export const OVERALL_MAX: number = overallMax(PROFILE)

/** Target untuk satu subjek, diturunkan dari target keseluruhan. */
export function targetFor(id: string, overallTarget: number): number {
  const { aggregate, step, max } = PROFILE.score
  const own = maxFor(id)
  if (aggregate === 'sum') return roundScore((overallTarget * own) / OVERALL_MAX)
  if (own === max) return overallTarget
  return Math.round((overallTarget * own) / max / step) * step
}

/** Pembulatan ke kelipatan step, .5 langkah naik (untuk IELTS: rata-rata .25 → .5, .75 → band berikutnya). */
export function roundScore(x: number): number {
  const { step } = PROFILE.score
  return cleanNumber(Math.floor(x / step + 0.5 + 1e-9) * step)
}
/** Buang sisa pembulatan biner (0.30000000000000004 → 0.3). */
export function cleanNumber(x: number): number {
  return Number(x.toFixed(6))
}
/** Semua nilai yang bisa dipilih; null bila terlalu banyak untuk daftar pilihan (pakai kolom angka). */
export function scoreOptions(from: number, to: number, limit = 40): number[] | null {
  const { step } = PROFILE.score
  const n = Math.round((to - from) / step)
  if (n + 1 > limit) return null
  return Array.from({ length: n + 1 }, (_, i) => cleanNumber(from + i * step))
}
/** Jumlah angka di belakang koma sesuai step (0,5 → 1). */
export const SCORE_DIGITS: number = Math.min(3, (String(PROFILE.score.step).split('.')[1] ?? '').length)

/** Huruf pertama kapital / kecil, untuk menyusun kalimat dari istilah profil. */
/** Topik untuk disisipkan di tengah kalimat. Kosong bila topiknya umum ("apa saja"), lalu spasinya dirapatkan oleh rapat(). */
export const TOPIK: string = ['apa saja', 'anything', 'materimu', 'your materials'].includes(PROFILE.app.topic) ? '' : PROFILE.app.topic
export const rapat = (s: string): string => s.replace(/ {2,}/g, ' ').replace(/ ([.…,])/g, '$1')

export const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)
export const uncap = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1)

export const on = (f: keyof Profile['features']): boolean => PROFILE.features[f]
