// Inti profil aplikasi: bentuk data, nilai bawaan, penggabungan kustomisasi, dan pemeriksaan.
// File ini TIDAK mengimpor apa pun, supaya bisa dipakai di tiga tempat: proses utama, tampilan (renderer),
// dan skrip Node biasa (scripts/terapkan-profil.mjs menjalankannya langsung lewat type stripping Node).

/** Panjang blok, istirahat, dan tambahan waktu bebas diisi; ini hanya pagar teknis: 99.999 menit = ±69 hari per blok. */
export const MAX_MINUTES = 99_999
export const MAX_CYCLES = 99

export interface SubjectDef {
  /** ID tetap: tersimpan di riwayat. Mengganti id = subjek baru; untuk mengganti nama cukup ubah label. */
  id: string
  label: string
  /** Kode pendek (1–4 huruf) untuk strategi. */
  short: string
  /** Warna di Evaluasi & grafik. */
  color: string
  /** Warna di garis waktu & "jam per subjek"; kosong = sama dengan color. */
  barColor?: string
  /** Ikut dicatat di Skor. */
  scored: boolean
  /** Nilai maksimum khusus subjek ini (mis. TWK 150, TIU 175); kosong = score.max. */
  scoreMax?: number | null
  /** Jumlah soal & tabel konversi "jawaban benar → nilai". Tanpa tabel: dihitung proporsional. */
  raw?: { total: number; table?: Array<[number, number]> } | null
  errorCategories: string[]
}

/** Ikon untuk presets[].icon dan timers.exams[].icon (gambarnya di renderer/src/lib/icons.ts). */
export const ICON_NAMES = ['timer', 'brain', 'calendar', 'sliders', 'clock', 'target', 'headphones', 'book', 'pen', 'mic', 'calculator', 'code', 'flask', 'atom', 'globe', 'languages', 'music', 'sigma', 'scale', 'gavel', 'landmark', 'heart', 'dumbbell', 'palette', 'briefcase', 'puzzle', 'file', 'list', 'clipboard', 'lightbulb', 'graduation', 'video', 'users', 'zap', 'wrench', 'stethoscope', 'leaf', 'chart', 'database', 'camera', 'rocket', 'trophy', 'cog', 'plane', 'flame', 'layers', 'shield', 'check', 'bug', 'cards'] as const
export type IconName = (typeof ICON_NAMES)[number]

export interface PresetDef {
  id: string
  label: string
  description: string
  studyMin: number
  breakMin: number
  cycles: number
  icon?: string
}

export interface TimerPhase {
  label: string
  minutes: number
}
export interface ExamTimer {
  id: string
  label: string
  icon: string
  note: string
  phases: TimerPhase[]
}

export interface DeckCard {
  topic: string
  front: string
  back: string
  ex?: string
  /** Kunci tetap kartu (progres ulasan menempel ke sini); kosong = sisi depan. */
  key?: string
}
export interface DeckDef {
  id: string
  label: string
  hint: string
  tone: 'accent' | 'ok' | 'warn' | 'danger' | 'neutral'
  /** Awalan ID kartu; kosong = id dek. */
  prefix?: string
  cards: DeckCard[]
}

export interface StrategyDef {
  id: string
  /** Kode pendek subjek. */
  skill: string
  title: string
  /** Pola (regex) yang dicocokkan dengan jalur/nama materi. */
  m: string
  formula: string
  hacks: string[]
  trap: string
  drill: string
}

export interface QuickLinkDef {
  name: string
  url: string
  desc: string
}
export interface ChannelDef {
  id: string
  handle: string
  name: string
}
export interface AccountProfile {
  id: string
  name: string
  desc: string
  url: string
  color: string
  /** Cookie penanda sudah login; kosong = status tidak bisa dideteksi. */
  probe?: Array<{ domain: string; names: string[]; prefix?: boolean }>
}

export type FeatureId =
  | 'library'
  | 'review'
  | 'errorLog'
  | 'scores'
  | 'timer'
  | 'notes'
  | 'writing'
  | 'transcripts'
  | 'strategies'
  | 'goals'
  | 'countdown'
  | 'accounts'
  | 'activity'
  | 'browser'

