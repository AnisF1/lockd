import { t } from '../shared/i18n'
import { PROFILE } from '../shared/profile'
import { MonotonicCountdown, type MonoNow } from '../shared/clock'
import {
  EMERGENCY_ARM_WINDOW_MS,
  EMERGENCY_ESSAY_MIN_PARAGRAPHS,
  EMERGENCY_ESSAY_MIN_WORDS,
  EMERGENCY_WORDS
} from '../shared/config'
import { DEFAULT_EXIT_MODE, exitRules, type ExitMode, type ExitRules, type ExitStage } from '../shared/exitMode'
import { checkTyping, countWords, pickRandom, validateEssay } from '../shared/emergency'

const PARAGRAPHS = PROFILE.emergency.paragraphs
const PROMPTS = PROFILE.emergency.prompts

// Emergency exit, divalidasi di proses main dengan jam monotonic.
// Tahap yang harus dilewati ditentukan mode keluar (shared/exitMode.ts) dan dikunci saat alur dibuka.
// Status hanya di memori: kalau app mati/di-restart, alur mulai lagi dari tahap pertama
// (dan hitung mundurnya mulai lagi dari awal).

export type EmergencyStage = 0 | ExitStage

export interface EmergencyStatus {
  stage: EmergencyStage
  paragraph: string | null
  paragraphIndex: number | null
  prompt: string | null
  essayElapsedMs: number
  essayMinMs: number
  countdownRemainingMs: number
  countdownTotalMs: number
  reasonMinWords: number
  essayMinWords: number
  message: string | null
  attempts: number
  mode: ExitMode
  stages: readonly ExitStage[]
}

/** Yang dicatat ke riwayat; alasan dan esai hanya ada bila modenya memintanya. */
export interface EmergencyRecord {
  mode: ExitMode
  reason?: string
  essay?: string
  prompt?: string
}

export interface EmergencyOptions {
  monoNow?: MonoNow
  rnd?: () => number
  previousEssays: () => string[]
  mode?: () => ExitMode
  /** Mengganti waktu dari aturan mode (demo web dan uji). */
  times?: (r: ExitRules) => { waitMs: number; essayMinMs: number }
}

export class EmergencyFlow {
  private stage: EmergencyStage = 0
  private armedUntil = 0
  private reason = ''
  private paragraphIndex: number | null = null
  private promptIndex: number | null = null
  private essayStart = 0
  private countdown: MonotonicCountdown | null = null
  private essay = ''
  private message: string | null = null
  private attempts = 0
  private readonly now: MonoNow
  private readonly rnd: () => number
  private rules: ExitRules

  constructor(private readonly opts: EmergencyOptions) {
    this.now = opts.monoNow ?? (() => performance.now())
    this.rnd = opts.rnd ?? Math.random
    this.rules = this.currentRules()
  }

  private currentRules(): ExitRules {
    const r = exitRules(this.opts.mode?.() ?? DEFAULT_EXIT_MODE)
    return { ...r, ...this.opts.times?.(r) }
  }

  /** Tombol Keluar: hanya ada di mode yang mengizinkannya. */
  open(): boolean {
    if (!this.currentRules().button) return false
    this.begin()
    return true
  }

  private begin(): void {
    this.armedUntil = 0
    this.rules = this.currentRules()
    this.restart(null)
  }

  /** Ctrl+Alt+Shift+F12 ditekan. */
  arm(): void {
    this.armedUntil = this.now() + EMERGENCY_ARM_WINDOW_MS
  }

  isArmed(): boolean {
    return this.now() <= this.armedUntil
  }

  /** Kata yang diketik setelah kombinasi. */
  submitWord(word: string): boolean {
    if (!this.isArmed() || !EMERGENCY_WORDS.includes(word.trim().toUpperCase())) return false
    this.begin()
    return true
  }

  private enter(stage: ExitStage): void {
    this.stage = stage
    this.message = null
    if (stage === 2) this.paragraphIndex = pickRandom(PARAGRAPHS, null, this.rnd)
    if (stage === 3) {
      this.promptIndex = pickRandom(PROMPTS, null, this.rnd)
      this.essayStart = this.now()
    }
    if (stage === 4) this.countdown = new MonotonicCountdown(this.rules.waitMs, this.now)
  }

