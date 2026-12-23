import { t } from '../../shared/i18n'
import { BrowserWindow, screen, type Display, type Rectangle } from 'electron'
import type { BreakPillView } from '../../shared/prefs'
import { PROFILE } from '../../shared/profile'
import { allowedProcessNames, appForExe, isBlockedExplorerLocation, WIN10_QUICK_PANEL } from '../../shared/appCatalog'
import type { ShellMode, ShellWindowItem } from '../../shared/ipc'
import { arrowSnap, foregroundVerdict, pushTarget, SNAP_LAYOUTS, switchable, zoneRect, type FgCtx, type WinInfo } from '../../shared/windowPolicy'
import type { AppLauncher } from '../launcher'
import type { HelperClient } from '../lock/helperClient'
import { isWin10 } from '../winver'

// Shell ala Safe Exam Browser. Selama sesi terkunci:
//  - backdrop: "desktop" Lockd di setiap layar (menutupi desktop & ikon Windows, tidak pernah
//    merebut fokus) berisi peluncur app;
//  - dock: pengganti taskbar (app, jendela terbuka, tata letak, status sesi) di area taskbar;
//  - penjaga foreground: hanya jendela Lockd + app yang diizinkan boleh di depan;
//  - Alt+Tab, Win+panah, Alt+F4 dari hook diubah menjadi perintah internal.
// Saat istirahat (mode 'break') semua lapisan itu dijeda dan muncul penanda istirahat kecil.

export const DOCK_FALLBACK_H = 56
/** Jarak penanda istirahat dari tepi atas layar. */
const PILL_TOP = 12
const PILL_SIZE: Record<BreakPillView, { width: number; height: number }> = {
  penuh: { width: 600, height: 132 },
  ringkas: { width: 216, height: 52 },
  // Pegangan kecil di tepi atas layar: satu-satunya yang tersisa, supaya selalu ada cara memunculkannya lagi.
  sembunyi: { width: 72, height: 20 }
}
const GUARD_MS = 500
const LIST_MS = 1000
const EXPLORER_MS = 2000
const PANELS = isWin10() ? [WIN10_QUICK_PANEL] : []

export interface ShellDeps {
  /** Proses halaman gagal dibuat ('launch-failed'): Lockd perlu dipulihkan (lihat rendererHealth.ts). */
  onLaunchFailed?: () => void
  helper: HelperClient
  launcher: AppLauncher
  mainWindow: () => BrowserWindow | null
  browserWindows: () => BrowserWindow[]
  selfPids: () => Set<number>
  disabledApps: () => string[]
  extraApps: () => string[]
  viewUrl: (view: string) => string
  preload: string
  isDev: boolean
  /** Tampilan penanda istirahat pilihan pengguna. */
  breakPill: () => BreakPillView
  broadcast: (ch: string, payload: unknown) => void
  notice: (text: string, tone?: 'info' | 'warn' | 'danger') => void
  log: (m: string) => void
}

export function hwndOf(w: BrowserWindow): string {
  const b = w.getNativeWindowHandle()
  return (b.length >= 8 ? b.readBigUInt64LE(0) : BigInt(b.readUInt32LE(0))).toString()
}

export class Shell {
  private _mode: ShellMode = 'off'
  private backdrops: BrowserWindow[] = []
  private dock: BrowserWindow | null = null
  private switcherWin: BrowserWindow | null = null
  private pill: BrowserWindow | null = null
  private timers: NodeJS.Timeout[] = []
  private lastAllowed: string | null = null
  private fgHwnd: string | null = null
  private cache: WinInfo[] = []
  private uwp = new Map<string, { exe: string; path: string }>()
  private items: ShellWindowItem[] = []
  private altReleased = false
  private pendingFrames = new Map<string, number>()
  private itemsKey = ''
  private switcher: { items: ShellWindowItem[]; index: number } | null = null
  private popover = false
  private reported = new Set<string>()
  private dockHidden = false
  /** HWND dock yang sedang terdaftar sebagai appbar (area bawah layar dicadangkan Windows). */
  private appbarHwnd: string | null = null
  /** Bagian bawah layar yang sudah dicadangkan taskbar Windows sendiri (taskbar kecil di Windows 10: 30 px). */
  private taskbarH = 0
  private busy = { guard: false, list: false, explorer: false }
  private onDisplay = () => this.layout()

  constructor(private readonly d: ShellDeps) {}

