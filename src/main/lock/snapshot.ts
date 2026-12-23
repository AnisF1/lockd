import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, unlinkSync } from 'node:fs'
import { join } from 'node:path'
import { writeFileSafe } from '../safeFile'
import type { RegValue, SystemPorts } from './ports'

// Aturan safety #1: setiap perubahan sistem dicatat nilai aslinya di snapshot.json SEBELUM
// diubah, dan dipulihkan dari snapshot itu (sesi selesai, darurat, crash, start ulang).
// Snapshot TIDAK PERNAH ditimpa selama masih ada: kalau app crash saat terkunci, snapshot
// lama (nilai asli) tetap jadi acuan, bukan nilai yang sudah kita ubah.

export const POLICY_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System'
export const RUN_KEY = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'

export interface LockTargets {
  runValueName: string
  taskName: string
  autostartCommand: string
}

export interface SnapshotValue {
  key: string
  name: string
  value: RegValue | null
}

export interface SnapshotFile {
  version: 1
  createdAt: number
  keys: Array<{ key: string; existed: boolean }>
  values: SnapshotValue[]
  task: { name: string; existed: boolean }
  shell: { explorerRunning: boolean; taskbarVisible: boolean }
}

export interface RestoreReport {
  ok: boolean
  restored: boolean
  diffs: string[]
  steps: string[]
}

export type LogFn = (msg: string) => void

export class SnapshotManager {
  readonly file: string

  constructor(
    private readonly dir: string,
    private readonly ports: SystemPorts,
    private readonly targets: LockTargets,
    private readonly log: LogFn = () => {}
  ) {
    mkdirSync(dir, { recursive: true })
    this.file = join(dir, 'snapshot.json')
  }

  hasSnapshot(): boolean {
    return existsSync(this.file)
  }

  read(): SnapshotFile | null {
    if (!this.hasSnapshot()) return null
    try {
      const s = JSON.parse(readFileSync(this.file, 'utf8')) as SnapshotFile
      if (Array.isArray(s.values) && Array.isArray(s.keys) && s.task && s.shell) return s
    } catch {
      /* rusak, mis. laptop mati saat menulis */
    }
    this.log('snapshot tidak terbaca → memakai keadaan bawaan Windows')
    return this.windowsDefault()
  }

  /** Keadaan Windows yang wajar, dipakai bila snapshot rusak: laptop tidak boleh tertinggal dalam keadaan terkunci. */
  private windowsDefault(): SnapshotFile {
    return {
      version: 1,
      createdAt: 0,
      keys: [],
      values: this.managedValues().map((v) => ({ ...v, value: null })),
      task: { name: this.targets.taskName, existed: false },
      shell: { explorerRunning: true, taskbarVisible: true }
    }
  }

  private managedValues(): Array<{ key: string; name: string }> {
    return [
      { key: POLICY_KEY, name: 'DisableTaskMgr' },
      { key: POLICY_KEY, name: 'DisableLockWorkstation' },
      { key: RUN_KEY, name: this.targets.runValueName }
    ]
  }

  /** Buat snapshot bila belum ada. Mengembalikan snapshot yang berlaku. */
  async ensureSnapshot(): Promise<SnapshotFile> {
    const existing = this.read()
    if (existing) {
      this.log('snapshot: memakai snapshot yang sudah ada (tidak ditimpa)')
      return existing
    }
    const r = this.ports.registry
    const values: SnapshotValue[] = []
    for (const v of this.managedValues()) values.push({ ...v, value: await r.read(v.key, v.name) })
    const snap: SnapshotFile = {
      version: 1,
      createdAt: Date.now(),
      keys: [
        { key: POLICY_KEY, existed: await r.keyExists(POLICY_KEY) },
        { key: RUN_KEY, existed: await r.keyExists(RUN_KEY) }
      ],
      values,
      task: { name: this.targets.taskName, existed: await this.ports.tasks.exists(this.targets.taskName) },
      shell: { explorerRunning: await this.ports.shell.explorerRunning(), taskbarVisible: await this.ports.shell.taskbarVisible() }
    }
    writeFileSafe(this.file, JSON.stringify(snap, null, 2))
    this.log(`snapshot: dibuat ${JSON.stringify(snap.values.map((v) => [v.name, v.value?.data ?? null]))}`)
    return snap
  }

  /**
   * Terapkan perubahan sistem untuk mode kunci. Idempoten dan best-effort: satu langkah yang gagal
   * (mis. key Policies yang hanya bisa ditulis admin) dicatat lalu dilewati, tidak membatalkan
   * lapisan kunci lain (hook, kiosk, monitor proses, watchdog).
   */
  async applyLock(opts: { autostart: boolean; hideTaskbar: boolean }): Promise<string[]> {
    await this.ensureSnapshot()
    const r = this.ports.registry
    const steps: string[] = []
    const step = async (label: string, fn: () => Promise<unknown>): Promise<boolean> => {
      try {
        await fn()
        steps.push(label)
        return true
      } catch (e) {
        const msg = (e as Error).message
        steps.push(`${label} GAGAL${/access is denied|akses ditolak/i.test(msg) ? ' (butuh hak admin)' : ''}: ${msg.trim().split(/\r?\n/)[0]}`)
        return false
      }
    }
    await step('DisableTaskMgr=1', () => r.write(POLICY_KEY, 'DisableTaskMgr', { type: 'REG_DWORD', data: '1' }))
    await step('DisableLockWorkstation=1', () => r.write(POLICY_KEY, 'DisableLockWorkstation', { type: 'REG_DWORD', data: '1' }))
    if (opts.autostart) {
      await step(`Run\\${this.targets.runValueName}`, () => r.write(RUN_KEY, this.targets.runValueName, { type: 'REG_SZ', data: this.targets.autostartCommand }))
      if (!(await this.ports.tasks.exists(this.targets.taskName))) {
        await step(`Task ${this.targets.taskName}`, async () => {
          const t = await this.ports.tasks.create(this.targets.taskName, this.targets.autostartCommand)
          if (!t.ok) throw new Error(t.error ?? 'nggak diketahui')
        })
      }
    }
    if (opts.hideTaskbar) await step('taskbar disembunyikan', () => this.ports.shell.setTaskbarVisible(false))
    this.log(`lock: ${steps.join(', ')}`)
    return steps
  }

