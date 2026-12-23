// v14: dock sebagai appbar — Windows mencadangkan 56 px bawah layar (app yang di-maximize berhenti di atasnya),
// lalu cadangan dilepas lagi: (a) lewat appbarOff, (b) otomatis saat helper berhenti (app mati). Tanpa mengunci.
import { spawn } from 'node:child_process'
import { join } from 'node:path'
import { launch, ROOT, sleep, PROFILE } from './lib.mjs'
const { app, page } = await launch()
await sleep(2000)
const info = () =>
  app.evaluate(({ screen, BrowserWindow }) => {
    const d = screen.getPrimaryDisplay()
    const main = BrowserWindow.getAllWindows().find((w) => w.webContents.getURL().includes('view=main'))
    const b = main.getBounds()
    return { work: d.workArea, bounds: d.bounds, mainMax: main.isMaximized(), mainBottom: b.y + b.height }
  })
// Jendela uji pengganti dock (56 px di bawah layar).
const { hwnd, phys } = await app.evaluate(({ BrowserWindow, screen }) => {
  const d = screen.getPrimaryDisplay()
  const bar = { x: d.bounds.x, y: d.bounds.y + d.bounds.height - 56, width: d.bounds.width, height: 56 }
  const w = new BrowserWindow({ ...bar, frame: false, show: true, focusable: false, backgroundColor: '#0b1020', skipTaskbar: true })
  w.setAlwaysOnTop(true, 'pop-up-menu')
  globalThis.__bar = w
  const h = w.getNativeWindowHandle()
  return { hwnd: (h.length >= 8 ? h.readBigUInt64LE(0) : BigInt(h.readUInt32LE(0))).toString(), phys: screen.dipToScreenRect(null, bar) }
})
function startHelper() {
  const p = spawn(join(ROOT, 'resources', 'bin', `${PROFILE.app.slug}-helper.exe`), ['agent', '--parent', String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'inherit'] })
  let buf = ''
  const waiters = new Map()
  p.stdout.on('data', (d) => {
    buf += d
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      try {
        const j = JSON.parse(line)
        if (j.id && waiters.has(j.id)) waiters.get(j.id)(j)
      } catch {}
    }
  })
  let id = 0
  const req = (cmd, arg = '') => new Promise((r) => { const n = ++id; waiters.set(n, r); p.stdin.write(`${n} ${cmd} ${arg}\n`) })
  return { p, req }
}
const before = await info()
console.log('[sebelum]', JSON.stringify(before))
let h = startHelper()
await sleep(800)
const r1 = await h.req('appbar', `${hwnd} ${phys.x} ${phys.y} ${phys.x + phys.width} ${phys.y + phys.height}`)
await sleep(1500)
const during = await info()
console.log('[appbar aktif]', JSON.stringify(r1), JSON.stringify(during))
await h.req('appbarOff', hwnd)
await sleep(1500)
const after = await info()
console.log('[appbarOff]', JSON.stringify(after))
// Helper berhenti (app mati) → cadangan dilepas otomatis.
await h.req('appbar', `${hwnd} ${phys.x} ${phys.y} ${phys.x + phys.width} ${phys.y + phys.height}`)
await sleep(1200)
const during2 = await info()
h.p.stdin.end()
await sleep(2500)
const after2 = await info()
console.log('[helper berhenti]', JSON.stringify({ during: during2.work, after: after2.work }))
const wb = (x) => x.work.y + x.work.height
const ok =
  wb(during) === before.bounds.y + before.bounds.height - 56 &&
  wb(after) === wb(before) &&
  wb(during2) === wb(during) &&
  wb(after2) === wb(before) &&
  // Jendela maximize Windows melebar ±8 px (bingkai tak terlihat) di luar area kerja: itu normal.
  (!before.mainMax || during.mainBottom <= wb(during) + 12)
console.log(`\n[ringkasan] appbar: ${ok ? 'OK' : 'GAGAL'} | area kerja bawah: sebelum=${wb(before)} aktif=${wb(during)} (jendela maximize berhenti di ${during.mainBottom}) sesudah=${wb(after)} | helper berhenti → ${wb(after2)}`)
await app.evaluate(({ app }) => app.exit(0))
