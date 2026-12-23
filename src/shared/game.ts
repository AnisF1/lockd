import { t } from './i18n'
import { dayKey } from './penalty'
import { addDays, daysBetween } from './study'

// ---------- Motivasi belajar: XP, level, benteng, streak, misi harian, lencana ----------
// Semuanya dihitung dari kegiatan nyata (menit fokus, kartu, catatan) dan murni tanpa efek samping, supaya bisa diuji
// dan dipakai bersama oleh app Windows dan versi web.
// Batas harian pada XP kecil menjaga agar yang menguntungkan tetap belajar, bukan menekan tombol berulang-ulang.

/** Satu baris tabel activity: jumlah dan XP satu jenis kegiatan pada satu hari. */
export interface ActivityRow {
  day: string
  kind: string
  n: number
  xp: number
}

export type ActivityKind = 'card' | 'right' | 'mistake' | 'score' | 'note' | 'task' | 'round' | 'combo' | 'material' | 'chest'

/** XP per kejadian dan batas XP per hari. */
export const XP_RULES: Record<ActivityKind, { xp: number; cap: number }> = {
  card: { xp: 1, cap: 150 },
  right: { xp: 1, cap: 150 },
  mistake: { xp: 10, cap: 100 },
  score: { xp: 10, cap: 50 },
  note: { xp: 10, cap: 10 },
  task: { xp: 5, cap: 50 },
  round: { xp: 15, cap: 60 },
  combo: { xp: 0, cap: 0 },
  material: { xp: 5, cap: 25 },
  chest: { xp: 0, cap: 0 }
}
export const XP_PER_MINUTE = 2
export const XP_PER_SESSION = 50
export const XP_PER_QUEST = 30
export const CHEST_MIN = 20
export const CHEST_MAX = 120

/** XP yang benar-benar didapat setelah batas harian. */
export function xpGain(kind: ActivityKind, n: number, xpToday: number): number {
  const r = XP_RULES[kind]
  return Math.max(0, Math.min(r.cap - xpToday, r.xp * n))
}

/** XP total untuk mencapai level l (level 1 = 0). Jaraknya naik 100 per level. */
export const xpForLevel = (l: number): number => 50 * l * (l - 1)
export function levelOf(xp: number): number {
  let l = 1
  while (xp >= xpForLevel(l + 1)) l++
  return l
}

const TITLES: Array<[number, string]> = [
  [1, t('Pengembara')],
  [4, t('Penjaga gerbang')],
  [8, t('Pemburu ilmu')],
  [12, t('Arsitek menara')],
  [17, t('Ksatria fokus')],
  [23, t('Ahli strategi')],
  [30, t('Panglima baja')],
  [40, t('Penguasa benteng')],
  [55, t('Legenda hidup')]
]
export const titleOf = (level: number): string => [...TITLES].reverse().find(([l]) => level >= l)![1]

/** Benteng tumbuh dari total jam belajar. */
export const FORTRESS_HOURS = [0, 1, 3, 7, 15, 30, 60, 100, 200, 365]
export const FORTRESS_NAMES = [t('Lahan impian'), t('Kemah perintis'), t('Menara pengintai'), t('Benteng kayu'), t('Tembok granit'), t('Gerbang baja'), t('Menara kembar'), t('Istana cahaya'), t('Benteng langit'), t('Kerajaan ilmu')]
export function fortressStage(hours: number): number {
  let s = 0
  for (let i = 0; i < FORTRESS_HOURS.length; i++) if (hours >= FORTRESS_HOURS[i]) s = i
  return s
}

// ---------- streak ----------

export const STREAK_MINUTES = 10
export const STREAK_CARDS = 10
export const FREEZE_EVERY = 7
export const FREEZE_MAX = 2

export interface StreakState {
  current: number
  best: number
  /** Pelindung streak yang tersisa: satu hari kosong tidak memutus streak. */
  freezes: number
  /** Hari ini sudah memenuhi syarat. */
  today: boolean
  /** Hari kosong yang diselamatkan pelindung. */
  frozen: string[]
}

/**
 * Streak = hari berturut-turut dengan ≥10 menit fokus atau ≥10 kartu. Tiap 7 hari streak memberi satu pelindung (maks. 2)
 * yang otomatis dipakai saat satu hari terlewat: satu hari buruk tidak menghapus usaha berminggu-minggu.
 * Pelanggaran kunci mereset streak, sama seperti aturan sesi.
 */
