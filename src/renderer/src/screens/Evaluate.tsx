import { num, t } from '../../../shared/i18n'
import { ClipboardCheck, Download, FolderOpen, Pencil, Plus, Search, Shuffle, Trash2, TrendingUp } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import type { StudySummary } from '../../../shared/ipc'
import { cap, categoriesFor, cleanNumber, maxFor, on, OVERALL_MAX, PROFILE, SCORE_DIGITS, scoreOptions, subjectColor, subjectLabel, subjectOf, targetFor } from '../../../shared/profile'
import { addDays, latestBands, MISTAKE_SKILLS, mistakePatterns, rawToBand, SCORE_SKILLS, type Mistake, type MistakeInput, type MistakeSkill, type ScoreEntry, type ScoreSkill } from '../../../shared/study'
import { Badge, Button, Card, cx, EmptyState, ErrorState, Field, inputCls, LoadingState, More, Segmented, useRows } from '../components/ui'
import { call } from '../lib/api'
import { dayLabel } from '../lib/format'

const T = PROFILE.terms
const PH = PROFILE.text.placeholders
const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

type Tab = 'errors' | 'scores'
const TABS: Array<{ value: Tab; label: string }> = [
  ...(on('errorLog') ? [{ value: 'errors' as const, label: t('Error Log') }] : []),
  ...(on('scores') ? [{ value: 'scores' as const, label: PROFILE.text.scoreTab }] : [])
]
const INTRO = [on('errorLog') && t('Tiap kesalahan jadi satu aturan baru.'), on('scores') && t('Catat skor latihanmu buat lihat jaraknya ke target {score}.', { score: T.score })].filter(Boolean).join(' ')

export function Evaluate() {
  const [tab, setTab] = useState<Tab>(TABS[0]?.value ?? 'errors')
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-title font-semibold">{t('Evaluasi')}</h1>
            <p className="text-sm text-muted">{INTRO}</p>
          </div>
          {TABS.length > 1 && <Segmented<Tab> label={t('Bagian')} value={tab} onChange={setTab} options={TABS} />}
        </div>
        {tab === 'errors' ? <ErrorLog /> : <Scores />}
      </div>
    </div>
  )
}

// =============================================================== Error Log

const EMPTY = (): MistakeInput => ({ day: today(), skill: PROFILE.defaults.mistakeSubject, category: categoriesFor(PROFILE.defaults.mistakeSubject)[0], source: '', mine: '', right: '', why: '', rule: '' })

