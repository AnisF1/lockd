import { LOCALE, t } from '../../../shared/i18n'
import { Coffee, GraduationCap, LayoutGrid, Lock, Maximize2, Minus, PanelsTopLeft, Plus, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { CatalogAppInfo, ShellWindowItem } from '../../../shared/ipc'
import { PROFILE, subjectLabel } from '../../../shared/profile'
import { SNAP_LAYOUTS } from '../../../shared/windowPolicy'
import { AppIcon } from '../components/AppIcon'
import { cx } from '../components/ui'
import { call, useEvent } from '../lib/api'
import { blockMinutes, clock } from '../lib/format'
import { useBrowserOn, useNow, useSession, useShellWindows } from '../lib/useSession'
import { phaseView } from './sessionInfo'

// Dock = pengganti taskbar selama sesi. Jendelanya tidak pernah merebut fokus, sehingga
// "jendela aktif" tetap app yang sedang dipakai (penting untuk menu tata letak).

const PINNED = ['fortress', 'browser', 'word', 'excel', 'powerpoint', 'onenote', 'notepad', 'explorer']

interface Group {
  id: string
  name: string
  icon: string | null
  windows: ShellWindowItem[]
  launchable: boolean
}

type Pop = { kind: 'apps' } | { kind: 'layout'; target: ShellWindowItem | null } | { kind: 'session' } | { kind: 'group'; id: string } | null

const keyOf = (w: ShellWindowItem) => (w.kind === 'main' ? 'fortress' : w.kind === 'browser' ? 'browser' : (w.appId ?? `x:${w.name}`))

function useCatalog(): CatalogAppInfo[] {
  const [apps, setApps] = useState<CatalogAppInfo[]>([])
  useEffect(() => {
    const load = () => call<CatalogAppInfo[]>('apps:catalog').then(setApps).catch(() => {})
    load()
    const t = setInterval(load, 15000)
    return () => clearInterval(t)
  }, [])
  return apps
}

export function Dock() {
  const snap = useSession()
  const windows = useShellWindows()
  const apps = useCatalog()
  const now = useNow()
  const [pop, setPop] = useState<Pop>(null)
  const [error, setError] = useState<string | null>(null)
  const barH = useRef(window.innerHeight)
  if (!pop && window.innerHeight < 120) barH.current = window.innerHeight

  useEffect(() => {
    void call('shell:popover', pop !== null)
  }, [pop])
  useEffect(() => {
    if (!error) return
    const t = setTimeout(() => setError(null), 4000)
    return () => clearTimeout(t)
  }, [error])
  useEvent<{ text: string }>('shell:notice', (n) => setError(n.text))

  const run = (p: Promise<unknown>) => p.catch((e: Error) => setError(e.message))
  const active = windows.find((w) => w.active) ?? null
  const browserOn = useBrowserOn()

  const groups = useMemo<Group[]>(() => {
    const out: Group[] = []
    const ok = (id: string) => apps.find((a) => a.id === id && a.installed && a.enabled)
    for (const id of PINNED) {
      if (id === 'fortress') out.push({ id, name: PROFILE.app.name, icon: null, windows: [], launchable: true })
      else if (id === 'browser') {
        if (browserOn) out.push({ id, name: 'Browser', icon: null, windows: [], launchable: true })
      }
      else {
        const a = ok(id)
        if (a) out.push({ id, name: a.name, icon: a.icon, windows: [], launchable: true })
      }
    }
    for (const w of windows) {
      const k = keyOf(w)
      let g = out.find((x) => x.id === k)
      if (!g) {
        g = { id: k, name: w.name, icon: w.icon, windows: [], launchable: !!ok(k) }
        out.push(g)
      }
      if (!g.icon && w.icon) g.icon = w.icon
      g.windows.push(w)
    }
    return out
  }, [windows, apps, browserOn])

  const clickGroup = (g: Group) => {
    setPop(null)
    if (!g.windows.length) return run(call('shell:launch', g.id))
    if (g.windows.length === 1) {
      const w = g.windows[0]
      return run(w.active && !w.min ? call('shell:winop', 'min', w.hwnd) : call('shell:activate', w.hwnd))
    }
    setPop({ kind: 'group', id: g.id })
  }

  const ph = phaseView(snap)
  const d = new Date(now)
  // Setinggi taskbar aslinya: 48 px di Windows 11, 40 px di Windows 10. Tombol mengikuti, tidak pernah keluar dari bilah.
  const btn = Math.max(28, Math.min(44, barH.current - 4))
  return (
    <div className="relative flex h-screen flex-col justify-end text-zinc-100 select-none">
      {pop && <div className="absolute inset-0" style={{ background: 'rgba(0,0,0,0.001)' }} onMouseDown={() => setPop(null)} />}

      {pop && (
        // Ruang panel = dari atas layar sampai dock; panel yang lebih tinggi dari itu di-scroll, tidak terpotong.
        <div className="pointer-events-none absolute inset-x-0 top-2 flex flex-col items-center justify-end px-3" style={{ bottom: barH.current + 8 }}>
          <div className="pointer-events-auto flex max-h-full min-h-0 flex-col">
            {pop.kind === 'apps' && <AppsPanel apps={apps} onLaunch={(id) => (setPop(null), run(call('shell:launch', id)))} />}
            {pop.kind === 'layout' && <LayoutPanel target={pop.target} onDone={() => setPop(null)} onError={setError} />}
            {pop.kind === 'session' && snap && <SessionPanel onClose={() => setPop(null)} onError={setError} />}
            {pop.kind === 'group' && (
              <GroupPanel
                group={groups.find((g) => g.id === pop.id)}
                onPick={(w) => (setPop(null), run(call('shell:activate', w.hwnd)))}
                onNew={(id) => (setPop(null), run(call('shell:launch', id)))}
              />
            )}
          </div>
        </div>
      )}

      {error && (
        <div className="pointer-events-none absolute inset-x-0 flex justify-center" style={{ bottom: barH.current + 8 }}>
          <div className="glass animate-pop rounded-xl px-4 py-2 text-sm text-amber-200">{error}</div>
        </div>
      )}

      <div className="flex shrink-0 items-center gap-1 border-t border-white/10 bg-[#0e0e15] px-2" style={{ height: barH.current, '--btn': `${btn}px` } as CSSProperties} role="toolbar" aria-label={t('Dock {short}', { short: PROFILE.app.short })}>
        <DockButton label={t('Semua app')} onClick={() => setPop(pop?.kind === 'apps' ? null : { kind: 'apps' })} active={pop?.kind === 'apps'}>
          <span className="flex size-8 items-center justify-center rounded-lg bg-white/10 text-zinc-100">
            <LayoutGrid className="size-4.5" />
          </span>
        </DockButton>
        <div className="mx-1 h-6 w-px bg-white/10" />
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-hidden">
          {groups.map((g) => {
            const isActive = g.windows.some((w) => w.active && !w.min)
            return (
              <DockButton key={g.id} label={g.windows.length ? `${g.name} — ${g.windows[0].title}` : t('Buka {name}', { name: g.name })} onClick={() => clickGroup(g)} active={isActive}>
                <AppIcon id={g.id} src={g.icon} size={btn < 40 ? 22 : 26} />
                {g.windows.length > 0 && <span className={cx('absolute bottom-0.5 h-1 rounded-full transition-all', isActive ? 'w-4 bg-brand-400' : 'w-1.5 bg-zinc-400')} />}
              </DockButton>
            )
          })}
        </div>

        <DockButton label={t('Tata letak jendela')} onClick={() => setPop(pop?.kind === 'layout' ? null : { kind: 'layout', target: active })} active={pop?.kind === 'layout'}>
          <PanelsTopLeft className="size-5 text-zinc-300" />
        </DockButton>

        <button
          onClick={() => setPop(pop?.kind === 'session' ? null : { kind: 'session' })}
          className={cx('ml-1 flex h-9 items-center gap-2 rounded-xl px-3 text-sm transition-colors hover:bg-white/10', ph.tone === 'break' ? 'text-amber-200' : 'text-zinc-100')}
          aria-label={t('Status sesi')}
        >
          {ph.tone === 'break' ? <Coffee className="size-4" /> : ph.tone === 'done' ? <Lock className="size-4" /> : <GraduationCap className="size-4 text-brand-300" />}
          <span className="hidden font-medium sm:inline">{ph.label}</span>
          {ph.tone !== 'done' && ph.tone !== 'idle' && <span className="tabular font-semibold">{clock(ph.remainingMs)}</span>}
          <span className="h-1.5 w-14 overflow-hidden rounded-full bg-white/10">
            <span className={cx('block h-full rounded-full', ph.tone === 'break' ? 'bg-amber-400' : 'bg-brand-400')} style={{ width: `${ph.progress * 100}%` }} />
          </span>
        </button>

        <div className="ml-2 flex flex-col items-end pr-2 leading-tight">
          <span className="tabular text-sm font-medium">{d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="text-[11px] text-zinc-400">{d.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
        </div>
      </div>
    </div>
  )
}

function DockButton({ label, onClick, active, children }: { label: string; onClick: () => void; active?: boolean; children: ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cx('relative flex size-(--btn) shrink-0 items-center justify-center rounded-xl transition-colors duration-150 hover:bg-white/10', active && 'bg-white/10')}
    >
      {children}
    </button>
  )
}

function Panel({ title, sub, children, width = 560 }: { title: string; sub?: ReactNode; children: ReactNode; width?: number }) {
  return (
    <div className="glass animate-pop flex max-h-full min-h-0 flex-col rounded-2xl py-5" style={{ width: `min(${width}px, calc(100vw - 24px))` }}>
      <div className="shrink-0 px-5">
        <p className="text-sm font-semibold">{title}</p>
        {sub && <p className="mt-0.5 text-xs leading-snug text-zinc-400">{sub}</p>}
      </div>
      <div className="mt-4 min-h-0 flex-1 overflow-y-auto px-5">{children}</div>
    </div>
  )
}

const FORTRESS_SHORTCUTS = [
  { id: 'fortress', name: PROFILE.app.short, desc: t('Dashboard & materi') },
  { id: 'browser', name: 'Browser', desc: t('Situs belajar') }
]

function AppsPanel({ apps, onLaunch }: { apps: CatalogAppInfo[]; onLaunch: (id: string) => void }) {
  const browserOn = useBrowserOn()
  const ready = apps.filter((a) => a.installed && a.enabled)
  const cats: Array<[string, CatalogAppInfo[]]> = [
    [t('Office'), ready.filter((a) => a.category === 'office')],
    [t('Alat'), ready.filter((a) => a.category === 'tools')],
    [t('Media & kelas'), ready.filter((a) => a.category === 'media')],
    [t('AI & chat'), ready.filter((a) => a.category === 'chat')]
  ]
  return (
    <Panel title={t('App yang bisa dipakai')} sub={t('Hanya app ini yang boleh terbuka selama sesi')} width={680}>
      <div className="grid grid-cols-6 gap-1">
        {FORTRESS_SHORTCUTS.filter((a) => a.id !== 'browser' || browserOn).map((a) => (
          <Tile key={a.id} id={a.id} name={a.name} onClick={() => onLaunch(a.id)} />
        ))}
      </div>
      {cats.map(([label, list]) =>
        list.length ? (
          <div key={label} className="mt-3">
            <p className="mb-1 px-1 text-[11px] font-medium tracking-wide text-zinc-400 uppercase">{label}</p>
            <div className="grid grid-cols-6 gap-1">
              {list.map((a) => (
                <Tile key={a.id} id={a.id} name={a.name} icon={a.icon} running={a.running} onClick={() => onLaunch(a.id)} />
              ))}
            </div>
          </div>
        ) : null
      )}
    </Panel>
  )
}

function Tile({ id, name, icon, running, onClick }: { id: string; name: string; icon?: string | null; running?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="tile flex flex-col items-center justify-start gap-1.5 rounded-xl px-1 py-2.5 hover:bg-white/10" title={running ? t('{name} (sedang terbuka)', { name }) : name}>
      <AppIcon id={id} src={icon} size={34} />
      {/* Nama panjang ("Pengaturan Windows") turun ke baris kedua, tidak dipotong "…". */}
      <span className="line-clamp-2 min-h-[2lh] w-full text-center text-xs leading-tight break-words text-zinc-200">{name}</span>
      <span className={cx('size-1 rounded-full', running ? 'bg-emerald-400' : 'bg-transparent')} />
    </button>
  )
}

function LayoutPanel({ target, onDone, onError }: { target: ShellWindowItem | null; onDone: () => void; onError: (m: string) => void }) {
  const go = (p: Promise<unknown>) => p.then(onDone).catch((e: Error) => onError(e.message))
  return (
    <Panel title={t('Tata letak jendela')} sub={target ? t('Untuk: {title}', { title: target.title }) : t('Klik dulu jendela yang mau ditata, lalu buka menu ini')} width={540}>
      <div className="grid grid-cols-3 gap-3">
        {SNAP_LAYOUTS.map((l) => (
          <div key={l.id} className="flex flex-col gap-1.5">
            <div className="relative h-[72px] rounded-lg border border-white/10 bg-white/[0.03] p-1">
              {l.zones.map((z, i) => (
                <button
                  key={i}
                  disabled={!target}
                  onClick={() => target && go(call('shell:snap', l.id, i, target.hwnd))}
                  aria-label={t('{label}, bagian {i}', { label: l.label, i: i + 1 })}
                  className="absolute rounded-md border border-white/15 bg-white/10 transition-colors hover:border-brand-300 hover:bg-brand-500/70 disabled:opacity-40"
                  style={{ left: `calc(${z[0] * 100}% + 3px)`, top: `calc(${z[1] * 100}% + 3px)`, width: `calc(${z[2] * 100}% - 6px)`, height: `calc(${z[3] * 100}% - 6px)` }}
                />
              ))}
            </div>
            <span className="text-center text-[11px] text-zinc-400">{l.label}</span>
          </div>
        ))}
      </div>
      <div className="mt-4 flex gap-2">
        <PanelBtn disabled={!target} onClick={() => target && go(call('shell:winop', 'max', target.hwnd))}>
          <Maximize2 className="size-3.5" />{' '}{t('Layar penuh')}</PanelBtn>
        <PanelBtn disabled={!target} onClick={() => target && go(call('shell:winop', 'min', target.hwnd))}>
          <Minus className="size-3.5" />{' '}{t('Kecilkan')}</PanelBtn>
        <PanelBtn disabled={!target || target.kind === 'main'} onClick={() => target && go(call('shell:winop', 'close', target.hwnd))}>
          <X className="size-3.5" />{' '}{t('Tutup')}</PanelBtn>
      </div>
      <p className="mt-3 text-[11px] text-zinc-400">{t('Pintasan: Win + ← / → setengah layar, Win + ↑ penuh, Win + ↓ kecilkan. Alt + Tab berpindah jendela.')}</p>
    </Panel>
  )
}

function PanelBtn({ children, onClick, disabled }: { children: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button disabled={disabled} onClick={onClick} className="flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-medium hover:bg-white/15 disabled:opacity-40">
      {children}
    </button>
  )
}

function SessionPanel({ onClose, onError }: { onClose: () => void; onError: (m: string) => void }) {
  const snap = useSession()
  if (!snap?.plan) return null
  const ph = phaseView(snap)
  let start = 0
  const blocks = snap.plan.blocks.map((b, i) => {
    const s = start
    start += b.minutes
    return { ...b, i, startMin: s }
  })
  const postpone = (m: number) =>
    call('session:postpone', m)
      .then(onClose)
      .catch((e: Error) => onError(e.message))
  return (
    <Panel title={t('Sesi belajar')} sub={t('Sisa sesi {totalMs}', { totalMs: clock(Math.max(0, snap.totalMs - snap.elapsedMs)) })} width={440}>
      <ol className="flex max-h-64 flex-col gap-1 overflow-auto pr-1">
        {blocks.map((b) => (
          <li key={b.i} className={cx('flex items-center gap-3 rounded-lg px-3 py-2 text-sm', b.i === snap.blockIndex ? 'bg-brand-500/20 text-white' : b.i < snap.blockIndex ? 'text-zinc-500' : 'text-zinc-300')}>
            {b.kind === 'break' ? <Coffee className="size-4 text-amber-300" /> : <GraduationCap className="size-4 text-brand-300" />}
            <span className="flex-1">{b.kind === 'break' ? t('Istirahat') : subjectLabel(b.skill)}</span>
            <span className="tabular text-xs text-zinc-400">{t('{n} mnt', { n: blockMinutes(b.minutes) })}</span>
          </li>
        ))}
      </ol>
      {ph.nextBreakInMs != null && (
        <div className="mt-4 rounded-xl bg-white/5 p-3">
          <p className="text-xs text-zinc-300">{t('Istirahat berikutnya dalam')}{' '}<span className="tabular font-semibold">{clock(ph.nextBreakInMs)}</span>{t('. Tunda istirahat:')}</p>
          <div className="mt-2 flex gap-2">
            {[5, 10, 15, 30].map((m) => (
              <PanelBtn key={m} onClick={() => postpone(m)}>
                <Plus className="size-3" />{' '}{t('{m} menit', { m })}</PanelBtn>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-zinc-400">{t('Durasi lain bisa diketik di jendela {short} (tombol Tunda di bilah atas).', { short: PROFILE.app.short })}</p>
        </div>
      )}
      <div className="mt-4 flex gap-2">
        <PanelBtn onClick={() => (onClose(), void call('shell:launch', 'fortress'))}>
          <LayoutGrid className="size-3.5" /> {t('Buka {short}', { short: PROFILE.app.short })}
        </PanelBtn>
      </div>
    </Panel>
  )
}

function GroupPanel({ group, onPick, onNew }: { group?: Group; onPick: (w: ShellWindowItem) => void; onNew: (id: string) => void }) {
  if (!group) return null
  return (
    <Panel title={group.name} sub={t('{length} jendela', { length: group.windows.length })} width={380}>
      <div className="flex flex-col gap-1">
        {group.windows.map((w) => (
          <button key={w.hwnd} onClick={() => onPick(w)} className={cx('flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm hover:bg-white/10', w.active && 'bg-white/10')}>
            <AppIcon id={group.id} src={group.icon} size={20} />
            <span className="min-w-0 flex-1 truncate">{w.title}</span>
            {w.min && <span className="text-[11px] text-zinc-500">{t('dikecilkan')}</span>}
          </button>
        ))}
        {group.launchable && (
          <button onClick={() => onNew(group.id)} className="mt-1 flex items-center gap-3 rounded-lg px-3 py-2 text-left text-sm text-zinc-300 hover:bg-white/10">
            <Plus className="size-4" />{' '}{t('Jendela baru')}</button>
        )}
      </div>
    </Panel>
  )
}