export type AccentId = 'indigo' | 'blue' | 'sky' | 'cyan' | 'teal' | 'emerald' | 'lime' | 'amber' | 'orange' | 'red' | 'rose' | 'pink' | 'fuchsia' | 'purple' | 'violet' | 'slate'

export interface Placeholders {
  errorSource: string
  errorMine: string
  errorRight: string
  errorWhy: string
  errorRule: string
  scoreSource: string
  scoreEmpty: string
  scoreRawHint: string
  goal: string
  cardFront: string
  cardBack: string
  cardExample: string
  cardTopic: string
  domain: string
  note: string
}

export interface Profile {
  schema: number
  app: {
    /** Nama lengkap di judul jendela, dock, notifikasi. */
    name: string
    /** Nama pendek di dalam kalimat ("… mengunci lagi"). */
    short: string
    /** Yang dipelajari: "IELTS", "UTBK", "Bahasa Jepang", "pemrograman". */
    topic: string
    slug: string
    dataFolder: string
    projectFolder: string
    appId: string
    description: string
  }
  theme: { accent: AccentId; mode: 'dark' | 'light' }
  terms: { subject: string; score: string; overall: string; exam: string }
  text: {
    greeting: string
    targetTitle: string
    /** {jam} diganti durasi sesi. Diketik persis sebelum kunci aktif. */
    commitment: string
    browserHome: string
    scoreTab: string
    placeholders: Placeholders
  }
  features: Record<FeatureId, boolean>
  subjects: SubjectDef[]
  defaults: { planSubjects: string[]; mistakeSubject: string; scoreSubject: string; otherCategory: string }
  presets: PresetDef[]
  examDay: { blocks: Array<{ subject: string; minutes: number }> }
  timers: { exams: ExamTimer[]; defaultExam: string; pomodoro: { focus: number; rest: number } }
  score: {
    min: number
    max: number
    step: number
    aggregate: 'average' | 'sum'
    target: number
    targetMin: number
    targetFrom: number
  }
  srs: { intervals: number[]; newPerDay: number }
  decks: DeckDef[]
  strategies: { label: string; names: Record<string, string>; items: StrategyDef[] }
  writing: { label: string; tasks: Array<{ id: string; label: string; words: number }>; defaultTask: string }
  library: { exclude: string[]; excludeFiles: string }
  web: {
    allowDomains: string[]
    channels: ChannelDef[]
    quickLinks: QuickLinkDef[]
    embedSites: string[]
    youtubeHome: string
    timeUrls: string[]
    unblock: string[]
    block: string[]
    googleExtra: string[]
  }
  apps: { hide: string[]; off: string[]; desc: Record<string, string>; extra: Array<Record<string, unknown>> }
  accounts: AccountProfile[]
  lock: { minMinutes: number; cooldownHours: number; extensions: number[] }
  emergency: {
    word: string
    reasonWords: number
    waitMinutes: number
    essay: { title: string; stage: string; words: number; minutes: number; paragraphs: number }
    paragraphs: string[]
    prompts: string[]
  }
}

/** Bagian yang boleh diubah dari dalam aplikasi (layar Kustomisasi) atau lewat impor profil.
 *  Identitas data, aturan kunci, darurat, dan daftar situs/app sengaja TIDAK ada di sini: yang melonggarkan
 *  kunci hanya bisa lewat Pengaturan (dengan cooldown) atau profil.json + build ulang. */
export const CUSTOM_KEYS = ['app', 'theme', 'terms', 'text', 'features', 'subjects', 'defaults', 'presets', 'examDay', 'timers', 'score', 'srs', 'decks', 'strategies', 'writing', 'web', 'accounts'] as const
const CUSTOM_APP_KEYS = ['name', 'short', 'topic'] as const
const CUSTOM_WEB_KEYS = ['quickLinks', 'youtubeHome'] as const

