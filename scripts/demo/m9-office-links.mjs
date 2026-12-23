// M9 (DEV, mengunci layar ±2 menit): tautan yang dibuka aplikasi lain (seperti Word/Outlook/Zoom
// memanggil browser bawaan) diteruskan ke browser Lockd. Edge dijalankan dengan profil terpisah
// di folder sementara agar profil Edge/Chrome pengguna tidak tersentuh; hanya proses Edge yang
// dijalankan skrip ini yang dihentikan (berdasarkan PID-nya).
import { execFileSync, spawn } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { connect, say, sleep, snap, spawnApp, startSession, systemState, todayLog, waitFor, writeJson, SHOTS, PROFILE } from './lock-lib.mjs'
const SITUS = PROFILE.web.quickLinks.map((l) => l.url).filter((u) => !/youtube|google/.test(u)) // situs belajar dari profil

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
const report = { startedAt: new Date().toISOString(), checks: {} }
const ok = (k, v, extra) => { report.checks[k] = { ok: v, ...(extra ?? {}) }; say(`${v ? 'LOLOS' : 'GAGAL'} ${k}${extra ? ' ' + JSON.stringify(extra) : ''}`) }
const sh = (page, ...a) => page.evaluate((a) => window.fortress.invoke(...a), a)
const chromePids = () => execFileSync('powershell.exe', ['-NoProfile', '-Command', "(Get-Process chrome -ErrorAction SilentlyContinue).Id -join ','"], { encoding: 'utf8', windowsHide: true }).trim()
const profile = mkdtempSync(join(tmpdir(), 'fortress-edge-demo-'))
const edges = []

function openLikeWord(url) {
  const c = spawn(EDGE, [`--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', url], { stdio: 'ignore', detached: false })
  edges.push(c.pid)
  say(`Edge dijalankan (seperti klik tautan di Word) pid=${c.pid} url=${url}`)
  return c.pid
}
function closeEdges() {
  for (const pid of edges.splice(0)) {
    try { execFileSync('taskkill.exe', ['/T', '/F', '/PID', String(pid)], { windowsHide: true, stdio: 'ignore' }) } catch {}
  }
}
async function waitLog(mark, re, ms) {
  const t0 = Date.now()
  while (Date.now() - t0 < ms) {
    const l = todayLog().slice(mark).split(/\r?\n/).find((x) => re.test(x))
    if (l) return l
    await sleep(300)
  }
  return null
}
async function webPages(browser) {
  return browser.contexts().flatMap((c) => c.pages()).filter((p) => /^https?:/.test(p.url()))
}

report.before = systemState()
const chromeBefore = chromePids()
const child = spawnApp('m9')
const { browser, page } = await connect()
await sleep(1500)
await startSession(page)
say('TERKUNCI')
await sleep(4000) // monitor sudah memindai sekali → PID browser yang sudah ada jadi baseline

try {
  // 1. Tautan ke situs yang diizinkan
  let mark = todayLog().length
  let t0 = Date.now()
  openLikeWord(SITUS[0])
  let line = await waitLog(mark, new RegExp('diteruskan ke browser Lockd: ' + new URL(SITUS[0]).origin.replace(/\./g, '\\.')), 15000)
  ok('tautan diteruskan ke browser Lockd', !!line, { detik: line ? ((Date.now() - t0) / 1000).toFixed(1) : null, log: line?.slice(24, 200) })
  await sleep(5000)
  let pages = await webPages(browser)
  const mw = pages.find((p) => p.url().includes(new URL(SITUS[0]).hostname))
  ok('halaman terbuka di jendela browser Lockd', !!mw, { pages: pages.map((p) => p.url().slice(0, 100)) })
  if (mw) {
    await mw.screenshot({ path: join(SHOTS, '60-office-link.png') }).catch(() => {})
    say('screenshot 60-office-link.png')
  }
  ok('di build dev Edge hanya dilaporkan (tidak dihentikan)', /\[dev, tidak ditindak\] akan kill: msedge\.exe/.test(todayLog().slice(mark)))
  closeEdges()
  await sleep(2500)

  // 2. Tautan ke situs yang diblokir: diteruskan, tapi tetap diblokir filter
  mark = todayLog().length
  openLikeWord('https://www.tiktok.com/')
  line = await waitLog(mark, /diteruskan ke browser Lockd: https:\/\/www\.tiktok\.com/, 15000)
  await sleep(4000)
  pages = await webPages(browser)
  const blockedLog = todayLog().slice(mark).split(/\r?\n/).filter((l) => /tiktok/i.test(l)).map((l) => l.slice(24, 180))
  ok('tautan ke situs terlarang tetap diblokir', !!line && !pages.some((p) => /tiktok\.com/.test(p.url()) && !/blocked|diblokir/i.test(p.url())), { log: blockedLog, pages: pages.map((p) => p.url().slice(0, 100)) })
  closeEdges()
  await sleep(1500)

  // 3. Chrome milik pengguna yang sudah berjalan sebelum sesi tidak disentuh
  const fwd = todayLog().split(/\r?\n/).filter((l) => l.includes('diteruskan ke browser Lockd'))
  ok('Chrome pengguna tidak disentuh', chromePids() === chromeBefore && fwd.every((l) => l.includes(new URL(SITUS[0]).hostname) || l.includes('tiktok')), { chromeSama: chromePids() === chromeBefore })
  ok('masih terkunci', (await snap(page)).locked)

  // tutup jendela browser Lockd dari demo
  const st = await sh(page, 'shell:get')
  for (const w of st.windows.filter((w) => w.appId === 'browser')) await sh(page, 'shell:winop', 'close', w.hwnd).catch(() => {})
} finally {
  closeEdges()
}

await waitFor(page, (s) => s.state === 'ended', 200000, 'waktu habis')
await sleep(1000)
await page.getByTestId('exit-now').click()
await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci')
await sleep(3000)
report.after = systemState()
ok('kondisi sistem kembali PERSIS seperti awal', JSON.stringify(report.before) === JSON.stringify(report.after), { after: report.after })
writeJson('m9-office-links.json', report)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
if (child.exitCode === null) child.kill()
try { rmSync(profile, { recursive: true, force: true }) } catch {}
say('selesai')
process.exit(0)
