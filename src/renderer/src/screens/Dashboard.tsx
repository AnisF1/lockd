import { ArrowLeft, ArrowRight, Check, GripVertical, LayoutGrid, Maximize2, Plus, ShieldAlert, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LOCALE, t } from '../../../shared/i18n'
import { on, PROFILE } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { LAYOUT_PRESETS, moveWidget, widgetDef, widgetOn, WIDGETS, type WidgetItem } from '../../../shared/widgets'
import { GoalsCard } from '../components/GoalsCard'
import type { Route } from '../components/Sidebar'
import { Timeline } from '../components/Timeline'
import { Button, Card, cx, EmptyState, ErrorState, LoadingState } from '../components/ui'
import { useDash } from '../lib/data'
import { profileIcon } from '../lib/icons'
import { setPrefs, useUi } from '../lib/prefs'
import { useFlip } from '../lib/useFlip'
import { WIDGET_VIEW, type WidgetProps } from '../widgets'

function greeting(name: string): string {
  const h = new Date().getHours()
  const s = h < 4 ? t('Selamat malam') : h < 11 ? t('Selamat pagi') : h < 15 ? t('Selamat siang') : h < 18 ? t('Selamat sore') : t('Selamat malam')
  return name ? `${s}, ${name}` : s
}

export function Dashboard({ snap, onPlan, onOpen, onNavigate }: { snap: SessionSnapshot; onPlan: () => void; onOpen: (rel: string) => void; onNavigate: (r: Route) => void }) {
  const { data, error, reload } = useDash(`${snap.state}:${snap.sessionId}`)
  const { prefs } = useUi()
  const [edit, setEdit] = useState(false)
  const [items, setItems] = useState<WidgetItem[]>(prefs.layout)
  useEffect(() => setItems(prefs.layout), [prefs.layout])
  const save = (next: WidgetItem[]) => {
    setItems(next)
    setPrefs({ layout: next })
  }
  useEffect(() => {
    const h = () => setEdit(true)
    window.addEventListener('fortress:edit-widgets', h)
    return () => window.removeEventListener('fortress:edit-widgets', h)
  }, [])
  useEffect(() => {
    if (!edit) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && setEdit(false)
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [edit])

  if (error && !data) return <ErrorState error={error} onRetry={reload} />
  if (!data) return <LoadingState label={t('Memuat dashboard…')} />
  const running = snap.state === 'studying' || snap.state === 'break'
  const props = { d: data, snap, go: onNavigate, open: onOpen, plan: onPlan }
  const tampered = data.stats.tampered
  return (
    <div className="flex h-full">
      <div className="@container/isi min-w-0 flex-1 overflow-auto">
        <div className="mx-auto flex max-w-[1360px] flex-col gap-5 p-4 sm:p-6 @4xl:p-8">
          {tampered && (
            <div className="flex items-center gap-3 rounded-2xl border border-red-500/40 bg-danger-soft px-6 py-4 text-danger" role="alert">
              <ShieldAlert className="size-5 shrink-0" />
              <div>
                <p className="font-semibold">{t('Riwayat dimanipulasi')}</p>
                <p className="text-sm">{t('Rantai hash riwayat pernah rusak ({alasan}). Peringatan ini permanen.', { alasan: tampered.reason ?? t('tidak diketahui') })}</p>
              </div>
            </div>
          )}
          <div className="flex items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm text-muted">{new Date().toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              <h1 className="truncate text-title font-semibold tracking-tight">{running ? t('Sesi sedang berjalan') : greeting(prefs.name)}</h1>
              {!running && <p className="truncate text-sm text-muted">{PROFILE.text.greeting}</p>}
            </div>
            <Button variant={edit ? 'primary' : 'ghost'} onClick={() => setEdit((e) => !e)} data-testid="edit-widgets" aria-pressed={edit}>
              {edit ? <Check className="size-4" /> : <LayoutGrid className="size-4" />}
              <span className="hidden @2xl:inline">{edit ? t('Selesai') : t('Atur widget')}</span>
            </Button>
          </div>
          {running && snap.plan && (
            <Card title={t('Rencana sesi ini')}>
              <Timeline plan={snap.plan} compact activeIndex={snap.blockIndex} minuteMs={snap.minuteMs} />
            </Card>
          )}
          {running && on('goals') && <GoalsCard snap={snap} />}
          <Grid items={items} edit={edit} save={save} setItems={setItems} props={props} onAdd={() => setEdit(true)} />
        </div>
      </div>
      {edit && <Gallery items={items} save={save} onClose={() => setEdit(false)} />}
    </div>
  )
}

function Grid({ items, edit, save, setItems, props, onAdd }: { items: WidgetItem[]; edit: boolean; save: (n: WidgetItem[]) => void; setItems: (n: WidgetItem[]) => void; props: Omit<WidgetProps, 'size'>; onAdd: () => void }) {
  const host = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<string | null>(null)
  const live = useRef(items)
  live.current = items
  const lastSwap = useRef({ x: 0, y: 0 })
  const shown = useMemo(() => items.filter((i) => widgetDef(i.id) && widgetOn(widgetDef(i.id)!)), [items])
  useFlip(host, shown.map((i) => `${i.id}:${i.size}`).join(' '))
  if (!shown.length)
    return <EmptyState icon={<LayoutGrid className="size-6" />} title={t('Belum ada widget')} body={t('Pilih widget yang kamu mau lihat setiap kali membuka app.')} action={<Button variant="primary" onClick={onAdd}>{t('Tambah widget')}</Button>} />

  const move = (e: React.PointerEvent) => {
    if (!drag) return
    const { x, y } = lastSwap.current
    // Setelah bertukar, tunggu kursor bergerak sedikit supaya kartu tidak bolak-balik.
    if (Math.hypot(e.clientX - x, e.clientY - y) < 28) return
    const target = document.elementsFromPoint(e.clientX, e.clientY).map((el) => el.closest('[data-w]')?.getAttribute('data-w')).find((id) => id && id !== drag)
    if (!target) return
    lastSwap.current = { x: e.clientX, y: e.clientY }
    const cur = live.current
    setItems(moveWidget(cur, drag, cur.findIndex((i) => i.id === target)))
  }
  const drop = () => {
    if (!drag) return
    setDrag(null)
    save(live.current)
  }
  return (
    <div ref={host} className={cx('petak', edit ? 'atur' : 'susul')} onPointerMove={move} onPointerUp={drop} onPointerCancel={drop} data-testid="petak">
      {shown.map((it, i) => {
        const def = widgetDef(it.id)!
        const View = WIDGET_VIEW[it.id]
        const [k, b] = it.size.split('x')
        const at = items.findIndex((x) => x.id === it.id)
        const nextSize = def.sizes[(def.sizes.indexOf(it.size) + 1) % def.sizes.length]
        return (
          <div key={it.id} data-w={it.id} className={cx('relative', drag === it.id && 'z-10 opacity-80')} style={{ '--k': k, '--b': b } as React.CSSProperties}>
            <div className="h-full" inert={edit}>
              <View {...props} size={it.size} />
            </div>
            {edit && (
              <div
                className={cx('absolute inset-0 flex touch-none items-start justify-between rounded-[18px] border-2 bg-bg/40 p-2', drag === it.id ? 'cursor-grabbing border-accent' : 'cursor-grab border-dashed border-accent/50 hover:border-accent')}
                onPointerDown={(e) => {
                  if (e.button || (e.target as HTMLElement).closest('button')) return
                  lastSwap.current = { x: e.clientX, y: e.clientY }
                  setDrag(it.id)
                }}
              >
                <span className="flex max-w-[45%] items-center gap-1 rounded-lg bg-surface py-1 pr-2 pl-1 text-xs font-medium shadow">
                  <GripVertical className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate">{def.label}</span>
                </span>
                <span className="flex gap-1">
                  <Tool label={t('Pindah ke depan: {nama}', { nama: def.label })} disabled={i === 0} onClick={() => save(moveWidget(items, it.id, at - 1))}>
                    <ArrowLeft className="size-3.5" />
                  </Tool>
                  <Tool label={t('Pindah ke belakang: {nama}', { nama: def.label })} disabled={i === shown.length - 1} onClick={() => save(moveWidget(items, it.id, at + 1))}>
                    <ArrowRight className="size-3.5" />
                  </Tool>
                  {def.sizes.length > 1 && (
                    <Tool label={t('Ubah ukuran {nama} ke {ukuran}', { nama: def.label, ukuran: nextSize.replace('x', '×') })} onClick={() => save(items.map((x) => (x.id === it.id ? { ...x, size: nextSize } : x)))}>
                      <Maximize2 className="size-3.5" />
                    </Tool>
                  )}
                  <Tool label={t('Hapus widget {nama}', { nama: def.label })} onClick={() => save(items.filter((x) => x.id !== it.id))}>
                    <X className="size-3.5" />
                  </Tool>
                </span>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Tool({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" title={label} aria-label={label} disabled={disabled} onClick={onClick} className="flex size-7 cursor-pointer items-center justify-center rounded-lg bg-surface text-fg shadow hover:bg-accent-strong hover:text-white disabled:cursor-default disabled:opacity-40">
      {children}
    </button>
  )
}

const GROUPS = [
  { id: 'progres', label: t('Progres') },
  { id: 'belajar', label: t('Belajar') },
  { id: 'alat', label: t('Alat') }
] as const

/** Panel di kanan saat mengatur: susunan siap pakai dan semua widget yang belum dipasang. */
function Gallery({ items, save, onClose }: { items: WidgetItem[]; save: (n: WidgetItem[]) => void; onClose: () => void }) {
  const has = new Set(items.map((i) => i.id))
  return (
    <aside className="muncul flex w-72 shrink-0 flex-col border-l border-line bg-surface" aria-label={t('Galeri widget')} data-testid="galeri">
      <header className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className="text-base font-semibold">{t('Atur Dashboard')}</h2>
        <button className="rounded-lg p-1 text-muted hover:bg-surface-2 hover:text-fg" onClick={onClose} aria-label={t('Tutup')}>
          <X className="size-4" />
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
        <p className="text-xs text-muted">{t('Seret kartu untuk memindahkannya. Perubahan langsung tersimpan.')}</p>
        <h3 className="mt-5 mb-2 text-xs font-semibold text-muted">{t('Susunan siap pakai')}</h3>
        <div className="grid grid-cols-2 gap-2">
          {LAYOUT_PRESETS.map((p) => (
            <button key={p.id} title={p.desc} onClick={() => save(p.items)} className="flex flex-col gap-2 rounded-xl border border-line p-2.5 text-left text-xs font-medium hover:border-accent" data-testid={`preset-${p.id}`}>
              <Mini items={p.items} />
              {p.label}
            </button>
          ))}
        </div>
        {GROUPS.map((g) => {
          const list = WIDGETS.filter((w) => w.group === g.id && widgetOn(w) && !has.has(w.id))
          if (!list.length) return null
          return (
            <section key={g.id}>
              <h3 className="mt-6 mb-2 text-xs font-semibold text-muted">{g.label}</h3>
              <ul className="flex flex-col gap-1.5">
                {list.map((w) => {
                  const Icon = profileIcon(w.icon)
                  return (
                    <li key={w.id}>
                      <button onClick={() => save([...items, { id: w.id, size: w.sizes[0] }])} className="group flex w-full items-center gap-3 rounded-xl bg-surface-2/60 px-3 py-2 text-left hover:bg-accent-soft" data-testid={`add-${w.id}`}>
                        <Icon className="size-4 shrink-0 text-accent-text" />
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium">{w.label}</span>
                          <span className="line-clamp-2 block text-xs text-muted">{w.desc}</span>
                        </span>
                        <Plus className="size-4 shrink-0 text-muted group-hover:text-accent-text" />
                      </button>
                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>
    </aside>
  )
}

/** Gambar kecil susunan. */
function Mini({ items }: { items: WidgetItem[] }) {
  return (
    <span className="grid h-12 grid-cols-4 gap-0.5 overflow-hidden" style={{ gridAutoRows: 9, gridAutoFlow: 'dense' }} aria-hidden="true">
      {items.map((i, n) => {
        const [k, b] = i.size.split('x')
        return <span key={i.id} className={cx('rounded-[3px]', n === 0 ? 'bg-accent' : 'bg-surface-2')} style={{ gridColumn: `span ${k}`, gridRow: `span ${b}` }} />
      })}
    </span>
  )
}