  /** Kembalikan semua nilai persis seperti snapshot, lalu verifikasi. */
  async restore(): Promise<RestoreReport> {
    const snap = this.read()
    if (!snap) return { ok: true, restored: false, diffs: [], steps: ['tidak ada snapshot (sistem tidak pernah diubah)'] }
    const r = this.ports.registry
    const steps: string[] = []
    // Satu langkah yang gagal tidak menghentikan langkah lain; diff() di bawah melaporkan yang belum pulih.
    const step = async (label: string, fn: () => Promise<unknown>): Promise<void> => {
      try {
        await fn()
        steps.push(label)
      } catch (e) {
        steps.push(`${label} GAGAL: ${(e as Error).message.trim().split(/\r?\n/)[0]}`)
      }
    }
    for (const v of snap.values) {
      try {
        const cur = await r.read(v.key, v.name)
        if (sameValue(cur, v.value)) {
          steps.push(`${v.name} sudah sesuai snapshot`)
          continue
        }
        if (v.value) {
          await r.write(v.key, v.name, v.value)
          steps.push(`${v.name} ← ${v.value.data}`)
        } else {
          await r.remove(v.key, v.name)
          steps.push(`${v.name} dihapus (aslinya tidak ada)`)
        }
      } catch (e) {
        steps.push(`${v.name} GAGAL dipulihkan: ${(e as Error).message.trim().split(/\r?\n/)[0]}`)
      }
    }
    for (const k of snap.keys) {
      if (!k.existed) await step(`key ${k.key.split('\\').pop()} dihapus bila kosong`, () => r.removeKeyIfEmpty(k.key))
    }
    if (!snap.task.existed && (await this.ports.tasks.exists(snap.task.name))) await step(`task ${snap.task.name} dihapus`, () => this.ports.tasks.remove(snap.task.name))
    if (snap.shell.explorerRunning && !(await this.ports.shell.explorerRunning())) await step('explorer.exe dijalankan lagi', () => this.ports.shell.startExplorer())
    if (snap.shell.taskbarVisible) await step('taskbar ditampilkan', () => this.ports.shell.setTaskbarVisible(true))
    const diffs = await this.diff(snap)
    if (diffs.length === 0)
      await step('snapshot diarsipkan', async () => {
        renameSync(this.file, join(this.dir, `snapshot-restored-${Date.now()}.json`))
        this.pruneArchives()
      })
    this.log(`restore: ${steps.join('; ')} | diffs=${JSON.stringify(diffs)}`)
    return { ok: diffs.length === 0, restored: true, diffs, steps }
  }

  /** Bandingkan kondisi sekarang dengan snapshot. Kosong = persis sama. */
  async diff(snap: SnapshotFile): Promise<string[]> {
    const r = this.ports.registry
    const diffs: string[] = []
    for (const v of snap.values) {
      const cur = await r.read(v.key, v.name)
      if (!sameValue(cur, v.value)) diffs.push(`${v.name}: snapshot=${v.value?.data ?? '∅'} sekarang=${cur?.data ?? '∅'}`)
    }
    for (const k of snap.keys) {
      const exists = await r.keyExists(k.key)
      if (!k.existed && exists) {
        // Key yang dibuat Windows/app lain dan berisi value lain bukan milik kita; hanya catat.
        diffs.push(`key ${k.key} masih ada (aslinya tidak ada)`)
      }
    }
    const taskNow = await this.ports.tasks.exists(snap.task.name)
    if (taskNow !== snap.task.existed) diffs.push(`task ${snap.task.name}: snapshot=${snap.task.existed} sekarang=${taskNow}`)
    if (snap.shell.taskbarVisible && !(await this.ports.shell.taskbarVisible())) diffs.push('taskbar masih tersembunyi')
    if (snap.shell.explorerRunning && !(await this.ports.shell.explorerRunning())) diffs.push('explorer.exe tidak berjalan')
    return diffs
  }

  private pruneArchives(): void {
    const files = readdirSync(this.dir)
      .filter((f) => f.startsWith('snapshot-restored-'))
      .sort()
    for (const f of files.slice(0, Math.max(0, files.length - 10))) unlinkSync(join(this.dir, f))
  }
}

function sameValue(a: RegValue | null, b: RegValue | null): boolean {
  if (a === null || b === null) return a === b
  return a.type === b.type && normalizeData(a) === normalizeData(b)
}

function normalizeData(v: RegValue): string {
  if (v.type === 'REG_DWORD') return String(parseInt(v.data, v.data.startsWith('0x') ? 16 : 10))
  return v.data
}