export function streakState(active: Iterable<string>, today: string, lastViolationDay: string | null = null): StreakState {
  const days = [...new Set(active)].filter((d) => d <= today && (!lastViolationDay || d > lastViolationDay)).sort()
  const out: StreakState = { current: 0, best: 0, freezes: 0, today: days.at(-1) === today, frozen: [] }
  let prev: string | null = null
  for (const d of days) {
    const gap = prev ? daysBetween(prev, d) - 1 : 0
    if (gap > 0) {
      if (gap <= out.freezes) {
        for (let i = 1; i <= gap; i++) out.frozen.push(addDays(prev!, i))
        out.freezes -= gap
      } else {
        out.current = 0
        out.freezes = 0
      }
    }
    out.current++
    if (out.current % FREEZE_EVERY === 0) out.freezes = Math.min(FREEZE_MAX, out.freezes + 1)
    out.best = Math.max(out.best, out.current)
    prev = d
  }
  // Hari kosong sesudah hari aktif terakhir (kemarin dan sebelumnya) juga memakai pelindung.
  if (prev && prev < today) {
    const gap = daysBetween(prev, today) - 1
    if (gap > out.freezes) {
      out.current = 0
      out.freezes = 0
    } else if (gap > 0) {
      for (let i = 1; i <= gap; i++) out.frozen.push(addDays(prev, i))
      out.freezes -= gap
    }
  }
  return out
}

// ---------- misi harian ----------

export interface DayStats {
  minutes: number
  cards: number
  rounds: number
  combo: number
  notes: number
  tasks: number
  mistakes: number
  materials: number
  subjects: number
  sessions: number
}
export const EMPTY_DAY: DayStats = { minutes: 0, cards: 0, rounds: 0, combo: 0, notes: 0, tasks: 0, mistakes: 0, materials: 0, subjects: 0, sessions: 0 }

export interface QuestDef {
  id: string
  label: string
  icon: 'clock' | 'cards' | 'zap' | 'flame' | 'pen' | 'check' | 'bug' | 'book' | 'layers' | 'shield'
  target: number
  value: (d: DayStats) => number
  /** Layar yang dibuka saat misi diklik. */
  route: 'timer' | 'review' | 'kilat' | 'notes' | 'tasks' | 'evaluate' | 'library' | 'planner'
  need?: string
}
export interface QuestState extends Omit<QuestDef, 'value' | 'need'> {
  progress: number
  done: boolean
  claimed: boolean
}

/** Misi yang mungkin muncul. Misi pertama selalu waktu fokus, dua sisanya bergantian tiap hari. */
export function questPool(goalMin: number): { focus: QuestDef[]; other: QuestDef[] } {
  const g = Math.max(10, goalMin)
  const mins = [Math.max(10, Math.round((g * 0.5) / 5) * 5), Math.max(15, Math.round((g * 0.75) / 5) * 5), g]
  return {
    focus: [...new Set(mins)].map((m) => ({ id: `fokus${m}`, label: t('Belajar fokus {n} menit', { n: m }), icon: 'clock', target: m, value: (d) => d.minutes, route: 'timer' })),
    other: [
      { id: 'kartu15', label: t('Ulang {n} kartu', { n: 15 }), icon: 'cards', target: 15, value: (d) => d.cards, route: 'review', need: 'review' },
      { id: 'kilat1', label: t('Selesaikan 1 ronde Blitz'), icon: 'zap', target: 1, value: (d) => d.rounds, route: 'kilat', need: 'review' },
      { id: 'kilat2', label: t('Selesaikan 2 ronde Blitz'), icon: 'zap', target: 2, value: (d) => d.rounds, route: 'kilat', need: 'review' },
      { id: 'kombo5', label: t('Jawab benar {n}× berturut-turut di Blitz', { n: 5 }), icon: 'flame', target: 5, value: (d) => d.combo, route: 'kilat', need: 'review' },
      { id: 'catatan1', label: t('Tulis 1 catatan'), icon: 'pen', target: 1, value: (d) => d.notes, route: 'notes', need: 'notes' },
      { id: 'tugas2', label: t('Selesaikan 2 tugas'), icon: 'check', target: 2, value: (d) => d.tasks, route: 'tasks' },
      { id: 'salah1', label: t('Catat 1 kesalahan dan aturannya'), icon: 'bug', target: 1, value: (d) => d.mistakes, route: 'evaluate', need: 'errorLog' },
      { id: 'materi1', label: t('Buka 1 materi'), icon: 'book', target: 1, value: (d) => d.materials, route: 'library', need: 'library' },
      { id: 'subjek2', label: t('Belajar 2 pelajaran yang beda'), icon: 'layers', target: 2, value: (d) => d.subjects, route: 'timer' },
      { id: 'sesi1', label: t('Selesaikan 1 sesi terkunci'), icon: 'shield', target: 1, value: (d) => d.sessions, route: 'planner' }
    ]
  }
}

