// Kumpulkan transkrip video/audio jadi resources/content/transcripts.json.gz (opsional).
// Subtitle .srt/.vtt di sebelah materi sudah terbaca otomatis; skrip ini untuk transkrip yang ada di tempat lain.
//   node scripts/impor-transkrip.mjs <folder transkrip>
// Isi folder: .srt/.vtt/.json/.txt dengan susunan & nama yang sama seperti materinya ("Bab 1/Video 1.srt" ↔ "Bab 1/Video 1.mp4").
// JSON yang diterima: {rel?, title?, segments:[[mulai, akhir, teks] | {start, text}]} (termasuk keluaran Whisper).
import { mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { basename, extname, join, relative, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { parseSubtitles } from '../src/shared/subtitles.ts'
import { loadProfile, readJson, ROOT } from './profil.mjs'

const src = process.argv[2] && resolve(process.argv[2])
if (!src) {
  console.error('Pakai: node scripts/impor-transkrip.mjs <folder transkrip>')
  process.exit(1)
}
const { app } = loadProfile()
const materials = readJson(join(process.env.APPDATA ?? '', app.dataFolder, 'kustom.json')).materialsRoot ?? resolve(ROOT, '..')
const MEDIA = new Set(['.mp4', '.m4v', '.webm', '.ts', '.mkv', '.mov', '.mp3', '.m4a', '.wav', '.ogg', '.aac', '.flac'])

function* walk(dir, skip) {
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (skip && dir === materials && n.toLowerCase() === app.projectFolder.toLowerCase()) continue
    let st
    try {
      st = statSync(p)
    } catch {
      continue
    }
    if (st.isDirectory()) yield* walk(p, skip)
    else yield p
  }
}
const key = (rel) => rel.replace(/\\/g, '/').slice(0, -extname(rel).length || undefined).toLowerCase()
const media = new Map()
const byName = new Map()
for (const f of walk(materials, true)) {
  if (!MEDIA.has(extname(f).toLowerCase())) continue
  const rel = relative(materials, f).replace(/\\/g, '/')
  media.set(key(rel), rel)
  const b = key(basename(rel))
  byName.set(b, byName.has(b) ? null : rel) // null = nama kembar, tidak dipakai menebak
}

const out = {}
const unmatched = []
let segs = 0
for (const f of walk(src, false)) {
  const ext = extname(f).toLowerCase()
  if (!['.srt', '.vtt', '.json', '.txt'].includes(ext)) continue
  let s = []
  let title = basename(f, extname(f))
  let rel
  try {
    const raw = readFileSync(f, 'utf8')
    if (ext === '.json') {
      const j = JSON.parse(raw)
      rel = j.rel?.replace(/\\/g, '/')
      title = j.title || title
      s = (j.segments ?? j.s ?? []).map((x) => (Array.isArray(x) ? [Number(x[0]), String(x[2] ?? x[1] ?? '').trim()] : [Number(x.start), String(x.text ?? '').trim()])).filter((x) => x[1] && Number.isFinite(x[0]))
    } else if (ext === '.txt') s = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).map((l) => [0, l])
    else s = parseSubtitles(raw)
  } catch (e) {
    console.warn(`lewati ${f}: ${e.message}`)
    continue
  }
  if (!s.length) continue
  const k = key(relative(src, f)).replace(/\.[a-z]{2}(-[a-z]+)?$/, '')
  rel = (rel && (media.get(key(rel)) ?? rel)) || media.get(key(relative(src, f))) || media.get(k) || byName.get(key(basename(f))) || byName.get(k.split('/').pop())
  if (!rel) {
    unmatched.push(relative(src, f))
    continue
  }
  out[rel] = { title, dur: Math.round(s[s.length - 1][0]), s: s.map(([t, x]) => [Math.round(t * 10) / 10, x]) }
  segs += s.length
}
mkdirSync(join(ROOT, 'resources', 'content'), { recursive: true })
const gz = gzipSync(Buffer.from(JSON.stringify(out)), { level: 9 })
writeFileSync(join(ROOT, 'resources', 'content', 'transcripts.json.gz'), gz)
console.log(`${Object.keys(out).length} transkrip, ${segs} kalimat → ${(gz.length / 1e6).toFixed(2)} MB`)
if (unmatched.length) console.log(`Tidak ada materi yang namanya cocok (${unmatched.length}): ${unmatched.slice(0, 10).join(', ')}`)
