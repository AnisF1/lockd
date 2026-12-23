// v20: tab yang macet (JS tak berujung) atau kehilangan prosesnya → kembali/muat ulang/alamat tetap bekerja.
import { launch, shot, sleep, PROFILE } from './lib.mjs'
const SITUS = PROFILE.web.quickLinks.map((l) => l.url).filter((u) => !/youtube|google/.test(u)) // situs belajar dari profil
const { app, page } = await launch()
await sleep(1500)
const bp = app.waitForEvent('window')
await page.evaluate(() => window.fortress.invoke('browser:open', SITUS[0]))
const br = await bp
await br.waitForLoadState('domcontentloaded')
await sleep(6000)
const url = () => br.evaluate(() => [...document.querySelectorAll('webview')].map((w) => { try { return w.getURL() } catch { return 'ERR' } }).join(' | '))
const addr = br.getByTestId('web-address')
const res = {}
// 1) Halaman beku, lalu muat ulang (situs sama: dulu tidak terjadi apa-apa).
await br.evaluate(() => { document.querySelector('webview').executeJavaScript('setTimeout(()=>{while(true){}},10)').catch(() => {}) })
await sleep(1500)
await br.getByRole('button', { name: /Muat ulang|Hentikan/ }).click()
await sleep(9000)
res.bekuLaluReload = await url()
res.bisaJalankanJs = await br.evaluate(() => document.querySelector('webview').executeJavaScript('1+1').catch((e) => 'ERR ' + e.message))
// 2) Ketik alamat situs lain.
await sleep(300)
console.log('RES1', JSON.stringify(res), 'closed=', br.isClosed(), 'url=', br.url())
await addr.fill(new URL(SITUS[1] ?? SITUS[0]).hostname)
await addr.press('Enter')
await sleep(9000)
res.matiLaluAlamat = await url()
await br.getByRole('button', { name: /Kembali/ }).click()
await sleep(7000)
res.lalukembali = await url()
await shot(br, '200-hung-page')
console.log(JSON.stringify(res, null, 1))
await app.close()
