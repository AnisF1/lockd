import { t } from '../../../shared/i18n'
import { AlertOctagon, ArrowLeft, LogOut, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { EMERGENCY_WORDS } from '../../../shared/config'
import { checkTyping, countWords } from '../../../shared/emergency'
import { EXIT_TEXT, exitRules, type ExitMode, type ExitStage } from '../../../shared/exitMode'
import { PROFILE } from '../../../shared/profile'
import { Badge, Button, cx, noPasteProps, Progress } from '../components/ui'
import { call, useEvent } from '../lib/api'
import { clock } from '../lib/format'

interface EmStatus {
  stage: 0 | 1 | 2 | 3 | 4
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

/** Tangkap kata darurat (bawaan "DARURAT") yang diketik dalam 5 detik setelah Ctrl+Alt+Shift+F12. Tidak ada UI yang terlihat. */
export function useEmergencyCapture() {
  const [open, setOpen] = useState(false)
  const armedUntil = useRef(0)
  const buf = useRef('')
  useEvent<{ windowMs: number }>('em:armed', (e) => {
    armedUntil.current = Date.now() + e.windowMs
    buf.current = ''
  })
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (Date.now() > armedUntil.current || e.key.length !== 1) return
      buf.current = (buf.current + e.key.toUpperCase()).slice(-40)
      const word = EMERGENCY_WORDS.find((w) => buf.current.endsWith(w))
      if (word) {
        armedUntil.current = 0
        e.preventDefault()
        call<{ ok: boolean }>('em:word', word).then((r) => r.ok && setOpen(true))
      }
    }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  }, [])
  /** Tombol Keluar (mode santai): langsung ke hitung mundur, tanpa pintasan. */
  const request = useCallback(() => void call<{ ok: boolean }>('em:open').then((r) => r.ok && setOpen(true)), [])
  return { open, request, close: useCallback(() => setOpen(false), []) }
}

const stageName = (s: ExitStage, mode: ExitMode) => [t('Alasan'), t('Ketik ulang'), PROFILE.emergency.essay.stage, t('Tunggu {waitMinutes} menit', { waitMinutes: exitRules(mode).waitMinutes })][s - 1]
/** "Tahap 2 — Hitung mundur": nomornya mengikuti mode; mode satu langkah tidak memakai nomor. */
const stageTitle = (st: EmStatus, title: string) => (st.stages.length > 1 ? t('Tahap {n}: {title}', { n: st.stages.indexOf(st.stage as ExitStage) + 1, title }) : title)

export function EmergencyOverlay({ onClose }: { onClose: () => void }) {
  const [st, setSt] = useState<EmStatus | null>(null)
  const refresh = useCallback(() => call<EmStatus>('em:status').then(setSt), [])
  useEffect(() => {
    refresh()
  }, [refresh])
  useEffect(() => {
    if (st?.stage === 0) onClose()
  }, [st?.stage, onClose])

  const cancel = async () => {
    await call('em:cancel')
    onClose()
  }

  if (!st) return null
  const rules = exitRules(st.mode)
  const at = st.stages.indexOf(st.stage as ExitStage)
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg" role="dialog" aria-modal="true" aria-labelledby="em-title">
      <header className="flex items-center gap-4 border-b border-line px-8 py-4">
        {rules.violation ? <AlertOctagon className="size-5 shrink-0 text-danger" /> : <LogOut className="size-5 shrink-0 text-muted" />}
        <h1 id="em-title" className="text-base font-semibold whitespace-nowrap">{rules.violation ? t('Keluar darurat') : t('Keluar dari sesi')}</h1>
        <Badge>{EXIT_TEXT[st.mode].label}</Badge>
        {st.stages.length > 1 && (
          <ol className="ml-2 flex flex-wrap gap-2 max-lg:hidden" aria-label={t('Tahap')}>
            {st.stages.map((s, i) => (
              <li key={s} className={cx('rounded-lg px-3 py-1 text-xs whitespace-nowrap', at === i ? 'bg-danger-soft font-semibold text-danger' : at > i ? 'bg-ok-soft text-ok' : 'bg-surface-2 text-muted')}>
                {i + 1}. {stageName(s, st.mode)}
              </li>
            ))}
          </ol>
        )}
        <Button variant="ghost" size="sm" className="ml-auto shrink-0 whitespace-nowrap" onClick={cancel}>
          {rules.violation ? <X className="size-4" /> : <ArrowLeft className="size-4" />} {rules.violation ? t('Batalkan (ulang dari tahap 1)') : t('Balik belajar')}
        </Button>
      </header>
      <div className="mx-auto flex w-full max-w-4xl flex-1 flex-col overflow-auto px-8 py-8">
        <p className={cx('mb-6 rounded-xl px-4 py-3 text-sm', rules.violation ? 'bg-danger-soft text-danger' : 'bg-ok-soft text-ok')}>
          {!rules.violation
            ? t('Nggak ada hukuman: streak aman dan menit yang sudah kamu jalani tetap tersimpan. Di Riwayat dicatat sebagai keluar lebih awal.')
            : rules.longerNext
              ? t('Keluar darurat dicatat permanen sebagai pelanggaran: streak jadi 0 dan sesi berikutnya wajib lebih lama. Gagal di tahap mana pun berarti ulang dari tahap 1.')
              : t('Keluar darurat dicatat permanen sebagai pelanggaran dan streak jadi 0. Lama sesi berikutnya nggak berubah.')}
        </p>
        {st.message && (
          <p className="mb-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn" role="alert">
            {st.message}
          </p>
        )}
        {st.stage === 1 && <StageReason st={st} onStatus={setSt} />}
        {st.stage === 2 && <StageTyping st={st} onStatus={setSt} />}
        {st.stage === 3 && <StageEssay st={st} onStatus={setSt} />}
        {st.stage === 4 && <StageWait st={st} onDone={onClose} refresh={refresh} />}
      </div>
    </div>
  )
}

