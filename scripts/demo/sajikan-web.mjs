// Menyajikan out-web dari subfolder /lockd/ seperti GitHub Pages, untuk cek-web, cek-halaman, dan foto-utama.
import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { ROOT } from './lib.mjs'

const OUT = join(ROOT, 'out-web')
const JENIS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.woff2': 'font/woff2' }

/** `hilang` berisi alamat yang diminta tetapi berkasnya tidak ada. */
export async function sajikanWeb() {
  const hilang = []
  const server = createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
    let file = resolve(OUT, p.replace(/^\/lockd\//, ''))
    if (p.endsWith('/')) file = join(file, 'index.html')
    if (!p.startsWith('/lockd/') || !(file + sep).startsWith(OUT + sep) || !existsSync(file) || !statSync(file).isFile()) {
      if (!p.endsWith('favicon.ico')) hilang.push(p)
      return res.writeHead(404).end()
    }
    res.writeHead(200, { 'Content-Type': JENIS[extname(file)] ?? 'application/octet-stream' })
    createReadStream(file).pipe(res)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/lockd/`, hilang, tutup: () => server.close() }
}
