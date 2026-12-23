// M5 (DEV): sesi 2 menit terkunci → uji tombol → istirahat →
// waktu habis (+15) → keluar → registry/taskbar dibandingkan dengan kondisi awal.
import { connect, foregroundProcess, killPid, ourProcesses, say, sendKeys, shot, sleep, snap, spawnApp, startSession, systemState, todayLog, waitFor, writeJson } from './lock-lib.mjs'

const report = { startedAt: new Date().toISOString() }
report.before = systemState()
say(`kondisi awal: ${JSON.stringify(report.before)}`)

const child = spawnApp('m5')
let { browser, page } = await connect()
await sleep(1500)
const s0 = await startSession(page)
say(`TERKUNCI: state=${s0.state} total=${s0.totalMs / 1000}s`)
await sleep(2500)
report.during = systemState()
say(`kondisi saat terkunci: ${JSON.stringify(report.during)}`)
await shot(page, '30-terkunci-belajar')

// Uji tombol pintas sistem (SendInput → hook WH_KEYBOARD_LL)
report.keys = []
for (const combo of ['alt+tab', 'win', 'alt+f4', 'ctrl+esc', 'ctrl+shift+esc', 'alt+esc', 'win+d']) {
  const before = (todayLog().match(/\[hook\] diblokir/g) || []).length
  sendKeys(combo)
  await sleep(1200)
  const fg = foregroundProcess()
  const alive = await snap(page).then((s) => s.locked).catch(() => false)
  const after = (todayLog().match(/\[hook\] diblokir/g) || []).length
  const r = { combo, foreground: fg, appStillLocked: alive, blockedLogDelta: after - before }
  report.keys.push(r)
  say(`tombol ${combo}: ${JSON.stringify(r)}`)
}
await shot(page, '31-setelah-uji-tombol')

const sb = await waitFor(page, (s) => s.state === 'break', 90000, 'istirahat')
await sleep(1500)
await shot(page, '33-istirahat')
say(`istirahat: sisa blok ${Math.round(sb.blockRemainingMs / 1000)} dtk`)

await waitFor(page, (s) => s.state === 'ended', 150000, 'waktu habis')
await sleep(1500)
await shot(page, '34-waktu-habis')
await page.getByRole('button', { name: '+15 menit' }).click()
say('pilih Lanjut +15 menit (15 dtk di dev)')
await waitFor(page, (s) => s.state === 'studying', 10000, 'lanjut belajar')
await sleep(1000)
await shot(page, '35-lanjut-15')
await waitFor(page, (s) => s.state === 'ended', 40000, 'waktu habis lagi')
await sleep(1000)
await page.getByTestId('exit-now').click()
await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci')
await sleep(3000)
await shot(page, '36-setelah-keluar')
report.after = systemState()
say(`kondisi akhir: ${JSON.stringify(report.after)}`)
report.identical = JSON.stringify(report.before) === JSON.stringify(report.after)
say(`SAMA PERSIS dengan kondisi awal: ${report.identical}`)

const log = todayLog().split(/\r?\n/)
const since = log.findIndex((l) => l.includes(report.startedAt.slice(0, 10)))
report.logExcerpt = log.filter((l) => /engage|release|snapshot|restore|watchdog|relaunch|incident|BLOKIR|diblokir|blocked|lock:|Task|hook|kiosk|time-up|waktu habis|extend|lanjut/i.test(l)).slice(-80)
writeJson('m5-report.json', report)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
say(`proses tersisa: ${JSON.stringify(ourProcesses())}`)
