// Utilitas demo kunci (DEV saja): app dijalankan langsung (bukan lewat playwright launch) agar
// instance yang dinyalakan ulang watchdog bisa dihubungi lagi lewat port CDP yang sama.
import { chromium } from 'playwright-core'
import electronPath from 'electron'
import { execFileSync, spawn } from 'node:child_process'
import { existsSync, mkdirSync, openSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { PROFILE, ROOT, SHOTS, sleep } from './lib.mjs'
export { PROFILE, ROOT, SHOTS, sleep }

export const LOGS = join(ROOT, 'demo', 'logs')
mkdirSync(LOGS, { recursive: true })
export const HELPER = join(ROOT, 'resources', 'bin', `${PROFILE.app.slug}-helper.exe`)
export const CDP_PORT = 9339
export const DATA_DIR = join(process.env.APPDATA, PROFILE.app.dataFolder, 'dev')

if (!existsSync(join(ROOT, 'out-dev', 'package.json'))) throw new Error('build dev belum ada (npm run build:dev)')

export function say(m) {
  const line = `${new Date().toISOString().slice(11, 23)} [demo] ${m}`
  console.log(line)
}

export function systemState() {
  const out = execFileSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(ROOT, 'scripts', 'demo', 'system-state.ps1'), '-Suffix', 'Dev', '-Helper', HELPER], { encoding: 'utf8', windowsHide: true })
  return JSON.parse(out.trim())
}

export function sendKeys(combo) {
  return execFileSync(HELPER, ['sendkeys', combo], { encoding: 'utf8', windowsHide: true }).trim()
}

export function spawnApp(tag) {
  // stdout/stderr langsung ke file (bukan pipe) agar app tidak ikut mati bila skrip demo berhenti.
  const fd = openSync(join(LOGS, `app-${tag}.log`), 'a')
  const child = spawn(electronPath, [join(ROOT, 'out-dev')], {
    cwd: ROOT,
    env: { ...process.env, FORTRESS_DEV_CDP_PORT: String(CDP_PORT), FORTRESS_LOG_STDOUT: '1', ELECTRON_ENABLE_LOGGING: '' },
    stdio: ['ignore', fd, fd]
  })
  say(`app dijalankan pid=${child.pid}`)
  return child
}

export async function connect(timeoutMs = 60000, port = CDP_PORT) {
  const t0 = Date.now()
  let lastErr
  while (Date.now() - t0 < timeoutMs) {
    try {
      const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`, { timeout: 5000 })
      for (let i = 0; i < 40; i++) {
        // jendela utama = view=main (dock, latar, Alt+Tab & pill punya view lain)
        for (const ctx of browser.contexts()) for (const p of ctx.pages()) if (p.url().startsWith('fortress://app') && /view=main/.test(p.url())) return { browser, page: p }
        await sleep(500)
      }
      await browser.close().catch(() => {})
    } catch (e) {
      lastErr = e
    }
    await sleep(1000)
  }
  throw new Error(`tidak bisa terhubung ke app: ${lastErr?.message}`)
}

export async function shot(page, name) {
  const file = join(SHOTS, `${name}.png`)
  await page.screenshot({ path: file })
  say(`screenshot ${name}.png`)
}

export async function snap(page) {
  const t = new Promise((_, rej) => setTimeout(() => rej(new Error('snap timeout')), 3000))
  return Promise.race([page.evaluate(() => window.fortress.invoke('session:get')), t])
}

export async function waitFor(page, pred, timeoutMs, label) {
  const t0 = Date.now()
  while (Date.now() - t0 < timeoutMs) {
    const s = await snap(page).catch(() => null)
    if (s && pred(s)) return s
    await sleep(500)
  }
  throw new Error(`timeout menunggu: ${label}`)
}

/** Planner → konfirmasi 1 → konfirmasi 2 → hitung mundur 10 dtk → terkunci. Custom 55/10 ×2 = 120 dtk di dev. */
export async function startSession(page) {
  await page.getByTestId('plan-session').first().click()
  await sleep(500)
  await page.getByRole('radio').filter({ hasText: PROFILE.presets.find((p) => p.id === 'custom').label }).first().click()
  await page.getByLabel('Tambah blok belajar').click()
  await page.getByLabel('Tambah blok belajar').click()
  await page.getByLabel('Kurangi siklus').click()
  // penalti bisa menaikkan minimum sesi → tambah blok belajar sampai rencana memenuhi minimum
  for (let i = 0; i < 40 && !(await page.getByTestId('plan-next').isEnabled()); i++) await page.getByLabel('Tambah blok belajar').click()
  await page.getByTestId('plan-next').click()
  await sleep(600)
  await page.getByRole('button', { name: 'Sudah benar' }).click()
  await sleep(600)
  const expected = (await page.getByLabel('Kalimat yang harus diketik').innerText()).replace(/[“”]/g, '')
  await page.getByTestId('commitment-input').pressSequentially(expected, { delay: 5 })
  await page.getByTestId('commitment-input').press('Enter')
  say('komitmen diketik, hitung mundur 10 detik…')
  return waitFor(page, (s) => s.locked, 30000, 'sesi terkunci')
}

export function todayLog() {
  const d = new Date()
  const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  const f = join(DATA_DIR, 'logs', `fortress-${day}.log`)
  return existsSync(f) ? readFileSync(f, 'utf8') : ''
}

export function writeJson(name, obj) {
  writeFileSync(join(LOGS, name), JSON.stringify(obj, null, 2))
}

/** Nama proses jendela foreground (untuk membuktikan Start menu / Alt+Tab tidak berpindah). */
export function foregroundProcess() {
  const ps = `Add-Type -Namespace FD -Name W -MemberDefinition '[DllImport("user32.dll")] public static extern System.IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(System.IntPtr h, out uint p);'
$h=[FD.W]::GetForegroundWindow(); $p=0; [void][FD.W]::GetWindowThreadProcessId($h,[ref]$p); (Get-Process -Id $p -ErrorAction SilentlyContinue).ProcessName`
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim()
}

export function killPid(pid) {
  execFileSync('taskkill.exe', ['/F', '/PID', String(pid)], { encoding: 'utf8', windowsHide: true })
}

export function ourProcesses() {
  const ps = `Get-CimInstance Win32_Process | Where-Object { $_.Name -ieq '${PROFILE.app.slug}-helper.exe' -or ($_.Name -ieq 'electron.exe' -and $_.CommandLine -match '${basename(ROOT)}.*out-dev' -and $_.CommandLine -notmatch '--type=') } | ForEach-Object { "$($_.ProcessId) $($_.Name) $($_.CommandLine)" }`
  return execFileSync('powershell.exe', ['-NoProfile', '-Command', ps], { encoding: 'utf8', windowsHide: true }).trim().split(/\r?\n/).filter(Boolean)
}
