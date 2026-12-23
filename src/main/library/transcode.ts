import { t } from '../../shared/i18n'
import { execFile, spawn, type ChildProcess } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, renameSync, statSync, unlinkSync } from 'node:fs'
import { EventEmitter } from 'node:events'
import { join } from 'node:path'
import { TRANSCODE_CONFIRM_BYTES } from '../../shared/config'

export interface TranscodeStatus {
  rel: string
  state: 'idle' | 'queued' | 'running' | 'done' | 'error' | 'needs-confirm'
  progress: number
  mode?: 'remux' | 'encode'
  cacheFile?: string
  error?: string
  cacheBytes?: number
}

// .ts/.mts tidak bisa diputar langsung oleh Chromium. Diubah on-demand (satu file per
// permintaan) ke mp4 di cache/. Kalau codec-nya H.264 + AAC (seperti semua
// .ts di folder materi ini) cukup remux "-c copy": cepat & tanpa penurunan kualitas.
export class Transcoder extends EventEmitter {
  private status = new Map<string, TranscodeStatus>()
  private queue: Array<{ rel: string; abs: string; size: number; mtime: number }> = []
  private current: ChildProcess | null = null
  readonly pids = new Set<number>()

  constructor(
    private readonly cacheDir: string,
    private readonly ffmpeg: string,
    private readonly log: (m: string) => void
  ) {
    super()
    mkdirSync(cacheDir, { recursive: true })
  }

  get available(): boolean {
    return existsSync(this.ffmpeg)
  }

  cacheKey(rel: string, size: number, mtime: number): string {
    return createHash('sha1').update(`${rel}|${size}|${Math.round(mtime)}`).digest('hex').slice(0, 20) + '.mp4'
  }

  cacheBytes(): number {
    let total = 0
    for (const f of readdirSync(this.cacheDir)) {
      try {
        total += statSync(join(this.cacheDir, f)).size
      } catch {}
    }
    return total
  }

  get(rel: string, size: number, mtime: number): TranscodeStatus {
    const file = this.cacheKey(rel, size, mtime)
    if (existsSync(join(this.cacheDir, file))) return { rel, state: 'done', progress: 1, cacheFile: file }
    return this.status.get(rel) ?? { rel, state: 'idle', progress: 0 }
  }

  /** Minta transcode. Kalau cache + file ini > 5 GB, perlu konfirmasi eksplisit. */
  request(rel: string, abs: string, size: number, mtime: number, confirmed: boolean): TranscodeStatus {
    const cur = this.get(rel, size, mtime)
    if (cur.state === 'done' || cur.state === 'running' || cur.state === 'queued') return cur
    if (!this.available) return this.set({ rel, state: 'error', progress: 0, error: t('ffmpeg nggak tersedia') })
    const projected = this.cacheBytes() + size
    if (projected > TRANSCODE_CONFIRM_BYTES && !confirmed) return this.set({ rel, state: 'needs-confirm', progress: 0, cacheBytes: projected })
    this.queue.push({ rel, abs, size, mtime })
    const st = this.set({ rel, state: 'queued', progress: 0 })
    void this.pump()
    return st
  }

  private set(s: TranscodeStatus): TranscodeStatus {
    this.status.set(s.rel, s)
    this.emit('status', s)
    return s
  }

  /** Info stream dari `ffmpeg -i` (tanpa ffprobe, supaya paket ±80 MB lebih kecil). */
  private probe(abs: string): Promise<{ v: string; a: string; duration: number }> {
    return new Promise((resolve) => {
      execFile(this.ffmpeg, ['-hide_banner', '-nostdin', '-i', abs], { windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, (_err, _out, err) => resolve(parseFfmpegInfo(String(err))))
    })
  }

  private async pump(): Promise<void> {
    if (this.current || !this.queue.length) return
    const job = this.queue.shift()!
    const out = join(this.cacheDir, this.cacheKey(job.rel, job.size, job.mtime))
    const tmp = out.replace(/\.mp4$/, '.part.mp4')
    const info = await this.probe(job.abs)
    const remux = info.v === 'h264' && (info.a === 'aac' || info.a === '')
    const args = ['-hide_banner', '-nostdin', '-y', '-i', job.abs, '-map', '0:v:0', '-map', '0:a:0?']
    if (remux) args.push('-c', 'copy', '-bsf:a', 'aac_adtstoasc')
    else args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '22', '-c:a', 'aac', '-b:a', '160k')
    args.push('-movflags', '+faststart', '-progress', 'pipe:1', '-nostats', tmp)
    this.set({ rel: job.rel, state: 'running', progress: 0, mode: remux ? 'remux' : 'encode' })
    this.log(`transcode mulai (${remux ? 'remux' : 'encode'}): ${job.rel}`)
    const child = spawn(this.ffmpeg, args, { windowsHide: true })
    this.current = child
    if (child.pid) this.pids.add(child.pid)
    let buf = ''
    child.stdout.on('data', (d) => {
      buf += String(d)
      const m = [...buf.matchAll(/out_time_(?:us|ms)=(\d+)/g)].pop()
      if (m && info.duration > 0) {
        const p = Math.min(0.99, Number(m[1]) / 1e6 / info.duration)
        this.set({ rel: job.rel, state: 'running', progress: p, mode: remux ? 'remux' : 'encode' })
      }
      if (buf.length > 4096) buf = buf.slice(-1024)
    })
    let err = ''
    child.stderr.on('data', (d) => (err = (err + String(d)).slice(-2000)))
    child.on('close', (code) => {
      if (child.pid) this.pids.delete(child.pid)
      this.current = null
      if (code === 0 && existsSync(tmp)) {
        renameSync(tmp, out)
        this.set({ rel: job.rel, state: 'done', progress: 1, mode: remux ? 'remux' : 'encode', cacheFile: out.split(/[\\/]/).pop() })
        this.log(`transcode selesai: ${job.rel}`)
      } else {
        try {
          unlinkSync(tmp)
        } catch {}
        this.set({ rel: job.rel, state: 'error', progress: 0, error: t('ffmpeg gagal ({code}): {join}', { code: code ?? '?', join: err.split('\n').slice(-3).join(' ') }) })
        this.log(`transcode gagal: ${job.rel} ${err.slice(-300)}`)
      }
      void this.pump()
    })
  }

  stopAll(): void {
    this.queue = []
    try {
      this.current?.kill()
    } catch {}
  }
}

/** Parse keluaran stderr `ffmpeg -i <file>`: codec video & audio pertama dan durasi. */
export function parseFfmpegInfo(text: string): { v: string; a: string; duration: number } {
  const v = /Stream #\d+:\d+[^:]*: Video: (\w+)/.exec(text)?.[1] ?? ''
  const a = /Stream #\d+:\d+[^:]*: Audio: (\w+)/.exec(text)?.[1] ?? ''
  const d = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(text)
  const duration = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0
  return { v, a, duration }
}