const PH: Placeholders = {
  errorSource: 'Latihan bab 3',
  errorMine: 'Jawaban yang kamu tulis',
  errorRight: 'Jawaban yang benar',
  errorWhy: 'Salah baca soal, buru-buru…',
  errorRule: 'Cek satuan sebelum menghitung',
  scoreSource: 'Tryout 2 / kuis bab 3',
  scoreEmpty: 'Catat hasil latihan, kuis, atau tryout di samping.',
  scoreRawHint: 'Nilai dihitung otomatis dari jumlah jawaban benar.',
  goal: 'Contoh: latihan bab 3 + catat semua yang salah',
  cardFront: 'pertanyaan atau istilah',
  cardBack: 'jawabannya',
  cardExample: 'contoh pemakaian',
  cardTopic: 'Bab 3',
  domain: 'wikipedia.org',
  note: 'Istilah baru, ide, pertanyaan…'
}

/** Profil dasar yang netral. profil.json hanya perlu menulis yang berbeda dari sini. */
export const BASE_PROFILE: Profile = {
  schema: 1,
  app: { name: 'Lockd', short: 'Lockd', topic: 'materimu', slug: 'lockd', dataFolder: 'LockdStudy', projectFolder: '_lockd', appId: 'local.lockdstudy.app', description: 'Aplikasi belajar terkunci' },
  theme: { accent: 'indigo', mode: 'dark' },
  terms: { subject: 'pelajaran', score: 'nilai', overall: 'rata-rata', exam: 'ujian' },
  text: {
    greeting: '',
    targetTitle: '',
    commitment: '',
    browserHome: 'Mau belajar apa sekarang?',
    scoreTab: 'Skor',
    placeholders: PH
  },
  features: { library: true, review: true, errorLog: true, scores: true, timer: true, notes: true, writing: true, transcripts: true, strategies: true, goals: true, countdown: true, accounts: true, activity: true, browser: true },
  subjects: [{ id: 'Umum', label: 'Umum', short: 'U', color: '#2f86eb', scored: true, errorCategories: ['Konsep belum paham', 'Salah hitung', 'Salah baca soal', 'Waktu habis'] }],
  defaults: { planSubjects: [], mistakeSubject: '', scoreSubject: '', otherCategory: 'Lainnya' },
  presets: [
    { id: 'pomodoro', label: 'Pomodoro 50/10', description: 'Blok 50 menit, istirahat 10 menit', studyMin: 50, breakMin: 10, cycles: 2, icon: 'timer' },
    { id: 'deep', label: 'Deep 90/15', description: 'Fokus panjang 90 menit, istirahat 15 menit', studyMin: 90, breakMin: 15, cycles: 2, icon: 'brain' },
    { id: 'exam', label: 'Hari ujian', description: 'Simulasi urutan ujian aslinya', studyMin: 0, breakMin: 10, cycles: 4, icon: 'calendar' },
    { id: 'custom', label: 'Atur sendiri', description: 'Panjang blok dan istirahatnya terserah kamu', studyMin: 45, breakMin: 10, cycles: 3, icon: 'sliders' }
  ],
  examDay: { blocks: [] },
  timers: { exams: [], defaultExam: '', pomodoro: { focus: 25, rest: 5 } },
  score: { min: 0, max: 100, step: 1, aggregate: 'average', target: 80, targetMin: 0, targetFrom: 0 },
  srs: { intervals: [0, 1, 2, 4, 7, 14, 30], newPerDay: 15 },
  decks: [],
  strategies: { label: 'Strategi', names: {}, items: [] },
  writing: { label: 'Latihan menulis', tasks: [{ id: '1', label: 'Rangkuman (150)', words: 150 }, { id: '2', label: 'Esai (300)', words: 300 }], defaultTask: '1' },
  library: { exclude: [], excludeFiles: '' },
  web: {
    allowDomains: ['google.com', 'youtube.com', 'wikipedia.org', 'claude.ai', 'khanacademy.org', 'quizlet.com'],
    channels: [],
    quickLinks: [],
    embedSites: [],
    youtubeHome: '',
    timeUrls: ['https://www.wikipedia.org/', 'https://www.google.com/', 'https://claude.ai/'],
    unblock: [],
    block: [],
    googleExtra: []
  },
  apps: { hide: [], off: [], desc: {}, extra: [] },
  accounts: [],
  lock: { minMinutes: 1, cooldownHours: 6, extensions: [15, 30, 60] },
  emergency: {
    word: 'DARURAT',
    reasonWords: 100,
    waitMinutes: 15,
    essay: { title: 'Esai refleksi', stage: 'Esai refleksi', words: 250, minutes: 40, paragraphs: 3 },
    paragraphs: ['Belajar dengan sungguh-sungguh menuntut waktu yang tidak terpotong. Setiap kali perhatian berpindah, otak perlu beberapa menit untuk kembali ke tempat semula, dan menit yang hilang itu jarang disadari.'],
    prompts: ['Jelaskan mengapa kamu perlu keluar dari sesi ini sekarang, apa yang belum selesai, dan bagaimana kamu akan menyelesaikannya.']
  }
}

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v)
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T))

