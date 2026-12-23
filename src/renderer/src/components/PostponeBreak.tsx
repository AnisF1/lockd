import { t } from '../../../shared/i18n'
import { CalendarClock } from 'lucide-react'
import { useState } from 'react'
import { isMinutes, minuteDigits } from '../../../shared/limits'
import type { SessionSnapshot } from '../../../shared/types'
import { call } from '../lib/api'
import { breakLater } from '../shell/sessionInfo'
import { Button, cx } from './ui'

/** Tunda istirahat N menit (diisi sendiri). Saat belajar: istirahat berikutnya mundur N menit.
 *  Saat istirahat: belajar lagi N menit mulai sekarang, lalu istirahat utuh (baru terpakai < 3 menit) atau sisanya. */
export function PostponeBreak({ snap, compact, onDone }: { snap: SessionSnapshot; compact?: boolean; onDone?: () => void }) {
  const [minutes, setMinutes] = useState('10')
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const n = Number(minutes)
  const valid = isMinutes(n)
  const later = snap.state === 'break' ? breakLater(snap) : null
  const submit = () => {
    if (!valid) return
    setBusy(true)
    call('session:postpone', n)
      .then(() => {
        setErr(null)
        onDone?.()
      })
      .catch((e: Error) => setErr(e.message))
      .finally(() => setBusy(false))
  }
  return (
    <div className={cx('flex flex-col gap-2', compact ? '' : 'items-center')}>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <CalendarClock className="size-4 text-muted" />
        <span className="text-sm text-muted">{t('Tunda istirahat')}</span>
        <input
          value={minutes}
          onChange={(e) => setMinutes(minuteDigits(e.target.value))}
          inputMode="numeric"
          aria-label={t('Berapa menit istirahat ditunda')}
          className="h-8 w-16 rounded-lg border border-line bg-surface-2 px-2 text-center text-sm tabular outline-none focus:border-accent"
        />
        <span className="text-sm text-muted">{t('menit')}</span>
        <Button size="sm" variant="primary" type="submit" disabled={!valid || busy || later?.ok === false}>
          {snap.state === 'break' ? t('Belajar lagi') : t('Tunda')}
        </Button>
      </form>
      {err ? <p className="text-xs text-warn">{err}</p> : later && <p className="tabular text-xs text-muted">{later.text}</p>}
    </div>
  )
}
