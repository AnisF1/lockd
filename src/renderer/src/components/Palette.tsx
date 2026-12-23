import { CornerDownLeft, FileText, Languages, LayoutGrid, Moon, Pause, Play, Search, ShieldCheck, Volume2, type LucideIcon } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { LANG, t } from '../../../shared/i18n'
import { on } from '../../../shared/profile'
import { call } from '../lib/api'
import { AMBIENTS, ambient } from '../lib/ambient'
import { timer } from '../lib/focusTimer'
import { switchLang } from '../lib/lang'
import { setTheme, useUi } from '../lib/prefs'
import { useBrowserOn } from '../lib/useSession'
import { NAV, routeOn, type Route } from './Sidebar'
import { cx, Kbd } from './ui'

interface Item {
  id: string
  label: string
  /** Kata lain yang juga cocok. */
  alt?: string
  group: string
  icon: LucideIcon
  run: () => void
}
interface LibHit {
  rel: string
  name: string
  type: string
}

/** Pencarian cepat (Ctrl+K): pindah layar, jalankan perintah, atau buka materi tanpa mouse. */
export function Palette({ idle, onClose, onNavigate, onOpen }: { idle: boolean; onClose: () => void; onNavigate: (r: Route) => void; onOpen: (rel: string) => void }) {
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<LibHit[]>([])
  const [sel, setSel] = useState(0)
  const { theme } = useUi()
  const browserOn = useBrowserOn()
  const list = useRef<HTMLUListElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const before = useRef(document.activeElement as HTMLElement | null)
  useEffect(() => () => before.current?.focus?.(), [])
  useEffect(() => {
    if (!on('library') || q.trim().length < 2) return setHits([])
    let alive = true
    const x = setTimeout(() => void call<LibHit[]>('lib:search', q, 'all').then((r) => alive && setHits(r.slice(0, 8))).catch(() => undefined), 120)
    return () => {
      alive = false
      clearTimeout(x)
    }
  }, [q])

  const commands = useMemo<Item[]>(() => {
    const go = t('Buka layar')
    const act = t('Perintah')
    return [
      ...NAV.filter((n) => (n.id === 'browser' ? browserOn : routeOn(n.id))).map((n) => ({ id: `nav-${n.id}`, label: n.label, group: go, icon: (n.icon ?? Search) as LucideIcon, run: () => (n.id === 'browser' ? void call('browser:open') : onNavigate(n.id)) })),
      ...(idle ? [{ id: 'plan', label: t('Rencanakan sesi terkunci'), alt: 'lock session kunci', group: act, icon: ShieldCheck, run: () => onNavigate('planner') }] : []),
      ...(on('timer') ? [{ id: 'timer', label: timer.get().running ? t('Jeda timer fokus') : t('Mulai timer fokus'), alt: 'pomodoro', group: act, icon: timer.get().running ? Pause : Play, run: timer.toggle }] : []),
      ...AMBIENTS.map((a) => ({ id: `suara-${a.id}`, label: t('Putar suara: {nama}', { nama: a.label }), alt: 'ambient sound musik', group: act, icon: Volume2, run: () => ambient.toggle(a.id) })),
      { id: 'tema', label: theme === 'dark' ? t('Pakai tema terang') : t('Pakai tema gelap'), alt: 'theme dark light mode', group: act, icon: Moon, run: () => setTheme(theme === 'dark' ? 'light' : 'dark') },
      { id: 'widget', label: t('Atur widget Dashboard'), alt: 'widget layout susunan', group: act, icon: LayoutGrid, run: () => (onNavigate('dashboard'), setTimeout(() => window.dispatchEvent(new Event('fortress:edit-widgets')), 80)) },
      ...(idle ? [{ id: 'bahasa', label: LANG === 'id' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia', alt: 'language bahasa', group: act, icon: Languages, run: () => void switchLang(LANG === 'id' ? 'en' : 'id') }] : [])
    ]
  }, [browserOn, idle, onNavigate, theme])

  const words = q.toLowerCase().split(/\s+/).filter(Boolean)
  const found = commands.filter((c) => words.every((w) => `${c.label} ${c.alt ?? ''}`.toLowerCase().includes(w)))
  const items: Item[] = [
    ...(words.length ? found : found.slice(0, NAV.length + 2)),
    ...hits.map((h) => ({ id: `m-${h.rel}`, label: h.name, alt: h.rel, group: t('Materi'), icon: FileText, run: () => onOpen(h.rel) }))
  ]
  const cur = Math.min(sel, Math.max(0, items.length - 1))
  useEffect(() => void list.current?.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }), [cur])
  const run = (i: Item | undefined) => {
    if (!i) return
    onClose()
    i.run()
  }
  // Didengar di jendela, bukan di kolom ketik: tetap jalan walaupun fokusnya pindah (mis. setelah mengeklik area kosong).
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.isComposing) return // sedang memilih huruf Jepang/Mandarin
      const step = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? items.length - 1 : 0
      if (step || e.key === 'Enter' || e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        e.stopPropagation()
        if (e.key === 'Escape') onClose()
        else if (e.key === 'Enter') run(items[cur])
        else if (step && items.length) setSel((cur + step) % items.length)
      }
      if (!e.ctrlKey && !e.altKey && !e.metaKey) input.current?.focus()
    }
    window.addEventListener('keydown', h, true)
    return () => window.removeEventListener('keydown', h, true)
  })
  return (
    <div className="fixed inset-0 z-40 flex justify-center bg-black/50 px-6 pt-[12vh]" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={t('Pencarian cepat')} className="muncul flex h-fit max-h-[64vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-2xl" data-testid="palette">
        <div className="flex items-center gap-3 border-b border-line px-5">
          <Search className="size-4 shrink-0 text-muted" />
          <input
            ref={input}
            autoFocus
            className="h-14 flex-1 bg-transparent text-base outline-none! placeholder:text-muted"
            placeholder={t('Cari materi, layar, atau perintah')}
            aria-label={t('Cari materi, layar, atau perintah')}
            role="combobox"
            aria-expanded="true"
            aria-controls="hasil-palet"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setSel(0)
            }}
          />
          <Kbd>Esc</Kbd>
        </div>
        <ul ref={list} id="hasil-palet" role="listbox" aria-label={t('Hasil')} className="min-h-0 flex-1 overflow-y-auto p-2">
          {items.length === 0 && <li className="px-4 py-8 text-center text-sm text-muted">{t('Tidak ada yang cocok dengan “{q}”.', { q })}</li>}
          {items.map((it, i) => (
            <li key={it.id} role="presentation">
              {(i === 0 || items[i - 1].group !== it.group) && <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-muted">{it.group}</p>}
              <button role="option" aria-selected={i === cur} tabIndex={-1} onMouseMove={() => i !== cur && setSel(i)} onClick={() => run(it)} className={cx('flex h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm', i === cur && 'bg-accent-soft text-accent-text')}>
                <it.icon className="size-4 shrink-0 opacity-80" />
                <span className="min-w-0 flex-1 truncate">{it.label}</span>
                {i === cur && <CornerDownLeft className="size-3.5 opacity-60" />}
              </button>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
