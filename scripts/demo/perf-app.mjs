// Ukur aplikasi (DEV, tanpa kunci): waktu buka, CPU & memori saat diam, waktu pindah layar,
// error konsol di semua layar, dan isi bundle. Pemakaian: node scripts/demo/perf-app.mjs <label>
import { buka, isiContoh, launch, sleep, ROOT, tempAppData } from './lib.mjs'
import { readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
const label = process.argv[2] ?? 'run'
const say = (...a) => console.log(`[perf-app] ${label}`, ...a)
const kb = (d) => readdirSync(d, { recursive: true }).map((f) => join(d, String(f))).filter((f) => statSync(f).isFile()).reduce((s, f) => s + statSync(f).size, 0) / 1024
say(`bundle KB: main ${kb(join(ROOT, 'out-dev/main')).toFixed(0)} · preload ${kb(join(ROOT, 'out-dev/preload')).toFixed(0)} · renderer ${kb(join(ROOT, 'out-dev/renderer')).toFixed(0)}`)

const t0 = Date.now()
const appdata = tempAppData()
const { app, page } = await launch({ ...appdata.env, FORTRESS_LOG_STDOUT: '' })
const errors = []
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push(`${m.type()}: ${m.text().slice(0, 160)}`) })
page.on('pageerror', (e) => errors.push(`pageerror: ${String(e).slice(0, 160)}`))
await page.waitForSelector('nav', { timeout: 30000 })
const tUi = Date.now() - t0
const paint = await page.evaluate(() => Math.round(performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? -1))
say(`buka: UI siap ${tUi} ms setelah peluncuran · first paint renderer ${paint} ms`)

await isiContoh(page)
await sleep(4000)
await app.evaluate(({ app }) => app.getAppMetrics())
await sleep(10000)
const m = await app.evaluate(({ app }) => app.getAppMetrics().map((p) => ({ type: p.type, cpu: p.cpu.percentCPUUsage, mem: Math.round(p.memory.workingSetSize / 1024) })))
const cpu = m.reduce((s, p) => s + p.cpu, 0)
const mem = m.reduce((s, p) => s + p.mem, 0)
say(`diam 10 dtk: CPU total ${cpu.toFixed(2)}% · memori ${mem} MB · ${m.map((p) => `${p.type}:${p.cpu.toFixed(1)}%/${p.mem}MB`).join(' ')}`)

const screens = ['tasks', 'library', 'kilat', 'review', 'evaluate', 'notes', 'timer', 'progress', 'history', 'settings', 'dashboard']
const times = []
for (const s of screens) {
  const t = Date.now()
  await buka(page, s, 0)
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
  await sleep(150)
  const lt = await page.evaluate(() => document.querySelector('main')?.innerText.length ?? document.body.innerText.length)
  times.push(`${s}:${Date.now() - t - 150}ms(${lt}ch)`)
  await sleep(600)
}
say(`pindah layar: ${times.join(' ')}`)
const heap = await page.evaluate(() => Math.round((performance.memory?.usedJSHeapSize ?? 0) / 1e6))
say(`heap renderer: ${heap} MB · error/peringatan konsol: ${errors.length}`)
for (const e of [...new Set(errors)].slice(0, 15)) say('  ', e)
await app.evaluate(({ app }) => app.exit(0)).catch(() => {})
await appdata.hapus()
