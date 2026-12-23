import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'
import type { ExternalFiles } from './externalFiles'
import type { Library } from './scanner'

export const MEDIA_SCHEME = 'fortress-media'

const MIME: Record<string, string> = {
  '.pdf': 'application/pdf',
  '.mp4': 'video/mp4',
  '.m4v': 'video/mp4',
  '.webm': 'video/webm',
  '.mp3': 'audio/mpeg',
  '.m4a': 'audio/mp4',
  '.wav': 'audio/wav',
  '.ogg': 'audio/ogg',
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.htm': 'text/html; charset=utf-8',
  // Aset halaman HTML (gambar/CSS di folder yang sama).
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2'
}

// CSP ketat untuk html materi: tanpa script, tanpa koneksi keluar.
const HTML_CSP = "default-src 'none'; style-src 'unsafe-inline' fortress-media:; img-src fortress-media: data:; font-src fortress-media: data:; media-src fortress-media:"

/**
 * Handler protokol fortress-media://lib/<path relatif>, fortress-media://cache/<file> dan
 * fortress-media://ext/<id>/<file> (file luar yang dibuka dari File Explorer). Mendukung Range (seek video).
 */
export function createMediaHandler(lib: () => Library, cacheDir: string, external?: ExternalFiles) {
  return async (request: Request): Promise<Response> => {
    try {
      const u = new URL(request.url)
      const rel = decodeURIComponent(u.pathname.replace(/^\/+/, ''))
      let abs: string
      if (u.hostname === 'lib') abs = lib().resolveSafe(rel)
      else if (u.hostname === 'cache') {
        abs = resolve(cacheDir, rel)
        if (!abs.startsWith(resolve(cacheDir) + sep) || !existsSync(abs)) return new Response('Not found', { status: 404 })
      } else if (u.hostname === 'ext' && external) {
        const [id, ...rest] = rel.split('/')
        abs = external.resolveUrl(id, rest.join('/'))
        if (!existsSync(abs)) return new Response('Not found', { status: 404 })
      } else return new Response('Not found', { status: 404 })
      const st = statSync(abs)
      if (!st.isFile()) return new Response('Not found', { status: 404 })
      const type = MIME[extname(abs).toLowerCase()] ?? 'application/octet-stream'
      const headers: Record<string, string> = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
      if (type.startsWith('text/html')) headers['content-security-policy'] = HTML_CSP
      const range = request.headers.get('range')
      if (range) {
        const m = range.match(/bytes=(\d*)-(\d*)/)
        let start = m && m[1] ? Number(m[1]) : 0
        let end = m && m[2] ? Number(m[2]) : st.size - 1
        if (m && !m[1] && m[2]) {
          start = Math.max(0, st.size - Number(m[2]))
          end = st.size - 1
        }
        end = Math.min(end, st.size - 1)
        if (start > end || start >= st.size) return new Response(null, { status: 416, headers: { 'content-range': `bytes */${st.size}` } })
        headers['content-range'] = `bytes ${start}-${end}/${st.size}`
        headers['content-length'] = String(end - start + 1)
        return new Response(Readable.toWeb(createReadStream(abs, { start, end })) as ReadableStream, { status: 206, headers })
      }
      headers['content-length'] = String(st.size)
      return new Response(Readable.toWeb(createReadStream(abs)) as ReadableStream, { status: 200, headers })
    } catch (e) {
      return new Response(`Ditolak: ${(e as Error).message}`, { status: 403 })
    }
  }
}

export function mediaUrl(rel: string): string {
  return `${MEDIA_SCHEME}://lib/${rel.split('/').map(encodeURIComponent).join('/')}`
}

export function cacheUrl(file: string): string {
  return `${MEDIA_SCHEME}://cache/${encodeURIComponent(file)}`
}

export function joinCache(cacheDir: string, f: string): string {
  return join(cacheDir, f)
}

const APP_MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf'
}

/**
 * fortress://app/<file> → berkas UI hasil build (tidak bisa keluar dari folder renderer).
 * Berkas dibaca utuh ke memori (UI kecil, ±3 MB total): tidak ada stream yang bisa putus di
 * tengah jalan, dan kegagalan baca dicoba sekali lagi lalu dicatat ke log.
 */
export function createAppHandler(rendererDir: string, log: (m: string) => void = () => undefined) {
  const base = resolve(rendererDir)
  // Berkas UI disimpan di memori setelah sekali terbaca (±3 MB): jendela yang dibuka belakangan
  // (Alt+Tab, dock, penanda istirahat) tidak bergantung lagi pada pembacaan disk saat itu.
  const cache = new Map<string, Buffer>()
  const read = async (abs: string): Promise<Buffer> => {
    const hit = cache.get(abs)
    if (hit) return hit
    let body: Buffer
    try {
      body = await readFile(abs)
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      if (code === 'ENOENT' || code === 'EISDIR') throw e
      body = readFileSync(abs) // jalur baca lain (sinkron) bila yang async gagal sesaat
    }
    cache.set(abs, body)
    return body
  }
  return async (request: Request): Promise<Response> => {
    const u = new URL(request.url)
    if (u.hostname !== 'app') return new Response('Not found', { status: 404 })
    const rel = decodeURIComponent(u.pathname.replace(/^\/+/, '')) || 'index.html'
    const abs = resolve(base, rel)
    if (!abs.startsWith(base + sep)) return new Response('Not found', { status: 404 })
    const type = APP_MIME[extname(abs).toLowerCase()] ?? 'application/octet-stream'
    for (let attempt = 1; ; attempt++) {
      try {
        const body = await read(abs)
        return new Response(new Uint8Array(body), { status: 200, headers: { 'content-type': type, 'content-length': String(body.length), 'cache-control': 'no-cache' } })
      } catch (e) {
        const code = (e as NodeJS.ErrnoException).code
        if (code === 'ENOENT' || code === 'EISDIR') {
          log(`UI: berkas tidak ada: ${rel}`)
          return new Response('Not found', { status: 404 })
        }
        if (attempt >= 3) {
          log(`UI: gagal membaca ${rel} (${code ?? (e as Error).message})`)
          return new Response('Gagal membaca berkas UI', { status: 500 })
        }
        await new Promise((r) => setTimeout(r, 150 * attempt))
      }
    }
  }
}
