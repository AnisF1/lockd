import { LOCALE, t } from '../../../shared/i18n'
import { BookOpen, Clock3, Coffee, GraduationCap, History, Lock, NotebookPen } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import type { CatalogAppInfo } from '../../../shared/ipc'
import { on, PROFILE } from '../../../shared/profile'
import type { FeatureId } from '../../../shared/profileCore'
import { AppIcon } from '../components/AppIcon'
import { cx } from '../components/ui'
import { call } from '../lib/api'
import { clock } from '../lib/format'
import { useBrowserOn, useNow, useSession } from '../lib/useSession'
import { phaseView } from './sessionInfo'

// "Desktop" Lockd selama sesi: menutupi desktop & ikon Windows. Jendelanya tidak bisa
// difokuskan (klik tetap jalan), jadi tidak pernah menutupi app yang sedang dipakai.

export function BackdropBlank() {
  return <div className="wallpaper h-screen" />
}

const SECTIONS = [
  { route: 'library', label: t('Materi'), icon: BookOpen },
  { route: 'notes', label: t('Catatan'), icon: NotebookPen },
  { route: 'timer', label: t('Timer'), icon: Clock3 },
  { route: 'history', label: t('Riwayat'), icon: History }
]

export function Backdrop() {
  const snap = useSession()
  const now = useNow()
  const [apps, setApps] = useState<CatalogAppInfo[]>([])
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    call<CatalogAppInfo[]>('apps:catalog').then(setApps).catch(() => {})
  }, [])
  useEffect(() => {
    if (!err) return
    const t = setTimeout(() => setErr(null), 4000)
    return () => clearTimeout(t)
  }, [err])
  const launch = (id: string) => call('shell:launch', id).catch((e: Error) => setErr(e.message))
  const browserOn = useBrowserOn()
  const ph = phaseView(snap)
  const d = new Date(now)
  const ready = apps.filter((a) => a.installed && a.enabled)

  return (
    <div className="wallpaper relative h-screen overflow-y-auto text-zinc-100 select-none">
      <div className="mx-auto flex min-h-full w-full max-w-6xl flex-col gap-8 px-12 pt-10 pb-20">
        <div className="mt-auto flex items-end justify-between gap-8">
          <div>
            <p className="text-[72px] leading-none font-semibold tracking-tight tabular">{d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</p>
            <p className="mt-3 text-lg text-zinc-300">{d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>
          <div className="glass w-[380px] rounded-3xl p-6">
            <div className="flex items-center gap-3">
              <span className={cx('flex size-10 items-center justify-center rounded-2xl', ph.tone === 'break' ? 'bg-amber-400/15 text-amber-300' : 'bg-brand-500/20 text-brand-200')}>
                {ph.tone === 'break' ? <Coffee className="size-5" /> : ph.tone === 'done' ? <Lock className="size-5" /> : <GraduationCap className="size-5" />}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-zinc-400">{ph.tone === 'break' ? t('Sedang istirahat') : ph.tone === 'done' ? t('Sesi selesai') : t('Sedang belajar')}</p>
                <p className="truncate text-base font-semibold">{ph.label}</p>
              </div>
              {ph.tone !== 'done' && <p className="text-3xl font-semibold tabular">{clock(ph.remainingMs)}</p>}
            </div>
            <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/10">
              <div className={cx('h-full rounded-full', ph.tone === 'break' ? 'bg-amber-400' : 'bg-brand-400')} style={{ width: `${ph.progress * 100}%` }} />
            </div>
            {snap?.plan && (
              <p className="mt-3 text-xs text-zinc-400">{t('Blok {blockIndex} dari {length} · sisa sesi {totalMs}', { blockIndex: Math.min(snap.blockIndex + 1, snap.plan.blocks.length), length: snap.plan.blocks.length, totalMs: clock(Math.max(0, snap.totalMs - snap.elapsedMs)) })}{ph.nextBreakInMs != null && <>{' · '}{t('istirahat dalam {nextBreakInMs}', { nextBreakInMs: clock(ph.nextBreakInMs) })}</>}
              </p>
            )}
          </div>
        </div>

        <section>
          <SectionTitle>{PROFILE.app.name}</SectionTitle>
          <div className="grid grid-cols-3 gap-3 lg:grid-cols-6">
            <BigTile onClick={() => launch('fortress')} label="Dashboard" icon={<AppIcon id="fortress" size={44} />} />
            {browserOn && <BigTile onClick={() => launch('browser')} label="Browser" icon={<AppIcon id="browser" size={44} />} />}
            {SECTIONS.filter((s) => s.route === 'history' || on(s.route as FeatureId)).map((s) => {
              const Icon = s.icon
              return (
                <BigTile
                  key={s.route}
                  onClick={() => call('shell:open', s.route).catch((e: Error) => setErr(e.message))}
                  label={s.label}
                  icon={
                    <span className="flex size-11 items-center justify-center rounded-[28%] bg-white/10 text-brand-200">
                      <Icon className="size-6" />
                    </span>
                  }
                />
              )
            })}
          </div>
        </section>

        {ready.length > 0 && (
          <section>
            <SectionTitle>{t('App yang diizinkan')}</SectionTitle>
            <div className="grid grid-cols-4 gap-3 lg:grid-cols-6 xl:grid-cols-7">
              {ready.map((a) => (
                <BigTile key={a.id} onClick={() => launch(a.id)} label={a.name} sub={a.desc} icon={<AppIcon id={a.id} src={a.icon} size={44} />} />
              ))}
            </div>
          </section>
        )}
        <p className="mb-auto text-center text-xs leading-relaxed text-zinc-400">{t('Alt + Tab berpindah jendela · Win + ← / → berdampingan · Win + Shift + S screenshot · Win + G Game Bar · Win + I Pengaturan · Win + A Wi-Fi & volume · Ctrl + Alt + Shift + F12 keluar darurat')}</p>
      </div>
      {err && <div className="glass animate-pop absolute top-8 left-1/2 -translate-x-1/2 rounded-xl px-4 py-2 text-sm text-amber-200">{err}</div>}
    </div>
  )
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <p className="mb-3 text-xs font-medium tracking-wider text-zinc-400 uppercase">{children}</p>
}

function BigTile({ icon, label, sub, onClick }: { icon: ReactNode; label: string; sub?: string; onClick: () => void }) {
  return (
    <button onClick={onClick} title={sub ? `${label} — ${sub}` : label} className="tile flex flex-col items-center justify-start gap-2 rounded-2xl border border-white/5 bg-white/[0.04] px-3 py-4 hover:bg-white/[0.09]">
      {icon}
      <span className="line-clamp-2 w-full text-center text-sm leading-tight font-medium break-words">{label}</span>
      {sub && <span className="-mt-0.5 line-clamp-2 w-full text-center text-[11px] leading-snug text-zinc-400">{sub}</span>}
    </button>
  )
}
