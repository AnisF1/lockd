import { MAX_MINUTES } from './profileCore'

// Panjang belajar, istirahat, dan tambahan waktu diisi sendiri oleh pengguna, tanpa batas aturan. MAX_MINUTES dan
// MAX_CYCLES hanya pagar teknis (lihat profileCore.ts).
export { MAX_CYCLES, MAX_MINUTES } from './profileCore'

/** Menit bulat yang aman dipakai rencana; isian yang bukan angka memakai `fallback`. */
export function wholeMinutes(v: unknown, min: number, fallback: number): number {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(MAX_MINUTES, Math.max(min, n)) : fallback
}
export const isMinutes = (v: unknown): boolean => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= MAX_MINUTES
/** Isian menit di layar: hanya angka, dan tidak bisa melewati MAX_MINUTES. */
export const minuteDigits = (s: string): string => s.replace(/\D/g, '').slice(0, String(MAX_MINUTES).length)
