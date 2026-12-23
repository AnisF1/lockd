// Salin ffmpeg yang SUDAH terpasang di laptop ini ke resources/bin (tanpa unduhan).
import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { dirname, resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dest = resolve(root, 'resources/bin')
mkdirSync(dest, { recursive: true })
if (existsSync(resolve(dest, 'ffmpeg.exe'))) {
  console.log('ffmpeg: sudah ada di resources/bin')
  process.exit(0)
}
let src = process.env.FFMPEG_DIR
if (!src) {
  try { src = dirname(execFileSync('where', ['ffmpeg'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim()) } catch {}
}
if (!src || !existsSync(resolve(src, 'ffmpeg.exe'))) {
  console.warn('ffmpeg tidak ditemukan. Set FFMPEG_DIR ke folder berisi ffmpeg.exe. Transcode .ts tidak akan tersedia.')
  process.exit(0)
}
for (const f of ['ffmpeg.exe']) copyFileSync(resolve(src, f), resolve(dest, f))
console.log('ffmpeg disalin dari', src)
