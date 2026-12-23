import { t } from '../../../shared/i18n'
import { LogOut, PartyPopper, Play, Timer } from 'lucide-react'
import { useState } from 'react'
import { EXTENSION_OPTIONS } from '../../../shared/config'
import { isMinutes, minuteDigits } from '../../../shared/limits'
import type { SessionSnapshot } from '../../../shared/types'
import { Button, Modal } from '../components/ui'
import { call } from '../lib/api'
import { minutesLabel } from '../lib/format'

/** Waktu habis: keluar sekarang (semua kunci dilepas) atau lanjut belajar. */
export function TimeUpModal({ snap }: { snap: SessionSnapshot }) {
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<string | null>(null)
  const [own, setOwn] = useState('')
  const n = Number(own)
  const extend = (m: number) => {
    setBusy(true)
    call('session:extend', m)
      .catch((e: Error) => setResult(e.message))
      .finally(() => setBusy(false))
  }
  const extended = snap.plan?.blocks.some((b) => b.extension)
  return (
    <Modal open labelledBy="tu-title">
      <div className="flex flex-col items-center text-center">
        <div className="mb-4 rounded-2xl bg-ok-soft p-4 text-ok">
          <PartyPopper className="size-8" />
        </div>
        <h1 id="tu-title" className="text-title font-semibold">{t('Waktu belajar habis')}</h1>
        <p className="mt-2 text-sm text-muted">{t('{extended} Mau keluar atau lanjut belajar?', { extended: extended ? t('Waktu tambahannya habis.') : t('Sesi selesai dan sudah dicatat.') })}</p>
        <Button
          size="lg"
          variant="primary"
          className="mt-8 w-full"
          disabled={busy}
          autoFocus
          data-testid="exit-now"
          onClick={async () => {
            setBusy(true)
            const r = await call<{ ok: boolean; diffs: string[] }>('session:exit')
            setResult(r.ok ? null : t('Pemulihan sistem perlu dicek: {join}', { join: r.diffs.join(', ') }))
            setBusy(false)
          }}
        >
          <LogOut className="size-4" />{' '}{t('Keluar sekarang')}</Button>
        <p className="mt-6 mb-3 text-xs text-muted">{t('atau lanjut belajar')}</p>
        <div className="grid w-full grid-cols-3 gap-3">
          {EXTENSION_OPTIONS.map((m) => (
            <Button key={m} className="whitespace-nowrap" disabled={busy} onClick={() => extend(m)}>
              <Timer className="size-4" />{' '}{t('+{m} mnt', { m })}</Button>
          ))}
        </div>
        <form
          className="mt-3 flex w-full items-center gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (isMinutes(n) && !busy) extend(n)
          }}
        >
          <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-line bg-bg px-3 text-sm focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/30">
            <input value={own} onChange={(e) => setOwn(minuteDigits(e.target.value))} inputMode="numeric" placeholder={t('Isi sendiri')} aria-label={t('Tambah waktu, isi sendiri (menit)')} className="isian w-full min-w-0 bg-transparent tabular" data-testid="extend-own" />
            <span className="shrink-0 text-xs text-muted">{t('menit')}</span>
          </label>
          <Button type="submit" className="whitespace-nowrap" disabled={busy || !isMinutes(n)} data-testid="extend-go">
            <Play className="size-4" /> {t('Lanjut belajar')}
          </Button>
        </form>
        <p className="mt-2 h-4 text-xs text-muted" aria-live="polite">{n >= 60 ? t('Sama dengan {lama}', { lama: minutesLabel(n) }) : t('Bebas berapa menit aja, nggak ada batasnya.')}</p>
        {result && <p className="mt-4 text-sm text-danger">{result}</p>}
      </div>
    </Modal>
  )
}