const areaCls = 'w-full flex-1 resize-none rounded-2xl border border-line bg-surface p-4 text-base leading-7 text-fg outline-none focus:border-accent'

function StageReason({ st, onStatus }: { st: EmStatus; onStatus: (s: EmStatus) => void }) {
  const [text, setText] = useState('')
  const words = countWords(text)
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h2 className="text-xl font-semibold">{stageTitle(st, t('Tulis alasan daruratmu'))}</h2>
      <p className="text-sm text-muted">{t('Minimal {reasonMinWords} kata. Ceritakan apa yang terjadi dan kenapa nggak bisa nunggu sampai sesi selesai.', { reasonMinWords: st.reasonMinWords })}</p>
      <textarea {...noPasteProps} autoFocus className={areaCls + ' min-h-64'} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Alasan darurat')} data-testid="em-reason" />
      <div className="flex items-center justify-between">
        <span className={cx('text-sm tabular', words >= st.reasonMinWords ? 'text-ok' : 'text-muted')}>{t('{words} / {reasonMinWords} kata', { words, reasonMinWords: st.reasonMinWords })}</span>
        <Button variant="danger" disabled={words < st.reasonMinWords} onClick={() => call<EmStatus>('em:reason', text).then(onStatus)} data-testid="em-next">{t('Lanjut')}</Button>
      </div>
    </div>
  )
}

function StageTyping({ st, onStatus }: { st: EmStatus; onStatus: (s: EmStatus) => void }) {
  const target = st.paragraph ?? ''
  const [text, setText] = useState('')
  const busy = useRef(false)
  useEffect(() => setText(''), [st.paragraphIndex])
  const onChange = async (v: string) => {
    if (busy.current) return
    const r = checkTyping(target, v)
    if (!r.ok) {
      busy.current = true
      setText('')
      onStatus(await call<EmStatus>('em:typing-error'))
      busy.current = false
      return
    }
    setText(v)
    if (r.complete) {
      busy.current = true
      onStatus(await call<EmStatus>('em:typing', v))
      busy.current = false
    }
  }
  const progress = target ? text.length / target.length : 0
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h2 className="text-xl font-semibold">{stageTitle(st, t('Ketik ulang paragraf ini tanpa salah satu huruf pun'))}</h2>
      <p className="text-sm text-muted">{t('Salah satu huruf aja (termasuk spasi, huruf besar, dan tanda baca), paragrafnya diganti dan mulai dari awal. Paste dan autocorrect dimatikan.')}</p>
      <div className="rounded-2xl border border-line bg-surface p-6 text-base leading-8" aria-label={t('Paragraf yang harus diketik')} data-testid="em-target">
        <span className="text-ok">{target.slice(0, text.length)}</span>
        <span className="rounded bg-accent-soft text-accent-text">{target.slice(text.length, text.length + 1)}</span>
        <span className="text-muted">{target.slice(text.length + 1)}</span>
      </div>
      <Progress value={progress} />
      <textarea {...noPasteProps} autoFocus className={areaCls + ' min-h-40'} value={text} onChange={(e) => onChange(e.target.value)} aria-label={t('Ketik ulang paragraf')} data-testid="em-typing" />
      <p className="text-xs text-muted tabular">{t('{length} / {length2} karakter', { length: text.length, length2: target.length })}</p>
    </div>
  )
}

