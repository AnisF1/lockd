// M7 (DEV): sesi 2 menit terkunci dengan shell baru — dock & latar, app Notepad + File Explorer di dalam sesi,
// tata letak berdampingan, Win+←, Alt+Tab, Control Panel ditutup, istirahat = komputer bebas,
// tunda istirahat, habis istirahat terkunci lagi, keluar → kondisi sistem kembali persis.
import { execFileSync, spawn } from 'node:child_process'
import { join } from 'node:path'
import { connect, HELPER, ourProcesses, say, sendKeys, shot, SHOTS, sleep, snap, spawnApp, startSession, systemState, todayLog, waitFor, writeJson } from './lock-lib.mjs'

const report = { startedAt: new Date().toISOString(), checks: {} }
const ok = (k, v, extra) => { report.checks[k] = extra === undefined ? v : { ok: v, ...extra }; say(`${v ? 'LOLOS' : 'GAGAL'} ${k}${extra ? ' ' + JSON.stringify(extra) : ''}`) }

function desktop(name) {
  const file = join(SHOTS, `${name}.png`)
  const ps = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type -Namespace D -Name P -MemberDefinition '[DllImport("user32.dll")] public static extern bool SetProcessDPIAware();'
[void][D.P]::SetProcessDPIAware()
$b=[System.Windows.Forms.Screen]::PrimaryScreen.Bounds; $bmp=New-Object System.Drawing.Bitmap $b.Width,$b.Height
$g=[System.Drawing.Graphics]::FromImage($bmp); $g.CopyFromScreen($b.Location,[System.Drawing.Point]::Empty,$b.Size)
$bmp.Save('${file.replace(/'/g, "''")}',[System.Drawing.Imaging.ImageFormat]::Png)`
  execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { windowsHide: true })
  say(`screenshot layar penuh ${name}.png`)
}
const helperJson = (...args) => JSON.parse(execFileSync(HELPER, args, { encoding: 'utf8', windowsHide: true }))
const shellGet = (page) => page.evaluate(() => window.fortress.invoke('shell:get'))
const fg = () => execFileSync('powershell.exe', ['-NoProfile', '-Command', `Add-Type -Namespace F -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow();'; [string][F.W]::GetForegroundWindow()`], { encoding: 'utf8', windowsHide: true }).trim()

report.before = systemState()
say(`kondisi awal: ${JSON.stringify(report.before)}`)
const notepadBefore = new Set(helperJson('windows').filter((w) => /calculator/i.test(w.exe) || /Kalkulator|Calculator/.test(w.title)).map((w) => w.hwnd))
const explorerBefore = new Set(helperJson('windows').filter((w) => w.exe.toLowerCase() === 'explorer.exe' && w.cls === 'CabinetWClass').map((w) => w.hwnd))

const child = spawnApp('m7')
const { browser, page } = await connect()
await sleep(1500)
const s0 = await startSession(page)
say(`TERKUNCI: state=${s0.state} total=${s0.totalMs / 1000}s`)
await sleep(3000)
const during = systemState()
ok('taskbar Windows disembunyikan saat terkunci', during.taskbarVisible === false, { taskbarVisible: during.taskbarVisible })
desktop('70-terkunci-dock-dan-latar')

// 1. buka Notepad dari dalam sesi
await page.evaluate(() => window.fortress.invoke('shell:launch', 'calculator'))
let st
for (let i = 0; i < 16; i++) {
  await sleep(500)
  st = await shellGet(page)
  if (st.windows.some((w) => w.appId === 'calculator')) break
}
const np = st.windows.find((w) => w.appId === 'calculator' && !notepadBefore.has(w.hwnd))
ok('Kalkulator (app UWP) terbuka dan muncul di dock', !!np, { windows: st.windows.map((w) => `${w.appId}:${w.title}`) })
await sleep(1000)
desktop('71-app-di-dalam-sesi')

