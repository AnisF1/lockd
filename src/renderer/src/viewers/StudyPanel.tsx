import { t } from '../../../shared/i18n'
import { ClipboardPlus, Clock3, Lightbulb, ListVideo, NotebookPen, Search, TriangleAlert, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { on, PROFILE } from '../../../shared/profile'
import { jurusFor, type Jurus } from '../../../shared/study'
import { Badge, Button, cx, EmptyState, inputCls, Kbd } from '../components/ui'
import { call } from '../lib/api'
import { clock } from '../lib/format'

export type PanelTab = 'notes' | 'transcript' | 'jurus'
type Segment = [number, string]

// Pemutar ↔ panel berkomunikasi lewat event window (rel menyaring materi yang sama).
export const MEDIA_TIME = 'fortress:media-time'
export const MEDIA_SEEK = 'fortress:media-seek'
export const NOTE_STAMP = 'fortress:note-stamp'
export const NOTE_APPEND = 'fortress:note-append'

/** Tanda waktu yang ditekan saat panel Catatan belum terbuka; diambil NotesTab setelah catatan dimuat. */
let pendingStamp: { rel: string; t: number } | null = null
export function queueStamp(rel: string, t: number): void {
  pendingStamp = { rel, t }
}

export function seekMedia(rel: string, t: number): void {
  window.dispatchEvent(new CustomEvent(MEDIA_SEEK, { detail: { rel, t } }))
}

export function jurusForRel(rel: string): Jurus | null {
  return on('strategies') ? jurusFor(PROFILE.strategies.items, rel) : null
}

/** Kode pendek → nama: label subjek dari profil, bisa ditimpa strategies.names. */
const SKILL_NAME: Record<string, string> = { ...Object.fromEntries(PROFILE.subjects.map((s) => [s.short, s.label])), ...PROFILE.strategies.names }
const STAMP_RE = /\[(\d{1,2}):(\d{2})(?::(\d{2}))?\]/

function stampToSec(m: RegExpMatchArray): number {
  return m[3] ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2])
}

// Waktu terakhir tiap media, agar panel yang baru dibuka langsung tahu posisi video (meski sedang dijeda).
const lastTime = new Map<string, number>()
window.addEventListener(MEDIA_TIME, (e) => {
  const d = (e as CustomEvent<{ rel: string; t: number }>).detail
  lastTime.set(d.rel, d.t)
})

function useMediaTime(rel: string): number {
  const [t, setT] = useState(() => lastTime.get(rel) ?? 0)
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ rel: string; t: number }>).detail
      if (d.rel === rel) setT(d.t)
    }
    window.addEventListener(MEDIA_TIME, h)
    return () => window.removeEventListener(MEDIA_TIME, h)
  }, [rel])
  return t
}

export function StudyPanel({ rel, title, tab, onTab, isMedia, hasTranscript }: { rel: string; title: string; tab: PanelTab; onTab: (t: PanelTab) => void; isMedia: boolean; hasTranscript: boolean }) {
  const jurus = useMemo(() => jurusForRel(rel), [rel])
  const tabs: Array<{ id: PanelTab; label: string; icon: typeof NotebookPen; show: boolean }> = [
    { id: 'notes', label: t('Catatan'), icon: NotebookPen, show: on('notes') },
    { id: 'transcript', label: t('Transkrip'), icon: ListVideo, show: hasTranscript },
    { id: 'jurus', label: PROFILE.strategies.label, icon: Zap, show: !!jurus }
  ]
  return (
    <aside className="flex w-[22rem] shrink-0 flex-col border-l border-line bg-surface" aria-label={t('Panel belajar')}>
      <div className="flex gap-1 border-b border-line p-2" role="tablist">
        {tabs
          .filter((t) => t.show)
          .map((t) => (
            <button
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => onTab(t.id)}
              className={cx('flex flex-1 items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium', tab === t.id ? 'bg-accent-soft text-accent-text' : 'text-muted hover:bg-surface-2')}
            >
              <t.icon className="size-3.5" /> {t.label}
            </button>
          ))}
      </div>
      <div className="min-h-0 flex-1">
        {tab === 'notes' && <NotesTab rel={rel} title={title} isMedia={isMedia} />}
        {tab === 'transcript' && hasTranscript && <TranscriptTab rel={rel} />}
        {tab === 'jurus' && jurus && <JurusTab j={jurus} />}
      </div>
    </aside>
  )
}

