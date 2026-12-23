import { t } from '../../shared/i18n'
import { readdirSync, realpathSync, statSync, type Dirent } from 'node:fs'
import { extname, join, relative, resolve, sep } from 'node:path'
import { PROFILE } from '../../shared/profile'
import { isProjectDir } from '../paths'

export type MediaType = 'pdf' | 'video' | 'video-ts' | 'audio' | 'text' | 'html'

export interface LibNode {
  name: string
  rel: string
  kind: 'dir' | 'file'
  type?: MediaType
  size?: number
  mtime?: number
  /** Subtitle di sebelah video/audio (nama sama, .srt/.vtt): dipakai sebagai transkrip. */
  sub?: string
  children?: LibNode[]
  count?: number
}

export const TYPE_BY_EXT: Record<string, MediaType> = {
  '.pdf': 'pdf',
  '.mp4': 'video',
  '.m4v': 'video',
  '.webm': 'video',
  '.ts': 'video-ts',
  '.mts': 'video-ts',
  '.m2ts': 'video-ts',
  '.mp3': 'audio',
  '.m4a': 'audio',
  '.wav': 'audio',
  '.ogg': 'audio',
  '.txt': 'text',
  '.html': 'html',
  '.htm': 'html'
}

/** Folder/berkas di root yang bukan materi (folder proyek, tooling; profil: library.exclude) — tidak ditampilkan. */
const EXCLUDED_TOP = new Set([PROFILE.app.projectFolder, ...PROFILE.library.exclude].map((x) => x.toLowerCase()))
const EXCLUDED_TOP_FILES = safeRegex(PROFILE.library.excludeFiles)

function safeRegex(src: string): RegExp | null {
  if (!src) return null
  try {
    return new RegExp(src, 'i')
  } catch {
    return null
  }
}

/** "Bab 1.mp4" → "Bab 1.srt" / "Bab 1.id.vtt" bila ada di folder yang sama. */
export function subtitleFor(media: string, entries: string[]): string | null {
  const base = media.slice(0, media.length - extname(media).length).toLowerCase()
  const subs = entries.filter((e) => /\.(srt|vtt)$/i.test(e))
  if (!subs.length) return null
  return subs.find((e) => /^\.(srt|vtt)$/i.test(e.slice(base.length)) && e.toLowerCase().startsWith(base)) ?? subs.find((e) => e.toLowerCase().startsWith(base) && /^\.[a-z-]{2,7}\.(srt|vtt)$/i.test(e.slice(base.length))) ?? null
}

const collator = new Intl.Collator('id', { numeric: true, sensitivity: 'base' })

export class Library {
  private tree: LibNode | null = null
  private flat: LibNode[] = []
  readonly root: string

  constructor(root: string) {
    this.root = realpathSync(resolve(root))
  }

  /** Berganti setiap kali isi folder berubah; dipakai tampilan supaya daftar yang sama tidak digambar ulang. */
  version = 0
  private sig = ''
  private at = 0
  /** Lama pemindaian terakhir (ms). */
  private cost = 0
  private busy: Promise<void> | null = null

  /** Satu folder per langkah, supaya pemindaian bisa berhenti sebentar dan app tetap responsif (lihat refresh). */
  private *walk(abs: string, depth: number, flat: LibNode[]): Generator<void, LibNode | null> {
    let entries: Dirent[]
    try {
      entries = readdirSync(abs, { withFileTypes: true })
    } catch {
      return null
    }
    yield
    const names = entries.map((e) => e.name)
    const node: LibNode = { name: abs === this.root ? t('Materi') : abs.split(sep).pop()!, rel: toRel(this.root, abs), kind: 'dir', children: [], count: 0 }
    for (const e of entries.sort((a, b) => collator.compare(a.name, b.name))) {
      const name = e.name
      if (name.startsWith('.')) continue
      if (depth === 0 && (EXCLUDED_TOP.has(name.toLowerCase()) || name.startsWith('_') || EXCLUDED_TOP_FILES?.test(name))) continue
      if (depth === 0 && !e.isFile() && isProjectDir(join(abs, name))) continue // folder app sejenis (mis. sudah diganti nama)
      const p = join(abs, name)
      const type = TYPE_BY_EXT[extname(name).toLowerCase()]
      // Hanya materi dan tautan yang perlu dibaca rinciannya: di harddisk tua tiap pembacaan terasa.
      if (e.isFile() && !type) continue
      let st = null
      if (!e.isDirectory())
        try {
          st = statSync(p)
        } catch {
          continue
        }
      if (!st || st.isDirectory()) {
        // Batas kedalaman: tautan folder yang menunjuk ke induknya sendiri tidak membuat pemindaian berputar selamanya.
        const child = depth < 24 ? yield* this.walk(p, depth + 1, flat) : null
        if (child && child.count! > 0) {
          node.children!.push(child)
          node.count! += child.count!
        }
      } else {
        if (!type) continue
        const f: LibNode = { name, rel: toRel(this.root, p), kind: 'file', type, size: st.size, mtime: st.mtimeMs }
        if (type === 'video' || type === 'video-ts' || type === 'audio') {
          const sub = subtitleFor(name, names)
          if (sub) f.sub = toRel(this.root, join(abs, sub))
        }
        node.children!.push(f)
        node.count!++
        flat.push(f)
        if (flat.length % 64 === 0) yield
      }
    }
    return node
  }

