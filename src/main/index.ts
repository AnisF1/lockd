import { t } from '../shared/i18n'
import { customError } from './profileBoot'
import { app, BrowserWindow, dialog, ipcMain, Menu, nativeTheme, Notification, powerMonitor, protocol, session } from 'electron'
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { probeRenderer, shouldHeal } from './rendererHealth'
import { uptime } from 'node:os'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { APP_ID, IS_DEV } from '../shared/config'
import { PROFILE } from '../shared/profile'
import { Customizer, customMaterialsRoot } from './customizer'
import { AppLauncher } from './launcher'
import { openDb } from './dbSafe'
import { EmergencyFlow } from './emergencyFlow'
import { registerIpc } from './ipc'
import { allowedProcessNames } from '../shared/appCatalog'
import { createAppHandler, createMediaHandler, MEDIA_SCHEME } from './library/mediaProtocol'
import { ExternalFiles } from './library/externalFiles'
import { Library } from './library/scanner'
import { Transcoder } from './library/transcode'
import { HelperClient } from './lock/helperClient'
import { LockManager, commandLine, takeRecoveryEvents, type RelaunchCommand } from './lock/lockManager'
import { ProcessMonitor } from './lock/processMonitor'
import { execFile } from 'node:child_process'
import { SnapshotManager } from './lock/snapshot'
import { createWinPorts } from './lock/winPorts'
import { log, logFile, logger } from './logger'
import { defaultMaterialsRoot, ensureDirs, fortressDir, HELPER_EXE, paths, resourcesDir, findFfmpeg } from './paths'
import { SessionService } from './sessionService'
import { SettingsService } from './settingsService'
import { Shell, hwndOf } from './shell/shell'
import { WEB_PARTITION, WebFilter } from './web/webFilter'
import { AdBlocker } from './web/adblock'
import { StudyStore } from './studyStore'
import { GameStore } from './gameStore'
import { installRecovery } from './recovery'
import { TranscriptStore } from './library/transcripts'

protocol.registerSchemesAsPrivileged([
  { scheme: MEDIA_SCHEME, privileges: { standard: true, secure: true, stream: true, supportFetchAPI: true, corsEnabled: true } },
  // codeCache: hasil kompilasi JavaScript disimpan, jadi pembukaan kedua dan seterusnya lebih cepat di laptop pelan.
  { scheme: 'fortress', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, codeCache: true } }
])

// Khusus build dev: port DevTools tetap untuk skrip demo/otomasi (env ikut diwarisi watchdog,
// jadi instance yang dinyalakan ulang watchdog juga bisa dihubungi). Dihapus dari build production.
// Instance hasil restart watchdog memakai port+1 (port lama bisa masih dipegang proses yang dibunuh).
if (__DEV_BUILD__ && process.env.FORTRESS_DEV_CDP_PORT) {
  const port = Number(process.env.FORTRESS_DEV_CDP_PORT) + (process.env.FORTRESS_RELAUNCHED_BY ? 1 : 0)
  app.commandLine.appendSwitch('remote-debugging-port', String(port))
}

ensureDirs()
app.setPath('userData', paths.chromium)
app.setAppUserModelId(APP_ID)
if (process.platform === 'win32') app.setName(PROFILE.app.name)

const L = logger('main')
// Error yang lolos di proses utama dicatat, bukan menampilkan dialog error atau mematikan app (penting saat terkunci).
process.on('uncaughtException', (e) => L(`uncaughtException: ${e?.stack ?? e}`.slice(0, 2000)))
process.on('unhandledRejection', (e) => L(`unhandledRejection: ${(e as Error)?.stack ?? String(e)}`.slice(0, 2000)))
L(`=== start pid=${process.pid} dev=${IS_DEV} argv=${JSON.stringify(process.argv.slice(1))} relaunchedBy=${process.env.FORTRESS_RELAUNCHED_BY ?? '-'}`)

if (!app.requestSingleInstanceLock()) {
  L('instance lain sudah berjalan → keluar')
  app.exit(0)
}

