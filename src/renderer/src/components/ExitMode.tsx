import { Clock, Feather, Lock, ShieldCheck, type LucideIcon } from 'lucide-react'
import { LOOSEN_COOLDOWN_LABEL } from '../../../shared/config'
import { EXIT_MODES, EXIT_RULES, EXIT_TEXT, fastestExit, isExitMode, type ExitMode } from '../../../shared/exitMode'
import { t } from '../../../shared/i18n'
import type { SettingsData } from '../../../shared/ipc'
import { call, IS_WEB } from '../lib/api'
import { dateTime } from '../lib/format'
import { Badge, Button, Card, cx } from './ui'

export const EXIT_ICON: Record<ExitMode, LucideIcon> = { santai: Feather, ketat: ShieldCheck, sangat: Lock }

const tercepat = (m: ExitMode) => t('{n} menit', { n: fastestExit(m) })

/** Baris pembanding: satu hal, tiga jawaban. */
const BARIS: Array<{ judul: string; isi: (m: ExitMode) => string }> = [
  { judul: t('Cocok untuk'), isi: (m) => EXIT_TEXT[m].cocok },
  { judul: t('Cara membuka'), isi: (m) => EXIT_TEXT[m].cara },
  { judul: t('Yang harus dilakukan'), isi: (m) => EXIT_TEXT[m].langkah },
  { judul: t('Paling cepat keluar'), isi: (m) => (EXIT_RULES[m].reasonWords ? t('{waktu}, ditambah waktu menulis', { waktu: tercepat(m) }) : tercepat(m)) },
  { judul: t('Streak'), isi: (m) => (EXIT_RULES[m].violation ? t('Kembali ke 0') : t('Tetap aman')) },
  { judul: t('Sesi berikutnya'), isi: (m) => (EXIT_RULES[m].longerNext ? t('Wajib lebih lama, sampai satu sesi penuh selesai') : t('Tidak berubah')) },
  { judul: t('Catatan di Riwayat'), isi: (m) => (EXIT_RULES[m].violation ? t('Pelanggaran') : t('Keluar lebih awal')) },
  { judul: t('Laptop dimatikan saat sesi'), isi: (m) => (EXIT_RULES[m].violation ? t('Dihitung pelanggaran') : t('Dicatat saja')) }
]

/** Pilihan tiga mode keluar beserta penjelasan dan bedanya. */
export function ExitModeCard({ data, disabled, onPick, reload }: { data: SettingsData; disabled: boolean; onPick: (m: ExitMode) => void; reload: () => void }) {
  const cur = data.settings.exitMode
  const p = data.pending.find((x) => x.key === 'exitMode' && isExitMode(x.value))
  const menunggu = p?.value as ExitMode | undefined
  const cancel = () => p && void call('settings:cancel', p.id).then(reload)
  return (
    <Card title={t('Mode keluar saat belajar')}>
      <p className="text-sm text-muted">{t('Seberapa sulit berhenti sebelum waktu sesi habis. Pilih sebelum mulai: mode tidak bisa diganti selama sesi berjalan.')}</p>
      <div role="radiogroup" aria-label={t('Mode keluar saat belajar')} className="mt-4 grid gap-3 @xl:grid-cols-3">
        {EXIT_MODES.map((m) => {
          const Icon = EXIT_ICON[m]
          const on = cur === m
          return (
            <button
              key={m}
              role="radio"
              aria-checked={on}
              disabled={disabled}
              data-testid={`exit-${m}`}
              onClick={() => (on ? cancel() : m !== menunggu && onPick(m))}
              className={cx('flex flex-col items-start gap-1.5 rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed', on ? 'border-accent bg-accent-soft' : 'border-line enabled:hover:border-accent/50')}
            >
              <span className="flex w-full items-center justify-between gap-2">
                <Icon className={cx('size-5', on ? 'text-accent-text' : 'text-muted')} />
                {on ? <Badge tone="accent">{t('Dipakai')}</Badge> : m === menunggu ? <Badge tone="warn">{t('Menunggu')}</Badge> : null}
              </span>
              <span className="text-sm font-semibold">{EXIT_TEXT[m].label}</span>
              <span className={cx('text-xs', on ? 'text-accent-text' : 'text-muted')}>{EXIT_TEXT[m].langkah}</span>
            </button>
          )
        })}
      </div>
      {p && menunggu && (
        <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl bg-warn-soft px-4 py-2 text-sm text-warn" role="status" data-testid="exit-pending">
          <Clock className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 basis-48">{t('{mode} mulai berlaku {waktu}.', { mode: EXIT_TEXT[menunggu].label, waktu: dateTime(p.effectiveAt) })}</span>
          <Button size="sm" variant="ghost" disabled={disabled} onClick={cancel}>
            {t('Batalkan')}
          </Button>
        </div>
      )}

      <h3 className="mt-6 text-sm font-semibold">{t('Bedanya')}</h3>
      <div role="table" aria-label={t('Perbandingan mode keluar')} className="mt-2 text-xs">
        <Baris judul="" sel={(m) => <span className="font-semibold">{EXIT_TEXT[m].label}</span>} cur={cur} kepala />
        {BARIS.map((b) => (
          <Baris key={b.judul} judul={b.judul} sel={b.isi} cur={cur} />
        ))}
      </div>

      <div className="mt-5 space-y-2 text-xs leading-5 text-muted">
        <p>
          <strong className="font-semibold text-fg">{t('Sama di semua mode:')}</strong>{' '}
          {t('situs dan app yang diblokir, istirahat bebas, menit belajar yang sudah tersimpan, dan keluar tanpa syarat begitu waktu sesi habis. Pintasan darurat dan PEMULIHAN_SISTEM.bat juga selalu berfungsi.')}
        </p>
        <p>
          <strong className="font-semibold text-fg">{t('Mengganti mode:')}</strong>{' '}
          {data.exitFree
            ? IS_WEB
              ? t('di demo ini langsung berlaku. Di app Windows, pindah ke mode yang lebih longgar menunggu {lama}.', { lama: LOOSEN_COOLDOWN_LABEL })
              : t('bebas sampai sesi terkunci pertamamu. Setelah itu, pindah ke mode yang lebih longgar menunggu {lama}.', { lama: LOOSEN_COOLDOWN_LABEL })
            : t('ke yang lebih ketat langsung berlaku. Ke yang lebih longgar menunggu {lama}, supaya aturannya tidak dilepas saat kamu sedang tergoda.', { lama: LOOSEN_COOLDOWN_LABEL })}
        </p>
      </div>
    </Card>
  )
}

function Baris({ judul, sel, cur, kepala }: { judul: string; sel: (m: ExitMode) => React.ReactNode; cur: ExitMode; kepala?: boolean }) {
  return (
    <div role="row" className={cx('grid grid-cols-3 gap-x-2 @xl:grid-cols-[8.5rem_repeat(3,minmax(0,1fr))]', !kepala && 'border-t border-line')}>
      <span role="rowheader" className={cx('col-span-3 pt-2.5 text-muted @xl:col-span-1 @xl:py-2.5', kepala && 'max-@xl:hidden')}>
        {judul}
      </span>
      {EXIT_MODES.map((m) => (
        <span key={m} role={kepala ? 'columnheader' : 'cell'} className={cx('px-2 py-2.5', m === cur && 'bg-accent-soft', m === cur && kepala && 'rounded-t-lg')}>
          {sel(m)}
        </span>
      ))}
    </div>
  )
}
