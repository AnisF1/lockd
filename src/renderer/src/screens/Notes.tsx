import { LOCALE, t } from '../../../shared/i18n'
import { ArrowLeft, ExternalLink, FileText, PenLine, Plus } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { on, PROFILE, uncap } from '../../../shared/profile'
import { countWords } from '../../../shared/emergency'
import { Badge, Button, cx, EmptyState, ErrorState, LoadingState, More, Segmented, useRows } from '../components/ui'
import { call } from '../lib/api'
import { clock, dateTime } from '../lib/format'

const W = PROFILE.writing
/** Catatan lepas (bukan milik materi): latihan menulis, atau catatan bebas bila latihan menulis dimatikan. */
const isFree = (path: string) => /^(writing|catatan):/.test(path)
const NEW_LABEL = on('writing') ? W.label : t('Catatan baru')

interface Note {
  id: number
  path: string
  title: string
  content: string
  updatedAt: number
}

export function Notes({ onOpen }: { onOpen: (rel: string) => void }) {
  const [notes, setNotes] = useState<Note[] | null>(null)
  const [rows, more] = useRows(0)
  const [error, setError] = useState<string | null>(null)
  const [sel, setSel] = useState<string | null>(null)
  const load = useCallback(() => {
    call<Note[]>('notes:list')
      .then((n) => setNotes(n))
      .catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const newWriting = () => setSel(`${on('writing') ? 'writing' : 'catatan'}:${Date.now()}`)

  return (
    <div className="flex h-full">
      <aside className={cx('flex w-80 shrink-0 flex-col border-r border-line bg-surface max-sm:w-full', sel && 'max-sm:hidden')}>
        <div className="flex items-center justify-between p-4">
          <h1 className="text-base font-semibold">{t('Catatan')}</h1>
          <Button size="sm" variant="primary" onClick={newWriting}>
            <Plus className="size-4" /> {NEW_LABEL}
          </Button>
        </div>
        <div className="min-h-0 flex-1 overflow-auto px-2 pb-4">
          {error ? (
            <ErrorState error={error} onRetry={load} />
          ) : !notes ? (
            <LoadingState />
          ) : notes.length === 0 ? (
            <EmptyState icon={<PenLine className="size-6" />} title={t('Belum ada catatan')} body={on('writing') ? t('Buat {label} baru, atau tulis catatan cepat saat membuka materi.', { label: uncap(W.label) }) : t('Buat catatan baru, atau tulis catatan cepat saat membuka materi.')} />
          ) : (
            <>
              <ul className="flex flex-col gap-1">
                {notes.slice(0, rows).map((n) => (
                  <li key={n.path}>
                    <button onClick={() => setSel(n.path)} className={cx('flex w-full flex-col gap-1 rounded-xl px-3 py-2 text-left', sel === n.path ? 'bg-accent-soft' : 'hover:bg-surface-2')}>
                      <span className="flex items-center gap-2 text-sm font-medium">
                        {isFree(n.path) ? <PenLine className="size-3.5 text-accent-text" /> : <FileText className="size-3.5 text-muted" />}
                        <span className="truncate">{n.title}</span>
                      </span>
                      <span className="truncate text-xs text-muted">{n.content.slice(0, 80)}</span>
                      <span className="text-xs text-muted">{dateTime(n.updatedAt)}</span>
                    </button>
                  </li>
                ))}
              </ul>
              <More total={notes.length} rows={rows} onMore={more} />
            </>
          )}
        </div>
      </aside>
      <section className={cx('min-w-0 flex-1', !sel && 'max-sm:hidden')}>
        {sel ? (
          <Editor key={sel} path={sel} onSaved={load} onOpen={onOpen} onBack={() => setSel(null)} />
        ) : (
          <EmptyState icon={<PenLine className="size-6" />} title={t('Pilih catatan')} body={on('writing') ? t('Atau mulai {label} dengan word counter dan timer.', { label: uncap(W.label) }) : t('Atau buat catatan baru.')} action={<Button onClick={newWriting}>{on('writing') ? t('Mulai {label}', { label: uncap(W.label) }) : t('Catatan baru')}</Button>} />
        )}
      </section>
    </div>
  )
}

function Editor({ path, onSaved, onOpen, onBack }: { path: string; onSaved: () => void; onOpen: (rel: string) => void; onBack: () => void }) {
  const isWriting = path.startsWith('writing:')
  const [title, setTitle] = useState(isFree(path) ? `${isWriting ? W.label : t('Catatan')} ${new Date(Number(path.split(':')[1]) || Date.now()).toLocaleDateString(LOCALE)}` : path.split('/').pop() ?? path)
  const [content, setContent] = useState('')
  const [task, setTask] = useState(W.defaultTask)
  const [saved, setSaved] = useState(true)
  const [start] = useState(() => performance.now())
  const [now, setNow] = useState(performance.now())
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => {
    call<Note | null>('notes:get', path).then((n) => {
      if (n) {
        setContent(n.content)
        setTitle(n.title)
      }
    })
  }, [path])
  useEffect(() => {
    if (!isWriting) return
    const t = setInterval(() => setNow(performance.now()), 1000)
    return () => clearInterval(t)
  }, [isWriting])
  const save = (t: string, c: string) => {
    setSaved(false)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => call('notes:save', path, t, c).then(() => (setSaved(true), onSaved())), 600)
  }
  const words = countWords(content)
  const target = (W.tasks.find((t) => t.id === task) ?? W.tasks[0])?.words ?? 0
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-line px-6 py-3 max-sm:px-3">
        <button className="rounded-lg p-1.5 text-muted hover:bg-surface-2 hover:text-fg sm:hidden" onClick={onBack} aria-label={t('Kembali')}>
          <ArrowLeft className="size-4" />
        </button>
        <input
          className="min-w-0 flex-1 bg-transparent text-base font-semibold outline-none"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            save(e.target.value, content)
          }}
          aria-label={t('Judul catatan')}
        />
        {!isFree(path) && (
          <Button size="sm" variant="ghost" onClick={() => onOpen(path)}>
            <ExternalLink className="size-4" />{' '}{t('Buka materi')}</Button>
        )}
        <span className="text-xs text-muted">{saved ? t('Tersimpan') : t('Menyimpan…')}</span>
      </header>
      {isWriting && W.tasks.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-line px-6 py-2 text-sm max-sm:px-3">
          <Segmented
            label={t('Jenis tugas')}
            value={task}
            onChange={setTask}
            options={W.tasks.map((t) => ({ value: t.id, label: t.label }))}
          />
          <Badge tone={words >= target ? 'ok' : 'neutral'}>{t('{words} / {target} kata', { words, target })}</Badge>
          <span className="text-xs text-muted tabular">{t('Waktu menulis {now}', { now: clock(now - start) })}</span>
        </div>
      )}
      <textarea
        className="selectable m-3 flex-1 resize-none rounded-2xl border border-line bg-surface p-4 sm:m-6 sm:p-6 text-base leading-7 outline-none focus:border-accent"
        value={content}
        onChange={(e) => {
          setContent(e.target.value)
          save(title, e.target.value)
        }}
        placeholder={isWriting ? t('Tulis jawabanmu di sini…') : t('Catatan…')}
        aria-label={t('Isi catatan')}
        spellCheck={false}
      />
      {!isWriting && <p className="px-6 pb-4 text-xs text-muted">{t('{words} kata', { words })}</p>}
    </div>
  )
}
