// v18: pemulihan saat proses tab tidak bisa dibuat (setelah sleep). Tanpa mengunci layar:
// (1) uji proses halaman = normal, (2) dua 'launch-failed' → tab disimpan + app keluar untuk dimulai ulang,
// (3) start berikutnya membuka tab yang disimpan.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { launch, sleep, PROFILE } from './lib.mjs'
const SITUS = PROFILE.web.quickLinks.map((l) => l.url).filter((u) => !/youtube|google/.test(u)) // situs belajar dari profil
const restore = join(process.env.APPDATA, PROFILE.app.dataFolder, 'dev', 'restore-tabs.json')
const r = []
{
  const { app, page } = await launch()
  await sleep(1500)
  r.push(['uji proses halaman', await app.evaluate(() => globalThis.__fortressDev.probeRenderer())])
  const bp = app.waitForEvent('window')
  await page.evaluate(() => window.fortress.invoke('browser:open', SITUS[0]))
  await bp
  await page.evaluate(() => window.fortress.invoke('browser:open', SITUS[1] ?? SITUS[0]))
  await sleep(5000)
  // Cegah app.relaunch di uji ini (proses baru di luar kendali skrip): cukup periksa yang disimpan & app keluar.
  await app.evaluate(({ app }) => { app.relaunch = () => undefined })
  const closed = new Promise((res) => app.process().once('exit', () => res(true)))
  await app.evaluate(() => { globalThis.__fortressDev.onLaunchFailed(); globalThis.__fortressDev.onLaunchFailed() })
  r.push(['app keluar untuk dimulai ulang', await Promise.race([closed, sleep(12000).then(() => false)])])
  r.push(['tab disimpan', existsSync(restore) ? JSON.parse(readFileSync(restore, 'utf8')).urls : null])
}
{
  const { app } = await launch()
  const bw = await Promise.race([app.waitForEvent('window', { predicate: (p) => p.url().includes('view=browser') }), sleep(15000).then(() => null)])
  await sleep(4000)
  const urls = await app.evaluate(({ webContents }) => webContents.getAllWebContents().filter((w) => w.getType() === 'webview').map((w) => w.getURL()))
  r.push(['setelah start: browser dibuka lagi', !!bw, urls, 'file dihapus', !existsSync(restore)])
  await app.evaluate(({ app }) => app.exit(0))
}
for (const x of r) console.log('[pulih]', JSON.stringify(x))
