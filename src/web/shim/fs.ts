// node:fs di browser: berkas kecil disimpan di localStorage, folder materi berisi contoh, dan menulis ke folder
// Unduhan berarti mengunduh berkas lewat browser.
import { MATERI, MATERI_ROOT } from '../materi'
import { basename, relative, resolve, sep } from './path'

const KUNCI = 'sf-berkas'
const berkas: Record<string, string> = JSON.parse(localStorage.getItem(KUNCI) ?? '{}')
const simpan = (): void => localStorage.setItem(KUNCI, JSON.stringify(berkas))
const materi = new Map(MATERI.map((m) => [resolve(MATERI_ROOT, m.rel).toLowerCase(), m.isi]))
const isi = (p: string): string | undefined => materi.get(resolve(p).toLowerCase()) ?? berkas[resolve(p)]
const tidakAda = (p: string): Error => Object.assign(new Error(`ENOENT: ${p}`), { code: 'ENOENT' })
const diMateri = (p: string): string | null => {
  const r = relative(MATERI_ROOT, p)
  return r.startsWith('..') ? null : r
}
const adaFolder = (p: string): boolean => {
  const r = diMateri(p)
  return r != null && (r === '' || [...materi.keys()].some((k) => k.startsWith(resolve(p).toLowerCase() + sep)))
}

export function unduh(nama: string, data: BlobPart, type = 'text/plain'): void {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([data], { type }))
  a.download = nama
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000)
}

export const existsSync = (p: string): boolean => isi(p) !== undefined || adaFolder(p) || /(unduhan|downloads)$/i.test(p)
export function readFileSync(p: string): string {
  const x = isi(p)
  if (x === undefined) throw tidakAda(p)
  return x
}
export function writeFileSync(p: string, data: string | Uint8Array<ArrayBuffer>): void {
  if (/\\(unduhan|downloads)\\/i.test(resolve(p))) return unduh(basename(p), data)
  berkas[resolve(p)] = String(data)
  simpan()
}
export function renameSync(a: string, b: string): void {
  berkas[resolve(b)] = readFileSync(a)
  delete berkas[resolve(a)]
  simpan()
}
export function rmSync(p: string): void {
  delete berkas[resolve(p)]
  simpan()
}
export function statSync(p: string): { size: number; mtimeMs: number; isDirectory(): boolean; isFile(): boolean } {
  const x = isi(p)
  if (x === undefined && !adaFolder(p)) throw tidakAda(p)
  return { size: new Blob([x ?? '']).size, mtimeMs: 0, isDirectory: () => x === undefined, isFile: () => x !== undefined }
}
export const realpathSync = (p: string): string => resolve(p)
export interface Dirent {
  name: string
  isDirectory(): boolean
  isFile(): boolean
}
export function readdirSync(dir: string): string[]
export function readdirSync(dir: string, o: { withFileTypes: true }): Dirent[]
export function readdirSync(dir: string, o?: { withFileTypes: true }): string[] | Dirent[] {
  const awal = diMateri(dir)
  if (awal == null) throw tidakAda(dir)
  const nama = new Set<string>()
  for (const m of MATERI) {
    const rel = m.rel.replaceAll('/', sep)
    if (!awal || rel.startsWith(awal + sep)) nama.add((awal ? rel.slice(awal.length + 1) : rel).split(sep)[0])
  }
  if (!o) return [...nama]
  return [...nama].map((name) => ({ name, isDirectory: () => statSync(resolve(dir, name)).isDirectory(), isFile: () => statSync(resolve(dir, name)).isFile() }))
}
export const mkdirSync = (): void => undefined
export const appendFileSync = (): void => undefined