/** Angka acak yang selalu sama untuk teks yang sama (misi hari ini tidak berubah saat app dibuka ulang). */
export function seeded(text: string): () => number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  return () => {
    h += 0x6d2b79f5
    let x = Math.imul(h ^ (h >>> 15), 1 | h)
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296
  }
}
export function shuffle<T>(list: readonly T[], rnd: () => number): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

export function questsFor(day: string, goalMin: number, stats: DayStats, claimed: ReadonlySet<string>, enabled: (feature: string) => boolean = () => true): QuestState[] {
  const rnd = seeded('misi' + day)
  const pool = questPool(goalMin)
  const other = shuffle(pool.other.filter((q) => !q.need || enabled(q.need)), rnd)
  const picked: QuestDef[] = [pool.focus[Math.floor(rnd() * pool.focus.length)]]
  for (const q of other) {
    if (picked.length === 3) break
    if (!picked.some((p) => p.icon === q.icon)) picked.push(q)
  }
  return picked.map(({ value, need: _need, ...q }) => {
    const progress = Math.min(q.target, Math.floor(value(stats)))
    return { ...q, progress, done: progress >= q.target, claimed: claimed.has(q.id) }
  })
}

// ---------- lencana ----------

export interface LifeStats {
  hours: number
  sessions: number
  streakBest: number
  cards: number
  rounds: number
  combo: number
  notes: number
  tasks: number
  mistakes: number
  scores: number
  materials: number
  quests: number
  chests: number
  level: number
  subjects: number
  /** Menit fokus terbanyak dalam satu hari. */
  bestDay: number
  mastered: number
}
export type BadgeTone = 'accent' | 'ok' | 'warn' | 'danger' | 'sky' | 'pink'
export interface BadgeDef {
  id: string
  name: string
  desc: string
  icon: string
  tone: BadgeTone
  target: number
  value: (s: LifeStats) => number
}
const B = (id: string, name: string, desc: string, icon: string, tone: BadgeTone, target: number, value: (s: LifeStats) => number): BadgeDef => ({ id, name, desc, icon, tone, target, value })

