import { t } from '../../../shared/i18n'
import { ArrowRight, Coffee, ListChecks, Plus, Timer, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { buildPlan, planMinutes, PRESETS, type PlanInput } from '../../../shared/plan'
import { MAX_CYCLES, MAX_MINUTES } from '../../../shared/limits'
import { cap, on, PROFILE, subjectLabel } from '../../../shared/profile'
import { SKILLS, type PresetId, type SessionSnapshot, type Skill } from '../../../shared/types'
import { Timeline } from '../components/Timeline'
import { Badge, Button, Card, cx, inputCls, Stepper } from '../components/ui'
import { call } from '../lib/api'
import { minutesLabel } from '../lib/format'
import { profileIcon } from '../lib/icons'

const FIRST = PROFILE.defaults.planSubjects[0]
/** Mengubah panjang blok preset lain berarti menyusun sendiri: pilihannya ikut pindah ke preset ini. */
const OWN = PRESETS.find((p) => p.id === 'custom')?.id
/** Di atas ini sesi diberi peringatan: mudah salah ketik satu angka nol. */
const LONG_MINUTES = 12 * 60

function defaults(id: PresetId): PlanInput {
  const p = PRESETS.find((x) => x.id === id) ?? PRESETS[0]
  return { preset: p.id, studyMin: p.studyMin, breakMin: p.breakMin, cycles: p.cycles, skills: PROFILE.defaults.planSubjects }
}

export function Planner({ snap, initial, onPlanned, onCancel }: { snap: SessionSnapshot; initial: PlanInput | null; onPlanned: (p: PlanInput) => void; onCancel: () => void }) {
  const [input, setInput] = useState<PlanInput>(initial ?? defaults(PRESETS[0].id))
  const [error, setError] = useState<string | null>(null)
  const plan = useMemo(() => buildPlan(input), [input])
  const total = planMinutes(plan)
  const required = snap.requiredMinMinutes
  const tooShort = total < required
  const studyBlocks = input.preset === 'exam' ? 0 : input.cycles
  const set = (patch: Partial<PlanInput>) => setInput((x) => ({ ...x, ...patch }))

  const setLength = (patch: Partial<PlanInput>) => set({ ...patch, preset: input.preset === 'exam' ? 'exam' : (OWN ?? input.preset) })

  // Naikkan jumlah siklus otomatis sampai memenuhi minimum; kalau bloknya sangat pendek, bloknya yang dipanjangkan.
  const autoFit = () => {
    let c = input.cycles
    const total = (cycles: number) => planMinutes(buildPlan({ ...input, cycles }))
    while (total(c) < required && c < MAX_CYCLES) c++
    const short = required - total(c)
    set({ cycles: c, ...(short > 0 ? { studyMin: input.studyMin + Math.ceil(short / c) } : {}) })
  }

  if (snap.locked) {
    return (
      <div className="p-8">
        <Card>{t('Sesi sedang berjalan. Planner bisa dipakai lagi setelah sesi selesai.')}</Card>
      </div>
    )
  }

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-8">
        <div>
          <h1 className="text-title font-semibold">{t('Rencanakan sesi')}</h1>
          <p className="mt-1 text-sm text-muted">{t('Pilih pola belajar, lalu atur target {subject} untuk setiap blok.', { subject: PROFILE.terms.subject })}</p>
        </div>

        <div className="grid grid-cols-2 gap-4 @4xl:grid-cols-4" role="radiogroup" aria-label="Preset">
          {PRESETS.map((p) => {
            const Icon = profileIcon(p.icon, Timer)
            const active = input.preset === p.id
            return (
              <button
                key={p.id}
                role="radio"
                aria-checked={active}
                onClick={() => setInput({ ...defaults(p.id), skills: input.skills, goals: input.goals })}
                className={cx(
                  'flex flex-col items-start gap-2 rounded-2xl border p-6 text-left transition-colors duration-150',
                  active ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-slate-600'
                )}
              >
                <Icon className={cx('size-5', active ? 'text-accent-text' : 'text-muted')} />
                <span className="text-sm font-semibold">{p.label}</span>
                <span className="text-xs text-muted">{p.description}</span>
              </button>
            )
          })}
        </div>

        <Card title={t('Pengaturan blok')}>
          {input.preset === 'exam' ? (
            <p className="text-sm text-muted">{t('Urutan tetap seperti hari ujian: {join}, dengan istirahat di antaranya.', { join: PROFILE.examDay.blocks.map((b) => `${subjectLabel(b.subject)} ${b.minutes}`).join(' · ') })}</p>
          ) : (
            <div className="flex flex-wrap items-center gap-8">
              <Labeled label={t('Panjang blok belajar')}>
                <Stepper label={t('blok belajar')} value={input.studyMin} onChange={(v) => setLength({ studyMin: v })} min={1} max={MAX_MINUTES} step={5} suffix={t('menit')} />
              </Labeled>
              <Labeled label={t('Panjang istirahat')}>
                <Stepper label={t('istirahat')} value={input.breakMin} onChange={(v) => setLength({ breakMin: v })} min={0} max={MAX_MINUTES} step={5} suffix={t('menit')} />
              </Labeled>
              <Labeled label={t('Jumlah siklus')}>
                <Stepper label={t('siklus')} value={input.cycles} onChange={(v) => set({ cycles: v })} min={1} max={MAX_CYCLES} suffix={t('blok')} />
              </Labeled>
            </div>
          )}
          <Labeled label={t('Istirahat di antara blok')} className={cx('mt-6', input.preset !== 'exam' && 'hidden')}>
            <Stepper label={t('istirahat')} value={input.breakMin} onChange={(v) => set({ breakMin: v })} min={0} max={MAX_MINUTES} step={5} suffix={t('menit')} />
          </Labeled>
        </Card>

        {studyBlocks > 0 && (
          <Card title={t('Target {subject} per blok', { subject: PROFILE.terms.subject })}>
            <div className={cx('grid grid-cols-2 gap-3 @4xl:grid-cols-4', studyBlocks > 16 && 'max-h-72 overflow-y-auto pr-2')}>
              {Array.from({ length: studyBlocks }, (_, i) => (
                <label key={i} className="flex flex-col gap-1 text-xs text-muted">{t('Blok {i}', { i: i + 1 })}<select
                    className="h-10 rounded-xl border border-line bg-surface-2 px-3 text-sm text-fg"
                    value={input.skills[i % Math.max(1, input.skills.length)] ?? FIRST}
                    onChange={(e) => {
                      const skills = Array.from({ length: Math.max(studyBlocks, input.skills.length) }, (_, j) => input.skills[j % Math.max(1, input.skills.length)] ?? FIRST) as Skill[]
                      skills[i] = e.target.value as Skill
                      set({ skills })
                    }}
                  >
                    {SKILLS.map((s) => (
                      <option key={s} value={s}>
                        {subjectLabel(s)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </Card>
        )}

        {on('goals') && <GoalsEditor goals={input.goals ?? []} defaultSkill={input.skills[0] ?? FIRST} onChange={(goals) => set({ goals })} />}

        <Card
          title={t('Ringkasan')}
          action={
            <span className="flex items-center gap-2 text-sm">
              <Coffee className="size-4 text-muted" /> {t('Total')} <strong className="tabular">{minutesLabel(total)}</strong>
            </span>
          }
        >
          <Timeline plan={plan} compact />
          {tooShort && (
            <div className="mt-4 flex items-center justify-between gap-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn">
              <span>{t('Minimum sesi saat ini')}{' '}<strong>{minutesLabel(required)}</strong>{t('{required}. Rencana ini masih kurang {required2}.', { required: snap.penalized ? t(' (termasuk penalti)') : '', required2: minutesLabel(required - total) })}</span>
              {input.preset !== 'exam' && (
                <Button size="sm" onClick={autoFit}>{t('Sesuaikan otomatis')}</Button>
              )}
            </div>
          )}
          {total > LONG_MINUTES && (
            <p className="mt-4 rounded-xl bg-warn-soft px-4 py-3 text-sm text-warn" role="status" data-testid="plan-long">
              {t('Sesi ini {lama}. Laptop terkunci selama itu, kecuali saat istirahat. Pastikan angkanya sudah benar.', { lama: minutesLabel(total) })}
            </p>
          )}
          {snap.isDev && <Badge tone="warn" className="mt-4">{t('Build dev: total {total} menit berjalan {total2} detik', { total, total2: total })}</Badge>}
          {error && <p className="mt-4 text-sm text-danger">{error}</p>}
        </Card>

        <div className="flex justify-end gap-3">
          <Button size="lg" variant="ghost" onClick={onCancel}>{t('Batal')}</Button>
          <Button
            size="lg"
            variant="primary"
            disabled={tooShort}
            data-testid="plan-next"
            onClick={async () => {
              setError(null)
              try {
                onPlanned(input)
                await call('session:plan', input)
              } catch (e) {
                setError((e as Error).message)
              }
            }}
          >{t('Lanjut ke konfirmasi')}{' '}<ArrowRight className="size-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}

/** Target konkret sesi ini: dicentang di Dashboard selama sesi. */
function GoalsEditor({ goals, defaultSkill, onChange }: { goals: Array<{ text: string; skill: Skill }>; defaultSkill: Skill; onChange: (g: Array<{ text: string; skill: Skill }>) => void }) {
  const [text, setText] = useState('')
  const [skill, setSkill] = useState<Skill>(defaultSkill)
  const add = () => {
    const t = text.trim()
    if (!t || goals.length >= 8) return
    onChange([...goals, { text: t.slice(0, 120), skill }])
    setText('')
  }
  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          <ListChecks className="size-4" />{' '}{t('Target sesi')}{' '}<span className="text-xs font-normal text-muted">{t('(opsional, maks. 8)')}</span>
        </span>
      }
    >
      {goals.length > 0 && (
        <ul className="mb-3 flex flex-col gap-1">
          {goals.map((g, i) => (
            <li key={i} className="flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2 text-sm">
              <Badge>{subjectLabel(g.skill)}</Badge>
              <span className="flex-1">{g.text}</span>
              <button className="rounded p-0.5 text-muted hover:text-fg" aria-label={t('Hapus target {text}', { text: g.text })} onClick={() => onChange(goals.filter((_, j) => j !== i))}>
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <select className={inputCls + ' w-40!'} value={skill} onChange={(e) => setSkill(e.target.value as Skill)} aria-label={t('{subject} target', { subject: cap(PROFILE.terms.subject) })}>
          {SKILLS.map((s) => (
            <option key={s} value={s}>
                        {subjectLabel(s)}
                      </option>
          ))}
        </select>
        <input
          className={inputCls}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              add()
            }
          }}
          placeholder={PROFILE.text.placeholders.goal}
          aria-label={t('Target baru')}
          data-testid="goal-input"
        />
        <Button onClick={add} disabled={!text.trim() || goals.length >= 8} aria-label={t('Tambah target')}>
          <Plus className="size-4" />
        </Button>
      </div>
    </Card>
  )
}

function Labeled({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('flex flex-col gap-2', className)}>
      <span className="text-xs font-medium text-muted">{label}</span>
      {children}
    </div>
  )
}
