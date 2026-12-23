import * as pdfjs from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { pdfBlocks, type DocBlock, type PdfItem } from '../../../shared/docText'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

// Disalin ke folder pdf/ saat build (lihat vite.data-pdf.ts)
const data = (dir: string) => new URL(`pdf/${dir}/`, document.baseURI).href
const DATA_PDF = { cMapUrl: data('cmaps'), cMapPacked: true, standardFontDataUrl: data('standard_fonts'), wasmUrl: data('wasm') }

export type PdfDoc = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>
export const openPdf = (src: { url: string } | { data: Uint8Array }): ReturnType<typeof pdfjs.getDocument> => pdfjs.getDocument({ ...src, ...DATA_PDF })

/** Buku yang sangat tebal dibaca sampai halaman ini saja. */
const MAX_PAGES = 500

/** Teks sebuah PDF. `onPage` mengembalikan false untuk berhenti di tengah jalan. */
export async function readPdf(bytes: Uint8Array, onPage: (page: number, total: number) => boolean): Promise<DocBlock[]> {
  const task = openPdf({ data: bytes })
  try {
    const doc = await task.promise
    const total = Math.min(MAX_PAGES, doc.numPages)
    const pages: PdfItem[][] = []
    for (let i = 1; i <= total && onPage(i, total); i++) {
      const page = await doc.getPage(i)
      pages.push((await page.getTextContent()).items as PdfItem[])
      page.cleanup()
    }
    return pdfBlocks(pages)
  } finally {
    void task.destroy()
  }
}
