import { CalendarClock, CalendarDays, ChevronDown, Coffee, Flame, GraduationCap, ListChecks, LogOut, Moon, Pause, Play, Search, ShieldCheck, Square, Sun, Timer as TimerIcon, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LANG, t } from '../../../shared/i18n'
import type { StudySummary } from '../../../shared/ipc'
import { EXIT_TEXT, exitRules } from '../../../shared/exitMode'
import { cap, on, PROFILE, subjectLabel } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { call, IS_DEV_BUILD, IS_WEB } from '../lib/api'
import { useGame } from '../lib/data'
import { timer, timerShown, timerTouched, useTimer } from '../lib/focusTimer'
import { clock, ribuan, timeOnly } from '../lib/format'
import { switchLang } from '../lib/lang'
import { setPrefs, setTheme, useUi } from '../lib/prefs'
import { PostponeBreak } from './PostponeBreak'
import type { Route } from './Sidebar'
import { Badge, Button, cx, Kbd, Progress } from './ui'

export function TopBar({ snap, route, onPlan, onNavigate, onSearch, onExit }: { snap: SessionSnapshot; route: Route; onPlan: () => void; onNavigate: (r: Route) => void; onSearch: () => void; onExit: () => void }) {
  const running = snap.state === 'studying' || snap.state === 'break'
  const block = snap.currentBlock
  const next = snap.nextBlock
  const totalRemaining = Math.max(0, snap.totalMs - snap.elapsedMs)
  const blockLen = block ? block.minutes * snap.minuteMs : 1
  const blockProgress = block ? 1 - snap.blockRemainingMs / blockLen : 0
  const nextAt = Date.now() + snap.blockRemainingMs
  // Istirahat yang disembunyikan: waktunya ikut hilang dari bilah atas, tinggal satu tombol untuk memunculkannya.
  const quiet = !useUi().prefs.breakScreen && snap.state === 'break'
  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-line bg-bg px-4 whitespace-nowrap lg:gap-6 lg:px-6">
      {quiet ? (
        <>
          <Button size="sm" onClick={() => setPrefs({ breakScreen: true })} title={t('Tampilkan waktu dan layar istirahat')} data-testid="break-show">
            <Coffee className="size-3.5" /> {t('Istirahat')} <ChevronDown className="size-3.5 text-muted" />
          </Button>
          <div className="ml-auto flex items-center gap-3">
            <IconButton label={t('Cari (Ctrl+K)')} onClick={onSearch}>
              <Search className="size-4" />
            </IconButton>
            <SessionExit snap={snap} onExit={onExit} />
            <DevExit />
          </div>
        </>
      ) : running && block ? (
        <>
          <div className="flex items-center gap-3">
            {block.kind === 'break' ? (
              <Badge tone="warn">
                <Coffee className="size-3.5" /> {t('Istirahat')}
              </Badge>
            ) : (
              <Badge tone="accent">
                <GraduationCap className="size-3.5" /> <span className="max-w-40 truncate">{subjectLabel(block.skill)}</span>
              </Badge>
            )}
            <span className="tabular text-xl font-semibold" aria-label={t('Sisa waktu blok')}>
              {clock(snap.blockRemainingMs)}
            </span>
          </div>
          <div className="hidden w-44 flex-col gap-1 lg:flex">
            <Progress value={blockProgress} tone={block.kind === 'break' ? 'warn' : 'accent'} />
            <span className="text-xs text-muted">{t('Blok {a} dari {b}', { a: snap.blockIndex + 1, b: snap.plan?.blocks.length })}</span>
          </div>
          <div className="hidden min-w-0 truncate text-xs text-muted xl:block">
            {next ? t('Berikutnya: {blok} · {jam}', { blok: next.kind === 'break' ? t('Istirahat {n} menit', { n: Math.round(next.minutes) }) : t('{subjek} {n} menit', { subjek: subjectLabel(next.skill), n: next.minutes }), jam: timeOnly(nextAt) }) : t('Blok terakhir')}
          </div>
          <div className="ml-auto flex items-center gap-3">
            <GoalChip snap={snap} />
            <TestChip />
            <IconButton label={t('Cari (Ctrl+K)')} onClick={onSearch}>
              <Search className="size-4" />
            </IconButton>
            {block.kind === 'study' && snap.plan?.blocks.some((b, i) => i > snap.blockIndex && b.kind === 'break') && <PostponeMenu snap={snap} />}
            <div className="text-right">
              <p className="text-[11px] leading-4 text-muted">{t('Sisa sesi')}</p>
              <p className="tabular text-sm leading-4 font-semibold">{clock(totalRemaining)}</p>
            </div>
            <SessionExit snap={snap} onExit={onExit} />
            <DevExit />
          </div>
        </>
      ) : snap.state === 'ended' ? (
        <>
          <Badge tone="ok">{t('Waktu habis')}</Badge>
          <span className="text-sm text-muted">{t('Mau keluar atau lanjut belajar?')}</span>
          <div className="ml-auto">
            <DevExit />
          </div>
        </>
      ) : (
        <>
          <button onClick={onSearch} className="flex h-9 min-w-0 flex-1 items-center gap-3 rounded-xl border border-line bg-surface px-3 text-sm text-muted transition-colors hover:border-accent/60 sm:max-w-96" data-testid="search">
            <Search className="size-4 shrink-0" />
            <span className="flex-1 truncate text-left">{t('Cari materi, layar, atau perintah')}</span>
            <span className="hidden md:inline">
              <Kbd>Ctrl K</Kbd>
            </span>
          </button>
          <div className="ml-auto flex items-center gap-1.5 lg:gap-3">
            <TimerPill route={route} onNavigate={onNavigate} />
            <TestChip />
            <GameChips onClick={() => onNavigate('progress')} />
            <span className="flex">
              <LangButton />
              <ThemeButton />
            </span>
            <Button variant="primary" onClick={onPlan} data-testid="topbar-plan" title={t('Rencanakan sesi terkunci')}>
              <ShieldCheck className="size-4" /> <span className="hidden lg:inline">{t('Mulai sesi')}</span>
            </Button>
          </div>
        </>
      )}
    </header>
  )
}

