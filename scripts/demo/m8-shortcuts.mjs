// M8 (DEV, mengunci layar ±2,5 menit): Pengaturan Windows, Snipping Tool (Win+Shift+S, PrintScreen),
// Xbox Game Bar (Win+G), Win+I/A/V di dalam sesi; Win+R & Win+S tetap diblokir; lalu keluar & bandingkan sistem.
import { execFileSync } from 'node:child_process'
import { connect, HELPER, say, sendKeys, sleep, snap, spawnApp, startSession, systemState, todayLog, waitFor, writeJson } from './lock-lib.mjs'

const report = { startedAt: new Date().toISOString(), checks: {}, steps: [] }
const ok = (k, v, extra) => { report.checks[k] = { ok: v, ...(extra ?? {}) }; say(`${v ? 'LOLOS' : 'GAGAL'} ${k}${extra ? ' ' + JSON.stringify(extra) : ''}`) }
const wins = () => JSON.parse(execFileSync(HELPER, ['windows'], { encoding: 'utf8', windowsHide: true }))
// Proses jendela yang benar-benar aktif (overlay Snipping/Game Bar tidak ada di daftar jendela biasa).
const fginfo = () => {
  const ps = `Add-Type -Namespace G -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint p); [DllImport("user32.dll", CharSet=CharSet.Unicode)] public static extern int GetWindowText(System.IntPtr h, System.Text.StringBuilder s, int n);'
$h=[G.W]::GetForegroundWindow(); $p=0; [void][G.W]::GetWindowThreadProcessId($h,[ref]$p); $sb=New-Object System.Text.StringBuilder 256; [void][G.W]::GetWindowText($h,$sb,256); "$((Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName).exe|$($sb.ToString())"`
  const [exe, title] = execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim().split('|')
  return { exe, title }
}
const logSince = (mark) => todayLog().slice(mark)
const sh = (page, ...a) => page.evaluate((a) => window.fortress.invoke(...a), a)

report.before = systemState()
const before = new Set(wins().map((w) => w.hwnd))
const child = spawnApp('m8')
const { browser, page } = await connect()
await sleep(1500)
await startSession(page)
say('TERKUNCI')
await sleep(3000)

async function tryCombo(label, combo, expectExe, { esc = true, wait = 2500 } = {}) {
  const mark = todayLog().length
  sendKeys(combo)
  await sleep(wait)
  const fresh = wins().filter((w) => !before.has(w.hwnd))
  const log = logSince(mark).split(/\r?\n/).filter((l) => /hook|tidak diizinkan|Alt\+Tab/.test(l)).map((l) => l.slice(24, 160))
  const top = fginfo()
  report.steps.push({ label: label + ' (aktif)', top: `${top.exe}:${top.title}` })
  const seen = expectExe ? fresh.some((w) => expectExe.test(w.exe)) || expectExe.test(top?.exe ?? '') : null
  report.steps.push({ label, combo, top: top && `${top.exe}:${top.title}`, fresh: fresh.map((w) => `${w.exe}:${w.title}`), log })
  if (esc) { sendKeys('esc'); await sleep(800) }
  return { seen, log, top }
}

// 1. Pengaturan Windows dari dock/katalog
let mark = todayLog().length
await sh(page, 'shell:launch', 'settings')
await sleep(4000)
let st = await sh(page, 'shell:get')
const setWin = st.windows.find((w) => w.appId === 'settings')
ok('Pengaturan Windows terbuka di dalam sesi & tampil di dock', !!setWin && !/SystemSettings.*tidak diizinkan/i.test(logSince(mark)), { windows: st.windows.map((w) => `${w.appId}:${w.title}`) })
if (setWin) await sh(page, 'shell:winop', 'close', setWin.hwnd)
await sleep(1000)

// 2. Win+Shift+S → overlay Snipping Tool
let r = await tryCombo('Win+Shift+S', 'win+shift+s', /snippingtool|screenclippinghost/i)
ok('Win+Shift+S membuka Snipping Tool', r.seen && r.log.some((l) => l.includes('Win+Shift+S')), { top: r.top?.exe, log: r.log })

// 3. PrintScreen → Snipping Tool (Windows 11) / clipboard
r = await tryCombo('PrintScreen', 'prtsc', /snippingtool|screenclippinghost/i)
ok('PrintScreen tidak diblokir', !r.log.some((l) => /diblokir.*PrintScreen/.test(l)), { top: r.top?.exe, log: r.log })

// 4. Win+G → Xbox Game Bar
r = await tryCombo('Win+G', 'win+g', /gamebar/i, { wait: 4000 })
ok('Win+G membuka Xbox Game Bar', r.seen && r.log.some((l) => l.includes('Win+G')), { top: r.top?.exe, log: r.log })

// 5. Win+I → Pengaturan
r = await tryCombo('Win+I', 'win+i', /systemsettings|applicationframehost/i, { esc: false, wait: 4000 })
ok('Win+I membuka Pengaturan', r.log.some((l) => l.includes('Win+I')) && !r.log.some((l) => /SystemSettings.*tidak diizinkan/i.test(l)), { top: r.top?.exe, log: r.log })
st = await sh(page, 'shell:get')
for (const w of st.windows.filter((w) => w.appId === 'settings')) await sh(page, 'shell:winop', 'close', w.hwnd)
await sleep(800)

// 6. Win+A (pengaturan cepat) dan Win+V (clipboard) — dicatat apa yang muncul & apakah penjaga fokus menariknya
r = await tryCombo('Win+A', 'win+a', null, { wait: 2500 })
report.checks['Win+A (info)'] = { top: r.top?.exe, log: r.log }
r = await tryCombo('Win+V', 'win+v', null, { wait: 2500 })
report.checks['Win+V (info)'] = { top: r.top?.exe, log: r.log }

// 7. Win+R dan Win+S tetap diblokir
for (const c of ['win+r', 'win+s']) {
  r = await tryCombo(c, c, /^$/, { wait: 2000 })
  const fresh = wins().filter((w) => !before.has(w.hwnd)).map((w) => `${w.exe}:${w.title}`)
  ok(`${c} tetap diblokir`, r.log.some((l) => /diblokir/.test(l)) && !fresh.some((f) => /^:?Run$|SearchHost/i.test(f)), { log: r.log, fresh })
}
ok('masih terkunci', (await snap(page)).locked)

// bersihkan jendela baru dari demo (Pengaturan, Snipping Tool, Game Bar)
st = await sh(page, 'shell:get')
for (const w of st.windows) if (['settings', 'snipping', 'gamebar'].includes(w.appId)) await sh(page, 'shell:winop', 'close', w.hwnd).catch(() => {})

await waitFor(page, (s) => s.state === 'ended', 200000, 'waktu habis')
await sleep(1000)
await page.getByTestId('exit-now').click()
await waitFor(page, (s) => !s.locked, 20000, 'lepas kunci')
await sleep(3000)
report.after = systemState()
ok('kondisi sistem kembali PERSIS seperti awal', JSON.stringify(report.before) === JSON.stringify(report.after), { after: report.after })
writeJson('m8-shortcuts.json', report)
await page.evaluate(() => window.close()).catch(() => {})
await browser.close().catch(() => {})
await sleep(3000)
if (child.exitCode === null) child.kill()
say('selesai')
process.exit(0)