  get mode(): ShellMode {
    return this._mode
  }

  get windows(): ShellWindowItem[] {
    return this.items
  }

  /** Jendela-jendela "chrome" shell (bukan jendela kerja). */
  private chromeHwnds(): Set<string> {
    const s = new Set<string>()
    for (const w of [...this.backdrops, this.dock, this.switcherWin, this.pill]) if (w && !w.isDestroyed()) s.add(hwndOf(w))
    return s
  }

  private selfHwnds(): Set<string> {
    const s = new Set<string>()
    const m = this.d.mainWindow()
    if (m && !m.isDestroyed()) s.add(hwndOf(m))
    for (const b of this.d.browserWindows()) if (!b.isDestroyed()) s.add(hwndOf(b))
    return s
  }

  private ctx(): FgCtx & { selfHwnds: Set<string> } {
    const disabled = this.d.disabledApps()
    return {
      selfPids: this.d.selfPids(),
      allowed: allowedProcessNames(disabled, this.d.extraApps()),
      explorerAllowed: !disabled.includes('explorer'),
      panels: PANELS,
      selfHwnds: this.selfHwnds()
    }
  }

  private setMode(m: ShellMode): void {
    this._mode = m
    this.d.broadcast('shell:mode', m)
  }

  // ------------------------------------------------------------------ mode

  enter(): void {
    if (this._mode === 'lock') return
    if (this._mode === 'break') return this.setBreak(false)
    this.setMode('lock')
    const m = this.d.mainWindow()
    if (m && !m.isDestroyed()) m.setClosable(false)
    this.showLockLayers()
    screen.on('display-metrics-changed', this.onDisplay)
    screen.on('display-added', this.onDisplay)
    screen.on('display-removed', this.onDisplay)
    this.d.log('shell: mode kunci')
  }

  exit(): void {
    if (this._mode === 'off') return
    this.setMode('off')
    this.stopTimers()
    screen.removeListener('display-metrics-changed', this.onDisplay)
    screen.removeListener('display-added', this.onDisplay)
    screen.removeListener('display-removed', this.onDisplay)
    this.releaseDockArea()
    for (const w of [...this.backdrops, this.dock, this.switcherWin, this.pill]) if (w && !w.isDestroyed()) w.destroy()
    this.backdrops = []
    this.dock = this.switcherWin = this.pill = null
    this.switcher = null
    const m = this.d.mainWindow()
    if (m && !m.isDestroyed()) {
      m.setClosable(true)
      m.show()
    }
    this.d.log('shell: dilepas')
  }

  /** Istirahat: lapisan kunci dijeda, komputer bebas. false = kembali terkunci dan dipaksa ke Lockd. */
  setBreak(on: boolean): void {
    if (this._mode === 'off') return
    if (on) {
      if (this._mode === 'break') return
      this.setMode('break')
      this.stopTimers()
      this.hideSwitcher()
      this.releaseDockArea()
      for (const w of [...this.backdrops, this.dock]) if (w && !w.isDestroyed()) w.hide()
      void this.d.helper.setTaskbar(true).catch(() => undefined)
      this.showPill()
      this.d.log('shell: istirahat (komputer bebas)')
    } else {
      if (this._mode !== 'break') return
      this.setMode('lock')
      if (this.pill && !this.pill.isDestroyed()) this.pill.hide()
      this.showLockLayers()
      this.d.log('shell: istirahat selesai → terkunci lagi')
    }
  }

  private showLockLayers(): void {
    this.ensureBackdrops()
    this.ensureDock()
    void this.d.helper.setTaskbar(false).catch(() => undefined)
    this.focusMain()
    this.stopTimers()
    this.timers.push(setInterval(() => void this.guard(), GUARD_MS))
    this.timers.push(setInterval(() => void this.refreshList(), LIST_MS))
    this.timers.push(setInterval(() => void this.checkExplorer(), EXPLORER_MS))
    let tick = 0
    // Explorer kadang memunculkan lagi taskbar; sembunyikan ulang ±2 dtk sekali.
    this.timers.push(
      setInterval(() => {
        if (++tick % 4 !== 0) return
        void this.d.helper.setTaskbar(false).catch(() => undefined)
        this.ensureDockArea()
        this.fitBackdrops()
      }, GUARD_MS)
    )
    void this.refreshList()
  }

  private stopTimers(): void {
    for (const t of this.timers) clearInterval(t)
    this.timers = []
  }