function NotesTab({ rel, title, isMedia }: { rel: string; title: string; isMedia: boolean }) {
  const [text, setText] = useState('')
  const [saved, setSaved] = useState(true)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ta = useRef<HTMLTextAreaElement>(null)
  const textRef = useRef('')
  const now = useMediaTime(rel)
  const nowRef = useRef(0)
  nowRef.current = now
  textRef.current = text

  const loaded = useRef(false)
  useEffect(() => {
    loaded.current = false
    call<{ content: string } | null>('notes:get', rel).then((n) => {
      textRef.current = n?.content ?? ''
      setText(textRef.current)
      loaded.current = true
      const p = pendingStamp
      if (p && p.rel === rel) {
        pendingStamp = null
        append(`[${clock(p.t * 1000)}] `)
      }
    })
  }, [rel])

  const change = (v: string) => {
    setText(v)
    setSaved(false)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => call('notes:save', rel, title, v).then(() => setSaved(true)), 500)
  }

  /** Sisipkan baris baru di akhir catatan lalu fokus ke sana. */
  const append = (line: string, focus = true) => {
    const cur = textRef.current
    const next = (cur && !cur.endsWith('\n') ? cur + '\n' : cur) + line
    change(next)
    if (focus)
      requestAnimationFrame(() => {
        const el = ta.current
        if (!el) return
        el.focus()
        el.setSelectionRange(next.length, next.length)
        el.scrollTop = el.scrollHeight
      })
  }

  useEffect(() => {
    const stamp = (e: Event) => {
      const d = (e as CustomEvent<{ rel: string; t: number }>).detail
      if (d.rel !== rel) return
      if (loaded.current) append(`[${clock(d.t * 1000)}] `)
      else queueStamp(rel, d.t)
    }
    const add = (e: Event) => {
      const d = (e as CustomEvent<{ rel: string; line: string }>).detail
      if (d.rel === rel) append(d.line, false)
    }
    window.addEventListener(NOTE_STAMP, stamp)
    window.addEventListener(NOTE_APPEND, add)
    return () => {
      window.removeEventListener(NOTE_STAMP, stamp)
      window.removeEventListener(NOTE_APPEND, add)
    }
  }, [rel])

  const stamps = useMemo(
    () =>
      text
        .split('\n')
        .map((line) => ({ line, m: line.match(STAMP_RE) }))
        .filter((x): x is { line: string; m: RegExpMatchArray } => !!x.m)
        .map((x) => ({ t: stampToSec(x.m), label: x.m[0], rest: x.line.replace(STAMP_RE, '').trim() })),
    [text]
  )

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 px-4 py-2">
        {isMedia ? (
          <Button size="sm" onClick={() => append(`[${clock(nowRef.current * 1000)}] `)} title={t('Masukkan waktu video sekarang (tombol N)')}>
            <Clock3 className="size-3.5" />{' '}{t('Tandai {now}', { now: clock(now * 1000) })}</Button>
        ) : (
          <span className="text-xs text-muted">{t('Catatan untuk materi ini')}</span>
        )}
        <span className="text-xs text-muted">{saved ? t('Tersimpan') : t('Menyimpan…')}</span>
      </div>
      <textarea
        ref={ta}
        className="mx-4 min-h-40 flex-1 resize-none rounded-xl border border-line bg-surface-2 p-3 text-sm leading-6 outline-none focus:border-accent"
        value={text}
        onChange={(e) => change(e.target.value)}
        placeholder={isMedia ? t('Tekan N pas video jalan buat nyatat di detik itu.\n{note}', { note: PROFILE.text.placeholders.note }) : PROFILE.text.placeholders.note}
        aria-label={t('Isi catatan')}
        spellCheck={false}
      />
      {isMedia && stamps.length > 0 && (
        <div className="max-h-48 overflow-auto border-t border-line px-2 py-2">
          <p className="px-2 pb-1 text-[11px] font-medium tracking-wide text-muted uppercase">{t('Lompat ke')}</p>
          {stamps.map((s, i) => (
            <button key={i} onClick={() => seekMedia(rel, s.t)} className="flex w-full items-baseline gap-2 rounded-lg px-2 py-1 text-left text-xs hover:bg-surface-2">
              <span className="font-mono text-accent-text tabular">{s.label}</span>
              <span className="truncate text-muted">{s.rest || '—'}</span>
            </button>
          ))}
        </div>
      )}
      {isMedia && (
        <p className="px-4 py-2 text-[11px] text-muted">
          <Kbd>N</Kbd>{' '}{t('catat di detik ini')}</p>
      )}
    </div>
  )
}

