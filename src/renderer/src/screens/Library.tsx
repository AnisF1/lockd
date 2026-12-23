import { t } from '../../../shared/i18n'
import { CheckCircle2, ChevronRight, FileAudio, FileText, FileVideo, Folder, Globe2, ListVideo, PanelLeftClose, PanelLeftOpen, Search, Star } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentProps } from 'react'
import type { OpenResult } from '../../../shared/ipc'
import { Badge, cx, EmptyState, ErrorState, inputCls, Kbd, LoadingState, More, Segmented, useRows } from '../components/ui'
import { call } from '../lib/api'
import { clock } from '../lib/format'
import { Viewer } from '../viewers/Viewer'

interface LibNode {
  name: string
  rel: string
  kind: 'dir' | 'file'
  type?: string
  size?: number
  children?: LibNode[]
  count?: number
}
type Prog = Record<string, { completed: boolean; favorite: boolean; position: number; duration: number }>
type Filter = 'all' | 'pdf' | 'video' | 'audio' | 'text'

const TYPE_ICON: Record<string, typeof FileText> = {
  pdf: FileText,
  video: FileVideo,
  'video-ts': FileVideo,
  audio: FileAudio,
  text: FileText,
  html: Globe2
}
const TYPE_LABEL: Record<string, string> = {
  pdf: 'PDF',
  video: 'Video',
  'video-ts': 'Video',
  audio: 'Audio',
  text: t('Teks'),
  html: 'HTML'
}

const LIST_HIDDEN_KEY = 'fortress.library.listHidden'

function matchesFilter(type: string | undefined, f: Filter): boolean {
  if (f === 'all') return true
  if (f === 'video') return type === 'video' || type === 'video-ts'
  if (f === 'text') return type === 'text' || type === 'html'
  return type === f
}

