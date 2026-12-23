// Bukti "app dibuka lagi setelah mati tidak wajar": sesi yang ditinggal (kill paksa > 30 dtk lalu)
// dilanjutkan dan dicatat sebagai pelanggaran. Lalu diakhiri dengan tombol DEV.
import { connect, ourProcesses, say, shot, sleep, snap, spawnApp, systemState, todayLog, waitFor, writeJson } from './lock-lib.mjs'
const r = { before: systemState() }
spawnApp('m5-recover')
const { browser, page } = await connect()
await sleep(4000)
r.snapOnStart = await snap(page)
say(`saat dibuka: state=${r.snapOnStart.state} locked=${r.snapOnStart.locked} required=${r.snapOnStart.requiredMinMinutes}`)
await shot(page, '29-dilanjutkan-setelah-kill')
r.during = systemState()
r.history = await page.evaluate(() => window.fortress.invoke('history:list'))
if (r.snapOnStart.locked) {
  await page.getByTestId('dev-exit').click()
  await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci dev')
}
await sleep(2500)
r.after = systemState()
r.identical = JSON.stringify(r.before) === JSON.stringify(r.after)
r.logExcerpt = todayLog().split(/\r?\n/).filter((l) => /init:|incident|violation|pelanggaran|engage|lock:|release|restore|snapshot|watchdog/i.test(l)).slice(-25)
writeJson('m5-recover-report.json', r)
say(`kondisi sebelum=${JSON.stringify(r.before)} sesudah=${JSON.stringify(r.after)} sama=${r.identical}`)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
say(`proses tersisa: ${JSON.stringify(ourProcesses())}`)