function TranscriptTab({ rel }: { rel: string }) {
  const [segs, setSegs] = useState<Segment[] | null>(null)
  const [q, setQ] = useState('')
  const [follow, setFollow] = useState(true)
  const now = useMediaTime(rel)
  const list = useRef<HTMLDivElement>(null)
  const userScroll = useRef(0)

  useEffect(() => {
    call<{ s: Segment[] } | null>('lib:transcript', rel).then((t) => setSegs(t?.s ?? []))
  }, [rel])

  const cur = useMemo(() => {
    if (!segs?.length) return -1
    let lo = 0
    let hi = segs.length - 1
    let ans = -1
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (segs[mid][0] <= now + 0.15) {
        ans = mid
        lo = mid + 1
      } else hi = mid - 1
    }
    return ans
  }, [segs, now])

  const terms = q.toLowerCase().split(/\s+/).filter((x) => x.length > 1)
  const shown = useMemo(() => (segs ?? []).map((s, i) => ({ s, i })).filter(({ s }) => terms.every((t) => s[1].toLowerCase().includes(t))), [segs, q])

  useEffect(() => {
    if (!follow || terms.length || cur < 0 || Date.now() - userScroll.current < 4000) return
    const el = list.current?.querySelector<HTMLElement>(`[data-seg="${cur}"]`)
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  }, [cur, follow])

  if (!segs) return <p className="p-4 text-sm text-muted">{t('Memuat transkrip…')}</p>
  if (!segs.length) return <EmptyState title={t('Transkrip kosong')} />

  const mark = (text: string) => {
    if (!terms.length) return text
    const re = new RegExp(`(${terms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
    return text.split(re).map((p, i) => (i % 2 ? <mark key={i} className="rounded bg-warn-soft px-0.5 text-warn">{p}</mark> : p))
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 px-3 py-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-2.5 left-2.5 size-3.5 text-muted" />
          <input className={inputCls + ' h-9 pl-8 text-xs'} placeholder={t('Cari di transkrip…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Cari di transkrip')} />
        </div>
        <Button size="sm" variant={follow ? 'secondary' : 'ghost'} aria-pressed={follow} onClick={() => setFollow((f) => !f)} title={t('Gulir otomatis ngikutin video')}>{t('Ikuti')}</Button>
      </div>
      <div
        ref={list}
        className="selectable min-h-0 flex-1 overflow-auto px-2 pb-3"
        onWheel={() => (userScroll.current = Date.now())}
        aria-label={t('Transkrip video')}
      >
        {shown.length === 0 && <p className="p-3 text-xs text-muted">{t('Nggak ada kalimat yang cocok.')}</p>}
        {shown.map(({ s, i }) => (
          <div key={i} data-seg={i} className={cx('group flex items-start gap-2 rounded-lg px-2 py-1.5', i === cur ? 'bg-accent-soft' : 'hover:bg-surface-2')}>
            <button onClick={() => seekMedia(rel, s[0])} className="shrink-0 pt-0.5 font-mono text-[11px] text-accent-text tabular hover:underline" title={t('Putar dari sini')}>
              {clock(s[0] * 1000)}
            </button>
            <button onClick={() => seekMedia(rel, s[0])} className={cx('flex-1 text-left text-[13px] leading-5', i === cur ? 'text-fg' : 'text-muted')}>
              {mark(s[1])}
            </button>
            <button
              onClick={() => window.dispatchEvent(new CustomEvent(NOTE_APPEND, { detail: { rel, line: `[${clock(s[0] * 1000)}] ${s[1]}` } }))}
              className="invisible shrink-0 rounded p-0.5 text-muted group-hover:visible hover:text-fg"
              title={t('Salin kalimat ini ke catatan')}
              aria-label={t('Salin ke catatan')}
            >
              <ClipboardPlus className="size-3.5" />
            </button>
          </div>
        ))}
      </div>
      <p className="border-t border-line px-4 py-2 text-[11px] text-muted">{t('Transkrip otomatis, jadi ejaan nama atau angka bisa salah. Klik kalimatnya buat muter dari situ.')}</p>
    </div>
  )
}

function JurusTab({ j }: { j: Jurus }) {
  return (
    <div className="h-full space-y-4 overflow-auto p-4 text-sm">
      <div>
        <Badge tone="accent">{SKILL_NAME[j.skill] ?? j.skill}</Badge>
        <p className="mt-2 font-semibold">{j.title}</p>
      </div>
      {j.formula && (
        <div className="rounded-xl bg-accent-soft p-3">
          <p className="text-[11px] font-medium tracking-wide text-accent-text uppercase">{t('Rumus')}</p>
          <p className="mt-1 leading-6">{j.formula}</p>
        </div>
      )}
      {j.hacks.length > 0 && (
        <div>
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
            <Lightbulb className="size-3.5" /> {PROFILE.strategies.label}
          </p>
          <ol className="mt-2 list-decimal space-y-2 pl-5 leading-6">
            {j.hacks.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ol>
        </div>
      )}
      {j.trap && (
        <div className="rounded-xl bg-danger-soft p-3 text-danger">
          <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wide uppercase">
            <TriangleAlert className="size-3.5" />{' '}{t('Jebakan')}</p>
          <p className="mt-1 leading-6">{j.trap}</p>
        </div>
      )}
      {j.drill && (
        <div className="rounded-xl border border-line p-3">
          <p className="text-[11px] font-medium tracking-wide text-muted uppercase">{t('Drill 5 menit')}</p>
          <p className="mt-1 leading-6">{j.drill}</p>
        </div>
      )}
    </div>
  )
}
