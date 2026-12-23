import { t } from './i18n'
import { PROFILE } from './profile'

// Konstanta build. IS_DEV berasal dari flag compile-time __DEV_BUILD__ (lihat electron.vite.config.ts).
export const IS_DEV: boolean = typeof __DEV_BUILD__ !== 'undefined' ? __DEV_BUILD__ : false

/** Panjang satu "menit rencana" dalam milidetik. Dev: 1 menit rencana = 1 detik nyata,
 *  sehingga rencana default 120 menit berjalan tepat 2 menit. */
export const MINUTE_MS = IS_DEV ? 1000 : 60_000

/** Waktu tunggu tahap 4 emergency exit (monotonic). */
export const EMERGENCY_WAIT_MS = IS_DEV ? 10_000 : PROFILE.emergency.waitMinutes * 60_000
/** Waktu minimal di editor esai (tahap 3). */
export const EMERGENCY_ESSAY_MIN_MS = IS_DEV ? 30_000 : PROFILE.emergency.essay.minutes * 60_000
export const EMERGENCY_REASON_MIN_WORDS = PROFILE.emergency.reasonWords
export const EMERGENCY_ESSAY_MIN_WORDS = PROFILE.emergency.essay.words
export const EMERGENCY_ESSAY_MIN_PARAGRAPHS = PROFILE.emergency.essay.paragraphs
/** Jendela waktu untuk mengetik kata darurat setelah Ctrl+Alt+Shift+F12. */
export const EMERGENCY_ARM_WINDOW_MS = 5000
export const EMERGENCY_WORD = PROFILE.emergency.word
/** Kata yang diterima. DARURAT dan EMERGENCY selalu berlaku di kedua bahasa: jalan keluar tidak boleh bergantung pada
 *  ingatan soal bahasa app yang sedang dipakai. */
export const EMERGENCY_WORDS: readonly string[] = [...new Set([PROFILE.emergency.word, 'DARURAT', 'EMERGENCY'])]

/** Process monitor: dev hanya melapor, tidak pernah menghentikan proses. */
export const PROCESS_KILL_ENABLED = !IS_DEV
export const PROCESS_MONITOR_INTERVAL_MS = 1500

/** Cooldown untuk perubahan pengaturan yang melonggarkan aturan. Dev: ikut dipercepat (6 jam = 6 menit). */
export const LOOSEN_COOLDOWN_MS = PROFILE.lock.cooldownHours * 60 * MINUTE_MS
/** Label cooldown untuk UI. */
export const LOOSEN_COOLDOWN_LABEL = t('{n} jam', { n: PROFILE.lock.cooldownHours })

/** Celah antara heartbeat terakhir dan start ulang yang masih dianggap "restart watchdog". */
export const WATCHDOG_GRACE_MS = 30_000

export const DEFAULT_BASE_MIN_MINUTES = PROFILE.lock.minMinutes
export const EXTENSION_OPTIONS: readonly number[] = PROFILE.lock.extensions
export const TRANSCODE_CONFIRM_BYTES = 5 * 1024 ** 3

export const APP_ID = PROFILE.app.appId
/** Sesi di bawah 1 jam disebut dalam menit ("selama 25 menit"), bukan "0,4 jam". */
export const COMMITMENT_TEMPLATE = (hours: string, minutes: number) =>
  (minutes < 60 ? PROFILE.text.commitment.replace(/\{jam\}(\s+)(jam|hours?)\b/i, (_, sp: string, unit: string) => `${minutes}${sp}${/^jam$/i.test(unit) ? 'menit' : minutes === 1 ? 'minute' : 'minutes'}`) : PROFILE.text.commitment).replace('{jam}', hours)