  // ------------------------------------------------------------------ jendela shell

  private mk(view: string, o: Electron.BrowserWindowConstructorOptions): BrowserWindow {
    const w = new BrowserWindow({
      show: false,
      frame: false,
      skipTaskbar: true,
      resizable: false,
      minimizable: false,
      maximizable: false,
      fullscreenable: false,
      // Tanpa ini Windows memberi bingkai tak terlihat (±11 px) dan sudut membulat: begitu area kerja berubah
      // (dock dicadangkan), jendela latar tergeser dan desktop mengintip di tepi kiri dan atas.
      thickFrame: false,
      roundedCorners: false,
      backgroundColor: '#00000000',
      ...o,
      webPreferences: { preload: this.d.preload, contextIsolation: true, nodeIntegration: false, sandbox: true, spellcheck: false, devTools: this.d.isDev }
    })
    w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    w.webContents.on('will-navigate', (e) => e.preventDefault())
    w.on('close', (e) => {
      if (this._mode !== 'off') e.preventDefault()
    })
    // Halaman UI gagal dimuat (error baca / jaringan internal): coba lagi, maks. 5 kali,
    // supaya Alt+Tab, dock, dan penanda istirahat tidak tersangkut kosong.
    let retries = 0
    const retry = (why: string) => {
      if (w.isDestroyed() || retries >= 5) return
      retries++
      this.d.log(`jendela ${view} gagal dimuat (${why}), coba lagi ${retries}/5`)
      setTimeout(() => !w.isDestroyed() && void w.loadURL(this.d.viewUrl(view)), 300 * retries)
    }
    w.webContents.on('did-fail-load', (_e, code, desc, _url, isMain) => isMain && code !== -3 && retry(`${code} ${desc}`))
    w.webContents.on('did-navigate', (_e, _url, status) => status >= 400 && retry(`HTTP ${status}`))
    w.webContents.on('render-process-gone', (_e, d) => {
      if (d.reason === 'clean-exit') return
      if (d.reason === 'launch-failed') this.d.onLaunchFailed?.()
      retry(`renderer ${d.reason}`)
    })
    void w.loadURL(this.d.viewUrl(view))
    return w
  }

  private ensureBackdrops(): void {
    const displays = screen.getAllDisplays()
    if (this.backdrops.length !== displays.length || this.backdrops.some((b) => b.isDestroyed())) {
      for (const b of this.backdrops) if (!b.isDestroyed()) b.destroy()
      const primary = screen.getPrimaryDisplay().id
      this.backdrops = displays.map((d) =>
        this.mk(d.id === primary ? 'backdrop' : 'backdrop-blank', { ...d.bounds, focusable: false, movable: false, backgroundColor: '#0b0b11' })
      )
    }
    displays.forEach((d, i) => {
      const b = this.backdrops[i]
      b.setBounds(d.bounds)
      if (b.webContents.isLoading()) b.once('ready-to-show', () => this._mode === 'lock' && b.showInactive())
      else b.showInactive()
    })
  }

  /** Latar harus selalu menutup layar penuh; kalau tergeser atau mengecil, dikembalikan. */
  private fitBackdrops(): void {
    const displays = screen.getAllDisplays()
    if (this.backdrops.length !== displays.length) return this.ensureBackdrops()
    displays.forEach((d, i) => {
      const b = this.backdrops[i]
      if (b.isDestroyed()) return
      const r = b.getBounds()
      if (r.x !== d.bounds.x || r.y !== d.bounds.y || r.width !== d.bounds.width || r.height !== d.bounds.height) b.setBounds(d.bounds)
    })
  }

  private dockGeometry(d: Display = screen.getPrimaryDisplay()): { bar: Rectangle; reserved: boolean } {
    const b = d.bounds
    // Dock sudah jadi appbar: area kerja yang mengecil itu buatan kita sendiri, tinggi dock tetap.
    if (this.appbarHwnd) return { bar: { x: b.x, y: b.y + b.height - DOCK_FALLBACK_H, width: b.width, height: DOCK_FALLBACK_H }, reserved: true }
    const wa = d.workArea
    const bottom = b.y + b.height - (wa.y + wa.height)
    const reserved = bottom >= 40
    const h = reserved ? bottom : DOCK_FALLBACK_H
    return { bar: { x: b.x, y: b.y + b.height - h, width: b.width, height: h }, reserved }
  }

