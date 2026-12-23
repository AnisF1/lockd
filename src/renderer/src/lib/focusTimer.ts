import { useSyncExternalStore } from 'react'
import { t } from '../../../shared/i18n'
import { PROFILE } from '../../../shared/profile'
import { call } from './api'
import { beep, chime } from './sound'

// Timer fokus ringan (tanpa kunci). Disimpan di tingkat modul, jadi tetap berjalan saat pindah layar, dan waktunya
// masuk statistik. Selama sesi terkunci berjalan, proses utama mengabaikan kirimannya supaya tidak dihitung dua kali.
export interface TimerPhase {
  label: string
  ms: number
  /** Waktu fokus (dihitung sebagai belajar), bukan istirahat. */
  focus: boolean
}
export type TimerMode = 'pomodoro' | 'exam' | 'bebas'
export interface TimerState {
  mode: TimerMode
  /** Id simulasi ujian, atau '' untuk mode lain. */
  id: string
  subject: string
  phases: TimerPhase[]
  idx: number
  running: boolean
  elapsed: number
  /** Blok fokus yang selesai sejak timer dipasang. */
  rounds: number
}

const min = (m: number) => m * 60_000
export const pomodoro = (focus = PROFILE.timers.pomodoro.focus, rest = PROFILE.timers.pomodoro.rest): TimerPhase[] => [
  { label: t('Fokus'), ms: min(focus), focus: true },
  { label: t('Istirahat'), ms: min(rest), focus: false }
]
const SEND_MS = 20_000
/** Jeda antar-detak sepanjang ini berarti laptop tidur: waktunya tidak dihitung. */
const SLEEP_MS = 60_000

let s: TimerState = { mode: 'pomodoro', id: '', subject: PROFILE.defaults.planSubjects[0], phases: pomodoro(), idx: 0, running: false, elapsed: 0, rounds: 0 }
let last = 0
let unsent = 0
let tick: ReturnType<typeof setInterval> | undefined
const subs = new Set<() => void>()
const set = (p: Partial<TimerState>) => {
  s = { ...s, ...p }
  subs.forEach((f) => f())
}

function flush(): void {
  const ms = Math.round(unsent)
  unsent = 0
  if (ms >= 1000)
    void call<number>('focus:log', s.subject, ms)
      .then((ok) => ok && window.dispatchEvent(new Event('fortress:focus')))
      .catch(() => undefined)
}

function step(): void {
  const now = performance.now()
  const dt = now - last
  last = now
  if (dt > SLEEP_MS) return timer.pause()
  const phase = s.phases[s.idx]
  const left = s.mode === 'bebas' ? Infinity : phase.ms - s.elapsed
  if (phase.focus) unsent += Math.min(dt, left)
  if (unsent >= SEND_MS) flush()
  if (dt < left) return set({ elapsed: s.elapsed + dt })
  // Bagian ini selesai.
  if (phase.focus) flush()
  if (s.mode === 'pomodoro') {
    ;(phase.focus ? chime : beep)(1)
    set({ idx: (s.idx + 1) % s.phases.length, elapsed: 0, rounds: s.rounds + (phase.focus ? 1 : 0) })
  } else if (s.idx < s.phases.length - 1) {
    beep()
    set({ idx: s.idx + 1, elapsed: 0 })
  } else {
    chime(2)
    stop()
    set({ running: false, elapsed: phase.ms, rounds: s.rounds + 1 })
  }
}
function stop(): void {
  clearInterval(tick)
  tick = undefined
}

export const timer = {
  get: () => s,
  start(): void {
    if (s.running) return
    if (s.mode === 'exam' && s.idx === s.phases.length - 1 && s.elapsed >= s.phases[s.idx].ms) set({ idx: 0, elapsed: 0 })
    last = performance.now()
    stop()
    tick = setInterval(step, 250)
    set({ running: true })
  },
  pause(): void {
    stop()
    flush()
    set({ running: false })
  },
  toggle: () => (s.running ? timer.pause() : timer.start()),
  reset(): void {
    stop()
    flush()
    set({ running: false, idx: 0, elapsed: 0, rounds: 0 })
  },
  skip(): void {
    flush()
    if (s.mode === 'pomodoro') set({ idx: (s.idx + 1) % s.phases.length, elapsed: 0 })
    else if (s.idx < s.phases.length - 1) set({ idx: s.idx + 1, elapsed: 0 })
  },
  load(p: Pick<TimerState, 'mode' | 'phases'> & { id?: string }): void {
    stop()
    flush()
    set({ mode: p.mode, id: p.id ?? '', phases: p.phases, idx: 0, elapsed: 0, running: false, rounds: 0 })
  },
  subject(id: string): void {
    flush()
    set({ subject: id })
  }
}
export function useTimer(): TimerState {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => s
  )
}
/** Sisa waktu bagian ini, atau waktu berjalan di mode bebas. */
export const timerShown = (x: TimerState): number => (x.mode === 'bebas' ? x.elapsed : Math.max(0, x.phases[x.idx].ms - x.elapsed))
export const timerTouched = (x: TimerState): boolean => x.running || x.elapsed > 0 || x.idx > 0
