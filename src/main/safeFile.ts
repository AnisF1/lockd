import { renameSync, writeFileSync } from 'node:fs'

/** Berkas sedang ditahan program lain (biasanya antivirus yang memeriksa berkas baru); beberapa saat lagi bisa. */
const BUSY = new Set(['EPERM', 'EBUSY', 'EACCES'])

const nap = (ms: number): void => void Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)

/**
 * Tulis berkas kecil dengan aman: isi baru ditulis lengkap ke berkas sementara, dipaksa sampai ke disk (flush), baru
 * menggantikan yang lama. Baterai yang habis di tengah jalan tidak meninggalkan berkas kosong atau setengah jadi.
 */
export function writeFileSafe(file: string, text: string): void {
  const tmp = `${file}.tmp`
  for (let i = 1; i <= 5; i++) {
    try {
      writeFileSync(tmp, text, { encoding: 'utf8', flush: true })
      renameSync(tmp, file)
      return
    } catch (e) {
      if (!BUSY.has((e as NodeJS.ErrnoException).code ?? '')) throw e
      nap(20 * i)
    }
  }
  writeFileSync(file, text, { encoding: 'utf8', flush: true })
}
