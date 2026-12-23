import { t as T } from '../../../shared/i18n'
import { ArrowLeft, Download, FileUp, FolderOpen, Lock, RotateCcw, Save, Upload } from 'lucide-react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { AccentPicker } from '../components/AccentPicker'
import { cardsToText, textToCards } from '../../../shared/cardText'
import type { CustomState, SettingsData, SettingsUpdateResult } from '../../../shared/ipc'
import { MAX_CYCLES, MAX_MINUTES, type DeckDef, type FeatureId, type Placeholders, type Profile, type StrategyDef, type SubjectDef } from '../../../shared/profileCore'
import { Badge, Button, Card, cx, ErrorState, Field, inputCls, LoadingState } from '../components/ui'
import { call, IS_WEB } from '../lib/api'
import { dateTime } from '../lib/format'
import { AddByName, IconPick, Lines, Num, Rows, Text, Toggle } from './customize/parts'

const TABS = [
  { id: 'umum', label: T('Umum') },
  { id: 'subjek', label: T('Subjek') },
  { id: 'fitur', label: T('Fitur') },
  { id: 'sesi', label: T('Sesi & ujian') },
  { id: 'nilai', label: T('Nilai') },
  { id: 'kartu', label: T('Kartu & strategi') },
  { id: 'browser', label: T('Browser & akun') },
  { id: 'lanjutan', label: T('Lanjutan') }
] as const

/** Sakelar di tab Fitur. */
const FEATURES: Array<{ id: FeatureId; label: string; desc: string }> = [
  { id: 'library', label: T('Materi'), desc: T('Pustaka PDF, video, audio, teks, dan HTML dari folder materimu') },
  { id: 'review', label: T('Ulasan'), desc: T('Kartu dengan pengulangan berjarak (kotak Leitner)') },
  { id: 'errorLog', label: T('Error Log'), desc: T('Catat kesalahan, lihat polanya, jadikan aturan') },
  { id: 'scores', label: T('Skor'), desc: T('Riwayat nilai, grafik perkembangan, dan target') },
  { id: 'timer', label: T('Timer'), desc: T('Simulasi ujian dan Pomodoro') },
  { id: 'notes', label: T('Catatan'), desc: T('Catatan per materi dan catatan bebas') },
  { id: 'writing', label: T('Latihan menulis'), desc: T('Editor dengan target kata dan waktu menulis (di Catatan)') },
  { id: 'transcripts', label: T('Transkrip'), desc: T('Teks video/audio yang bisa dicari dan diklik') },
  { id: 'strategies', label: T('Strategi'), desc: T('Kartu strategi yang muncul di samping materi yang cocok') },
  { id: 'goals', label: T('Target sesi'), desc: T('Checklist target yang dicentang selama sesi') },
  { id: 'countdown', label: T('Hitung mundur'), desc: T('Tanggal ujian dan jadwal ulasan yang dipadatkan') },
  { id: 'accounts', label: T('Akun online'), desc: T('Login sekali untuk situs belajarmu') },
  { id: 'activity', label: T('Aktivitas'), desc: T('Peta panas 12 minggu dan waktu per subjek di Dashboard') },
  { id: 'browser', label: T('Browser internal'), desc: T('Browser bertab yang hanya membuka situs yang diizinkan') }
]
type TabId = (typeof TABS)[number]['id']

/** Bagian profil yang diedit di tiap tab (dipakai untuk "Kembalikan bagian ini"). */
const TAB_KEYS: Record<TabId, Array<keyof Profile>> = {
  umum: ['app', 'theme', 'terms', 'text'],
  subjek: ['subjects', 'defaults'],
  fitur: ['features'],
  sesi: ['presets', 'examDay', 'timers'],
  nilai: ['score'],
  kartu: ['srs', 'decks', 'strategies', 'writing'],
  browser: ['web', 'accounts'],
  lanjutan: []
}
const COLORS = ['#2f86eb', '#0a9d74', '#cc7a00', '#dd4f8b', '#8b6cf0', '#0891b2', '#5b8c1f', '#e5486d', '#6366f1', '#b4570a', '#0d9488', '#64748b']
const PH_LABEL: Record<keyof Placeholders, string> = {
  errorSource: T('Error Log: sumber'),
  errorMine: T('Error Log: jawaban saya'),
  errorRight: T('Error Log: yang benar'),
  errorWhy: T('Error Log: kenapa salah'),
  errorRule: T('Error Log: aturan'),
  scoreSource: T('Skor: sumber'),
  scoreEmpty: T('Skor: teks saat masih kosong'),
  scoreRawHint: T('Skor: keterangan jawaban benar'),
  goal: T('Target sesi'),
  cardFront: T('Kartu: depan'),
  cardBack: T('Kartu: belakang'),
  cardExample: T('Kartu: contoh'),
  cardTopic: T('Kartu: topik'),
  domain: T('Contoh domain'),
  note: T('Catatan')
}
const SCALES: Array<{ label: string; score: Partial<Profile['score']> }> = [
  { label: '0–100', score: { min: 0, max: 100, step: 1, aggregate: 'average', target: 80, targetMin: 0, targetFrom: 50 } },
  { label: T('IPK 0–4'), score: { min: 0, max: 4, step: 0.01, aggregate: 'average', target: 3.5, targetMin: 0, targetFrom: 2 } },
  { label: T('Band 0–9'), score: { min: 0, max: 9, step: 0.5, aggregate: 'average', target: 7, targetMin: 4, targetFrom: 5 } },
  { label: T('UTBK 0–1000'), score: { min: 0, max: 1000, step: 1, aggregate: 'average', target: 650, targetMin: 0, targetFrom: 400 } },
  { label: T('Jumlah poin'), score: { min: 0, max: 100, step: 1, aggregate: 'sum', targetMin: 0, targetFrom: 0 } }
]

