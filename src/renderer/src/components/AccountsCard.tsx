import { t } from '../../../shared/i18n'
import { CheckCircle2, ExternalLink, LogIn, RefreshCw, ShieldCheck } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import type { AccountInfo } from '../../../shared/ipc'
import { PROFILE } from '../../../shared/profile'
import { Badge, Button, Card, cx, Spinner } from './ui'
import { call } from '../lib/api'

function useAccounts(): { list: AccountInfo[] | null; refresh: () => void; busy: boolean } {
  const [list, setList] = useState<AccountInfo[] | null>(null)
  const [busy, setBusy] = useState(false)
  const refresh = useCallback(() => {
    setBusy(true)
    call<AccountInfo[]>('accounts:status')
      .then(setList)
      .catch(() => setList([]))
      .finally(() => setBusy(false))
  }, [])
  useEffect(refresh, [refresh])
  return { list, refresh, busy }
}

/** Ringkas, untuk Dashboard: hitungan + tombol buka semua + kelola. */
export function AccountsSummary({ onManage }: { onManage: () => void }) {
  const { list, refresh } = useAccounts()
  if (!list || list.every((a) => a.loggedIn)) return null // semua sudah login → tidak perlu ditampilkan
  const ready = list.filter((a) => a.loggedIn).length
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <LogIn className="size-4" />{' '}{t('Masuk ke akunmu')}</span>
      }
      action={
        <Badge tone={ready ? 'accent' : 'neutral'}>
          {t('{ready}/{total} siap', { ready, total: list.length })}
        </Badge>
      }
    >
      <p className="text-sm text-muted">{t('Login sekali di browser {short}, lalu akunmu tetap masuk di setiap sesi berikutnya — tak perlu diulang.', { short: PROFILE.app.short })}</p>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button
          variant="primary"
          onClick={() => {
            void call('accounts:open')
            setTimeout(refresh, 8000)
          }}
          data-testid="accounts-open-all-dash"
        >
          <ExternalLink className="size-4" />{' '}{t('Buka & login semua')}</Button>
        <Button variant="ghost" onClick={onManage}>{t('Kelola akun')}</Button>
      </div>
    </Card>
  )
}

/** Lengkap, untuk Pengaturan: baris per akun dengan status & tombol login. */
export function AccountsCard() {
  const { list, refresh, busy } = useAccounts()
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <LogIn className="size-4" />{' '}{t('Akun online (login sekali)')}</span>
      }
      action={
        <Button size="sm" variant="ghost" onClick={refresh} aria-label={t('Segarkan status login')} disabled={busy}>
          <RefreshCw className={cx('size-4', busy && 'animate-spin')} />{' '}{t('Segarkan')}</Button>
      }
    >
      <p className="text-sm text-muted">
        {t('Browser {short} mengingat akunmu. Login sekali di sini, lalu akunmu tetap masuk di setiap sesi terkunci berikutnya.', { short: PROFILE.app.short })}</p>

      <div className="mt-4 flex flex-col gap-2">
        {!list ? (
          <div className="py-6">
            <Spinner label={t('Memeriksa status login…')} />
          </div>
        ) : (
          list.map((a) => (
            <div key={a.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface-2 px-4 py-3">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: a.color }} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {a.name}
                  {a.loggedIn ? (
                    <Badge tone="ok">
                      <CheckCircle2 className="size-3" />{' '}{t('Sepertinya sudah login')}</Badge>
                  ) : (
                    <Badge tone="neutral">{t('Belum terdeteksi')}</Badge>
                  )}
                </p>
                <p className="text-xs text-muted">{a.desc}</p>
              </div>
              <Button
                size="sm"
                variant={a.loggedIn ? 'ghost' : 'secondary'}
                onClick={() => {
                  void call('accounts:open', a.id)
                  setTimeout(refresh, 8000)
                }}
                data-testid={`accounts-open-${a.id}`}
              >
                <ExternalLink className="size-3.5" /> {a.loggedIn ? t('Buka') : t('Login')}
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button
          variant="primary"
          onClick={() => {
            void call('accounts:open')
            setTimeout(refresh, 8000)
          }}
          data-testid="accounts-open-all"
        >
          <ExternalLink className="size-4" />{' '}{t('Buka semua & login sekaligus')}</Button>
      </div>

      <div className="mt-4 flex items-start gap-2 rounded-xl bg-accent-soft px-4 py-3 text-xs text-accent-text">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" />
        <p>
          {t('Kamu yang mengetik email & sandi di halaman resmi tiap situs — {short} tidak pernah menyimpan atau mengirim kredensialmu. Status di atas hanya perkiraan dari cookie di browser {short2}. Login tidak bisa diimpor dari Chrome/Edge karena browser itu mengenkripsi cookienya secara khusus.', { short: PROFILE.app.short, short2: PROFILE.app.short })}
        </p>
      </div>
    </Card>
  )
}
