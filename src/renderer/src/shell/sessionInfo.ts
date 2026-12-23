import { t } from '../../../shared/i18n'
import { subjectLabel } from '../../../shared/profile'
import { postponedBreak } from '../../../shared/plan'
import type { SessionSnapshot } from '../../../shared/types'
import { clock } from '../lib/format'

export interface PhaseView {
  label: string
  tone: 'study' | 'break' | 'done' | 'idle'
  remainingMs: number
  progress: number
  nextBreakInMs: number | null
}

/** Istirahat ditunda sekarang: apa yang didapat nanti, dalam kalimat. */
export function breakLater(snap: SessionSnapshot): { ok: boolean; text: string } {
  const b = snap.currentBlock
  const later = b && postponedBreak(b, b.minutes - snap.blockRemainingMs / snap.minuteMs)
  if (!later) return { ok: false, text: t('Sisa istirahatmu kurang dari 1 menit, jadi nggak bisa ditunda lagi') }
  const time = clock(later.minutes * snap.minuteMs)
  return { ok: true, text: later.whole ? t('Istirahatmu nanti tetap utuh: {time}', { time }) : t('Istirahatmu nanti dilanjut dari sisanya: {time}', { time }) }
}

/** Ringkasan fase sesi untuk dock, backdrop, dan penanda istirahat. */
export function phaseView(snap: SessionSnapshot | null): PhaseView {
  if (!snap || !snap.plan) return { label: t('Nggak ada sesi'), tone: 'idle', remainingMs: 0, progress: 0, nextBreakInMs: null }
  if (snap.state === 'ended') return { label: t('Waktu habis'), tone: 'done', remainingMs: 0, progress: 1, nextBreakInMs: null }
  const b = snap.currentBlock
  const len = b ? b.minutes * snap.minuteMs : 1
  const progress = b ? Math.min(1, Math.max(0, 1 - snap.blockRemainingMs / len)) : 0
  // Waktu sampai istirahat berikutnya (dari blok sekarang).
  let nextBreakInMs: number | null = null
  if (snap.state === 'studying') {
    let acc = snap.blockRemainingMs
    for (let i = snap.blockIndex + 1; i < snap.plan.blocks.length; i++) {
      const x = snap.plan.blocks[i]
      if (x.kind === 'break') {
        nextBreakInMs = acc
        break
      }
      acc += x.minutes * snap.minuteMs
    }
  }
  if (snap.state === 'break') return { label: t('Istirahat'), tone: 'break', remainingMs: snap.blockRemainingMs, progress, nextBreakInMs: null }
  return { label: b?.skill ? subjectLabel(b.skill) : t('Belajar'), tone: 'study', remainingMs: snap.blockRemainingMs, progress, nextBreakInMs }
}