export const BADGES: BadgeDef[] = [
  B('mulai', t('Percikan pertama'), t('Belajar fokus 1 jam'), 'rocket', 'accent', 1, (s) => s.hours),
  B('jam10', t('Mulai panas'), t('Total 10 jam belajar'), 'clock', 'accent', 10, (s) => s.hours),
  B('jam50', t('Mesin belajar'), t('Total 50 jam belajar'), 'clock', 'accent', 50, (s) => s.hours),
  B('jam100', t('Klub 100 jam'), t('Total 100 jam belajar'), 'trophy', 'warn', 100, (s) => s.hours),
  B('maraton', t('Mode monster'), t('4 jam belajar dalam sehari'), 'zap', 'warn', 240, (s) => s.bestDay),
  B('sesi1', t('Kunci pertama'), t('Selesaikan sesi terkunci pertama'), 'target', 'ok', 1, (s) => s.sessions),
  B('sesi10', t('Pintu baja'), t('Selesaikan 10 sesi terkunci'), 'target', 'ok', 10, (s) => s.sessions),
  B('sesi50', t('Tak tertembus'), t('Selesaikan 50 sesi terkunci'), 'target', 'ok', 50, (s) => s.sessions),
  B('api3', t('Api menyala'), t('Streak 3 hari'), 'flame', 'warn', 3, (s) => s.streakBest),
  B('api7', t('Seminggu membara'), t('Streak 7 hari'), 'flame', 'warn', 7, (s) => s.streakBest),
  B('api30', t('Sebulan membara'), t('Streak 30 hari'), 'flame', 'danger', 30, (s) => s.streakBest),
  B('api100', t('Api abadi'), t('Streak 100 hari'), 'flame', 'danger', 100, (s) => s.streakBest),
  B('kartu100', t('Pemanasan otak'), t('Ulang 100 kartu'), 'brain', 'sky', 100, (s) => s.cards),
  B('kartu1000', t('Ingatan gajah'), t('Ulang 1.000 kartu'), 'brain', 'sky', 1000, (s) => s.cards),
  B('kuasai25', t('Nempel di kepala'), t('25 kartu masuk kotak terakhir'), 'graduation', 'sky', 25, (s) => s.mastered),
  B('kilat10', t('Secepat kilat'), t('10 ronde Blitz'), 'zap', 'pink', 10, (s) => s.rounds),
  B('kombo10', t('Tak terhentikan'), t('10 jawaban benar berturut-turut di Blitz'), 'zap', 'pink', 10, (s) => s.combo),
  B('salah10', t('Bangkit lebih kuat'), t('Catat 10 kesalahan'), 'lightbulb', 'ok', 10, (s) => s.mistakes),
  B('catat10', t('Pena emas'), t('Nulis catatan di 10 hari yang beda'), 'pen', 'sky', 10, (s) => s.notes),
  B('tugas25', t('Sapu bersih'), t('Selesaikan 25 tugas'), 'list', 'ok', 25, (s) => s.tasks),
  B('materi20', t('Kutu buku'), t('Buka materi 20 kali'), 'book', 'accent', 20, (s) => s.materials),
  B('nilai5', t('Jujur sama diri sendiri'), t('Catat 5 hasil latihan'), 'chart', 'accent', 5, (s) => s.scores),
  B('misi30', t('Pemburu misi'), t('Ambil hadiah 30 misi'), 'clipboard', 'pink', 30, (s) => s.quests),
  B('level10', t('Klub dua digit'), t('Capai level 10'), 'trophy', 'warn', 10, (s) => s.level)
]

export interface BadgeState {
  id: string
  name: string
  desc: string
  icon: string
  tone: BadgeTone
  progress: number
  target: number
  /** Kapan didapat; null = belum. */
  at: number | null
}

// ---------- rangkuman ----------

export interface GameInput {
  today: string
  /** Menit fokus per hari per subjek. */
  daily: Array<{ day: string; skill: string; ms: number }>
  activity: ActivityRow[]
  /** Hari selesainya tiap sesi terkunci. */
  sessionDays: string[]
  lastViolationDay: string | null
  badges: Record<string, number>
  scores: number
  mistakes: number
  mastered: number
  goalMin: number
  enabled?: (feature: string) => boolean
}

export interface GameState {
  xp: number
  xpToday: number
  level: number
  title: string
  /** XP di dalam level ini dan yang dibutuhkan untuk naik. */
  levelXp: number
  levelNeed: number
  streak: StreakState
  goalMin: number
  todayMinutes: number
  quests: QuestState[]
  chest: { ready: boolean; opened: boolean }
  badges: BadgeState[]
  fortress: { stage: number; name: string; hours: number; next: number | null }
  /** 7 hari terakhir, hari ini paling akhir. */
  week: Array<{ day: string; minutes: number; cards: number; xp: number }>
  life: LifeStats
  today: DayStats
}