/** Tombol keluar untuk mode yang menyediakannya (lihat exitMode.ts). */
function SessionExit({ snap, onExit }: { snap: SessionSnapshot; onExit: () => void }) {
  if (!exitRules(snap.exitMode).button) return null
  return (
    <Button size="sm" onClick={onExit} title={t('Berhenti sebelum waktunya habis (mode {mode})', { mode: EXIT_TEXT[snap.exitMode].label })} data-testid="exit-session">
      <LogOut className="size-3.5" /> {t('Keluar')}
    </Button>
  )
}

export function IconButton({ label, onClick, children, testid }: { label: string; onClick: () => void; children: React.ReactNode; testid?: string }) {
  return (
    <button onClick={onClick} title={label} aria-label={label} data-testid={testid} className="flex h-9 min-w-9 items-center justify-center rounded-xl px-2 text-muted transition-colors hover:bg-surface-2 hover:text-fg">
      {children}
    </button>
  )
}
function ThemeButton() {
  const { theme } = useUi()
  const dark = theme === 'dark'
  return (
    <IconButton label={dark ? t('Pakai tema terang') : t('Pakai tema gelap')} onClick={() => setTheme(dark ? 'light' : 'dark')} testid="theme-toggle">
      {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
    </IconButton>
  )
}
function LangButton() {
  const other = LANG === 'id' ? 'en' : 'id'
  return (
    <IconButton label={other === 'en' ? 'Switch to English' : 'Ganti ke Bahasa Indonesia'} onClick={() => void switchLang(other)} testid="lang-toggle">
      <span className="text-xs font-semibold uppercase">{LANG}</span>
    </IconButton>
  )
}

/** Streak dan XP hari ini: umpan balik yang selalu terlihat, tanpa mengganggu. */
function GameChips({ onClick }: { onClick: () => void }) {
  const g = useGame()
  if (!g) return null
  return (
    <button onClick={onClick} className="hidden h-9 items-center gap-3 rounded-xl px-2 text-sm font-medium hover:bg-surface-2 md:flex" title={t('Streak {a} hari · {b} XP hari ini', { a: g.streak.current, b: ribuan(g.xpToday) })}>
      <span className={cx('angka flex items-center gap-1', !g.streak.today && 'text-muted')}>
        <Flame className={cx('size-4', g.streak.today ? 'text-orange-400' : 'text-muted')} /> {g.streak.current}
      </span>
      <span className="angka flex items-center gap-1">
        <Zap className="size-4 text-amber-400" /> {ribuan(g.xpToday)}
      </span>
    </button>
  )
}

/** Timer fokus tetap terlihat dan bisa dijeda dari layar mana pun. */
function TimerPill({ route, onNavigate }: { route: Route; onNavigate: (r: Route) => void }) {
  const s = useTimer()
  if (route === 'timer' || !on('timer') || !timerTouched(s)) return null
  return (
    <span className={cx('flex h-9 items-center rounded-xl text-sm font-medium', s.running ? 'bg-accent-soft text-accent-text' : 'bg-surface-2 text-muted')} data-testid="timer-pill">
      <button className="flex h-full items-center gap-2 pl-3" onClick={() => onNavigate('timer')} title={t('Buka Timer')}>
        <TimerIcon className="size-4" /> <span className="tabular">{clock(timerShown(s))}</span>
      </button>
      <button className="flex h-full items-center px-2.5" onClick={timer.toggle} aria-label={s.running ? t('Jeda timer') : t('Lanjutkan timer')}>
        {s.running ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
      </button>
    </span>
  )
}

/** Hitung mundur ke tanggal tes (diatur di Dashboard atau Pengaturan). */
function TestChip() {
  const [s, setS] = useState<StudySummary | null>(null)
  useEffect(() => {
    const load = () => void call<StudySummary>('study:summary').then(setS).catch(() => undefined)
    load()
    const x = setInterval(load, 10 * 60_000)
    window.addEventListener('fortress:study-changed', load)
    return () => {
      clearInterval(x)
      window.removeEventListener('fortress:study-changed', load)
    }
  }, [])
  if (!on('countdown') || !s?.testDate || s.daysLeft == null || s.daysLeft < 0) return null
  return (
    <span className="hidden lg:inline" title={`${cap(PROFILE.terms.exam)} ${s.testDate}`}>
      <Badge tone={s.daysLeft <= 3 ? 'warn' : 'neutral'}>
        <CalendarDays className="size-3.5" /> {s.daysLeft === 0 ? t('{exam} hari ini', { exam: cap(PROFILE.terms.exam) }) : t('H-{n}', { n: s.daysLeft })}
      </Badge>
    </span>
  )
}

/** Progres target sesi (checklist ada di Dashboard). */
function GoalChip({ snap }: { snap: SessionSnapshot }) {
  const total = snap.plan?.goals?.length ?? 0
  const [done, setDone] = useState(0)
  useEffect(() => {
    if (!total) return
    const load = () => void call<{ done: number[] }>('session:goals').then((r) => setDone(r.done.length)).catch(() => undefined)
    load()
    const x = setInterval(load, 5000)
    return () => clearInterval(x)
  }, [total, snap.sessionId])
  if (!total) return null
  return (
    <span className="hidden xl:inline-flex" title={t('Target sesi (centang di Dashboard)')}>
      <Badge tone={done === total ? 'ok' : 'neutral'}>
        <ListChecks className="size-3.5" /> {done}/{total}
      </Badge>
    </span>
  )
}

/** Tombol keluar khusus build dev. Di production, __DEV_BUILD__ = false sehingga cabang ini dihapus. */
function DevExit() {
  if (!IS_DEV_BUILD && !IS_WEB) return null
  return (
    <Button variant="danger" size="sm" onClick={() => call('dev:exit')} data-testid="dev-exit">
      <Square className="size-3.5" /> {IS_WEB ? t('Akhiri demo') : t('DEV: Akhiri')}
    </Button>
  )
}

function PostponeMenu({ snap }: { snap: SessionSnapshot }) {
  const [open, setOpen] = useState(false)
  return (
    <div className="relative">
      <Button size="sm" variant="ghost" onClick={() => setOpen((o) => !o)} aria-expanded={open} title={t('Tunda istirahat')}>
        <CalendarClock className="size-3.5" /> <span className="hidden xl:inline">{t('Tunda istirahat')}</span>
      </Button>
      {open && (
        <div className="animate-in absolute top-10 right-0 z-30 rounded-2xl border border-line bg-surface p-4 whitespace-normal shadow-2xl">
          <PostponeBreak snap={snap} compact onDone={() => setOpen(false)} />
          <p className="mt-2 max-w-72 text-xs text-muted">{t('Istirahat berikutnya mundur, jadi blok belajar yang sekarang lebih panjang.')}</p>
        </div>
      )}
    </div>
  )
}