const APP = PROFILE.app.short
let win: BrowserWindow | null = null
/** Browser internal dinyalakan di Pengaturan/Kustomisasi? Diisi setelah database siap. */
let browserOn: () => boolean = () => true
let shell: Shell | null = null
const browsers = new Set<BrowserWindow>()
let svc: SessionService | null = null
let lock: LockManager | null = null
let adblock: AdBlocker | null = null

function relaunchCommand(): RelaunchCommand {
  if (app.isPackaged) {
    const exe = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
    return { exe, args: [], cwd: dirname(exe) }
  }
  // Dev: electron.exe <out-dev>
  return { exe: process.execPath, args: [resolve(__dirname, '..')], cwd: resolve(__dirname, '..', '..') }
}

const helperExe = join(resourcesDir(), 'bin', HELPER_EXE)

function makeSnapshot(): SnapshotManager {
  const name = `${PROFILE.app.dataFolder}${IS_DEV ? 'Dev' : ''}`
  return new SnapshotManager(paths.data, createWinPorts(helperExe), { runValueName: name, taskName: name, autostartCommand: commandLine(relaunchCommand(), ['--autostart']) }, logger('snapshot'))
}

const PRELOAD = join(__dirname, '../preload/index.cjs')
const viewUrl = (view: string) => `fortress://app/index.html?view=${encodeURIComponent(view)}`
const TITLEBAR = { dark: { color: '#0b0b11', symbolColor: '#c9c9d6' }, light: { color: '#f7f7fa', symbolColor: '#3f3f4f' } }
let theme: 'dark' | 'light' = 'dark'

/** Kirim event ke jendela utama saja. */
function send(ch: string, payload: unknown): void {
  if (win && !win.isDestroyed()) win.webContents.send(ch, payload)
}

/** Kirim event ke semua jendela Lockd (utama, browser, dock, backdrop, dll.). */
function broadcast(ch: string, payload: unknown): void {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send(ch, payload)
}

function baseWebPreferences(): Electron.WebPreferences {
  return { preload: PRELOAD, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, devTools: IS_DEV }
}

function hardenWindow(w: BrowserWindow): void {
  w.webContents.on('will-navigate', (e) => e.preventDefault())
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  w.webContents.on('will-attach-webview', (e, wp, params) => {
    delete (wp as { preload?: string }).preload
    wp.nodeIntegration = false
    wp.contextIsolation = true
    wp.sandbox = true
    wp.devTools = IS_DEV
    if (params.partition !== WEB_PARTITION) {
      L(`webview dengan partition ${params.partition} ditolak`)
      e.preventDefault()
    }
  })
  // Muat ulang bila renderer jendela ini mati. 'launch-failed' (proses tidak bisa dibuat) tidak dicoba
  // terus-menerus (dulu 60× berturut-turut): maks. 2× per 20 dtk, lalu Lockd memulihkan diri.
  const fails: number[] = []
  w.webContents.on('render-process-gone', (_e, d) => {
    if (d.reason === 'launch-failed') {
      onLaunchFailed()
      const now = Date.now()
      fails.push(now)
      if (fails.filter((t) => now - t < 20_000).length > 2) {
        L('renderer jendela gagal dibuat berulang: berhenti mencoba, menunggu pemulihan')
        return
      }
    }
    L(`renderer mati (${d.reason}) → muat ulang`)
    setTimeout(() => !w.isDestroyed() && w.reload(), 500)
  })
}

function browserAllowed(): boolean {
  if (browserOn()) return true
  broadcast('shell:notice', { text: t('Browser internal sedang dimatikan (Pengaturan → Kustomisasi → Fitur).'), tone: 'warn' })
  return false
}

function createBrowser(query: string): BrowserWindow {
  const b = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 520,
    minHeight: 420,
    show: false,
    title: `Browser · ${PROFILE.app.name}`,
    backgroundColor: theme === 'dark' ? '#0b0b11' : '#ffffff',
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...TITLEBAR[theme], height: 40 },
    icon: appIcon(),
    webPreferences: { ...baseWebPreferences(), webviewTag: true }
  })
  hardenWindow(b)
  browsers.add(b)
  b.on('closed', () => {
    browsers.delete(b)
    if (!browsers.size) adblock?.unload()
  })
  b.once('ready-to-show', () => {
    b.show()
    if (shell?.mode === 'lock') void shell.activate(hwndOf(b))
  })
  void b.loadURL(viewUrl('browser') + query)
  // Setelah jendelanya mulai dimuat, supaya pembacaan daftar iklan tidak menunda kemunculannya.
  setImmediate(() => adblock?.ready())
  return b
}

