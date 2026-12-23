import { CalendarDays, Check, ListTodo, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { LOCALE, t } from '../../../shared/i18n'
import type { Task, TaskInput } from '../../../shared/ipc'
import { dayKey } from '../../../shared/penalty'
import { cap, on, PROFILE, subjectBar, subjectLabel, SUBJECTS } from '../../../shared/profile'
import { addDays } from '../../../shared/study'
import type { Route } from '../components/Sidebar'
import { Badge, Button, cx, EmptyState, ErrorState, inputCls, LoadingState, More, useRows } from '../components/ui'
import { call } from '../lib/api'
import { studyChanged } from '../lib/data'
import { timer } from '../lib/focusTimer'
import { sfx } from '../lib/sound'

const EMPTY: TaskInput = { title: '', subject: '', due: null }

export function Tasks({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [edit, setEdit] = useState<number | null>(null)
  const [showDone, setShowDone] = useState(false)
  const [rows, more] = useRows(0)
  const load = useCallback(() => {
    call<Task[]>('task:list').then(setTasks).catch((e) => setError(e.message))
  }, [])
  useEffect(load, [load])
  const act = async (p: Promise<Task[]>) => {
    try {
      setTasks(await p)
      setError(null)
      studyChanged()
    } catch (e) {
      setError((e as Error).message)
    }
  }
  if (!tasks) return error ? <ErrorState error={error} onRetry={load} /> : <LoadingState />

  const today = dayKey(Date.now())
  const open = tasks.filter((x) => !x.doneAt)
  const done = tasks.filter((x) => x.doneAt).sort((a, b) => b.doneAt! - a.doneAt!)
  const byDue = (a: Task, b: Task) => (a.due ?? '9').localeCompare(b.due ?? '9') || a.id - b.id
  const groups = [
    { label: t('Terlambat'), tone: 'text-danger', list: open.filter((x) => x.due && x.due < today) },
    { label: t('Hari ini'), tone: 'text-warn', list: open.filter((x) => x.due === today) },
    { label: t('7 hari ke depan'), tone: 'text-muted', list: open.filter((x) => x.due && x.due > today && x.due <= addDays(today, 7)) },
    { label: t('Nanti'), tone: 'text-muted', list: open.filter((x) => x.due && x.due > addDays(today, 7)) },
    { label: t('Tanpa tanggal'), tone: 'text-muted', list: open.filter((x) => !x.due) }
  ]
  const focus = (x: Task) => {
    if (x.subject) timer.subject(x.subject)
    timer.start()
    onNavigate('timer')
  }
  const row = (x: Task) =>
    edit === x.id ? (
      <li key={x.id} className="rounded-xl bg-surface-2/60 p-3">
        <TaskForm
          initial={x}
          submit={t('Simpan')}
          onSubmit={(v) => {
            setEdit(null)
            void act(call('task:update', x.id, v))
          }}
          onCancel={() => setEdit(null)}
        />
      </li>
    ) : (
      <li key={x.id} className="group flex items-center gap-3 rounded-xl px-3 py-2 hover:bg-surface-2/60 max-sm:flex-wrap max-sm:gap-y-1">
        <input
          type="checkbox"
          className="size-[18px] shrink-0 cursor-pointer accent-brand-500"
          checked={!!x.doneAt}
          aria-label={t('Selesai: {tugas}', { tugas: x.title })}
          onChange={() => {
            if (!x.doneAt) sfx('benar')
            void act(call('task:done', x.id, !x.doneAt))
          }}
        />
        <span className={cx('min-w-0 flex-1 truncate text-sm max-sm:flex-none max-sm:basis-[calc(100%-30px)] max-sm:whitespace-normal', !!x.doneAt && 'text-muted line-through')}>{x.title}</span>
        {x.subject && (
          <span className="hidden items-center gap-1.5 text-xs text-muted @xl:flex">
            <span className="size-2 rounded-full" style={{ background: subjectBar(x.subject) }} /> {subjectLabel(x.subject)}
          </span>
        )}
        {x.due && !x.doneAt && (
          <span className={cx('flex shrink-0 items-center gap-1 text-xs max-sm:ml-[30px]', x.due < today ? 'text-danger' : x.due === today ? 'text-warn' : 'text-muted')}>
            <CalendarDays className="size-3.5" /> {x.due === today ? t('hari ini') : x.due === addDays(today, 1) ? t('besok') : new Date(x.due + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}
          </span>
        )}
        <span className="flex shrink-0 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 max-sm:ml-auto [@media(hover:none)]:opacity-100">
          {!x.doneAt && on('timer') && (
            <Button size="sm" variant="ghost" title={t('Mulai timer fokus')} aria-label={t('Mulai timer untuk {tugas}', { tugas: x.title })} onClick={() => focus(x)}>
              <Play className="size-3.5" />
            </Button>
          )}
          {!x.doneAt && (
            <Button size="sm" variant="ghost" title={t('Ubah')} aria-label={t('Ubah {tugas}', { tugas: x.title })} onClick={() => setEdit(x.id)}>
              <Pencil className="size-3.5" />
            </Button>
          )}
          <Button size="sm" variant="ghost" title={t('Hapus')} aria-label={t('Hapus {tugas}', { tugas: x.title })} onClick={() => void act(call('task:del', x.id))}>
            <Trash2 className="size-3.5" />
          </Button>
        </span>
      </li>
    )

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-3xl flex-col gap-6 p-4 sm:p-8">
        <div>
          <h1 className="text-title font-semibold tracking-tight">{t('Tugas')}</h1>
          <p className="text-sm text-muted">{open.length ? t('{n} belum selesai. Pecah yang besar jadi langkah 30 menit.', { n: open.length }) : t('Semua beres. Tulis langkah berikutnya selagi ingat.')}</p>
        </div>
        <section className="kartu p-4">
          <TaskForm initial={EMPTY} submit={t('Tambah')} onSubmit={(v) => void act(call('task:add', v))} />
        </section>
        {error && (
          <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger" role="alert">
            {error}
          </p>
        )}
        {tasks.length === 0 ? (
          <EmptyState icon={<ListTodo className="size-6" />} title={t('Belum ada tugas')} body={t('Contoh yang baik: “Kerjakan 20 soal bab 3”, bukan “Belajar bab 3”.')} />
        ) : (
          groups.map(
            (g) =>
              g.list.length > 0 && (
                <section key={g.label} aria-label={g.label}>
                  <h2 className={cx('mb-1 flex items-center gap-2 px-3 text-xs font-semibold', g.tone)}>
                    {g.label} <Badge>{g.list.length}</Badge>
                  </h2>
                  <ul>{g.list.sort(byDue).map(row)}</ul>
                </section>
              )
          )
        )}
        {done.length > 0 && (
          <section>
            <button className="flex items-center gap-2 px-3 text-xs font-semibold text-muted hover:text-fg" onClick={() => setShowDone((s) => !s)} aria-expanded={showDone}>
              <Check className="size-3.5" /> {t('Selesai ({n})', { n: done.length })}
            </button>
            {showDone && (
              <>
                <ul className="mt-1">{done.slice(0, rows).map(row)}</ul>
                <More total={done.length} rows={rows} onMore={more} />
              </>
            )}
          </section>
        )}
      </div>
    </div>
  )
}

function TaskForm({ initial, submit, onSubmit, onCancel }: { initial: TaskInput; submit: string; onSubmit: (v: TaskInput) => void; onCancel?: () => void }) {
  const [v, setV] = useState<TaskInput>({ title: initial.title, subject: initial.subject, due: initial.due })
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!v.title.trim()) return
        onSubmit(v)
        if (!onCancel) setV({ ...EMPTY, subject: v.subject })
      }}
    >
      <input autoFocus={!!onCancel} className={inputCls + ' min-w-52 w-auto! flex-1'} value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} placeholder={t('Apa yang mau dikerjakan?')} aria-label={t('Judul tugas')} maxLength={200} data-testid="task-title" />
      <select className={inputCls + ' w-auto! max-w-44'} value={v.subject} onChange={(e) => setV({ ...v, subject: e.target.value })} aria-label={cap(PROFILE.terms.subject)}>
        <option value="">{t('Umum')}</option>
        {SUBJECTS.map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
      </select>
      <input type="date" className={inputCls + ' w-auto!'} value={v.due ?? ''} onChange={(e) => setV({ ...v, due: e.target.value || null })} aria-label={t('Tenggat')} />
      <Button type="submit" variant="primary" disabled={!v.title.trim()} data-testid="task-add">
        <Plus className="size-4" /> {submit}
      </Button>
      {onCancel && (
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t('Batal')}
        </Button>
      )}
    </form>
  )
}