  /** Area kerja yang tidak tertutup dock (dipakai saat menata jendela). */
  usableArea(d: Display): Rectangle {
    const wa = d.workArea
    if (d.id !== screen.getPrimaryDisplay().id) return wa
    const g = this.dockGeometry(d)
    if (g.reserved) return wa
    return { ...wa, height: Math.max(200, Math.min(wa.height, g.bar.y - wa.y)) }
  }

  private ensureDock(): void {
    if (!this.dock || this.dock.isDestroyed()) {
      const g = this.dockGeometry()
      this.dock = this.mk('dock', { ...g.bar, focusable: false, movable: false, transparent: true, alwaysOnTop: true })
      this.dock.setAlwaysOnTop(true, 'pop-up-menu')
    }
    this.layoutDock()
    const dock = this.dock
    if (dock.webContents.isLoading()) dock.once('ready-to-show', () => this._mode === 'lock' && !this.dockHidden && dock.showInactive())
    else if (!this.dockHidden) dock.showInactive()
    this.ensureDockArea()
  }

  /**
   * Taskbar Windows disembunyikan selama sesi. Kalau taskbar disetel auto-hide, Windows tidak
   * mencadangkan area bawah layar, sehingga app yang di-maximize memanjang sampai ke bawah dan
   * tertimpa dock. Dock lalu didaftarkan sebagai appbar: app yang di-maximize berhenti tepat di
   * atas dock. Dicek ulang berkala (Explorer bisa restart / resolusi berubah).
   */
  private ensureDockArea(): void {
    if (this._mode !== 'lock' || !this.dock || this.dock.isDestroyed()) return
    const d = screen.getPrimaryDisplay()
    const hwnd = hwndOf(this.dock)
    if (this.appbarHwnd === hwnd) {
      // Masih berlaku? (area kerja harus berhenti di atas dock)
      const g = this.dockGeometry(d)
      if (d.workArea.y + d.workArea.height <= g.bar.y + 1) return
    } else if (this.dockGeometry(d).reserved) return // taskbar biasa (tidak auto-hide) sudah mencadangkan area
    else this.taskbarH = Math.max(0, d.bounds.y + d.bounds.height - (d.workArea.y + d.workArea.height))
    // Windows menaruh cadangan baru di atas taskbar, jadi yang diminta hanya sisanya: app berhenti tepat di atas dock.
    const need = DOCK_FALLBACK_H - this.taskbarH
    const g = { x: d.bounds.x, y: d.bounds.y + d.bounds.height - need, width: d.bounds.width, height: need }
    const phys = screen.dipToScreenRect(null, g)
    const first = this.appbarHwnd !== hwnd
    this.appbarHwnd = hwnd
    this.d.helper
      .appbar(hwnd, phys)
      .then((r) => {
        if (first) this.d.log(`dock dicadangkan sebagai appbar (${DOCK_FALLBACK_H} px): app yang di-maximize tidak lagi tertimpa dock${r ? ` [${r.join(',')}]` : ''}`)
        this.layoutDock()
      })
      .catch((e: Error) => {
        this.appbarHwnd = null
        // Dicoba ulang tiap ±2 dtk oleh timer; dicatat sekali saja.
        if (!this.reported.has('appbar')) {
          this.reported.add('appbar')
          this.d.log(`gagal mencadangkan area dock: ${e.message}`)
        }
      })
  }

  private releaseDockArea(): void {
    const h = this.appbarHwnd
    if (!h) return
    this.appbarHwnd = null
    void this.d.helper.appbarOff(h).catch(() => undefined)
    this.layoutDock()
  }

  private layoutDock(): void {
    if (!this.dock || this.dock.isDestroyed()) return
    const g = this.dockGeometry()
    // Panel terbuka: jendela dock memanjang sampai atas layar (transparan), panel tidak pernah terpotong.
    const h = this.popover ? g.bar.y - screen.getPrimaryDisplay().bounds.y + g.bar.height : g.bar.height
    this.dock.setBounds({ x: g.bar.x, y: g.bar.y + g.bar.height - h, width: g.bar.width, height: h })
  }

  private layout(): void {
    if (this._mode !== 'lock') return
    this.ensureBackdrops()
    this.layoutDock()
  }

  /** Dock membuka/menutup panel (jendela dock membesar ke atas selama panel terbuka). */
  setPopover(open: boolean): void {
    this.popover = open
    this.layoutDock()
  }