/** Jendela browser Lockd (banyak tab, bisa ditata berdampingan). */
function openBrowser(url?: string | null): BrowserWindow | null {
  if (!browserAllowed()) return null
  // Sudah ada jendela browser → buka tab baru di jendela yang paling baru dipakai.
  const existing = [...browsers].filter((b) => !b.isDestroyed()).pop()
  if (existing && url !== undefined) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    if (url) existing.webContents.send('browser:new-tab', url)
    void shell?.activate(hwndOf(existing))
    return existing
  }
  return createBrowser(url ? `&url=${encodeURIComponent(url)}` : '')
}

// ------------------------------------------------------------------ pemulihan proses tab
const launchFails: number[] = []
let healing = false

/** Lockd tidak bisa lagi membuat proses halaman (lihat rendererHealth.ts): simpan tab yang terbuka,
 *  lalu mulai ulang. Saat sesi aktif, watchdog yang menjalankan ulang dan sesi dilanjutkan (insiden). */
async function selfHeal(why: string): Promise<void> {
  if (healing) return
  healing = true
  const L = logger('main')
  const urls: string[] = []
  for (const b of [...browsers].filter((x) => !x.isDestroyed())) {
    const got = await Promise.race([
      b.webContents.executeJavaScript('typeof window.__fortressTabs === "function" ? window.__fortressTabs() : []').catch(() => []),
      new Promise((r) => setTimeout(() => r([]), 1500))
    ])
    if (Array.isArray(got)) urls.push(...got.filter((u): u is string => typeof u === 'string' && /^https?:/.test(u)))
  }
  try {
    writeFileSync(paths.restoreTabs, JSON.stringify({ at: Date.now(), urls: [...new Set(urls)].slice(0, 20) }))
  } catch {}
  try {
    writeFileSync(paths.selfHeal, JSON.stringify({ at: Date.now(), why }))
  } catch {}
  const sessionOn = !!(svc?.locked || lock?.isEngaged)
  L(`pemulihan: ${why} → Lockd dimulai ulang (${urls.length} tab disimpan, sesi ${sessionOn ? 'dilanjutkan watchdog' : 'tidak aktif'})`)
  broadcast('shell:notice', { text: t('Browser tidak bisa membuka tab baru (biasanya setelah laptop bangun dari sleep). {app} dimulai ulang beberapa detik; sesi tetap jalan dan tab dibuka lagi.', { app: APP }), tone: 'warn' })
  await new Promise((r) => setTimeout(r, 2500))
  if (!sessionOn) app.relaunch()
  app.exit(0)
}

function onLaunchFailed(): void {
  const now = Date.now()
  launchFails.push(now)
  while (launchFails.length > 10) launchFails.shift()
  if (shouldHeal(launchFails, now)) void selfHeal('proses tab gagal dibuat berulang (launch-failed)')
  else
    void probeRenderer().then((ok) => {
      if (!ok) void selfHeal('proses tab gagal dibuat (launch-failed, diuji ulang)')
    })
}

/** Tab dari sebelum pemulihan dibuka lagi (maks. 3 menit setelahnya). */
function restoreTabsAfterHeal(): void {
  if (!existsSync(paths.restoreTabs)) return
  try {
    const r = JSON.parse(readFileSync(paths.restoreTabs, 'utf8')) as { at: number; urls: string[] }
    rmSync(paths.restoreTabs, { force: true })
    if (Date.now() - r.at > 3 * 60_000) return
    logger('main')(`pemulihan: ${r.urls.length} tab browser dibuka lagi`)
    if (r.urls.length) setTimeout(() => openBrowserTabs(r.urls), 1500)
    setTimeout(() => broadcast('shell:notice', { text: t('{app} sudah dimulai ulang untuk memulihkan browser. Sesi dan tabmu tetap ada.', { app: APP }), tone: 'info' }), 2500)
  } catch {
    rmSync(paths.restoreTabs, { force: true })
  }
}

