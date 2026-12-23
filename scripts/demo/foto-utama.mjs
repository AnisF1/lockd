// Foto layar untuk halaman utama web (src/web/utama/gambar), diambil dari demo web: npm run build:web lalu
//   node scripts/demo/foto-utama.mjs --bahasa=id --ke=<folder PNG>
// PNG-nya lalu diubah ke WebP. Foto layar terkunci dan istirahat diambil dari demo/potret (npm run uji -- --potret).
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { BAHASA, ROOT, sleep, tx } from './lib.mjs'
import { sajikanWeb } from './sajikan-web.mjs'

const KE = process.argv.find((a) => a.startsWith('--ke='))?.slice(5) ?? join(ROOT, 'demo', 'utama', BAHASA)
mkdirSync(KE, { recursive: true })
const { url, tutup } = await sajikanWeb()
const browser = await chromium.launch({ channel: 'msedge', headless: true })
setTimeout(() => (console.log('waktu habis'), browser.close().finally(() => process.exit(1))), 60000).unref()
const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, locale: BAHASA === 'en' ? 'en-GB' : 'id-ID', timezoneId: 'Asia/Jakarta' })
page.setDefaultTimeout(8000)
const tid = (id) => page.getByTestId(id)
const inv = (ch, ...a) => page.evaluate(([c, x]) => window.fortress.invoke(c, ...x), [ch, a])
await page.goto(`${url}demo/?lang=${BAHASA}`)
await page.locator('nav [data-route="dashboard"]').first().waitFor()
await sleep(1200)
/** Tombol khusus demo tidak ikut difoto. */
const gaya = () => page.addStyleTag({ content: '[data-testid="demo-ulang"],[data-testid="demo-ulang"]~*,span:has(+[data-testid="demo-ulang"]),[data-testid="dev-exit"]{visibility:hidden!important}' })
await gaya()
const foto = async (nama, clip) => {
  await page.mouse.move(640, 2)
  await sleep(450)
  await page.screenshot({ path: join(KE, `${nama}.png`), clip })
  console.log(nama)
}
/** Potongan layar di sekitar satu elemen. */
const sekitar = async (loc, tepi = 24) => {
  const b = await loc.boundingBox()
  const x = Math.max(0, b.x - tepi), y = Math.max(0, b.y - tepi)
  return { x, y, width: Math.min(1280 - x, b.width + tepi * 2), height: Math.min(800 - y, b.height + tepi * 2) }
}
const buka = async (id) => {
  await page.locator(`nav [data-route="${id}"]`).first().click()
  await sleep(800)
}
const tanpaMenu = { x: 0, y: 0, width: 1280, height: 800 }

await foto('dashboard')
await page.getByRole('button', { name: tx('Atur widget') }).click()
await sleep(600)
await foto('widget')
await page.getByRole('button', { name: tx('Selesai'), exact: true }).first().click()
await buka('evaluate')
await foto('evaluasi', tanpaMenu)
await buka('progress')
await foto('progres', tanpaMenu)
await buka('library')
await page.getByText(BAHASA === 'en' ? 'Start here' : 'Mulai di sini').first().click()
await sleep(700)
await foto('materi', tanpaMenu)
await buka('settings')
await tid('open-customize').click()
await sleep(700)
await tid('ctab-subjek').click()
await sleep(500)
await foto('kustom', tanpaMenu)
await buka('kilat')
let benar = 0
for (let k = 0; k < 40; k++) {
  const kartu = page.locator('article[data-kind]').first()
  if (!(await kartu.count())) break
  const jenis = await kartu.getAttribute('data-kind')
  const jawab = +(await kartu.getAttribute('data-correct'))
  if (jenis === 'pilih') {
    await tid(`opt-${jawab}`).click()
    if (++benar >= 2) {
      await sleep(1200)
      await foto('kilat', await sekitar(tid('kilat'), 10))
      break
    }
  } else if (jenis === 'benarsalah') await tid(jawab === 1 ? 'opt-0' : 'opt-1').click()
  else {
    if (await tid('buka').count()) await tid('buka').click()
    await sleep(200)
    if (await tid('opt-1').count()) await tid('opt-1').click()
  }
  await sleep(300)
  if (await tid('kilat-next').count()) await tid('kilat-next').click()
  else await page.keyboard.press('ArrowDown')
  await sleep(450)
}
// Alur satu sesi
await buka('dashboard')
await tid('topbar-plan').click()
await sleep(700)
await foto('rencana', tanpaMenu)
await tid('plan-next').click()
await page.getByRole('button', { name: tx('Sudah benar') }).click()
const kalimat = await inv('session:commitment')
await tid('commitment-input').pressSequentially(kalimat.slice(0, Math.round(kalimat.length * 0.62)))
await foto('komitmen', tanpaMenu)
await browser.close()
tutup()
process.exit(0)