  private pillView: BreakPillView = 'penuh'
  /** Letak penanda sebelum disembunyikan, supaya muncul lagi di tempat yang sama. */
  private pillY: number | null = null

  /** Penuh / ringkas / sembunyi. Titik tengahnya tetap, jadi tidak "melompat"; saat sembunyi menempel di tepi atas. */
  setPillView(view: BreakPillView): void {
    const before = this.pillView
    this.pillView = view
    const p = this.pill
    if (!p || p.isDestroyed()) return
    const b = p.getBounds()
    const { width, height } = PILL_SIZE[view]
    const wa = screen.getDisplayMatching(b).workArea
    if (view === 'sembunyi' && before !== 'sembunyi') this.pillY = b.y
    const want = view === 'sembunyi' ? wa.y : before === 'sembunyi' ? (this.pillY ?? wa.y + PILL_TOP) : b.y
    const x = Math.round(Math.min(Math.max(b.x + b.width / 2 - width / 2, wa.x), wa.x + wa.width - width))
    p.setBounds({ x, y: Math.min(Math.max(want, wa.y), wa.y + wa.height - height), width, height })
    this.shapePill()
  }

  /** Windows menolak jendela setinggi pegangan (minimal ±38 px). Sisanya dipotong, supaya klik di bawahnya tetap tembus ke app lain. */
  private shapePill(): void {
    if (!this.pill || this.pill.isDestroyed()) return
    this.pill.setShape(this.pillView === 'sembunyi' ? [{ x: 0, y: 0, ...PILL_SIZE.sembunyi }] : [])
  }

  private showPill(): void {
    const wa = screen.getPrimaryDisplay().workArea
    if (!this.pill || this.pill.isDestroyed()) {
      // Langsung dibuat sesuai pilihan terakhir, supaya yang disembunyikan tidak sempat berkedip penuh dulu.
      this.pillView = this.d.breakPill()
      this.pillY = null
      const { width, height } = PILL_SIZE[this.pillView]
      this.pill = this.mk('breakpill', { width, height, x: Math.round(wa.x + wa.width / 2 - width / 2), y: this.pillView === 'sembunyi' ? wa.y : wa.y + PILL_TOP, transparent: true, alwaysOnTop: true, movable: true })
      this.pill.setAlwaysOnTop(true, 'screen-saver')
      this.shapePill()
    }
    const p = this.pill
    if (p.webContents.isLoading()) p.once('ready-to-show', () => this._mode === 'break' && p.showInactive())
    else p.showInactive()
  }

  // ------------------------------------------------------------------ fokus

  focusMain(): void {
    const m = this.d.mainWindow()
    if (!m || m.isDestroyed()) return
    if (m.isMinimized()) m.restore()
    m.show()
    m.focus()
    void this.d.helper.activateHwnd(hwndOf(m)).catch(() => false)
  }

  async activate(hwnd: string): Promise<void> {
    const self = [this.d.mainWindow(), ...this.d.browserWindows()].find((w) => w && !w.isDestroyed() && hwndOf(w) === hwnd)
    if (self) {
      if (self.isMinimized()) self.restore()
      self.show()
      self.focus()
    }
    await this.d.helper.activateHwnd(hwnd).catch(() => false)
    this.fgHwnd = hwnd
    this.lastAllowed = hwnd
    void this.refreshList()
  }

  private async guard(): Promise<void> {
    if (this._mode !== 'lock' || this.busy.guard) return
    this.busy.guard = true
    try {
      const fg = await this.d.helper.fgInfo()
      if (!fg) return
      const ctx = this.ctx()
      const chrome = this.chromeHwnds()
      const v = foregroundVerdict(fg, ctx)
      if (v.allow) {
        if (this.pendingFrames.size) this.pendingFrames.delete(fg.hwnd)
        if (!chrome.has(fg.hwnd)) {
          if (this.fgHwnd !== fg.hwnd) {
            this.fgHwnd = fg.hwnd
            this.markActive()
          }
          this.lastAllowed = fg.hwnd
          this.fullscreenCheck(fg)
        }
        return
      }
      if (v.shell) void this.d.helper.setTaskbar(false).catch(() => undefined)
      // Bingkai app UWP yang belum terhubung ke app aslinya: beri waktu 3 dtk sebelum dianggap asing.
      if (v.pending) {
        const since = this.pendingFrames.get(fg.hwnd) ?? Date.now()
        this.pendingFrames.set(fg.hwnd, since)
        if (Date.now() - since < 3000) return
      }
      const m = this.d.mainWindow()
      const main = m && !m.isDestroyed() ? hwndOf(m) : null
      // Desktop Windows di depan: biasanya karena jendela baru saja dikecilkan, jadi daftarnya dibaca ulang
      // (daftar yang tersimpan bisa terlambat 1 detik dan memunculkan jendela itu lagi).
      const open = v.shell ? await this.d.helper.windows() : this.cache
      const push = pushTarget({ shell: v.shell, main, mainMin: !!m && !m.isDestroyed() && m.isMinimized(), last: this.lastAllowed, open })
      if (push.to === 'desktop') return void (await this.showDesktop())
      if (!this.reported.has(fg.hwnd)) {
        this.reported.add(fg.hwnd)
        this.d.log(`jendela tidak diizinkan di depan: ${fg.exe} "${fg.title}" — ${v.reason}`)
      }
      if (push.to === 'main') this.focusMain()
      else await this.d.helper.activateHwnd(push.hwnd).catch(() => false)
    } catch {
      /* helper sedang restart */
    } finally {
      this.busy.guard = false
    }
  }