/** Buka beberapa situs sekaligus sebagai tab (untuk "Masuk akun"). Bila jendela browser sudah
 *  ada, tab ditambahkan ke sana; bila belum, jendela dibuka dengan semua URL sebagai tab awal. */
function openBrowserTabs(urls: string[]): void {
  const list = urls.filter(Boolean)
  if (!list.length || !browserAllowed()) return
  const existing = [...browsers].filter((b) => !b.isDestroyed()).pop()
  if (existing) {
    if (existing.isMinimized()) existing.restore()
    existing.show()
    existing.focus()
    for (const u of list) existing.webContents.send('browser:new-tab', u)
    void shell?.activate(hwndOf(existing))
    return
  }
  createBrowser(`&urls=${encodeURIComponent(JSON.stringify(list))}`)
}

function appIcon(): string | undefined {
  const p = join(resourcesDir(), 'icon.ico')
  return existsSync(p) ? p : undefined
}

function toast(title: string, body: string): void {
  try {
    if (Notification.isSupported()) new Notification({ title, body, silent: false }).show()
  } catch (e) {
    L(`toast gagal: ${(e as Error).message}`)
  }
}

function createWindow(): BrowserWindow {
  const w = new BrowserWindow({
    width: 1440,
    height: 900,
    // kecil agar bisa ditata berdampingan (setengah / sepertiga layar); UI menyesuaikan lebar
    minWidth: 480,
    minHeight: 420,
    show: false,
    title: PROFILE.app.name,
    backgroundColor: TITLEBAR[theme].color,
    titleBarStyle: 'hidden',
    titleBarOverlay: { ...TITLEBAR[theme], height: 40 },
    icon: appIcon(),
    webPreferences: { ...baseWebPreferences(), webviewTag: false }
  })
  w.once('ready-to-show', () => {
    w.maximize()
    w.show()
  })
  w.on('close', (e) => {
    if (svc?.locked || lock?.isEngaged) {
      e.preventDefault()
      L('menutup jendela ditolak (sesi terkunci)')
    }
  })
  hardenWindow(w)
  void w.loadURL(`${viewUrl('main')}#muat`)
  return w
}

/**
 * App tidak bisa dibuka (mis. disk penuh atau folder data tidak bisa ditulis). Tanpa ini prosesnya tetap hidup tanpa jendela
 * dan klik berikutnya pada ikon tidak berbuat apa-apa. Sisa kunci dilepas dulu, lalu penyebabnya ditampilkan.
 */
async function startFailed(e: unknown): Promise<void> {
  L(`GAGAL DIBUKA: ${(e as Error)?.stack ?? e}`.slice(0, 2000))
  await (lock?.release() ?? makeSnapshot().restore()).catch((x: Error) => L(`sisa kunci tidak bisa dilepas: ${x.message}`))
  dialog.showErrorBox(
    t('{app} tidak bisa dibuka', { app: PROFILE.app.name }),
    t('Penyebab: {alasan}\n\nPastikan disk tidak penuh, lalu buka lagi. Datamu tidak dihapus.\nCatatan lengkap: {log}', { alasan: (e as Error)?.message ?? String(e), log: logFile() })
  )
  app.exit(1)
}

app.whenReady().then(start).catch(startFailed)

