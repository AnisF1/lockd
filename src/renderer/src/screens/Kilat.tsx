import { ArrowDown, Check, ChevronDown, Coffee, Flame, Lightbulb, RotateCcw, Trash2, X, Zap } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { REST_AFTER_ROUNDS, typedOk, type FeedItem } from '../../../shared/feed'
import { t } from '../../../shared/i18n'
import { DECK_LABEL, DECK_TONE, deckSources, sourceDeck, type Deck } from '../../../shared/study'
import { AddMaterial, useOwnSources } from '../components/AddMaterial'
import { confetti } from '../components/Celebrate'
import { Ring } from '../components/Ring'
import type { Route } from '../components/Sidebar'
import { Badge, Button, cx, EmptyState, ErrorState, inputCls, Kbd, LoadingState } from '../components/ui'
import { call } from '../lib/api'
import { studyChanged } from '../lib/data'
import { sfx } from '../lib/sound'

interface Answer {
  right: boolean
  picked: number | null
  xp: number
}
/** Ronde berturut-turut sejak app dibuka; dipakai untuk menyarankan istirahat. */
let streakRounds = 0
let lastRound = 0

/**
 * Kilat: kartu yang digeser seperti feed media sosial. Bedanya, feed ini ada ujungnya: 12 kartu, rangkuman, selesai.
 * Geser ke atas, gulir, atau panah bawah untuk lanjut; angka 1–4 untuk menjawab.
 */
