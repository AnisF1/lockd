// Potret SEMUA layar build dev tanpa mengunci laptop: layar utama, overlay sesi, darurat, dock, latar, Alt+Tab, pill, browser.
//   node scripts/demo/potret.mjs [folder hasil] [--terang] [--bahasa=en] [--bagian=1|2]
// Bagian 1 = layar utama, bagian 2 = rencana, overlay, shell, browser, kustomisasi. Jalankan keduanya bersamaan supaya cepat.
// Data dipisah: app dijalankan dengan APPDATA sementara, jadi riwayat & pengaturan asli tidak tersentuh.
// Keadaan sesi (terkunci, istirahat, darurat) hanya dikirim ke tampilan; proses kunci tidak pernah dijalankan.
import { mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { BAHASA, buka, isiContoh, isiRiwayat, launch, PROFILE, ROOT, sisaIndonesia, sleep, tempAppData, tx } from './lib.mjs'

const args = process.argv.slice(2)
const light = args.includes('--terang')
const part = args.find((a) => a.startsWith('--bagian='))?.slice(9)
const out = resolve(args.find((a) => !a.startsWith('--')) ?? join(ROOT, 'demo', `potret${BAHASA === 'en' ? '-en' : ''}${light ? '-terang' : ''}`))
mkdirSync(out, { recursive: true })
const appdata = tempAppData()

const LEBAR = [1440, 900]
let { app, page } = await launch(appdata.env, undefined, { onboarding: true })
const errors = []
const watch = (p, name) => {
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`))
  p.on('console', (m) => m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()) && errors.push(`${name}: ${m.text()}`))
}
const ukuran = () => app.evaluate(({ BrowserWindow }, [w, h]) => { const x = BrowserWindow.getAllWindows()[0]; x.unmaximize(); x.setContentSize(w, h) }, LEBAR)
watch(page, 'utama')
await ukuran()
let n = 0
const shot = async (p, name) => {
  await p.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur())
  await p.mouse.move(2, 200).catch(() => {})
  await sleep(150)
  await p.screenshot({ path: join(out, `${name}.png`), animations: 'disabled', caret: 'hide' })
  for (const x of await sisaIndonesia(p)) errors.push(`${name}: masih bahasa Indonesia: ${x.slice(0, 90)}`)
  n++
}
const inv = (ch, ...a) => page.evaluate(([c, x]) => window.fortress.invoke(c, ...x), [ch, a])
const send = (view, ch, payload) => app.evaluate(({ BrowserWindow }, { view, ch, payload }) => BrowserWindow.getAllWindows().filter((w) => (view === 'main' ? /view=main/.test(w.webContents.getURL()) : w.webContents.getURL().includes(`view=${view}`))).forEach((w) => w.webContents.send(ch, payload)), { view, ch, payload })
const go = (id) => buka(page, id, 500)
/** Gulir isi layar (bagian yang paling tinggi). */
const gulir = async (y) => {
  await page.evaluate((y) => [...document.querySelectorAll('main .overflow-auto, main .overflow-y-auto')].sort((a, b) => b.clientHeight - a.clientHeight)[0]?.scrollTo(0, y), y)
  await sleep(150)
}

try {
  await page.waitForSelector('nav')
  if (light) await inv('settings:update', 'theme', 'light')
  await page.reload()
  await page.waitForSelector('nav')
  await sleep(900)
  if (part !== '2')
    for (let i = 1; i <= 4; i++) {
      await shot(page, `00-selamat-datang-${i}`)
      if (i < 4) await page.getByTestId('onboarding-next').click()
      await sleep(350)
    }
  await inv('ui:set', { onboarded: true, name: 'Raka' })
  await page.reload()
  await page.waitForSelector('nav')
  await sleep(900)
  if (part !== '2') await shot(page, '01-dashboard-kosong')

  // Isi contoh, tutup, tambahkan riwayat ±10 minggu, lalu buka lagi: semua layar terlihat seperti setelah dipakai.
  await isiContoh(page)
  await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
  await sleep(900)
  isiRiwayat(appdata.dir)
  ;({ app, page } = await launch(appdata.env))
  watch(page, 'utama')
  await ukuran()
  await page.waitForSelector('nav')
  await sleep(900)
  if (part !== '2' && (await page.getByTestId('celebrate').count())) await shot(page, '02-perayaan')
  await page.reload()
  await page.waitForSelector('nav')
  await sleep(800)

  if (part !== '2') {
    await go('dashboard')
    await shot(page, '03-dashboard')
    await gulir(99999)
    await shot(page, '03-dashboard-bawah')
    await gulir(0)
    await page.getByTestId('edit-widgets').click()
    await shot(page, '03-dashboard-atur-widget')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+k')
    await page.getByTestId('palette').waitFor()
    await sleep(250)
    await shot(page, '04-cari-cepat')
    await page.keyboard.press('Escape')
    for (const [no, id] of [['05', 'tasks'], ['06', 'library'], ['07', 'kilat'], ['08', 'review'], ['09', 'evaluate'], ['10', 'notes'], ['11', 'timer'], ['12', 'progress'], ['13', 'history'], ['14', 'settings']]) {
      if (!(await go(id))) continue
      await shot(page, `${no}-${id}`)
      if (['progress', 'settings'].includes(id)) {
        await gulir(700)
        await shot(page, `${no}-${id}-tengah`)
        await gulir(99999)
        await shot(page, `${no}-${id}-bawah`)
      }
      if (id === 'review') {
        await page.keyboard.press('Space')
        await shot(page, `${no}-${id}-dibalik`)
      }
      if (id === 'evaluate') {
        await page.getByRole('radiogroup', { name: tx('Bagian') }).getByRole('radio').nth(1).click()
        await shot(page, `${no}-${id}-skor`)
      }
      if (id === 'progress') {
        await gulir(0)
        await page.getByTestId('open-recap').click()
        await sleep(300)
        await shot(page, `${no}-${id}-kilas-1`)
        for (let i = 2; i <= 4; i++) {
          await page.keyboard.press('ArrowRight')
          await sleep(300)
          await shot(page, `${no}-${id}-kilas-${i}`)
        }
        await page.keyboard.press('Escape')
      }
    }
  }

  if (part !== '1') {
  const profile = PROFILE
  // Rencana → konfirmasi 1 → konfirmasi 2 (berhenti sebelum hitung mundur; tidak mengunci)
  await go('dashboard')
  await page.getByTestId('topbar-plan').click()
  await sleep(500)
  await shot(page, '20-rencana')
  const presets = page.getByRole('radiogroup').first().getByRole('radio')
  for (let i = 1; i < Math.min(4, await presets.count()); i++) {
    await presets.nth(i).click()
    await sleep(250)
    await shot(page, `20-rencana-preset-${i + 1}`)
  }
  await presets.nth(0).click()
  await page.getByTestId('plan-next').click()
  await sleep(600)
  await shot(page, '21-konfirmasi-1')
  await page.getByRole('button', { name: tx('Sudah benar') }).click()
  await sleep(600)
  await shot(page, '22-konfirmasi-2')
  const typed = (await page.getByLabel(tx('Kalimat yang harus diketik')).innerText()).replace(/[“”]/g, '')
  await page.getByTestId('commitment-input').pressSequentially(typed.slice(0, 20))
  await shot(page, '22-konfirmasi-2-diketik')
  const planned = await inv('session:get')
  await page.getByRole('button', { name: tx('Ubah rencana') }).click()
  await sleep(300)

  // Overlay sesi: keadaan palsu, hanya untuk tampilan
  const plan = planned.plan
  const minute = 60_000
  const idx = Math.max(0, plan.blocks.findIndex((b) => b.kind === 'break'))
  const base = { ...planned, sessionId: 1, locked: true, minuteMs: minute, totalMs: plan.blocks.reduce((a, b) => a + b.minutes, 0) * minute, isDev: false }
  const study = { ...base, state: 'studying', elapsedMs: 10 * minute, blockIndex: 0, blockRemainingMs: (plan.blocks[0].minutes - 10) * minute, currentBlock: plan.blocks[0], nextBlock: plan.blocks[1] ?? null }
  const rest = { ...base, state: 'break', elapsedMs: (plan.blocks[0].minutes + 2) * minute, blockIndex: idx, blockRemainingMs: (plan.blocks[idx].minutes - 2) * minute, currentBlock: plan.blocks[idx], nextBlock: plan.blocks[idx + 1] ?? null }
  await go('dashboard')
  await send('main', 'session:state', study)
  await sleep(400)
  await shot(page, '23-sesi-berjalan')
  await send('main', 'session:state', rest)
  await sleep(400)
  await shot(page, '24-istirahat')
  await send('main', 'session:state', { ...base, state: 'ended', elapsedMs: base.totalMs, blockIndex: plan.blocks.length - 1, blockRemainingMs: 0, currentBlock: null, nextBlock: null })
  await sleep(400)
  await shot(page, '25-waktu-habis')
  await send('main', 'session:state', study)

  // Darurat: empat tahap dengan status tiruan
  const em = { paragraph: null, paragraphIndex: null, prompt: null, essayElapsedMs: 0, essayMinMs: 40 * minute, countdownRemainingMs: 15 * minute, countdownTotalMs: 15 * minute, reasonMinWords: 100, essayMinWords: 250, message: null, attempts: 1, mode: 'sangat', stages: [1, 2, 3, 4] }
  await app.evaluate(({ ipcMain }, em) => {
    globalThis.__em = { ...em, stage: 1 }
    for (const c of ['em:status', 'em:word', 'em:cancel']) ipcMain.removeHandler(c)
    ipcMain.handle('em:status', () => globalThis.__em)
    ipcMain.handle('em:word', () => ({ ok: true }))
    ipcMain.handle('em:cancel', () => null)
  }, em)
  const word = BAHASA === 'en' ? 'EMERGENCY' : profile.emergency.word
  for (const stage of [1, 2, 3, 4]) {
    await app.evaluate((_e, [em, stage, contoh]) => {
      globalThis.__em = { ...em, stage, ...contoh, paragraphIndex: 0 }
    }, [em, stage, BAHASA === 'en' ? { paragraph: 'A sample paragraph that has to be retyped exactly.', prompt: 'A sample essay question.' } : { paragraph: 'Contoh paragraf yang harus diketik ulang persis.', prompt: 'Contoh soal esai.' }])
    await send('main', 'em:armed', { windowMs: 5000 })
    await sleep(150)
    await page.keyboard.type(word)
    await sleep(500)
    await shot(page, `26-darurat-tahap-${stage}`)
    await page.getByRole('button', { name: tx('Batalkan (ulang dari tahap 1)') }).click()
    await sleep(200)
  }
  // Dua mode keluar lainnya: tombol Keluar + hitung mundur singkat, dan alasan lebih pendek
  for (const [mode, stages, stage, wait] of [['santai', [4], 4, 1], ['ketat', [1, 4], 1, 5]]) {
    await send('main', 'session:state', { ...study, exitMode: mode })
    await sleep(300)
    await shot(page, `27-keluar-${mode}-sesi`)
    await app.evaluate((_e, x) => void (globalThis.__em = x), { ...em, mode, stages, stage, reasonMinWords: 50, countdownRemainingMs: wait * minute, countdownTotalMs: wait * minute })
    await send('main', 'em:armed', { windowMs: 5000 })
    await sleep(150)
    await page.keyboard.type(word)
    await sleep(500)
    await shot(page, `27-keluar-${mode}-layar`)
    await page.getByRole('dialog').getByRole('button').first().click()
    await sleep(200)
  }
  await send('main', 'session:state', { ...planned, state: 'idle', plan: null, locked: false })

  // Shell (dock, latar, Alt+Tab, pill) di jendela biasa
  const open = async (view, w, h) => {
    const p = app.waitForEvent('window')
    await app.evaluate(({ BrowserWindow, app }, { view, w, h }) => {
      const win = new BrowserWindow({ width: w, height: h, useContentSize: true, show: true, frame: false, backgroundColor: '#0b0b11', webPreferences: { preload: app.getAppPath() + '\\preload\\index.cjs', contextIsolation: true, sandbox: true } })
      win.loadURL(`fortress://app/index.html?view=${view}`)
    }, { view, w, h })
    const pg = await p
    watch(pg, view)
    await pg.waitForLoadState('domcontentloaded')
    await sleep(900)
    await send(view, 'session:state', study)
    await sleep(300)
    return pg
  }
  const bd = await open('backdrop', 1400, 800)
  await shot(bd, '30-latar')
  // Dock setinggi taskbar; saat menunya dibuka, jendelanya ditinggikan (di app sungguhan dilakukan proses utama).
  const dock = await open('dock', 1400, 56)
  const tinggiDock = (h) => app.evaluate(({ BrowserWindow }, h) => BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('view=dock'))?.setContentSize(1400, h), h)
  await shot(dock, '31-dock')
  await tinggiDock(620)
  await dock.getByTitle(tx('Tata letak jendela')).click().catch((e) => errors.push(`dock tata letak: ${e.message}`))
  await sleep(400)
  await shot(dock, '31-dock-tata-letak')
  await dock.keyboard.press('Escape')
  await dock.getByTitle(tx('Semua app')).click().catch((e) => errors.push(`dock app: ${e.message}`))
  await sleep(500)
  await shot(dock, '31-dock-semua-app')
  const sw = await open('switcher', 1000, 260)
  await send('switcher', 'switcher:state', { index: 1, items: [['1', 'fortress', 'main'], ['2', 'word', 'app'], ['3', 'browser', 'browser']].map(([hwnd, appId, kind]) => ({ hwnd, title: `${hwnd}.docx`, name: appId, appId, kind, icon: null, min: false, active: hwnd === '1' })) })
  await sleep(400)
  await shot(sw, '32-alt-tab')
  const pill = await open('breakpill', 600, 132)
  await send('breakpill', 'session:state', rest)
  await sleep(400)
  await shot(pill, '33-pill-istirahat')
  const ukuranPill = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('view=breakpill'))?.setContentSize(w, h), [w, h])
  for (const [nama, w, h] of [['ringkas', 216, 52], ['sembunyi', 72, 20]]) {
    await page.evaluate((v) => window.fortress.invoke('ui:set', { breakPill: v }), nama)
    await ukuranPill(w, h)
    await sleep(400)
    await shot(pill, `33-pill-${nama}`)
  }
  await page.evaluate(() => window.fortress.invoke('ui:set', { breakPill: 'penuh' }))

  // Browser internal: halaman awal (tanpa membuka situs apa pun)
  if (await page.locator('nav [data-route="browser"]').count()) {
    const p = app.waitForEvent('window', { predicate: (w) => /view=browser/.test(w.url()), timeout: 8000 }).catch(() => null)
    await page.locator('nav [data-route="browser"]').click()
    const web = (await p) ?? app.windows().find((w) => /view=browser/.test(w.url()))
    if (!web) errors.push('jendela browser tidak terbuka')
    else {
      watch(web, 'browser')
      await sleep(1500)
      await web.setViewportSize({ width: 1264, height: 820 }).catch(() => {})
      await shot(web, '34-browser')
      await web.locator('summary').first().click().catch(() => {})
      await web.evaluate(() => document.querySelector('details')?.scrollIntoView())
      await sleep(300)
      await shot(web, '34-browser-domain')
    }
  }

  // Kustomisasi
  {
    await go('settings')
    await page.getByTestId('open-customize').click()
    await sleep(500)
    await shot(page, '40-kustomisasi')
    for (const t of ['umum', 'subjek', 'fitur', 'sesi', 'nilai', 'kartu', 'browser', 'lanjutan']) {
      await page.getByTestId(`ctab-${t}`).click()
      await sleep(300)
      await shot(page, `40-kustomisasi-${t}`)
    }
  }
  }
} catch (e) {
  errors.push(`BERHENTI: ${e.message.split('\n').slice(0, 6).join(' | ')}`)
  await page.screenshot({ path: join(out, '99-berhenti.png') }).catch(() => {})
}
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
await appdata.hapus()
console.log(`${n} potret di ${out}`)
if (errors.length) {
  console.log(`MASALAH (${errors.length}):`)
  for (const e of [...new Set(errors)]) console.log(` - ${e}`)
  process.exitCode = 1
}