export function Customize({ locked, onBack }: { locked: boolean; onBack: () => void }) {
  const [state, setState] = useState<CustomState | null>(null)
  const [d, setD] = useState<Profile | null>(null)
  const [tab, setTab] = useState<TabId>('umum')
  const [err, setErr] = useState<string | null>(null)
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'warn' | 'danger' } | null>(null)
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => {
    call<CustomState>('custom:get')
      .then((s) => {
        setState(s)
        setD(s.profile)
      })
      .catch((e) => setErr(e.message))
  }, [])
  useEffect(load, [load])
  const changed = useMemo(() => (state && d ? (Object.keys(d) as Array<keyof Profile>).filter((k) => JSON.stringify(d[k]) !== JSON.stringify(state.profile[k])) : []), [d, state])

  if (err) return <ErrorState error={err} onRetry={load} />
  if (!state || !d) return <LoadingState label={T('Memuat kustomisasi…')} />
  const off = locked || state.locked || busy
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setD((p) => (p ? { ...p, [k]: v } : p))
  const patch = <K extends keyof Profile>(k: K, v: Partial<Profile[K]>) => setD((p) => (p ? { ...p, [k]: { ...(p[k] as object), ...v } as Profile[K] } : p))

  const run = async (f: () => Promise<void>) => {
    setBusy(true)
    setMsg(null)
    try {
      await f()
    } catch (e) {
      setMsg({ text: (e as Error).message, tone: 'danger' })
    } finally {
      setBusy(false)
    }
  }
  const save = (apply: boolean) =>
    run(async () => {
      const body = Object.fromEntries(changed.map((k) => [k, d[k]]))
      const r = await call<{ warnings: string[] }>('custom:save', body)
      setState({ ...state, profile: d, customized: [...new Set([...state.customized, ...changed.map(String)])], warnings: r.warnings })
      setSaved(true)
      if (apply) await call('custom:apply')
      else setMsg(r.warnings.length ? { text: T('Tersimpan, tapi periksa: {join}.', { join: r.warnings.join('; ') }), tone: 'warn' } : { text: T('Tersimpan. Muat ulang app untuk memakainya.'), tone: 'ok' })
    })
  const reset = (keys: string[] | null) =>
    run(async () => {
      if (keys) for (const k of keys) await call('custom:reset', k)
      else await call('custom:reset')
      await call('custom:apply')
    })
  const touched = TAB_KEYS[tab].filter((k) => state.customized.includes(k))

  return (
    <div className="flex h-full flex-col">
      <div className="min-h-0 flex-1 overflow-auto">
        <div className="mx-auto flex max-w-4xl flex-col gap-6 p-4 sm:p-8">
          <div>
            <button className="mb-3 inline-flex items-center gap-1.5 text-xs text-muted hover:text-fg" onClick={onBack} data-testid="customize-back">
              <ArrowLeft className="size-3.5" />{' '}{T('Pengaturan')}</button>
            <h1 className="text-title font-semibold">{T('Kustomisasi')}</h1>
            <p className="mt-1 text-sm text-muted">{T('Sesuaikan app dengan yang kamu pelajari. Riwayat, catatan, dan progres kartu tetap ada saat kamu mengubah ini.')}</p>
          </div>
          {(locked || state.locked) && (
            <div className="flex items-center gap-3 rounded-2xl bg-accent-soft px-6 py-4 text-sm text-accent-text">
              <Lock className="size-4" />{' '}{T('Kustomisasi terkunci selama sesi berjalan.')}</div>
          )}
          {state.error && <p className="rounded-xl bg-danger-soft px-4 py-3 text-sm text-danger">{T('Kustomisasi tersimpan tidak bisa dipakai, jadi app memakai bawaan: {error}', { error: state.error })}</p>}
          <div role="tablist" aria-label={T('Bagian kustomisasi')} className="flex flex-wrap gap-1 rounded-xl border border-line bg-surface-2 p-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                data-testid={`ctab-${t.id}`}
                className={cx('h-8 rounded-lg px-3 text-xs font-medium transition-colors duration-150', tab === t.id ? 'bg-surface text-fg shadow' : 'text-muted hover:text-fg')}
              >
                {t.label}
              </button>
            ))}
          </div>

          <fieldset disabled={off} className="flex min-w-0 flex-col gap-6">
            {tab === 'umum' && <General d={d} set={set} patch={patch} />}
            {tab === 'subjek' && <Subjects d={d} setD={setD} patch={patch} />}
            {tab === 'fitur' && <Features d={d} patch={patch} disabled={off} />}
            {tab === 'sesi' && <Sessions d={d} set={set} patch={patch} />}
            {tab === 'nilai' && <Scores d={d} set={set} patch={patch} />}
            {tab === 'kartu' && <Cards d={d} set={set} patch={patch} />}
            {tab === 'browser' && <Web d={d} set={set} patch={patch} />}
            {tab === 'lanjutan' && <Advanced state={state} onMessage={setMsg} reload={load} onSaved={() => setSaved(true)} onReset={() => reset(null)} />}
            {touched.length > 0 && (
              <Button type="button" variant="ghost" size="sm" className="self-start" onClick={() => reset(touched)}>
                <RotateCcw className="size-4" />{' '}{T('Kembalikan bagian ini ke bawaan')}</Button>
            )}
          </fieldset>
        </div>
      </div>
      {(changed.length > 0 || saved || msg) && (
        <div className="flex flex-wrap items-center gap-3 border-t border-line bg-surface px-8 py-4">
          <p className={cx('min-w-0 flex-1 text-sm', msg?.tone === 'danger' ? 'text-danger' : msg?.tone === 'warn' ? 'text-warn' : msg?.tone === 'ok' ? 'text-ok' : 'text-muted')} role="status">
            {msg?.text ?? (changed.length ? T('{length} bagian diubah, belum disimpan.', { length: changed.length }) : T('Tersimpan. Muat ulang app untuk memakainya.'))}
          </p>
          {changed.length > 0 && (
            <>
              <Button variant="ghost" size="sm" disabled={off} onClick={() => setD(state.profile)}>{T('Batalkan')}</Button>
              <Button size="sm" disabled={off} onClick={() => save(false)} data-testid="customize-save">
                <Save className="size-4" />{' '}{T('Simpan')}</Button>
            </>
          )}
          <Button variant="primary" size="sm" disabled={off} onClick={() => (changed.length ? save(true) : void run(async () => void (await call('custom:apply'))))} data-testid="customize-apply">
            <RotateCcw className="size-4" /> {changed.length ? T('Simpan & muat ulang') : T('Muat ulang sekarang')}
          </Button>
        </div>
      )}
    </div>
  )
}

