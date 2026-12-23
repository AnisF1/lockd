import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { EventEmitter } from 'node:events'
import { existsSync } from 'node:fs'
import { createInterface } from 'node:readline'
import type { ProcInfo } from '../../shared/types'
import type { WinInfo } from '../../shared/windowPolicy'

export interface HelperProc extends ProcInfo {
  hwnds?: number[]
}

/** Di luar sesi, helper yang tidak dipakai selama ini dihentikan (hemat satu proses dan ±20 MB memori). */
const REST_MS = 15_000

// Klien untuk fortress-helper.exe mode "agent" (keyboard hook + enumerasi jendela).
// Helper keluar sendiri kalau proses ini mati, sehingga hook tidak pernah tertinggal.
// Selama sesi (start sampai rest) helper selalu hidup; di luar itu dinyalakan oleh permintaan pertama.
export class HelperClient extends EventEmitter {
  private child: ChildProcessWithoutNullStreams | null = null
  private seq = 0
  private pending = new Map<number, { resolve: (v: Record<string, unknown>) => void; reject: (e: Error) => void; timer: NodeJS.Timeout }>()
  private wantBlocking = false
  private stopped = false
  private keep = false
  private restTimer: NodeJS.Timeout | undefined
  /** Berapa kali berturut-turut helper mati sebelum sempat berjalan 5 detik. */
  private fails = 0

  constructor(
    private readonly exe: string,
    private readonly log: (m: string) => void,
    private readonly restMs = REST_MS
  ) {
    super()
  }

  get pid(): number | null {
    return this.child?.pid ?? null
  }

  /** Berkas helper ada dan tidak gagal terus saat dijalankan. */
  get ok(): boolean {
    return existsSync(this.exe) && this.fails < 2
  }

  /** Sesi dimulai: helper harus hidup terus, dan dinyalakan lagi bila mati. */
  start(): void {
    this.keep = true
    clearTimeout(this.restTimer)
    this.spawn()
  }

  /** Sesi selesai: helper boleh berhenti bila sudah tidak dipakai. */
  rest(): void {
    this.keep = false
    this.wantBlocking = false
    this.armRest()
  }

  private armRest(): void {
    clearTimeout(this.restTimer)
    if (this.keep || !this.child) return
    this.restTimer = setTimeout(() => {
      if (this.pending.size) return this.armRest()
      this.end()
    }, this.restMs)
    this.restTimer.unref()
  }