  /**
   * Semua jendela dikecilkan pengguna: yang tampil desktop Lockd dan dock. Fokus ditaruh di dock, supaya
   * ketikan (mis. Delete) tidak masuk ke ikon desktop Windows yang ada di baliknya.
   */
  private async showDesktop(): Promise<void> {
    if (this.dockHidden) this.setDockHidden(false)
    if (this.fgHwnd) {
      this.fgHwnd = null
      this.lastAllowed = null
      this.markActive()
    }
    if (this.dock && !this.dock.isDestroyed()) await this.d.helper.activateHwnd(hwndOf(this.dock)).catch(() => false)
  }

  /** App layar penuh (presentasi, video) tidak tertutup dock. */
  private fullscreenCheck(fg: WinInfo): void {
    if (!this.dock || this.dock.isDestroyed() || fg.max || fg.min) {
      if (this.dockHidden) this.setDockHidden(false)
      return
    }
    const d = screen.getPrimaryDisplay()
    const phys = screen.dipToScreenRect(null, d.bounds)
    const full = fg.x <= phys.x && fg.y <= phys.y && fg.x + fg.w >= phys.x + phys.width && fg.y + fg.h >= phys.y + phys.height
    if (full !== this.dockHidden) this.setDockHidden(full)
  }

  private setDockHidden(hidden: boolean): void {
    this.dockHidden = hidden
    if (!this.dock || this.dock.isDestroyed()) return
    if (hidden) this.dock.hide()
    else if (this._mode === 'lock') this.dock.showInactive()
  }

  // ------------------------------------------------------------------ daftar jendela

  async refreshList(): Promise<ShellWindowItem[]> {
    if (this._mode !== 'lock' || this.busy.list) return this.items
    this.busy.list = true
    try {
      const list = await this.d.helper.windows()
      for (const w of list) {
        // App UWP yang di-minimize kehilangan CoreWindow-nya: pakai hasil resolusi sebelumnya.
        if (w.cls === 'ApplicationFrameWindow') {
          if (w.rpid !== w.pid && w.exe) this.uwp.set(w.hwnd, { exe: w.exe, path: w.path })
          else {
            const c = this.uwp.get(w.hwnd)
            if (c) Object.assign(w, c)
          }
        }
      }
      this.cache = list
      const ctx = this.ctx()
      const main = this.d.mainWindow()
      const mainH = main && !main.isDestroyed() ? hwndOf(main) : ''
      const sw = switchable(list, ctx)
      const disabled = this.d.disabledApps()
      const items: ShellWindowItem[] = []
      for (const w of sw) {
        const self = ctx.selfHwnds.has(w.hwnd)
        const app = self ? null : appForExe(w.exe, disabled)
        items.push({
          hwnd: w.hwnd,
          title: w.title || app?.name || w.exe,
          name: self ? (w.hwnd === mainH ? PROFILE.app.name : 'Browser') : (app?.name ?? w.exe.replace(/\.exe$/i, '')),
          appId: app?.id ?? null,
          kind: self ? (w.hwnd === mainH ? 'main' : 'browser') : 'app',
          icon: self ? null : await this.d.launcher.iconFor(w.path),
          min: w.min,
          active: w.hwnd === this.fgHwnd
        })
      }
      this.items = items
      const key = JSON.stringify(items.map((i) => [i.hwnd, i.title, i.min, i.active, !!i.icon]))
      if (key !== this.itemsKey) {
        this.itemsKey = key
        this.d.broadcast('shell:windows', items)
      }
    } catch {
      /* helper restart */
    } finally {
      this.busy.list = false
    }
    return this.items
  }