// 2. tata letak dua kolom: Lockd kiri, Notepad kanan
const main = st.windows.find((w) => w.kind === 'main')
if (np && main) {
  await page.evaluate(([a, b]) => Promise.all([window.fortress.invoke('shell:snap', 'half', 0, a), window.fortress.invoke('shell:snap', 'half', 1, b)]), [main.hwnd, np.hwnd])
  await sleep(1200)
  const ws = helperJson('windows')
  const m = ws.find((w) => w.hwnd === main.hwnd), n = ws.find((w) => w.hwnd === np.hwnd)
  ok('tata letak dua kolom (berdampingan)', !!(m && n && m.x < n.x && Math.abs(m.x + m.w - n.x) < 40 && Math.abs(m.y - n.y) < 20 && m.w < 1100), { main: m && [m.x, m.y, m.w, m.h], notepad: n && [n.x, n.y, n.w, n.h] })
  desktop('72-berdampingan')

  // 3. Win+← pada Notepad
  await page.evaluate((h) => window.fortress.invoke('shell:activate', h), np.hwnd)
  await sleep(600)
  sendKeys('win+left')
  await sleep(1200)
  const n2 = helperJson('windows').find((w) => w.hwnd === np.hwnd)
  ok('Win+← menata Kalkulator ke kiri', !!(n2 && n2.x < 50), { notepad: n2 && [n2.x, n2.y, n2.w, n2.h] })

  // 4. Alt+Tab berpindah jendela (dibuktikan lewat log app + jendela depan)
  const f1 = fg()
  const logBefore = (todayLog().match(/Alt\+Tab → /g) || []).length
  sendKeys('alt+tab')
  await sleep(1500)
  const f2 = fg()
  const switched = (todayLog().match(/Alt\+Tab → .*/g) || []).slice(logBefore)
  ok('Alt+Tab berpindah ke jendela lain', switched.length > 0 && f1 !== f2, { sebelum: f1, sesudah: f2, log: switched })
  const lockedStill = (await snap(page)).locked
  ok('masih terkunci setelah Alt+Tab', lockedStill)
}

// 5. File Explorer boleh; Control Panel ditutup
const ex = spawn('explorer.exe', ['shell:::{26EE0668-A00A-44D7-9371-BEB064C98683}'], { detached: true, stdio: 'ignore' })
ex.unref()
await sleep(6000)
const exps = helperJson('explorers')
ok('Control Panel lewat File Explorer ditutup otomatis', !exps.some((e) => /26EE0668/i.test(e.path + e.url)), { explorers: exps.map((e) => e.path || e.url) })
await page.evaluate(() => window.fortress.invoke('shell:launch', 'explorer'))
await sleep(3500)
st = await shellGet(page)
const exw = st.windows.find((w) => w.appId === 'explorer' && !explorerBefore.has(w.hwnd))
ok('File Explorer terbuka di dalam sesi', !!exw, { windows: st.windows.map((w) => `${w.appId}:${w.title}`) })
desktop('73-file-explorer')

// 6. istirahat = komputer bebas
await waitFor(page, (s) => s.state === 'break', 90000, 'istirahat')
await sleep(1200)
const br = systemState()
ok('istirahat: taskbar Windows tampil lagi', br.taskbarVisible === true, { taskbarVisible: br.taskbarVisible })
desktop('74-istirahat-komputer-bebas')

// 7. tunda istirahat 15 menit (15 dtk di dev; baru istirahat < 3 menit = istirahat nanti utuh, selebihnya tinggal sisanya) → langsung terkunci lagi
const pp = await page.evaluate(() => window.fortress.invoke('session:postpone', 15))
await sleep(2500)
const pr = systemState()
ok('tunda istirahat → kembali belajar & terkunci', pp.state === 'studying' && pr.taskbarVisible === false, { state: pp.state, taskbarVisible: pr.taskbarVisible })
desktop('75-setelah-tunda')

// 8. istirahat datang lagi, lalu habis → dipaksa kembali & terkunci
await waitFor(page, (s) => s.state === 'break', 30000, 'istirahat (setelah ditunda)')
await sleep(1500)
ok('istirahat datang setelah ditunda', systemState().taskbarVisible === true)
await waitFor(page, (s) => s.state === 'studying', 20000, 'istirahat habis')
await sleep(2500)
const back = systemState()
const fgAfter = execFileSync(HELPER, ['windows'], { encoding: 'utf8', windowsHide: true })
ok('istirahat habis → terkunci lagi otomatis', back.taskbarVisible === false && (await snap(page)).locked, { taskbarVisible: back.taskbarVisible })
desktop('76-terkunci-lagi')

// bersihkan jendela yang dibuka demo ini saja
st = await shellGet(page)
for (const w of st.windows) if ((w.appId === 'calculator' && !notepadBefore.has(w.hwnd)) || (w.appId === 'explorer' && !explorerBefore.has(w.hwnd))) await page.evaluate((h) => window.fortress.invoke('shell:winop', 'close', h), w.hwnd).catch(() => {})

await waitFor(page, (s) => s.state === 'ended', 90000, 'waktu habis')
await sleep(1000)
await page.getByTestId('exit-now').click()
await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci')
await sleep(3000)
report.after = systemState()
ok('kondisi sistem kembali PERSIS seperti awal', JSON.stringify(report.before) === JSON.stringify(report.after), { before: report.before, after: report.after })
report.logExcerpt = todayLog().split(/\r?\n/).filter((l) => /shell|istirahat|break|tunda|postpone|Explorer|Control|jendela tidak diizinkan|engage|release|restore/i.test(l)).slice(-60)
writeJson('m7-shell.json', report)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
if (child.exitCode === null) { say('app masih hidup → dihentikan (pid yang dijalankan demo ini)'); child.kill() }
say('selesai')
process.exit(0)
