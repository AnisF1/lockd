import { BookOpen, Brain, Clock, Flame, Info, Share2, ShieldCheck, Snowflake, Zap } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { LOCALE, num, t } from '../../../shared/i18n'
import { CHEST_MAX, CHEST_MIN, XP_PER_MINUTE, XP_PER_QUEST, XP_PER_SESSION, XP_RULES } from '../../../shared/game'
import { formatHours } from '../../../shared/plan'
import { PROFILE } from '../../../shared/profile'
import type { SessionSnapshot } from '../../../shared/types'
import { Benteng } from '../components/Benteng'
import { BADGE_TONE } from '../components/Celebrate'
import { Recap } from '../components/Recap'
import { Ring } from '../components/Ring'
import type { Route } from '../components/Sidebar'
import { Button, Card, cx, ErrorState, LoadingState, Progress as Bar } from '../components/ui'
import { useDash } from '../lib/data'
import { minutesLabel, ribuan } from '../lib/format'
import { profileIcon } from '../lib/icons'
import { Heatmap, QuestList, SubjectBars, WeekBars } from '../widgets'

export function Progress({ snap, onNavigate }: { snap: SessionSnapshot; onNavigate: (r: Route) => void }) {
  const { data: d, error, reload } = useDash(`${snap.state}:${snap.sessionId}`)
  const [recap, setRecap] = useState(false)
  if (error && !d) return <ErrorState error={error} onRetry={reload} />
  if (!d) return <LoadingState />
  const g = d.game
  const f = g.fortress
  const got = g.badges.filter((b) => b.at != null)
  const badges = [...got.sort((a, b) => b.at! - a.at!), ...g.badges.filter((b) => b.at == null).sort((a, b) => b.progress / b.target - a.progress / a.target)]
  const total = g.week.reduce((s, w) => s + w.minutes, 0)
  return (
    <div className="@container h-full overflow-auto">
      <div className="mx-auto flex max-w-6xl flex-col gap-6 p-4 sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-title font-semibold tracking-tight">{t('Progres')}</h1>
            <p className="text-sm text-muted">{t('Semua angka di sini dihitung dari belajar beneran, bukan dari lama app dibuka.')}</p>
          </div>
          <Button variant="primary" onClick={() => setRecap(true)} data-testid="open-recap">
            <Share2 className="size-4" /> {t('Rekap minggu ini')}
          </Button>
        </div>

        <div className="grid gap-6 @4xl:grid-cols-5">
          <section className="kartu relative min-h-72 overflow-hidden @4xl:col-span-3">
            <Benteng stage={f.stage} label={t('Benteng tahap {n}: {nama}', { n: f.stage, nama: f.name })} className="absolute inset-0 size-full" />
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-6 pt-14 text-white">
              <p className="text-xs opacity-80">{t('Bentengku · tahap {a} dari {b}', { a: f.stage + 1, b: 10 })}</p>
              <p className="text-xl font-semibold">{f.name}</p>
              <p className="mt-1 text-sm opacity-90">{f.next ? t('{a} jam belajar. {b} jam lagi, bentengmu naik tahap.', { a: num(f.hours.toFixed(1)), b: num(Math.max(0.1, f.next - f.hours).toFixed(1)) }) : t('{a} jam belajar. Bentengmu sudah di tahap paling tinggi.', { a: num(f.hours.toFixed(1)) })}</p>
            </div>
          </section>
          <Card className="@4xl:col-span-2">
            <div className="flex items-center gap-5">
              <Ring value={g.levelXp / g.levelNeed} size={112} width={10} label={t('Level {n}', { n: g.level })}>
                <span className="text-xs text-muted">{t('Level')}</span>
                <span className="angka text-3xl font-semibold">{g.level}</span>
              </Ring>
              <div className="min-w-0">
                <p className="text-xl font-semibold">{g.title}</p>
                <p className="angka text-sm text-muted">{t('{a} dari {b} XP', { a: ribuan(g.levelXp), b: ribuan(g.levelNeed) })}</p>
                <p className="angka text-sm text-muted">{t('{n} XP total', { n: g.xp.toLocaleString(LOCALE) })}</p>
              </div>
            </div>
            <div className="mt-5 h-56">
              <QuestList d={d} go={onNavigate} />
            </div>
          </Card>
        </div>

        <div className="grid grid-cols-2 gap-4 @3xl:grid-cols-4">
          <Tile icon={<Flame className="size-4 text-orange-400" />} label={t('Streak')} value={t('{n} hari', { n: g.streak.current })} sub={t('Terbaik {n} hari', { n: g.life.streakBest })} extra={g.streak.freezes ? <span className="flex items-center gap-1 text-sky-400 light:text-sky-700"><Snowflake className="size-3.5" /> {t('{n} pelindung', { n: g.streak.freezes })}</span> : null} />
          <Tile icon={<Clock className="size-4" />} label={t('Total belajar')} value={t('{n} jam', { n: formatHours(d.stats.totalMinutes) })} sub={t('Paling lama sehari {n}', { n: minutesLabel(g.life.bestDay) })} />
          <Tile icon={<Brain className="size-4" />} label={t('Kartu diulang')} value={g.life.cards.toLocaleString(LOCALE)} sub={t('{n} ronde Blitz', { n: g.life.rounds })} />
          <Tile icon={<ShieldCheck className="size-4" />} label={t('Sesi terkunci')} value={g.life.sessions} sub={d.stats.violations ? t('{n} pelanggaran', { n: d.stats.violations }) : t('Tanpa pelanggaran')} />
        </div>

        <div className="grid gap-6 @4xl:grid-cols-2">
          <Card title={t('7 hari terakhir')} action={<span className="angka text-sm text-muted">{minutesLabel(total)}</span>}>
            <WeekBars week={g.week} goal={g.goalMin} className="h-52! pt-4" />
          </Card>
          <Card title={t('12 minggu terakhir')}>
            <Heatmap days={d.stats.heatmap} />
          </Card>
        </div>

        <Card title={t('Waktu per {subjek}', { subjek: PROFILE.terms.subject })}>
          <SubjectBars d={d} />
        </Card>

        <Card title={t('Badge')} action={<span className="angka text-sm text-muted">{t('{a} dari {b}', { a: got.length, b: g.badges.length })}</span>}>
          <ul className="grid grid-cols-1 gap-3 @xl:grid-cols-2 @4xl:grid-cols-3">
            {badges.map((b) => {
              const Icon = profileIcon(b.icon)
              return (
                <li key={b.id} className={cx('flex items-center gap-4 rounded-2xl border border-line p-3.5', b.at == null && 'bg-surface-2/30')}>
                  <span className={cx('flex size-12 shrink-0 items-center justify-center rounded-2xl', b.at != null ? BADGE_TONE[b.tone] : 'bg-surface-2 text-muted')}>
                    <Icon className="size-6" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{b.name}</span>
                    <span className="block truncate text-xs text-muted">{b.desc}</span>
                    {b.at != null ? <span className="text-xs text-ok">{t('Didapat {tanggal}', { tanggal: new Date(b.at).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short', year: 'numeric' }) })}</span> : <Bar value={b.progress / b.target} className="mt-1.5 h-1.5" />}
                  </span>
                </li>
              )
            })}
          </ul>
        </Card>

        <Card title={<span className="flex items-center gap-2"><Info className="size-4" /> {t('XP-mu dari mana aja')}</span>}>
          <ul className="grid gap-x-8 gap-y-2 text-sm @2xl:grid-cols-2">
            {[
              [Clock, t('Tiap menit fokus'), XP_PER_MINUTE],
              [ShieldCheck, t('Sesi terkunci selesai'), XP_PER_SESSION],
              [Zap, t('Satu ronde Blitz'), XP_RULES.round.xp],
              [Brain, t('Tiap kartu, dobel kalau benar'), XP_RULES.card.xp],
              [BookOpen, t('Catat kesalahan atau nilai'), XP_RULES.mistake.xp],
              [Flame, t('Tiap misi harian'), XP_PER_QUEST]
            ].map(([I, label, v]) => {
              const Icon = I as typeof Clock
              return (
                <li key={label as string} className="flex items-center gap-3">
                  <Icon className="size-4 text-muted" />
                  <span className="flex-1">{label as string}</span>
                  <span className="angka font-medium">+{v as number}</span>
                </li>
              )
            })}
          </ul>
          <p className="mt-4 text-xs text-muted">{t('Peti harian isinya {a}–{b} XP. XP dari kartu, catatan, dan tugas ada batas hariannya, jadi cara paling cepat naik level ya tetap belajar.', { a: CHEST_MIN, b: CHEST_MAX })}</p>
        </Card>
      </div>
      {recap && <Recap d={d} onClose={() => setRecap(false)} />}
    </div>
  )
}

function Tile({ icon, label, value, sub, extra }: { icon: ReactNode; label: string; value: ReactNode; sub: string; extra?: ReactNode }) {
  return (
    <section className="kartu p-5">
      <p className="flex items-center gap-2 text-xs font-medium text-muted">
        {icon} {label}
      </p>
      <p className="angka mt-2 text-2xl font-semibold">{value}</p>
      <p className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted">
        {sub} {extra}
      </p>
    </section>
  )
}