/** Gabung: objek digabung per kunci, daftar dan nilai tunggal diganti utuh. Kunci yang tidak ada di bawaan dilewati,
 *  kecuali di peta bebas (names, desc). */
function merge(base: unknown, over: unknown, free = false): unknown {
  if (over === undefined || over === null) return clone(base)
  if (Array.isArray(base)) return Array.isArray(over) ? clone(over) : clone(base)
  if (isObj(base)) {
    if (!isObj(over)) return clone(base)
    const out: Obj = clone(base)
    for (const [k, v] of Object.entries(over)) {
      if (k in base) out[k] = merge(base[k], v, k === 'names' || k === 'desc')
      else if (free) out[k] = clone(v)
    }
    return out
  }
  if (typeof base === 'number') {
    const n = Number(over)
    return Number.isFinite(n) ? n : base
  }
  if (typeof base === 'boolean') return typeof over === 'boolean' ? over : base
  return typeof over === typeof base ? over : base
}

const str = (v: unknown, max = 400): string => String(v ?? '').trim().slice(0, max)
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.filter(isObj) : [])

/** Isi yang kosong diturunkan dari topik/subjek, bentuk yang salah dirapikan. Tidak pernah melempar error. */
export function normalizeProfile(...layers: unknown[]): Profile {
  let p = clone(BASE_PROFILE)
  for (const l of layers) p = merge(p, l) as Profile
  const t = p.app.topic
  p.text.greeting ||= `Siap fokus belajar ${t}?`
  p.text.targetTitle ||= `Target ${t}`
  p.text.commitment ||= `Aku janji belajar ${t} selama {jam} jam`
  if (!p.text.commitment.includes('{jam}')) p.text.commitment = `${p.text.commitment.trim()} selama {jam} jam`
  p.text.placeholders = merge(PH, p.text.placeholders) as Placeholders
  p.web.youtubeHome ||= t

  const seen = new Set<string>()
  p.subjects = arr(p.subjects)
    .map((s) => ({
      id: str(s.id || s.label, 60),
      label: str(s.label || s.id, 60),
      short: str(s.short || String(s.label || s.id || '').slice(0, 2), 4),
      color: /^(#[0-9a-f]{3,8}|[a-z]+\(.+\))$/i.test(str(s.color)) ? str(s.color) : '#2f86eb',
      barColor: str(s.barColor) || undefined,
      scored: s.scored !== false,
      scoreMax: s.scoreMax != null && Number.isFinite(Number(s.scoreMax)) ? Number(s.scoreMax) : null,
      raw: isObj(s.raw) && Number(s.raw.total) > 0 ? { total: Math.round(Number(s.raw.total)), table: Array.isArray(s.raw.table) ? (clone(s.raw.table) as Array<[number, number]>).filter((x) => Array.isArray(x) && x.length === 2).sort((a, b) => b[0] - a[0]) : undefined } : null,
      errorCategories: (Array.isArray(s.errorCategories) ? s.errorCategories : []).map((x) => str(x, 80)).filter(Boolean)
    }))
    .filter((s) => s.id && !seen.has(s.id) && seen.add(s.id))
  if (!p.subjects.length) p.subjects = clone(BASE_PROFILE.subjects)
  const ids = p.subjects.map((s) => s.id)
  const scored = p.subjects.filter((s) => s.scored).map((s) => s.id)
  p.defaults.planSubjects = (Array.isArray(p.defaults.planSubjects) ? p.defaults.planSubjects : []).filter((x) => ids.includes(x))
  if (!p.defaults.planSubjects.length) p.defaults.planSubjects = ids.slice(0, 4)
  if (!ids.includes(p.defaults.mistakeSubject)) p.defaults.mistakeSubject = ids[0]
  if (!scored.includes(p.defaults.scoreSubject)) p.defaults.scoreSubject = scored[0] ?? ids[0]
  if (!scored.length) p.features.scores = false

  p.examDay.blocks = arr(p.examDay.blocks)
    .map((b) => ({ subject: str(b.subject), minutes: Math.round(Number(b.minutes)) }))
    .filter((b) => ids.includes(b.subject) && b.minutes > 0)
  p.presets = arr(p.presets)
    .map((x) => ({
      id: str(x.id, 40),
      label: str(x.label || x.id, 60),
      description: str(x.description, 160),
      studyMin: clampInt(x.studyMin, 0, MAX_MINUTES, 50),
      breakMin: clampInt(x.breakMin, 0, MAX_MINUTES, 10), // batas yang sama dengan layar Rencana
      cycles: clampInt(x.cycles, 1, MAX_CYCLES, 2),
      icon: str(x.icon, 40) || undefined
    }))
    .filter((x, i, a) => x.id && a.findIndex((y) => y.id === x.id) === i && (x.id !== 'exam' || p.examDay.blocks.length > 0) && (x.id === 'exam' || x.studyMin > 0))
  if (!p.presets.some((x) => x.id === 'custom')) p.presets.push(clone(BASE_PROFILE.presets[3]))

  p.timers.exams = arr(p.timers.exams)
    .map((e) => ({
      id: str(e.id || e.label, 60),
      label: str(e.label || e.id, 60),
      icon: str(e.icon, 40) || 'book',
      note: str(e.note, 300),
      phases: arr(e.phases)
        .map((f) => ({ label: str(f.label || e.label, 60), minutes: Number(f.minutes) }))
        .filter((f) => f.minutes > 0)
    }))
    .filter((e) => e.id && e.phases.length)
  if (!p.timers.exams.some((e) => e.id === p.timers.defaultExam)) p.timers.defaultExam = p.timers.exams[0]?.id ?? ''

  const s = p.score
  if (!(s.step > 0)) s.step = 1
  if (!(s.max > s.min)) s.max = s.min + 100 * s.step
  if (s.aggregate !== 'sum') s.aggregate = 'average'
  const top = overallMax(p)
  s.target = Math.min(top, Math.max(s.min, s.target))
  s.targetMin = Math.min(s.target, Math.max(s.min, s.targetMin))
  s.targetFrom = Math.min(top, Math.max(s.targetMin, s.targetFrom))

  p.srs.intervals = (Array.isArray(p.srs.intervals) ? p.srs.intervals : []).map(Number).filter((n) => Number.isFinite(n) && n >= 0)
  if (p.srs.intervals[0] !== 0 || p.srs.intervals.length < 3) p.srs.intervals = clone(BASE_PROFILE.srs.intervals)
  p.srs.newPerDay = clampInt(p.srs.newPerDay, 1, 200, 15)

  const deckIds = new Set<string>(['all', 'aturan', 'milik'])
  p.decks = arr(p.decks)
    .map((d) => ({
      id: str(d.id || d.label, 40).toLowerCase().replace(/[^a-z0-9_-]+/g, '-').replace(/^-+|-+$/g, ''),
      label: str(d.label || d.id, 60),
      hint: str(d.hint, 160) || 'Ingat dulu jawabannya, baru balik kartunya',
      tone: (['accent', 'ok', 'warn', 'danger', 'neutral'].includes(String(d.tone)) ? d.tone : 'accent') as DeckDef['tone'],
      prefix: str(d.prefix, 40) || undefined,
      cards: arr(d.cards)
        .map((c) => ({ topic: str(c.topic, 80), front: str(c.front, 600), back: str(c.back, 600), ex: str(c.ex, 600) || undefined, key: str(c.key, 300) || undefined }))
        .filter((c) => c.front && c.back)
    }))
    .filter((d) => d.id && !deckIds.has(d.id) && deckIds.add(d.id))

  p.strategies.items = arr(p.strategies.items)
    .map((x, i) => ({ id: str(x.id, 60) || `s${i + 1}`, skill: str(x.skill, 20), title: str(x.title, 160), m: str(x.m, 400), formula: str(x.formula, 600), hacks: (Array.isArray(x.hacks) ? x.hacks : []).map((h) => str(h, 600)).filter(Boolean), trap: str(x.trap, 600), drill: str(x.drill, 600) }))
    .filter((x) => x.title && x.m)
  p.writing.tasks = arr(p.writing.tasks)
    .map((x, i) => ({ id: str(x.id, 20) || String(i + 1), label: str(x.label, 60), words: clampInt(x.words, 1, 20000, 150) }))
    .filter((x) => x.label)
  if (!p.writing.tasks.length) p.features.writing = false
  else if (!p.writing.tasks.some((x) => x.id === p.writing.defaultTask)) p.writing.defaultTask = p.writing.tasks[0].id

  p.web.quickLinks = arr(p.web.quickLinks)
    .map((l) => ({ name: str(l.name, 60), url: str(l.url, 600), desc: str(l.desc, 120) }))
    .filter((l) => l.name && /^https?:\/\//i.test(l.url))
  for (const k of ['allowDomains', 'embedSites', 'unblock', 'block', 'googleExtra'] as const) p.web[k] = [...new Set((Array.isArray(p.web[k]) ? p.web[k] : []).map((d) => str(d).toLowerCase()).filter(Boolean))]
  p.web.channels = arr(p.web.channels)
    .map((c) => ({ id: str(c.id), handle: str(c.handle).replace(/^@/, '').toLowerCase(), name: str(c.name, 100) || str(c.handle) }))
    .filter((c) => /^UC[\w-]{22}$/.test(c.id))
  p.accounts = arr(p.accounts)
    .map((a) => ({ id: str(a.id || a.name, 40), name: str(a.name, 60), desc: str(a.desc, 200), url: str(a.url, 800), color: str(a.color, 40) || '#64748b', probe: Array.isArray(a.probe) ? (clone(a.probe) as AccountProfile['probe']) : undefined }))
    .filter((a) => a.id && a.name && /^https:\/\//i.test(a.url))

  p.lock.minMinutes = clampInt(p.lock.minMinutes, 1, 720, 1)
  p.lock.cooldownHours = Math.min(168, Math.max(0, Number(p.lock.cooldownHours)))
  p.lock.extensions = (Array.isArray(p.lock.extensions) ? p.lock.extensions : []).map((n) => Math.round(Number(n))).filter((n) => n > 0 && n <= MAX_MINUTES)
  if (!p.lock.extensions.length) p.lock.extensions = clone(BASE_PROFILE.lock.extensions)
  p.emergency.word = str(p.emergency.word, 20).toUpperCase().replace(/[^A-Z0-9]/g, '') || 'DARURAT'
  p.emergency.reasonWords = clampInt(p.emergency.reasonWords, 0, 1000, 100)
  p.emergency.waitMinutes = clampInt(p.emergency.waitMinutes, 0, 240, 15)
  const es = p.emergency.essay
  es.words = clampInt(es.words, 0, 2000, 250)
  es.minutes = clampInt(es.minutes, 0, 180, 40)
  es.paragraphs = clampInt(es.paragraphs, 1, 10, 3)
  p.emergency.paragraphs = strings(p.emergency.paragraphs, BASE_PROFILE.emergency.paragraphs)
  p.emergency.prompts = strings(p.emergency.prompts, BASE_PROFILE.emergency.prompts)
  return p
}

function strings(v: unknown, fallback: string[]): string[] {
  const out = (Array.isArray(v) ? v : []).map((x) => str(x, 4000)).filter(Boolean)
  return out.length ? out : clone(fallback)
}

function clampInt(v: unknown, min: number, max: number, d: number): number {
  const n = Math.round(Number(v))
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d
}

/** Saring berkas kustomisasi: hanya kunci yang memang boleh diubah dari dalam aplikasi. */
export function pickCustom(raw: unknown): Obj {
  if (!isObj(raw)) return {}
  const out: Obj = {}
  for (const k of CUSTOM_KEYS) {
    if (!(k in raw)) continue
    const v = raw[k]
    if (k === 'app') out.app = pick(v, CUSTOM_APP_KEYS)
    else if (k === 'web') out.web = pick(v, CUSTOM_WEB_KEYS)
    else if (k === 'features') {
      // Browser = bagian aturan kunci: dinyalakan/dimatikan lewat Pengaturan (dengan cooldown).
      const f = isObj(v) ? { ...v } : {}
      delete f.browser
      out.features = f
    } else out[k] = v
  }
  return clone(out)
}
function pick(v: unknown, keys: readonly string[]): Obj {
  if (!isObj(v)) return {}
  return Object.fromEntries(keys.filter((k) => k in v).map((k) => [k, v[k]]))
}

/** Nilai tertinggi untuk satu subjek. */
export function subjectMax(p: Profile, id: string): number {
  return p.subjects.find((s) => s.id === id)?.scoreMax ?? p.score.max
}
/** Nilai tertinggi untuk gabungan (rata-rata: maksimum subjek terbesar; jumlah: jumlah semua maksimum). */
export function overallMax(p: Profile): number {
  const m = p.subjects.filter((s) => s.scored).map((s) => s.scoreMax ?? p.score.max)
  if (!m.length) return p.score.max
  return p.score.aggregate === 'sum' ? m.reduce((a, b) => a + b, 0) : Math.max(...m)
}

type Tr = (s: string, vars?: Record<string, string | number>) => string
/** Pesan pemeriksaan diterjemahkan oleh pemanggil (berkas ini tidak mengimpor apa pun). */
let tr: Tr = (s, vars) => s.replace(/\{(\w+)\}/g, (m, k: string) => (vars && k in vars ? String(vars[k]) : m))
export function setProfileTranslator(fn: Tr): void {
  tr = fn
}

const isHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c)

/** Pemeriksaan lengkap. errors = tidak boleh dipakai; warnings = jalan, tapi sebaiknya diperbaiki. */
export function checkProfile(p: Profile, opts: { full?: boolean } = {}): { errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const a = p.app
  if (!a.name.trim()) errors.push(tr('app.name kosong'))
  if (!a.short.trim()) errors.push(tr('app.short kosong'))
  if (/[<>:"/\\|?*%&^!`$]/.test(a.name)) errors.push(tr('app.name nggak boleh pakai < > : " / \\ | ? * % & ^ ! ` $'))
  if (a.name.length > 40) errors.push(tr('app.name maksimal 40 karakter'))
  const jam = p.text.commitment.replace('{jam}', '1')
  if (jam.length > 160) errors.push(tr('text.commitment terlalu panjang (maks. 160 karakter)'))
  if (/[^\x20-\x7e]/.test(jam)) warnings.push(tr('text.commitment berisi huruf yang susah diketik di keyboard biasa'))
  if (/\s{2,}/.test(jam)) errors.push(tr('text.commitment nggak boleh ada spasi ganda'))
  if (p.subjects.length > 16) warnings.push(tr('lebih dari 16 pelajaran: Dashboard jadi kepanjangan'))
  for (const s of p.subjects) {
    if (s.raw?.table?.some(([, v]) => v > subjectMax(p, s.id) || v < p.score.min)) errors.push(tr('tabel konversi {label} berisi nilai di luar skala', { label: s.label }))
    if (!isHex(s.color)) warnings.push(tr('warna {label} sebaiknya #rrggbb', { label: s.label }))
  }
  const short = p.subjects.map((s) => s.short)
  if (new Set(short).size !== short.length) warnings.push(tr('ada kode pendek pelajaran yang kembar'))
  if ((p.score.max - p.score.min) / p.score.step > 2000) errors.push(tr('score.step terlalu kecil untuk rentang nilainya'))
  for (const s of p.strategies.items) {
    try {
      new RegExp(s.m, 'i')
    } catch {
      errors.push(tr('pola strategi "{title}" bukan regex yang valid', { title: s.title }))
    }
  }
  for (const x of [...p.presets, ...p.timers.exams]) if (x.icon && !(ICON_NAMES as readonly string[]).includes(x.icon)) warnings.push(tr('ikon "{icon}" ({label}) nggak dikenal; pilihan: {list}', { icon: x.icon, label: x.label, list: ICON_NAMES.join(', ') }))
  const allow = p.web.allowDomains
  for (const l of [...p.web.quickLinks, ...(p.features.accounts ? p.accounts : [])]) {
    let h = ''
    try {
      h = new URL(l.url).hostname.toLowerCase()
    } catch {
      errors.push(tr('alamat nggak valid: {url}', { url: l.url }))
      continue
    }
    if (!allow.some((d) => h === d || h.endsWith('.' + d))) warnings.push(tr('{name}: {host} belum masuk domain yang diizinkan, jadi bakal diblokir pas dibuka', { name: l.name, host: h }))
  }
  if (opts.full) {
    if (/[^\x20-\x7e]/.test(a.name)) errors.push(tr('app.name cuma boleh huruf Latin biasa, soalnya jadi nama file .exe (nama lain bisa diatur di layar Kustomisasi)'))
    if (!/^[a-z0-9][a-z0-9-]{1,40}$/.test(a.slug)) errors.push(tr('app.slug cuma huruf kecil, angka, dan tanda hubung'))
    if (!/^[A-Za-z0-9]{3,40}$/.test(a.dataFolder)) errors.push(tr('app.dataFolder cuma huruf & angka (nama folder di %APPDATA%)'))
    if (!/^_[a-z0-9_]{2,40}$/.test(a.projectFolder)) errors.push(tr('app.projectFolder harus diawali "_" lalu huruf kecil/angka/_'))
    if (!/^[A-Za-z0-9.-]{3,100}$/.test(a.appId)) errors.push(tr('app.appId nggak valid'))
    const re = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/
    for (const d of [...allow, ...p.web.embedSites, ...p.web.unblock, ...p.web.block, ...p.web.googleExtra]) if (!re.test(d)) errors.push(tr('domain nggak valid: {domain}', { domain: d }))
    const e = p.emergency
    // Jalan keluar darurat harus sulit, tapi harus selalu BISA diselesaikan.
    if (e.word.length < 4) errors.push(tr('emergency.word minimal 4 huruf'))
    if (e.paragraphs.length < 5) warnings.push(tr('emergency.paragraphs sebaiknya ≥ 5'))
    if (e.prompts.length < 5) warnings.push(tr('emergency.prompts sebaiknya ≥ 5'))
    e.paragraphs.forEach((x, i) => {
      if (/[^\x20-\x7e]/.test(x)) errors.push(tr('emergency.paragraphs[{i}] berisi huruf non-ASCII, jadi nggak bisa diketik ulang persis', { i }))
      if (/ {2,}/.test(x)) errors.push(tr('emergency.paragraphs[{i}] ada spasi gandanya', { i }))
      if (x.length > 2600) warnings.push(tr('emergency.paragraphs[{i}] sangat panjang ({n} karakter)', { i, n: x.length }))
    })
    if (p.lock.cooldownHours === 0) warnings.push(tr('lock.cooldownHours 0: aturan bisa langsung dilonggarkan'))
    if (e.waitMinutes < 5) warnings.push(tr('emergency.waitMinutes < 5: jalan daruratnya terlalu gampang'))
    try {
      if (p.library.excludeFiles) new RegExp(p.library.excludeFiles, 'i')
    } catch {
      errors.push(tr('library.excludeFiles bukan regex yang valid'))
    }
    for (const x of p.apps.extra) {
      if (!/^[a-z0-9-]{2,30}$/.test(String(x.id ?? ''))) errors.push(tr('apps.extra: id "{id}" nggak valid', { id: String(x.id) }))
      if (!Array.isArray(x.exes) || !x.exes.length || x.exes.some((n) => !/^[a-z0-9 ._+-]+\.exe$/.test(String(n)))) errors.push(tr('apps.extra {id}: exes harus daftar nama .exe huruf kecil', { id: String(x.id) }))
      if (!isObj(x.launch) || !['exe', 'aumid'].includes(String(x.launch.kind))) errors.push(tr('apps.extra {id}: launch.kind harus "exe" atau "aumid"', { id: String(x.id) }))
    }
  }
  return { errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
}
