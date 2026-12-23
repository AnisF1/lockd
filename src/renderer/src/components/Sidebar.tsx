import { BookOpen, BrainCircuit, ChevronsLeft, ChevronsRight, ClipboardCheck, Clock, ExternalLink, History as HistoryIcon, LayoutDashboard, ListTodo, Lock, NotebookPen, Settings, Trophy, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { t } from '../../../shared/i18n'
import type { CatalogAppInfo } from '../../../shared/ipc'
import { on, PROFILE } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { call, IS_WEB } from '../lib/api'
import { whenIdle } from '../lib/idle'
import { useGame } from '../lib/data'
import { setPrefs, useUi } from '../lib/prefs'
import { useBrowserOn } from '../lib/useSession'
import { AppIcon } from './AppIcon'
import { Ring } from './Ring'
import { cx, Kbd, Progress } from './ui'

export type Route = 'dashboard' | 'planner' | 'library' | 'review' | 'evaluate' | 'timer' | 'notes' | 'history' | 'settings' | 'customize' | 'kilat' | 'tasks' | 'progress'

export interface NavItem {
  id: Route | 'browser'
  label: string
  icon?: typeof BookOpen
  /** Pintasan: Ctrl + tombol ini. */
  key?: number | string
}
export const NAV_GROUPS: Array<{ label: string | null; items: NavItem[] }> = [
  {
    label: null,
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, key: 1 },
      { id: 'tasks', label: t('Tugas'), icon: ListTodo, key: 2 }
    ]
  },
  {
    label: t('Belajar'),
    items: [
      { id: 'library', label: t('Materi'), icon: BookOpen, key: 3 },
      { id: 'kilat', label: t('Blitz'), icon: Zap, key: 4 },
      { id: 'review', label: t('Review'), icon: BrainCircuit, key: 5 },
      { id: 'evaluate', label: t('Evaluasi'), icon: ClipboardCheck, key: 6 },
      { id: 'notes', label: t('Catatan'), icon: NotebookPen, key: 7 }
    ]
  },
  {
    label: t('Alat'),
    items: [
      { id: 'timer', label: 'Timer', icon: Clock, key: 8 },
      { id: 'browser', label: 'Browser', key: 9 }
    ]
  },
  {
    label: t('Kamu'),
    items: [
      { id: 'progress', label: t('Progres'), icon: Trophy, key: 0 },
      { id: 'history', label: t('Riwayat'), icon: HistoryIcon, key: 'H' },
      { id: 'settings', label: t('Pengaturan'), icon: Settings, key: ',' }
    ]
  }
]
export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items)

/** Layar yang dimatikan di profil (features) tidak bisa dibuka dari mana pun. */
export function routeOn(r: string): boolean {
  if (r === 'library' || r === 'review' || r === 'timer' || r === 'notes') return on(r)
  if (r === 'kilat') return on('review')
  if (r === 'evaluate') return on('errorLog') || on('scores')
  return true
}