export function Library({ openRel, active }: { openRel: { rel: string; n: number } | null; active: boolean }) {
  const [tree, setTree] = useState<LibNode | null>(null)
  const [prog, setProg] = useState<Prog>({})
  const [error, setError] = useState<string | null>(null)
  const [q, setQ] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [favOnly, setFavOnly] = useState(false)
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [current, setCurrent] = useState<OpenResult | null>(null)
  const [openErr, setOpenErr] = useState<string | null>(null)
  // Daftar materi bisa disembunyikan agar PDF/video memakai seluruh lebar (Ctrl+B). Diingat antar-buka.
  const [listHidden, setListHidden] = useState(() => localStorage.getItem(LIST_HIDDEN_KEY) === '1')
  const toggleList = useCallback((hide?: boolean) => {
    setListHidden((h) => {
      const next = hide ?? !h
      localStorage.setItem(LIST_HIDDEN_KEY, next ? '1' : '0')
      return next
    })
  }, [])
  const searchRef = useRef<HTMLInputElement>(null)
  const [hits, setHits] = useState<TranscriptHit[]>([])

  const version = useRef<number | undefined>(undefined)
  const load = useCallback(() => {
    setError(null)
    // Daftar hanya dikirim bila isi foldernya berubah sejak versi terakhir yang diterima.
    call<{ version: number; tree: LibNode | null; progress: Prog }>('lib:tree', version.current)
      .then((r) => {
        version.current = r.version
        if (r.tree) setTree(r.tree)
        setProg(r.progress)
      })
      .catch((e) => version.current === undefined && setError(e.message))
  }, [])
  // Setiap kali layar ini dibuka atau jendelanya dipakai lagi (mis. setelah menyalin file dari Explorer).
  useEffect(() => {
    if (!active && version.current !== undefined) return
    load()
    if (!active) return
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [active, load])

  const open = useCallback(async (rel: string, startAt?: number) => {
    setOpenErr(null)
    try {
      const r = await call<OpenResult>('lib:open', rel)
      setCurrent(startAt != null ? { ...r, startAt } : r)
      if (innerWidth < 640) setListHidden(true) // layar sempit: daftar dan materi bergantian, tidak berdampingan
      // buka folder induknya di tree
      const parts = rel.split('/')
      setExpanded((e) => {
        const n = new Set(e)
        for (let i = 1; i < parts.length; i++) n.add(parts.slice(0, i).join('/'))
        return n
      })
    } catch (e) {
      setOpenErr((e as Error).message)
    }
  }, [])

  useEffect(() => {
    if (openRel) void open(openRel.rel)
  }, [openRel, open])

  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'b') {
        e.preventDefault()
        toggleList()
        return
      }
      if (e.key === '/' && document.activeElement?.tagName !== 'INPUT' && document.activeElement?.tagName !== 'TEXTAREA') {
        e.preventDefault()
        toggleList(false)
        requestAnimationFrame(() => searchRef.current?.focus())
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [active, toggleList])

  const flat = useMemo(() => {
    const out: LibNode[] = []
    const walk = (n: LibNode) => (n.kind === 'file' ? out.push(n) : n.children?.forEach(walk))
    if (tree) walk(tree)
    return out
  }, [tree])

  const searching = q.trim().length > 0 || favOnly || filter !== 'all'
  const results = useMemo(() => {
    if (!searching) return []
    const terms = q.toLowerCase().split(/\s+/).filter(Boolean)
    return flat.filter((f) => matchesFilter(f.type, filter) && (!favOnly || prog[f.rel]?.favorite) && terms.every((t) => f.rel.toLowerCase().includes(t)))
  }, [flat, q, filter, favOnly, prog, searching])
  const [rows, more] = useRows(`${filter}|${favOnly}|${q}`)

  // Cari di dalam isi video (transkrip), setelah berhenti mengetik 300 ms.
  useEffect(() => {
    const term = q.trim()
    if (term.length < 3 || favOnly || (filter !== 'all' && filter !== 'video')) {
      setHits([])
      return
    }
    const t = setTimeout(
      () =>
        call<TranscriptHit[]>('lib:transcript-search', term)
          .then(setHits)
          .catch(() => setHits([])),
      300
    )
    return () => clearTimeout(t)
  }, [q, filter, favOnly])

  const updateProg = (rel: string, patch: Partial<Prog[string]>) =>
    setProg((p) => ({
      ...p,
      [rel]: {
        ...{ completed: false, favorite: false, position: 0, duration: 0 },
        ...p[rel],
        ...patch
      }
    }))

  return (
    <div className="flex h-full">
      {listHidden && (
        <div className="flex w-10 shrink-0 flex-col items-center border-r border-line bg-surface pt-3">
          <button
            type="button"
            className="rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
            onClick={() => toggleList(false)}
            title={t('Tampilkan daftar materi (Ctrl+B)')}
            aria-label={t('Tampilkan daftar materi')}
          >
            <PanelLeftOpen className="size-5" />
          </button>
        </div>
      )}
      <aside className={cx('w-96 shrink-0 flex-col border-r border-line bg-surface max-sm:w-full', listHidden ? 'hidden' : 'flex')} aria-label={t('Daftar materi')}>
        <div className="flex flex-col gap-3 p-4">
          <div className="flex items-center gap-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-3 left-3 size-4 text-muted" />
              <input ref={searchRef} className={inputCls + ' pr-10 pl-9'} placeholder={t('Cari materi atau isi video…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Cari materi')} />
              {!q && (
                <span className="pointer-events-none absolute top-2.5 right-3" title={t('Tekan / untuk mencari')} data-audit-ignore>
                  <Kbd>/</Kbd>
                </span>
              )}
            </div>
            <button
              type="button"
              className="shrink-0 rounded-lg p-2 text-muted hover:bg-surface-2 hover:text-fg"
              onClick={() => toggleList(true)}
              title={t('Sembunyikan daftar materi (Ctrl+B)')}
              aria-label={t('Sembunyikan daftar materi')}
            >
              <PanelLeftClose className="size-5" />
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Segmented
              label={t('Filter tipe')}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: t('Semua') },
                { value: 'pdf', label: 'PDF' },
                { value: 'video', label: 'Video' },
                { value: 'audio', label: 'Audio' },
                { value: 'text', label: t('Teks') }
              ]}
            />
            <button
              aria-pressed={favOnly}
              onClick={() => setFavOnly((f) => !f)}
              className={cx('flex size-9 items-center justify-center rounded-xl border border-line', favOnly ? 'bg-warn-soft text-warn' : 'text-muted hover:text-fg')}
              title={t('Hanya favorit')}
            >
              <Star className="size-4" />
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-4">
          {error ? (
            <ErrorState error={error} onRetry={load} />
          ) : !tree ? (
            <LoadingState label={t('Memindai folder materi…')} />
          ) : searching ? (
            results.length === 0 && hits.length === 0 ? (
              <EmptyState icon={<Search className="size-6" />} title={t('Tidak ada hasil')} body={t('Coba kata kunci lain atau ubah filter.')} />
            ) : (
              <>
                {results.length > 0 && (
                  <ul>
                    {results.slice(0, rows).map((f) => (
                      <FileRow key={f.rel} node={f} prog={prog[f.rel]} active={current?.rel === f.rel} onOpen={open} showPath />
                    ))}
                  </ul>
                )}
                <More total={results.length} rows={rows} onMore={more} />
                {hits.length > 0 && <TranscriptHits hits={hits} q={q} onOpen={open} />}
              </>
            )
          ) : tree.children?.length ? (
            <Children nodes={tree.children} depth={0} expanded={expanded} setExpanded={setExpanded} prog={prog} current={current?.rel ?? null} onOpen={open} />
          ) : (
            <EmptyState title={t('Folder materi kosong')} body={t('Tidak ada PDF, video, audio, atau teks yang ditemukan di folder root.')} />
          )}
        </div>
        {tree && (
          <p className="border-t border-line px-4 py-2 text-xs text-muted">{t('{length} materi · {length2} selesai', { length: flat.length, length2: Object.values(prog).filter((p) => p.completed).length })}</p>
        )}
      </aside>
      <section className={cx('min-w-0 flex-1', !listHidden && 'max-sm:hidden')} aria-label={t('Penampil materi')}>
        {openErr ? (
          <ErrorState error={openErr} />
        ) : current ? (
          <Viewer
            key={`${current.rel}@${current.startAt ?? ''}`}
            item={current}
            onOpen={open}
            onProgress={(patch) => updateProg(current.rel, patch)}
            active={active}
            onReload={() => open(current.rel, current.startAt)}
          />
        ) : (
          <EmptyState icon={<FileText className="size-6" />} title={t('Pilih materi')} body={t('Pilih PDF, video, audio, atau teks dari daftar di kiri. Posisi terakhir akan diingat.')} />
        )}
      </section>
    </div>
  )
}

