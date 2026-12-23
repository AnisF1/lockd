import { LOCALE, t } from '../../../shared/i18n'

/** toLocaleString menyusun aturan bahasanya lagi di setiap panggilan (berat untuk daftar panjang); di sini sekali saja. */
const fmt = (o: Intl.DateTimeFormatOptions): ((d: Date) => string) => {
  let f: Intl.DateTimeFormat | undefined
  return (d) => (Number.isNaN(d.getTime()) ? String(d) : (f ??= new Intl.DateTimeFormat(LOCALE, o)).format(d))
}
const DATE_TIME = fmt({ day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const DAY = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
const TIME = fmt({ hour: '2-digit', minute: '2-digit' })

export function clock(ms: number): string {
  const s = Math.max(0, Math.ceil(ms / 1000))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = s % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(sec).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

export function minutesLabel(min: number): string {
  const m = Math.round(min)
  const h = Math.floor(m / 60)
  const r = m % 60
  if (h && r) return t('{h} j {m} mnt', { h, m: r })
  if (h) return t('{n} jam', { n: h })
  return t('{n} menit', { n: r })
}

export function dateTime(ts: number): string {
  return DATE_TIME(new Date(ts))
}

const ANGKA = new Intl.NumberFormat(LOCALE)
/** 1400 → "1.400" (Indonesia) atau "1,400" (Inggris). */
export const ribuan = (n: number): string => ANGKA.format(n)

/** "2026-12-23" → "23 Des 2026". */
export function dayLabel(day: string): string {
  return DAY(new Date(day + 'T12:00:00'))
}

/** Panjang blok sesi. Istirahat yang ditunda di tengah jalan bisa berupa pecahan menit. */
export const blockMinutes = (min: number): string => (min < 1 ? '<1' : String(Math.round(min)))

export function timeOnly(ts: number): string {
  return TIME(new Date(ts))
}

/** Jam selesai; kalau jatuh di hari lain, tanggalnya ikut disebut. */
export function endLabel(start: number, end: number): string {
  const a = new Date(start)
  const b = new Date(end)
  if (a.toDateString() === b.toDateString()) return timeOnly(end)
  return b.toLocaleString(LOCALE, { day: 'numeric', month: 'short', ...(a.getFullYear() === b.getFullYear() ? {} : { year: 'numeric' }), hour: '2-digit', minute: '2-digit' })
}

export function bytes(n: number): string {
  if (n > 1024 ** 3) return `${(n / 1024 ** 3).toFixed(1)} GB`
  if (n > 1024 ** 2) return `${(n / 1024 ** 2).toFixed(0)} MB`
  return `${Math.round(n / 1024)} KB`
}

export const VIOLATION_LABEL: Record<string, string> = {
  emergency: t('Keluar darurat'),
  abnormal_exit: t('App dimatikan paksa'),
  reboot: t('Laptop dimatikan atau di-restart'),
  recovery_script: t('PEMULIHAN_SISTEM.bat pas sesi'),
  database: t('Data belajarmu sempat rusak')
}
