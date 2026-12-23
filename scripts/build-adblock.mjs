// Membuat daftar adblock ringan (resources/adblock/hosts.txt.gz) saat BUILD.
// Sumber: daftar publik EasyList, EasyPrivacy, uBlock Origin, Peter Lowe (lewat paket @ghostery/adblocker,
// hanya dipakai di sini). Yang diambil hanya aturan "blokir seluruh domain" (||domain^), dikurangi domain
// yang punya pengecualian (@@) dan domain yang dibutuhkan Lockd. Hasilnya: satu set nama domain,
// dicocokkan di app dengan pencarian Set (tanpa mesin filter, tanpa skrip yang disuntikkan).
// App tidak pernah mengunduh daftar sendiri (tanpa jaringan/telemetri).
// Daftar dilewati bila umurnya < 7 hari (pakai --force untuk memperbarui).
import { FiltersEngine } from '@ghostery/adblocker'
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gzipSync } from 'node:zlib'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'resources', 'adblock', 'hosts.txt.gz')
const cache = join(root, '.cache', 'adblock', 'engine.bin')
const force = process.argv.includes('--force')
const fresh = (f) => existsSync(f) && Date.now() - statSync(f).mtimeMs < 7 * 864e5
if (!force && fresh(out)) {
  console.log(`[adblock] pakai daftar yang ada (${Math.round(statSync(out).size / 1024)} KB)`)
  process.exit(0)
}

/** Domain yang tidak pernah diblokir: dibutuhkan login, video, atau aplikasi di Lockd. */
const KEEP = [
  'google.com', 'youtube.com', 'ytimg.com', 'googlevideo.com', 'gstatic.com', 'googleapis.com', 'ggpht.com',
  'googleusercontent.com', 'recaptcha.net', 'firebaseapp.com', 'web.app', 'claude.ai', 'anthropic.com',
  'cloudflare.com', 'jsdelivr.net', 'microsoft.com', 'live.com', 'office.com', 'whatsapp.com',
  // Pemutar video di banyak situs menunggu SDK iklan ini; memblokirnya membuat pemutar macet.
  'imasdk.googleapis.com',
  // Google Scholar (belajar) & menu aplikasi Google.
  'scholar.google.com', 'ogads-pa.googleapis.com'
]

let engine
try {
  if (!force && fresh(cache)) engine = FiltersEngine.deserialize(new Uint8Array(readFileSync(cache)))
  else {
    engine = await FiltersEngine.fromPrebuiltAdsAndTracking(fetch)
    mkdirSync(dirname(cache), { recursive: true })
    writeFileSync(cache, engine.serialize())
  }
} catch (e) {
  if (existsSync(cache)) {
    console.log(`[adblock] gagal memperbarui (${e.message}); pakai sumber lama`)
    engine = FiltersEngine.deserialize(new Uint8Array(readFileSync(cache)))
  } else if (existsSync(out)) {
    console.log(`[adblock] gagal memperbarui (${e.message}); pakai daftar lama`)
    process.exit(0)
  } else {
    console.error(`[adblock] gagal membuat daftar: ${e.message}`)
    process.exit(1)
  }
}

// Opsi yang aman diabaikan (aturan tetap berarti "domain ini iklan/pelacak"). Aturan dengan opsi lain
// (domain=, popup, redirect=, ~script, 1p, csp=, removeparam, …) tidak diambil.
const SAFE_OPTS = new Set(['third-party', '3p', 'script', 'image', 'xhr', 'xmlhttprequest', 'subdocument', 'frame', 'ping', 'beacon', 'media', 'font', 'stylesheet', 'css', 'object', 'websocket', 'other', 'important', 'all', 'fetch'])
const hosts = new Set()
const exceptions = new Set()
for (const f of engine.getFilters().networkFilters) {
  const s = f.toString()
  let m = /^\|\|([a-z0-9.-]+\.[a-z0-9-]+)\^(?:\$(.+))?$/.exec(s)
  if (m && (!m[2] || m[2].split(',').every((o) => SAFE_OPTS.has(o)))) hosts.add(m[1])
  // Pengecualian global (@@||domain^ tanpa domain=) membatalkan domain itu; pengecualian khusus satu situs diabaikan.
  m = /^@@\|\|([a-z0-9.-]+)\^(?:\$(.+))?$/.exec(s)
  if (m && !/(^|,)(domain|from)=/.test(m[2] ?? '')) exceptions.add(m[1])
}
// Jaringan iklan/pelacak inti yang di daftar asli ditulis per jalur atau per situs.
for (const h of ['doubleclick.net', 'googlesyndication.com', 'connect.facebook.net', 'adnxs.com', 'taboola.com', 'outbrain.com', 'criteo.com', 'criteo.net', 'pubmatic.com', 'rubiconproject.com', 'adsrvr.org', 'moatads.com']) hosts.add(h)
const list = [...hosts].filter((h) => !exceptions.has(h) && !KEEP.includes(h)).sort()
mkdirSync(dirname(out), { recursive: true })
const gz = gzipSync(list.join('\n'), { level: 9 })
writeFileSync(out, gz)
console.log(`[adblock] daftar dibuat: ${list.length} domain, ${Math.round(gz.length / 1024)} KB`)
