import { existsSync, renameSync, statSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { FortressDb } from './db'

// Baterai habis atau laptop mati paksa saat menulis bisa merusak database di disk tua. Tanpa penanganan ini app tidak
// akan pernah terbuka lagi. Berkas yang rusak disisihkan (tidak dihapus) dan semua baris yang masih terbaca disalin.

export interface OpenedDb {
  db: FortressDb
  /** Berkas lama yang rusak dan disisihkan; null bila semuanya baik. */
  broken: string | null
  /** Jumlah baris yang berhasil diselamatkan dari berkas rusak. */
  saved: number
}

/** SQLITE_CORRUPT = 11, SQLITE_NOTADB = 26. */
const isBroken = (e: unknown): boolean => {
  const x = e as { errcode?: number; message?: string }
  return x?.errcode === 11 || x?.errcode === 26 || /malformed|not a database/i.test(String(x?.message))
}

/** Pemeriksaan isi hanya setelah app mati tidak wajar (berkas -wal masih tertinggal), jadi pembukaan biasa tetap cepat. */
function healthy(file: string): boolean {
  if (!existsSync(file)) return true
  try {
    if (!statSync(`${file}-wal`).size) return true
  } catch {
    return true
  }
  const raw = new DatabaseSync(file)
  try {
    return Object.values(raw.prepare('PRAGMA quick_check(1)').get() as Record<string, unknown>)[0] === 'ok'
  } finally {
    raw.close()
  }
}

export function openDb(file: string, log: (m: string) => void = () => {}): OpenedDb {
  try {
    if (healthy(file)) return { db: new FortressDb(file), broken: null, saved: 0 }
    log('database: pemeriksaan isi gagal')
  } catch (e) {
    if (!isBroken(e)) throw e
    log(`database rusak: ${(e as Error).message}`)
  }
  const aside = file.replace(/\.db$/, '') + `-rusak-${Date.now()}.db`
  for (const x of ['-wal', '-shm', '']) if (existsSync(file + x)) renameSync(file + x, aside + x)
  const saved = salvage(aside, file, log)
  log(`database: berkas rusak disisihkan ke ${aside}; ${saved} baris diselamatkan`)
  return { db: new FortressDb(file), broken: aside, saved }
}

/** Salin tabel dan baris yang masih terbaca. Berhenti di baris rusak pertama tiap tabel (riwayat tetap berantai). */
function salvage(from: string, to: string, log: (m: string) => void): number {
  let src: DatabaseSync | null = null
  const dst = new DatabaseSync(to)
  let n = 0
  try {
    // SQLite menolak seluruh isi berkas yang terpotong; dengan setelan ini halaman yang masih ada tetap bisa dibaca.
    src = new DatabaseSync(from, { defensive: false } as ConstructorParameters<typeof DatabaseSync>[1])
    src.exec('PRAGMA writable_schema=ON')
    const items = src.prepare(`SELECT type, name, sql FROM sqlite_master WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%'`).all() as Array<{ type: string; name: string; sql: string }>
    dst.exec('BEGIN')
    for (const t of items.filter((i) => i.type === 'table')) {
      dst.exec(t.sql)
      const q = (s: string): string => `"${s.replaceAll('"', '""')}"`
      try {
        const cols = (src.prepare(`PRAGMA table_info(${q(t.name)})`).all() as Array<{ name: string }>).map((c) => c.name)
        const put = dst.prepare(`INSERT OR IGNORE INTO ${q(t.name)}(${cols.map(q).join(', ')}) VALUES(${cols.map(() => '?').join(', ')})`)
        for (const r of src.prepare(`SELECT * FROM ${q(t.name)}`).iterate() as Iterable<Record<string, never>>) {
          put.run(...cols.map((c) => r[c]))
          n++
        }
      } catch (e) {
        log(`database: tabel ${t.name} terbaca sebagian (${(e as Error).message})`)
      }
    }
    for (const i of items) if (i.type !== 'table') dst.exec(i.sql)
    dst.exec('COMMIT')
  } catch (e) {
    log(`database: isi lama tidak bisa dibaca (${(e as Error).message})`)
    try {
      dst.exec('COMMIT')
    } catch {
      /* belum ada transaksi */
    }
  } finally {
    src?.close()
    dst.close()
  }
  return n
}