interface TranscriptHit {
  rel: string
  title: string
  t: number
  text: string
}

function TranscriptHits({ hits, q, onOpen }: { hits: TranscriptHit[]; q: string; onOpen: (rel: string, t?: number) => void }) {
  const terms = q
    .toLowerCase()
    .split(/\s+/)
    .filter((x) => x.length > 1)
  const re = terms.length ? new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi') : null
  return (
    <section className="mt-4" aria-label={t('Hasil di dalam video')}>
      <p className="flex items-center gap-1.5 px-2 pb-2 text-[11px] font-medium tracking-wide text-muted uppercase">
        <ListVideo className="size-3.5" />{' '}{t('Diucapkan di dalam video · {length}', { length: hits.length })}</p>
      <ul className="space-y-1">
        {hits.map((h, i) => (
          <li key={i}>
            <button onClick={() => onOpen(h.rel, h.t)} className="w-full rounded-lg px-2 py-1.5 text-left hover:bg-surface-2" title={h.rel} data-testid="transcript-hit">
              <span className="flex items-baseline gap-2 text-xs">
                <span className="font-mono text-accent-text tabular">{clock(h.t * 1000)}</span>
                <span className="truncate font-medium">{h.title || h.rel.split('/').pop()}</span>
              </span>
              <span className="mt-0.5 line-clamp-2 block text-xs text-muted">
                {re
                  ? h.text.split(re).map((p, j) =>
                      j % 2 ? (
                        <mark key={j} className="rounded bg-warn-soft px-0.5 text-warn">
                          {p}
                        </mark>
                      ) : (
                        p
                      )
                    )
                  : h.text}
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

function TreeNode({
  node,
  depth,
  expanded,
  setExpanded,
  prog,
  current,
  onOpen
}: {
  node: LibNode
  depth: number
  expanded: Set<string>
  setExpanded: React.Dispatch<React.SetStateAction<Set<string>>>
  prog: Prog
  current: string | null
  onOpen: (rel: string) => void
}) {
  if (node.kind === 'file') return <FileRow node={node} prog={prog[node.rel]} active={current === node.rel} onOpen={onOpen} depth={depth} />
  return <DirNode node={node} depth={depth} expanded={expanded} setExpanded={setExpanded} prog={prog} current={current} onOpen={onOpen} />
}

/** Isi satu folder; folder berisi ribuan berkas digambar bertahap. */
function Children({ nodes, ...rest }: { nodes: LibNode[] } & Omit<ComponentProps<typeof TreeNode>, 'node'>) {
  const [rows, more] = useRows(0)
  return (
    <>
      <ul>
        {nodes.slice(0, rows).map((n) => (
          <TreeNode key={n.rel} node={n} {...rest} />
        ))}
      </ul>
      <More total={nodes.length} rows={rows} onMore={more} />
    </>
  )
}

function DirNode({
  node,
  depth,
  expanded,
  setExpanded,
  prog,
  current,
  onOpen
}: {
  node: LibNode
  depth: number
  expanded: Set<string>
  setExpanded: React.Dispatch<React.SetStateAction<Set<string>>>
  prog: Prog
  current: string | null
  onOpen: (rel: string) => void
}) {
  const isOpen = expanded.has(node.rel)
  const done = useMemo(() => {
    let n = 0
    const walk = (x: LibNode) => (x.kind === 'file' ? prog[x.rel]?.completed && n++ : x.children?.forEach(walk))
    walk(node)
    return n
  }, [node, prog])
  return (
    <li>
      <button
        aria-expanded={isOpen}
        onClick={() =>
          setExpanded((e) => {
            const n = new Set(e)
            if (n.has(node.rel)) n.delete(node.rel)
            else n.add(node.rel)
            return n
          })
        }
        className="flex w-full items-center gap-2 rounded-lg py-1.5 pr-2 text-left text-sm hover:bg-surface-2"
        style={{ paddingLeft: 8 + depth * 16 }}
      >
        <ChevronRight className={cx('size-3.5 shrink-0 text-muted transition-transform duration-150', isOpen && 'rotate-90')} />
        <Folder className="size-4 shrink-0 text-accent-text" />
        <span className={cx('flex-1 truncate', depth === 0 && 'font-medium')}>{node.name}</span>
        <span className="text-xs text-muted tabular">
          {done}/{node.count}
        </span>
      </button>
      {isOpen && <Children nodes={node.children!} depth={depth + 1} expanded={expanded} setExpanded={setExpanded} prog={prog} current={current} onOpen={onOpen} />}
    </li>
  )
}

function FileRow({ node, prog, active, onOpen, depth = 0, showPath }: { node: LibNode; prog?: Prog[string]; active: boolean; onOpen: (rel: string) => void; depth?: number; showPath?: boolean }) {
  const Icon = TYPE_ICON[node.type ?? 'text'] ?? FileText
  const pct = prog && prog.duration > 0 && !prog.completed ? prog.position / prog.duration : 0
  return (
    <li>
      <button
        onClick={() => onOpen(node.rel)}
        aria-current={active ? 'true' : undefined}
        className={cx('flex w-full items-center gap-2 rounded-lg py-1.5 pr-2 text-left text-sm', active ? 'bg-accent-soft text-accent-text' : 'hover:bg-surface-2')}
        style={{ paddingLeft: showPath ? 8 : 30 + depth * 16 }}
        title={node.rel}
      >
        <Icon className="size-4 shrink-0 text-muted" />
        <span className="min-w-0 flex-1">
          <span className="block truncate">{node.name}</span>
          {showPath && <span className="block truncate text-xs text-muted">{node.rel.split('/').slice(0, -1).join(' › ')}</span>}
          {pct > 0 && (
            <span className="mt-1 block h-1 w-full overflow-hidden rounded bg-surface-2">
              <span className="block h-full bg-accent" style={{ width: `${pct * 100}%` }} />
            </span>
          )}
        </span>
        {prog?.favorite && <Star className="size-3.5 shrink-0 fill-current text-warn" />}
        {prog?.completed && <CheckCircle2 className="size-3.5 shrink-0 text-ok" aria-label={t('Selesai')} />}
        {showPath && <Badge>{TYPE_LABEL[node.type ?? ''] ?? node.type}</Badge>}
      </button>
    </li>
  )
}
