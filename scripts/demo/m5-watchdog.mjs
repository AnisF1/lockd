// M5 (DEV): sesi terkunci → proses utama dibunuh paksa → watchdog menyalakan ulang → sesi lanjut.
// Diakhiri lewat tombol DEV lalu kondisi sistem dibandingkan dengan kondisi awal.
import { CDP_PORT, connect, killPid, ourProcesses, say, shot, sleep, snap, spawnApp, startSession, systemState, todayLog, waitFor, writeJson } from './lock-lib.mjs'
const r = { startedAt: new Date().toISOString(), before: systemState() }
const child = spawnApp('m5-watchdog')
let { browser, page } = await connect()
await sleep(1500)
await startSession(page)
await sleep(4000)
r.elapsedBeforeKill = (await snap(page)).elapsedMs
r.processesBeforeKill = ourProcesses()
say(`kill paksa proses utama pid=${child.pid}`)
const t0 = Date.now()
killPid(child.pid)
await browser.close().catch(() => {})
;({ browser, page } = await connect(60000, CDP_PORT + 1))
const s1 = await waitFor(page, (s) => s.locked, 20000, 'sesi lanjut setelah restart')
r.reconnectMs = Date.now() - t0
r.afterRestart = { state: s1.state, elapsedMs: s1.elapsedMs, locked: s1.locked }
r.processesAfter = ourProcesses()
r.during = systemState()
say(`dilanjutkan: ${JSON.stringify(r.afterRestart)} dalam ${r.reconnectMs} ms`)
await sleep(1500)
await shot(page, '37-dilanjutkan-watchdog')
await page.getByTestId('dev-exit').click()
await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci')
await sleep(2500)
r.after = systemState()
r.identical = JSON.stringify(r.before) === JSON.stringify(r.after)
say(`sama persis dengan kondisi awal: ${r.identical}`)
r.logExcerpt = todayLog().split(/\r?\n/).filter((l) => l >= r.startedAt.replace('T', ' ').slice(0, 10) && /watchdog|resume|incident|init:|engage|release|restore/i.test(l)).slice(-20)
writeJson('m5-watchdog-report.json', r)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
say(`proses tersisa: ${JSON.stringify(ourProcesses())}`)
