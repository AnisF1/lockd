import { BrowserWindow } from 'electron'

// Setelah laptop bangun dari sleep (Modern Standby), proses Lockd yang sudah berjalan sejak sebelum
// sleep kadang tidak bisa lagi membuat proses halaman baru: setiap tab/situs baru gagal dengan
// render-process-gone 'launch-failed' kode 57 (SBOX_ERROR_CANNOT_WRITE_VARIABLE_VALUE). Tab yang
// sudah terbuka tetap jalan; Lockd yang dinyalakan ulang normal lagi (terlihat di log 17-12-2026).
// Karena itu: deteksi → mulai ulang Lockd (sesi dilanjutkan watchdog sebagai insiden, bukan pelanggaran).

export const LAUNCH_FAIL_WINDOW_MS = 30_000

/** Kegagalan membuat proses tab: dua kali dalam 30 dtk = proses Lockd perlu dimulai ulang. */
export function shouldHeal(failTimes: number[], now: number): boolean {
  return failTimes.filter((t) => now - t <= LAUNCH_FAIL_WINDOW_MS).length >= 2
}

/** Coba buat satu proses halaman (jendela tersembunyi). false = gagal dibuat ('launch-failed'). */
export function probeRenderer(timeoutMs = 8000): Promise<boolean> {
  return new Promise((resolve) => {
    let done = false
    const w = new BrowserWindow({
      show: false,
      width: 64,
      height: 64,
      skipTaskbar: true,
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, partition: 'fortress-probe', spellcheck: false }
    })
    const finish = (ok: boolean) => {
      if (done) return
      done = true
      clearTimeout(timer)
      if (!w.isDestroyed()) w.destroy()
      resolve(ok)
    }
    // Waktu habis tanpa kepastian: anggap sehat (jangan memulai ulang tanpa bukti).
    const timer = setTimeout(() => finish(true), timeoutMs)
    w.webContents.on('render-process-gone', (_e, d) => finish(d.reason !== 'launch-failed'))
    w.webContents.on('did-finish-load', () => finish(true))
    w.loadURL('data:text/html,<p>ok</p>').catch(() => undefined)
  })
}
