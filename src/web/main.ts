// Titik masuk demo web. Urutannya penting: tiruan `process`, SQLite, profil, "proses utama", baru tampilannya.
import { siapkanSqlite } from './shim/sqlite'

Object.assign(globalThis, { process: { env: { APPDATA: 'C:\\Demo' }, execPath: 'C:\\Demo\\app.exe' } })
try {
  // Profil dan bahasa harus terpasang sebelum modul lain dimuat; impor terpisah menjaga urutannya setelah di-bundle.
  await Promise.all([siapkanSqlite(), import('./bahasa')])
  await import('../main/profileBoot')
  await import('./server')
  await import('../renderer/src/main')
} catch (e) {
  console.error(e)
  document.getElementById('root')!.textContent = `Demo ini gagal dimuat / This demo failed to load: ${(e as Error).message}`
}
