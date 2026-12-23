// Terapkan identitas dari profil.json ke berkas yang tidak bisa membacanya sendiri:
// package.json, skrip pemulihan, judul halaman, dan warna ikon. Aman dijalankan berulang kali.
//   node scripts/terapkan-profil.mjs         → tulis
//   node scripts/terapkan-profil.mjs --cek   → hanya periksa profil
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ACCENTS } from '../src/shared/accents.ts'
import { ISI } from '../src/shared/i18n/isi.ts'
import { penerjemah, terjemahkan } from '../src/shared/i18n/terjemah.ts'
import { checkFull, loadProfile, ROOT } from './profil.mjs'

const p = loadProfile()
const { errors, warnings } = checkFull(p)
for (const w of warnings) console.warn(`[profil] periksa: ${w}`)
if (errors.length) {
  for (const e of errors) console.error(`[profil] SALAH: ${e}`)
  process.exit(1)
}
console.log(`[profil] ${p.app.name} (${p.app.topic}) · ${p.subjects.length} ${p.terms.subject} · ${p.decks.reduce((n, d) => n + d.cards.length, 0)} kartu · data di %APPDATA%\\${p.app.dataFolder}`)
if (process.argv.includes('--cek')) process.exit(0)

const { app } = p
const helper = `${app.slug}-helper.exe`
/** Tulis hanya bila isinya berubah, supaya waktu ubah berkas (dan cache build) tidak ikut berubah. */
const put = (rel, text) => {
  const f = join(ROOT, rel)
  if (existsSync(f) && readFileSync(f, 'utf8') === text) return
  writeFileSync(f, text)
  console.log(`[profil] ${rel} diperbarui`)
}
const edit = (rel, fn) => put(rel, fn(readFileSync(join(ROOT, rel), 'utf8')))

// 1) package.json: nama exe, ID installer, nama berkas hasil build, pintasan
edit('package.json', (t) => {
  const j = JSON.parse(t)
  const art = app.name.replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
  Object.assign(j, { name: app.slug, productName: app.name, description: app.description, author: j.author ?? app.name })
  Object.assign(j.build, { appId: `local.${app.dataFolder.toLowerCase()}.app`, productName: app.name })
  j.build.portable.artifactName = `${art}-\${version}-portable.\${ext}`
  j.build.nsis.artifactName = `${art}-\${version}-setup.\${ext}`
  j.build.nsis.shortcutName = app.name
  return JSON.stringify(j, null, 2) + '\n'
})
const lock = join(ROOT, 'package-lock.json')
if (existsSync(lock)) {
  const j = JSON.parse(readFileSync(lock, 'utf8'))
  j.name = app.slug
  if (j.packages?.['']) j.packages[''].name = app.slug
  put('package-lock.json', JSON.stringify(j, null, 2) + '\n')
}

// 2) skrip PowerShell: blok variabel di antara penanda. Pemulihan harus bisa jalan tanpa Node dan tanpa app.
const q = (s) => `'${s.replace(/'/g, "''")}'`
const vars = `# >>> profil (ditulis scripts/terapkan-profil.mjs)
$AppName = ${q(app.name)}
$DataFolder = ${q(app.dataFolder)}
$ProjectFolder = ${q(app.projectFolder)}
$HelperExe = ${q(helper)}
# <<< profil`
for (const f of ['tools/pemulihan_sistem.ps1', 'scripts/pasang-build-baru.ps1', 'scripts/demo/system-state.ps1']) edit(f, (t) => t.replace(/# >>> profil[\s\S]*?# <<< profil/, () => vars))
edit('PEMULIHAN_SISTEM.bat', (t) => t.replace(/^rem .* - pemulihan sistem\./m, () => `rem ${app.name} - pemulihan sistem.`).replace(/^title .*$/m, (l) => `title ${app.name} - Pemulihan Sistem${l.endsWith('\r') ? '\r' : ''}`))

// 3) judul halaman sebelum React dimuat
const html = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;')
edit('src/renderer/index.html', (t) => t.replace(/<title>.*<\/title>/, () => `<title>${html(app.name)}</title>`))

// 4) warna ikon (dibuat ulang lewat: npm run icon)
const mix = (hex, to, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - k) + parseInt(to.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('')
const c = ACCENTS[p.theme.accent].swatch
mkdirSync(join(ROOT, 'build'), { recursive: true })
const icon = p.theme.accent === 'indigo' ? { from: '#818cf8', to: '#3730a3', check: '#4f46e5' } : { from: mix(c, '#ffffff', 0.3), to: mix(c, '#000000', 0.28), check: c }
put('build/icon-warna.json', JSON.stringify(icon) + '\n')

// 5) panduan pengguna dua bahasa dari templat (README.md dan README.id.md ditulis tangan)
mkdirSync(join(ROOT, 'docs'), { recursive: true })
const isiPanduan = (p, e = p.emergency) => ({
  ...p.app, helper, subject: p.terms.subject, score: p.terms.score, word: e.word, reasonWords: e.reasonWords, waitMinutes: e.waitMinutes,
  // Sama dengan src/shared/exitMode.ts
  easyWait: Math.min(1, e.waitMinutes), strictWords: Math.min(50, e.reasonWords), strictWait: Math.min(5, e.waitMinutes),
  essayTitle: e.essay.title, essayWords: e.essay.words, essayMinutes: e.essay.minutes, essayParagraphs: e.essay.paragraphs,
  commitment: p.text.commitment.replace('{jam}', 'X'), presets: p.presets.map((x) => x.label).join(', '), extensions: p.lock.extensions.map((m) => `+${m}`).join('/'),
  cooldownHours: p.lock.cooldownHours
})
const panduan = (tpl, rel, isi) => put(rel, readFileSync(join(import.meta.dirname, tpl), 'utf8').replace(/\{\{(\w+)\}\}/g, (m, k) => {
  if (!(k in isi)) throw new Error(`${tpl}: {{${k}}} tidak dikenal`)
  return String(isi[k])
}))
panduan('panduan.tpl.md', 'docs/PANDUAN.md', isiPanduan(p))
// Nama preset, kalimat komitmen, dan istilah versi Inggrisnya diambil dari kamus app, jadi sama dengan yang tampil di layar.
const en = isiPanduan(terjemahkan(p, penerjemah(ISI, 'en')))
panduan('panduan.en.tpl.md', 'docs/GUIDE.md', { ...en, essayTitle: en.essayTitle.toLowerCase() })

// 6) helper app lain yang tertinggal dari profil sebelumnya
const bin = join(ROOT, 'resources', 'bin')
if (existsSync(bin)) for (const f of readdirSync(bin)) if (f.endsWith('-helper.exe') && f !== helper) rmSync(join(bin, f))