function ErrorLog() {
  const [list, setList] = useState<Mistake[] | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [form, setForm] = useState<MistakeInput>(EMPTY)
  const [editId, setEditId] = useState<number | null>(null)
  const [formErr, setFormErr] = useState<string | null>(null)
  const [fSkill, setFSkill] = useState<'' | MistakeSkill>('')
  const [q, setQ] = useState('')
  const [exported, setExported] = useState<string | null>(null)
  const [ruleIdx, setRuleIdx] = useState(0)

  const load = useCallback(() => {
    call<Mistake[]>('study:mistakes').then(setList).catch((e) => setErr(e.message))
  }, [])
  useEffect(load, [load])

  const set = <K extends keyof MistakeInput>(k: K, v: MistakeInput[K]) => setForm((f) => ({ ...f, [k]: v }))
  const shown = useMemo(() => (list ?? []).filter((m) => (!fSkill || m.skill === fSkill) && (!q || JSON.stringify(m).toLowerCase().includes(q.toLowerCase()))), [list, fSkill, q])
  const [rows, more] = useRows(`${fSkill}|${q}`)
  const patterns = useMemo(() => mistakePatterns(list ?? [], addDays(today(), -29)).slice(0, 8), [list])
  const rules = useMemo(() => (list ?? []).filter((m) => m.rule), [list])
  const rule = rules.length ? rules[ruleIdx % rules.length] : null

  if (err) return <ErrorState error={err} onRetry={load} />
  if (!list) return <LoadingState label={t('Memuat Error Log…')} />

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setFormErr(null)
    try {
      if (editId != null) await call('study:mistake-update', editId, form)
      else await call('study:mistake-add', form)
      setForm((f) => ({ ...EMPTY(), skill: f.skill, category: f.category, source: f.source, day: f.day }))
      setEditId(null)
      load()
    } catch (x) {
      setFormErr((x as Error).message)
    }
  }
  const maxP = patterns[0]?.count ?? 1

  return (
    <div className="grid gap-6 @4xl:grid-cols-3">
      <div className="flex flex-col gap-6 @4xl:col-span-2">
        <Card title={editId != null ? t('Ubah catatan kesalahan') : t('Catat kesalahan baru')}>
          <form className="flex flex-col gap-4" onSubmit={submit} data-testid="mistake-form">
            <div className="grid gap-3 @3xl:grid-cols-2 @6xl:grid-cols-[minmax(0,1fr)_minmax(0,1.75fr)_minmax(0,1.15fr)_9.5rem]">
              <Field label={cap(T.subject)}>
                <select
                  className={inputCls}
                  value={form.skill}
                  onChange={(e) => {
                    const s = e.target.value as MistakeSkill
                    setForm((f) => ({ ...f, skill: s, category: categoriesFor(s)[0] }))
                  }}
                >
                  {MISTAKE_SKILLS.map((s) => (
                    <option key={s} value={s}>
                      {subjectLabel(s)}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={t('Kategori')}>
                <select className={inputCls} value={form.category} onChange={(e) => set('category', e.target.value)}>
                  {[...new Set([...categoriesFor(form.skill), form.category])].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </Field>
              <Field label={t('Sumber')}>
                <input className={inputCls} value={form.source} onChange={(e) => set('source', e.target.value)} placeholder={PH.errorSource} />
              </Field>
              <Field label={t('Tanggal')}>
                <input type="date" className={inputCls} value={form.day} onChange={(e) => set('day', e.target.value)} />
              </Field>
            </div>
            <div className="grid gap-3 @xl:grid-cols-2">
              <Field label={t('Jawaban / tulisanku')}>
                <input className={inputCls} value={form.mine} onChange={(e) => set('mine', e.target.value)} placeholder={PH.errorMine} data-testid="m-mine" />
              </Field>
              <Field label={t('Yang benar')}>
                <input className={inputCls} value={form.right} onChange={(e) => set('right', e.target.value)} placeholder={PH.errorRight} />
              </Field>
              <Field label={t('Kenapa salah?')}>
                <input className={inputCls} value={form.why} onChange={(e) => set('why', e.target.value)} placeholder={PH.errorWhy} />
              </Field>
              <Field label={on('review') ? t('Aturan baru (jadi kartu Review)') : t('Aturan baru')}>
                <input className={inputCls} value={form.rule} onChange={(e) => set('rule', e.target.value)} placeholder={PH.errorRule} data-testid="m-rule" />
              </Field>
            </div>
            {formErr && <p className="text-xs text-danger">{formErr}</p>}
            <div className="flex items-center gap-3">
              <Button type="submit" variant="primary">
                <Plus className="size-4" /> {editId != null ? t('Simpan perubahan') : t('Simpan catatan')}
              </Button>
              {editId != null && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    setEditId(null)
                    setForm(EMPTY())
                  }}
                >{t('Batal')}</Button>
              )}
              {on('review') && <span className="text-xs text-muted">{t('Aturan yang kamu tulis nanti muncul di Review, makin lama makin jarang.')}</span>}
            </div>
          </form>
        </Card>

        <Card
          title={t('Semua catatan · {length}', { length: list.length })}
          action={
            <div className="flex flex-wrap items-center gap-2">
              <select className={inputCls + ' h-8! w-36! text-xs'} value={fSkill} onChange={(e) => setFSkill(e.target.value as '' | MistakeSkill)} aria-label={t('Filter {subject}', { subject: T.subject })}>
                <option value="">{t('Semua {subject}', { subject: T.subject })}</option>
                {MISTAKE_SKILLS.map((s) => (
                  <option key={s} value={s}>
                    {subjectLabel(s)}
                  </option>
                ))}
              </select>
              <div className="relative">
                <Search className="pointer-events-none absolute top-2 left-2.5 size-3.5 text-muted" />
                <input className={inputCls + ' h-8! w-44! pl-8 text-xs'} placeholder={t('Cari…')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('Cari catatan')} />
              </div>
              <Button
                size="sm"
                disabled={!list.length}
                onClick={async () => {
                  setExported(await call<string>('study:mistakes-export'))
                }}
              >
                <Download className="size-4" /> CSV
              </Button>
            </div>
          }
        >
          {exported && (
            <div className="mb-3 flex items-center gap-3 rounded-xl bg-ok-soft px-3 py-2 text-xs text-ok">{t('Tersimpan di {exported}', { exported })}<Button size="sm" variant="ghost" onClick={() => call('downloads:folder')}>
                <FolderOpen className="size-3.5" />{' '}{t('Buka folder')}</Button>
            </div>
          )}
          {shown.length === 0 ? (
            <EmptyState icon={<ClipboardCheck className="size-6" />} title={list.length ? t('Nggak ada yang cocok') : t('Belum ada catatan')} body={t('Habis latihan, catat yang salah di sini.')} />
          ) : (
            <div className="max-h-[60vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-surface text-left text-xs text-muted">
                  <tr>
                    <th className="py-2 pr-3 font-medium">{t('Tgl')}</th>
                    <th className="py-2 pr-3 font-medium">{t('{subject} · kategori', { subject: cap(T.subject) })}</th>
                    <th className="py-2 pr-3 font-medium">{t('Jawabanku → yang benar')}</th>
                    <th className="py-2 pr-3 font-medium">{t('Aturan')}</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {shown.slice(0, rows).map((m) => (
                    <tr key={m.id} className="border-t border-line align-top">
                      <td className="py-2 pr-3 text-xs text-muted tabular">{m.day.slice(8)}/{m.day.slice(5, 7)}</td>
                      <td className="py-2 pr-3">
                        <span className="flex items-center gap-1.5">
                          <span className="size-2 shrink-0 rounded-full" style={{ background: subjectColor(m.skill) }} />
                          {subjectLabel(m.skill)}
                        </span>
                        <span className="text-xs text-muted">
                          {m.category}
                          {m.source && ` · ${m.source}`}
                        </span>
                      </td>
                      <td className="py-2 pr-3">
                        {m.mine && <s className="text-danger">{m.mine}</s>}
                        {m.right && (
                          <>
                            {' → '}
                            <b className="text-ok">{m.right}</b>
                          </>
                        )}
                        {m.why && <p className="text-xs text-muted">{m.why}</p>}
                      </td>
                      <td className="py-2 pr-3">{m.rule || <span className="text-muted">—</span>}</td>
                      <td className="py-2 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="ghost"
                          aria-label={t('Ubah')}
                          onClick={() => {
                            setEditId(m.id)
                            setForm({ day: m.day, skill: m.skill, category: m.category, source: m.source, mine: m.mine, right: m.right, why: m.why, rule: m.rule })
                          }}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button size="sm" variant="ghost" aria-label={t('Hapus')} onClick={() => call('study:mistake-del', m.id).then(load)}>
                          <Trash2 className="size-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <More total={shown.length} rows={rows} onMore={more} />
            </div>
          )}
        </Card>
      </div>

      <div className="flex flex-col gap-6">
        <Card title={t('Pola kesalahan · 30 hari')}>
          {patterns.length ? (
            <>
              <ul className="space-y-2.5">
                {patterns.map((p, i) => (
                  <li key={p.key}>
                    <div className="flex justify-between text-xs">
                      <span className={cx('truncate', i < 3 && 'font-semibold')}>{p.key}</span>
                      <span className="text-muted tabular">{p.count}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded bg-surface-2">
                      <div className="h-full rounded" style={{ width: `${(p.count / maxP) * 100}%`, background: subjectColor(p.skill) }} />
                    </div>
                  </li>
                ))}
              </ul>
              <p className="mt-3 text-xs text-muted">{t('3 teratas = fokus minggu ini.')}</p>
            </>
          ) : (
            <p className="text-sm text-muted">{t('Statistiknya muncul setelah ada catatan.')}</p>
          )}
        </Card>
        <Card
          title={t('Kartu aturan')}
          action={
            <Button size="sm" variant="ghost" disabled={rules.length < 2} onClick={() => setRuleIdx((n) => n + 1 + Math.floor(Math.random() * Math.max(1, rules.length - 1)))}>
              <Shuffle className="size-4" />{' '}{t('Acak')}</Button>
          }
        >
          {rule ? (
            <div className="space-y-2">
              <Badge>
                {subjectLabel(rule.skill)} · {rule.category}
              </Badge>
              <p className="text-base font-semibold">{rule.rule}</p>
              {rule.mine && (
                <p className="text-sm">
                  <s className="text-danger">{rule.mine}</s>
                  {rule.right && <b className="text-ok"> → {rule.right}</b>}
                </p>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted">{t('Aturan yang kamu tulis nanti muncul di sini')}{on('review') && t(' dan di Review')}.</p>
          )}
        </Card>
      </div>
    </div>
  )
}

// =============================================================== Skor

const START = PROFILE.defaults.scoreSubject
const startBand = (id: string) => String(cleanNumber(Math.max(PROFILE.score.min, targetFor(id, PROFILE.score.target) - PROFILE.score.step)))
const STAT_COLS: Record<number, string> = { 1: '@2xl:grid-cols-2', 2: '@2xl:grid-cols-3', 3: '@2xl:grid-cols-4', 5: '@2xl:grid-cols-6', 6: '@2xl:grid-cols-4', 7: '@2xl:grid-cols-4' }

function Scores() {
  const [list, setList] = useState<ScoreEntry[] | null>(null)
  const [rows, more] = useRows('skor')
  const [sum, setSum] = useState<StudySummary | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const [skill, setSkill] = useState<ScoreSkill>(START)
  const [band, setBand] = useState(startBand(START))
  const [raw, setRaw] = useState('')
  const [day, setDay] = useState(today())
  const [source, setSource] = useState('')
  const [formErr, setFormErr] = useState<string | null>(null)

  const load = useCallback(() => {
    call<ScoreEntry[]>('study:scores').then(setList).catch((e) => setErr(e.message))
    call<StudySummary>('study:summary').then(setSum).catch(() => undefined)
  }, [])
  useEffect(load, [load])

  /** Pindah subjek: nilai yang diisi dijaga tetap di dalam skala subjek itu. */
  const pickSkill = (id: ScoreSkill) => {
    setSkill(id)
    setRaw('')
    if (Number(band) > maxFor(id) || maxFor(id) !== maxFor(skill)) setBand(startBand(id))
  }

  if (err) return <ErrorState error={err} onRetry={load} />
  if (!list) return <LoadingState label={t('Memuat skor…')} />

  const lb = latestBands(list)
  const target = sum?.targetBand ?? PROFILE.score.target
  const rawDef = subjectOf(skill).raw
  const options = scoreOptions(PROFILE.score.min, maxFor(skill))

  return (
    <div className="grid gap-6 @4xl:grid-cols-3">
      <div className="flex flex-col gap-6 @4xl:col-span-2">
        <div className={cx('grid grid-cols-2 gap-4', STAT_COLS[SCORE_SKILLS.length] ?? '@2xl:grid-cols-5')}>
          {SCORE_SKILLS.map((s) => {
            const b = lb.bySkill[s]?.band
            const goal = targetFor(s, target)
            return (
              <div key={s} className="rounded-2xl border border-line bg-surface p-4">
                <p className="flex items-center gap-1.5 text-xs text-muted">
                  <span className="size-2 shrink-0 rounded-full" style={{ background: subjectColor(s) }} /> {subjectLabel(s)}
                </p>
                <p className="mt-1 text-2xl font-semibold tabular">{b ?? '–'}</p>
                <p className={cx('text-xs', b == null ? 'text-muted' : b >= goal ? 'text-ok' : 'text-warn')}>{b == null ? t('belum ada') : b >= goal ? t('mencapai target') : t('kurang {n}', { n: num(cleanNumber(goal - b)) })}</p>
              </div>
            )
          })}
          <div className="rounded-2xl border border-accent/40 bg-accent-soft p-4">
            <p className="text-xs text-accent-text">{t('Perkiraan {overall}', { overall: T.overall })}</p>
            <p className="mt-1 text-2xl font-semibold tabular">{lb.overall ?? '–'}</p>
            <p className="text-xs text-muted">{t('target {target}', { target })}</p>
          </div>
        </div>

        <Card
          title={
            <span className="flex items-center gap-2">
              <TrendingUp className="size-4" />{' '}{t('Perkembangan')}</span>
          }
        >
          {list.length ? <BandChart scores={list} target={target} /> : <EmptyState title={t('Belum ada skor')} body={PH.scoreEmpty} />}
        </Card>

        {list.length > 0 && (
          <Card title={t('Riwayat skor · {length}', { length: list.length })}>
            <table className="w-full text-sm">
              <tbody>
                {[...list].reverse().slice(0, rows).map((s) => (
                  <tr key={s.id} className="border-t border-line first:border-0">
                    <td className="py-2 pr-3 text-xs whitespace-nowrap text-muted tabular">{dayLabel(s.day)}</td>
                    <td className="py-2 pr-3">{subjectLabel(s.skill)}</td>
                    <td className="py-2 pr-3 font-semibold tabular">{s.band}</td>
                    <td className="py-2 pr-3 text-muted">{s.source}</td>
                    <td className="py-2 text-right">
                      <Button size="sm" variant="ghost" aria-label={t('Hapus skor')} onClick={() => call('study:score-del', s.id).then(load)}>
                        <Trash2 className="size-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <More total={list.length} rows={rows} onMore={more} />
          </Card>
        )}
      </div>

      <Card title={t('Catat skor latihan')}>
        <form
          className="flex flex-col gap-3"
          onSubmit={async (e) => {
            e.preventDefault()
            setFormErr(null)
            try {
              await call('study:score-add', { skill, band: Number(band), day, source, note: raw && rawDef ? `${raw}/${rawDef.total}` : '' })
              setSource('')
              setRaw('')
              load()
            } catch (x) {
              setFormErr((x as Error).message)
            }
          }}
        >
          <Field label={cap(T.subject)}>
            <select className={inputCls} value={skill} onChange={(e) => pickSkill(e.target.value)}>
              {SCORE_SKILLS.map((s) => (
                <option key={s} value={s}>
                  {subjectLabel(s)}
                </option>
              ))}
            </select>
          </Field>
          {rawDef && (
            <Field label={t('Jawaban benar (dari {total}, opsional)', { total: rawDef.total })} hint={PH.scoreRawHint}>
              <input
                type="number"
                min={0}
                max={rawDef.total}
                className={inputCls}
                value={raw}
                onChange={(e) => {
                  setRaw(e.target.value)
                  const n = Number(e.target.value)
                  if (e.target.value !== '' && n >= 0 && n <= rawDef.total) setBand(String(rawToBand(skill, n)))
                }}
                placeholder={String(Math.round(rawDef.total * 0.75))}
              />
            </Field>
          )}
          <Field label={cap(T.score)}>
            {options ? (
              <select className={inputCls} value={band} onChange={(e) => setBand(e.target.value)} data-testid="score-band">
                {[...options].reverse().map((b) => (
                  <option key={b} value={String(b)}>
                    {b.toFixed(SCORE_DIGITS)}
                  </option>
                ))}
              </select>
            ) : (
              <input type="number" className={inputCls} value={band} onChange={(e) => setBand(e.target.value)} min={PROFILE.score.min} max={maxFor(skill)} step={PROFILE.score.step} required data-testid="score-band" />
            )}
          </Field>
          <Field label={t('Tanggal')}>
            <input type="date" className={inputCls} value={day} onChange={(e) => setDay(e.target.value)} />
          </Field>
          <Field label={t('Sumber')}>
            <input className={inputCls} value={source} onChange={(e) => setSource(e.target.value)} placeholder={PH.scoreSource} />
          </Field>
          {formErr && <p className="text-xs text-danger">{formErr}</p>}
          <Button type="submit" variant="primary">
            <Plus className="size-4" />{' '}{t('Simpan skor')}</Button>
        </form>
      </Card>
    </div>
  )
}

/** Jarak garis bantu yang enak dibaca (1, 2, 5, 10, …), sekitar 10 langkah untuk seluruh skala. */
function niceStep(range: number): number {
  const raw = range / 10
  const p = 10 ** Math.floor(Math.log10(raw))
  return cleanNumber([1, 2, 5, 10].map((k) => k * p).find((x) => x >= raw - 1e-9) ?? 10 * p)
}

/** Skala per subjek berbeda (mis. TWK 150, TIU 175) → digambar sebagai persen supaya bisa dibandingkan. */
const PERCENT = new Set(SCORE_SKILLS.map((s) => maxFor(s))).size > 1

/** Grafik garis nilai per subjek terhadap waktu, dengan garis target. SVG sederhana tanpa pustaka grafik. */
function BandChart({ scores, target }: { scores: ScoreEntry[]; target: number }) {
  const days = [...new Set(scores.map((s) => s.day))].sort()
  const W = 640
  const H = 220
  const val = (s: ScoreEntry) => (PERCENT ? (s.band / maxFor(s.skill)) * 100 : s.band)
  const goal = PERCENT ? (target / OVERALL_MAX) * 100 : targetFor(SCORE_SKILLS[0], target)
  const bottom = PERCENT ? 0 : PROFILE.score.min
  const maxB = PERCENT ? 100 : maxFor(SCORE_SKILLS[0])
  const range = maxB - bottom
  const minB = Math.max(bottom, Math.min(goal - range / 6, ...scores.map(val)) - range / 18)
  const tick = niceStep(range)
  // Ruang untuk label sumbu: "9" muat di 32, "1000" dan "100%" butuh lebih
  const pad = { l: Math.max(32, 12 + 7 * `${cleanNumber(Math.floor(maxB / tick) * tick)}${PERCENT ? '%' : ''}`.length), r: 12, t: 12, b: 28 }
  const x = (d: string) => pad.l + (days.length === 1 ? (W - pad.l - pad.r) / 2 : (days.indexOf(d) / (days.length - 1)) * (W - pad.l - pad.r))
  const y = (b: number) => pad.t + (1 - (b - minB) / (maxB - minB)) * (H - pad.t - pad.b)
  const first = Math.ceil(minB / tick - 1e-9)
  const ticks = Array.from({ length: Math.floor((maxB - minB) / tick) + 1 }, (_, i) => cleanNumber((first + i) * tick)).filter((t) => t <= maxB)
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={t('Grafik perkembangan {score} per {subject}', { score: T.score, subject: T.subject })}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="currentColor" className="text-line" strokeWidth={1} />
            <text x={pad.l - 8} y={y(t) + 4} textAnchor="end" className="fill-current text-muted" fontSize={11}>
              {t}
              {PERCENT && '%'}
            </text>
          </g>
        ))}
        <line x1={pad.l} x2={W - pad.r} y1={y(goal)} y2={y(goal)} stroke="var(--accent)" strokeDasharray="6 4" strokeWidth={1.5} />
        <text x={W - pad.r} y={y(goal) - 6} textAnchor="end" fill="var(--accent-line)" fontSize={11}>{t('target {percent}', { percent: PERCENT ? target : goal })}</text>
        {SCORE_SKILLS.map((s) => {
          const pts = scores.filter((x) => x.skill === s).sort((a, b) => (a.day === b.day ? a.createdAt - b.createdAt : a.day < b.day ? -1 : 1))
          if (!pts.length) return null
          return (
            <g key={s}>
              <polyline fill="none" stroke={subjectColor(s)} strokeWidth={2} points={pts.map((p) => `${x(p.day)},${y(val(p))}`).join(' ')} />
              {pts.map((p) => (
                <circle key={p.id} cx={x(p.day)} cy={y(val(p))} r={3.5} fill={subjectColor(s)}>
                  <title>{`${subjectLabel(s)} ${num(p.band)} · ${dayLabel(p.day)}${p.source ? ' · ' + p.source : ''}`}</title>
                </circle>
              ))}
            </g>
          )
        })}
        {days.length > 1 &&
          [days[0], days[days.length - 1]].map((d, i) => (
            <text key={d} x={x(d)} y={H - 8} textAnchor={i ? 'end' : 'start'} className="fill-current text-muted" fontSize={11}>
              {d.slice(8)}/{d.slice(5, 7)}
            </text>
          ))}
      </svg>
      <div className="mt-2 flex flex-wrap gap-4 text-xs text-muted">
        {SCORE_SKILLS.map((s) => (
          <span key={s} className="flex items-center gap-1.5">
            <span className="size-2 shrink-0 rounded-full" style={{ background: subjectColor(s) }} /> {subjectLabel(s)}
          </span>
        ))}
      </div>
    </div>
  )
}
