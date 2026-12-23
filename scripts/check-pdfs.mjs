// Cek semua PDF di folder materi dengan pdf.js (versi yang sama dengan app): bisa dibuka? halaman bisa diurai?
// Hanya membaca berkas. Pakai: node scripts/check-pdfs.mjs [folder] [--all-pages]
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadProfile, readJson } from './profil.mjs'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'

const { app, library } = loadProfile()
const custom = readJson(join(process.env.APPDATA ?? '', app.dataFolder, 'kustom.json'))
const arg = process.argv.slice(2).find((a) => !a.startsWith('--'))
const ROOT = arg ? resolve(arg) : (custom.materialsRoot ?? resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'))
const SKIP = new Set([app.projectFolder, ...library.exclude].map((x) => x.toLowerCase()))
const allPages = process.argv.includes('--all-pages')
const files = []
const walk = (d, depth) => {
  for (const n of readdirSync(d)) {
    if (n.startsWith('.') || (depth === 0 && (SKIP.has(n.toLowerCase()) || n.startsWith('_')))) continue
    const p = join(d, n)
    let st
    try { st = statSync(p) } catch { continue }
    if (st.isDirectory()) walk(p, depth + 1)
    else if (n.toLowerCase().endsWith('.pdf')) files.push(p)
  }
}
walk(ROOT, 0)
const bad = []
let ok = 0
for (const f of files) {
  const rel = relative(ROOT, f)
  const warn = []
  try {
    const data = new Uint8Array(readFileSync(f))
    const doc = await pdfjs.getDocument({ data, verbosity: 0 }).promise
    const pages = allPages ? doc.numPages : Math.min(doc.numPages, 3)
    for (let i = 1; i <= pages; i++) {
      const p = await doc.getPage(i)
      await p.getOperatorList()
    }
    ok++
    if (warn.length) bad.push({ rel, kind: 'warn', msg: warn.join('; ') })
    await doc.destroy()
  } catch (e) {
    bad.push({ rel, kind: 'error', msg: `${e?.name}: ${e?.message}` })
  }
}
console.log(`PDF: ${files.length}, terbuka: ${ok}, masalah: ${bad.length}`)
for (const b of bad) console.log(` - [${b.kind}] ${b.rel} → ${b.msg}`)