  private spawn(): void {
    if (this.child || this.stopped) return
    const child = spawn(this.exe, ['agent', '--parent', String(process.pid)], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    this.child = child
    const born = Date.now()
    const rl = createInterface({ input: child.stdout })
    rl.on('line', (line) => this.onLine(line))
    child.stderr.on('data', (d) => this.log(`helper stderr: ${String(d).trim()}`))
    // Pipa yang putus saat helper mati sudah ditangani 'exit'; tanpa pendengar ini Node menganggapnya error fatal.
    child.stdin.on('error', () => undefined)
    child.on('error', (e) => {
      this.log(`helper gagal dijalankan: ${e.message}`)
      if (child.pid === undefined) this.gone(child, born)
    })
    child.on('exit', (code) => {
      this.log(`helper keluar (code ${code})`)
      this.gone(child, born)
    })
  }

  private gone(child: ChildProcessWithoutNullStreams, born: number): void {
    if (this.child !== child) return
    this.child = null
    for (const [, p] of this.pending) {
      clearTimeout(p.timer)
      p.reject(new Error('helper keluar'))
    }
    this.pending.clear()
    if (this.stopped || !this.keep) return void (this.fails = Date.now() - born < 1000 ? this.fails + 1 : 0)
    // Dihentikan paksa saat sesi berjalan → nyalakan lagi segera. Yang langsung mati terus (mis. diblokir antivirus)
    // dicoba makin jarang, sampai tiap 5 detik, supaya tidak menghabiskan CPU.
    this.fails = Date.now() - born < 5000 ? this.fails + 1 : 0
    setTimeout(() => this.restart(), Math.min(5000, 500 * 2 ** Math.max(0, this.fails - 1)))
  }

  private restart(): void {
    if (this.stopped || this.child || !this.keep) return
    this.log('helper dijalankan ulang')
    this.spawn()
    if (this.wantBlocking) void this.setBlocking(true).catch(() => {})
  }

  /** App ditutup. */
  stop(): void {
    this.stopped = true
    clearTimeout(this.restTimer)
    this.end()
  }

  private end(): void {
    const c = this.child
    if (!c) return
    this.child = null // permintaan berikutnya memakai proses baru, bukan yang sedang berhenti ini
    try {
      c.stdin.end()
    } catch {}
    setTimeout(() => {
      try {
        if (c.exitCode === null) c.kill()
      } catch {}
    }, 1500)
  }

  private onLine(line: string): void {
    let msg: Record<string, unknown>
    try {
      msg = JSON.parse(line)
    } catch {
      return
    }
    if (typeof msg.id === 'number') {
      const p = this.pending.get(msg.id)
      if (p) {
        clearTimeout(p.timer)
        this.pending.delete(msg.id)
        if (msg.ok) p.resolve(msg)
        else p.reject(new Error(String(msg.error)))
      }
      return
    }
    if (msg.ev === 'blocked') this.emit('blocked', String(msg.combo))
    else if (msg.ev === 'snap') this.emit('snap', String(msg.dir))
    else if (msg.ev === 'alttab') this.emit('alttab', Number(msg.dir) < 0 ? -1 : 1)
    else if (msg.ev === 'altup') this.emit('altup')
    else if (msg.ev === 'altcancel') this.emit('altcancel')
    else if (msg.ev === 'altf4') this.emit('altf4')
    else if (msg.ev === 'winpass') this.emit('winpass', String(msg.combo))
    else if (msg.ev === 'emergency') this.emit('emergency')
    else if (msg.ev === 'ready') this.emit('ready')
  }

  request(cmd: string, arg = '', timeoutMs = 5000): Promise<Record<string, unknown>> {
    if (!this.keep) this.spawn() // selama sesi, restart() yang mengatur jeda coba-ulangnya
    if (!this.child) return Promise.reject(new Error('helper tidak berjalan'))
    this.armRest()
    const id = ++this.seq
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`helper timeout: ${cmd}`))
      }, timeoutMs)
      this.pending.set(id, { resolve, reject, timer })
      this.child!.stdin.write(`${id} ${cmd}${arg ? ' ' + arg : ''}\n`)
    })
  }

  async setBlocking(on: boolean): Promise<void> {
    this.wantBlocking = on
    await this.request('block', on ? '1' : '0')
  }

  async procs(): Promise<HelperProc[]> {
    const r = await this.request('procs', '', 8000)
    return r.procs as HelperProc[]
  }

  async foreground(): Promise<{ pid: number; hwnd: number }> {
    const r = await this.request('foreground')
    return { pid: Number(r.pid), hwnd: Number(r.hwnd) }
  }

  async hideWindow(hwnd: number): Promise<void> {
    await this.request('hide', String(hwnd))
  }

  async closeWindow(hwnd: number): Promise<void> {
    await this.request('close', String(hwnd))
  }

  async activateHwnd(hwnd: string): Promise<boolean> {
    const r = await this.request('activateHwnd', hwnd)
    return r.activated === true
  }

  async activate(pid: number): Promise<boolean> {
    const r = await this.request('activate', String(pid))
    return r.activated === true
  }

  async windows(): Promise<WinInfo[]> {
    const r = await this.request('windows', '', 6000)
    return r.windows as WinInfo[]
  }

  async fgInfo(): Promise<WinInfo | null> {
    const r = await this.request('fginfo', '', 3000)
    return (r.win as WinInfo | null) ?? null
  }

  async explorers(): Promise<Array<{ hwnd: string; path: string; url: string }>> {
    const r = await this.request('explorers', '', 6000)
    return r.explorers as Array<{ hwnd: string; path: string; url: string }>
  }

  /** Kotak dalam piksel fisik. */
  async place(hwnd: string, r: { x: number; y: number; width: number; height: number }): Promise<boolean> {
    if (!/^\d+$/.test(hwnd)) throw new Error('hwnd tidak valid')
    const res = await this.request('place', `${hwnd} ${Math.round(r.x)} ${Math.round(r.y)} ${Math.round(r.width)} ${Math.round(r.height)}`)
    return res.placed === true
  }

  async winop(op: 'min' | 'max' | 'restore' | 'close', hwnd: string): Promise<void> {
    if (!/^\d+$/.test(hwnd)) throw new Error('hwnd tidak valid')
    await this.request('winop', `${op} ${hwnd}`)
  }

  async setTaskbar(visible: boolean): Promise<void> {
    await this.request('taskbar', visible ? 'show' : 'hide')
  }

  /** Daftarkan jendela sebagai appbar di tepi bawah (kotak dalam piksel fisik): Windows mencadangkan area itu. */
  async appbar(hwnd: string, r: { x: number; y: number; width: number; height: number }): Promise<number[] | null> {
    if (!/^\d+$/.test(hwnd)) throw new Error('hwnd tidak valid')
    const res = await this.request('appbar', `${hwnd} ${Math.round(r.x)} ${Math.round(r.y)} ${Math.round(r.x + r.width)} ${Math.round(r.y + r.height)}`)
    return Array.isArray(res.rect) ? (res.rect as number[]) : null
  }

  async appbarOff(hwnd: string): Promise<void> {
    if (!/^\d+$/.test(hwnd)) throw new Error('hwnd tidak valid')
    await this.request('appbarOff', hwnd)
  }
}
