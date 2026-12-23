// M6 (DEV): sesi terkunci → Ctrl+Alt+Shift+F12 + "DARURAT" → tahap 1 (alasan ≥100 kata) →
// tahap 2 (ketik ulang; satu salah ketik = paragraf baru) → tahap 3 (esai ≥250 kata, ≥30 dtk di dev) →
// tahap 4 (hitung mundur 10 dtk di dev) → keluar darurat → penalti, streak 0, riwayat.
import { connect, ourProcesses, say, sendKeys, shot, sleep, snap, spawnApp, startSession, systemState, waitFor, writeJson } from './lock-lib.mjs'

const r = { startedAt: new Date().toISOString(), before: systemState() }
spawnApp('m6')
const { browser, page } = await connect()
await sleep(1500)
r.requiredBefore = (await snap(page)).requiredMinMinutes
await startSession(page)
await sleep(2000)

// Pemicu tersembunyi
sendKeys('ctrl+alt+shift+f12')
await sleep(400)
await page.keyboard.type('DARURAT', { delay: 40 })
await page.getByTestId('em-reason').waitFor({ timeout: 10000 })
await shot(page, '40-darurat-tahap1')

const reason = Array.from({ length: 11 }, (_, i) => `Alasan bagian ${i + 1}: ini adalah uji otomatis mode dev untuk memastikan alur keluar darurat berjalan benar.`).join(' ')
await page.getByTestId('em-reason').fill(reason)
await page.getByRole('button', { name: 'Lanjut ke tahap 2' }).click()
await page.getByTestId('em-target').waitFor({ timeout: 10000 })
await shot(page, '41-darurat-tahap2')

// Salah ketik sengaja → paragraf baru dari awal
let target = await page.getByTestId('em-target').innerText()
await page.getByTestId('em-typing').pressSequentially(target.slice(0, 12) + '#', { delay: 0 })
await sleep(800)
const target2 = await page.getByTestId('em-target').innerText()
r.typoGivesNewParagraph = target2 !== target || (await page.getByTestId('em-typing').inputValue()) === ''
say(`salah ketik → paragraf baru: ${r.typoGivesNewParagraph}`)
await shot(page, '42-darurat-salah-ketik')
target = target2
await page.getByTestId('em-typing').pressSequentially(target, { delay: 0 })
await page.getByTestId('em-essay').waitFor({ timeout: 15000 })
await shot(page, '43-darurat-tahap3')

const stamp = Date.now()
const para = (n, topic) => `Paragraph ${n} (${stamp}) discusses ${topic}. ` + Array.from({ length: 9 }, (_, i) => `Sentence ${i + 1} develops the argument with a clear example, a reason, and a consequence for society.`).join(' ')
const essay = [para(1, 'the introduction and thesis'), para(2, 'the first body argument'), para(3, 'the second body argument and the conclusion')].join('\n\n')
await page.getByTestId('em-essay').fill(essay)
say('esai diisi, menunggu minimum waktu editor (30 dtk di dev)…')
await page.getByRole('button', { name: 'Kirim esai' }).waitFor({ state: 'visible' })
for (let i = 0; i < 60 && !(await page.getByRole('button', { name: 'Kirim esai' }).isEnabled()); i++) await sleep(1000)
await page.getByRole('button', { name: 'Kirim esai' }).click()
await page.getByTestId('em-countdown').waitFor({ timeout: 10000 })
await sleep(1500)
await shot(page, '44-darurat-tahap4-hitung-mundur')
r.reachedStage4 = true
for (let i = 0; i < 30 && !(await page.getByTestId('em-finish').isEnabled()); i++) await sleep(1000)
await shot(page, '45-darurat-tahap4-selesai')
await page.getByTestId('em-finish').click()
await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci')
await sleep(2500)
const s2 = await snap(page)
r.requiredAfter = s2.requiredMinMinutes
r.dashboard = await page.evaluate(() => window.fortress.invoke('stats:dashboard'))
r.history = await page.evaluate(() => window.fortress.invoke('history:list'))
await shot(page, '46-setelah-darurat-dashboard')
await page.keyboard.press('Control+6')
await sleep(1200)
await shot(page, '47-riwayat-pelanggaran')
r.after = systemState()
r.identical = JSON.stringify(r.before) === JSON.stringify(r.after)
say(`minimum sebelum=${r.requiredBefore} sesudah=${r.requiredAfter} streak=${r.dashboard?.streak} sistem sama=${r.identical}`)
writeJson('m6-report.json', r)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
say(`proses tersisa: ${JSON.stringify(ourProcesses())}`)