export function Kilat({ onNavigate }: { onNavigate: (r: Route) => void }) {
  const [items, setItems] = useState<FeedItem[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [deck, setDeck] = useState<'all' | Deck>('all')
  const [i, setI] = useState(0)
  const [ans, setAns] = useState<Record<string, Answer>>({})
  const [combo, setCombo] = useState(0)
  const [best, setBest] = useState(0)
  const [xp, setXp] = useState(0)
  const [end, setEnd] = useState<{ xp: number } | null>(null)
  const seen = useRef<string[]>([])
  const wheelAt = useRef(0)
  const touch = useRef<number | null>(null)
  const { sources, reload } = useOwnSources()

  const start = useCallback(
    (d: 'all' | Deck = deck) => {
      setErr(null)
      setItems(null)
      call<FeedItem[]>('feed:round', d, seen.current.slice(-60))
        .then((r) => {
          seen.current.push(...r.map((x) => x.cardId).filter(Boolean))
          setItems(r)
          setI(0)
          setAns({})
          setXp(0)
          setBest(0)
          setEnd(null)
        })
        .catch((e) => setErr(e.message))
    },
    [deck]
  )
  useEffect(() => start(), []) // eslint-disable-line react-hooks/exhaustive-deps

  const choose = useCallback(
    (d: 'all' | Deck) => {
      setDeck(d)
      setCombo(0)
      start(d)
    },
    [start]
  )
  // Materi yang sedang dimainkan baru saja dihapus.
  useEffect(() => {
    const own = deckSources(deck)
    if (own.length && sources.length && !own.some((n) => sources.some((s) => s.name === n))) choose('all')
  }, [sources]) // eslint-disable-line react-hooks/exhaustive-deps

  const it = items?.[i]
  const cur = it ? ans[it.key] : undefined
  const first = (x: FeedItem) => !x.key.endsWith('+')

  const answer = useCallback(
    (right: boolean, picked: number | null = null) => {
      if (!it || !items || ans[it.key]) return
      const c = right ? combo + 1 : 0
      setCombo(c)
      setBest((b) => Math.max(b, c))
      setAns((a) => ({ ...a, [it.key]: { right, picked, xp: 0 } }))
      sfx(right ? 'benar' : 'salah', c)
      void call<{ xp: number }>('feed:answer', it.cardId, right ? 2 : 0)
        .then((r) => {
          setXp((x) => x + r.xp)
          setAns((a) => ({ ...a, [it.key]: { ...a[it.key], xp: r.xp } }))
        })
        .catch(() => undefined)
      // Yang salah muncul sekali lagi di akhir ronde, sebagai kartu ingatan.
      if (!right && first(it)) setItems((l) => l && [...l, { ...it, key: it.key + '+', kind: 'ingat', options: [] }])
    },
    [it, items, ans, combo]
  )

  /** Kartu buatan otomatis yang kurang pas dibuang saat itu juga; rondenya berlanjut. */
  const discard = useCallback(async () => {
    if (!it || !items) return
    await call('study:card-del', Number(it.cardId.slice(1))).catch(() => undefined)
    reload()
    const left = items.filter((x) => x.cardId !== it.cardId)
    if (!left.some((x) => x.kind !== 'tips')) return start()
    setItems(left)
    setI((n) => Math.min(n, left.length - 1))
  }, [it, items, reload, start])

  const finish = useCallback(async () => {
    const own = (items ?? []).filter((x) => x.kind !== 'tips' && first(x))
    const right = own.filter((x) => ans[x.key]?.right).length
    streakRounds = Date.now() - lastRound < 15 * 60_000 ? streakRounds + 1 : 1
    lastRound = Date.now()
    const r = await call<{ xp: number }>('feed:finish', { right, total: own.length, combo: best }).catch(() => ({ xp: 0 }))
    setEnd(r)
    sfx('hadiah')
    if (own.length && right / own.length >= 0.8) confetti()
    studyChanged()
  }, [items, ans, best])

  const next = useCallback(() => {
    if (!items || !it || end || (it.kind !== 'tips' && !ans[it.key])) return
    if (i + 1 < items.length) setI(i + 1)
    else void finish()
  }, [items, it, end, ans, i, finish])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey || (e.target as HTMLElement).closest('[role=dialog]')) return
      const typing = (e.target as HTMLElement).tagName === 'INPUT'
      if (e.key === 'ArrowDown' || (!typing && (e.key === ' ' || e.key === 'Enter') && !(e.target as HTMLElement).closest('button'))) {
        e.preventDefault()
        if (end) start()
        else next()
        return
      }
      if (typing || !it || ans[it.key] || !/^[1-4]$/.test(e.key)) return
      const n = Number(e.key) - 1
      if (it.kind === 'pilih' && n < it.options.length) answer(n === it.correct, n)
      else if (it.kind === 'benarsalah' && n < 2) answer((n === 0 ? 1 : 0) === it.correct, n === 0 ? 1 : 0)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [it, ans, answer, next, end, start])

  const decks = useMemo(() => ['all', ...(Object.keys(DECK_LABEL) as Deck[])] as Array<'all' | Deck>, [])
  if (err) return <ErrorState error={err} onRetry={() => start()} />
  if (!items) return <LoadingState label={t('Mengocok kartu…')} />

  return (
    <div
      className="flex h-full flex-col items-center gap-4 overflow-hidden p-6"
      onWheel={(e) => {
        // Kartu panjang tetap bisa digulir; kartu baru muncul hanya setelah ujungnya.
        const box = (e.target as HTMLElement).closest('[data-scroll]') as HTMLElement | null
        if (box && e.deltaY > 0 && box.scrollTop + box.clientHeight < box.scrollHeight - 2) return
        if (e.deltaY < 30 || Date.now() - wheelAt.current < 550) return
        wheelAt.current = Date.now()
        next()
      }}
      onTouchStart={(e) => (touch.current = e.touches[0].clientY)}
      onTouchEnd={(e) => {
        if (touch.current != null && touch.current - e.changedTouches[0].clientY > 60) next()
        touch.current = null
      }}
      data-testid="kilat"
    >
      <header className="flex w-full max-w-xl shrink-0 flex-col gap-3">
        <div className="flex items-center gap-3">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <Zap className="size-5 text-amber-400" /> {t('Blitz')}
          </h1>
          <label className="relative ml-1 min-w-0 text-sm text-muted">
            <select
              className="h-8 w-full cursor-pointer appearance-none truncate rounded-lg bg-surface-2 pr-8 pl-3 text-fg outline-none"
              value={deck}
              aria-label={t('Dek')}
              onChange={(e) => choose(e.target.value)}
            >
              {decks.map((d) => (
                <option key={d} value={d}>
                  {d === 'all' ? t('Semua kartu') : DECK_LABEL[d]}
                </option>
              ))}
              {deckSources(deck).length > 1 && <option value={deck}>{t('{n} materi terpilih', { n: deckSources(deck).length })}</option>}
              {sources.length > 0 && (
                <optgroup label={t('Materi sendiri')}>
                  {sources.map((s) => (
                    <option key={s.name} value={sourceDeck(s.name)}>
                      {s.name}
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
            <ChevronDown className="pointer-events-none absolute top-2 right-2 size-4" />
          </label>
          <AddMaterial compact start={t('Main Blitz')} sources={sources} onStart={choose} onChanged={reload} />
          <span className="ml-auto flex shrink-0 items-center gap-4 text-sm font-semibold max-sm:gap-2">
            <span key={combo} className={cx('angka flex items-center gap-1', combo > 1 ? 'denyut text-orange-400 light:text-orange-700' : 'text-muted')} title={t('Benar berturut-turut')} data-testid="combo">
              <Flame className="size-4" /> {combo}
            </span>
            <span className="angka text-muted">{t('{n} XP', { n: xp })}</span>
          </span>
        </div>
        {items.length > 0 && !end && (
          <div className="flex gap-1" role="progressbar" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={i} aria-label={t('Kartu {a} dari {b}', { a: i + 1, b: items.length })}>
            {items.map((x, n) => (
              <span key={x.key} className={cx('h-1 flex-1 rounded-full transition-colors', n === i ? 'bg-fg' : ans[x.key] ? (ans[x.key].right ? 'bg-emerald-500' : 'bg-red-500') : n < i ? 'bg-muted' : 'bg-surface-2')} />
            ))}
          </div>
        )}
      </header>

      <div className="flex min-h-0 w-full max-w-xl flex-1 flex-col">
        {items.length === 0 ? (
          <EmptyState icon={<Zap className="size-6" />} title={t('Belum ada kartu')} body={t('Klik "Materi sendiri" buat nulis kartu atau mengambilnya dari PDF, Word, Excel, atau PowerPoint.')} />
        ) : end ? (
          <Summary items={items.filter((x) => x.kind !== 'tips' && first(x))} ans={ans} best={best} xp={xp + end.xp} onAgain={() => start()} onNavigate={onNavigate} />
        ) : (
          it && <CardView key={it.key} it={it} a={cur} onAnswer={answer} onNext={next} onDiscard={it.deck === 'milik' ? discard : undefined} last={i === items.length - 1} />
        )}
      </div>
    </div>
  )
}

const KIND_LABEL: Record<FeedItem['kind'], string> = { pilih: t('Pilih jawabannya'), benarsalah: t('Benar atau salah?'), ingat: t('Ingat dulu, baru buka'), ketik: t('Ketik jawabannya'), tips: t('Strategi singkat') }

function CardView({ it, a, onAnswer, onNext, onDiscard, last }: { it: FeedItem; a: Answer | undefined; onAnswer: (right: boolean, picked?: number | null) => void; onNext: () => void; onDiscard?: () => void; last: boolean }) {
  const [sure, setSure] = useState(false)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const shown = !!a || open
  const rule = it.deck === 'aturan'
  useEffect(() => {
    if (it.kind !== 'ingat') return
    const h = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Enter') && !open && !(e.target as HTMLElement).closest('button, input')) {
        e.preventDefault()
        setOpen(true)
      } else if (open && !a && (e.key === '1' || e.key === '2')) onAnswer(e.key === '2')
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [it.kind, open, a, onAnswer])

  return (
    <article className={cx('naik kartu sorot relative flex min-h-0 flex-1 flex-col overflow-hidden', a && !a.right && 'goyang')} data-kind={it.kind} data-correct={it.correct}>
      {a && a.xp > 0 && <span className="melayang absolute top-16 right-8 z-10 text-lg font-bold text-accent-text">+{a.xp} XP</span>}
      <div className="flex items-center justify-between gap-3 px-6 pt-5 text-xs text-muted">
        <span className="flex min-w-0 items-center gap-2">
          {it.kind === 'tips' ? <Lightbulb className="size-4 text-warn" /> : <Badge tone={DECK_TONE[it.deck as Deck]}>{DECK_LABEL[it.deck as Deck] ?? it.deck}</Badge>}
          {it.topic !== DECK_LABEL[it.deck as Deck] && <span className="truncate">{it.topic}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-1">
          {KIND_LABEL[it.kind]}
          {onDiscard && (
            <Button size="sm" variant={sure ? 'danger' : 'ghost'} className="-my-2 -mr-2 px-2" data-testid="kilat-buang" aria-label={t('Buang kartu ini')} title={t('Buang kartu ini')} onBlur={() => setSure(false)} onClick={() => (sure ? onDiscard() : setSure(true))}>
              <Trash2 className="size-3.5" /> {sure && t('Buang?')}
            </Button>
          )}
        </span>
      </div>

      <div data-scroll className="flex min-h-0 flex-1 flex-col justify-center overflow-y-auto px-8 py-4">
        <div className="my-auto text-center">
          <p className={cx('font-semibold text-balance whitespace-pre-line', it.prompt.length > 90 ? 'text-xl leading-8' : 'text-[28px] leading-10', rule && 'line-through decoration-danger/60')}>{it.prompt}</p>
          {it.hint && !shown && (it.kind === 'ingat' || it.kind === 'ketik') && <p className="mt-2 text-sm text-muted">{it.hint}</p>}
          {it.kind === 'benarsalah' && <p className="mt-6 rounded-2xl bg-surface-2 px-5 py-4 text-lg">{it.options[0]}</p>}
          {it.kind === 'tips' && (
            <div className="mt-5 text-left">
              {it.hint && <p className="rounded-xl bg-accent-soft px-4 py-3 text-sm font-medium text-accent-text">{it.hint}</p>}
              <ul className="mt-4 flex flex-col gap-2 text-sm leading-6">
                {it.points?.map((p) => (
                  <li key={p} className="flex gap-3">
                    <Check className="mt-1 size-4 shrink-0 text-ok" />
                    {p}
                  </li>
                ))}
              </ul>
              {it.answer && (
                <p className="mt-4 text-sm text-muted">
                  <span className="font-medium text-warn">{t('Jebakan:')}</span> {it.answer}
                </p>
              )}
            </div>
          )}
          {shown && it.kind !== 'pilih' && it.kind !== 'tips' && (
            <div className="muncul mt-5" aria-live="polite">
              <p className="text-xl font-semibold whitespace-pre-line text-accent-text">{it.answer}</p>
            </div>
          )}
          {shown && it.ex && <p className="muncul mt-3 text-sm text-muted italic">{it.ex}</p>}
        </div>
      </div>

      <div className="flex shrink-0 flex-col gap-2 p-5 pt-2">
        {it.kind === 'pilih' &&
          it.options.map((o, n) => {
            const ok = n === it.correct
            const mine = a?.picked === n
            return (
              <button
                key={n}
                disabled={!!a}
                onClick={() => onAnswer(ok, n)}
                data-testid={`opt-${n}`}
                className={cx(
                  'flex min-h-12 items-center gap-3 rounded-2xl border px-4 py-2.5 text-left text-sm font-medium transition-colors',
                  !a && 'border-line bg-surface-2/60 hover:border-accent hover:bg-accent-soft',
                  a && ok && 'border-emerald-500 bg-ok-soft text-ok',
                  a && mine && !ok && 'border-red-500 bg-danger-soft text-danger',
                  a && !ok && !mine && 'border-line text-muted'
                )}
              >
                <Kbd>{n + 1}</Kbd>
                <span className="flex-1">{o}</span>
                {a && ok && <Check className="size-4 shrink-0" aria-label={t('Benar')} />}
                {a && mine && !ok && <X className="size-4 shrink-0" aria-label={t('Salah')} />}
              </button>
            )
          })}
        {it.kind === 'benarsalah' && !a && (
          <div className="grid grid-cols-2 gap-3">
            <Button size="lg" onClick={() => onAnswer(it.correct === 1, 1)} data-testid="opt-0">
              <Check className="size-4 text-ok" /> {t('Benar')}
            </Button>
            <Button size="lg" onClick={() => onAnswer(it.correct === 0, 0)} data-testid="opt-1">
              <X className="size-4 text-danger" /> {t('Salah')}
            </Button>
          </div>
        )}
        {it.kind === 'ingat' &&
          !a &&
          (open ? (
            <div className="grid grid-cols-2 gap-3">
              <Button size="lg" onClick={() => onAnswer(false)} data-testid="opt-0">
                {t('Belum ingat')}
              </Button>
              <Button size="lg" variant="primary" onClick={() => onAnswer(true)} data-testid="opt-1">
                {t('Ingat')}
              </Button>
            </div>
          ) : (
            <Button size="lg" variant="primary" onClick={() => setOpen(true)} data-testid="buka">
              {t('Lihat jawaban')}
            </Button>
          ))}
        {it.kind === 'ketik' && !a && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault()
              if (text.trim()) onAnswer(typedOk(text, it.answer))
            }}
          >
            <input autoFocus className={inputCls + ' h-12 flex-1'} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Tulis di sini')} aria-label={t('Ketik jawabannya')} spellCheck={false} />
            <Button size="lg" variant="primary" type="submit" disabled={!text.trim()}>
              {t('Cek')}
            </Button>
            <Button size="lg" variant="ghost" type="button" onClick={() => onAnswer(false)}>
              {t('Lupa')}
            </Button>
          </form>
        )}
        {(a || it.kind === 'tips') && (
          <div className="flex items-center gap-3">
            {a && it.kind !== 'pilih' && (
              <span className={cx('flex items-center gap-2 text-sm font-semibold', a.right ? 'text-ok' : 'text-danger')} role="status">
                {a.right ? <Check className="size-4" /> : <X className="size-4" />}
                {a.right ? t('Benar!') : t('Belum tepat. Kartunya nanti muncul lagi.')}
              </span>
            )}
            <Button size="lg" variant="primary" className="ml-auto" onClick={onNext} autoFocus data-testid="kilat-next">
              {last ? t('Lihat hasil') : t('Lanjut')} <ArrowDown className="size-4" />
            </Button>
          </div>
        )}
      </div>
    </article>
  )
}

function Summary({ items, ans, best, xp, onAgain, onNavigate }: { items: FeedItem[]; ans: Record<string, Answer>; best: number; xp: number; onAgain: () => void; onNavigate: (r: Route) => void }) {
  const right = items.filter((x) => ans[x.key]?.right).length
  const wrong = items.filter((x) => ans[x.key] && !ans[x.key].right)
  const rest = streakRounds >= REST_AFTER_ROUNDS
  const v = items.length ? right / items.length : 0
  return (
    <div className="naik kartu flex min-h-0 flex-1 flex-col overflow-hidden" data-testid="kilat-end">
      <div data-scroll className="min-h-0 flex-1 overflow-y-auto px-8 pt-8 pb-4">
        <div className="flex flex-col items-center gap-3 text-center">
          <Ring value={v} size={132} width={11} label={t('{a} dari {b} benar', { a: right, b: items.length })}>
            <span className="angka text-3xl font-semibold">
              {right}/{items.length}
            </span>
          </Ring>
          <p className="text-xl font-semibold">{v === 1 ? t('Sempurna!') : v >= 0.8 ? t('Mantap!') : v >= 0.5 ? t('Bagus, dikit lagi') : t('Yang salah hari ini, besok jadi ingat')}</p>
          <p className="angka flex gap-4 text-sm text-muted">
            <span>{t('+{n} XP', { n: xp })}</span>
            <span>{t('Paling panjang {n}', { n: best })}</span>
          </p>
        </div>
        {wrong.length > 0 && (
          <div className="mt-6">
            <h2 className="mb-2 text-xs font-semibold text-muted">{t('Perlu diulang')}</h2>
            <ul className="flex flex-col gap-2">
              {wrong.map((x) => (
                <li key={x.key} className="rounded-xl bg-surface-2/60 px-4 py-2.5 text-sm">
                  <span className="font-medium">{x.prompt}</span>
                  <span className="block text-muted">{x.answer}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
      <div className="flex shrink-0 flex-col gap-3 border-t border-line p-5">
        {rest && (
          <p className="flex items-start gap-3 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
            <Coffee className="mt-0.5 size-4 shrink-0" />
            {t('Sudah {n} ronde berturut-turut. Istirahat 5 menit dulu, ingatanmu malah lebih nempel daripada main satu ronde lagi.', { n: streakRounds })}
          </p>
        )}
        <div className="flex gap-3">
          <Button size="lg" variant={rest ? 'primary' : 'secondary'} className="flex-1" onClick={() => onNavigate('dashboard')}>
            {t('Cukup dulu')}
          </Button>
          <Button size="lg" variant={rest ? 'secondary' : 'primary'} className="flex-1" onClick={onAgain} data-testid="kilat-again">
            <RotateCcw className="size-4" /> {t('Main lagi')}
          </Button>
        </div>
      </div>
    </div>
  )
}
