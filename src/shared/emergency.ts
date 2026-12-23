import { t } from './i18n'
// Logika murni emergency exit (dipakai renderer untuk umpan balik dan main untuk validasi akhir).

export function countWords(text: string): number {
  const m = text.trim().match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu)
  return m ? m.length : 0
}

export type TypingStatus = { ok: true; complete: boolean; progress: number } | { ok: false; errorAt: number }

/** Ketik ulang persis: input harus selalu prefix dari target. Satu karakter salah = gagal. */
export function checkTyping(target: string, input: string): TypingStatus {
  const n = Math.min(target.length, input.length)
  for (let i = 0; i < n; i++) if (target[i] !== input[i]) return { ok: false, errorAt: i }
  if (input.length > target.length) return { ok: false, errorAt: target.length }
  return { ok: true, complete: input.length === target.length, progress: target.length ? input.length / target.length : 1 }
}

export function splitParagraphs(text: string): string[] {
  return text
    .split(/\n\s*\n|\r\n\s*\r\n/)
    .map((p) => normalizeParagraph(p))
    .filter((p) => p.length > 0)
}

export function normalizeParagraph(p: string): string {
  return p.toLowerCase().replace(/[\s ]+/g, ' ').trim()
}

/** Paragraf yang identik dengan paragraf esai darurat sebelumnya. */
export function duplicateParagraphs(essay: string, previousEssays: string[]): string[] {
  const prev = new Set(previousEssays.flatMap(splitParagraphs))
  return splitParagraphs(essay).filter((p) => prev.has(p))
}

export interface EssayCheck {
  ok: boolean
  words: number
  errors: string[]
  /** Isinya menyalin (bukan sekadar kurang panjang atau kurang lama): ulang dari tahap 1. */
  copied: boolean
}

export function validateEssay(essay: string, previousEssays: string[], editorMs: number, minWords: number, minMs: number, minParagraphs = 3): EssayCheck {
  const errors: string[] = []
  const words = countWords(essay)
  if (words < minWords) errors.push(t('Minimal {minWords} kata (sekarang {words})', { minWords, words }))
  if (editorMs < minMs) errors.push(minMs >= 60_000 ? t('Minimal {n} menit di editor', { n: Math.round(minMs / 60_000) }) : t('Minimal {n} detik di editor', { n: Math.round(minMs / 1000) }))
  const paragraphs = splitParagraphs(essay)
  if (paragraphs.length < minParagraphs) errors.push(t('Esai harus terdiri dari minimal {minParagraphs} paragraf (pisahkan dengan baris kosong)', { minParagraphs }))
  const repeated = new Set(paragraphs).size !== paragraphs.length
  const reused = duplicateParagraphs(essay, previousEssays).length > 0
  if (repeated) errors.push(t('Ada paragraf yang diulang di esai ini'))
  if (reused) errors.push(t('Ada paragraf yang identik dengan esai darurat sebelumnya'))
  return { ok: errors.length === 0, words, errors, copied: repeated || reused }
}

export function pickRandom<T>(arr: readonly T[], exclude: number | null, rnd: () => number = Math.random): number {
  if (arr.length <= 1) return 0
  let i = Math.floor(rnd() * arr.length)
  if (i === exclude) i = (i + 1) % arr.length
  return i
}
