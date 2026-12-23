import type { Lang } from '../i18n'

// Isi profil (nama subjek, kartu, strategi, tautan) juga dua bahasa. Kamusnya satu (isi.ts, Indonesia → Inggris) dan
// dipakai dua arah: isi bawaan maupun kustomisasi yang belum diubah pengguna ikut berganti saat bahasa app diganti.
// Tulisan pengguna sendiri tidak ada di kamus, jadi tidak pernah tersentuh.

/** Kolom yang bukan teks tampilan. */
const SKIP = new Set(['id', 'key', 'short', 'skill', 'subject', 'icon', 'color', 'barColor', 'tone', 'm', 'handle', 'prefix', 'slug', 'dataFolder', 'projectFolder', 'appId', 'accent', 'mode', 'aggregate', 'planSubjects', 'mistakeSubject', 'scoreSubject', 'defaultExam', 'defaultTask', 'channels', 'allowDomains', 'googleExtra', 'embedSites', 'timeUrls', 'block', 'unblock', 'exes', 'helpers', 'launch', 'probe', 'word'])

/** Kalimat yang disusun dari topik pilihan pengguna. */
const POLA: Array<[RegExp, string, RegExp, string]> = [
  [/^Siap fokus belajar (.+)\?$/, 'Ready to focus on $1?', /^Ready to focus on (.+)\?$/, 'Siap fokus belajar $1?'],
  [/^Target belajar (.+)$/, '$1 goal', /^(.+) goal$/, 'Target belajar $1'],
  [/^Target (.+)$/, '$1 target', /^(.+) target$/, 'Target $1'],
  [/^Aku janji belajar (.+) selama \{jam\} jam$/, 'I commit to studying $1 for {jam} hours', /^I commit to studying (.+) for \{jam\} hours$/, 'Aku janji belajar $1 selama {jam} jam']
]

export function pembalik(isi: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(isi).map(([a, b]) => [b, a]))
}

/** Fungsi penerjemah satu teks isi ke bahasa tujuan. `lama` memperbarui teks bawaan versi lama yang tersimpan di kustomisasi. */
export function penerjemah(isi: Record<string, string>, lang: Lang, lama: Record<string, string> = {}): (s: string) => string {
  const map = lang === 'en' ? isi : pembalik(isi)
  return (asal) => {
    const s = Object.hasOwn(lama, asal) ? lama[asal] : asal.replace(/^Saya berkomitmen belajar (.+) selama \{jam\} jam$/, 'Aku janji belajar $1 selama {jam} jam')
    const hit = Object.hasOwn(map, s) ? map[s] : undefined
    if (hit !== undefined) return hit
    for (const [id, en, reEn, balik] of POLA) {
      const m = s.match(lang === 'en' ? id : reEn)
      if (m) return (lang === 'en' ? en : balik).replace('$1', (Object.hasOwn(map, m[1]) ? map[m[1]] : m[1]))
    }
    return s
  }
}

/** `terms.subject` adalah kata ("subjek"), bukan id seperti `subject` di tempat lain. */
const istilah = (x: unknown, tr: (s: string) => string) => (x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, s]) => [k, typeof s === 'string' ? tr(s) : s])) : x)

/** Salinan `v` dengan semua teks tampilannya diterjemahkan. */
export function terjemahkan<T>(v: T, tr: (s: string) => string): T {
  if (typeof v === 'string') return tr(v) as T
  if (Array.isArray(v)) return v.map((x) => terjemahkan(x, tr)) as T
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'terms' ? istilah(x, tr) : SKIP.has(k) ? x : terjemahkan(x, tr)])) as T
  }
  return v
}

/** Kunci kartu ditetapkan dari sisi depan aslinya, supaya progres ulasan tetap sama di kedua bahasa. */
export function kunciKartu<T>(profile: T): T {
  const p = profile as { decks?: Array<{ cards?: Array<{ front?: string; key?: string }> }> }
  if (!Array.isArray(p?.decks)) return profile
  return { ...profile, decks: p.decks.map((d) => ({ ...d, cards: (d.cards ?? []).map((c) => ({ ...c, key: c.key || c.front })) })) }
}
