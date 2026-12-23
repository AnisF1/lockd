import { makeCards, type MadeCard } from '../../../shared/cardMaker'
import { extOf, fileBlocks, textBlocks, whyUnreadable } from '../../../shared/docText'
import { t } from '../../../shared/i18n'

// Berkas pengguna → kartu, seluruhnya di dalam jendela app: tidak ada yang dikirim ke internet.
// Dimuat hanya saat dipakai (lihat AddMaterial.tsx).

const MAX_BYTES = 120 * 1024 * 1024
export const EMPTY_TEXT = (): Error => new Error(t('Tidak ada kalimat, tabel, atau istilah yang bisa dijadikan kartu di sini.'))

export async function cardsFromFile(file: File, onPage: (page: number, total: number) => boolean): Promise<MadeCard[]> {
  const why = whyUnreadable(file.name)
  if (why) throw new Error(why)
  if (file.size > MAX_BYTES) throw new Error(t('Berkas ini lebih besar dari {n} MB', { n: MAX_BYTES / 1024 / 1024 }))
  const bytes = new Uint8Array(await file.arrayBuffer())
  const pdf = extOf(file.name) === '.pdf'
  const blocks = pdf
    ? await (await import('./pdf')).readPdf(bytes, onPage).catch((e: Error) => {
        throw /Password|InvalidPDF|MissingPDF/.test(e.name) ? new Error(t('Berkas ini rusak atau dikunci kata sandi, jadi tidak bisa dibaca')) : e
      })
    : await fileBlocks(file.name, bytes)
  if (pdf && !blocks.length) throw new Error(t('PDF ini hasil scan (gambar tanpa teks), jadi isinya tidak bisa dibaca. Salin isinya lewat "Tempel teks".'))
  const cards = makeCards(blocks)
  if (!cards.length) throw EMPTY_TEXT()
  return cards
}

export function cardsFromText(text: string): MadeCard[] {
  const cards = makeCards(textBlocks(text))
  if (!cards.length) throw EMPTY_TEXT()
  return cards
}
