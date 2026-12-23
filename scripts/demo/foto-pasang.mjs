// Foto layar setup pertama dan rencana 5 menit untuk halaman cara pasang (src/web/utama/gambar). Pakai build dev, data sementara, tidak mengunci:
//   node scripts/demo/foto-pasang.mjs --bahasa=id --ke=<folder PNG>
// PNG-nya lalu diubah ke WebP. Ukuran dan letak lingkaran nomornya ditulis ke src/web/utama/titik.json.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BAHASA, launch, ROOT, sleep, tempAppData, tx } from './lib.mjs'

const KE = process.argv.find((a) => a.startsWith('--ke='))?.slice(5) ?? join(ROOT, 'demo', 'pasang', BAHASA)
mkdirSync(KE, { recursive: true })
const { app, page } = await launch(tempAppData().env, undefined, { onboarding: true })
setTimeout(() => (console.log('waktu habis'), process.exit(1)), 60000).unref()
page.setDefaultTimeout(8000)
await app.evaluate(({ BrowserWindow }) => { const x = BrowserWindow.getAllWindows()[0]; x.unmaximize(); x.setContentSize(1280, 800) })
const tid = (id) => page.getByTestId(id)
const siap = async () => {
  await page.waitForSelector('nav')
  await sleep(900)
  // Tanda dan tombol khusus build dev tidak ikut difoto.
  await page.evaluate(() => [...document.querySelectorAll('header *, body *')].filter((x) => !x.children.length && /^DEV\b/.test(x.textContent.trim())).forEach((x) => (x.closest('span, button').style.visibility = 'hidden')))
}
const letak = {}
/** `sasaran`: [nomor langkah, elemen yang harus diklik]; lingkarannya ditaruh di sudut kiri atas elemennya. */
const foto = async (nama, clip, sasaran = []) => {
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await page.mouse.move(2, 200)
  await sleep(400)
  await page.screenshot({ path: join(KE, `${nama}.png`), clip, animations: 'disabled', caret: 'hide' })
  const persen = (x) => Math.round(x * 1000) / 10
  const titik = []
  for (const [n, el] of sasaran) {
    const b = await el.boundingBox()
    titik.push([n, persen((b.x - clip.x) / clip.width), persen((b.y - clip.y) / clip.height)])
  }
  letak[nama] = { ukuran: [Math.round(clip.width * 1.5), Math.round(clip.height * 1.5)], titik }
}
/** Kotak perkenalan beserta sedikit tepinya. */
const kotak = async () => {
  const b = await tid('onboarding').boundingBox()
  return { x: b.x - 24, y: b.y - 24, width: b.width + 48, height: b.height + 48 }
}
await page.reload()
await siap()
for (let i = 1; i <= 4; i++) {
  if (i === 2) await tid('pack-umum').waitFor()
  if (i === 4) {
    await page.getByRole('radio', { name: tx('Santai') }).click()
    // Folder bawaan di laptop orang: Documents\Lockd. Di sini yang tampil folder proyeknya.
    await page.evaluate(() => { const x = document.querySelector('[data-testid=onboarding] .break-all'); x.textContent = 'C:\\Users\\Raka\\Documents\\Lockd'; x.style.display = 'inline-block' })
  }
  await foto(`atur-${i}`, await kotak(), i === 4 ? [[1, page.getByRole('radio', { name: tx('Santai') })], [2, page.getByRole('button', { name: tx('Pilih folder lain') })], [3, tid('onboarding-next')]] : [])
  await tid('onboarding-next').click()
  await sleep(500)
}
await siap()
await tid('topbar-plan').click()
await sleep(500)
await page.getByRole('radiogroup').first().getByRole('radio').nth(3).click()
for (const [label, n] of [['blok belajar', 5], ['ronde', 1]]) {
  await page.getByLabel(tx(label), { exact: true }).getByRole('textbox').fill(String(n))
  await page.keyboard.press('Enter')
}
await sleep(400)
// Dipotong dari bilah judul (ada tanda DEV) dan menu kiri (berisi app milik laptop ini).
const grup = page.getByRole('radiogroup').first()
const kotakIsian = (label) => page.getByRole('group', { name: tx(label), exact: true })
await foto('rencana5', { x: 224, y: 40, width: 1056, height: 760 }, [[1, tid('topbar-plan')], [1, grup.getByRole('radio').nth(3)], [2, kotakIsian('blok belajar')], [2, kotakIsian('ronde')]])
// Kedua bahasa bisa difoto bersamaan: berkasnya dibaca lagi tepat sebelum ditulis.
const berkas = join(ROOT, 'src', 'web', 'utama', 'titik.json')
const lama = (() => { try { return JSON.parse(readFileSync(berkas, 'utf8')) } catch { return {} } })()
writeFileSync(berkas, `${JSON.stringify({ ...lama, [BAHASA]: letak }, null, 2)}\n`)
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
process.exit(0)