type Set_ = <K extends keyof Profile>(k: K, v: Profile[K]) => void
type Patch = <K extends keyof Profile>(k: K, v: Partial<Profile[K]>) => void
interface P {
  d: Profile
  set: Set_
  patch: Patch
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

function General({ d, patch }: P) {
  const { app, terms, text } = d
  return (
    <>
      <Card title={T('Identitas')}>
        <div className="grid gap-4 @xl:grid-cols-3">
          <Field label={T('Nama app')} hint={T('Judul jendela dan dock.')}>
            <Text value={app.name} onChange={(name) => patch('app', { name })} testId="c-name" />
          </Field>
          <Field label={T('Nama pendek')} hint={T('Dipakai di dalam kalimat.')}>
            <Text value={app.short} onChange={(short) => patch('app', { short })} />
          </Field>
          <Field label={T('Yang dipelajari')} hint={T('Misalnya UTBK, Bahasa Jepang, anatomi.')}>
            <Text value={app.topic} onChange={(topic) => patch('app', { topic })} testId="c-topic" />
          </Field>
        </div>
        <Button
          type="button"
          size="sm"
          className="mt-4"
          onClick={() => {
            patch('text', { greeting: T('Siap fokus belajar {topic}?', { topic: app.topic }), targetTitle: T('Target {topic}', { topic: app.topic }), commitment: T('Saya berkomitmen belajar {topic} selama {jam} jam', { topic: app.topic }) })
            patch('web', { youtubeHome: app.topic })
          }}
        >{T('Samakan semua teks dengan “{topic}”', { topic: app.topic })}</Button>
      </Card>
      <Card title={T('Warna aksen')}>
        <p className="mb-4 text-xs text-muted">{T('Langsung berlaku, tanpa muat ulang.')}</p>
        <AccentPicker />
      </Card>
      <Card title={T('Istilah')}>
        <p className="mb-4 text-xs text-muted">{T('Kata yang dipakai di semua layar, misalnya “mata kuliah”, “bab”, “poin”, “IPK”, “tryout”.')}</p>
        <div className="grid gap-4 @xl:grid-cols-4">
          <Field label={T('Sebutan subjek')}>
            <Text value={terms.subject} onChange={(subject) => patch('terms', { subject })} />
          </Field>
          <Field label={T('Sebutan nilai')}>
            <Text value={terms.score} onChange={(score) => patch('terms', { score })} />
          </Field>
          <Field label={T('Nilai gabungan')}>
            <Text value={terms.overall} onChange={(overall) => patch('terms', { overall })} />
          </Field>
          <Field label={T('Sebutan ujian')}>
            <Text value={terms.exam} onChange={(exam) => patch('terms', { exam })} />
          </Field>
        </div>
      </Card>
      <Card title={T('Teks')}>
        <div className="flex flex-col gap-4">
          <Field label={T('Sapaan di Dashboard')}>
            <Text value={text.greeting} onChange={(greeting) => patch('text', { greeting })} />
          </Field>
          <Field label={T('Kalimat komitmen')} hint={T('{jam} diganti durasi sesi. Kalimat ini diketik sebelum layar dikunci, jadi pakai huruf yang ada di keyboard.')}>
            <Text value={text.commitment} onChange={(commitment) => patch('text', { commitment })} />
          </Field>
          <div className="grid gap-4 @xl:grid-cols-3">
            <Field label={T('Judul kartu target')}>
              <Text value={text.targetTitle} onChange={(targetTitle) => patch('text', { targetTitle })} />
            </Field>
            <Field label={T('Judul tab skor')}>
              <Text value={text.scoreTab} onChange={(scoreTab) => patch('text', { scoreTab })} />
            </Field>
            <Field label={T('Sapaan di browser')}>
              <Text value={text.browserHome} onChange={(browserHome) => patch('text', { browserHome })} />
            </Field>
          </div>
          <details>
            <summary className="cursor-pointer text-sm font-medium">{T('Contoh isian di kolom (teks samar)')}</summary>
            <div className="mt-4 grid gap-4 @xl:grid-cols-2">
              {(Object.keys(PH_LABEL) as Array<keyof Placeholders>).map((k) => (
                <Field key={k} label={PH_LABEL[k]}>
                  <Text value={text.placeholders[k]} onChange={(v) => patch('text', { placeholders: { ...text.placeholders, [k]: v } })} />
                </Field>
              ))}
            </div>
          </details>
        </div>
      </Card>
    </>
  )
}

function SubjectSelect({ d, value, onChange, scored }: { d: Profile; value: string; onChange: (v: string) => void; scored?: boolean }) {
  return (
    <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)} aria-label={cap(d.terms.subject)}>
      {d.subjects
        .filter((s) => !scored || s.scored)
        .map((s) => (
          <option key={s.id} value={s.id}>
            {s.label}
          </option>
        ))}
    </select>
  )
}

