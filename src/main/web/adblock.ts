import type { OnBeforeRequestListenerDetails, Session } from 'electron'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gunzipSync } from 'node:zlib'

/** Hasil pemeriksaan adblock untuk satu permintaan jaringan. */
export type AdVerdict = { action: 'allow' } | { action: 'block' }

/**
 * Adblock ringan bawaan browser Lockd.
 *
 * - Jaringan: satu Set berisi ±88 ribu domain iklan/pelacak (resources/adblock/hosts.txt.gz, 0,7 MB,
 *   dibuat saat build dari EasyList, EasyPrivacy, uBlock Origin, Peter Lowe). Pemeriksaan = beberapa
 *   pencarian Set per permintaan (domain dan domain induknya), tanpa mesin filter.
 * - Jalur iklan YouTube/Google yang tidak bisa dikenali dari domain saja (PATH_RULES).
 * - Tampilan: CSS kecil & skrip YouTube kecil di preload halaman (src/preload/webpage.ts), tanpa IPC.
 *
 * Daftar dibaca offline: app tidak pernah mengunduh daftar atau mengirim data ke mana pun.
 */
export class AdBlocker {
  private hosts: Set<string> | null = null
  private off = false
  blocked = 0

  constructor(
    private readonly log: (m: string) => void,
    private readonly resourcesDir = ''
  ) {}

  /**
   * Muat daftarnya bila belum. Dipanggil saat jendela browser dibuka (dan oleh permintaan jaringan pertama), bukan saat
   * app dibuka: app terbuka lebih cepat, dan ±15 MB memori hanya terpakai selama browsernya terbuka.
   */
  ready(): boolean {
    if (this.hosts) return true
    if (this.off) return false
    this.off = !this.load(this.resourcesDir)
    return !this.off
  }

  /** Semua jendela browser sudah ditutup: memorinya dilepas. */
  unload(): void {
    this.hosts = null
  }

  load(resourcesDir: string): boolean {
    const file = join(resourcesDir, 'adblock', 'hosts.txt.gz')
    if (!existsSync(file)) {
      this.log(`adblock: ${file} tidak ada — adblock mati`)
      return false
    }
    try {
      const t = Date.now()
      this.hosts = new Set(gunzipSync(readFileSync(file)).toString('utf8').split('\n').filter(Boolean))
      this.log(`adblock aktif: ${this.hosts.size} domain (${Date.now() - t} ms)`)
      return true
    } catch (e) {
      this.log(`adblock gagal dimuat: ${(e as Error).message}`)
      return false
    }
  }

  get active(): boolean {
    return !!this.hosts
  }

  get size(): number {
    return this.hosts?.size ?? 0
  }

  /** Periksa permintaan sub-resource (skrip, gambar, iframe iklan, pelacak). Navigasi utama tidak pernah diblokir adblock. */
  check(d: Pick<OnBeforeRequestListenerDetails, 'url' | 'resourceType'> & { referrer?: string; frameUrl?: string }): AdVerdict {
    if (d.resourceType === 'mainFrame' || !this.ready()) return { action: 'allow' }
    const m = URL_PARTS.exec(d.url)
    if (!m) return { action: 'allow' }
    const host = m[1].toLowerCase()
    if (this.hostBlocked(host) || pathBlocked(host, m[2] ?? '/')) {
      this.blocked++
      return { action: 'block' }
    }
    return { action: 'allow' }
  }

  /** Domain itu sendiri atau salah satu domain induknya ada di daftar (a.b.ads.com → b.ads.com → ads.com). */
  hostBlocked(host: string): boolean {
    const hosts = this.hosts
    if (!hosts) return false
    let h = host
    for (;;) {
      if (hosts.has(h)) return true
      const i = h.indexOf('.')
      if (i < 0 || h.indexOf('.', i + 1) < 0) return false // berhenti sebelum TLD (".com")
      h = h.slice(i + 1)
    }
  }

  /** Preload per-frame di session web: CSS penyembunyi iklan & penghapus iklan YouTube (tanpa IPC). */
  installCosmetics(ses: Session, preloadPath: string): void {
    if (!existsSync(preloadPath)) {
      this.log(`adblock: preload kosmetik tidak ada (${preloadPath})`)
      return
    }
    ses.registerPreloadScript({ type: 'frame', filePath: preloadPath })
  }
}

const URL_PARTS = /^(?:https?|wss?):\/\/(?:[^@/?#]*@)?([^/:?#]+)(?::\d+)?([^?#]*)/i

/** Jalur iklan/pelacak di domain yang tidak boleh diblokir seluruhnya (YouTube, Google). */
const PATH_RULES: Array<{ host: RegExp; paths: string[] }> = [
  { host: /(^|\.)youtube\.com$/, paths: ['/api/stats/ads', '/pagead/', '/ptracking', '/get_midroll_info', '/youtubei/v1/player/ad_break'] },
  { host: /(^|\.)google\.com$/, paths: ['/pagead/', '/adsense/'] },
  { host: /(^|\.)googleapis\.com$/, paths: ['/pagead/'] }
]

export function pathBlocked(host: string, path: string): boolean {
  for (const r of PATH_RULES) if (r.host.test(host) && r.paths.some((p) => path.startsWith(p))) return true
  return false
}
