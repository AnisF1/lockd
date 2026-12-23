import { t } from '../shared/i18n'
import { app, nativeImage } from 'electron'
import { execFile, spawn } from 'node:child_process'
import { lstatSync } from 'node:fs'
import { join } from 'node:path'
import { APP_CATALOG, type CatalogApp } from '../shared/appCatalog'
import type { CatalogAppInfo } from '../shared/ipc'

// Menemukan, membuka, dan memberi ikon app dari katalog (Office, Notepad, Explorer, dst.).
// Tidak ada yang diinstal atau diubah; hanya membaca registry App Paths dan path yang ada.

function exists(p: string): boolean {
  try {
    lstatSync(p) // lstat: alias eksekusi Store (WindowsApps) adalah reparse point
    return true
  } catch {
    return false
  }
}

export function expandEnv(p: string): string {
  return p.replace(/%([^%]+)%/g, (_m, name: string) => process.env[name] ?? process.env[name.toUpperCase()] ?? `%${name}%`)
}

const APP_PATHS = 'SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths'
const SYS = process.env.SystemRoot ?? 'C:\\Windows'

/**
 * Hasil `reg query "...\\App Paths" /s` → nama exe (huruf kecil) ke lokasinya. Nilai bawaan ditulis "(Default)" atau
 * terjemahannya, selalu dalam kurung; nilai lain (Path, dll.) dilewati.
 */
export function parseAppPaths(out: string): Map<string, string> {
  const map = new Map<string, string>()
  let exe = ''
  for (const line of out.split(/\r?\n/)) {
    const key = /^HKEY_.*\\App Paths\\([^\\]+)$/i.exec(line.trim())
    if (key) exe = key[1].toLowerCase()
    else if (/^HKEY_/.test(line)) exe = ''
    const val = /^\s+\(.+?\)\s+REG_(?:EXPAND_)?SZ\s+(.+)$/.exec(line)
    if (exe && val) map.set(exe, expandEnv(val[1].trim().replace(/^"|"$/g, '')))
  }
  return map
}

/** Sekali baca untuk semua app (dulu satu proses reg.exe per app per hive: terasa berat saat app dibuka di laptop pelan). */
function appPaths(hive: string): Promise<Map<string, string>> {
  return new Promise((resolve) => {
    execFile(join(SYS, 'System32', 'reg.exe'), ['query', `${hive}\\${APP_PATHS}`, '/s'], { windowsHide: true, timeout: 8000, maxBuffer: 4 << 20 }, (err, out) => resolve(parseAppPaths(err ? '' : String(out))))
  })
}

/** Jalankan lepas dari Lockd; selesai begitu prosesnya benar-benar berjalan. */
function start(exe: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const c = spawn(exe, args, { detached: true, stdio: 'ignore', windowsHide: false })
    c.once('error', reject)
    c.once('spawn', () => {
      c.unref()
      resolve()
    })
  })
}

export class AppLauncher {
  private lastLaunch = new Map<string, number>()
  private paths = new Map<string, string | null>()
  private icons = new Map<string, string | null>()
  private found: Promise<void> | null = null

  constructor(
    private readonly isEnabled: (id: string) => boolean,
    private readonly log: (m: string) => void
  ) {}

  /** Dicari saat pertama kali dibutuhkan, sekali selama app terbuka. */
  private get ready(): Promise<void> {
    return (this.found ??= this.resolveAll())
  }

  private async resolveAll(): Promise<void> {
    const reg = await Promise.all(['HKCU', 'HKLM'].map(appPaths))
    for (const a of APP_CATALOG) this.paths.set(a.id, this.resolve(a, reg))
    this.log(`app terdeteksi: ${APP_CATALOG.filter((a) => this.paths.get(a.id)).map((a) => a.id).join(', ')}`)
  }

