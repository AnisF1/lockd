import { t } from '../../../shared/i18n'
import { AlertTriangle, Bell, BellOff, ChevronDown, ChevronUp, Coffee, EyeOff, GripVertical, Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { isMinutes, minuteDigits } from '../../../shared/limits'
import type { BreakPillView } from '../../../shared/prefs'
import { PROFILE } from '../../../shared/profile'
import { cx } from '../components/ui'
import { call } from '../lib/api'
import { clock } from '../lib/format'
import { setPrefs, useUi } from '../lib/prefs'
import { useSession } from '../lib/useSession'
import { breakLater } from './sessionInfo'

// Penanda istirahat (selalu di atas, bisa digeser). Komputer bebas dipakai; saat istirahat
// habis Lockd mengunci lagi dan memaksa kembali ke jendelanya.

/** Peringatan "simpan pekerjaan" sebelum terkunci lagi. */
export function warnMs(minuteMs: number): number {
  return minuteMs >= 60_000 ? 60_000 : 10_000
}

export function BreakPill() {
  const snap = useSession()
  const [minutes, setMinutes] = useState('10')
  const [err, setErr] = useState<string | null>(null)
  // Penuh, ringkas (sisa waktu saja), atau sembunyi (pegangan kecil di tepi atas layar). Diingat untuk istirahat berikutnya.
  const { prefs } = useUi()
  const [seen, setSeen] = useState(false)
  const isBreak = snap?.state === 'break'
  const warn = !!snap && isBreak && snap.blockRemainingMs <= warnMs(snap.minuteMs)
  // Menjelang terkunci lagi, peringatan "simpan pekerjaan" muncul penuh sekali walaupun penanda disembunyikan
  // (app di luar daftar akan ditutup). Setelah dilihat boleh disembunyikan lagi.
  const view: BreakPillView = warn && !seen ? 'penuh' : prefs.breakPill
  useEffect(() => {
    void call('shell:pill-view', view).catch(() => undefined)
  }, [view])
  useEffect(() => {
    if (!warn) setSeen(false)
  }, [warn])
  const show = (v: BreakPillView) => {
    if (warn) setSeen(true) // menyembunyikan lebih awal tidak membatalkan peringatan akhir
    setPrefs({ breakPill: v })
  }
  if (!snap || !isBreak) return null
  const remaining = snap.blockRemainingMs
  const later = breakLater(snap)
  const n = Number(minutes)
  const canPostpone = isMinutes(n) && later.ok

  const postpone = () =>
    call('session:postpone', Math.round(n))
      .then(() => setErr(null))
      .catch((e: Error) => setErr(e.message))

  if (view === 'sembunyi')
    return (
      <button
        onClick={() => show('penuh')}
        className="flex h-screen w-screen items-start justify-center opacity-40 transition-opacity select-none hover:opacity-100 focus-visible:opacity-100"
        title={t('Tampilkan penanda istirahat')}
        aria-label={t('Tampilkan penanda istirahat')}
        data-testid="pill-show"
      >
        <span className="glass flex h-4 w-14 items-center justify-center rounded-t-none rounded-b-lg text-zinc-200">
          <ChevronDown className="size-3.5" />
        </span>
      </button>
    )

  if (view === 'ringkas')
    return (
      <div className="h-screen p-1.5 text-zinc-100 select-none">
        <div className="glass drag flex h-full items-center gap-1.5 rounded-2xl pr-1.5 pl-1">
          <GripVertical className="size-4 shrink-0 text-zinc-500" aria-hidden />
          <button
            onClick={() => show('penuh')}
            className="flex min-w-0 flex-1 items-center gap-2 rounded-xl px-1.5 py-1 hover:bg-white/10"
            title={t('Tampilkan penanda istirahat')}
            aria-label={t('Istirahat, sisa {remaining}. Klik untuk menampilkan', { remaining: clock(remaining) })}
          >
            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-400/15 text-emerald-300">
              <Coffee className="size-3.5" />
            </span>
            <span className="text-base font-semibold tabular">{clock(remaining)}</span>
            <ChevronDown className="ml-auto size-4 shrink-0 text-zinc-400" />
          </button>
          <PillButton label={t('Sembunyikan penanda istirahat')} onClick={() => show('sembunyi')} testid="pill-hide">
            <EyeOff className="size-4" />
          </PillButton>
        </div>
      </div>
    )

  return (
    <div className="h-screen p-1.5 text-zinc-100 select-none">
      <div className={cx('glass flex h-full flex-col justify-between rounded-2xl px-4 py-3', warn && 'border-amber-400/60')}>
        <div className="drag flex items-center gap-3">
          <GripVertical className="size-4 shrink-0 text-zinc-500" />
          <span className={cx('flex size-8 shrink-0 items-center justify-center rounded-xl', warn ? 'bg-amber-400/20 text-amber-300' : 'bg-emerald-400/15 text-emerald-300')}>
            {warn ? <AlertTriangle className="size-4" /> : <Coffee className="size-4" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold">{warn ? t('Simpan pekerjaanmu, sebentar lagi terkunci') : t('Istirahat · komputer bebas dipakai')}</p>
            <p className="truncate text-xs text-zinc-400" title={t('Setelah istirahat habis, {short} mengunci lagi otomatis.', { short: PROFILE.app.short })}>{t('Setelah ini, {short} terkunci lagi.', { short: PROFILE.app.short })}</p>
          </div>
          <span className={cx('font-semibold tabular', remaining >= 36_000_000 ? 'text-lg' : 'text-2xl', warn ? 'text-amber-300' : 'text-white')}>{clock(remaining)}</span>
          <span className="-mr-1.5 flex">
            <PillButton label={prefs.breakNotif ? t('Matikan notifikasi istirahat') : t('Nyalakan notifikasi istirahat')} onClick={() => setPrefs({ breakNotif: !prefs.breakNotif })} testid="pill-notif">
              {prefs.breakNotif ? <Bell className="size-4" /> : <BellOff className="size-4" />}
            </PillButton>
            <PillButton label={t('Ciutkan jadi sisa waktu saja')} onClick={() => show('ringkas')} testid="pill-compact">
              <ChevronUp className="size-4" />
            </PillButton>
            <PillButton label={t('Sembunyikan penanda istirahat')} onClick={() => show('sembunyi')} testid="pill-hide">
              <EyeOff className="size-4" />
            </PillButton>
          </span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs whitespace-nowrap text-zinc-400">{t('Tunda istirahat')}</span>
          <input
            value={minutes}
            onChange={(e) => setMinutes(minuteDigits(e.target.value))}
            inputMode="numeric"
            aria-label={t('Menit tunda istirahat')}
            className="h-7 w-16 rounded-lg border border-white/10 bg-white/5 px-2 text-center text-sm tabular outline-none focus:border-brand-400"
          />
          <span className="text-xs text-zinc-400">{t('mnt')}</span>
          <button
            disabled={!canPostpone}
            onClick={postpone}
            className="ml-auto flex h-7 items-center gap-1.5 whitespace-nowrap rounded-lg bg-brand-600 px-3 text-xs font-medium hover:bg-brand-500 disabled:bg-white/10 disabled:text-zinc-500"
            title={t('Kembali belajar sekarang, istirahat dipindah ke nanti')}
          >
            <Undo2 className="size-3.5" />{' '}{t('Belajar lagi')}</button>
        </div>
        <p className={cx('truncate text-[11px] tabular', err ? 'text-amber-300' : 'text-zinc-400')} title={err ?? later.text}>
          {err ?? later.text}
        </p>
      </div>
    </div>
  )
}

function PillButton({ label, onClick, testid, children }: { label: string; onClick: () => void; testid: string; children: React.ReactNode }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} data-testid={testid} className="flex size-7 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white">
      {children}
    </button>
  )
}
