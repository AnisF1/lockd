import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { writeFileSafe } from '../safeFile'
import type { LockController } from '../sessionService'
import type { HelperClient } from './helperClient'
import type { ProcessMonitor } from './processMonitor'
import type { RestoreReport, SnapshotManager } from './snapshot'

export interface RelaunchCommand {
  exe: string
  args: string[]
  cwd: string
}

export function quoteArgs(args: string[]): string {
  return args.map((a) => (/[\s"]/.test(a) ? `"${a.replace(/"/g, '\\"')}"` : a)).join(' ')
}

export function commandLine(cmd: RelaunchCommand, extra: string[] = []): string {
  return `"${cmd.exe}"${cmd.args.length || extra.length ? ' ' + quoteArgs([...cmd.args, ...extra]) : ''}`
}

/** Status sesi yang dibaca watchdog (file JSON kecil). Tidak pernah gagal keras: kunci harus tetap bisa dipasang dan dilepas. */
export function writeSessionState(file: string, active: boolean, log: (m: string) => void = () => {}): void {
  try {
    writeFileSafe(file, JSON.stringify({ active, pid: process.pid, updatedAt: Date.now() }))
  } catch (e) {
    log(`status sesi gagal ditulis: ${(e as Error).message}`)
  }
}

/** Event dari PEMULIHAN_SISTEM.bat. Dibaca sekali lalu dihapus. */
export function takeRecoveryEvents(dir: string): Array<{ ts: number }> {
  if (!existsSync(dir)) return []
  const out: Array<{ ts: number }> = []
  for (const f of readdirSync(dir)) {
    if (!f.endsWith('.json')) continue
    const p = join(dir, f)
    try {
      const j = JSON.parse(readFileSync(p, 'utf8').replace(/^﻿/, ''))
      out.push({ ts: Number(j.ts) || Date.now() })
    } catch {
      out.push({ ts: Date.now() })
    }
    try {
      unlinkSync(p)
    } catch {}
  }
  return out
}

/** Bagian shell yang dipakai LockManager (lihat shell/shell.ts). */
export interface ShellLike {
  enter(): void
  exit(): void
  setBreak(on: boolean): void
}

// Menggabungkan semua lapisan kunci. Urutan engage: snapshot → registry/autostart/taskbar →
// hook → shell → process monitor → watchdog. Release dibalik, diakhiri verifikasi snapshot.
export class LockManager implements LockController {
  private engaged = false
  private onBreak = false
  private watchdogPid: number | null = null
  private watchdogTimer: NodeJS.Timeout | null = null
  private last: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly o: {
      snapshot: SnapshotManager
      helper: HelperClient
      shell: ShellLike
      monitor: ProcessMonitor
      helperExe: string
      stateFile: string
      relaunch: RelaunchCommand
      watchdogLog: string
      log: (m: string) => void
    }
  ) {}

  get isEngaged(): boolean {
    return this.engaged
  }

  /**
   * Pasang, jeda, dan lepas kunci berjalan satu per satu. Di laptop pelan satu langkah bisa memakan beberapa detik;
   * tanpa antrean, langkah lama yang baru selesai bisa membatalkan yang baru. Langkah yang macet dilewati setelah 20 detik,
   * supaya kunci selalu bisa dilepas.
   */
  private inTurn<T>(fn: () => Promise<T>): Promise<T> {
    let timer: NodeJS.Timeout | undefined
    const before = Promise.race([this.last, new Promise((r) => (timer = setTimeout(r, 20_000)))]).finally(() => clearTimeout(timer))
    const mine = before.then(fn)
    this.last = mine.catch(() => undefined)
    return mine
  }

  engage(): Promise<void> {
    return this.inTurn(() => this.doEngage())
  }

  setBreak(on: boolean): Promise<void> {
    return this.inTurn(() => this.doSetBreak(on))
  }

  release(): Promise<{ ok: boolean; diffs: string[] }> {
    return this.inTurn(() => this.doRelease())
  }

  private async doEngage(): Promise<void> {
    const { o } = this
    writeSessionState(o.stateFile, true, o.log)
    if (!this.engaged) {
      try {
        const steps = await o.snapshot.applyLock({ autostart: true, hideTaskbar: true })
        o.log(`engage: ${steps.join(', ')}`)
      } catch (e) {
        // Mis. snapshot tidak bisa ditulis. Lapisan lain tetap dipasang.
        o.log(`engage: perubahan sistem gagal: ${(e as Error).message}`)
      }
    }
    this.engaged = true
    const guard = (label: string, fn: () => void): void => {
      try {
        fn()
      } catch (e) {
        o.log(`engage: ${label} gagal: ${(e as Error).message}`)
      }
    }
    guard('helper', () => o.helper.start())
    await o.helper.setBlocking(true).catch((e) => o.log(`hook gagal: ${(e as Error).message}`))
    this.onBreak = false
    guard('shell', () => o.shell.enter())
    guard('monitor', () => o.monitor.start())
    guard('watchdog', () => this.startWatchdog())
  }

  /** Istirahat: hook, penjaga jendela, process monitor, dan taskbar tersembunyi dijeda.
   *  Snapshot, autostart, dan watchdog tetap (mati/reboot saat istirahat tetap melanjutkan sesi). */
  private async doSetBreak(on: boolean): Promise<void> {
    const { o } = this
    if (!this.engaged || on === this.onBreak) return
    this.onBreak = on
    if (on) {
      await o.monitor.stop()
      await o.helper.setBlocking(false).catch((e) => o.log(`hook off gagal: ${(e as Error).message}`))
      try {
        o.shell.setBreak(true)
      } catch (e) {
        o.log(`shell istirahat gagal: ${(e as Error).message}`)
      }
      o.log('istirahat: kunci dijeda')
    } else {
      await o.helper.setBlocking(true).catch((e) => o.log(`hook on gagal: ${(e as Error).message}`))
      try {
        o.shell.setBreak(false)
      } catch (e) {
        o.log(`shell kunci ulang gagal: ${(e as Error).message}`)
      }
      o.monitor.start()
      o.log('istirahat selesai: terkunci lagi')
    }
  }

  get breakActive(): boolean {
    return this.onBreak
  }

  private async doRelease(): Promise<{ ok: boolean; diffs: string[] }> {
    const { o } = this
    writeSessionState(o.stateFile, false, o.log)
    this.stopWatchdog()
    await o.monitor.stop()
    await o.helper.setBlocking(false).catch(() => undefined)
    try {
      o.shell.exit()
    } catch (e) {
      o.log(`shell exit gagal: ${(e as Error).message}`)
    }
    this.engaged = false
    this.onBreak = false
    const rep = await this.restore()
    o.helper.rest()
    o.log(`release: ok=${rep.ok} ${rep.steps.join('; ')} ${rep.diffs.length ? 'DIFF: ' + rep.diffs.join(', ') : '(persis seperti snapshot)'}`)
    return { ok: rep.ok, diffs: rep.diffs }
  }

  async recoverIfNeeded(): Promise<{ ok: boolean; restored: boolean; diffs: string[] }> {
    writeSessionState(this.o.stateFile, false, this.o.log)
    if (!this.o.snapshot.hasSnapshot()) return { ok: true, restored: false, diffs: [] }
    this.o.log('startup: snapshot tertinggal tanpa sesi aktif → memulihkan sistem')
    const rep = await this.restore()
    return { ok: rep.ok, restored: rep.restored, diffs: rep.diffs }
  }

  /** Kegagalan memulihkan dilaporkan, bukan dilempar: snapshot tetap ada dan dicoba lagi saat app dibuka berikutnya. */
  private async restore(): Promise<RestoreReport> {
    try {
      return await this.o.snapshot.restore()
    } catch (e) {
      const msg = (e as Error).message
      this.o.log(`pemulihan gagal: ${msg}`)
      return { ok: false, restored: false, diffs: [msg], steps: [] }
    }
  }

  // ---------------------------------------------------------------- watchdog

  private startWatchdog(): void {
    if (this.watchdogTimer) return
    this.spawnWatchdog()
    // Saling mengawasi: kalau watchdog dimatikan, main menyalakannya lagi.
    this.watchdogTimer = setInterval(() => {
      if (this.watchdogPid == null || !alive(this.watchdogPid)) {
        this.o.log('watchdog tidak berjalan → dinyalakan lagi')
        this.spawnWatchdog()
      }
    }, 2000)
  }

  private spawnWatchdog(): void {
    const { o } = this
    const argsb64 = Buffer.from(quoteArgs([...o.relaunch.args, '--resumed']), 'utf8').toString('base64')
    const child = spawn(
      o.helperExe,
      ['watchdog', '--parent', String(process.pid), '--state', o.stateFile, '--exe', o.relaunch.exe, '--argsb64', argsb64, '--cwd', o.relaunch.cwd, '--log', o.watchdogLog],
      { detached: true, stdio: 'ignore', windowsHide: true }
    )
    child.on('error', (e) => o.log(`watchdog gagal dijalankan: ${e.message}`))
    child.unref()
    this.watchdogPid = child.pid ?? null
    if (child.pid) o.log(`watchdog pid=${child.pid}`)
  }

  private stopWatchdog(): void {
    if (this.watchdogTimer) clearInterval(this.watchdogTimer)
    this.watchdogTimer = null
    if (this.watchdogPid != null) {
      try {
        process.kill(this.watchdogPid)
      } catch {}
    }
    this.watchdogPid = null
  }

  get watchdog(): number | null {
    return this.watchdogPid
  }
}

function alive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}
