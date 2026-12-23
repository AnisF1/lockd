import { readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

// Data pdf.js yang hanya dibaca bila sebuah PDF membutuhkannya: peta huruf CJK, huruf standar, dan pembaca gambar
// JPEG 2000/JBIG2. Tanpa ini PDF berbahasa Jepang dan buku hasil scan tampil kosong. (quickjs = skrip di dalam PDF: tidak dipakai.)
/** `folder`: tempat halaman yang memakainya, relatif terhadap hasil build (demo web ada di demo/). */
export const dataPdf = (folder = '') => ({
  name: 'data-pdf',
  generateBundle(this: { emitFile: (f: { type: 'asset'; fileName: string; source: Uint8Array }) => void }) {
    const asal = resolve('node_modules/pdfjs-dist')
    for (const [dir, pakai] of [['cmaps', /./], ['standard_fonts', /./], ['wasm', /^(LICENSE_(?!.*QUICKJS)|jbig2\.wasm|openjpeg\.wasm|qcms)/]] as const)
      for (const f of readdirSync(join(asal, dir))) if (pakai.test(f)) this.emitFile({ type: 'asset', fileName: `${folder}pdf/${dir}/${f}`, source: readFileSync(join(asal, dir, f)) })
  }
})
