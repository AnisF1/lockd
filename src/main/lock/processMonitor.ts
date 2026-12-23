import { PROCESS_KILL_ENABLED, PROCESS_MONITOR_INTERVAL_MS } from '../../shared/config'
import { decideProcess } from '../../shared/processPolicy'
import { fileFromCommandLine } from '../library/externalFiles'
import type { HelperClient, HelperProc } from './helperClient'

/** Browser luar yang biasa dibuka Word/Outlook/Zoom saat tautan diklik. */
export const EXTERNAL_BROWSERS = new Set(['chrome.exe', 'msedge.exe', 'firefox.exe', 'brave.exe', 'opera.exe', 'opera_gx.exe', 'vivaldi.exe', 'iexplore.exe', 'arc.exe'])

/** Ambil URL http(s) dari baris perintah browser utama; null untuk subproses (--type=) atau tanpa URL. */
export function urlFromCommandLine(cmd: string): string | null {
  if (!cmd || /\s--type=/.test(cmd)) return null
  const m = cmd.match(/https?:\/\/[^\s"']+/i)
  return m ? m[0] : null
}

export interface BrowserForward {
  /** Baca baris perintah sebuah proses (null bila gagal). */
  commandLine: (pid: number) => Promise<string | null>
  /** Buka URL di browser Lockd (tetap lewat filter situs). */
  open: (url: string) => void
  /** Buka file lokal (PDF/HTML/TXT yang dibuka dari File Explorer) di penampil materi Lockd. */
  openFile?: (path: string) => void
}

export interface MonitorAction {
  ts: number
  pid: number
  name: string
  action: 'kill' | 'hide-window'
  reason: string
  executed: boolean
}

// Process monitor (aturan safety #3). Di build dev: HANYA melapor (tidak membunuh, tidak
// menyembunyikan apa pun). Di production: kill untuk blocklist/jendela asing; jendela proses
// sistem disembunyikan (bukan dibunuh) dan ditampilkan lagi saat kunci dilepas.
export class ProcessMonitor {
  private timer: NodeJS.Timeout | null = null
  private running = false
  private reported = new Set<string>()
  private hidden = new Set<number>()
  /** Kunci sedang dilepas: pemindaian yang masih berjalan tidak boleh lagi menutup atau menyembunyikan apa pun. */
  private halted = false
  readonly actions: MonitorAction[] = []

  constructor(
    private readonly helper: HelperClient,
    private readonly getSelfPids: () => Set<number>,
    private readonly getAllowApps: () => string[],
    private readonly log: (m: string) => void,
    private readonly killEnabled = PROCESS_KILL_ENABLED,
    private readonly getAllowExplorer: () => boolean = () => true,
    private readonly forward: BrowserForward | null = null
  ) {}

  /** PID browser yang sudah ada saat monitor mulai: tidak pernah diteruskan (milik pengguna sebelum sesi). */
  private baseline: Set<number> | null = null
  private inspected = new Set<number>()
  private lastForward = { url: '', at: 0 }

  /** Tautan dari Word/Outlook/Zoom membuka browser luar; teruskan URL-nya ke browser Lockd. File lokal (PDF dari File Explorer) dibuka di penampil materi. */
  private async forwardBrowser(p: HelperProc): Promise<void> {
    if (!this.forward || !EXTERNAL_BROWSERS.has(p.name.toLowerCase())) return
    if (this.baseline?.has(p.pid) || this.inspected.has(p.pid)) return
    this.inspected.add(p.pid)
    const cmd = await this.forward.commandLine(p.pid).catch(() => null)
    const file = cmd && this.forward.openFile ? fileFromCommandLine(cmd) : null
    if (file) {
      const now = Date.now()
      if (file === this.lastForward.url && now - this.lastForward.at < 5000) return
      this.lastForward = { url: file, at: now }
      this.log(`file dari File Explorer dibuka di Lockd: ${file.slice(0, 200)}`)
      this.forward.openFile!(file)
      return
    }
    const url = cmd ? urlFromCommandLine(cmd) : null
    if (!url) return
    const now = Date.now()
    if (url === this.lastForward.url && now - this.lastForward.at < 5000) return
    this.lastForward = { url, at: now }
    this.log(`tautan dari aplikasi lain diteruskan ke browser Lockd: ${url.slice(0, 200)}`)
    this.forward.open(url)
  }

  start(): void {
    if (this.timer) return
    this.halted = false
    this.log(`process monitor aktif (mode: ${this.killEnabled ? 'TINDAK' : 'LAPOR SAJA (dev)'})`)
    this.timer = setInterval(() => void this.scan(), PROCESS_MONITOR_INTERVAL_MS)
    void this.scan()
  }

  async stop(): Promise<void> {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.halted = true
    // Kembalikan jendela sistem yang tadi disembunyikan.
    for (const hwnd of this.hidden) {
      try {
        await this.helper.request('show', String(hwnd)).catch(() => undefined)
      } catch {}
    }
    this.hidden.clear()
    this.baseline = null
    this.inspected.clear()
  }

  async scan(): Promise<MonitorAction[]> {
    if (this.running) return []
    this.running = true
    const done: MonitorAction[] = []
    try {
      const procs: HelperProc[] = await this.helper.procs()
      const ctx = { selfPids: this.getSelfPids(), allowApps: this.getAllowApps(), allowExplorer: this.getAllowExplorer(), windowsDir: process.env.SystemRoot || 'C:\\Windows' }
      if (!this.baseline) this.baseline = new Set(procs.filter((p) => EXTERNAL_BROWSERS.has(p.name.toLowerCase())).map((p) => p.pid))
      for (const p of procs) {
        const d = decideProcess(p, ctx)
        if (d.action === 'allow') continue
        // Baca URL sebelum proses dihentikan (di dev proses tidak dihentikan, hanya diteruskan).
        if (d.action === 'kill') await this.forwardBrowser(p)
        if (this.halted) break
        const act: MonitorAction = { ts: Date.now(), pid: p.pid, name: p.name, action: d.action, reason: d.reason, executed: false }
        if (this.killEnabled) {
          try {
            if (d.action === 'kill') {
              process.kill(p.pid)
              act.executed = true
            } else {
              for (const h of p.hwnds ?? []) {
                if (this.halted) break
                this.hidden.add(h)
                await this.helper.hideWindow(h)
              }
              act.executed = true
            }
          } catch (e) {
            this.log(`gagal ${d.action} ${p.name} (${p.pid}): ${(e as Error).message}`)
          }
          this.log(`${act.executed ? 'DITINDAK' : 'GAGAL'}: ${d.action} ${p.name} pid=${p.pid} — ${d.reason}`)
        } else {
          const key = `${p.pid}:${d.action}`
          if (!this.reported.has(key)) {
            this.reported.add(key)
            this.log(`[dev, tidak ditindak] akan ${d.action}: ${p.name} pid=${p.pid} — ${d.reason}`)
          }
        }
        done.push(act)
      }
      this.actions.push(...done.filter((a) => a.executed || !this.killEnabled))
      if (this.actions.length > 500) this.actions.splice(0, this.actions.length - 500)
    } catch (e) {
      this.log(`scan gagal: ${(e as Error).message}`)
    } finally {
      this.running = false
    }
    return done
  }
}