  private resolve(a: CatalogApp, reg: Array<Map<string, string>>): string | null {
    const l = a.launch
    if (l.kind === 'explorer') return join(SYS, 'explorer.exe')
    if (l.kind === 'aumid') {
      const pfn = l.aumid.split('!')[0]
      if (exists(join(process.env.LOCALAPPDATA ?? '', 'Packages', pfn))) return `shell:AppsFolder\\${l.aumid}`
    } else {
      const name = l.appPaths?.toLowerCase()
      for (const m of name ? reg : []) {
        const p = m.get(name!)
        if (p && exists(p)) return p
      }
      if (l.requires && !exists(expandEnv(l.requires))) return null
    }
    return l.candidates?.map(expandEnv).find(exists) ?? null
  }

  /** Ikon dari file .ico/.png katalog, bila ada. Di-cache: dock meminta katalog tiap 15 dtk. */
  private iconFromFiles(a: CatalogApp): string | null {
    if (!a.iconFiles?.length) return null
    const key = `file:${a.id}`
    if (this.icons.has(key)) return this.icons.get(key)!
    let url: string | null = null
    for (const f of a.iconFiles) {
      const p = expandEnv(f)
      if (!exists(p)) continue
      try {
        const img = nativeImage.createFromPath(p)
        if (!img.isEmpty()) {
          url = img.resize({ width: 64, height: 64, quality: 'best' }).toDataURL()
          break
        }
      } catch {}
    }
    this.icons.set(key, url)
    return url
  }

  async list(running: Set<string>): Promise<CatalogAppInfo[]> {
    await this.ready
    const out: CatalogAppInfo[] = []
    for (const a of APP_CATALOG) {
      const p = this.paths.get(a.id) ?? null
      out.push({
        id: a.id,
        name: a.name,
        desc: a.desc,
        category: a.category,
        color: a.color,
        installed: !!p,
        enabled: this.isEnabled(a.id),
        running: a.exes.some((e) => running.has(e)),
        icon: this.iconFromFiles(a) ?? (p && !p.startsWith('shell:') ? await this.iconFor(p) : null)
      })
    }
    return out
  }

  /** Ikon exe sebagai data URL (di-cache per path). */
  async iconFor(exePath: string): Promise<string | null> {
    if (!exePath) return null
    const key = exePath.toLowerCase()
    if (this.icons.has(key)) return this.icons.get(key)!
    let url: string | null = null
    try {
      const img = await app.getFileIcon(exePath, { size: 'large' })
      url = img.isEmpty() ? null : img.toDataURL()
    } catch {
      url = null
    }
    this.icons.set(key, url)
    return url
  }

  async launch(id: string, arg?: string): Promise<void> {
    await this.ready
    const a = APP_CATALOG.find((x) => x.id === id)
    if (!a) throw new Error(t('App tidak dikenal'))
    if (!this.isEnabled(id)) throw new Error(t('{name} dimatikan di Pengaturan', { name: a.name }))
    const p = this.paths.get(id)
    if (!p) throw new Error(t('{name} tidak terpasang di laptop ini', { name: a.name }))
    // Klik ganda / klik beruntun pada ubin yang sama tidak membuka app dua kali.
    const key = `${id}|${arg ?? ''}`
    const now = Date.now()
    if (now - (this.lastLaunch.get(key) ?? 0) < 1500) return
    this.lastLaunch.set(key, now)
    try {
      if (p.startsWith('shell:')) await start(join(SYS, 'explorer.exe'), [p])
      else await start(p, [...(a.launch.kind === 'exe' ? (a.launch.args ?? []).map(expandEnv) : []), ...(arg ? [arg] : [])])
    } catch (e) {
      this.lastLaunch.delete(key)
      this.log(`gagal membuka ${a.name}: ${(e as Error).message}`)
      throw new Error(t('{name} tidak bisa dibuka. Coba lagi, atau pasang ulang app-nya.', { name: a.name }))
    }
    this.log(`membuka ${a.name}${arg ? ` (${arg})` : ''}`)
  }
}