  private done(tree: LibNode | null, flat: LibNode[]): void {
    this.at = Date.now()
    const sig = flat.map((f) => `${f.rel}|${f.size}|${f.mtime}|${f.sub ?? ''}`).join('\n')
    if (this.tree && sig === this.sig) return
    this.sig = sig
    this.flat = flat
    this.tree = tree ?? { name: t('Materi'), rel: '', kind: 'dir', children: [], count: 0 }
    this.version++
  }

  scan(): LibNode {
    const flat: LibNode[] = []
    const w = this.walk(this.root, 0, flat)
    let r = w.next()
    while (!r.done) r = w.next()
    this.done(r.value, flat)
    return this.tree!
  }

  /** Setiap kali daftar dibuka. Hanya folder yang lama dipindai (ribuan berkas di harddisk lambat) yang diberi jeda, paling lama 2 detik. */
  latest(): Promise<void> {
    return this.refresh(Math.min(2000, this.cost * 10))
  }

  /** Baca ulang folder materi bila hasil terakhir lebih tua dari `maxAge`, sambil memberi giliran ke pekerjaan lain tiap ±10 ms. */
  refresh(maxAge = 0): Promise<void> {
    if (this.busy) return this.busy
    if (this.tree && Date.now() - this.at < maxAge) return Promise.resolve()
    this.busy = (async () => {
      const start = Date.now()
      const flat: LibNode[] = []
      const w = this.walk(this.root, 0, flat)
      let mark = Date.now()
      let r = w.next()
      while (!r.done) {
        if (Date.now() - mark > 10) {
          await new Promise((ok) => setTimeout(ok, 0))
          mark = Date.now()
        }
        r = w.next()
      }
      this.done(r.value, flat)
      this.cost = Date.now() - start
    })().finally(() => (this.busy = null))
    return this.busy
  }

  getTree(): LibNode {
    return this.tree ?? this.scan()
  }

  files(): LibNode[] {
    if (!this.tree) this.scan()
    return this.flat
  }

  find(rel: string): LibNode | null {
    return this.files().find((f) => f.rel === rel) ?? null
  }

  search(q: string, type: MediaType | 'all', limit = 200): LibNode[] {
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    return this.files()
      .filter((f) => (type === 'all' || f.type === type || (type === 'video' && f.type === 'video-ts')) && terms.every((t) => f.rel.toLowerCase().includes(t)))
      .slice(0, limit)
  }

  /** Ubah path relatif menjadi path absolut, dijamin tetap di dalam root (tidak bisa naik folder). */
  resolveSafe(rel: string): string {
    const clean = rel.replace(/\\/g, '/').replace(/^\/+/, '')
    const abs = resolve(this.root, ...clean.split('/'))
    const real = realpathSync(abs)
    if (real !== this.root && !real.startsWith(this.root + sep)) throw new Error(t('Akses di luar folder materi ditolak'))
    const top = relative(this.root, real).split(sep)[0].toLowerCase()
    if (EXCLUDED_TOP.has(top)) throw new Error(t('Folder ini bukan materi'))
    return real
  }
}

function toRel(root: string, abs: string): string {
  return relative(root, abs).split(sep).join('/')
}