export function gameState(x: GameInput): GameState {
  const act = new Map<string, Map<string, ActivityRow>>()
  const sum: Record<string, number> = {}
  let bonus = 0
  let questsClaimed = 0
  let notesDays = 0
  let bestCombo = 0
  for (const a of x.activity) {
    if (!act.has(a.day)) act.set(a.day, new Map())
    act.get(a.day)!.set(a.kind, a)
    bonus += a.xp
    if (a.kind.startsWith('misi:')) questsClaimed++
    else if (a.kind === 'combo') bestCombo = Math.max(bestCombo, a.n)
    else sum[a.kind] = (sum[a.kind] ?? 0) + a.n
    if (a.kind === 'note' && a.n > 0) notesDays++
  }
  const minutes = new Map<string, number>()
  const subjects = new Map<string, Set<string>>()
  const allSubjects = new Set<string>()
  for (const d of x.daily) {
    if (d.ms <= 0) continue
    minutes.set(d.day, (minutes.get(d.day) ?? 0) + d.ms / 60_000)
    if (d.ms >= 60_000) {
      if (!subjects.has(d.day)) subjects.set(d.day, new Set())
      subjects.get(d.day)!.add(d.skill)
      allSubjects.add(d.skill)
    }
  }
  const n = (day: string, kind: string) => act.get(day)?.get(kind)?.n ?? 0
  const sessionsOn = (day: string) => x.sessionDays.filter((d) => d === day).length
  const xpOn = (day: string) => Math.floor(minutes.get(day) ?? 0) * XP_PER_MINUTE + sessionsOn(day) * XP_PER_SESSION + [...(act.get(day)?.values() ?? [])].reduce((s, a) => s + a.xp, 0)

  let focusXp = 0
  let totalMin = 0
  for (const m of minutes.values()) {
    focusXp += Math.floor(m) * XP_PER_MINUTE
    totalMin += m
  }
  const xp = focusXp + bonus + x.sessionDays.length * XP_PER_SESSION
  const level = levelOf(xp)
  const activeDays = new Set<string>([...minutes].filter(([, m]) => m >= STREAK_MINUTES).map(([d]) => d))
  for (const [day] of act) if (n(day, 'card') >= STREAK_CARDS) activeDays.add(day)
  const streak = streakState(activeDays, x.today, x.lastViolationDay)
  const streakEver = streakState(activeDays, x.today).best

  const today: DayStats = {
    minutes: minutes.get(x.today) ?? 0,
    cards: n(x.today, 'card'),
    rounds: n(x.today, 'round'),
    combo: n(x.today, 'combo'),
    notes: n(x.today, 'note'),
    tasks: n(x.today, 'task'),
    mistakes: n(x.today, 'mistake'),
    materials: n(x.today, 'material'),
    subjects: subjects.get(x.today)?.size ?? 0,
    sessions: sessionsOn(x.today)
  }
  const claimed = new Set([...(act.get(x.today)?.keys() ?? [])].filter((k) => k.startsWith('misi:')).map((k) => k.slice(5)))
  const quests = questsFor(x.today, x.goalMin, today, claimed, x.enabled)
  const hours = totalMin / 60
  const stage = fortressStage(hours)
  const life: LifeStats = {
    hours,
    sessions: x.sessionDays.length,
    streakBest: Math.max(streak.best, streakEver),
    cards: sum.card ?? 0,
    rounds: sum.round ?? 0,
    combo: bestCombo,
    notes: notesDays,
    tasks: sum.task ?? 0,
    mistakes: x.mistakes,
    scores: x.scores,
    materials: sum.material ?? 0,
    quests: questsClaimed,
    chests: sum.chest ?? 0,
    level,
    subjects: allSubjects.size,
    bestDay: Math.max(0, ...minutes.values()),
    mastered: x.mastered
  }
  return {
    xp,
    xpToday: xpOn(x.today),
    level,
    title: titleOf(level),
    levelXp: xp - xpForLevel(level),
    levelNeed: xpForLevel(level + 1) - xpForLevel(level),
    streak,
    goalMin: x.goalMin,
    todayMinutes: Math.round(today.minutes),
    quests,
    chest: { ready: quests.every((q) => q.claimed), opened: n(x.today, 'chest') > 0 },
    badges: BADGES.map(({ value, ...b }) => ({ ...b, progress: Math.min(b.target, Math.floor(value(life))), at: x.badges[b.id] ?? null })),
    fortress: { stage, name: FORTRESS_NAMES[stage], hours, next: FORTRESS_HOURS[stage + 1] ?? null },
    week: Array.from({ length: 7 }, (_, i) => {
      const day = addDays(x.today, i - 6)
      return { day, minutes: Math.round(minutes.get(day) ?? 0), cards: n(day, 'card'), xp: xpOn(day) }
    }),
    life,
    today
  }
}

/** Lencana yang syaratnya sudah terpenuhi tetapi belum tercatat. */
export const newBadges = (g: GameState): string[] => g.badges.filter((b) => b.at == null && b.progress >= b.target).map((b) => b.id)

/** Isi peti harian: acak, jadi selalu ada kejutan kecil setelah tiga misi selesai. */
export const chestXp = (rnd: () => number = Math.random): number => Math.round((CHEST_MIN + rnd() * rnd() * (CHEST_MAX - CHEST_MIN)) / 5) * 5

export { dayKey }
