import { t } from '../../shared/i18n'
import { createHash } from 'node:crypto'
import { realpathSync, statSync } from 'node:fs'
import { basename, dirname, extname, isAbsolute, relative, resolve, sep } from 'node:path'
import { TYPE_BY_EXT, type MediaType } from './scanner'

/** Awalan "rel" untuk file di luar folder materi (mis. PDF dari folder Download). */
export const EXT_PREFIX = '@luar:'

/** Jenis file luar yang bisa dibuka penampil Lockd (yang biasanya dibuka browser oleh File Explorer). */
const OPENABLE: ReadonlySet<MediaType> = new Set<MediaType>(['pdf', 'html', 'text'])

/** Path file dari baris perintah browser: `--single-argument <path>`, path ber-kutip, atau URL file:///. */
export function fileFromCommandLine(cmd: string): string | null {
  if (!cmd || /\s--type=/.test(cmd)) return null
  const ok = (p: string | null | undefined): string | null => {
    if (!p) return null
    const t = p.trim().replace(/^"|"$/g, '')
    return /^[a-z]:[\\/]/i.test(t) || t.startsWith('\\\\') ? t : null
  }
  const fileUrl = cmd.match(/file:\/\/\/?([^\s"']+)/i)
  if (fileUrl) {
    try {
      const p = decodeURIComponent(fileUrl[1]).replace(/\//g, '\\')
      if (ok(p)) return ok(p)
    } catch {
      /* URL rusak */
    }
  }
  const single = cmd.match(/--single-argument\s+(.+)$/i)
  if (single) return ok(single[1])
  const quoted = [...cmd.matchAll(/"([^"]+)"/g)].map((m) => m[1]).slice(1)
  for (const q of quoted) if (ok(q) && TYPE_BY_EXT[extname(q).toLowerCase()]) return ok(q)
  const bare = cmd.match(/\s([a-z]:\\\S+\.(?:pdf|html?|txt))\s*$/i)
  return ok(bare?.[1])
}

/**
 * File di luar folder materi yang dibuka pengguna sendiri dari File Explorer.
 * Hanya file yang didaftarkan lewat register() yang bisa dibuka; untuk HTML, berkas lain
 * di folder yang sama (gambar/CSS) ikut boleh dibaca. Semua hanya-baca.
 */
export class ExternalFiles {
  private dirs = new Map<string, string>()
  private files = new Set<string>()

  static isExternal(rel: string): boolean {
    return rel.startsWith(EXT_PREFIX)
  }

  typeOf(path: string): MediaType | null {
    const t = TYPE_BY_EXT[extname(path).toLowerCase()]
    return t && OPENABLE.has(t) ? t : null
  }

  /** Daftarkan file; hasilnya "rel" untuk lib:open, atau null bila tidak bisa dibuka. */
  register(path: string): string | null {
    let real: string
    try {
      real = realpathSync(resolve(path))
      if (!statSync(real).isFile()) return null
    } catch {
      return null
    }
    if (!this.typeOf(real)) return null
    this.files.add(real)
    this.dirs.set(this.idOf(dirname(real)), dirname(real))
    return EXT_PREFIX + real
  }

  /** Info untuk lib:open; melempar error bila file belum didaftarkan. */
  open(rel: string): { abs: string; name: string; type: MediaType; url: string | null; folder: string } {
    const abs = rel.slice(EXT_PREFIX.length)
    if (!this.files.has(abs)) throw new Error(t('File ini belum dibuka dari File Explorer'))
    const type = this.typeOf(abs)!
    const url = type === 'text' ? null : `fortress-media://ext/${this.idOf(dirname(abs))}/${encodeURIComponent(basename(abs))}`
    return { abs, name: basename(abs), type, url, folder: dirname(abs) }
  }

  /** fortress-media://ext/<id>/<path> → path absolut (hanya di folder file yang didaftarkan). */
  resolveUrl(id: string, relPath: string): string {
    const dir = this.dirs.get(id)
    if (!dir) throw new Error(t('Folder nggak terdaftar'))
    const abs = resolve(dir, relPath)
    const r = relative(dir, abs)
    if (!r || r.startsWith('..') || isAbsolute(r) || r.split(sep).includes('..')) throw new Error(t('Akses di luar folder ditolak'))
    return abs
  }

  private idOf(dir: string): string {
    return createHash('sha1').update(dir.toLowerCase()).digest('hex').slice(0, 12)
  }
}