  private markActive(): void {
    let changed = false
    this.items = this.items.map((i) => {
      const active = i.hwnd === this.fgHwnd
      if (active !== i.active) changed = true
      return { ...i, active }
    })
    if (changed) {
      this.itemsKey = ''
      void this.refreshList()
    }
  }

  private async checkExplorer(): Promise<void> {
    if (this._mode !== 'lock' || this.busy.explorer) return
    if (!this.cache.some((w) => w.exe.toLowerCase() === 'explorer.exe' && (w.cls === 'CabinetWClass' || w.cls === 'ExploreWClass'))) return
    this.busy.explorer = true
    try {
      for (const e of await this.d.helper.explorers()) {
        if (isBlockedExplorerLocation(e.path) || isBlockedExplorerLocation(e.url)) {
          await this.d.helper.winop('close', e.hwnd).catch(() => undefined)
          this.d.log(`File Explorer membuka lokasi terlarang (${e.path || e.url}) → ditutup`)
          this.d.notice(t('Control Panel & pengaturan sistem tidak bisa dibuka selama sesi'), 'warn')
        }
      }
    } catch {
      /* abaikan */
    } finally {
      this.busy.explorer = false
    }
  }

  // ------------------------------------------------------------------ tata jendela

  private targetHwnd(hwnd?: string | null): string | null {
    const h = hwnd || this.lastAllowed
    if (!h || this.chromeHwnds().has(h)) return null
    return h
  }

  private displayOf(hwnd: string): Display {
    const w = this.cache.find((x) => x.hwnd === hwnd)
    if (!w || w.min || w.x <= -30000) return screen.getPrimaryDisplay()
    const dip = screen.screenToDipRect(null, { x: w.x, y: w.y, width: Math.max(1, w.w), height: Math.max(1, w.h) })
    return screen.getDisplayMatching(dip)
  }

  async placeZone(hwnd: string, zone: [number, number, number, number]): Promise<void> {
    const area = this.usableArea(this.displayOf(hwnd))
    const r = screen.dipToScreenRect(null, zoneRect(area, zone))
    await this.d.helper.place(hwnd, r)
    this.lastAllowed = hwnd
    this.fgHwnd = hwnd
    void this.refreshList()
  }

  async snapLayout(layoutId: string, zoneIndex: number, hwnd?: string | null): Promise<void> {
    const h = this.targetHwnd(hwnd)
    if (!h) throw new Error(t('Pilih jendela dulu (klik jendelanya), lalu pilih tata letak'))
    const l = SNAP_LAYOUTS.find((x) => x.id === layoutId)
    const zone = l?.zones[zoneIndex]
    if (!zone) throw new Error(t('Tata letak tidak dikenal'))
    await this.placeZone(h, zone)
  }

  async snapArrow(dir: 'left' | 'right' | 'up' | 'down'): Promise<void> {
    if (this._mode !== 'lock') return
    const fg = await this.d.helper.fgInfo().catch(() => null)
    const h = fg && !this.chromeHwnds().has(fg.hwnd) && foregroundVerdict(fg, this.ctx()).allow ? fg.hwnd : this.targetHwnd()
    if (!h) return
    const a = arrowSnap(dir)
    if (a.kind === 'zone') await this.placeZone(h, a.zone)
    else if (a.kind === 'max') await this.d.helper.winop('max', h)
    else {
      const w = this.cache.find((x) => x.hwnd === h)
      await this.d.helper.winop(w?.max ? 'restore' : 'min', h)
    }
  }

  async winop(op: 'min' | 'max' | 'restore' | 'close', hwnd: string): Promise<void> {
    const self = [this.d.mainWindow(), ...this.d.browserWindows()].find((w) => w && !w.isDestroyed() && hwndOf(w) === hwnd)
    if (op === 'close') {
      if (self && self === this.d.mainWindow()) throw new Error(t('Jendela utama {short} tidak bisa ditutup selama sesi', { short: PROFILE.app.short }))
      if (self) self.close()
      else if (this.items.some((i) => i.hwnd === hwnd)) await this.d.helper.winop('close', hwnd)
    } else await this.d.helper.winop(op, hwnd)
    void this.refreshList()
  }

