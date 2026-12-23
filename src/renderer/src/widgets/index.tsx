import { ArrowRight, Brain, CalendarDays, Check, ChevronRight, CloudRain, Coffee, Flame, Gift, Pause, Pencil, Play, Plus, RotateCcw, ShieldCheck, Snowflake, Sparkles, Trees, Volume2, Waves, Wind, Zap } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { LOCALE, num, t } from '../../../shared/i18n'
import type { SessionSnapshot } from '../../../shared/types'
import type { WidgetSize } from '../../../shared/widgets'
import type { Task } from '../../../shared/ipc'
import { formatHours } from '../../../shared/plan'
import { cap, cleanNumber, on, PROFILE, SCORED_IDS, subjectBar, subjectLabel } from '../../../shared/profile'
import { SKILLS } from '../../../shared/types'
import { Benteng } from '../components/Benteng'
import { BADGE_TONE, confetti } from '../components/Celebrate'
import type { Route } from '../components/Sidebar'
import { Ring } from '../components/Ring'
import { Badge, Button, cx, inputCls, Progress, judul } from '../components/ui'
import { call } from '../lib/api'
import { AMBIENTS, ambient, useAmbient } from '../lib/ambient'
import { studyChanged, type DashData } from '../lib/data'
import { timer, timerShown, useTimer } from '../lib/focusTimer'
import { clock, dateTime, dayLabel, minutesLabel, ribuan, VIOLATION_LABEL } from '../lib/format'
import { profileIcon } from '../lib/icons'
import { sfx } from '../lib/sound'
import { useNow } from '../lib/useSession'

export interface WidgetProps {
  d: DashData
  snap: SessionSnapshot
  size: WidgetSize
  go: (r: Route) => void
  open: (rel: string) => void
  plan: () => void
}
type Props = WidgetProps

/** Kerangka widget: judul kecil, isi, dan aksi di kanan. */
function Frame({ title, icon, action, children, className, flush }: { title?: ReactNode; icon?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx('kartu flex h-full flex-col overflow-hidden', className)}>
      {title && (
        <header className="flex h-11 shrink-0 items-center gap-2 px-5 pt-2 text-xs font-medium text-muted">
          {icon}
          <h2 className="min-w-0 flex-1 truncate">{judul(title)}</h2>
          {action}
        </header>
      )}
      <div className={cx('min-h-0 flex-1', !flush && (title ? 'px-5 pb-4' : 'p-5'))}>{children}</div>
    </section>
  )
}
/** Widget angka: seluruh kartunya bisa diklik. */
function Stat({ title, icon, value, sub, onClick, testid, className, children }: { title: string; icon: ReactNode; value: ReactNode; sub?: ReactNode; onClick?: () => void; testid?: string; className?: string; children?: ReactNode }) {
  const body = (
    <>
      <span className="kepala flex w-full items-center gap-2 text-xs font-medium text-muted">
        {icon}
        <span className="truncate">{title}</span>
        {onClick && <ChevronRight className="ml-auto size-3.5 opacity-50" />}
      </span>
      <span className="angka mt-auto block truncate text-[26px] leading-8 font-semibold">{value}</span>
      <span className="mt-0.5 block w-full truncate text-xs text-muted">{sub}</span>
      {children}
    </>
  )
  const cls = cx('kartu flex h-full w-full flex-col items-start p-5 text-left', className)
  return onClick ? (
    <button className={cls} onClick={onClick} data-testid={testid}>
      {body}
    </button>
  ) : (
    <section className={cls}>{body}</section>
  )
}
const ico = 'size-4 shrink-0'
const wide = (s: WidgetSize) => s[0] !== '1'
const tall = (s: WidgetSize) => s[2] !== '1'

// ---------------------------------------------------------------- progres

