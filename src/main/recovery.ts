import { copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { DATA_ROOT, fortressDir } from './paths'

const BAT = 'PEMULIHAN_SISTEM.bat'
const PS1 = join('tools', 'pemulihan_sistem.ps1')

/**
 * Skrip pemulihan dibawa installer di sebelah exe, lalu disalin ke folder data. Versi portable diekstrak ke folder
 * sementara yang bisa hilang, jadi salinan inilah yang selalu ada di tempat yang sama.
 */
export function installRecovery(from = dirname(process.execPath), to = DATA_ROOT): string {
  const dst = join(to, BAT)
  try {
    if (existsSync(join(from, BAT)) && existsSync(join(from, PS1))) {
      mkdirSync(join(to, 'tools'), { recursive: true })
      copyFileSync(join(from, PS1), join(to, PS1))
      copyFileSync(join(from, BAT), dst)
    }
  } catch {
    /* disk penuh atau berkas sedang dibaca antivirus: salinan lama atau yang di folder app tetap ada, app tetap terbuka */
  }
  if (existsSync(dst)) return dst
  return join(fortressDir(), BAT)
}