  /** Alt+F4 dari hook: tutup jendela aktif bila boleh. */
  async closeActive(): Promise<void> {
    if (this._mode !== 'lock') return
    const fg = await this.d.helper.fgInfo().catch(() => null)
    if (!fg || this.chromeHwnds().has(fg.hwnd)) return
    const main = this.d.mainWindow()
    if (main && !main.isDestroyed() && hwndOf(main) === fg.hwnd) {
      this.d.notice(t('Jendela utama {short} tidak bisa ditutup selama sesi', { short: PROFILE.app.short }), 'warn')
      return
    }
    if (!foregroundVerdict(fg, this.ctx()).allow) return
    await this.winop('close', fg.hwnd).catch(() => undefined)
  }

  // ------------------------------------------------------------------ Alt+Tab internal

  /**
   * Alt+Tab. Sinkron dan memakai daftar jendela yang sudah ada (diperbarui tiap detik), supaya ketukan
   * Alt+Tab yang cepat (Alt dilepas sebelum helper sempat membalas) tetap berpindah jendela dan
   * pengalih tidak tertinggal terbuka.
   */
  async altTab(dir: number): Promise<void> {
    if (this._mode !== 'lock') return
    if (!this.switcher) {
      const items = this.items.length >= 2 ? this.items : await this.refreshList()
      // Semua jendela dikecilkan: tidak ada yang di depan, jadi pilihan pertama = jendela pertama.
      const none = !this.fgHwnd && !items.some((i) => i.active)
      if (items.length < (none ? 1 : 2)) return
      if (this.switcher) return void this.altTab(dir) // Alt+Tab lain masuk selama menunggu
      // Jendela di depan dulu, lalu sisanya menurut urutan z-order.
      const front = this.fgHwnd ?? items.find((i) => i.active)?.hwnd
      const ordered = [...items].sort((a, b) => Number(b.hwnd === front) - Number(a.hwnd === front))
      this.switcher = { items: ordered, index: dir > 0 ? (none ? 0 : 1) : ordered.length - 1 }
      if (this.altReleased) {
        // Alt sudah dilepas sebelum daftar siap → langsung pindah tanpa menampilkan pengalih.
        this.altReleased = false
        return this.altUp(true)
      }
      this.showSwitcher()
    } else {
      const n = this.switcher.items.length
      this.switcher.index = (this.switcher.index + dir + n) % n
    }
    this.sendSwitcher()
  }

  async altUp(commit: boolean): Promise<void> {
    const s = this.switcher
    if (!s) {
      // Alt dilepas saat altTab masih menunggu daftar jendela.
      this.altReleased = commit
      setTimeout(() => (this.altReleased = false), 1500)
      return
    }
    this.switcher = null
    this.hideSwitcher()
    if (commit) {
      const t = s.items[s.index]
      this.d.log(`Alt+Tab → ${t.name} "${t.title}"`)
      await this.activate(t.hwnd)
    }
  }

  private showSwitcher(): void {
    // Seluas area kerja (transparan & klik tembus): panel di dalamnya menyesuaikan jumlah jendela,
    // jadi tidak pernah terpotong walau jendelanya banyak atau judulnya panjang.
    const bounds = screen.getPrimaryDisplay().workArea
    if (!this.switcherWin || this.switcherWin.isDestroyed()) {
      this.switcherWin = this.mk('switcher', { ...bounds, focusable: false, transparent: true, alwaysOnTop: true })
      this.switcherWin.setAlwaysOnTop(true, 'screen-saver')
      this.switcherWin.setIgnoreMouseEvents(true)
      this.switcherWin.webContents.once('did-finish-load', () => this.sendSwitcher())
    }
    this.switcherWin.setBounds(bounds)
    this.switcherWin.showInactive()
  }

  private sendSwitcher(): void {
    if (this.switcherWin && !this.switcherWin.isDestroyed() && this.switcher) this.switcherWin.webContents.send('switcher:state', this.switcher)
  }

  private hideSwitcher(): void {
    if (this.switcherWin && !this.switcherWin.isDestroyed()) this.switcherWin.hide()
  }

  /** Untuk demo/pengujian: status ringkas. */
  debug(): Record<string, unknown> {
    return { mode: this._mode, lastAllowed: this.lastAllowed, fg: this.fgHwnd, items: this.items.length, dockHidden: this.dockHidden }
  }
}