function Hari({ d, snap, size, plan, go }: Props) {
  const g = d.game
  const running = snap.state === 'studying' || snap.state === 'break'
  const v = g.todayMinutes / g.goalMin
  const left = Math.max(0, g.goalMin - g.todayMinutes)
  const [head, body] = running
    ? [snap.state === 'break' ? t('Sedang istirahat') : t('Sesi sedang berjalan'), t('Sisa blok {waktu}', { waktu: clock(snap.blockRemainingMs) })]
    : v >= 1
      ? [t('Target hari ini tercapai'), t('Semua di atas ini bonus. Istirahat juga bagian dari belajar.')]
      : g.todayMinutes > 0
        ? [t('{n} menit lagi', { n: left }), t('Kamu sudah mulai. Bagian tersulitnya sudah lewat.')]
        : [t('Mulai dari satu langkah'), t('Lima belas menit pertama yang paling menentukan.')]
  const big = tall(size) && wide(size)
  return (
    <section className={cx('kartu-aksen relative flex h-full overflow-hidden', big ? 'items-center gap-6 p-7 max-sm:flex-col max-sm:justify-center max-sm:gap-3 max-sm:p-4 max-sm:text-center' : tall(size) ? 'flex-col items-center justify-between p-5 text-center' : 'items-center gap-5 px-6')}>
      <Ring value={v} size={big ? 148 : tall(size) ? 116 : 96} width={big ? 12 : 9} tone="#fff" track="rgb(255 255 255 / 0.22)" label={t('{a} dari {b} menit hari ini', { a: g.todayMinutes, b: g.goalMin })}>
        <span className={cx('angka font-semibold', big ? 'text-[34px] leading-9' : 'text-2xl')}>{g.todayMinutes}</span>
        <span className="text-[11px] opacity-80">{t('dari {n} mnt', { n: g.goalMin })}</span>
      </Ring>
      <div className={cx('min-w-0 flex-1', big && 'max-sm:flex-none')}>
        <p className={cx('font-semibold', big ? 'text-xl' : 'text-base')}>{head}</p>
        {(big || !tall(size)) && <p className={cx('mt-1 text-sm opacity-85', big ? 'max-sm:hidden' : 'line-clamp-1')}>{body}</p>}
        {!running && snap.state === 'idle' && (
          <div className={cx('mt-4 flex flex-wrap gap-2', big ? 'max-sm:mt-2 max-sm:justify-center' : 'mt-3', tall(size) && !wide(size) && 'justify-center')}>
            <button onClick={plan} data-testid="plan-session" className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-4 text-sm font-semibold text-slate-900 transition-transform active:scale-[0.98]">
              <ShieldCheck className="size-4" /> {t('Belajar terkunci')}
            </button>
            {on('timer') && big && (
              <button onClick={() => (timer.start(), go('timer'))} className="inline-flex h-10 items-center gap-2 rounded-xl bg-white/15 px-4 text-sm font-medium transition-colors hover:bg-white/25 max-sm:hidden">
                <Play className="size-4" /> {t('Fokus biasa')}
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  )
}

export function QuestList({ d, go, compact }: { d: DashData; go: (r: Route) => void; compact?: boolean }) {
  const [gain, setGain] = useState<{ id: string; xp: number } | null>(null)
  const [busy, setBusy] = useState(false)
  const take = async (id: string, ch: 'game:claim' | 'game:chest') => {
    if (busy) return
    setBusy(true)
    try {
      const r = await call<{ xp: number }>(ch, ...(ch === 'game:claim' ? [id] : []))
      sfx('hadiah')
      setGain({ id, xp: r.xp })
      if (ch === 'game:chest') confetti()
      studyChanged()
      setTimeout(() => setGain((g) => (g?.id === id ? null : g)), 1200)
    } catch {
      studyChanged()
    } finally {
      setBusy(false)
    }
  }
  const { quests, chest } = d.game
  const claimed = quests.filter((q) => q.claimed).length
  return (
    <div className="flex h-full flex-col gap-2">
      <ul className="flex flex-1 flex-col justify-between gap-1.5">
        {quests.map((q) => {
          const Icon = profileIcon(q.icon)
          return (
            <li key={q.id} className={cx('relative flex min-h-0 flex-1 items-center gap-3 rounded-xl px-3', q.done && !q.claimed ? 'bg-accent-soft' : 'bg-surface-2/60')}>
              <Icon className={cx(ico, q.claimed ? 'text-ok' : 'text-accent-text')} />
              <button className="min-w-0 flex-1 text-left" onClick={() => go(q.route)} disabled={q.done}>
                <span className={cx('block truncate text-sm font-medium', q.claimed && 'text-muted line-through')}>{q.label}</span>
                {!q.claimed && <Progress value={q.progress / q.target} className="mt-1.5 h-1.5" tone={q.done ? 'ok' : 'accent'} />}
              </button>
              {q.claimed ? (
                <Check className="size-4 text-ok" aria-label={t('Selesai')} />
              ) : q.done ? (
                <Button size="sm" variant="primary" onClick={() => take(q.id, 'game:claim')} data-testid="claim">
                  +30 XP
                </Button>
              ) : (
                <span className="angka shrink-0 text-xs text-muted">
                  {q.progress}/{q.target}
                </span>
              )}
              {gain?.id === q.id && <span className="melayang absolute right-6 -top-1 text-sm font-semibold text-accent-text">+{gain.xp} XP</span>}
            </li>
          )
        })}
      </ul>
      <button
        onClick={() => take('peti', 'game:chest')}
        disabled={!chest.ready || chest.opened}
        data-testid="chest"
        className={cx('relative flex h-11 shrink-0 items-center gap-3 rounded-xl px-3 text-sm', chest.ready && !chest.opened ? 'denyut bg-amber-500 font-semibold text-slate-950' : 'bg-surface-2/60 text-muted')}
      >
        <Gift className={ico} />
        <span className="truncate">{chest.opened ? t('Peti hari ini sudah dibuka. Sampai besok!') : chest.ready ? t('Buka peti hadiah') : compact ? t('Peti {a}/3', { a: claimed }) : t('Ambil 3 misi untuk membuka peti ({a}/3)', { a: claimed })}</span>
        {gain?.id === 'peti' && <span className="melayang absolute right-6 -top-1 text-base font-bold text-warn">+{gain.xp} XP</span>}
      </button>
    </div>
  )
}
function Misi({ d, go, size }: Props) {
  return (
    <Frame title={t('Misi harian')} icon={<Sparkles className={ico} />} action={<span className="angka">{t('{n} XP hari ini', { n: ribuan(d.game.xpToday) })}</span>}>
      <QuestList d={d} go={go} compact={!wide(size)} />
    </Frame>
  )
}

function BentengW({ d, size, go }: Props) {
  const f = d.game.fortress
  const small = !tall(size)
  return (
    <button onClick={() => go('progress')} className="kartu relative block h-full w-full overflow-hidden text-left">
      <Benteng stage={f.stage} label={t('Benteng tahap {n}: {nama}', { n: f.stage, nama: f.name })} className="absolute inset-0 size-full" />
      <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-5 pt-8 pb-3 text-white">
        <span className="block truncate text-sm font-semibold">{f.name}</span>
        {!small && <span className="block truncate text-xs opacity-90">{f.next ? t('{a} jam lagi ke tahap berikutnya', { a: num(Math.max(0.1, f.next - f.hours).toFixed(1)) }) : t('Tahap tertinggi')}</span>}
      </span>
    </button>
  )
}

function Level({ d, size, go }: Props) {
  const g = d.game
  return (
    <button className="kartu flex h-full w-full items-center gap-4 p-5 text-left" onClick={() => go('progress')}>
      <Ring value={g.levelXp / g.levelNeed} size={wide(size) ? 96 : 76} width={8} label={t('Level {n}', { n: g.level })}>
        <span className="angka text-2xl font-semibold">{g.level}</span>
      </Ring>
      <span className="min-w-0">
        <span className="block text-xs text-muted">{t('Level')}</span>
        <span className="block truncate text-base font-semibold">{g.title}</span>
        <span className="angka block truncate text-xs text-muted">{wide(size) ? t('{a} XP lagi ke level {b}', { a: ribuan(g.levelNeed - g.levelXp), b: g.level + 1 }) : `${ribuan(g.levelXp)}/${ribuan(g.levelNeed)} XP`}</span>
      </span>
    </button>
  )
}

function Streak({ d, size }: Props) {
  const s = d.game.streak
  const days = d.game.week
  return (
    <Stat
      title={t('Streak')}
      icon={<Flame className={cx(ico, s.current > 0 && 'text-orange-400')} />}
      value={
        <span className="flex items-center gap-3">
          {t('{n} hari', { n: s.current })}
          {s.freezes > 0 && (
            <span className="flex items-center gap-1 text-xs font-medium text-sky-400 light:text-sky-700" title={t('Pelindung: satu hari terlewat tidak memutus streak')}>
              <Snowflake className="size-3.5" />
              {s.freezes}
            </span>
          )}
        </span>
      }
      sub={s.today ? t('Hari ini aman') : s.current ? t('10 menit atau 10 kartu untuk menjaganya') : t('Belajar 10 menit untuk menyalakannya')}
    >
      {wide(size) && (
        <span className="absolute top-5 right-5 flex gap-1.5">
          {days.map((x) => (
            <span key={x.day} title={dayLabel(x.day)} className={cx('size-3 rounded-full', x.minutes >= 10 || x.cards >= 10 ? 'bg-orange-400' : 'bg-surface-2')} />
          ))}
        </span>
      )}
    </Stat>
  )
}

const dayName = (day: string, long = false) => new Date(day + 'T12:00:00').toLocaleDateString(LOCALE, { weekday: long ? 'long' : 'short' })

/** Batang per hari dengan garis target. Angka tiap hari muncul saat disorot dan terbaca pembaca layar. */
export function WeekBars({ week, goal, className }: { week: Array<{ day: string; minutes: number }>; goal: number; className?: string }) {
  const max = Math.max(goal * 1.15, ...week.map((w) => w.minutes), 1)
  const [hover, setHover] = useState<number | null>(null)
  return (
    <div className={cx('relative flex h-full flex-col', className)}>
      <div className="relative flex flex-1 items-end gap-2 border-b border-line">
        <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-muted/50" style={{ bottom: `${(goal / max) * 100}%` }}>
          <span className="absolute right-0 -top-4 text-[10px] text-muted">{t('target {n}', { n: goal })}</span>
        </div>
        {week.map((w, i) => (
          <div key={w.day} className="group relative flex h-full flex-1 items-end justify-center" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
            <div role="img" aria-label={`${dayName(w.day, true)}: ${minutesLabel(w.minutes)}`} className={cx('w-full max-w-7 rounded-t transition-[height] duration-500', w.minutes >= goal ? 'bg-accent' : 'bg-accent/45', hover != null && hover !== i && 'opacity-50')} style={{ height: `${Math.max(w.minutes ? 3 : 0, (w.minutes / max) * 100)}%` }} />
            {hover === i && <span className="absolute -top-1 z-10 -translate-y-full rounded-lg bg-fg px-2 py-1 text-xs whitespace-nowrap text-bg shadow-lg">{minutesLabel(w.minutes)}</span>}
          </div>
        ))}
      </div>
      <div className="mt-1.5 flex gap-2 text-center text-[11px] text-muted">
        {week.map((w, i) => (
          <span key={w.day} className={cx('flex-1', i === week.length - 1 && 'font-semibold text-fg')}>
            {i === week.length - 1 ? t('Hari ini') : dayName(w.day)}
          </span>
        ))}
      </div>
    </div>
  )
}
function Minggu({ d }: Props) {
  const total = d.game.week.reduce((s, w) => s + w.minutes, 0)
  return (
    <Frame title={t('7 hari terakhir')} icon={<ChartIcon />} action={<span className="angka font-semibold text-fg">{minutesLabel(total)}</span>}>
      <WeekBars week={d.game.week} goal={d.game.goalMin} className="pt-4" />
    </Frame>
  )
}
const ChartIcon = profileIconEl('chart')
function profileIconEl(name: string) {
  const I = profileIcon(name)
  return () => <I className={ico} />
}

export function Heatmap({ days }: { days: Array<{ day: string; minutes: number }> }) {
  // 12 kolom (minggu) × 7 baris (hari): satu warna, makin jauh dari latar makin lama (terang di tema gelap, tua di tema terang).
  const level = (m: number) => (m === 0 ? 'bg-surface-2' : m < 30 ? 'bg-brand-200 dark:bg-brand-900' : m < 90 ? 'bg-brand-400 dark:bg-brand-700' : m < 180 ? 'bg-brand-600 dark:bg-brand-500' : 'bg-brand-900 dark:bg-brand-300')
  const pad = (new Date(days[0].day + 'T12:00:00').getDay() + 6) % 7
  const cells = [...(Array(pad).fill(null) as null[]), ...days]
  const weeks: Array<typeof cells> = []
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7))
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex gap-1.5" role="img" aria-label={t('Peta menit belajar per hari, 12 minggu')}>
        <div className="mr-1 flex flex-col gap-1.5 text-[10px] text-muted">
          {[1, 0, 3, 0, 5, 0, 7].map((x, i) => (
            <span key={i} className="flex h-[22px] items-center">
              {x ? dayName(`2024-01-0${x}`) : ''}
            </span>
          ))}
        </div>
        {weeks.map((w, i) => (
          <div key={i} className="flex min-w-0 flex-1 flex-col gap-1.5">
            {w.map((x, j) => (x ? <div key={j} title={`${new Date(x.day + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'long' })}: ${minutesLabel(x.minutes)}`} className={cx('h-[22px] rounded-[5px]', level(x.minutes))} /> : <div key={j} className="h-[22px]" />))}
          </div>
        ))}
      </div>
      <div className="flex items-center gap-1.5 text-[11px] text-muted">
        {t('Sedikit')}
        {[0, 20, 60, 120, 200].map((m) => (
          <span key={m} className={cx('size-3 rounded', level(m))} />
        ))}
        {t('Banyak')}
      </div>
    </div>
  )
}
function Aktivitas({ d }: Props) {
  return (
    <Frame title={t('12 minggu terakhir')} icon={<CalendarDays className={ico} />}>
      <Heatmap days={d.stats.heatmap} />
    </Frame>
  )
}

export function SubjectBars({ d }: { d: DashData }) {
  const m = d.stats.skillMinutes
  // Subjek yang sudah dihapus dari profil tetap terlihat selama punya waktu belajar.
  const all = [...SKILLS, ...Object.keys(m).filter((k) => !SKILLS.includes(k) && m[k] > 0)]
  const max = Math.max(1, ...all.map((s) => m[s]))
  return (
    <ul className="flex flex-col gap-3">
      {all.map((s) => (
        <li key={s}>
          <div className="flex justify-between gap-3 text-xs">
            <span className="truncate">{subjectLabel(s)}</span>
            <span className="angka shrink-0 text-muted">
              {t('{n} jam', { n: formatHours(m[s]) })} · {t('{n} minggu ini', { n: formatHours(d.stats.skillMinutesWeek[s]) })}
            </span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded bg-surface-2">
            <div className="h-full rounded" style={{ width: `${(m[s] / max) * 100}%`, background: subjectBar(s) }} />
          </div>
        </li>
      ))}
    </ul>
  )
}
function Subjek({ d }: Props) {
  return (
    <Frame title={t('Waktu per {subjek}', { subjek: PROFILE.terms.subject })} icon={<ChartIcon />}>
      <div className="h-full overflow-y-auto pr-1">
        <SubjectBars d={d} />
      </div>
    </Frame>
  )
}

function Lencana({ d, size, go }: Props) {
  const got = d.game.badges.filter((b) => b.at != null).sort((a, b) => b.at! - a.at!)
  const near = d.game.badges.filter((b) => b.at == null).sort((a, b) => b.progress / b.target - a.progress / a.target)
  const n = tall(size) ? 4 : 1
  return (
    <Frame title={t('Lencana')} icon={<Sparkles className={ico} />} action={<button className="hover:text-fg" onClick={() => go('progress')}>{t('{a} dari {b}', { a: got.length, b: d.game.badges.length })}</button>}>
      <ul className="flex h-full flex-col justify-center gap-3">
        {[...got.slice(0, tall(size) ? 2 : 0), ...near].slice(0, n).map((b) => {
          const Icon = profileIcon(b.icon)
          return (
            <li key={b.id} className="flex items-center gap-3">
              <span className={cx('flex size-10 shrink-0 items-center justify-center rounded-xl', b.at ? BADGE_TONE[b.tone] : 'bg-surface-2 text-muted')}>
                <Icon className="size-5" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex justify-between gap-2 text-sm font-medium">
                  <span className="truncate">{b.name}</span>
                  {!b.at && <span className="angka shrink-0 text-xs font-normal text-muted">{b.progress}/{b.target}</span>}
                </span>
                {b.at ? <span className="block truncate text-xs text-muted">{b.desc}</span> : <Progress value={b.progress / b.target} className="mt-1.5 h-1.5" />}
              </span>
            </li>
          )
        })}
      </ul>
    </Frame>
  )
}

// ---------------------------------------------------------------- belajar

function Ulasan({ d, go }: Props) {
  const s = d.study
  const n = s.dueCards + s.newCards
  return <Stat title={t('Ulasan hari ini')} icon={<Brain className={ico} />} testid="strip-review" onClick={() => go('review')} value={n ? t('{n} kartu', { n }) : t('Beres')} sub={t('{a} jatuh tempo · {b} baru', { a: s.dueCards, b: s.newCards })} />
}
function KilatW({ d, go }: Props) {
  return (
    <button onClick={() => go('kilat')} data-testid="w-kilat" className="kartu group flex h-full w-full flex-col items-start p-5 text-left">
      <span className="kepala flex w-full items-center gap-2 text-xs font-medium text-muted">
        <Zap className={cx(ico, 'text-amber-400')} /> {t('Kilat')}
        <ArrowRight className="ml-auto size-4 text-accent-text transition-transform group-hover:translate-x-1" />
      </span>
      <span className="mt-auto block text-base font-semibold">{t('Main satu ronde')}</span>
      <span className="mt-0.5 block w-full truncate text-xs text-muted">{d.game.today.rounds ? t('{n} ronde hari ini', { n: d.game.today.rounds }) : t('12 kartu, sekitar 2 menit')}</span>
    </button>
  )
}
const TYPE: Record<string, string> = { pdf: 'PDF', video: 'Video', 'video-ts': 'Video', audio: 'Audio', html: 'HTML', text: t('Teks') }
function Materi({ d, size, open, go }: Props) {
  const list = d.recent.slice(0, tall(size) ? 5 : 2)
  return (
    <Frame title={t('Lanjutkan materi')} icon={<BookIcon />} action={<button className="hover:text-fg" onClick={() => go('library')}>{t('Semua')}</button>}>
      {list.length === 0 ? (
        <Empty text={t('Materi yang kamu buka akan muncul di sini.')} action={<Button size="sm" onClick={() => go('library')}>{t('Buka Materi')}</Button>} />
      ) : (
        <ul className="-mx-2 flex flex-col">
          {list.map((r) => {
            const p = r.completed ? 1 : r.duration > 0 ? r.position / r.duration : 0
            return (
              <li key={r.path}>
                <button onClick={() => open(r.path)} className="flex w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-surface-2">
                  <Badge className="w-12 shrink-0 justify-center">{TYPE[r.type ?? ''] ?? '?'}</Badge>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{r.name}</span>
                    {p > 0 && !r.completed && <Progress value={p} className="mt-1 h-1" />}
                  </span>
                  {r.completed && <Check className="size-4 shrink-0 text-ok" aria-label={t('Selesai')} />}
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </Frame>
  )
}
const BookIcon = profileIconEl('book')

export function Empty({ text, action }: { text: string; action?: ReactNode }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
      <p className="max-w-60 text-sm text-muted">{text}</p>
      {action}
    </div>
  )
}

function Ujian({ d }: Props) {
  const s = d.study
  const [edit, setEdit] = useState(false)
  const [date, setDate] = useState(s.testDate ?? '')
  const [err, setErr] = useState<string | null>(null)
  const save = async (v: string | null) => {
    try {
      await call('settings:update', 'testDate', v)
      setErr(null)
      setEdit(false)
      studyChanged()
    } catch (e) {
      setErr((e as Error).message)
    }
  }
  const name = t('Tanggal {exam}', { exam: PROFILE.terms.exam })
  if (!s.testDate || edit)
    return (
      <Frame title={name} icon={<CalendarDays className={ico} />}>
        <form
          className="flex h-full flex-col justify-end gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            void save(date || null)
          }}
        >
          <input type="date" className={inputCls + ' h-9!'} value={date} onChange={(e) => setDate(e.target.value)} aria-label={name} data-testid="test-date" />
          <div className="flex gap-1">
            <Button size="sm" type="submit" variant="primary" disabled={!date}>
              {t('Simpan')}
            </Button>
            {s.testDate && (
              <Button size="sm" type="button" variant="ghost" onClick={() => void save(null)}>
                {t('Hapus')}
              </Button>
            )}
            {err && <span className="truncate text-xs text-danger">{err}</span>}
          </div>
        </form>
      </Frame>
    )
  const dl = s.daysLeft ?? 0
  return (
    <section className={cx('kartu relative flex h-full flex-col p-5', dl >= 0 && dl <= 3 && 'border-amber-500/50!')}>
      <span className="flex items-center gap-2 text-xs font-medium text-muted">
        <CalendarDays className={ico} /> <span className="truncate">{cap(PROFILE.terms.exam)}</span>
        <button className="ml-auto rounded p-1 hover:text-fg" aria-label={t('Ubah tanggal {exam}', { exam: PROFILE.terms.exam })} onClick={() => setEdit(true)}>
          <Pencil className="size-3.5" />
        </button>
      </span>
      <span className="angka mt-auto text-[26px] leading-8 font-semibold">{dl > 0 ? t('{dl} hari lagi', { dl }) : dl === 0 ? t('Hari ini!') : t('Sudah lewat')}</span>
      <span className="truncate text-xs text-muted">{new Date(s.testDate + 'T00:00:00').toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </section>
  )
}
function Nilai({ d, go }: Props) {
  const s = d.study
  const sub =
    s.overall == null
      ? t('Target {n} · catat hasil latihan dulu', { n: num(s.targetBand) })
      : s.overall >= s.targetBand
        ? t('Target {targetBand} tercapai', { targetBand: num(s.targetBand) })
        : t('Target {a} · kurang {b}', { a: num(s.targetBand), b: num(cleanNumber(s.targetBand - s.overall)) })
  return <Stat title={t('Perkiraan {score}', { score: PROFILE.terms.score })} icon={<ChartIcon />} onClick={() => go('evaluate')} value={s.overall == null ? '–' : num(s.overall)} sub={SCORED_IDS.length ? sub : ''} />
}
function Pola({ d, go }: Props) {
  const s = d.study
  const top = s.topPatterns[0]
  return <Stat title={t('Kesalahan minggu ini')} icon={<BugIcon />} onClick={() => go('evaluate')} value={s.mistakesWeek} sub={top ? t('Terbanyak: {key} ({count}×)', { key: top.key, count: top.count }) : t('{mistakesTotal} total tercatat', { mistakesTotal: s.mistakesTotal })} />
}
const BugIcon = profileIconEl('bug')

function Tugas({ d, go }: Props) {
  const [title, setTitle] = useState('')
  const act = async (p: Promise<Task[]>) => {
    await p.catch(() => undefined)
    studyChanged()
  }
  const open = d.tasks.filter((x) => !x.doneAt)
  const today = d.study.today
  return (
    <Frame title={t('Tugas')} icon={<ListIcon />} action={<button className="hover:text-fg" onClick={() => go('tasks')}>{t('{n} belum selesai', { n: open.length })}</button>}>
      <div className="flex h-full flex-col gap-2">
        <ul className="-mx-2 min-h-0 flex-1 overflow-y-auto">
          {open.length === 0 && <li className="flex h-full items-center justify-center text-sm text-muted">{t('Tidak ada tugas. Tulis satu di bawah.')}</li>}
          {open.slice(0, 12).map((x) => (
            <li key={x.id}>
              <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-1.5 text-sm hover:bg-surface-2">
                <input
                  type="checkbox"
                  className="size-4 shrink-0 accent-brand-500"
                  checked={false}
                  onChange={() => {
                    sfx('benar')
                    void act(call('task:done', x.id, true))
                  }}
                />
                <span className="min-w-0 flex-1 truncate">{x.title}</span>
                {x.due && <span className={cx('shrink-0 text-xs', x.due < today ? 'text-danger' : x.due === today ? 'text-warn' : 'text-muted')}>{x.due === today ? t('hari ini') : new Date(x.due + 'T12:00:00').toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' })}</span>}
              </label>
            </li>
          ))}
        </ul>
        <form
          className="flex shrink-0 gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            if (!title.trim()) return
            void act(call('task:add', { title, subject: '', due: null }))
            setTitle('')
          }}
        >
          <input className={inputCls + ' h-9!'} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('Tugas baru…')} aria-label={t('Tugas baru')} maxLength={200} data-testid="w-task" />
          <Button size="sm" type="submit" className="h-9" aria-label={t('Tambah tugas')} disabled={!title.trim()}>
            <Plus className="size-4" />
          </Button>
        </form>
      </div>
    </Frame>
  )
}
const ListIcon = profileIconEl('list')

export const SESSION_STATUS: Record<string, { label: string; tone: 'ok' | 'accent' | 'danger' | 'neutral' | 'warn' }> = {
  active: { label: t('Berjalan'), tone: 'accent' },
  completed: { label: t('Selesai'), tone: 'ok' },
  exited: { label: t('Selesai'), tone: 'ok' },
  stopped: { label: t('Keluar lebih awal'), tone: 'neutral' },
  emergency: { label: t('Darurat'), tone: 'danger' },
  aborted: { label: t('Dihentikan'), tone: 'danger' }
}
function Sesi({ d, size, plan, go }: Props) {
  const s = d.stats
  const n = tall(size) ? 6 : 2
  return (
    <Frame title={t('Sesi & pelanggaran terbaru')} icon={<ShieldCheck className={ico} />} action={<button className="hover:text-fg" onClick={() => go('history')}>{t('Riwayat')}</button>}>
      {s.recentSessions.length + s.recentViolations.length === 0 ? (
        <Empty text={t('Sesi terkunci pertamamu akan tercatat di sini.')} action={<Button size="sm" onClick={plan}>{t('Rencanakan sesi')}</Button>} />
      ) : (
        <ul className="-mx-2 flex flex-col text-sm">
          {s.recentViolations.slice(0, tall(size) ? 2 : 1).map((v) => (
            <li key={v.ts} className="flex items-center gap-3 rounded-xl px-2 py-1.5 text-danger">
              <Badge tone="danger">{t('Pelanggaran')}</Badge>
              <span className="min-w-0 flex-1 truncate">{VIOLATION_LABEL[v.kind] ?? v.kind}</span>
              <span className="shrink-0 text-xs">{dateTime(v.ts)}</span>
            </li>
          ))}
          {s.recentSessions.slice(0, n - Math.min(tall(size) ? 2 : 1, s.recentViolations.length)).map((x) => (
            <li key={x.id} className="flex items-center gap-3 rounded-xl px-2 py-1.5">
              <Badge tone={SESSION_STATUS[x.status]?.tone ?? 'neutral'}>{SESSION_STATUS[x.status]?.label ?? x.status}</Badge>
              <span className="min-w-0 flex-1 truncate">{minutesLabel(x.plannedMinutes)}</span>
              <span className="shrink-0 text-xs text-muted">{dateTime(x.createdAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </Frame>
  )
}

// ---------------------------------------------------------------- alat

function TimerW({ go }: Props) {
  const s = useTimer()
  const phase = s.phases[s.idx]
  return (
    <section className="kartu flex h-full flex-col p-5">
      <button className="flex items-center gap-2 text-left text-xs font-medium text-muted hover:text-fg" onClick={() => go('timer')}>
        {phase.focus ? <Brain className={ico} /> : <Coffee className={ico} />} <span className="truncate">{s.mode === 'bebas' ? t('Fokus bebas') : phase.label}</span>
        <ChevronRight className="ml-auto size-3.5 opacity-50" />
      </button>
      <div className="mt-auto flex items-center gap-2">
        <span className="angka flex-1 text-[30px] leading-9 font-semibold">{clock(timerShown(s))}</span>
        {(s.elapsed > 0 || s.idx > 0) && (
          <button className="flex size-9 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-fg" onClick={timer.reset} aria-label={t('Ulang dari awal')}>
            <RotateCcw className="size-4" />
          </button>
        )}
        <button className="flex size-11 items-center justify-center rounded-full bg-accent-strong text-white transition-transform active:scale-95" onClick={timer.toggle} aria-label={s.running ? t('Jeda timer') : t('Mulai timer')}>
          {s.running ? <Pause className="size-5" /> : <Play className="size-5" />}
        </button>
      </div>
    </section>
  )
}

const SOUND_ICON: Record<string, typeof Waves> = { hujan: CloudRain, ombak: Waves, angin: Wind, api: Flame, derau: Volume2 }
export function SoundPicker({ compact }: { compact?: boolean }) {
  const a = useAmbient()
  return (
    <div className="flex flex-col gap-3">
      <div className={cx('grid gap-1.5', compact ? 'grid-cols-6' : 'grid-cols-3 @md:grid-cols-6')}>
        {AMBIENTS.map((x) => {
          const Icon = SOUND_ICON[x.icon] ?? Trees
          const active = a.playing === x.id
          return (
            <button key={x.id} onClick={() => ambient.toggle(x.id)} aria-pressed={active} title={x.label} aria-label={x.label} className={cx('flex items-center justify-center gap-2 rounded-xl text-xs transition-colors', compact ? 'h-9' : 'h-16 flex-col', active ? 'bg-accent-strong text-white' : 'bg-surface-2 text-muted hover:text-fg')}>
              <Icon className="size-4" />
              {!compact && x.label}
            </button>
          )
        })}
      </div>
      <input type="range" min={0} max={1} step={0.05} value={a.volume} onChange={(e) => ambient.volume(Number(e.target.value))} onPointerUp={() => ambient.volume(a.volume, true)} aria-label={t('Volume suara fokus')} className="h-1.5 w-full accent-brand-500" />
    </div>
  )
}
function Suara() {
  const a = useAmbient()
  return (
    <Frame title={a.playing ? AMBIENTS.find((x) => x.id === a.playing)!.label : t('Suara fokus')} icon={<Waves className={ico} />}>
      <div className="flex h-full flex-col justify-end">
        <SoundPicker compact />
      </div>
    </Frame>
  )
}

export const QUICK_NOTE = 'catatan:1'
function CatatanCepat({ go }: Props) {
  const [text, setText] = useState<string | null>(null)
  const [saved, setSaved] = useState(true)
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const pending = useRef<string | null>(null)
  useEffect(() => void call<{ content: string } | null>('notes:get', QUICK_NOTE).then((n) => setText(n?.content ?? '')), [])
  const save = useCallback(() => {
    if (pending.current == null) return
    const v = pending.current
    pending.current = null
    void call('notes:save', QUICK_NOTE, t('Catatan cepat'), v).then(() => setSaved(true))
  }, [])
  // Berpindah layar sebelum tersimpan: simpan saat itu juga.
  useEffect(
    () => () => {
      clearTimeout(wait.current)
      save()
    },
    [save]
  )
  return (
    <Frame title={t('Catatan cepat')} icon={<PenIcon />} action={<button className="hover:text-fg" onClick={() => go('notes')}>{saved ? t('Tersimpan') : t('Menyimpan…')}</button>}>
      <textarea
        className="selectable size-full resize-none bg-transparent text-sm leading-6 outline-none placeholder:text-muted"
        value={text ?? ''}
        disabled={text == null}
        placeholder={PROFILE.text.placeholders.note}
        aria-label={t('Catatan cepat')}
        onChange={(e) => {
          setText(e.target.value)
          setSaved(false)
          pending.current = e.target.value
          clearTimeout(wait.current)
          wait.current = setTimeout(save, 600)
        }}
      />
    </Frame>
  )
}
const PenIcon = profileIconEl('pen')

function Tautan({ size }: Props) {
  const list = PROFILE.web.quickLinks.slice(0, tall(size) ? 10 : 4)
  return (
    <Frame title={t('Tautan cepat')} icon={<GlobeIcon />}>
      <div className="grid grid-cols-2 gap-1.5">
        {list.map((l) => (
          <button key={l.url} title={l.desc} onClick={() => void call('browser:open', l.url)} className="flex h-9 items-center gap-2 rounded-xl bg-surface-2/60 px-3 text-left text-sm hover:bg-surface-2">
            <span className="flex size-5 shrink-0 items-center justify-center rounded-md bg-accent-soft text-[11px] font-semibold text-accent-text">{l.name[0]}</span>
            <span className="truncate">{l.name}</span>
          </button>
        ))}
      </div>
    </Frame>
  )
}
const GlobeIcon = profileIconEl('globe')

function Jam() {
  const d = new Date(useNow(1000))
  return (
    <section className="kartu flex h-full flex-col justify-center p-5">
      <span className="angka text-[40px] leading-11 font-semibold">{d.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' })}</span>
      <span className="mt-1 truncate text-sm text-muted">{d.toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
    </section>
  )
}

export const WIDGET_VIEW: Record<string, ComponentType<Props>> = {
  hari: Hari, misi: Misi, benteng: BentengW, level: Level, streak: Streak, minggu: Minggu, aktivitas: Aktivitas, subjek: Subjek, lencana: Lencana, ulasan: Ulasan, kilat: KilatW,
  materi: Materi, ujian: Ujian, nilai: Nilai, pola: Pola, tugas: Tugas, sesi: Sesi, timer: TimerW, suara: Suara, catatan: CatatanCepat, tautan: Tautan, jam: Jam
}
