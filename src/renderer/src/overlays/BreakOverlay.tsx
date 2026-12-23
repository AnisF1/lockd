import { t } from '../../../shared/i18n'
import { Coffee, EyeOff, MonitorSmartphone } from 'lucide-react'
import { useEffect, useState } from 'react'
import { PROFILE, subjectLabel } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { PostponeBreak } from '../components/PostponeBreak'
import { Button } from '../components/ui'
import { clock } from '../lib/format'
import { setPrefs, useUi } from '../lib/prefs'

const TIPS = [
  t('Berdiri dan regangkan punggung: tarik kedua tangan ke atas selama 15 detik.'),
  t('Minum segelas air. Otak bekerja lebih baik saat terhidrasi.'),
  t('Lihat benda yang jauh selama 20 detik untuk mengistirahatkan mata.'),
  t('Putar bahu ke belakang 10 kali, lalu ke depan 10 kali.'),
  t('Tarik napas 4 detik, tahan 4 detik, buang 6 detik. Ulangi 5 kali.'),
  t('Jalan kaki sebentar di sekitar ruangan.')
]

/** Fase istirahat: kunci dijeda, komputer bebas. Saat habis, app mengunci lagi. */
export function BreakOverlay({ snap }: { snap: SessionSnapshot }) {
  const [tip, setTip] = useState(0)
  useEffect(() => {
    window.dispatchEvent(new Event('fortress:pause-media'))
    const t = setInterval(() => setTip((i) => (i + 1) % TIPS.length), 12000)
    return () => clearInterval(t)
  }, [])
  const next = snap.nextBlock
  // Disembunyikan: dimunculkan lagi lewat tombol "Istirahat" di bilah atas.
  if (!useUi().prefs.breakScreen) return null
  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-bg/97 p-8 text-center" role="region" aria-label={t('Istirahat')} data-testid="break-screen">
      <Button size="sm" variant="ghost" className="absolute top-4 right-4" onClick={() => setPrefs({ breakScreen: false })} title={t('Dimunculkan lagi lewat tombol Istirahat di bilah atas')} data-testid="break-hide">
        <EyeOff className="size-4" /> {t('Sembunyikan')}
      </Button>
      <div className="mb-6 rounded-2xl bg-warn-soft p-4 text-warn">
        <Coffee className="size-8" />
      </div>
      <p className="text-sm text-muted">{t('Istirahat · materi dijeda')}</p>
      <p className="my-4 text-[96px] leading-none font-semibold tabular">{clock(snap.blockRemainingMs)}</p>
      <p key={tip} className="animate-in max-w-lg text-base text-fg">
        {TIPS[tip]}
      </p>
      <div className="mt-8 flex max-w-xl items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left text-sm">
        <MonitorSmartphone className="mt-0.5 size-5 shrink-0 text-ok" />
        <p className="text-muted">{t('Selama istirahat')}{' '}<span className="font-medium text-fg">{t('seluruh komputer bebas dipakai')}</span>{t('. Saat waktunya habis, {short} mengunci lagi dan app di luar daftar ditutup, jadi simpan pekerjaanmu sebelum itu.', { short: PROFILE.app.short })}
        </p>
      </div>
      {next && <p className="mt-6 text-sm text-muted">{t('Setelah ini: {skill} · {minutes} menit', { skill: subjectLabel(next.skill), minutes: next.minutes })}</p>}
      <div className="mt-6">
        <PostponeBreak snap={snap} />
      </div>
    </div>
  )
}
