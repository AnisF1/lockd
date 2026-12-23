import { t } from '../../../shared/i18n'
import { Lock, Pencil } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { rapat, TOPIK } from '../../../shared/profile'
import { sameCommitment } from '../../../shared/sessionMachine'
import type { SessionSnapshot } from '../../../shared/types'
import { Button, inputCls, noPasteProps } from '../components/ui'
import { call } from '../lib/api'

/** Konfirmasi 2: ketik kalimat komitmen (huruf besar/kecil bebas) → hitung mundur 10 detik → kunci aktif. */
export function CommitmentOverlay({ snap, onEdit }: { snap: SessionSnapshot; onEdit: () => void }) {
  const [expected, setExpected] = useState('')
  const [text, setText] = useState('')
  const [count, setCount] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)
  const started = useRef(false)
  useEffect(() => {
    call<string>('session:commitment').then(setExpected)
  }, [snap.plan])
  const match = expected.length > 0 && sameCommitment(text, expected)

  useEffect(() => {
    if (count === null) return
    if (count === 0) {
      if (started.current) return
      started.current = true
      call('session:start', text).catch((e) => {
        setError(e.message)
        setCount(null)
        started.current = false
      })
      return
    }
    const t = setTimeout(() => setCount((c) => (c === null ? null : c - 1)), 1000)
    return () => clearTimeout(t)
  }, [count, text])

  if (count !== null) {
    return (
      <div className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-bg" role="dialog" aria-modal="true" aria-label={t('Hitung mundur kunci')}>
        <p className="text-sm text-muted">{t('Kunci aktif dalam')}</p>
        <p className="animate-in my-4 text-[160px] leading-none font-semibold tabular" key={count} aria-live="assertive">
          {count}
        </p>
        <p className="mb-8 max-w-md text-center text-sm text-muted">{rapat(t('Tutup aplikasi lain yang masih terbuka. Setelah ini hanya materi {topic} yang bisa dibuka.', { topic: TOPIK }))}</p>
        {count > 0 && (
          <Button onClick={() => setCount(null)} autoFocus>{t('Batal')}</Button>
        )}
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-bg/95 p-8 backdrop-blur" role="dialog" aria-modal="true" aria-labelledby="c2-title">
      <div className="animate-in w-full max-w-2xl">
        <p className="mb-2 text-xs font-semibold tracking-wide text-accent-text uppercase">{t('Konfirmasi 2 dari 2')}</p>
        <h1 id="c2-title" className="text-title font-semibold">{t('Tulis komitmenmu')}</h1>
        <p className="mt-2 text-sm text-muted">{t('Ketik kalimat di bawah ini. Huruf besar atau kecil tidak masalah, tapi tidak bisa ditempel.')}</p>
        <div className="mt-8 rounded-2xl border border-line bg-surface p-6">
          <p className="selectable text-xl font-medium text-accent-text" aria-label={t('Kalimat yang harus diketik')}>
            “{expected}”
          </p>
        </div>
        <input
          {...noPasteProps}
          autoFocus
          className={inputCls + ' mt-6 h-12 text-base'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            // preventDefault: tanpa ini keypress Enter yang sama ikut "menekan" tombol Batal yang langsung difokus.
            e.preventDefault()
            if (match) setCount(10)
          }}
          placeholder={t('Ketik kalimat komitmen…')}
          aria-label={t('Kalimat komitmen')}
          data-testid="commitment-input"
        />
        <p className="mt-2 h-5 text-xs text-muted">{text && !match ? t('Belum sama.') : match ? t('Sudah sama. Tekan Enter atau tombol Kunci.') : ''}</p>
        {error && <p className="mt-2 text-sm text-danger">{error}</p>}
        <div className="mt-6 flex justify-end gap-3">
          <Button
            size="lg"
            onClick={async () => {
              await call('session:edit')
              onEdit()
            }}
          >
            <Pencil className="size-4" />{' '}{t('Ubah rencana')}</Button>
          <Button size="lg" variant="primary" disabled={!match} onClick={() => setCount(10)}>
            <Lock className="size-4" />{' '}{t('Kunci & mulai')}</Button>
        </div>
      </div>
    </div>
  )
}
