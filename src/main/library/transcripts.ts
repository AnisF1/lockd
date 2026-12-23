import { existsSync, readFileSync, statSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { parseSubtitles } from '../../shared/subtitles'
import type { Library } from './scanner'

/** [detik mulai, kalimat] */
export type Segment = [number, string]
export interface Transcript {
  title: string
  dur: number
  s: Segment[]
}
export interface TranscriptHit {
  rel: string
  title: string
  t: number
  text: string
}

/**
 * Transkrip video/audio, hanya-baca, dari dua sumber:
 *  - subtitle .srt/.vtt di sebelah materi (nama file sama), langsung terbaca tanpa langkah tambahan;
 *  - resources/content/transcripts.json.gz (dibuat scripts/impor-transkrip.mjs), dimuat saat pertama dipakai.
 */
export class TranscriptStore {
  private map: Record<string, Transcript> | null = null

  constructor(
    private readonly file: string,
    private readonly log: (m: string) => void,
    private readonly library: (() => Library) | null = null
  ) {}

  private readonly subs = new Map<string, { mtime: number; t: Transcript }>()

  /** Transkrip dari file subtitle di sebelah materi; dibaca ulang hanya bila filenya berubah. */
  private fromSubtitle(rel: string): Transcript | null {
    const lib = this.library?.()
    const node = lib?.find(rel)
    if (!lib || !node?.sub) return null
    try {
      const abs = lib.resolveSafe(node.sub)
      const st = statSync(abs)
      if (st.size > 8 * 1024 * 1024) return null
      const hit = this.subs.get(rel)
      if (hit?.mtime === st.mtimeMs) return hit.t
      const s = parseSubtitles(readFileSync(abs, 'utf8'))
      if (!s.length) return null
      const t = { title: node.name.replace(/\.[^.]+$/, ''), dur: s[s.length - 1][0], s }
      this.subs.set(rel, { mtime: st.mtimeMs, t })
      return t
    } catch (e) {
      this.log(`subtitle ${node.sub} gagal dibaca: ${(e as Error).message}`)
      return null
    }
  }

  /** Semua transkrip untuk pencarian: berkas bawaan + subtitle di folder materi. */
  private *all(): Generator<[string, Transcript]> {
    const m = this.load()
    yield* Object.entries(m)
    for (const f of this.library?.().files() ?? []) {
      if (!f.sub || m[f.rel]) continue
      const t = this.fromSubtitle(f.rel)
      if (t) yield [f.rel, t]
    }
  }

  private load(): Record<string, Transcript> {
    if (this.map) return this.map
    this.map = {}
    try {
      if (existsSync(this.file)) {
        this.map = JSON.parse(gunzipSync(readFileSync(this.file)).toString('utf8')) as Record<string, Transcript>
        this.log(`transkrip dimuat: ${Object.keys(this.map).length} video`)
      }
    } catch (e) {
      this.log(`transkrip gagal dimuat: ${(e as Error).message}`)
    }
    return this.map
  }

  get count(): number {
    return Object.keys(this.load()).length
  }

  /** Transkrip untuk materi (video .ts asli, atau versi .mp4 dengan nama yang sama). */
  forRel(rel: string): Transcript | null {
    const m = this.load()
    const r = rel.replace(/\\/g, '/')
    return m[r] ?? m[r.replace(/\.(mp4|m4v|webm)$/i, '.ts')] ?? this.fromSubtitle(r)
  }

  has(rel: string): boolean {
    return this.forRel(rel) != null
  }

  /** Cari kalimat di semua transkrip. Semua kata harus ada di kalimat (atau kalimat + kalimat berikutnya). */
  search(q: string, limit = 80): TranscriptHit[] {
    const terms = normalize(q).split(' ').filter((t) => t.length > 1).slice(0, 6)
    if (!terms.length) return []
    const out: TranscriptHit[] = []
    for (const [rel, tr] of this.all()) {
      let perVideo = 0
      for (let i = 0; i < tr.s.length && perVideo < 4; i++) {
        const text = tr.s[i][1]
        const win = normalize(text + ' ' + (tr.s[i + 1]?.[1] ?? ''))
        if (!terms.every((t) => win.includes(t))) continue
        // kalimat yang memuat kata pertama, supaya lompatan waktunya tepat
        const own = normalize(text)
        if (!own.includes(terms[0]) && i + 1 < tr.s.length) continue
        out.push({ rel, title: tr.title, t: tr.s[i][0], text })
        perVideo++
        i++ // jangan laporkan pasangan kalimat yang sama dua kali
      }
      if (out.length >= limit) break
    }
    return out
  }
}

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}' ]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
