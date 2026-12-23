import { Pause, Play, RotateCcw, SkipForward } from 'lucide-react'
import { useState } from 'react'
import { t } from '../../../shared/i18n'
import { MAX_MINUTES } from '../../../shared/limits'
import { PROFILE, subjectBar, SUBJECTS } from '../../../shared/profile'
import { Ring } from '../components/Ring'
import { Button, Card, cx, Progress, Segmented, Stepper } from '../components/ui'
import { pomodoro, timer, timerShown, useTimer, type TimerMode } from '../lib/focusTimer'
import { clock } from '../lib/format'
import { profileIcon } from '../lib/icons'
import { SoundPicker } from '../widgets'

/** Simulasi ujian dari profil (timers.exams). */
const EXAMS = PROFILE.timers.exams.map((e) => ({ ...e, Icon: profileIcon(e.icon), list: e.phases.map((p) => ({ label: p.label, ms: p.minutes * 60_000, focus: !/istirahat|break|jeda/i.test(p.label) })) }))
const PAIRS = [
  [25, 5],
  [50, 10],
  [90, 15]
]

export function TimerScreen() {
  const s = useTimer()
  const phase = s.phases[s.idx]
  const focusMin = Math.round((s.phases[0]?.ms ?? 0) / 60_000)
  const restMin = Math.round((s.phases[1]?.ms ?? 0) / 60_000)
  const [ask, setAsk] = useState<null | (() => void)>(null)
  // Mengganti isi timer yang sedang berjalan ditanyakan dulu supaya hitungannya tidak hilang karena salah klik.
  const change = (fn: () => void) => (s.running || s.elapsed > 0 ? setAsk(() => fn) : fn())
  const setMode = (m: TimerMode) =>
    m !== s.mode &&
    change(() => {
      if (m === 'pomodoro') timer.load({ mode: m, phases: pomodoro() })
      else if (m === 'bebas') timer.load({ mode: m, phases: [{ label: t('Fokus bebas'), ms: 1, focus: true }] })
      else {
        const e = EXAMS.find((x) => x.id === PROFILE.timers.defaultExam) ?? EXAMS[0]
        timer.load({ mode: m, id: e.id, phases: e.list })
      }
    })
  const exam = s.mode === 'exam' ? EXAMS.find((e) => e.id === s.id) : null
  const total = s.phases.reduce((a, p) => a + p.ms, 0)
  const done = s.phases.slice(0, s.idx).reduce((a, p) => a + p.ms, 0) + s.elapsed
  const shown = clock(timerShown(s))
  const ended = s.mode === 'exam' && !s.running && s.idx === s.phases.length - 1 && s.elapsed >= phase.ms

  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto flex max-w-5xl flex-col gap-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-title font-semibold tracking-tight">Timer</h1>
            <p className="text-sm text-muted">{t('Fokus tanpa mengunci laptop. Waktunya tetap masuk progres.')}</p>
          </div>
          <Segmented<TimerMode>
            label={t('Jenis timer')}
            value={s.mode}
            onChange={setMode}
            options={[{ value: 'pomodoro', label: 'Pomodoro' }, ...(EXAMS.length ? [{ value: 'exam' as const, label: t('Simulasi ujian') }] : []), { value: 'bebas', label: t('Fokus bebas') }]}
          />
        </div>

        {ask && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-warn-soft px-5 py-3 text-sm text-warn" role="alert">
            <span className="flex-1">{t('Timer sedang dipakai. Ganti dan mulai dari awal?')}</span>
            <Button size="sm" onClick={() => setAsk(null)}>
              {t('Jangan')}
            </Button>
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                ask()
                setAsk(null)
              }}
            >
              {t('Ganti')}
            </Button>
          </div>
        )}

        <div className="grid items-start gap-6 @3xl:grid-cols-[1fr_300px]">
          <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <div className="flex flex-col items-center gap-6 py-4">
              <Ring value={s.mode === 'bebas' ? 0 : s.elapsed / phase.ms} size={272} width={12} tone={phase.focus ? 'var(--accent)' : 'var(--warn)'} label={t('{label}: {waktu}', { label: phase.label, waktu: clock(timerShown(s)) })}>
                <span className="max-w-48 truncate text-sm text-muted">{phase.label}</span>
                <span className={cx('tabular leading-[72px] font-semibold', shown.length > 7 ? 'text-[40px]' : shown.length > 5 ? 'text-[52px]' : 'text-[64px]')} data-testid="timer-clock">
                  {shown}
                </span>
                <span className="text-sm text-muted">{ended ? t('Selesai. Kerja bagus!') : s.mode === 'pomodoro' ? t('Ronde ke-{n}', { n: s.rounds + 1 }) : s.mode === 'exam' ? t('Bagian {a} dari {b}', { a: s.idx + 1, b: s.phases.length }) : t('Berhenti kapan saja')}</span>
              </Ring>
              <div className="flex flex-wrap justify-center gap-3">
                <Button variant="primary" size="lg" className="min-w-36" onClick={timer.toggle} data-testid="timer-toggle">
                  {s.running ? <Pause className="size-4" /> : <Play className="size-4" />} {s.running ? t('Jeda') : s.elapsed > 0 && !ended ? t('Lanjut') : t('Mulai')}
                </Button>
                {s.phases.length > 1 && (
                  <Button size="lg" variant="secondary" onClick={timer.skip}>
                    <SkipForward className="size-4" /> {t('Lewati bagian')}
                  </Button>
                )}
                <Button size="lg" variant="ghost" onClick={timer.reset} disabled={!s.running && s.elapsed === 0 && s.idx === 0}>
                  <RotateCcw className="size-4" /> {t('Ulang')}
                </Button>
              </div>
              {s.mode === 'exam' && s.phases.length > 1 && (
                <ol className="flex w-full max-w-xl gap-2">
                  {s.phases.map((p, i) => (
                    <li key={i} className="min-w-0 flex-1">
                      <Progress value={i < s.idx ? 1 : i === s.idx ? s.elapsed / p.ms : 0} tone={i === s.idx ? 'accent' : 'ok'} />
                      <p className={cx('mt-1 truncate text-xs', i === s.idx ? 'text-fg' : 'text-muted')}>
                        {p.label} · {t('{n} menit', { n: Math.round(p.ms / 60_000) })}
                      </p>
                    </li>
                  ))}
                </ol>
              )}
              {exam && (
                <p className="max-w-xl text-center text-xs text-muted">
                  {exam.note} {t('Total {a} · berjalan {b}', { a: clock(total), b: clock(done) })}
                </p>
              )}
            </div>
          </Card>
          <Card title={t('Suara fokus')}>
            <div className="@container">
              <SoundPicker />
            </div>
          </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-6">
            {s.mode === 'pomodoro' && (
              <Card title={t('Panjang ronde')}>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={t('Panjang ronde')}>
                  {PAIRS.map(([f, r]) => {
                    const on = focusMin === f && restMin === r
                    return (
                      <button key={f} role="radio" aria-checked={on} onClick={() => change(() => timer.load({ mode: 'pomodoro', phases: pomodoro(f, r) }))} className={cx('angka h-10 rounded-xl text-sm font-medium', on ? 'bg-accent-strong text-white' : 'bg-surface-2 text-muted hover:text-fg')}>
                        {f}/{r}
                      </button>
                    )
                  })}
                </div>
                <div className="mt-4 flex flex-col gap-3">
                  <div className="flex items-start justify-between gap-2 text-sm">
                    <span className="pt-2 text-muted">{t('Fokus')}</span>
                    <div className="w-48 shrink-0">
                      <Stepper label={t('fokus')} value={focusMin} onChange={(v) => change(() => timer.load({ mode: 'pomodoro', phases: pomodoro(v, restMin) }))} min={1} max={MAX_MINUTES} step={5} suffix={t('mnt')} />
                    </div>
                  </div>
                  <div className="flex items-start justify-between gap-2 text-sm">
                    <span className="pt-2 text-muted">{t('Istirahat')}</span>
                    <div className="w-48 shrink-0">
                      <Stepper label={t('istirahat')} value={restMin} onChange={(v) => change(() => timer.load({ mode: 'pomodoro', phases: pomodoro(focusMin, v) }))} min={1} max={MAX_MINUTES} suffix={t('mnt')} />
                    </div>
                  </div>
                </div>
              </Card>
            )}
            {s.mode === 'exam' && (
              <Card title={t('Pilih simulasi')}>
                <div className="flex flex-col gap-2" role="radiogroup" aria-label={t('Pilih simulasi')}>
                  {EXAMS.map((e) => (
                    <button key={e.id} role="radio" aria-checked={s.id === e.id} onClick={() => s.id !== e.id && change(() => timer.load({ mode: 'exam', id: e.id, phases: e.list }))} className={cx('flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium', s.id === e.id ? 'bg-accent-soft text-accent-text' : 'bg-surface-2/60 text-muted hover:text-fg')}>
                      <e.Icon className="size-4 shrink-0" />
                      <span className="flex-1 truncate">{e.label}</span>
                      <span className="angka text-xs font-normal">{t('{n} mnt', { n: Math.round(e.list.reduce((a, p) => a + p.ms, 0) / 60_000) })}</span>
                    </button>
                  ))}
                </div>
              </Card>
            )}
            <Card title={t('Sedang belajar')}>
              <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Sedang belajar')}>
                {SUBJECTS.map((x) => (
                  <button key={x.id} role="radio" aria-checked={s.subject === x.id} onClick={() => timer.subject(x.id)} className={cx('flex h-9 max-w-full items-center gap-2 rounded-xl border px-3 text-sm', s.subject === x.id ? 'border-accent bg-accent-soft font-medium' : 'border-line text-muted hover:text-fg')}>
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: subjectBar(x.id) }} />
                    <span className="truncate">{x.label}</span>
                  </button>
                ))}
              </div>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