async function start(): Promise<void> {
  Menu.setApplicationMenu(null)
  const opened = openDb(paths.db, logger('db'))
  const db = opened.db
  browserOn = () => db.settingsSnapshot().browserEnabled
  theme = db.getSettings().theme
  nativeTheme.themeSource = theme
  const helper = new HelperClient(helperExe, logger('helper'))

  let materialsRoot = customMaterialsRoot() ?? defaultMaterialsRoot(app.getPath('documents'))
  let library = new Library(materialsRoot)
  const getLibrary = () => library
  const cacheDir = join(fortressDir(), 'cache')
  const ffmpeg = findFfmpeg(resourcesDir())
  logger('transcode')(ffmpeg ? `ffmpeg: ${ffmpeg}` : 'ffmpeg tidak ditemukan (paket maupun Windows): video .ts tidak bisa diputar')
  const transcoder = new Transcoder(cacheDir, ffmpeg ?? join(resourcesDir(), 'bin', 'ffmpeg.exe'), logger('transcode'))
  transcoder.on('status', (s) => send('transcode:status', s))

  // Session UI: tidak boleh ada akses http(s) sama sekali (hanya file:// dan fortress-media://).
  const external = new ExternalFiles()
  session.defaultSession.protocol.handle(MEDIA_SCHEME, createMediaHandler(getLibrary, cacheDir, external))
  session.defaultSession.protocol.handle('fortress', createAppHandler(join(__dirname, '../renderer'), logger('main')))
  session.defaultSession.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, cb) => {
    L(`UI mencoba akses jaringan, diblokir: ${d.url}`)
    cb({ cancel: true })
  })
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(perm === 'fullscreen' || perm === 'clipboard-sanitized-write'))

  const web = new WebFilter(
    // Dipanggil untuk setiap permintaan jaringan: pakai pengaturan yang di-cache, bukan query SQLite.
    () => db.settingsSnapshot().allowDomains,
    () => db.settingsSnapshot().youtubeChannels,
    (e) => broadcast('web:blocked', e),
    logger('web')
  )
  adblock = web.adblock = new AdBlocker(logger('web'), resourcesDir())
  const webSes = web.install()
  adblock.installCosmetics(webSes, join(__dirname, '../preload/webpage.cjs'))
  web.downloadDir = paths.downloads
  web.onDownload = (d) => broadcast('web:download', d)

  app.on('web-contents-created', (_e, wc) => {
    const isWebview = wc.getType() === 'webview'
    if (isWebview) web.attach(wc)
    // Tab browser crash: catat alasannya (tab memuat ulang sendiri sekali; lihat BrowserApp).
    if (isWebview)
      wc.on('render-process-gone', (_ev, d) => {
        if (d.reason === 'clean-exit') return
        const tabs = app.getAppMetrics().filter((m) => m.type === 'Tab')
        const mb = Math.round(tabs.reduce((n, m) => n + m.memory.workingSetSize, 0) / 1024)
        logger('web')(`tab crash (${d.reason}, kode ${d.exitCode}) ${wc.getURL().slice(0, 160)} | ${tabs.length} proses tab, ${mb} MB`)
        if (d.reason === 'launch-failed') onLaunchFailed()
      })
    // Halaman atau jendela tidak merespons: catat. Tab web yang macet > 10 dtk dihentikan paksa;
    // tab itu lalu memuat ulang sendiri (lihat BrowserApp), jadi tombol & alamat bekerja lagi.
    {
      let hung: ReturnType<typeof setTimeout> | null = null
      wc.on('unresponsive', () => {
        logger('web')(`tidak merespons (${wc.getType()}): ${wc.getURL().slice(0, 160)}`)
        if (isWebview && !hung)
          hung = setTimeout(() => {
            hung = null
            if (wc.isDestroyed() || !wc.getOSProcessId()) return
            logger('web')(`tab macet > 10 dtk → proses halaman dihentikan: ${wc.getURL().slice(0, 160)}`)
            wc.forcefullyCrashRenderer()
          }, 10_000)
      })
      wc.on('responsive', () => {
        if (hung) clearTimeout(hung)
        hung = null
        logger('web')(`merespons lagi (${wc.getType()})`)
      })
    }
    // Ctrl + roda mouse di halaman web = zoom (seperti Chrome); diatur jendela browser pemiliknya.
    if (isWebview)
      wc.on('zoom-changed', (_ev, dir) => {
        if (wc.hostWebContents && !wc.hostWebContents.isDestroyed()) wc.hostWebContents.send('browser:key', { key: dir === 'in' ? '=' : '-', control: true, shift: false, alt: false })
      })
    wc.on('before-input-event', (ev, input) => {
      if (input.type !== 'keyDown') return
      const k = input.key
      if (input.control && input.alt && input.shift && k === 'F12') {
        ev.preventDefault()
        onEmergencyCombo('app')
        return
      }
      // Pintasan browser dari dalam halaman web diteruskan ke jendela browser pemiliknya.
      const lower = k.toLowerCase()
      const browserKey =
        (input.control && !input.alt && (['t', 'w', 'l', 'r', 'n', 'tab', 'pageup', 'pagedown', '=', '+', '-', '_', '0'].includes(lower) || /^[1-9]$/.test(k))) ||
        k === 'F5' ||
        (input.alt && !input.control && (k === 'ArrowLeft' || k === 'ArrowRight'))
      if (isWebview && browserKey && wc.hostWebContents && !wc.hostWebContents.isDestroyed()) {
        ev.preventDefault()
        wc.hostWebContents.send('browser:key', { key: k, control: input.control, shift: input.shift, alt: input.alt })
        return
      }
      if (!IS_DEV && (k === 'F12' || (input.control && input.shift && lower === 'i'))) ev.preventDefault()
      if (input.alt && k === 'F4') ev.preventDefault()
    })
  })

  win = createWindow()
  /** Proses yang bisa punya jendela sendiri: semua jendela Lockd milik proses utama ini. Murah, dipanggil dua kali per detik. */
  const windowPids = () => {
    const s = new Set<number>([process.pid])
    if (helper.pid) s.add(helper.pid)
    if (lock?.watchdog) s.add(lock.watchdog)
    for (const p of transcoder.pids) s.add(p)
    return s
  }
  const selfPids = () => {
    const s = windowPids()
    for (const m of app.getAppMetrics()) s.add(m.pid)
    return s
  }
  const disabledApps = () => db.settingsSnapshot().disabledApps
  const launcher = new AppLauncher((id) => !disabledApps().includes(id), logger('apps'))
  shell = new Shell({
    onLaunchFailed: () => onLaunchFailed(),
    helper,
    launcher,
    mainWindow: () => win,
    browserWindows: () => [...browsers],
    selfPids: windowPids,
    disabledApps,
    extraApps: () => db.settingsSnapshot().allowApps,
    viewUrl,
    preload: PRELOAD,
    isDev: IS_DEV,
    breakPill: () => game.prefs().breakPill,
    broadcast,
    notice: (text, tone) => broadcast('shell:notice', { text, tone: tone ?? 'info' }),
    log: logger('shell')
  })
  const sh = shell
  /** PDF/HTML/TXT yang dibuka dari File Explorer (biasanya lari ke Chrome/Edge) → penampil materi Lockd. */
  const openLocalFile = (path: string): void => {
    const lib = getLibrary()
    let rel: string | null = null
    try {
      const r = relative(lib.root, realpathSync(path))
      const inLib = r.split(sep).join('/')
      if (r && !r.startsWith('..') && !isAbsolute(r) && lib.find(inLib)) rel = inLib
    } catch {
      /* file tidak ada / tidak bisa dibaca */
    }
    rel ??= external.register(path)
    if (!rel) {
      broadcast('shell:notice', { text: t('File ini tidak bisa dibuka di {app} (hanya PDF, HTML, dan TXT).', { app: APP }), tone: 'warn' })
      return
    }
    if (!win || win.isDestroyed()) return
    if (shell?.mode === 'lock') shell.focusMain()
    else {
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    }
    win.webContents.send('main:open-material', rel)
  }
  const monitor = new ProcessMonitor(
    helper,
    selfPids,
    () => allowedProcessNames(disabledApps(), db.settingsSnapshot().allowApps),
    logger('monitor'),
    undefined,
    () => !disabledApps().includes('explorer'),
    {
      commandLine: (pid) =>
        new Promise((resolve) => {
          execFile(
            'powershell.exe',
            ['-NoProfile', '-NonInteractive', '-Command', `(Get-CimInstance Win32_Process -Filter "ProcessId=${Number(pid)}").CommandLine`],
            { windowsHide: true, timeout: 5000 },
            (err, out) => resolve(err ? null : String(out).trim() || null)
          )
        }),
      open: (url) => {
        const w = openBrowser(url)
        if (!w) return
        if (w.isMinimized()) w.restore()
        w.focus()
      },
      openFile: (path) => openLocalFile(path)
    }
  )
  lock = new LockManager({ snapshot: makeSnapshot(), helper, shell: sh, monitor, helperExe, stateFile: paths.sessionState, relaunch: relaunchCommand(), watchdogLog: logFile(), log: logger('lock') })
  svc = new SessionService({
    db,
    lock,
    bootTime: () => Date.now() - uptime() * 1000,
    log: logger('session'),
    takeRecoveryEvents: () => takeRecoveryEvents(paths.recoveryEvents),
    takePlannedRestart: () => {
      if (!existsSync(paths.selfHeal)) return null
      try {
        return (JSON.parse(readFileSync(paths.selfHeal, 'utf8')) as { at: number }).at
      } catch {
        return null
      } finally {
        rmSync(paths.selfHeal, { force: true })
      }
    }
  })
  const s = svc
  s.on('state', (snap) => send('session:state', snap))
  s.on('state', (snap) => {
    // Dock, backdrop, browser, dan penanda istirahat juga menampilkan status sesi.
    for (const w of BrowserWindow.getAllWindows()) if (w !== win && !w.isDestroyed()) w.webContents.send('session:state', snap)
  })
  s.on('phase', (e) => {
    broadcast('session:phase', e)
    if (!game.prefs().breakNotif) return
    if (e.to === 'break') toast(t('Waktunya istirahat'), t('Komputer bebas dipakai sampai istirahat selesai. Setelah itu {app} mengunci lagi.', { app: APP }))
    if (e.to === 'studying' && e.from === 'break') toast(t('Kembali belajar'), t('Istirahat selesai, laptop terkunci lagi.'))
  })
  s.on('time-up', (snap) => {
    broadcast('session:timeup', snap)
    toast(t('Waktu belajar habis 🎉'), t('Pilih: keluar sekarang atau lanjut belajar.'))
    sh.focusMain()
  })

  const emergency = new EmergencyFlow({ previousEssays: () => db.previousEmergencyEssays(), mode: () => db.settingsSnapshot().exitMode })
  let lastCombo = 0
  function onEmergencyCombo(source: string): void {
    if (!s.locked) return
    const now = Date.now()
    if (now - lastCombo < 800) return
    lastCombo = now
    emergency.arm()
    log('emergency', `kombinasi darurat terdeteksi (${source}), menunggu kata kunci 5 detik`)
    sh.focusMain()
    if (win && !win.isDestroyed()) win.webContents.focus()
    send('em:armed', { windowMs: 5000 })
  }
  helper.on('emergency', () => onEmergencyCombo('hook'))
  helper.on('blocked', (combo: string) => {
    log('hook', `diblokir: ${combo}`)
    send('lock:blocked-key', combo)
  })
  helper.on('ready', () => log('hook', 'helper siap'))
  helper.on('snap', (dir: 'left' | 'right' | 'up' | 'down') => void sh.snapArrow(dir).catch((e) => L(`snap gagal: ${(e as Error).message}`)))
  helper.on('alttab', (dir: number) => void sh.altTab(dir))
  helper.on('altup', () => void sh.altUp(true))
  helper.on('altcancel', () => void sh.altUp(false))
  helper.on('altf4', () => void sh.closeActive())
  helper.on('winpass', (combo: string) => L(`[hook] diteruskan ke Windows: ${combo}`))

  const study = new StudyStore(db.raw)
  const game = new GameStore(db.raw, db)
  game.onEvent = (e) => send('game:changed', e)
  s.on('time-up', () => void game.state())
  const transcripts = new TranscriptStore(join(resourcesDir(), 'content', 'transcripts.json.gz'), logger('lib'), getLibrary)
  const recoveryFile = installRecovery()
  const custom = new Customizer(() => s.locked || s.snapshot().state !== 'idle', () => win, paths.downloads, logger('kustom'))
  if (customError) L(`kustom.json diabaikan: ${customError}`)
  const settingsSvc = new SettingsService(db, () => s.locked, () => webSes, logger('settings'))

  registerIpc({
    win: () => win,
    db,
    svc: s,
    settings: settingsSvc,
    library: getLibrary,
    external,
    transcoder,
    emergency,
    web,
    launcher,
    shell: sh,
    helper,
    openBrowser,
    openBrowserTabs,
    downloadsDir: paths.downloads,
    setTheme: (t) => {
      theme = t
      nativeTheme.themeSource = t
      broadcast('ui:changed', { prefs: game.prefs(), theme: t })
      for (const w of [win, ...browsers])
        if (w && !w.isDestroyed()) {
          w.setTitleBarOverlay({ ...TITLEBAR[t], height: 40 })
          w.setBackgroundColor(TITLEBAR[t].color)
        }
    },
    info: () => ({ isDev: IS_DEV, materialsRoot, dataDir: paths.data, helperOk: helper.ok, logFile: logFile(), recovery: recoveryFile }),
    log: logger('ipc'),
    study,
    game,
    broadcast,
    transcripts,
    custom,
    closeBrowsers: () => {
      for (const b of browsers) if (!b.isDestroyed()) b.close()
    }
  })
  if (__DEV_BUILD__) {
    // Tombol keluar khusus dev. Cabang ini dihapus total dari build production (flag compile-time).
    ipcMain.handle('dev:exit', async () => {
      L('DEV: keluar sesi lewat tombol dev')
      return s.devExit()
    })
    // Kait uji (hanya dev): skrip demo memicu "PDF dibuka dari File Explorer" tanpa menjalankan Chrome.
    ;(globalThis as Record<string, unknown>).__fortressDev = { openLocalFile }
  }

  if (!existsSync(materialsRoot)) {
    materialsRoot = defaultMaterialsRoot(app.getPath('documents'))
    library = new Library(materialsRoot)
  }
  L(`root materi: ${library.root}`)

  const tamper = db.getMeta('tamper_detected')
  const info = await s.init()
  if (db.getMeta('tamper_detected') && !tamper) writeFileSync(paths.tamperFlag, String(db.getMeta('tamper_detected')))
  L(`init: ${JSON.stringify(info)}`)
  s.startTicking()
  const applyDue = async () => {
    const n = await settingsSvc.applyDue()
    if (!n) return
    L(`${n} perubahan pengaturan diterapkan setelah cooldown`)
    broadcast('settings:changed', null)
  }
  if (!s.locked) void applyDue()
  // Cooldown yang habis saat app terbuka langsung berlaku, tanpa perlu membuka ulang app.
  setInterval(() => settingsSvc.hasDue() && void applyDue(), 60_000)

  restoreTabsAfterHeal()
  if (opened.broken) {
    db.appendHistory('incident', { kind: 'database', saved: opened.saved })
    const text = t('Data belajar sempat rusak, mungkin karena laptop mati mendadak. {n} catatan berhasil diselamatkan; berkas lamanya tetap disimpan.', { n: opened.saved })
    setTimeout(() => broadcast('shell:notice', { text, tone: 'warn' }), 2500)
  }
  // Bangun dari sleep: uji sekali apakah proses halaman baru masih bisa dibuat; bila tidak, pulihkan
  // sekarang (sebelum kamu membuka tab dan mendapati semuanya gagal).
  powerMonitor.on('resume', () => {
    logger('main')('laptop bangun dari sleep: menguji proses halaman')
    setTimeout(() => void probeRenderer().then((ok) => {
      logger('main')(`uji proses halaman setelah sleep: ${ok ? 'normal' : 'GAGAL'}`)
      if (!ok) void selfHeal('proses halaman tidak bisa dibuat setelah laptop bangun dari sleep')
    }), 4000)
  })
  if (__DEV_BUILD__) Object.assign((globalThis as Record<string, unknown>).__fortressDev ?? {}, { onLaunchFailed, probeRenderer })

  app.on('before-quit', (e) => {
    if (s.locked || lock?.isEngaged) {
      e.preventDefault()
      L('keluar app ditolak (sesi terkunci)')
      return
    }
    helper.stop()
    transcoder.stopAll()
  })
  // Ditutup rapi: isi berkas -wal digabung ke database, jadi pembukaan berikutnya tidak perlu memeriksa kerusakan.
  app.on('quit', () => {
    try {
      db.close()
    } catch {
      /* sudah tertutup */
    }
  })
}

app.on('second-instance', () => {
  if (win && !win.isDestroyed()) {
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
})

app.on('window-all-closed', () => {
  if (!svc?.locked) app.quit()
})