export function Sidebar({ route, onNavigate, snap }: { route: Route; onNavigate: (r: Route) => void; snap: SessionSnapshot }) {
  const [apps, setApps] = useState<CatalogAppInfo[]>([])
  const [err, setErr] = useState<string | null>(null)
  const { prefs } = useUi()
  const full = !prefs.compactNav
  // Dicari setelah layar pertama selesai digambar (di laptop pelan pencarian ini berebut prosesor dengan Dashboard), lalu
  // diperbarui saat jendela dipakai lagi, supaya tanda "berjalan" sesuai keadaan sekarang.
  useEffect(() => {
    let last = 0
    const load = () => {
      if (Date.now() - last < 5000) return
      last = Date.now()
      call<CatalogAppInfo[]>('apps:catalog').then(setApps).catch(() => setApps([]))
    }
    const cancel = whenIdle(() => {
      load()
      window.addEventListener('focus', load)
    }, 3000)
    return () => {
      cancel()
      window.removeEventListener('focus', load)
    }
  }, [snap.locked])
  useEffect(() => {
    if (!err) return
    const x = setTimeout(() => setErr(null), 4000)
    return () => clearTimeout(x)
  }, [err])
  const ready = apps.filter((a) => a.installed && a.enabled)
  const browserOn = useBrowserOn()
  const show = (n: NavItem) => (n.id === 'browser' ? browserOn : routeOn(n.id))
  const txt = full ? 'hidden lg:inline' : 'hidden'
  return (
    <nav aria-label={t('Navigasi utama')} className={cx('flex w-16 shrink-0 flex-col overflow-y-auto border-r border-line bg-bg [scrollbar-width:none]', full && 'lg:w-56')}>
      <ul className="flex flex-col gap-0.5 px-2 pt-3">
        {NAV_GROUPS.map((g, gi) => {
          const items = g.items.filter(show)
          return items.map((n, i) => {
            const Icon = n.icon
            const active = route === n.id || (n.id === 'dashboard' && route === 'planner') || (n.id === 'settings' && route === 'customize')
            return (
              <li key={n.id}>
                {i === 0 && g.label && (full ? <span className="mt-3 mb-1 hidden px-3 text-[11px] font-medium text-muted lg:block pendek:hidden!">{g.label}</span> : null)}
                {i === 0 && gi > 0 && <span className={cx('mx-3 my-2 block border-t border-line pendek:my-1.5', full && 'lg:hidden pendek:block!')} />}
                <button
                  onClick={() => (n.id === 'browser' ? void call('browser:open') : onNavigate(n.id))}
                  title={n.label}
                  data-route={n.id}
                  aria-current={active ? 'page' : undefined}
                  className={cx('group flex h-9 w-full items-center pendek:h-8 justify-center gap-3 rounded-xl px-3 text-sm transition-colors duration-150', full && 'lg:justify-start', active ? 'bg-accent-soft font-medium text-accent-text' : 'text-muted hover:bg-surface-2 hover:text-fg')}
                >
                  {Icon ? <Icon className="size-[18px] shrink-0" /> : <AppIcon id="browser" size={18} className="rounded-[5px]" />}
                  <span className={cx(txt, 'text-left')}>{n.label}</span>
                  {n.id === 'browser' && <ExternalLink className={cx(full ? 'hidden lg:inline' : 'hidden', 'size-3.5 opacity-60')} />}
                  {n.key != null && (
                    <span className={cx(full ? 'hidden xl:inline' : 'hidden', 'ml-auto opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100')}>
                      <Kbd>Ctrl {n.key}</Kbd>
                    </span>
                  )}
                </button>
              </li>
            )
          })
        })}
      </ul>

      {ready.length > 0 && (
        <div className="mt-4 px-2 pendek:mt-2">
          {full && <p className="hidden px-3 pb-1.5 text-[11px] font-medium text-muted lg:block">{t('App yang diizinkan')}</p>}
          <div className={cx('grid grid-cols-1 gap-0.5 border-t border-line pt-3', full && 'lg:grid-cols-5 lg:border-0 lg:pt-0')}>
            {ready.map((a) => (
              <button
                key={a.id}
                title={`${a.name} — ${a.desc}`}
                aria-label={t('Buka {nama}', { nama: a.name })}
                onClick={() => call('shell:launch', a.id).catch((e: Error) => setErr(e.message))}
                className="tile relative flex h-10 items-center pendek:h-9 justify-center rounded-xl hover:bg-surface-2"
              >
                <AppIcon id={a.id} src={a.icon} size={24} />
                {a.running && <span className="absolute top-1 right-1.5 size-1.5 rounded-full bg-emerald-400" aria-label={t('berjalan')} />}
              </button>
            ))}
          </div>
          {err && <p className="mt-2 px-3 text-xs text-warn">{err}</p>}
        </div>
      )}

      <div className="mt-auto flex flex-col gap-2 p-2 pt-4 pendek:pt-2">
        {snap.locked && (
          <div className={cx('hidden items-start gap-2 rounded-xl bg-accent-soft px-3 py-2.5 text-xs text-accent-text', full && 'lg:flex')}>
            <Lock className="mt-0.5 size-3.5 shrink-0" /> {t('Sampai sesi selesai, yang bisa dipakai cuma {short} & app di atas.', { short: PROFILE.app.short })}
          </div>
        )}
        {!snap.locked && <LevelCard full={full} onClick={() => onNavigate('progress')} />}
        {!IS_WEB && (
          <button onClick={() => setPrefs({ compactNav: full })} className="hidden h-8 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg lg:flex" aria-label={full ? t('Kecilkan menu') : t('Lebarkan menu')} title={full ? t('Kecilkan menu') : t('Lebarkan menu')}>
            {full ? <ChevronsLeft className="size-4" /> : <ChevronsRight className="size-4" />}
          </button>
        )}
      </div>
    </nav>
  )
}

function LevelCard({ full, onClick }: { full: boolean; onClick: () => void }) {
  const g = useGame()
  if (!g) return null
  return (
    <button onClick={onClick} title={t('Level {n} · {gelar}', { n: g.level, gelar: g.title })} className={cx('flex items-center justify-center gap-3 rounded-xl p-1.5 text-left hover:bg-surface-2', full && 'lg:justify-start lg:bg-surface lg:p-2.5')}>
      <Ring value={g.levelXp / g.levelNeed} size={36} width={4} label={t('Level {n}', { n: g.level })}>
        <span className="angka text-xs font-semibold">{g.level}</span>
      </Ring>
      <span className={cx('min-w-0 flex-1', full ? 'hidden lg:block' : 'hidden')}>
        <span className="block truncate text-sm font-medium">{g.title}</span>
        <Progress value={g.levelXp / g.levelNeed} className="mt-1 h-1" />
      </span>
    </button>
  )
}
