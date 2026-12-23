// Penyimpanan demo web: satu berkas SQLite di localStorage. Data contoh dibuat ulang tiap hari (tanggalnya relatif
// terhadap hari ini) dan saat bahasanya diganti, selama pengunjung belum mengubah apa pun.
import { BAHASA } from './bahasa'
import type { DatabaseSync } from './shim/sqlite'

const DB = 'sf-db'
const CATATAN = 'sf-demo'

interface Catatan {
  /** true = berisi data contoh, false = mulai dari kosong. */
  contoh: boolean
  /** Pengunjung sudah mengubah isinya. */
  disentuh: boolean
  hari: string
  lang: string
}

const HARI_INI = new Date().toDateString()
export const catatan: Catatan = { contoh: true, disentuh: false, hari: HARI_INI, lang: BAHASA, ...(JSON.parse(localStorage.getItem(CATATAN) ?? '{}') as Partial<Catatan>) }

export function bacaDb(): Uint8Array | null {
  const isi = localStorage.getItem(DB)
  if (!isi) return null
  if (catatan.contoh && !catatan.disentuh && (catatan.hari !== HARI_INI || catatan.lang !== BAHASA)) {
    localStorage.removeItem(DB)
    Object.assign(catatan, { hari: HARI_INI, lang: BAHASA })
    return null
  }
  return Uint8Array.from(atob(isi), (c) => c.charCodeAt(0))
}

let terakhir = -1
let berhenti = false
export function simpanDb(db: DatabaseSync): void {
  if (berhenti || db.tulisan === terakhir) return
  terakhir = db.tulisan
  let s = ''
  const isi = db.ekspor()
  for (let i = 0; i < isi.length; i += 0x8000) s += String.fromCharCode(...isi.subarray(i, i + 0x8000))
  try {
    localStorage.setItem(DB, btoa(s))
    localStorage.setItem(CATATAN, JSON.stringify(catatan))
  } catch {
    /* penyimpanan penuh atau diblokir: demo tetap jalan, hanya tidak diingat */
  }
}

/** Hapus isi demo di browser ini, lalu mulai lagi dengan data contoh atau dari kosong. */
export function mulaiUlang(contoh: boolean): void {
  berhenti = true
  for (const k of [DB, CATATAN, 'sf-berkas']) localStorage.removeItem(k)
  localStorage.setItem(CATATAN, JSON.stringify({ contoh, disentuh: false, hari: HARI_INI, lang: BAHASA }))
  location.search = `?lang=${BAHASA}`
}
