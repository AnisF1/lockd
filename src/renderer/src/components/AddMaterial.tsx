import { ClipboardPaste, FileUp, FolderOpen, Loader2, Pencil, Plus, ShieldCheck, Trash2, TriangleAlert } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { READABLE } from '../../../shared/docText'
import { t } from '../../../shared/i18n'
import { PROFILE } from '../../../shared/profile'
import { sourceDeck, type OwnSource, type ReviewCard } from '../../../shared/study'
import { call } from '../lib/api'
import { studyChanged } from '../lib/data'
import { toast } from './Toasts'
import { Button, cx, EmptyState, Field, inputCls, LoadingState, Modal, Progress, Segmented } from './ui'

type Tab = 'file' | 'text' | 'card' | 'list'
interface Reading {
  name: string
  file: number
  files: number
  page: number
  pages: number
}
const areaCls = inputCls.replace('h-10', 'min-h-20') + ' resize-y py-2.5 leading-6'
const SHOWN = 100

/** Materi sendiri yang tersimpan; dibaca ulang setiap ada yang berubah. */
export function useOwnSources(): { sources: OwnSource[]; reload: () => void } {
  const [sources, setSources] = useState<OwnSource[]>([])
  const reload = useCallback(() => void call<OwnSource[]>('study:sources').then(setSources).catch(() => undefined), [])
  useEffect(reload, [reload])
  return { sources, reload }
}

/**
 * Tombol "Tambah materi" beserta dialognya, dipakai Kilat dan Ulasan. Berkas juga bisa langsung diseret ke layarnya.
 * Setelah kartunya jadi, `onStart` langsung dipanggil dengan dek materi itu supaya belajarnya segera dimulai.
 */
