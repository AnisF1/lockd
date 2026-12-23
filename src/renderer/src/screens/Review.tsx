import { t } from '../../../shared/i18n'
import { BrainCircuit, CalendarClock, Plus, RotateCcw, Trash2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { cap, on, PROFILE } from '../../../shared/profile'
import type { StudySummary } from '../../../shared/ipc'
import { boxCounts, buildQueue, daysBetween, DECK_LABEL, DECK_TONE, deckSources, gradeCard, inDeck, SOURCE_ROUND, SRS_INTERVALS, type Deck, type Grade, type ReviewCard } from '../../../shared/study'
import { AddMaterial, useOwnSources } from '../components/AddMaterial'
import { Badge, Button, Card, cx, EmptyState, ErrorState, Field, inputCls, Kbd, LoadingState, More, Progress, Segmented, useRows } from '../components/ui'
import { call } from '../lib/api'

type DeckFilter = 'all' | Deck

function inDays(today: string, due: string): string {
  const d = daysBetween(today, due)
  return d <= 0 ? t('hari ini') : d === 1 ? t('besok') : t('{n} hari', { n: d })
}

/** Kapan kartu muncul lagi bila dinilai sekarang. */
function againIn(today: string, due: string): string {
  const d = daysBetween(today, due)
  return d <= 0 ? t('lagi hari ini') : d === 1 ? t('lagi besok') : t('lagi {n} hari', { n: d })
}

/** Ulasan harian: dek dari profil, aturan dari Error Log, dan kartu sendiri, dengan pengulangan berjarak (Leitner). */
export function Review() {
  const [data, setData] = useState<{ cards: ReviewCard[]; queue: ReviewCard[]; today: string } | null>(null)
  const [sum, setSum] = useState<StudySummary | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [deck, setDeck] = useState<DeckFilter>('all')
  const [i, setI] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [done, setDone] = useState(0)
  // Kartu "Lupa" diulang lagi di akhir sesi ini (selain dijadwalkan besok).
  const [again, setAgain] = useState<ReviewCard[]>([])
  const [rows, moreRows] = useRows(deck)
  const { sources, reload } = useOwnSources()

  const load = useCallback(() => {
    setErr(null)
    call<{ cards: ReviewCard[]; queue: ReviewCard[]; today: string }>('study:cards')
      .then((d) => {
        setData(d)
        setI(0)
        setAgain([])
        setFlipped(false)
      })
      .catch((e) => setErr(e.message))
    call<StudySummary>('study:summary').then(setSum).catch(() => undefined)
  }, [])
  useEffect(load, [load])

  const own = deckSources(deck)
  // Materi sendiri yang dipilih punya antreannya sendiri, tidak dibatasi jatah kartu baru harian.
  const base = useMemo(() => (!data ? [] : deckSources(deck).length ? buildQueue(data.cards.filter((c) => inDeck(c, deck)), data.today, SOURCE_ROUND) : data.queue.filter((c) => inDeck(c, deck))), [data, deck])
  const queue = useMemo(() => [...base, ...again], [base, again])
  const card = queue[i]

  const choose = useCallback(
    (d: DeckFilter) => {
      setDeck(d)
      setDone(0)
      load()
    },
    [load]
  )
  const changed = useCallback(() => {
    reload()
    load()
  }, [reload, load])
  // Materi yang sedang diulas baru saja dihapus.
  useEffect(() => {
    if (own.length && sources.length && !own.some((n) => sources.some((s) => s.name === n))) choose('all')
  }, [sources]) // eslint-disable-line react-hooks/exhaustive-deps

  const grade = useCallback(
    async (g: Grade) => {
      if (!card) return
      const repeat = again.includes(card)
      if (!repeat) await call('study:grade', card.id, g)
      if (g === 0) setAgain((a) => [...a, card])
      setDone((n) => n + 1)
      setFlipped(false)
      setI((x) => x + 1)
    },
    [card, again]
  )

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || !card || document.querySelector('[role=dialog]')) return
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault()
        setFlipped((f) => !f)
      } else if (flipped && ['1', '2', '3'].includes(e.key)) void grade((Number(e.key) - 1) as Grade)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [card, flipped, grade])

  if (err) return <ErrorState error={err} onRetry={load} />
  if (!data) return <LoadingState label={t('Menyiapkan kartu…')} />

  const all = data.cards.filter((c) => inDeck(c, deck))
  const more = own.length ? all.filter((c) => !c.due).length - base.filter((c) => !c.due).length : 0
  const boxes = boxCounts(all)
  const testDate = sum?.testDate ?? null
  const preview = (g: Grade) => (!card ? '' : g === 0 ? t('di akhir sesi ini') : again.includes(card) ? t('sesuai jadwal') : againIn(data.today, gradeCard(card.due ? { box: card.box, due: card.due, reviews: card.reviews, lapses: card.lapses } : null, g, data.today, testDate).due))

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-title font-semibold">{t('Review')}</h1>
            <p className="text-sm text-muted">{t('Kartu yang kamu ingat makin jarang muncul. Yang lupa muncul lagi besok.')}{on('errorLog') && t(' Aturan dari Error Log otomatis ikut diulang.')}</p>
          </div>
          <div className="flex max-w-full min-w-0 flex-wrap items-center gap-3">
            <Segmented<DeckFilter>
              label={t('Dek')}
              value={deck}
              onChange={(v) => {
                setDeck(v)
                setI(0)
                setAgain([])
                setFlipped(false)
                        }}
              options={[{ value: 'all', label: t('Semua') }, ...(Object.keys(DECK_LABEL) as Deck[]).map((d) => ({ value: d, label: DECK_LABEL[d].replace(t(' dari kesalahan'), '') }))]}
            />
            <AddMaterial start={t('Mulai review')} sources={sources} onStart={choose} onChanged={changed} />
          </div>
        </div>
        {own.length > 0 && (
          <div className="-mt-2 flex">
            <button onClick={() => choose('all')} className="flex max-w-full items-center gap-2 rounded-full bg-accent-soft px-4 py-1.5 text-sm font-medium text-accent-text" title={t('Balik ke semua kartu')} data-testid="materi-aktif">
              <span className="truncate">{own.length > 1 ? t('{n} materi terpilih', { n: own.length }) : own[0]}</span>
              <X className="size-4 shrink-0" aria-hidden />
            </button>
          </div>
        )}

        <div className="grid items-start gap-6 @4xl:grid-cols-3">
          <Card
            className="@4xl:col-span-2"
            title={
              <span className="flex items-center gap-2">
                <BrainCircuit className="size-4" />{' '}{t('Sesi hari ini')}</span>
            }
            action={<span className="text-xs text-muted tabular">{card ? t('{i} dari {n}', { i: i + 1, n: queue.length }) : t('{n} diulang', { n: done })}</span>}
          >
            <Progress value={queue.length ? Math.min(1, i / queue.length) : 1} />
            {card ? (
              <div className="mt-5">
                <button
                  onClick={() => setFlipped((f) => !f)}
                  className={cx('flex min-h-64 w-full flex-col items-center justify-center gap-3 rounded-2xl border p-8 text-center transition-colors', flipped ? 'border-accent bg-accent-soft' : 'border-line bg-surface-2 hover:border-accent/60')}
                  aria-label={flipped ? t('Sisi belakang kartu') : t('Sisi depan kartu, klik buat balik')}
                  data-testid="flashcard"
                >
                  <span className="flex flex-wrap items-center justify-center gap-2">
                    <Badge tone={DECK_TONE[card.deck]}>{DECK_LABEL[card.deck] ?? card.deck}</Badge>
                    {card.topic && card.topic !== DECK_LABEL[card.deck] && <Badge>{card.topic}</Badge>}
                    {!card.due && <Badge tone="ok">{t('Baru')}</Badge>}
                  </span>
                  <span className={cx('text-2xl font-semibold whitespace-pre-line', card.deck === 'aturan' && 'line-through decoration-danger/60')}>{card.front}</span>
                  {!flipped && <span className="text-sm text-muted">{card.hint}</span>}
                  {flipped && (
                    <>
                      <span className="text-xl font-semibold whitespace-pre-line text-accent-text">{card.back}</span>
                      {card.ex && <span className="max-w-xl text-sm text-muted italic">{card.ex}</span>}
                    </>
                  )}
                </button>
                {flipped ? (
                  <div className="mt-4 grid grid-cols-3 gap-3">
                    {([
                      [0, t('Lupa'), 'danger'],
                      [1, t('Ragu'), 'secondary'],
                      [2, t('Ingat'), 'primary']
                    ] as const).map(([g, label, v]) => (
                      <Button key={g} variant={v === 'danger' ? 'secondary' : v} className={cx('h-14 flex-col gap-0', v === 'danger' && 'text-danger')} onClick={() => void grade(g)} data-testid={`grade-${g}`}>
                        <span>
                          {label} <Kbd>{g + 1}</Kbd>
                        </span>
                        <span className="text-[11px] font-normal opacity-70">{preview(g)}</span>
                      </Button>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-center text-xs text-muted">{t('Sebut dulu jawabannya, baru balik kartunya:')}{' '}<Kbd>{t('Spasi')}</Kbd>{' · '}{t('nilai pakai')}{' '}<Kbd>1</Kbd> <Kbd>2</Kbd> <Kbd>3</Kbd>
                  </p>
                )}
              </div>
            ) : (
              <EmptyState
                icon={<BrainCircuit className="size-6" />}
                title={done ? t('Selesai! {done} kartu diulang hari ini', { done }) : t('Hari ini nggak ada kartu')}
                body={more > 0 ? t('Masih ada {n} kartu baru dari materi ini.', { n: more }) : on('errorLog') ? t('Kartu berikutnya muncul besok. Kamu bisa tambah kartu sendiri, atau catat kesalahan di Evaluasi biar aturannya ikut diulang.') : t('Kartu berikutnya muncul besok. Kamu bisa tambah kartu sendiri di samping.')}
                action={
                  <Button size="sm" variant={more > 0 ? 'primary' : 'secondary'} onClick={load}>
                    <RotateCcw className="size-4" />{' '}{more > 0 ? t('Lanjut {n} kartu', { n: Math.min(SOURCE_ROUND, more) }) : t('Muat ulang')}</Button>
                }
              />
            )}
          </Card>

          <div className="flex flex-col gap-6">
            <Card title={t('Kotak Leitner')}>
              <div className="grid grid-cols-4 gap-1.5 text-center @5xl:grid-cols-7">
                {boxes.map((n, b) => (
                  <div key={b} className="rounded-lg bg-surface-2 px-1 py-2" title={b === 0 ? t('Belum pernah diulang') : t('Diulang tiap {srsIntervals} hari', { srsIntervals: SRS_INTERVALS[b] })}>
                    <p className="text-sm font-semibold tabular">{n}</p>
                    <p className="text-[10px] whitespace-nowrap text-muted">{b === 0 ? t('Baru') : t('{n} hr', { n: SRS_INTERVALS[b] })}</p>
                  </div>
                ))}
              </div>
              <p className="mt-3 flex items-start gap-2 text-xs text-muted">
                <CalendarClock className="mt-0.5 size-3.5 shrink-0" />
                {testDate && sum?.daysLeft != null && sum.daysLeft > 1
                  ? t('{exam} {daysLeft} hari lagi. Kartu yang jadwalnya kelewat dari H-1 dimajukan ke H-1, jadi semuanya sempat diulang sebelum {exam2}.', { exam: cap(PROFILE.terms.exam), daysLeft: sum.daysLeft, exam2: PROFILE.terms.exam })
                  : t('Atur tanggal {exam} di Dashboard biar jadwal review-nya dirapatkan menjelang {exam2}.', { exam: PROFILE.terms.exam, exam2: PROFILE.terms.exam })}
              </p>
            </Card>
            <AddCard onAdded={changed} />
          </div>
        </div>

        <Card title={t('Semua kartu · {length}', { length: all.length })}>
          <div className="max-h-[50vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                <tr>
                  <th className="py-2 pr-3 font-medium">{t('Dek')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Depan')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Belakang')}</th>
                  <th className="py-2 pr-3 font-medium">{t('Jadwal')}</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {all.slice(0, rows).map((c) => (
                  <tr key={c.id} className="border-t border-line align-top">
                    <td className="py-2 pr-3">
                      <Badge tone={DECK_TONE[c.deck]}>{(DECK_LABEL[c.deck] ?? c.deck).split(' ')[0]}</Badge>
                    </td>
                    <td className="py-2 pr-3">{c.front}</td>
                    <td className="py-2 pr-3 whitespace-pre-line text-muted">{c.back}</td>
                    <td className="py-2 pr-3 text-xs text-muted tabular">{c.due ? t('kotak {box} · {today}', { box: c.box, today: inDays(data.today, c.due) }) : t('baru')}</td>
                    <td className="py-2 text-right">
                      {c.deck === 'milik' && (
                        <Button size="sm" variant="ghost" aria-label={t('Hapus kartu')} onClick={() => call('study:card-del', Number(c.id.slice(1))).then(changed)}>
                          <Trash2 className="size-4" />
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <More total={all.length} rows={rows} onMore={moreRows} />
          </div>
        </Card>
      </div>
    </div>
  )
}

function AddCard({ onAdded }: { onAdded: () => void }) {
  const [front, setFront] = useState('')
  const [back, setBack] = useState('')
  const [ex, setEx] = useState('')
  const [topic, setTopic] = useState('')
  const [err, setErr] = useState<string | null>(null)
  return (
    <Card title={t('Tambah kartu sendiri')}>
      <form
        className="flex flex-col gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          setErr(null)
          try {
            await call('study:card-add', { front, back, ex, topic })
            setFront('')
            setBack('')
            setEx('')
            onAdded()
          } catch (x) {
            setErr((x as Error).message)
          }
        }}
      >
        <Field label={t('Depan (yang mau kamu ingat jawabannya)')}>
          <input className={inputCls} value={front} onChange={(e) => setFront(e.target.value)} placeholder={PROFILE.text.placeholders.cardFront} />
        </Field>
        <Field label={t('Belakang')}>
          <input className={inputCls} value={back} onChange={(e) => setBack(e.target.value)} placeholder={PROFILE.text.placeholders.cardBack} />
        </Field>
        <Field label={t('Contoh kalimat (opsional)')}>
          <input className={inputCls} value={ex} onChange={(e) => setEx(e.target.value)} placeholder={PROFILE.text.placeholders.cardExample} />
        </Field>
        <Field label={t('Topik (opsional)')}>
          <input className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)} placeholder={PROFILE.text.placeholders.cardTopic} />
        </Field>
        {err && <p className="text-xs text-danger">{err}</p>}
        <Button type="submit" variant="primary" disabled={!front.trim() || !back.trim()}>
          <Plus className="size-4" />{' '}{t('Tambah kartu')}</Button>
      </form>
    </Card>
  )
}
