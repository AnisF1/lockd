// Utilitas demo: meluncurkan build dev (out-dev) lewat playwright-core dan mengambil screenshot.
import { _electron } from 'playwright-core'
import electronPath from 'electron'
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, readdirSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { loadProfile } from '../profil.mjs'
import * as contoh from '../../src/web/contoh.ts'
import { EN } from '../../src/shared/i18n/en.ts'
import { ISI } from '../../src/shared/i18n/isi.ts'
import { penerjemah, terjemahkan } from '../../src/shared/i18n/terjemah.ts'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..')
export const SHOTS = join(ROOT, 'demo', 'screens')
mkdirSync(SHOTS, { recursive: true })

/** Bahasa app selama uji: --bahasa=en atau FORTRESS_LANG=en. Semua skrip memakai teks lewat tx(), jadi jalan di dua bahasa. */
export const BAHASA = process.argv.find((a) => a.startsWith('--bahasa='))?.slice(9) ?? process.env.FORTRESS_LANG ?? 'id'
export const tx = (s) => (BAHASA === 'en' ? (EN[s] ?? s).split('||').at(-1) : s)

const DASAR = loadProfile(ROOT)
export const PROFILE = BAHASA === 'en' ? terjemahkan(DASAR, penerjemah(ISI, 'en')) : DASAR

/** APPDATA sementara: app uji tidak menyentuh riwayat & pengaturan asli. Panggil hapus() di akhir. */
export function tempAppData() {
  const root = mkdtempSync(join(tmpdir(), 'fortress-uji-'))
  const dir = join(root, 'Roaming')
  const env = { APPDATA: dir, FORTRESS_LOG_STDOUT: '' }
  mkdirSync(dir)
  const hapus = async () => {
    await sleep(800)
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 })
    } catch {
      /* masih dipakai sebentar; folder temp dibersihkan Windows */
    }
  }
  return { root, dir, env, hapus }
}

/** onboarding: true membiarkan layar selamat datang muncul; selain itu langsung ditandai selesai. */
export async function launch(extraEnv = {}, root = ROOT, { onboarding = false } = {}) {
  const app = await _electron.launch({
    executablePath: electronPath,
    args: [join(root, process.env.FORTRESS_OUT ?? 'out-dev')],
    cwd: root,
    env: { ...process.env, FORTRESS_LOG_STDOUT: '1', FORTRESS_LANG: BAHASA, ...extraEnv },
    timeout: 60000
  })
  app.process().stdout?.on('data', (d) => process.stdout.write(`[app] ${d}`))
  app.process().stderr?.on('data', (d) => !/Waiting for the debugger/.test(String(d)) && process.stdout.write(`[app:err] ${d}`))
  const page = await app.firstWindow()
  await page.waitForLoadState('domcontentloaded')
  if (!onboarding && root === ROOT) {
    await page.waitForSelector('nav', { timeout: 30000 })
    await page.evaluate(() => window.fortress.invoke('ui:set', { onboarded: true }))
    await page.getByTestId('onboarding').waitFor({ state: 'detached', timeout: 8000 }).catch(() => {})
  }
  return { app, page }
}

const kata = (s) => s.toLowerCase().match(/\p{L}{4,}/gu) ?? []
/** Kata yang hanya muncul di teks Indonesia (tidak pernah dipakai di terjemahan Inggrisnya). */
const KATA_ID = (() => {
  const en = new Set([...Object.values(EN), ...Object.values(ISI)].flatMap(kata))
  return new Set([...Object.keys(EN), ...Object.keys(ISI)].flatMap(kata).filter((w) => !en.has(w)))
})()
/** Mode Inggris: teks di layar (termasuk tooltip dan placeholder) yang masih berbahasa Indonesia. Alamat situs dan path dilewati. */
export async function sisaIndonesia(page) {
  if (BAHASA !== 'en') return []
  const teks = await page.evaluate(() => {
    const out = new Set()
    const jalan = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
    for (let n = jalan.nextNode(); n; n = jalan.nextNode()) if (n.textContent.trim() && n.parentElement?.checkVisibility()) out.add(n.textContent.trim())
    for (const e of document.querySelectorAll('[title],[aria-label],[placeholder]')) for (const a of ['title', 'aria-label', 'placeholder']) if (e.getAttribute(a)) out.add(e.getAttribute(a))
    return [...out]
  })
  return teks.filter((s) => kata(s.replace(/Ganti ke Bahasa Indonesia|Bahasa Indonesia|content in Indonesian|Indonesia's|Kok Bisa|Language \/ Bahasa|PEMULIHAN_SISTEM|[\w-]+(\.[\w-]+)+|\S*[\\/]\S*/g, ' ')).some((w) => KATA_ID.has(w)))
}

/** Buka satu layar lewat menu samping, apa pun bahasanya. */
export async function buka(page, id, jeda = 400) {
  const b = page.locator(`nav [data-route="${id}"]`)
  if (!(await b.count())) return false
  await b.click()
  await sleep(jeda)
  return true
}

export async function shot(page, name) {
  const file = join(SHOTS, `${name}.png`)
  await page.screenshot({ path: file })
  console.log(`[demo] screenshot ${file}`)
  return file
}

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

/** Data contoh (hanya untuk APPDATA sementara): kesalahan, skor, kartu, catatan, tugas, tanggal ujian. */
export const isiContoh = (page, profile = PROFILE, kategori) => contoh.isiContoh((ch, ...a) => page.evaluate(([c, x]) => window.fortress.invoke(c, ...x), [ch, a]), profile, BAHASA, kategori)

/** Riwayat belajar contoh ±10 minggu (hanya untuk APPDATA sementara, app harus sudah ditutup). */
export function isiRiwayat(appdataDir, profile = PROFILE) {
  const dir = join(appdataDir, profile.app.dataFolder, 'dev')
  const db = new DatabaseSync(join(dir, readdirSync(dir).find((f) => f.endsWith('.db'))))
  // Entri dirangkai dengan aturan yang sama seperti src/shared/hashChain.ts; app memeriksanya saat dibuka.
  const urut = (v) => (Array.isArray(v) ? v.map(urut) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, urut(v[k])])) : v)
  let hash = db.prepare('SELECT hash FROM history ORDER BY id DESC LIMIT 1').get()?.hash ?? '0'.repeat(64)
  contoh.isiRiwayat(db, profile, (type, payload, ts) => {
    const prev = hash
    hash = createHash('sha256').update(`${prev}|${ts}|${type}|${JSON.stringify(urut(payload))}`).digest('hex')
    db.prepare('INSERT INTO history (ts, type, payload, prev_hash, hash) VALUES (?, ?, ?, ?, ?)').run(ts, type, JSON.stringify(payload), prev, hash)
  })
  db.close()
}
