// Pengganti node:sqlite di browser: SQLite asli (sql.js, WebAssembly) dengan bentuk pemanggilan yang sama,
// jadi db.ts, studyStore.ts, dan gameStore.ts berjalan tanpa diubah.
import initSqlJs, { type Database } from 'sql.js'
import wasmUrl from 'sql.js/dist/sql-wasm-browser.wasm?url'

let SQL: Awaited<ReturnType<typeof initSqlJs>> | null = null
export async function siapkanSqlite(): Promise<void> {
  SQL ??= await initSqlJs({ locateFile: () => wasmUrl })
}

type Param = string | number | null
type Row = Record<string, unknown>

export class DatabaseSync {
  private readonly db: Database
  /** Naik setiap kali ada yang ditulis; dipakai untuk tahu kapan perlu disimpan. */
  tulisan = 0
  /** Dipakai dbCache. Penghitung bawaan SQLite tidak bisa dipakai di sini: ekspor() membuka ulang databasenya dan mengembalikannya ke nol. */
  perubahan = 0
  isTransaction = false

  /** `isi`: berkas database yang tersimpan (kosong = database baru). */
  constructor(isi?: Uint8Array | string) {
    if (!SQL) throw new Error('sqlite belum siap')
    this.db = new SQL.Database(isi instanceof Uint8Array ? isi : undefined)
  }

  exec(sql: string): void {
    this.db.exec(sql)
    this.perubahan++
    if (/^\s*BEGIN\b/i.test(sql)) this.isTransaction = true
    else if (/^\s*(COMMIT|ROLLBACK|END)\b/i.test(sql)) this.isTransaction = false
  }

  // Pernyataan disusun saat dipakai: ekspor() menutup semua pernyataan yang masih terbuka.
  prepare(sql: string) {
    const baca = (p: Param[], satu: boolean): Row[] => {
      const st = this.db.prepare(sql, p)
      try {
        const out: Row[] = []
        while (st.step()) {
          out.push(st.getAsObject() as Row)
          if (satu) break
        }
        return out
      } finally {
        st.free()
      }
    }
    return {
      get: (...p: Param[]): Row | undefined => baca(p, true)[0],
      all: (...p: Param[]): Row[] => baca(p, false),
      run: (...p: Param[]): { changes: number; lastInsertRowid: number } => {
        this.db.run(sql, p)
        this.tulisan++
        this.perubahan++
        const changes = this.db.getRowsModified()
        return { changes, lastInsertRowid: Number(this.db.exec('SELECT last_insert_rowid()')[0].values[0][0]) }
      }
    }
  }

  ekspor(): Uint8Array {
    return this.db.export()
  }

  close(): void {
    this.db.close()
  }
}
