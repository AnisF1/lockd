import type { DatabaseSync } from 'node:sqlite'

interface Store {
  stamp: () => string
  last: string
  hits: Map<string, unknown>
}
const stores = new WeakMap<DatabaseSync, Store>()

/**
 * Hasil baca yang mahal (semua kartu, seluruh riwayat) dipakai lagi selama database tidak berubah sama sekali. Tanda perubahannya
 * dari SQLite sendiri: total_changes() naik setiap app ini menulis, data_version berubah bila program lain yang menulis, jadi
 * tidak ada tempat yang bisa lupa memperbarui. Isinya dipakai bersama: jangan diubah langsung, buat salinannya.
 */
export function cached<T>(raw: DatabaseSync, key: string, make: () => T): T {
  if (raw.isTransaction) return make() // bisa dibatalkan (ROLLBACK)
  let s = stores.get(raw)
  if (!s && 'perubahan' in raw) {
    // Demo web: penghitungnya dari pembungkus SQLite (lihat src/web/shim/sqlite.ts).
    s = { stamp: () => String(raw.perubahan), last: '', hits: new Map() }
    stores.set(raw, s)
  }
  if (!s) {
    const changes = raw.prepare('SELECT total_changes() AS n')
    const version = raw.prepare('PRAGMA data_version')
    s = { stamp: () => `${(changes.get() as { n: number }).n}|${(version.get() as { data_version: number }).data_version}`, last: '', hits: new Map() }
    stores.set(raw, s)
  }
  const now = s.stamp()
  if (now !== s.last) {
    s.hits.clear()
    s.last = now
  }
  if (!s.hits.has(key)) s.hits.set(key, make())
  return s.hits.get(key) as T
}