export function AddMaterial({ start, sources, onStart, onChanged, compact }: { start: string; sources: OwnSource[]; onStart: (deck: string) => void; onChanged: () => void; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<Tab>('file')
  const [reading, setReading] = useState<Reading | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const [over, setOver] = useState(false)
  // Naik setiap kali dialog ditutup, supaya pembacaan yang masih berjalan tahu harus berhenti.
  const run = useRef(0)

  const close = useCallback(() => {
    run.current++
    setReading(null)
    setErrors([])
    setOpen(false)
  }, [])
  const begin = useCallback(
    (deck: string) => {
      close()
      onStart(deck)
    },
    [close, onStart]
  )

  const readFiles = useCallback(
    async (files: File[]) => {
      if (!files.length) return
      const id = ++run.current
      const stopped = () => run.current !== id
      setOpen(true)
      setTab('file')
      setErrors([])
      const names: string[] = []
      const failed: string[] = []
      let total = 0
      for (const [i, f] of files.entries()) {
        const at = { name: f.name, file: i + 1, files: files.length }
        setReading({ ...at, page: 0, pages: 0 })
        try {
          const { cardsFromFile } = await import('../lib/readFile')
          const cards = await cardsFromFile(f, (page, pages) => {
            if (!stopped()) setReading({ ...at, page, pages })
            return !stopped()
          })
          if (stopped()) return
          const base = f.name.replace(/\.[^.]+$/, '')
          const r = await call<{ name: string; added: number; same: number }>('study:cards-add', f.name, cards.map((c) => ({ ...c, topic: c.topic || base.slice(0, 60) })))
          names.push(r.name)
          total += r.added + r.same
        } catch (e) {
          failed.push(`${f.name}: ${(e as Error).message}`)
        }
        if (stopped()) return
      }
      setReading(null)
      if (names.length) {
        onChanged()
        studyChanged()
        toast(names.length > 1 ? t('{n} kartu dari {m} berkas siap', { n: total, m: names.length }) : t('{n} kartu dari {nama} siap', { n: total, nama: names[0] }), 'ok')
        for (const x of failed.slice(0, 3)) toast(x)
        begin(sourceDeck(...names))
      } else setErrors(failed)
    },
    [begin, onChanged]
  )

  // Berkas yang diseret ke mana pun di layar ini. Tanpa preventDefault, jendela akan membuka berkasnya sendiri.
  useEffect(() => {
    const has = (e: DragEvent) => !!e.dataTransfer?.types.includes('Files')
    const move = (e: DragEvent) => {
      if (!has(e)) return
      e.preventDefault()
      setOver(true)
    }
    const leave = (e: DragEvent) => !e.relatedTarget && setOver(false)
    const drop = (e: DragEvent) => {
      if (!has(e)) return
      e.preventDefault()
      setOver(false)
      void readFiles([...(e.dataTransfer?.files ?? [])])
    }
    window.addEventListener('dragover', move)
    window.addEventListener('dragleave', leave)
    window.addEventListener('drop', drop)
    return () => {
      window.removeEventListener('dragover', move)
      window.removeEventListener('dragleave', leave)
      window.removeEventListener('drop', drop)
    }
  }, [readFiles])

  return (
    <>
      <Button size="sm" className={cx('shrink-0', compact && 'max-sm:px-2')} onClick={() => setOpen(true)} title={t('Tulis sendiri atau ambil dari PDF, Word, Excel, PowerPoint')} data-testid="tambah-materi">
        <Plus className="size-4" /> <span className={cx('whitespace-nowrap', compact && 'max-sm:sr-only')}>{t('Materi sendiri')}</span>
      </Button>
      {over && !open && (
        <div className="pointer-events-none fixed inset-4 z-40 flex flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-accent bg-bg/90 text-center">
          <FileUp className="size-10 text-accent-text" />
          <p className="text-lg font-semibold">{t('Lepaskan berkasnya di sini')}</p>
        </div>
      )}
      <Modal open={open} onClose={close} labelledBy="materi-title" wide>
        <div className="-m-4 flex max-h-[84vh] flex-col gap-5 overflow-y-auto p-4 *:shrink-0" data-testid="dialog-materi">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h2 id="materi-title" className="text-title font-semibold">
                {t('Materi sendiri')}
              </h2>
              <p className="mt-1 text-sm text-muted">{t('Kartunya dibuat otomatis, lalu langsung mulai.')}</p>
            </div>
            <Button size="sm" variant="ghost" onClick={close}>
              {t('Tutup')}
            </Button>
          </div>
          <div className="max-w-full overflow-x-auto">
            <Segmented<Tab>
              label={t('Cara menambah materi')}
              value={tab}
              onChange={setTab}
              options={[
                { value: 'file', label: t('Dari berkas') },
                { value: 'text', label: t('Tempel teks') },
                { value: 'card', label: t('Tulis kartu') },
                { value: 'list', label: t('Tersimpan ({n})', { n: sources.length }) }
              ]}
            />
          </div>
          {tab === 'file' && <FromFile reading={reading} errors={errors} over={over} onFiles={readFiles} />}
          {tab === 'text' && <FromText start={start} onSaved={onChanged} onStart={begin} />}
          {tab === 'card' && <WriteCard start={start} sources={sources} onSaved={onChanged} onStart={begin} />}
          {tab === 'list' && <Saved start={start} sources={sources} onChanged={onChanged} onStart={begin} />}
        </div>
      </Modal>
    </>
  )
}

function FromFile({ reading, errors, over, onFiles }: { reading: Reading | null; errors: string[]; over: boolean; onFiles: (f: File[]) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        autoFocus
        disabled={!!reading}
        onClick={() => input.current?.click()}
        className={cx('flex min-h-52 flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-6 py-8 text-center transition-colors', over ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2/50 enabled:hover:border-accent')}
        data-testid="pilih-berkas"
      >
        {reading ? (
          <span className="flex w-full max-w-sm flex-col items-center gap-3" role="status">
            <Loader2 className="size-8 animate-spin text-accent-text" />
            <span className="max-w-full truncate text-sm font-semibold">{reading.name}</span>
            <Progress value={(reading.file - 1 + (reading.pages ? reading.page / reading.pages : 0.3)) / reading.files} />
            <span className="tabular text-xs text-muted">
              {reading.pages ? t('Membaca halaman {a} dari {b}', { a: reading.page, b: reading.pages }) : t('Membaca berkas {a} dari {b}', { a: reading.file, b: reading.files })}
            </span>
          </span>
        ) : (
          <>
            <FileUp className="size-9 text-accent-text" />
            <span className="text-base font-semibold">{t('Pilih berkas, atau seret ke sini')}</span>
            <span className="max-w-md text-sm text-muted">{t('PDF, Word, Excel, PowerPoint, OpenDocument, EPUB, CSV, HTML, Markdown, teks, dan takarir video. Boleh beberapa sekaligus.')}</span>
          </>
        )}
      </button>
      <input
        ref={input}
        type="file"
        multiple
        accept={READABLE.join(',')}
        className="hidden"
        aria-label={t('Pilih berkas materi')}
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])])
          e.target.value = '' // berkas yang sama bisa dipilih lagi
        }}
      />
      {errors.length > 0 && (
        <ul className="flex flex-col gap-2" role="alert">
          {errors.map((e) => (
            <li key={e} className="flex items-start gap-2 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" />
              <span className="min-w-0 break-words">{e}</span>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-3 text-sm text-muted @2xl:grid-cols-2">
        <ul className="flex list-disc flex-col gap-1 pl-5">
          <li>{t('Tabel dua kolom jadi depan dan belakang kartu')}</li>
          <li>{t('"Istilah: arti" dan "X adalah Y" jadi kartu arti')}</li>
          <li>{t('Soal pilihan ganda diambil bersama kuncinya')}</li>
          <li>{t('Kalimat penting jadi isian ____')}</li>
        </ul>
        <p className="flex items-start gap-2">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-ok" />
          {t('Berkas dibaca di laptop ini saja, tanpa internet dan tanpa AI. Kartu yang kurang pas bisa diubah atau dibuang di "Tersimpan".')}
        </p>
      </div>
    </div>
  )
}

function FromText({ start, onSaved, onStart }: { start: string; onSaved: () => void; onStart: (deck: string) => void }) {
  const [name, setName] = useState('')
  const [text, setText] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setErr(null)
    try {
      const { cardsFromText } = await import('../lib/readFile')
      // Tanpa nama: baris pertama catatannya.
      const title = name.trim() || text.trim().split('\n')[0].replace(/^[#\s*•-]+/, '').split(/\s*[|:\t]/)[0].slice(0, 40).trim() || t('Catatan')
      const cards = cardsFromText(text)
      const r = await call<{ name: string; added: number; same: number }>('study:cards-add', title, cards.map((c) => ({ ...c, topic: c.topic || title })))
      toast(t('{n} kartu dari {nama} siap', { n: r.added + r.same, nama: r.name }), 'ok')
      onSaved()
      studyChanged()
      onStart(sourceDeck(r.name))
    } catch (x) {
      setErr((x as Error).message)
    }
  }
  return (
    <form className="flex flex-col gap-4" onSubmit={submit}>
      <Field label={t('Nama materi (opsional)')}>
        <input className={inputCls} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder={t('mis. Bab 3')} />
      </Field>
      <Field label={t('Catatan atau daftar')} hint={t('Tempel catatan apa saja. Untuk hasil paling rapi: satu kartu per baris, "depan | belakang".')}>
        <textarea autoFocus className={areaCls + ' min-h-48'} value={text} onChange={(e) => setText(e.target.value)} placeholder={`${PROFILE.text.placeholders.cardFront} | ${PROFILE.text.placeholders.cardBack}`} data-testid="teks-materi" />
      </Field>
      {err && (
        <p className="text-sm text-danger" role="alert">
          {err}
        </p>
      )}
      <Button type="submit" variant="primary" className="self-start" disabled={!text.trim()} data-testid="mulai-teks">
        <ClipboardPaste className="size-4" /> {t('Buat kartu, lalu {mulai}', { mulai: start })}
      </Button>
    </form>
  )
}

function WriteCard({ start, sources, onSaved, onStart }: { start: string; sources: OwnSource[]; onSaved: () => void; onStart: (deck: string) => void }) {
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [ex, setEx] = useState('')
  const [source, setSource] = useState('')
  const [count, setCount] = useState(0)
  const [err, setErr] = useState<string | null>(null)
  const first = useRef<HTMLTextAreaElement>(null)
  const name = source.replace(/\s+/g, ' ').trim()
  const save = async () => {
    setErr(null)
    try {
      await call('study:card-add', { front, back, ex, source: name, topic: name })
      setFront('')
      setBack('')
      setEx('')
      setCount((n) => n + 1)
      onSaved()
      studyChanged()
      first.current?.focus()
      return true
    } catch (x) {
      setErr((x as Error).message)
      return false
    }
  }
  const filled = !!front.trim() && !!back.trim()
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="grid gap-4 @2xl:grid-cols-2">
        <Field label={t('Depan (yang harus diingat jawabannya)')}>
          <textarea ref={first} autoFocus className={areaCls} value={front} maxLength={300} onChange={(e) => setFront(e.target.value)} placeholder={PROFILE.text.placeholders.cardFront} data-testid="depan-baru" />
        </Field>
        <Field label={t('Belakang')}>
          <textarea className={areaCls} value={back} maxLength={300} onChange={(e) => setBack(e.target.value)} placeholder={PROFILE.text.placeholders.cardBack} data-testid="belakang-baru" />
        </Field>
        <Field label={t('Contoh kalimat (opsional)')}>
          <input className={inputCls} value={ex} maxLength={400} onChange={(e) => setEx(e.target.value)} placeholder={PROFILE.text.placeholders.cardExample} />
        </Field>
        <Field label={t('Masukkan ke materi (opsional)')}>
          <input className={inputCls} value={source} maxLength={100} list="materi-sendiri" onChange={(e) => setSource(e.target.value)} placeholder={t('Kartu saya')} />
          <datalist id="materi-sendiri">
            {sources.map((s) => (
              <option key={s.name} value={s.name} />
            ))}
          </datalist>
        </Field>
      </div>
      {err && (
        <p className="text-sm text-danger" role="alert">
          {err}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" disabled={!filled} data-testid="simpan-kartu">
          <Plus className="size-4" /> {t('Simpan dan tulis lagi')}
        </Button>
        <Button
          type="button"
          variant="primary"
          disabled={!filled && !count}
          onClick={async () => {
            if (!filled || (await save())) onStart(name ? sourceDeck(name) : 'milik')
          }}
          data-testid="mulai-kartu"
        >
          {filled ? t('Simpan, lalu {mulai}', { mulai: start }) : start}
        </Button>
        {count > 0 && <span className="text-sm text-ok">{t('{n} kartu tersimpan', { n: count })}</span>}
      </div>
    </form>
  )
}

function Saved({ start, sources, onChanged, onStart }: { start: string; sources: OwnSource[]; onChanged: () => void; onStart: (deck: string) => void }) {
  const [openName, setOpenName] = useState<string | null>(null)
  const [sure, setSure] = useState<string | null>(null)
  if (!sources.length) return <EmptyState icon={<FolderOpen className="size-6" />} title={t('Belum ada materi sendiri')} body={t('Ambil dari berkas atau tempel catatanmu; semuanya terkumpul di sini.')} />
  return (
    <ul className="flex flex-col gap-2">
      {sources.map((s) => (
        <li key={s.name} className="rounded-2xl border border-line">
          <div className="flex flex-wrap items-center gap-2 p-3 pl-4">
            <div className="min-w-40 flex-1">
              <p className="line-clamp-2 text-sm font-medium break-words">{s.name}</p>
              <p className="text-xs text-muted">{t('{n} kartu', { n: s.cards })}</p>
            </div>
            <Button size="sm" variant="ghost" aria-expanded={openName === s.name} onClick={() => setOpenName(openName === s.name ? null : s.name)}>
              <Pencil className="size-3.5" /> {t('Lihat kartu')}
            </Button>
            <Button
              size="sm"
              variant={sure === s.name ? 'danger' : 'ghost'}
              aria-label={t('Hapus {nama}', { nama: s.name })}
              onBlur={() => setSure(null)}
              onClick={async () => {
                if (sure !== s.name) return setSure(s.name)
                await call('study:source-del', s.name)
                setSure(null)
                onChanged()
                studyChanged()
              }}
            >
              <Trash2 className="size-3.5" /> {sure === s.name && t('Hapus {n} kartu?', { n: s.cards })}
            </Button>
            <Button size="sm" variant="primary" onClick={() => onStart(sourceDeck(s.name))}>
              {start}
            </Button>
          </div>
          {openName === s.name && <CardList source={s.name} onChanged={onChanged} />}
        </li>
      ))}
    </ul>
  )
}

function CardList({ source, onChanged }: { source: string; onChanged: () => void }) {
  const [cards, setCards] = useState<ReviewCard[] | null>(null)
  const [shown, setShown] = useState(SHOWN)
  const [edit, setEdit] = useState<{ id: string; front: string; back: string } | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const load = useCallback(
    () =>
      call<{ cards: ReviewCard[] }>('study:cards')
        .then((r) => setCards(r.cards.filter((c) => c.source === source)))
        .catch((e: Error) => setErr(e.message)),
    [source]
  )
  useEffect(() => void load(), [load])
  const act = async (p: Promise<unknown>) => {
    try {
      await p
      setEdit(null)
      setErr(null)
      await load()
      onChanged()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  if (!cards) return err ? <p className="px-4 pb-4 text-sm text-danger">{err}</p> : <LoadingState />
  return (
    <div className="border-t border-line px-4 py-2">
      {err && (
        <p className="py-2 text-sm text-danger" role="alert">
          {err}
        </p>
      )}
      <ul className="divide-y divide-line">
        {cards.slice(0, shown).map((c) =>
          edit?.id === c.id ? (
            <li key={c.id} className="py-3">
              <form
                className="grid gap-2 @2xl:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  void act(call('study:card-update', Number(c.id.slice(1)), { topic: c.topic, ex: c.ex, front: edit.front, back: edit.back }))
                }}
              >
                <textarea autoFocus className={areaCls} value={edit.front} maxLength={300} aria-label={t('Depan')} onChange={(e) => setEdit({ ...edit, front: e.target.value })} />
                <textarea className={areaCls} value={edit.back} maxLength={300} aria-label={t('Belakang')} onChange={(e) => setEdit({ ...edit, back: e.target.value })} />
                <div className="flex gap-2">
                  <Button size="sm" variant="primary" type="submit" disabled={!edit.front.trim() || !edit.back.trim()}>
                    {t('Simpan')}
                  </Button>
                  <Button size="sm" variant="ghost" type="button" onClick={() => setEdit(null)}>
                    {t('Batal')}
                  </Button>
                </div>
              </form>
            </li>
          ) : (
            <li key={c.id} className="flex items-start gap-3 py-2 text-sm">
              <div className="grid min-w-0 flex-1 gap-x-4 gap-y-0.5 @2xl:grid-cols-2">
                <p className="break-words whitespace-pre-line">{c.front}</p>
                <p className="break-words whitespace-pre-line text-muted">{c.back}</p>
              </div>
              <span className="flex shrink-0">
                <Button size="sm" variant="ghost" className="px-2" aria-label={t('Ubah kartu')} onClick={() => setEdit({ id: c.id, front: c.front, back: c.back })}>
                  <Pencil className="size-3.5" />
                </Button>
                <Button size="sm" variant="ghost" className="px-2" aria-label={t('Hapus kartu')} onClick={() => void act(call('study:card-del', Number(c.id.slice(1))))}>
                  <Trash2 className="size-3.5" />
                </Button>
              </span>
            </li>
          )
        )}
      </ul>
      {cards.length > shown && (
        <Button size="sm" variant="ghost" className="my-2" onClick={() => setShown((n) => n + SHOWN)}>
          {t('Tampilkan {n} lagi', { n: Math.min(SHOWN, cards.length - shown) })}
        </Button>
      )}
    </div>
  )
}