function StageEssay({ st, onStatus }: { st: EmStatus; onStatus: (s: EmStatus) => void }) {
  const [text, setText] = useState('')
  const [elapsed, setElapsed] = useState(st.essayElapsedMs)
  useEffect(() => {
    const base = performance.now() - st.essayElapsedMs
    const t = setInterval(() => setElapsed(performance.now() - base), 500)
    return () => clearInterval(t)
  }, [st.essayElapsedMs])
  const words = countWords(text)
  const timeOk = elapsed >= st.essayMinMs
  const wordsOk = words >= st.essayMinWords
  return (
    <div className="flex flex-1 flex-col gap-4">
      <h2 className="text-xl font-semibold">{stageTitle(st, PROFILE.emergency.essay.title)}</h2>
      <div className="rounded-2xl border border-line bg-surface p-6 text-base leading-7">{st.prompt}</div>
      <p className="text-sm text-muted">{t('Minimal {essayMinWords} kata dan {waktu} di editor. Pisahkan paragraf pakai baris kosong. Paragraf yang sama persis dengan esai darurat sebelumnya ditolak.', { essayMinWords: st.essayMinWords, waktu: st.essayMinMs < 60_000 ? t('{n} detik', { n: Math.round(st.essayMinMs / 1000) }) : t('{n} menit', { n: Math.round(st.essayMinMs / 60_000) }) })}</p>
      <textarea {...noPasteProps} autoFocus className={areaCls + ' min-h-72'} value={text} onChange={(e) => setText(e.target.value)} aria-label={t('Esai {stage}', { stage: PROFILE.emergency.essay.stage })} data-testid="em-essay" />
      <div className="flex items-center gap-6">
        <span className={cx('text-sm tabular', wordsOk ? 'text-ok' : 'text-muted')}>{t('{words} / {essayMinWords} kata', { words, essayMinWords: st.essayMinWords })}</span>
        <span className={cx('text-sm tabular', timeOk ? 'text-ok' : 'text-muted')}>
          {clock(elapsed)} / {clock(st.essayMinMs)}
        </span>
        <Button className="ml-auto" variant="danger" disabled={!timeOk || !wordsOk} onClick={() => call<EmStatus>('em:essay', text).then(onStatus)}>{t('Kirim esai')}</Button>
      </div>
    </div>
  )
}

function StageWait({ st, onDone, refresh }: { st: EmStatus; onDone: () => void; refresh: () => void }) {
  const rules = exitRules(st.mode)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    const t = setInterval(refresh, 1000)
    return () => clearInterval(t)
  }, [refresh])
  const done = st.countdownRemainingMs <= 0
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center">
      <h2 className="text-xl font-semibold">{stageTitle(st, rules.violation ? t('Hitung mundur') : t('Tarik napas dulu'))}</h2>
      <p className="max-w-md text-sm text-muted">
        {rules.violation
          ? t('Hitung mundur ini nggak bisa dipercepat dengan mengubah jam laptop. Kalau app ditutup atau di-restart, hitungannya mulai lagi dari awal.')
          : t('Rasa pengin berhenti biasanya hilang sendiri dalam semenit. Kalau setelah hitungan ini masih mau berhenti, silakan keluar.')}
      </p>
      <p className="text-[120px] leading-none font-semibold tabular" data-testid="em-countdown">
        {clock(st.countdownRemainingMs)}
      </p>
      <Progress value={1 - st.countdownRemainingMs / st.countdownTotalMs} className="max-w-md" />
      <Button
        size="lg"
        variant={rules.violation ? 'danger' : 'primary'}
        disabled={!done || busy}
        data-testid="em-finish"
        onClick={async () => {
          setBusy(true)
          await call('em:finish')
          onDone()
        }}
      >{rules.violation ? t('Keluar darurat & buka kunci') : t('Keluar & buka kunci')}</Button>
    </div>
  )
}
