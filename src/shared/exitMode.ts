import { EMERGENCY_ESSAY_MIN_MS, EMERGENCY_ESSAY_MIN_WORDS, EMERGENCY_REASON_MIN_WORDS, EMERGENCY_WAIT_MS, MINUTE_MS } from './config'
import { t } from './i18n'
import { PROFILE } from './profile'

// Mode keluar: seberapa sulit berhenti sebelum waktu sesi habis. Yang dibedakan hanya cara keluar dan akibatnya.
// Situs, app, dan kunci selama sesi sama di semua mode, dan setiap mode selalu punya jalan keluar.

export type ExitMode = 'santai' | 'ketat' | 'sangat'
/** Dari paling longgar ke paling ketat. */
export const EXIT_MODES: readonly ExitMode[] = ['santai', 'ketat', 'sangat']
export const isExitMode = (v: unknown): v is ExitMode => EXIT_MODES.includes(v as ExitMode)

/** 1 alasan · 2 ketik ulang · 3 esai · 4 hitung mundur */
export type ExitStage = 1 | 2 | 3 | 4

export interface ExitRules {
  mode: ExitMode
  stages: readonly ExitStage[]
  /** Ada tombol Keluar yang terlihat selama sesi. Pintasan darurat berlaku di semua mode. */
  button: boolean
  reasonWords: number
  waitMinutes: number
  waitMs: number
  essayMinMs: number
  /** Dicatat sebagai pelanggaran: streak kembali ke 0. */
  violation: boolean
  /** Sesi berikutnya wajib lebih lama. */
  longerNext: boolean
}

const P = PROFILE.emergency
// Profil dengan aturan darurat yang ringan tidak boleh membuat mode longgar lebih berat daripada mode di atasnya.
const waitSantai = Math.min(1, P.waitMinutes)
const waitKetat = Math.min(5, P.waitMinutes)

export const EXIT_RULES: Record<ExitMode, ExitRules> = {
  santai: { mode: 'santai', stages: [4], button: true, reasonWords: 0, waitMinutes: waitSantai, waitMs: waitSantai * MINUTE_MS, essayMinMs: 0, violation: false, longerNext: false },
  ketat: { mode: 'ketat', stages: [1, 4], button: false, reasonWords: Math.min(50, EMERGENCY_REASON_MIN_WORDS), waitMinutes: waitKetat, waitMs: waitKetat * MINUTE_MS, essayMinMs: 0, violation: true, longerNext: false },
  sangat: { mode: 'sangat', stages: [1, 2, 3, 4], button: false, reasonWords: EMERGENCY_REASON_MIN_WORDS, waitMinutes: P.waitMinutes, waitMs: EMERGENCY_WAIT_MS, essayMinMs: EMERGENCY_ESSAY_MIN_MS, violation: true, longerNext: true }
}

/** Nilai yang tidak dikenal dianggap mode bawaan. */
export const DEFAULT_EXIT_MODE: ExitMode = 'sangat'
export const exitRules = (mode: unknown): ExitRules => EXIT_RULES[isExitMode(mode) ? mode : DEFAULT_EXIT_MODE]

/** Waktu tersingkat sampai kunci lepas (menit), di luar waktu menulis. */
export const fastestExit = (mode: ExitMode): number => EXIT_RULES[mode].waitMinutes + (EXIT_RULES[mode].stages.includes(3) ? P.essay.minutes : 0)

const n = (mode: 'ketat' | 'sangat') => ({ kata: EXIT_RULES[mode].reasonWords, menit: EXIT_RULES[mode].waitMinutes })

/** Penjelasan untuk Pengaturan, layar selamat datang, dan konfirmasi rencana. */
export const EXIT_TEXT: Record<ExitMode, { label: string; cocok: string; cara: string; langkah: string }> = {
  santai: {
    label: t('Tidak ketat'),
    cocok: t('Baru mulai membangun kebiasaan, atau harimu sulit ditebak.'),
    cara: t('Tombol Keluar di kanan atas, atau pintasan darurat'),
    langkah: t('Tunggu {menit} menit', { menit: waitSantai })
  },
  ketat: {
    label: t('Ketat'),
    cocok: t('Belajar rutin, saat kamu ingin berpikir dua kali sebelum berhenti.'),
    cara: t('Hanya pintasan darurat'),
    langkah: t('Tulis alasan {kata} kata, lalu tunggu {menit} menit', n('ketat'))
  },
  sangat: {
    label: t('Sangat ketat'),
    cocok: t('Menjelang ujian, atau kalau kamu sering menyerah di tengah jalan.'),
    cara: t('Hanya pintasan darurat'),
    langkah: t('Tulis alasan {kata} kata, ketik ulang satu paragraf, tulis esai {esai} kata, lalu tunggu {menit} menit', { ...n('sangat'), esai: EMERGENCY_ESSAY_MIN_WORDS })
  }
}

