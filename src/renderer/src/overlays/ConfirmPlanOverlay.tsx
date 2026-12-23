import { t } from '../../../shared/i18n'
import { CalendarCheck, Pencil } from 'lucide-react'
import { EXIT_TEXT } from '../../../shared/exitMode'
import { planMinutes } from '../../../shared/plan'
import { rapat, subjectLabel, TOPIK } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { EXIT_ICON } from '../components/ExitMode'
import { Timeline } from '../components/Timeline'
import { Button } from '../components/ui'
import { call } from '../lib/api'
import { endLabel, minutesLabel, timeOnly } from '../lib/format'

/** Konfirmasi 1: ringkasan visual rencana. */
export function ConfirmPlanOverlay({ snap, onEdit }: { snap: SessionSnapshot; onEdit: () => void }) {
  const plan = snap.plan!
  const total = planMinutes(plan)
  const start = Date.now()
  const end = start + total * snap.minuteMs
  const ExitIcon = EXIT_ICON[snap.exitMode]
  const study = plan.blocks.filter((b) => b.kind === 'study').reduce((s, b) => s + b.minutes, 0)
  return (
    <div className="fixed inset-0 z-30 flex overflow-y-auto bg-bg/95 p-8 backdrop-blur" role="dialog" aria-modal="true" aria-labelledby="c1-title">
      <div className="animate-in m-auto w-full max-w-3xl">
        <p className="mb-2 text-xs font-semibold tracking-wide text-accent-text uppercase">{t('Konfirmasi 1 dari 2')}</p>
        <h1 id="c1-title" className="text-title font-semibold">{t('Cek dulu rencana belajarmu')}</h1>
        <p className="mt-2 text-sm text-muted">{rapat(t('Setelah dikunci, laptop cuma bisa dipakai buat belajar {topic} sampai waktunya habis.', { topic: TOPIK }))}</p>
        <div className="mt-8 grid grid-cols-3 gap-4">
          <Stat label={t('Dimulai')} value={timeOnly(start)} />
          <Stat label={t('Berakhir')} value={endLabel(start, end)} />
          <Stat label={t('Total')} value={minutesLabel(total)} sub={t('{study} belajar', { study: minutesLabel(study) })} />
        </div>
        <div className="mt-8 rounded-2xl border border-line bg-surface p-6">
          <Timeline plan={plan} start={start} minuteMs={snap.minuteMs} />
        </div>
        {plan.goals && plan.goals.length > 0 && (
          <div className="mt-4 rounded-2xl border border-line bg-surface p-6">
            <p className="text-xs font-medium text-muted">{t('Target sesi ini')}</p>
            <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
              {plan.goals.map((g, i) => (
                <li key={i}>
                  {g.text} <span className="text-xs text-muted">· {subjectLabel(g.skill)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-4 flex items-start gap-3 rounded-2xl border border-line bg-surface px-6 py-4 text-sm" data-testid="plan-exit-mode">
          <ExitIcon className="mt-0.5 size-4 shrink-0 text-accent-text" />
          <p>
            <span className="font-semibold">{t('Mode keluar: {mode}', { mode: EXIT_TEXT[snap.exitMode].label })}</span>
            <span className="block text-xs leading-5 text-muted">{t('Kalau berhenti sebelum waktunya habis: {langkah}. Bisa diganti di Pengaturan sebelum sesi mulai.', { langkah: kecil(EXIT_TEXT[snap.exitMode].langkah) })}</span>
          </p>
        </div>
        <div className="mt-8 flex justify-end gap-3">
          <Button
            size="lg"
            onClick={async () => {
              await call('session:edit')
              onEdit()
            }}
          >
            <Pencil className="size-4" />{' '}{t('Ubah')}</Button>
          <Button size="lg" variant="primary" autoFocus onClick={() => call('session:confirm')}>
            <CalendarCheck className="size-4" />{' '}{t('Sudah benar')}</Button>
        </div>
      </div>
    </div>
  )
}

const kecil = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface p-6">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-title font-semibold tabular">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted">{sub}</p>}
    </div>
  )
}
