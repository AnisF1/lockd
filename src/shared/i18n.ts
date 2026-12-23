// Dua bahasa: teks sumber berbahasa Indonesia sekaligus menjadi kuncinya, kamus Inggris di i18n/en.ts.
//   t('Blok {i} dari {n}', { i: 1, n: 3 })
// Bahasa dipilih sebelum modul lain dimuat (main: profileBoot.ts, tampilan: main.tsx), jadi t() juga aman di konstanta modul.
// Kamus tidak dimuat sama sekali bila app berbahasa Indonesia. tests/i18n.test.ts memastikan tidak ada teks yang terlewat.
export type Lang = 'id' | 'en'
export type Vars = Record<string, string | number | null | undefined>

export const LANGS: Array<{ id: Lang; label: string }> = [
  { id: 'id', label: 'Bahasa Indonesia' },
  { id: 'en', label: 'English' }
]

export let LANG: Lang = 'id'
/** Locale untuk tanggal & jam. */
export let LOCALE = 'id-ID'
let dict: Record<string, string> = {}

export function initI18n(lang: Lang, dictionary: Record<string, string> = {}): void {
  LANG = lang
  LOCALE = lang === 'en' ? 'en-GB' : 'id-ID'
  dict = lang === 'en' ? dictionary : {}
}

export const isLang = (x: unknown): x is Lang => x === 'id' || x === 'en'

/** Isi {nama} di dalam teks. Bentuk jamak ditulis "satu||banyak" dan dipilih dari angka pertama. */
export function fill(s: string, vars?: Vars): string {
  let out = s
  if (out.includes('||')) {
    const [one, many] = out.split('||')
    const n = vars ? Object.values(vars).find((v) => typeof v === 'number') : undefined
    out = n === 1 ? one : many
  }
  return vars ? out.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k] ?? '') : m)) : out
}

export function t(s: string, vars?: Vars): string {
  return fill(dict[s] ?? s, vars)
}

/** Kata benda setelah angka, untuk istilah yang bisa diganti pengguna ("4 subjects"). Bahasa Indonesia tidak berubah. */
export function jamak(n: number, word: string): string {
  if (LANG !== 'en' || n === 1) return word
  if (/[^aeiou]y$/i.test(word)) return word.slice(0, -1) + 'ies'
  return word + (/(s|x|z|ch|sh)$/i.test(word) ? 'es' : 's')
}

/** Angka dengan pemisah desimal sesuai bahasa (1,5 atau 1.5). */
export const num = (x: number | string): string => (LANG === 'en' ? String(x) : String(x).replace('.', ','))
