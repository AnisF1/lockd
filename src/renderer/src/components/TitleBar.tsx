import { FlaskConical, Lock, RotateCcw } from 'lucide-react'
import { useState } from 'react'
import { LANG, t } from '../../../shared/i18n'
import { PROFILE } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { IS_DEV_BUILD, IS_WEB } from '../lib/api'
import { Logo } from './Logo'
import { cx } from './ui'

/** Bilah judul kustom. Tombol minimize/maximize/close bawaan Windows (termasuk menu Snap
 *  Layout saat kursor di atas tombol maximize) digambar sistem di sisi kanan. */
export function TitleBar({ snap }: { snap: SessionSnapshot | null }) {
  return (
    <div className={`drag flex h-10 shrink-0 items-center gap-3 overflow-hidden bg-bg pl-4 whitespace-nowrap ${IS_WEB ? 'pr-4' : 'pr-[150px]'}`}>
      <Logo size={22} />
      <span className="truncate text-sm font-semibold">{PROFILE.app.name}</span>
      {snap?.locked && (
        <span className="flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-text">
          <Lock className="size-3" /> {t('Mode belajar terkunci')}
        </span>
      )}
      {IS_DEV_BUILD && !IS_WEB && (
        <span className="flex items-center gap-1.5 rounded-full bg-warn-soft px-2.5 py-0.5 text-xs font-medium text-warn">
          <FlaskConical className="size-3" /> DEV<span className="hidden lg:inline"> · {t('1 menit = 1 detik')}</span>
        </span>
      )}
      {IS_WEB && <DemoBar />}
    </div>
  )
}

/** Versi web: penanda demo dan tombol untuk mengulang dengan data contoh atau dari kosong. */
function DemoBar() {
  const demo = window.fortress.demo
  const [ask, setAsk] = useState(false)
  if (!demo) return null
  const link = 'flex h-7 shrink-0 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted hover:bg-surface-2 hover:text-fg'
  return (
    <div className="ml-auto flex shrink-0 items-center gap-1">
      {ask ? (
        <>
          <span className="hidden text-xs text-muted md:inline">{t('Isi demo di browser ini bakal dihapus. Lanjut?')}</span>
          <button className={link} onClick={() => demo.ganti(true)} data-testid="demo-contoh">{t('Pakai data contoh')}</button>
          <button className={link} onClick={() => demo.ganti(false)} data-testid="demo-kosong">{t('Mulai dari kosong')}</button>
          <button className={link} onClick={() => setAsk(false)}>{t('Batal')}</button>
        </>
      ) : (
        <>
          <span className="hidden text-xs text-muted md:inline">{demo.contoh ? t('Demo web dengan data contoh') : t('Demo web')}</span>
          <button className={link} onClick={() => setAsk(true)} data-testid="demo-ulang">
            <RotateCcw className="size-3.5" /> {t('Mulai ulang')}
          </button>
          {demo.repo && (
            <a className={cx(link, 'max-md:hidden')} href={demo.repo} target="_blank" rel="noreferrer">
              {t('Source code')}
            </a>
          )}
          <a className={link} href={LANG === 'en' ? '../?lang=en' : '../id/?lang=id'} data-testid="demo-tentang">
            {t('Tentang {app}', { app: 'Lockd' })}
          </a>
        </>
      )}
    </div>
  )
}
