import type { Lang } from '../../../shared/i18n'
import { toast } from '../components/Toasts'
import { call } from './api'

/** Ganti bahasa lalu muat ulang app (±2 detik). Semua teks dibuat saat mulai, jadi tidak ada campuran dua bahasa. */
export async function switchLang(lang: Lang): Promise<void> {
  try {
    await call('custom:lang', lang)
    await call('custom:apply')
  } catch (e) {
    toast((e as Error).message)
  }
}
