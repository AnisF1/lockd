// Uji demo web (out-web) di Edge tanpa jendela, dengan profil peramban sementara: npm run build:web lalu
//   node scripts/demo/cek-web.mjs [--bahasa=en] [--foto=<folder>]
// Halaman disajikan dari subfolder /lockd/ seperti di GitHub Pages.
import { createReadStream, existsSync, mkdirSync, statSync } from 'node:fs'
import { createServer } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { chromium } from 'playwright-core'
import { BAHASA, PROFILE, ROOT, sisaIndonesia, sleep, tx } from './lib.mjs'

const FOTO = process.argv.find((a) => a.startsWith('--foto='))?.slice(7)
if (FOTO) mkdirSync(FOTO, { recursive: true })
const OUT = join(ROOT, 'out-web')
const JENIS = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.woff2': 'font/woff2' }
const hilang = []
const server = createServer((req, res) => {
  const p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  const file = resolve(OUT, p.replace(/^\/lockd\//, '') || 'index.html')
  if (!p.startsWith('/lockd/') || !(file + sep).startsWith(OUT + sep) || !existsSync(file) || !statSync(file).isFile()) {
    if (!p.endsWith('favicon.ico')) hilang.push(p)
    return res.writeHead(404).end()
  }
  res.writeHead(200, { 'Content-Type': JENIS[extname(file)] ?? 'application/octet-stream' })
  createReadStream(file).pipe(res)
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const URL_DEMO = `http://127.0.0.1:${server.address().port}/lockd/`

const results = []
const step = async (name, fn) => {
  let info = ''
  let pass = false
  try {
    const r = await fn()
    pass = r === undefined || r === true || !!r?.pass
    info = r?.info ?? r
  } catch (e) {
    info = e.message.split('\n').slice(0, 3).join(' ')
  }
  results.push(pass)
  console.log(`${pass ? 'LULUS' : 'GAGAL'}  ${name}${pass ? '' : `  → ${typeof info === 'string' ? info : JSON.stringify(info)}`}`)
}

const browser = await chromium.launch({ channel: 'msedge', headless: true })
const LAYAR = { viewport: { width: 1366, height: 768 }, locale: BAHASA === 'en' ? 'en-GB' : 'id-ID', timezoneId: BAHASA === 'en' ? 'Europe/London' : 'Asia/Jakarta', acceptDownloads: true }
// Skrip ini tidak boleh menggantung: berhenti sendiri setelah 75 detik (mesin CI lebih lambat).
const BATAS = process.env.CI ? 240 : 75
setTimeout(() => {
  console.log(`GAGAL  waktu habis (${BATAS} detik)`)
  browser.close().finally(() => process.exit(1))
}, BATAS * 1000).unref()
const ctx = await browser.newContext(LAYAR)
// Safari (iPhone) tidak punya requestIdleCallback; satu dari dua bahasa diuji tanpa fungsi itu.
if (BAHASA === 'en') await ctx.addInitScript(() => (delete window.requestIdleCallback, delete window.cancelIdleCallback))
const errors = []
const luar = []
const halamanBaru = async (c) => {
  const p = await c.newPage()
  p.setDefaultTimeout(6000)
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  p.on('request', (r) => !/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url()) && luar.push(r.url()))
  return p
}
const page = await halamanBaru(ctx)
const inv = (ch, ...a) => page.evaluate(([c, x]) => window.fortress.invoke(c, ...x), [ch, a])
const tid = (id) => page.getByTestId(id)
const foto = async (n) => FOTO && page.screenshot({ path: join(FOTO, `${n}.png`) })
const buka = async (id) => {
  await page.locator(`nav [data-route="${id}"]`).first().click()
  await sleep(450)
}
/** (waitForFunction tidak menunggu isi janji dari fungsi async, jadi ditanya berulang dari sini.) */
const tungguSesi = async (p, state) => {
  for (let i = 0; i < 150; i++) {
    if ((await p.evaluate(() => window.fortress.invoke('session:get'))).state === state) return
    await sleep(100)
  }
  throw new Error(`sesi tidak menjadi "${state}"`)
}
const sisa = new Set()
const periksaBahasa = async () => (await sisaIndonesia(page)).forEach((x) => sisa.add(x))

await step('terbuka dari subfolder dengan data contoh', async () => {
  const t0 = Date.now()
  await page.goto(URL_DEMO)
  await page.locator('nav').first().waitFor({ timeout: 10000 })
  await sleep(900)
  const g = await inv('game:get')
  await foto('01-dashboard')
  await periksaBahasa()
  const lang = await page.getAttribute('html', 'lang')
  return { pass: g.streak.current > 5 && lang === BAHASA, info: { streak: g.streak, ms: Date.now() - t0, lang } }
})
if (!results[0]) {
  console.log('galat:', errors.slice(0, 3), hilang)
  await browser.close()
  process.exit(1)
}
for (const { id, judul } of await page.locator('nav [data-route]').evaluateAll((b) => b.map((x) => ({ id: x.dataset.route, judul: x.title }))))
  await step(`layar ${judul}`, async () => {
    const n = errors.length
    await buka(id)
    await foto(`02-${id}`)
    await periksaBahasa()
    const isi = (await page.locator('main').innerText()).trim().length
    return { pass: isi > 40 && errors.length === n, info: { isi, errors: errors.slice(n) } }
  })
await step('tata letak utuh: menu di kiri, isi di kanan, tidak melebar', async () => {
  const r = await page.evaluate(() => {
    const [n, m] = ['nav', 'main'].map((s) => document.querySelector(s).getBoundingClientRect())
    return { nav: [n.x, n.width, n.height], main: [m.x, m.width, m.height], lebar: document.documentElement.scrollWidth, tinggi: document.documentElement.scrollHeight }
  })
  return { pass: r.nav[0] < 5 && r.nav[1] < 320 && r.nav[2] > 600 && r.main[0] >= r.nav[1] - 5 && r.main[1] > 1000 && r.lebar <= 1366 && r.tinggi <= 768, info: r }
})
await step('materi contoh bisa dibuka', async () => {
  await buka('library')
  await page.getByText(BAHASA === 'en' ? 'Start here' : 'Mulai di sini', { exact: false }).first().click()
  await page.getByText(BAHASA === 'en' ? 'WELCOME TO THE WEB DEMO' : 'SELAMAT DATANG DI DEMO WEB', { exact: false }).first().waitFor()
  await foto('03-materi')
  await periksaBahasa()
})
await step('tugas tersimpan setelah halaman dimuat ulang', async () => {
  await buka('tasks')
  await tid('task-title').fill('Uji demo')
  await tid('task-add').click()
  await sleep(400)
  await page.reload()
  await page.locator('nav').first().waitFor()
  const list = await inv('task:list')
  return { pass: list.some((x) => x.title === 'Uji demo'), info: list }
})
// Dua mode keluar yang lebih longgar, masing-masing di peramban bersih: pilih di Pengaturan → mulai sesi → keluar sungguhan.
// Berjalan di latar selama langkah lain, hasilnya dibaca di akhir. (Mode sangat ketat diuji di langkah sesi di bawah.)
const ujiMode = async (mode) => {
  const c = await browser.newContext(LAYAR)
  const p = await halamanBaru(c)
  p.setDefaultTimeout(12000)
  const id = (x) => p.getByTestId(x)
  const kirim = (ch, ...a) => p.evaluate(([k, x]) => window.fortress.invoke(k, ...x), [ch, a])
  const gambar = async (n) => FOTO && p.screenshot({ path: join(FOTO, `07-${mode}-${n}.png`) })
  const bahasa = async () => (await sisaIndonesia(p)).forEach((x) => sisa.add(x))
  const nama = tx(mode === 'santai' ? 'Tidak ketat' : 'Ketat')
  await p.goto(URL_DEMO)
  await p.locator('nav [data-route="settings"]').first().click()
  await id(`exit-${mode}`).click()
  await p.locator(`[data-testid="exit-${mode}"][aria-checked="true"]`).waitFor()
  await id(`exit-${mode}`).scrollIntoViewIfNeeded()
  await gambar('1-pengaturan')
  await bahasa()
  const awal = { streak: (await kirim('game:get')).streak.current, min: (await kirim('session:get')).requiredMinMinutes }
  await p.locator('nav [data-route="dashboard"]').first().click()
  await id('topbar-plan').click()
  await sleep(300)
  for (let i = 0; i < 60 && !(await id('plan-next').isEnabled()); i++) await p.getByLabel(tx('Tambah {label}').replace('{label}', tx('blok belajar'))).click()
  await id('plan-next').click()
  const rencana = await id('plan-exit-mode').innerText()
  await gambar('2-konfirmasi')
  await bahasa()
  await p.getByRole('button', { name: tx('Sudah benar') }).click()
  await id('commitment-input').pressSequentially(await kirim('session:commitment'))
  await id('commitment-input').press('Enter')
  await id('dev-exit').waitFor({ timeout: 25000 })
  await sleep(1200)
  await gambar('3-terkunci')
  const tombol = await id('exit-session').count()
  // Selama sesi mode tidak bisa dilonggarkan, juga tidak lewat perintah langsung.
  const ditolak = await kirim('settings:update', 'exitMode', 'santai').then(() => false, () => true)
  if (mode === 'santai') await id('exit-session').click()
  else {
    await p.keyboard.press('Control+Alt+Shift+F12')
    await p.keyboard.type(BAHASA === 'en' ? 'EMERGENCY' : 'DARURAT')
    await id('em-reason').fill(Array.from({ length: 49 }, (_, i) => `kata${i}`).join(' '))
    if (await id('em-next').isEnabled()) throw new Error('49 kata sudah diterima')
    await id('em-reason').fill(Array.from({ length: 50 }, (_, i) => `kata${i}`).join(' '))
    await gambar('4-alasan')
    await id('em-next').click()
  }
  await id('em-countdown').waitFor()
  const dini = await kirim('em:finish').then((r) => r?.ok !== false, () => false)
  await gambar('5-tunggu')
  await bahasa()
  await p.locator('[data-testid="em-finish"]:enabled').click()
  await tungguSesi(p, 'idle')
  await sleep(500)
  const akhir = { streak: (await kirim('game:get')).streak.current, min: (await kirim('session:get')).requiredMinMinutes }
  await p.locator('nav [data-route="history"]').first().click()
  await sleep(500)
  await gambar('6-riwayat')
  await bahasa()
  const riwayat = await p.locator('main').innerText()
  await c.close()
  const benar = mode === 'santai' ? tombol === 1 && akhir.streak >= awal.streak && riwayat.includes(tx('Keluar lebih awal')) : tombol === 0 && akhir.streak === 0 && riwayat.includes(`${tx('Keluar darurat')} · ${nama}`)
  return { pass: benar && awal.streak > 5 && akhir.min === awal.min && rencana.includes(nama) && ditolak && !dini, info: { awal, akhir, tombol, rencana, ditolak, dini } }
}
/** Huruf besar/kecil dibalik, seperti mengetik dengan Caps Lock menyala. */
const kapital = (s) => [...s].map((c) => (c === c.toUpperCase() ? c.toLowerCase() : c.toUpperCase())).join('')
// Waktu diisi sendiri: sesi 2 menit (dulu ditolak), lalu tambahan 1234 menit (dulu hanya +15/+30/+60). Juga berjalan di latar.
const ujiWaktu = async () => {
  const c = await browser.newContext(LAYAR)
  const p = await halamanBaru(c)
  p.setDefaultTimeout(15000)
  const id = (x) => p.getByTestId(x)
  const kirim = (ch, ...a) => p.evaluate(([k, x]) => window.fortress.invoke(k, ...x), [ch, a])
  const isi = async (label, n) => {
    await p.getByLabel(tx(label), { exact: true }).getByRole('textbox').fill(String(n))
    await p.keyboard.press('Enter')
  }
  await p.goto(URL_DEMO)
  await p.locator('nav').first().waitFor()
  await id('topbar-plan').click()
  await isi('blok belajar', 5000)
  const lama = await id('plan-long').innerText()
  if (FOTO) await p.screenshot({ path: join(FOTO, '10-waktu-panjang.png') })
  await isi('blok belajar', 2)
  await isi('siklus', 1)
  const pilihan = await p.locator('[role=radio][aria-checked=true]').first().innerText()
  await id('plan-next').click()
  await p.getByRole('button', { name: tx('Sudah benar') }).click()
  await id('commitment-input').pressSequentially(kapital(await kirim('session:commitment')))
  await id('commitment-input').press('Enter')
  await tungguSesi(p, 'ended')
  await id('extend-own').fill('1234')
  if (FOTO) await p.screenshot({ path: join(FOTO, '10-waktu-habis.png') })
  ;(await sisaIndonesia(p)).forEach((x) => sisa.add(x))
  await id('extend-go').click()
  await tungguSesi(p, 'studying')
  const s = await kirim('session:get')
  await kirim('dev:exit')
  await c.close()
  const sendiri = PROFILE.presets.find((x) => x.id === 'custom').label
  return { pass: s.plan.blocks.map((b) => b.minutes).join() === '2,1234' && lama.length > 20 && pilihan.includes(tx(sendiri)), info: { blok: s.plan.blocks, lama, pilihan } }
}
const waktuSendiri = ujiWaktu().catch((e) => ({ pass: false, info: e.message.split('\n').slice(0, 3).join(' ') }))
const modeLonggar = ['santai', 'ketat'].map((m) => [m, ujiMode(m).catch((e) => ({ pass: false, info: e.message.split('\n').slice(0, 3).join(' ') }))])
// Tunda istirahat di sesi sungguhan (1 menit = 1 detik): baru terpakai < 3 menit → utuh lagi; sudah lebih → sisanya. Juga berjalan di latar.
const ujiTunda = async () => {
  const c = await browser.newContext(LAYAR)
  const p = await halamanBaru(c)
  p.setDefaultTimeout(15000)
  const kirim = (ch, ...a) => p.evaluate(([k, x]) => window.fortress.invoke(k, ...x), [ch, a])
  const istirahat = async () => {
    await tungguSesi(p, 'break')
    return kirim('session:get')
  }
  /** Tunda 5 menit lewat tombolnya; kembalikan kalimat petunjuk dan lama istirahat sesudahnya. */
  const tunda = async (nama) => {
    const kotak = p.getByRole('region', { name: tx('Istirahat'), exact: true })
    await kotak.getByLabel(tx('Menit tunda istirahat')).fill('5')
    if (FOTO) await p.screenshot({ path: join(FOTO, `08-tunda-${nama}.png`) })
    const petunjuk = await kotak.innerText()
    await kotak.getByRole('button', { name: tx('Belajar lagi') }).click()
    await tungguSesi(p, 'studying')
    ;(await sisaIndonesia(p)).forEach((x) => sisa.add(x))
    const s = await kirim('session:get')
    return { petunjuk, nanti: s.nextBlock.minutes }
  }
  await p.goto(URL_DEMO)
  await p.locator('nav').first().waitFor()
  const min = (await kirim('session:get')).requiredMinMinutes
  await kirim('session:plan', { preset: 'custom', studyMin: 5, breakMin: 15, cycles: Math.ceil(min / 5) + 1, skills: PROFILE.subjects.slice(0, 2).map((x) => x.id) })
  await kirim('session:confirm')
  await kirim('session:start', await kirim('session:commitment'))
  await istirahat()
  const a = await tunda('utuh')
  await istirahat()
  // Layar istirahat disembunyikan (waktunya ikut hilang dari bilah atas), lalu dimunculkan lagi.
  const mulai = Date.now()
  const layar = p.getByTestId('break-screen')
  await p.getByTestId('break-hide').click()
  await p.getByTestId('break-show').waitFor()
  if (FOTO) await p.screenshot({ path: join(FOTO, '08-istirahat-sembunyi.png') })
  const hilang = (await layar.count()) === 0 && !/\d:\d\d/.test(await p.locator('header').last().innerText())
  await p.getByTestId('break-show').click()
  await layar.waitFor()
  await sleep(Math.max(0, 4500 - (Date.now() - mulai)))
  const b = await tunda('sisa')
  await kirim('dev:exit')
  await c.close()
  const utuh = tx('Istirahatmu nanti tetap utuh: {time}').split('{')[0].trim()
  const lanjut = tx('Istirahatmu nanti dilanjut dari sisanya: {time}').split('{')[0].trim()
  return { pass: hilang && a.petunjuk.includes(utuh) && a.nanti === 15 && b.petunjuk.includes(lanjut) && b.nanti > 5 && b.nanti < 11, info: { hilang, a, b } }
}
const tundaIstirahat = ujiTunda().catch((e) => ({ pass: false, info: e.message.split('\n').slice(0, 3).join(' ') }))
const nav = () => page.locator('nav').first().waitFor()
/** Tekan sesuatu yang memuat ulang halaman, lalu tunggu app siap lagi. */
const muatUlang = async (fn) => {
  await page.evaluate(() => (window.lama = true))
  await fn()
  await page.waitForFunction(() => !window.lama && !!document.querySelector('#root > *'), undefined, { timeout: 10000 })
}
await step('sesi: rencana, komitmen, terkunci, keluar darurat terbuka, lalu diakhiri', async () => {
  await buka('dashboard')
  await tid('topbar-plan').click()
  await sleep(250)
  for (let i = 0; i < 60 && !(await tid('plan-next').isEnabled()); i++) await page.getByLabel(tx('Tambah {label}').replace('{label}', tx('blok belajar'))).click()
  await foto('04-rencana')
  await periksaBahasa()
  await tid('plan-next').click()
  await page.getByRole('button', { name: tx('Sudah benar') }).click()
  await tid('commitment-input').pressSequentially(kapital(await inv('session:commitment')))
  await foto('04-komitmen')
  await tid('commitment-input').press('Enter') // hitung mundur 10 detik
  await tid('dev-exit').waitFor({ timeout: 15000 })
  await sleep(1500)
  await foto('04-terkunci')
  await periksaBahasa()
  const a = await inv('session:get')
  await page.keyboard.press('Control+Alt+Shift+F12')
  await page.keyboard.type(BAHASA === 'en' ? 'EMERGENCY' : 'DARURAT')
  await sleep(700)
  await foto('04-darurat')
  const em = await inv('em:status')
  await page.getByRole('button', { name: tx('Batalkan (ulang dari tahap 1)') }).click()
  await sleep(300)
  await tid('dev-exit').click()
  await tungguSesi(page, 'idle')
  return { pass: a.locked && em?.stage === 1 && em.mode === 'sangat' && em.stages.length === 4, info: { state: a.state, em } }
})
for (const [m, hasil] of modeLonggar) await step(`mode keluar ${m}: pilih, mulai sesi, keluar, akibatnya sesuai`, () => hasil)
await step('waktu diisi sendiri: sesi 2 menit, komitmen dengan Caps Lock, tambah 1234 menit', () => waktuSendiri)
await step('istirahat: layarnya bisa disembunyikan dan dimunculkan; tunda: terpakai < 3 menit tetap utuh, lebih dari itu dilanjut dari sisanya', () => tundaIstirahat)
await step('materi sendiri: PDF dan Word langsung jadi ronde Kilat, tersimpan setelah dimuat ulang', async () => {
  await buka('kilat')
  await tid('tambah-materi').click()
  await tid('dialog-materi').locator('input[type=file]').setInputFiles(['sejarah.pdf', 'biologi.docx'].map((x) => join(ROOT, 'tests', 'fixtures', 'materi', x)))
  await tid('dialog-materi').waitFor({ state: 'detached', timeout: 15000 })
  await page.locator('article[data-kind]').first().waitFor()
  const dek = await page.locator('main select').first().inputValue()
  await foto('09-materi-kilat')
  await sleep(700)
  await page.reload()
  await page.locator('nav').first().waitFor()
  const s = await inv('study:sources')
  return { pass: dek.startsWith('sumber:') && s.length === 2 && s.every((x) => x.cards > 4), info: { dek, s } }
})
await step('ekspor: CSV kesalahan dan gambar kilas balik terunduh', async () => {
  const unduh = async (fn) => {
    const [d] = await Promise.all([page.waitForEvent('download'), fn()])
    return [d.suggestedFilename(), statSync(await d.path()).size]
  }
  const csv = await unduh(() => inv('study:mistakes-export'))
  await buka('progress')
  await tid('open-recap').click()
  for (let i = 0; i < 6 && !(await tid('recap-save').isVisible()); i++) {
    await page.keyboard.press('ArrowRight')
    await sleep(150)
  }
  await foto('04-kilas-balik')
  const png = await unduh(() => tid('recap-save').click())
  await page.keyboard.press('Escape')
  return { pass: /\.csv$/.test(csv[0]) && csv[1] > 200 && /\.png$/.test(png[0]) && png[1] > 20_000, info: { csv, png } }
})
await step('kustomisasi: ganti nama app dan paket belajar, lalu termuat ulang', async () => {
  await inv('packs:apply', 'ekonomi')
  await muatUlang(() => inv('custom:apply'))
  await nav()
  const subj = JSON.parse(await page.evaluate(() => window.fortress.profile)).subjects.map((s) => s.label)
  await foto('05-paket-ekonomi')
  await periksaBahasa()
  return { pass: subj.length > 2 && (await inv('task:list')).some((x) => x.title === 'Uji demo'), info: subj }
})
await step('bahasa: tautan ?lang= dan tombol bahasa', async () => {
  const lain = BAHASA === 'en' ? 'id' : 'en'
  await page.goto(`${URL_DEMO}?lang=${lain}`)
  await nav()
  const a = await page.evaluate(() => [window.fortress.lang, location.search])
  await muatUlang(async () => {
    await inv('custom:lang', BAHASA)
    await inv('custom:apply')
  })
  await nav()
  const b = await page.evaluate(() => window.fortress.lang)
  return { pass: a[0] === lain && a[1] === '' && b === BAHASA, info: { a, b } }
})
await step('mulai dari kosong: layar selamat datang muncul, lalu dashboard kosong', async () => {
  await tid('demo-ulang').click()
  await foto('06-mulai-ulang')
  await muatUlang(() => tid('demo-kosong').click())
  await tid('onboarding').waitFor()
  await foto('06-selamat-datang')
  await periksaBahasa()
  for (let i = 0; i < 4; i++) {
    await tid('onboarding-next').click()
    await sleep(200)
    await foto(`06-selamat-datang-${i + 2}`)
    await periksaBahasa()
  }
  await tid('onboarding').waitFor({ state: 'detached' })
  await nav()
  const g = await inv('game:get')
  await foto('06-kosong')
  return { pass: g.streak.current === 0, info: g.streak }
})
await step('layar HP (390x844): tidak melebar ke samping', async () => {
  await muatUlang(async () => {
    await tid('demo-ulang').click()
    await tid('demo-contoh').click()
  })
  await nav()
  await page.setViewportSize({ width: 390, height: 844 })
  const lebar = {}
  for (const id of await page.locator('nav [data-route]').evaluateAll((b) => b.map((x) => x.dataset.route))) {
    await buka(id)
    await foto(`07-hp-${id}`)
    // Elemen paling luar yang melewati tepi kanan layar dan tidak berada di wadah yang memang bisa digeser ke samping.
    const w = await page.evaluate(() => [...document.querySelectorAll('main *')].filter((x) => {
      const r = x.getBoundingClientRect()
      const geser = x.parentElement.closest('.overflow-x-auto')
      return r.width && r.right > 391 && !geser && !x.closest('svg svg, svg > *, [role=radiogroup], table') && x.parentElement.getBoundingClientRect().right <= 391
    }).slice(0, 4).map((x) => `${x.tagName}.${String(x.className.baseVal ?? x.className).slice(0, 90)} → ${Math.round(x.getBoundingClientRect().right)}`))
    if (w.length) lebar[id] = w
  }
  return { pass: !Object.keys(lebar).length, info: lebar }
})
await step('tidak ada galat, berkas hilang, atau permintaan ke luar', async () => ({ pass: !errors.length && !hilang.length && !luar.length, info: { errors: errors.slice(0, 5), hilang, luar: luar.slice(0, 5) } }))
if (BAHASA === 'en') await step('tidak ada sisa bahasa Indonesia', async () => ({ pass: !sisa.size, info: [...sisa].slice(0, 20) }))
await browser.close()
server.close()
console.log(`${results.filter(Boolean).length}/${results.length} lulus`)
process.exit(results.every(Boolean) ? 0 : 1)