  /** Tahap berikutnya menurut mode; hitung mundur selalu yang terakhir. */
  private advance(): void {
    this.enter(this.rules.stages[this.rules.stages.indexOf(this.stage as ExitStage) + 1] ?? 4)
  }

  private restart(message: string | null): void {
    this.reason = ''
    this.paragraphIndex = null
    this.promptIndex = null
    this.countdown = null
    this.essay = ''
    this.enter(this.rules.stages[0])
    this.message = message
    this.attempts++
  }

  /** Gagal di tahap mana pun → kembali ke tahap pertama. */
  fail(message: string): EmergencyStatus {
    if (this.stage !== 0) this.restart(message)
    return this.status()
  }

  cancel(): void {
    this.stage = 0
    this.armedUntil = 0
    this.countdown = null
    this.message = null
  }

  submitReason(text: string): EmergencyStatus {
    if (this.stage !== 1) throw new Error(t('Bukan tahap 1'))
    const words = countWords(text)
    if (words < this.rules.reasonWords) {
      this.message = t('Alasannya minimal {emergencyReasonMinWords} kata (sekarang baru {words}).', { emergencyReasonMinWords: this.rules.reasonWords, words })
      return this.status()
    }
    this.reason = text.trim()
    this.advance()
    return this.status()
  }

  /** Renderer melapor ada typo → paragraf baru dari awal. */
  typingError(): EmergencyStatus {
    if (this.stage !== 2) throw new Error(t('Bukan tahap 2'))
    this.paragraphIndex = pickRandom(PARAGRAPHS, this.paragraphIndex, this.rnd)
    this.message = t('Ada huruf yang salah. Paragrafnya diganti, mulai lagi dari awal.')
    return this.status()
  }

  submitTyping(text: string): EmergencyStatus {
    if (this.stage !== 2 || this.paragraphIndex == null) throw new Error(t('Bukan tahap 2'))
    const target = PARAGRAPHS[this.paragraphIndex]
    const r = checkTyping(target, text)
    if (!r.ok || !r.complete) return this.typingError()
    this.advance()
    return this.status()
  }

  submitEssay(text: string): EmergencyStatus {
    if (this.stage !== 3) throw new Error(t('Bukan tahap 3'))
    const check = validateEssay(text, this.opts.previousEssays(), this.now() - this.essayStart, EMERGENCY_ESSAY_MIN_WORDS, this.rules.essayMinMs, EMERGENCY_ESSAY_MIN_PARAGRAPHS)
    if (!check.ok) {
      // Syarat yang belum terpenuhi karena waktu/kata hanya ditolak; pelanggaran isi = gagal → tahap 1.
      if (check.copied) return this.fail(t('Esai ditolak: {join}. Ulang dari tahap 1.', { join: check.errors.join('; ') }))
      this.message = check.errors.join('; ')
      return this.status()
    }
    this.essay = text.trim()
    this.advance()
    return this.status()
  }

  canFinish(): boolean {
    return this.stage === 4 && !!this.countdown?.done()
  }

  /** Data untuk dicatat ke riwayat. Hanya bisa dipanggil setelah hitung mundur habis. */
  finish(): EmergencyRecord {
    if (!this.canFinish()) throw new Error(t('Hitung mundurnya belum selesai'))
    const out: EmergencyRecord = { mode: this.rules.mode }
    if (this.reason) out.reason = this.reason
    if (this.essay) Object.assign(out, { essay: this.essay, prompt: PROMPTS[this.promptIndex ?? 0] })
    this.cancel()
    return out
  }

  status(): EmergencyStatus {
    const r = this.stage === 0 ? this.currentRules() : this.rules
    return {
      stage: this.stage,
      paragraph: this.paragraphIndex != null ? PARAGRAPHS[this.paragraphIndex] : null,
      paragraphIndex: this.paragraphIndex,
      prompt: this.promptIndex != null ? PROMPTS[this.promptIndex] : null,
      essayElapsedMs: this.stage === 3 ? this.now() - this.essayStart : 0,
      essayMinMs: r.essayMinMs,
      countdownRemainingMs: this.countdown?.remaining() ?? r.waitMs,
      countdownTotalMs: r.waitMs,
      reasonMinWords: r.reasonWords,
      essayMinWords: EMERGENCY_ESSAY_MIN_WORDS,
      message: this.message,
      attempts: this.attempts,
      mode: r.mode,
      stages: r.stages
    }
  }
}