function Subjects({ d, setD, patch }: { d: Profile; setD: (f: (p: Profile | null) => Profile | null) => void; patch: Patch }) {
  /** Menghapus subjek ikut membersihkan rujukannya, supaya simulasi & bawaan tidak menunjuk subjek yang tidak ada. */
  const update = (subjects: SubjectDef[]) =>
    setD((p) => {
      if (!p) return p
      const ids = subjects.map((s) => s.id)
      const scored = subjects.filter((s) => s.scored).map((s) => s.id)
      const plan = p.defaults.planSubjects.filter((x) => ids.includes(x))
      return {
        ...p,
        subjects,
        examDay: p.examDay.blocks.every((b) => ids.includes(b.subject)) ? p.examDay : { blocks: p.examDay.blocks.filter((b) => ids.includes(b.subject)) },
        defaults: {
          ...p.defaults,
          planSubjects: plan.length ? plan : ids.slice(0, 1),
          mistakeSubject: ids.includes(p.defaults.mistakeSubject) ? p.defaults.mistakeSubject : (ids[0] ?? ''),
          scoreSubject: scored.includes(p.defaults.scoreSubject) ? p.defaults.scoreSubject : (scored[0] ?? ids[0] ?? '')
        }
      }
    })
  return (
    <>
      <Card title={T('Daftar {subject}', { subject: d.terms.subject })}>
        <Rows
          items={d.subjects}
          onChange={(v) => v.length && update(v)}
          render={(s, set) => (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-end gap-3">
                <input type="color" className="h-10 w-12 cursor-pointer rounded-xl border border-line bg-bg p-1" value={/^#[0-9a-f]{6}$/i.test(s.color) ? s.color : '#2f86eb'} onChange={(e) => set({ color: e.target.value, barColor: undefined })} aria-label={T('Warna {label}', { label: s.label })} />
                <div className="min-w-40 flex-1">
                  <Field label={T('Nama')}>
                    <Text value={s.label} onChange={(label) => set({ label })} />
                  </Field>
                </div>
                <div className="w-20">
                  <Field label={T('Kode')}>
                    <Text value={s.short} onChange={(v) => set({ short: v.slice(0, 4) })} />
                  </Field>
                </div>
                <span className="flex h-10 items-center gap-2 text-xs text-muted">
                  <Toggle checked={s.scored} onChange={(scored) => set({ scored })} label={T('{label} dinilai', { label: s.label })} />{' '}{T('Dinilai')}</span>
              </div>
              <details>
                <summary className="cursor-pointer text-xs font-medium text-muted hover:text-fg">{T('Kategori kesalahan{scored}', { scored: s.scored ? T(' & cara menghitung nilai') : '' })}</summary>
                <div className="mt-3 grid gap-4 @xl:grid-cols-2">
                  <Field label={T('Kategori kesalahan (satu per baris)')}>
                    <Lines label={T('Kategori kesalahan {label}', { label: s.label })} value={s.errorCategories} onChange={(errorCategories) => set({ errorCategories })} />
                  </Field>
                  {s.scored && (
                    <div className="flex flex-col gap-4">
                      <Field label={T('{score} tertinggi khusus {label}', { score: cap(d.terms.score), label: s.label })} hint={T('Kosong = ikut skala umum ({max}).', { max: d.score.max })}>
                        <Num value={s.scoreMax ?? null} allowEmpty onChange={(scoreMax) => set({ scoreMax })} />
                      </Field>
                      <Field label={T('Jumlah soal')} hint={s.raw?.table?.length ? T('Memakai tabel konversi dari profil.') : T('Diisi = {score} dihitung otomatis dari jumlah jawaban benar.', { score: d.terms.score })}>
                        <Num value={s.raw?.total ?? null} allowEmpty min={1} onChange={(n) => set({ raw: n ? { ...s.raw, total: n } : null })} />
                      </Field>
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}
        />
        <div className="mt-4">
          <AddByName
            placeholder={T('Nama {subject} baru', { subject: d.terms.subject })}
            label={T('Tambah {subject}', { subject: d.terms.subject })}
            testId="c-add-subject"
            taken={d.subjects.flatMap((s) => [s.id, s.label])}
            onAdd={(name) => update([...d.subjects, { id: name, label: name, short: name.slice(0, 2).toUpperCase(), color: COLORS[d.subjects.length % COLORS.length], scored: true, scoreMax: null, raw: null, errorCategories: [T('Konsep belum paham'), T('Salah baca soal'), T('Waktu habis')] }])}
          />
        </div>
      </Card>
      <Card title={T('Pilihan awal')}>
        <div className="flex flex-col gap-4">
          <div>
            <p className="mb-2 text-xs font-medium text-muted">{T('Urutan {subject} di rencana sesi baru', { subject: d.terms.subject })}</p>
            <div className="flex flex-wrap gap-2">
              {d.subjects.map((s) => {
                const i = d.defaults.planSubjects.indexOf(s.id)
                return (
                  <button
                    key={s.id}
                    type="button"
                    aria-pressed={i >= 0}
                    onClick={() => {
                      const next = i >= 0 ? d.defaults.planSubjects.filter((x) => x !== s.id) : [...d.defaults.planSubjects, s.id]
                      if (next.length) patch('defaults', { planSubjects: next })
                    }}
                    className={cx('rounded-lg border px-3 py-1.5 text-xs font-medium', i >= 0 ? 'border-accent bg-accent-soft text-accent-text' : 'border-line text-muted hover:text-fg')}
                  >
                    {i >= 0 && `${i + 1}. `}
                    {s.label}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="grid gap-4 @xl:grid-cols-3">
            <Field label={T('Bawaan di Error Log')}>
              <SubjectSelect d={d} value={d.defaults.mistakeSubject} onChange={(mistakeSubject) => patch('defaults', { mistakeSubject })} />
            </Field>
            <Field label={T('Bawaan di Skor')}>
              <SubjectSelect d={d} scored value={d.defaults.scoreSubject} onChange={(scoreSubject) => patch('defaults', { scoreSubject })} />
            </Field>
            <Field label={T('Nama kategori lain-lain')}>
              <Text value={d.defaults.otherCategory} onChange={(otherCategory) => patch('defaults', { otherCategory })} />
            </Field>
          </div>
        </div>
      </Card>
    </>
  )
}

function Features({ d, patch, disabled }: { d: Profile; patch: Patch; disabled: boolean }) {
  const [s, setS] = useState<SettingsData | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const load = useCallback(() => void call<SettingsData>('settings:get').then(setS).catch(() => undefined), [])
  useEffect(load, [load])
  const pending = s?.pending.find((p) => p.key === 'browserEnabled')
  const browser = async (v: boolean) => {
    try {
      if (pending) await call('settings:cancel', pending.id)
      else {
        const r = await call<SettingsUpdateResult>('settings:update', 'browserEnabled', v)
        setNote(r.applied ? T('Browser internal langsung berubah.') : T('Menyalakan browser melonggarkan aturan, jadi baru berlaku {effectiveAt}.', { effectiveAt: dateTime(r.effectiveAt!) }))
      }
      window.dispatchEvent(new Event('fortress:settings-changed'))
      load()
    } catch (e) {
      setNote((e as Error).message)
    }
  }
  return (
    <Card title={T('Fitur')}>
      <p className="mb-4 text-xs text-muted">{T('Yang dimatikan hilang dari menu dan Dashboard. Datanya tidak dihapus, jadi bisa dinyalakan lagi kapan saja.')}</p>
      <ul className="grid gap-2 @2xl:grid-cols-2">
        {FEATURES.map((f) => {
          const isB = f.id === 'browser'
          const val = isB ? (s?.settings.browserEnabled ?? true) || !!pending : d.features[f.id]
          return (
            <li key={f.id} className="flex items-center gap-3 rounded-xl bg-surface-2 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 text-sm font-medium">
                  {f.id === 'strategies' ? d.strategies.label : f.label} {isB && <Badge>{T('langsung berlaku')}</Badge>}
                </p>
                <p className="text-xs text-muted">{isB && (note ?? (pending ? T('Menyala {effectiveAt}. Klik untuk membatalkan.', { effectiveAt: dateTime(pending.effectiveAt) }) : null)) ? (note ?? T('Menyala {effectiveAt}. Klik untuk membatalkan.', { effectiveAt: dateTime(pending!.effectiveAt) })) : f.desc}</p>
              </div>
              <Toggle checked={val} disabled={disabled || (isB && !s)} label={f.label} testId={`feat-${f.id}`} onChange={(v) => (isB ? void browser(v) : patch('features', { [f.id]: v }))} />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

function Sessions({ d, set, patch }: P) {
  return (
    <>
      <Card title={T('Preset sesi')}>
        <Rows
          items={d.presets}
          onChange={(v) => set('presets', v)}
          addLabel={T('Tambah preset')}
          make={() => ({ id: `preset-${Date.now().toString(36)}`, label: T('Preset baru'), description: T('Blok 30 menit, istirahat 5 menit'), studyMin: 30, breakMin: 5, cycles: 3, icon: 'target' })}
          render={(p, upd) => (
            <div className="grid gap-3 @xl:grid-cols-6">
              <div className="@xl:col-span-2">
                <Field label={T('Nama')}>
                  <Text value={p.label} onChange={(label) => upd({ label })} />
                </Field>
              </div>
              <div className="@xl:col-span-4">
                <Field label={T('Keterangan')}>
                  <Text value={p.description} onChange={(description) => upd({ description })} />
                </Field>
              </div>
              {p.id === 'exam' ? (
                <p className="self-end text-xs text-muted @xl:col-span-3">{T('Memakai urutan ujian di bawah. Muncul hanya bila urutannya diisi.')}</p>
              ) : (
                <>
                  <Field label={T('Belajar (menit)')}>
                    <Num value={p.studyMin} min={1} max={MAX_MINUTES} onChange={(n) => upd({ studyMin: n ?? 50 })} />
                  </Field>
                  <Field label={T('Blok')}>
                    <Num value={p.cycles} min={1} max={MAX_CYCLES} onChange={(n) => upd({ cycles: n ?? 2 })} />
                  </Field>
                  <span />
                </>
              )}
              <Field label={T('Istirahat')}>
                <Num value={p.breakMin} min={0} max={MAX_MINUTES} onChange={(n) => upd({ breakMin: n ?? 0 })} />
              </Field>
              <div className="@xl:col-span-2">
                <Field label={T('Ikon')}>
                  <IconPick value={p.icon} onChange={(icon) => upd({ icon })} />
                </Field>
              </div>
            </div>
          )}
        />
      </Card>
      <Card title={T('Urutan hari ujian')}>
        <Rows
          items={d.examDay.blocks}
          onChange={(blocks) => set('examDay', { blocks })}
          empty={T('Belum diisi. Isi untuk memunculkan preset simulasi hari ujian.')}
          addLabel={T('Tambah blok')}
          make={() => ({ subject: d.subjects[0].id, minutes: 30 })}
          render={(b, upd) => (
            <div className="grid grid-cols-[1fr_140px] gap-3">
              <SubjectSelect d={d} value={b.subject} onChange={(subject) => upd({ subject })} />
              <Num label={T('Menit')} value={b.minutes} min={1} max={300} onChange={(n) => upd({ minutes: n ?? 30 })} />
            </div>
          )}
        />
      </Card>
      <Card title={T('Simulasi di Timer')}>
        <Rows
          items={d.timers.exams}
          onChange={(exams) => patch('timers', { exams })}
          empty={T('Belum ada simulasi. Timer hanya menampilkan Pomodoro.')}
          addLabel={T('Tambah simulasi')}
          make={() => ({ id: `ujian-${Date.now().toString(36)}`, label: T('Simulasi baru'), icon: 'file', note: T('Kerjakan tanpa jeda.'), phases: [{ label: T('Mengerjakan'), minutes: 60 }] })}
          render={(e, upd) => (
            <div className="flex flex-col gap-3">
              <div className="grid gap-3 @xl:grid-cols-3">
                <Field label={T('Nama')}>
                  <Text value={e.label} onChange={(label) => upd({ label })} />
                </Field>
                <Field label={T('Ikon')}>
                  <IconPick value={e.icon} onChange={(icon) => upd({ icon })} />
                </Field>
                <Field label={T('Fase (satu per baris: nama = menit)')}>
                  <Phases value={e.phases} onChange={(phases) => upd({ phases })} />
                </Field>
              </div>
              <Field label={T('Petunjuk')}>
                <Text value={e.note} onChange={(note) => upd({ note })} />
              </Field>
            </div>
          )}
        />
        <div className="mt-6 grid gap-4 @xl:grid-cols-3">
          {d.timers.exams.length > 0 && (
            <Field label={T('Simulasi yang tampil pertama')}>
              <select className={inputCls} value={d.timers.defaultExam} onChange={(e) => patch('timers', { defaultExam: e.target.value })}>
                {d.timers.exams.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
          <Field label={T('Pomodoro: fokus (menit)')}>
            <Num value={d.timers.pomodoro.focus} min={1} max={180} onChange={(n) => patch('timers', { pomodoro: { ...d.timers.pomodoro, focus: n ?? 25 } })} />
          </Field>
          <Field label={T('Pomodoro: istirahat (menit)')}>
            <Num value={d.timers.pomodoro.rest} min={1} max={60} onChange={(n) => patch('timers', { pomodoro: { ...d.timers.pomodoro, rest: n ?? 5 } })} />
          </Field>
        </div>
      </Card>
    </>
  )
}

function Phases({ value, onChange }: { value: Array<{ label: string; minutes: number }>; onChange: (v: Array<{ label: string; minutes: number }>) => void }) {
  const lines = useMemo(() => value.map((p) => `${p.label} = ${p.minutes}`), [value])
  return (
    <Lines
      label={T('Fase simulasi')}
      rows={3}
      value={lines}
      onChange={(l) =>
        onChange(
          l
            .map((x) => /^(.*?)\s*[=:]\s*([\d.,]+)/.exec(x))
            .filter((m): m is RegExpExecArray => !!m && !!m[1].trim())
            .map((m) => ({ label: m[1].trim(), minutes: Number(m[2].replace(',', '.')) }))
            .filter((p) => p.minutes > 0)
        )
      }
    />
  )
}

function Scores({ d, patch }: P) {
  const s = d.score
  const names = d.subjects.filter((x) => x.scored).map((x) => x.label)
  const top = s.aggregate === 'sum' ? d.subjects.filter((x) => x.scored).reduce((a, x) => a + (x.scoreMax ?? s.max), 0) : s.max
  return (
    <Card title={T('Skala {score}', { score: d.terms.score })}>
      <div className="mb-6 flex flex-wrap gap-2">
        {SCALES.map((x) => (
          <Button key={x.label} type="button" size="sm" onClick={() => patch('score', { ...x.score, ...(x.score.aggregate === 'sum' ? { target: Math.round(d.subjects.filter((y) => y.scored).length * 70) } : {}) })}>
            {x.label}
          </Button>
        ))}
      </div>
      <div className="grid gap-4 @xl:grid-cols-3">
        <Field label={T('Terendah')}>
          <Num value={s.min} onChange={(n) => patch('score', { min: n ?? 0 })} />
        </Field>
        <Field label={T('Tertinggi')} hint={T('Tiap {subject} bisa punya batas sendiri di tab Subjek.', { subject: d.terms.subject })}>
          <Num value={s.max} onChange={(n) => patch('score', { max: n ?? 100 })} />
        </Field>
        <Field label={T('Kelipatan')} hint={T('Contoh: 1, 0,5, atau 0,01.')}>
          <Num value={s.step} min={0.001} onChange={(n) => patch('score', { step: n && n > 0 ? n : 1 })} />
        </Field>
        <Field label={T('Cara menghitung {overall}', { overall: d.terms.overall })}>
          <select className={inputCls} value={s.aggregate} onChange={(e) => patch('score', { aggregate: e.target.value as 'average' | 'sum' })}>
            <option value="average">{T('Rata-rata semua {subject}', { subject: d.terms.subject })}</option>
            <option value="sum">{T('Jumlah semua {subject}', { subject: d.terms.subject })}</option>
          </select>
        </Field>
        <Field label={T('Target awal')} hint={T('Target yang sudah kamu pilih di Pengaturan tetap dipakai.')}>
          <Num value={s.target} onChange={(n) => patch('score', { target: n ?? s.target })} />
        </Field>
        <Field label={T('Pilihan target mulai dari')}>
          <Num value={s.targetFrom} onChange={(n) => patch('score', { targetFrom: n ?? 0, targetMin: Math.min(s.targetMin, n ?? 0) })} />
        </Field>
      </div>
      <p className="mt-4 text-xs text-muted">
        {names.length ? T('Dihitung dari {join}. {overall} tertinggi: {top}.', { join: names.join(', '), overall: cap(d.terms.overall), top }) : T('Belum ada {subject} yang dinilai, jadi tab skor disembunyikan.', { subject: d.terms.subject })}
      </p>
    </Card>
  )
}

function Cards({ d, set, patch }: P) {
  return (
    <>
      <Card title={T('Dek kartu')}>
        <Rows
          items={d.decks}
          onChange={(v) => set('decks', v)}
          empty={T('Belum ada dek. “Kartu saya” dan aturan dari Error Log tetap tersedia di Ulasan.')}
          render={(x, upd) => <DeckEditor deck={x} onChange={upd} />}
        />
        <div className="mt-4">
          <AddByName
            placeholder={T('Nama dek baru, misalnya Rumus Fisika')}
            label={T('Tambah dek')}
            taken={d.decks.flatMap((x) => [x.id, x.label])}
            onAdd={(name) => set('decks', [...d.decks, { id: name.toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, '') || `dek-${d.decks.length + 1}`, label: name, hint: T('Ingat jawabannya dulu, lalu balik kartu'), tone: 'accent', cards: [] }])}
          />
        </div>
      </Card>
      <Card title={T('Jadwal pengulangan')}>
        <div className="grid gap-4 @xl:grid-cols-[2fr_1fr]">
          <Field label={T('Jarak antar-ulasan (hari)')} hint={T('Mulai dari 0. Setiap ingat, kartu naik ke jarak berikutnya; lupa = kembali ke awal.')}>
            <Intervals value={d.srs.intervals} onChange={(intervals) => patch('srs', { intervals })} />
          </Field>
          <Field label={T('Kartu baru per hari')}>
            <Num value={d.srs.newPerDay} min={1} max={200} onChange={(n) => patch('srs', { newPerDay: n ?? 15 })} />
          </Field>
        </div>
      </Card>
      <Card title={T('{label} (muncul di samping materi)', { label: d.strategies.label })}>
        <div className="mb-4 max-w-xs">
          <Field label={T('Sebutan')}>
            <Text value={d.strategies.label} onChange={(label) => patch('strategies', { label })} />
          </Field>
        </div>
        <Rows
          items={d.strategies.items}
          onChange={(items) => patch('strategies', { items })}
          empty={T('Belum ada. Tambahkan rumus atau langkah yang ingin muncul saat kamu membuka materi tertentu.')}
          addLabel={T('Tambah kartu')}
          max={300}
          make={(): StrategyDef => ({ id: `s-${Date.now().toString(36)}`, skill: d.subjects[0].short, title: T('Judul'), m: T('kata kunci'), formula: '', hacks: [], trap: '', drill: '' })}
          render={(x, upd) => (
            <details>
              <summary className="cursor-pointer text-sm font-medium">{x.title || T('(tanpa judul)')}</summary>
              <div className="mt-3 grid gap-3 @xl:grid-cols-2">
                <Field label={T('Judul')}>
                  <Text value={x.title} onChange={(title) => upd({ title })} />
                </Field>
                <Field label={cap(d.terms.subject)}>
                  <select className={inputCls} value={x.skill} onChange={(e) => upd({ skill: e.target.value })}>
                    {[...new Set([...d.subjects.map((s) => s.short), x.skill])].map((k) => (
                      <option key={k} value={k}>
                        {d.strategies.names[k] ?? d.subjects.find((s) => s.short === k)?.label ?? k}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label={T('Muncul bila nama materi memuat')} hint={T('Pisahkan beberapa kata dengan |, misalnya turunan|diferensial.')}>
                  <Text value={x.m} onChange={(m) => upd({ m })} />
                </Field>
                <Field label={T('Rumus / inti')}>
                  <Text value={x.formula} onChange={(formula) => upd({ formula })} />
                </Field>
                <Field label={T('Langkah (satu per baris)')}>
                  <Lines label={T('Langkah')} value={x.hacks} onChange={(hacks) => upd({ hacks })} />
                </Field>
                <div className="flex flex-col gap-3">
                  <Field label={T('Jebakan')}>
                    <Text value={x.trap} onChange={(trap) => upd({ trap })} />
                  </Field>
                  <Field label={T('Latihan')}>
                    <Text value={x.drill} onChange={(drill) => upd({ drill })} />
                  </Field>
                </div>
              </div>
            </details>
          )}
        />
      </Card>
      <Card title={T('Latihan menulis')}>
        <div className="mb-4 max-w-xs">
          <Field label={T('Sebutan')}>
            <Text value={d.writing.label} onChange={(label) => patch('writing', { label })} />
          </Field>
        </div>
        <Rows
          items={d.writing.tasks}
          onChange={(tasks) => patch('writing', { tasks })}
          empty={T('Tanpa jenis tulisan, latihan menulis disembunyikan.')}
          addLabel={T('Tambah jenis tulisan')}
          max={8}
          make={() => ({ id: `t${Date.now().toString(36)}`, label: T('Esai (300)'), words: 300 })}
          render={(t, upd) => (
            <div className="grid grid-cols-[1fr_140px] gap-3">
              <Field label={T('Nama')}>
                <Text value={t.label} onChange={(label) => upd({ label })} />
              </Field>
              <Field label={T('Target kata')}>
                <Num value={t.words} min={1} onChange={(n) => upd({ words: n ?? 150 })} />
              </Field>
            </div>
          )}
        />
      </Card>
    </>
  )
}

function DeckEditor({ deck, onChange }: { deck: DeckDef; onChange: (p: Partial<DeckDef>) => void }) {
  const [text, setText] = useState<string | null>(null)
  const parsed = useMemo(() => (text == null ? null : textToCards(text, deck.cards, deck.label)), [text, deck.cards, deck.label])
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 @xl:grid-cols-[1fr_1fr_150px]">
        <Field label={T('Nama dek')}>
          <Text value={deck.label} onChange={(label) => onChange({ label })} />
        </Field>
        <Field label={T('Petunjuk di kartu')}>
          <Text value={deck.hint} onChange={(hint) => onChange({ hint })} />
        </Field>
        <Field label={T('Warna label')}>
          <select className={inputCls} value={deck.tone} onChange={(e) => onChange({ tone: e.target.value as DeckDef['tone'] })}>
            <option value="accent">{T('Aksen')}</option>
            <option value="ok">{T('Hijau')}</option>
            <option value="warn">{T('Kuning')}</option>
            <option value="danger">{T('Merah')}</option>
            <option value="neutral">{T('Netral')}</option>
          </select>
        </Field>
      </div>
      {text == null ? (
        <div className="flex items-center gap-3">
          <Badge>{T('{length} kartu', { length: deck.cards.length })}</Badge>
          <Button type="button" size="sm" onClick={() => setText(cardsToText(deck.cards))}>{T('Ubah / tempel kartu')}</Button>
        </div>
      ) : (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-muted">{T('Satu kartu per baris: depan | belakang | contoh | topik. Contoh dan topik boleh kosong. Bisa juga tempel langsung dari Excel atau Anki.')}</p>
          <textarea className={cx(inputCls, 'h-64 resize-y py-2 font-mono text-xs leading-relaxed')} value={text} onChange={(e) => setText(e.target.value)} aria-label={T('Kartu {label}', { label: deck.label })} spellCheck={false} placeholder={T('Hukum Newton II | F = m · a | benda 2 kg, a 3 → 6 N | Dinamika')} />
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted">{T('{length} kartu terbaca', { length: parsed!.cards.length })}</span>
            {parsed!.bad.length > 0 && <span className="text-xs text-warn">{T('Baris tanpa dua sisi dilewati: {join}', { join: parsed!.bad.slice(0, 8).join(', ') })}</span>}
            <span className="flex-1" />
            <Button type="button" size="sm" variant="ghost" onClick={() => setText(null)}>{T('Batal')}</Button>
            <Button
              type="button"
              size="sm"
              variant="primary"
              onClick={() => {
                onChange({ cards: parsed!.cards })
                setText(null)
              }}
            >{T('Pakai {length} kartu', { length: parsed!.cards.length })}</Button>
          </div>
        </div>
      )}
    </div>
  )
}

function Intervals({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  const [t, setT] = useState(value.join(', '))
  useEffect(() => setT(value.join(', ')), [value])
  const commit = () => {
    const n = t.split(/[\s,;]+/).filter(Boolean).map(Number).filter((x) => Number.isFinite(x) && x >= 0)
    const next = [0, ...n.filter((x) => x > 0).sort((a, b) => a - b)]
    if (next.length >= 3) onChange(next)
    else setT(value.join(', '))
  }
  return <input className={inputCls} value={t} onChange={(e) => setT(e.target.value)} onBlur={commit} aria-label={T('Jarak antar-ulasan')} />
}

function Web({ d, set, patch }: P) {
  return (
    <>
      <Card title={T('Tautan cepat di halaman awal browser')}>
        <Rows
          items={d.web.quickLinks}
          onChange={(quickLinks) => patch('web', { quickLinks })}
          empty={T('Belum ada tautan cepat.')}
          addLabel={T('Tambah tautan')}
          make={() => ({ name: T('Situs'), url: 'https://', desc: '' })}
          render={(l, upd) => (
            <div className="grid gap-3 @xl:grid-cols-[1fr_2fr_1.5fr]">
              <Text label={T('Nama')} placeholder={T('Nama')} value={l.name} onChange={(name) => upd({ name })} />
              <Text label={T('Alamat')} placeholder="https://…" value={l.url} onChange={(url) => upd({ url: url.trim() })} />
              <Text label={T('Keterangan')} placeholder={T('Keterangan')} value={l.desc} onChange={(desc) => upd({ desc })} />
            </div>
          )}
        />
        <p className="mt-4 text-xs text-muted">{T('Situsnya juga harus ada di “Domain yang diizinkan” (Pengaturan). Menambah domain melonggarkan aturan, jadi menunggu cooldown.')}</p>
      </Card>
      <Card title="YouTube">
        <Field label={T('Pencarian pengganti beranda YouTube')} hint={T('Beranda YouTube diganti hasil pencarian ini, supaya tidak ada feed rekomendasi.')}>
          <Text value={d.web.youtubeHome} onChange={(youtubeHome) => patch('web', { youtubeHome })} />
        </Field>
      </Card>
      <Card title={T('Akun online')}>
        <Rows
          items={d.accounts}
          onChange={(v) => set('accounts', v)}
          empty={T('Belum ada akun. Tambahkan situs yang perlu login supaya bisa dibuka sekaligus.')}
          addLabel={T('Tambah akun')}
          max={12}
          make={() => ({ id: `akun-${Date.now().toString(36)}`, name: T('Situs'), desc: T('Login sekali untuk semua sesi'), url: 'https://', color: '#64748b' })}
          render={(a, upd) => (
            <div className="grid gap-3 @xl:grid-cols-[1fr_2fr_1.5fr]">
              <Text label={T('Nama')} placeholder={T('Nama')} value={a.name} onChange={(name) => upd({ name })} />
              <Text label={T('Alamat login')} placeholder="https://…/login" value={a.url} onChange={(url) => upd({ url: url.trim() })} />
              <Text label={T('Keterangan')} placeholder={T('Keterangan')} value={a.desc} onChange={(desc) => upd({ desc })} />
            </div>
          )}
        />
      </Card>
    </>
  )
}

function Advanced({ state, onMessage, reload, onSaved, onReset }: { state: CustomState; onMessage: (m: { text: string; tone: 'ok' | 'warn' | 'danger' } | null) => void; reload: () => void; onSaved: () => void; onReset: () => void }) {
  const [text, setText] = useState('')
  const [confirm, setConfirm] = useState(false)
  const act = async (f: () => Promise<string | null>) => {
    onMessage(null)
    try {
      const t = await f()
      if (t) onMessage({ text: t, tone: 'ok' })
      reload()
    } catch (e) {
      onMessage({ text: (e as Error).message, tone: 'danger' })
    }
  }
  const imp = (body: string) =>
    act(async () => {
      const r = await call<{ warnings: string[] }>('custom:import', body)
      onSaved()
      setText('')
      return r.warnings.length ? T('Diimpor, tapi periksa: {join}.', { join: r.warnings.join('; ') }) : T('Diimpor. Muat ulang app untuk memakainya.')
    })
  return (
    <>
      {!IS_WEB && (
        <Card title={T('Folder materi')}>
          <p className="selectable mb-4 text-sm break-all">{state.materialsRoot ?? T('Folder bawaan: folder tempat app ini berada.')}</p>
          <div className="flex flex-wrap gap-3">
            <Button
              type="button"
              onClick={() =>
                act(async () => {
                  const f = await call<string | null>('custom:folder', 'choose')
                  if (f) onSaved()
                  return f ? T('Folder materi: {f}. Muat ulang app untuk memakainya.', { f }) : null
                })
              }
            >
              <FolderOpen className="size-4" />{' '}{T('Pilih folder…')}</Button>
            {state.materialsRoot && (
              <Button
                type="button"
                variant="ghost"
                onClick={() =>
                  act(async () => {
                    await call('custom:folder', 'default')
                    onSaved()
                    return T('Kembali ke folder bawaan. Muat ulang app untuk memakainya.')
                  })
                }
              >{T('Pakai folder bawaan')}</Button>
            )}
          </div>
          <p className="mt-4 text-xs text-muted">{T('App hanya membaca folder ini. Subtitle .srt/.vtt dengan nama yang sama seperti videonya otomatis jadi transkrip.')}</p>
        </Card>
      )}
      <Card title={T('Cadangkan & bagikan')}>
        <div className="flex flex-col gap-4">
          <Button type="button" className="self-start" onClick={() => act(async () => T('Tersimpan di {x}', { x: await call<string>('custom:export') }))} data-testid="customize-export">
            <Download className="size-4" />{' '}{T('Ekspor kustomisasi (JSON)')}</Button>
          <Field label={T('Impor: tempel isi JSON, atau pilih berkasnya')} hint={T('Mengganti kustomisasi yang ada. Aturan kunci dan daftar situs/app tidak ikut berubah.')}>
            <textarea className={cx(inputCls, 'h-28 resize-y py-2 font-mono text-xs')} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} data-testid="customize-import-text" />
          </Field>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="button" disabled={!text.trim()} onClick={() => imp(text)} data-testid="customize-import">
              <Upload className="size-4" />{' '}{T('Impor')}</Button>
            <label className="relative flex h-10 cursor-pointer items-center gap-2 rounded-xl px-3 text-sm font-medium text-muted focus-within:ring-2 focus-within:ring-accent hover:bg-surface-2 hover:text-fg">
              <FileUp className="size-4" /> {T('Pilih berkas…')}
              <input type="file" accept=".json,application/json" className="absolute inset-0 cursor-pointer opacity-0" aria-label={T('Berkas kustomisasi')} onChange={(e) => void e.target.files?.[0]?.text().then(imp)} />
            </label>
          </div>
        </div>
      </Card>
      {state.warnings.length > 0 && (
        <Card title={T('Perlu diperiksa')}>
          <ul className="list-disc space-y-1 pl-5 text-sm text-warn">
            {state.warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Card>
      )}
      <Card title={T('Kembalikan ke bawaan')}>
        <p className="mb-4 text-sm text-muted">{T('Semua kustomisasi dihapus. Riwayat, catatan, skor, dan progres kartu tetap ada.')}</p>
        {confirm ? (
          <div className="flex gap-3">
            <Button type="button" variant="danger" onClick={onReset}>{T('Ya, kembalikan & muat ulang')}</Button>
            <Button type="button" variant="ghost" onClick={() => setConfirm(false)}>{T('Batal')}</Button>
          </div>
        ) : (
          <Button type="button" onClick={() => setConfirm(true)}>
            <RotateCcw className="size-4" />{' '}{T('Kembalikan semua')}</Button>
        )}
      </Card>
    </>
  )
}
