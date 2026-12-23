import { num, t } from './i18n'
import { APP_CATALOG, DEFAULT_DISABLED_APPS } from './appCatalog'
import { DEFAULT_BASE_MIN_MINUTES } from './config'
import { DEFAULT_EXIT_MODE, EXIT_MODES, isExitMode, type ExitMode } from './exitMode'
import { cap, cleanNumber, OVERALL_MAX, PROFILE } from './profile'
import { DEFAULT_ALLOW_DOMAINS } from './urlPolicy'
import { DEFAULT_CHANNELS, type ChannelEntry } from './youtube'

export interface Settings {
  baseMinMinutes: number
  /** Seberapa sulit berhenti sebelum waktu sesi habis (lihat exitMode.ts). */
  exitMode: ExitMode
  allowDomains: string[]
  youtubeChannels: ChannelEntry[]
  /** Tambahan exe di luar katalog (mis. aplikasi kamus offline). */
  allowApps: string[]
  /** ID app katalog (appCatalog.ts) yang dimatikan. */
  disabledApps: string[]
  theme: 'dark' | 'light'
  /** Browser internal boleh dibuka. Mematikan = mengetatkan. */
  browserEnabled: boolean
  /** Tanggal ujian (YYYY-MM-DD) untuk hitung mundur & jadwal ulasan; null = belum diatur. */
  testDate: string | null
  /** Target nilai keseluruhan (mis. band 7, atau 550). */
  targetBand: number
}

export const DEFAULT_SETTINGS: Settings = {
  baseMinMinutes: DEFAULT_BASE_MIN_MINUTES,
  exitMode: DEFAULT_EXIT_MODE,
  allowDomains: DEFAULT_ALLOW_DOMAINS,
  youtubeChannels: DEFAULT_CHANNELS,
  allowApps: [],
  disabledApps: DEFAULT_DISABLED_APPS,
  browserEnabled: PROFILE.features.browser,
  theme: PROFILE.theme.mode,
  testDate: null,
  targetBand: PROFILE.score.target
}

export type ChangeKind = 'tighten' | 'loosen' | 'neutral'

/** Nama pengaturan yang mudah dibaca (untuk Pengaturan & Riwayat). */
export const SETTING_LABELS: Record<string, string> = {
  baseMinMinutes: t('Durasi minimum sesi'),
  exitMode: t('Mode keluar'),
  allowDomains: t('Domain yang diizinkan'),
  youtubeChannels: t('Channel YouTube'),
  allowApps: t('Exe tambahan'),
  disabledApps: t('App yang boleh dipakai'),
  browserEnabled: t('Browser internal'),
  theme: t('Tema'),
  testDate: t('Tanggal {exam}', { exam: PROFILE.terms.exam }),
  targetBand: t('Target {score}', { score: PROFILE.terms.score })
}

function listKey(v: unknown): string {
  if (v && typeof v === 'object' && 'id' in (v as Record<string, unknown>)) return String((v as { id: string }).id).toLowerCase()
  return String(v).toLowerCase()
}

/** Pengetatan berlaku langsung, pelonggaran menunggu cooldown 6 jam, netral langsung. */
export function classifyChange<K extends keyof Settings>(key: K, oldV: Settings[K], newV: Settings[K]): ChangeKind {
  if (key === 'theme' || key === 'testDate' || key === 'targetBand') return 'neutral'
  if (key === 'browserEnabled') return oldV === newV ? 'neutral' : newV ? 'loosen' : 'tighten'
  if (key === 'baseMinMinutes') {
    const a = Number(oldV)
    const b = Number(newV)
    return b > a ? 'tighten' : b < a ? 'loosen' : 'neutral'
  }
  if (key === 'exitMode') {
    const d = EXIT_MODES.indexOf(newV as ExitMode) - EXIT_MODES.indexOf(oldV as ExitMode)
    return d > 0 ? 'tighten' : d < 0 ? 'loosen' : 'neutral'
  }
  const oldSet = new Set((oldV as unknown[]).map(listKey))
  const newSet = new Set((newV as unknown[]).map(listKey))
  const added = [...newSet].some((k) => !oldSet.has(k))
  const removed = [...oldSet].some((k) => !newSet.has(k))
  // disabledApps adalah daftar larangan: menambah = mengetatkan, menghapus = melonggarkan.
  if (key === 'disabledApps') return removed ? 'loosen' : added ? 'tighten' : 'neutral'
  if (added) return 'loosen'
  if (removed) return 'tighten'
  return 'neutral'
}

export function validateSettingValue<K extends keyof Settings>(key: K, v: unknown): Settings[K] {
  switch (key) {
    case 'baseMinMinutes': {
      const n = Math.round(Number(v))
      if (!Number.isFinite(n) || n < 1 || n > 720) throw new Error(t('Durasi minimum harus 1–720 menit'))
      return n as Settings[K]
    }
    case 'exitMode':
      if (!isExitMode(v)) throw new Error(t('Nilai tidak valid'))
      return v as Settings[K]
    case 'theme':
      if (v !== 'dark' && v !== 'light') throw new Error(t('Tema tidak valid'))
      return v as Settings[K]
    case 'browserEnabled':
      if (typeof v !== 'boolean') throw new Error(t('Nilai tidak valid'))
      return v as Settings[K]
    case 'testDate': {
      if (v === null || v === '') return null as Settings[K]
      const d = String(v)
      if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || Number.isNaN(new Date(d + 'T00:00:00').getTime())) throw new Error(t('Tanggal {exam} tidak valid', { exam: PROFILE.terms.exam }))
      return d as Settings[K]
    }
    case 'targetBand': {
      const n = Number(v)
      const { targetMin, step, min } = PROFILE.score
      const k = (n - min) / step
      if (!Number.isFinite(n) || n < targetMin || n > OVERALL_MAX || Math.abs(k - Math.round(k)) > 1e-6)
        throw new Error(t('{target} harus {min}–{max} (kelipatan {step})', { target: cap(SETTING_LABELS.targetBand), min: targetMin, max: OVERALL_MAX, step: num(step) }))
      return cleanNumber(n) as Settings[K]
    }
    case 'allowDomains':
    case 'allowApps': {
      if (!Array.isArray(v)) throw new Error(t('Harus berupa daftar'))
      const re = key === 'allowDomains' ? /^[a-z0-9.-]+\.[a-z]{2,}$/ : /^[a-z0-9 ._-]+\.exe$/
      const out = [...new Set(v.map((x) => String(x).trim().toLowerCase()).filter(Boolean))]
      for (const x of out) if (!re.test(x)) throw new Error(t('Nilai tidak valid: {x}', { x }))
      return out as Settings[K]
    }
    case 'disabledApps': {
      if (!Array.isArray(v)) throw new Error(t('Harus berupa daftar'))
      const ids = new Set(APP_CATALOG.map((a) => a.id))
      const out = [...new Set(v.map((x) => String(x)))]
      for (const x of out) if (!ids.has(x)) throw new Error(t('App tidak dikenal: {x}', { x }))
      return out as Settings[K]
    }
    case 'youtubeChannels': {
      if (!Array.isArray(v)) throw new Error(t('Harus berupa daftar'))
      const out = v.map((c) => ({ id: String(c.id).trim(), handle: String(c.handle ?? '').trim().toLowerCase(), name: String(c.name ?? '').trim() }))
      for (const c of out) if (!/^UC[\w-]{22}$/.test(c.id)) throw new Error(t('Channel ID tidak valid: {id}', { id: c.id }))
      return out as Settings[K]
    }
  }
  throw new Error(t('Pengaturan tidak dikenal'))
}

// ------------------------------------------------------------------ app yang dimatikan: antrean per app

/** Permintaan tertunda untuk disabledApps: app yang dinyalakan lagi setelah cooldown (satu antrean per permintaan). */
export interface EnableRequest {
  enable: string[]
}

export function isEnableRequest(v: unknown): v is EnableRequest {
  return !!v && typeof v === 'object' && Array.isArray((v as EnableRequest).enable)
}

export interface DisabledAppsPlan {
  /** Daftar app mati yang baru (langsung berlaku: mematikan = mengetatkan); null = tidak berubah. */
  applyNow: string[] | null
  /** Antrean lama yang berubah: daftar enable baru, atau null = dibatalkan seluruhnya. */
  updates: Array<{ id: number; enable: string[] | null }>
  /** App yang masuk antrean baru (menunggu cooldown penuh). */
  enqueue: string[]
}

/**
 * Hitung perubahan disabledApps dari daftar yang diminta UI (= keadaan yang diinginkan).
 * - App yang ditambahkan ke daftar mati → langsung mati, dan antreannya (bila ada) dibatalkan.
 * - App yang dinyalakan dan belum mengantre → antrean baru (cooldown penuh). Yang sudah mengantre
 *   tetap pada waktunya sendiri: klik ulang tidak mereset hitungan dan tidak menghapus antrean app lain.
 */
export function planDisabledApps(current: string[], pending: Array<{ id: number; enable: string[] }>, requested: string[]): DisabledAppsPlan {
  const req = new Set(requested)
  const cur = new Set(current)
  const added = [...req].filter((x) => !cur.has(x))
  const applyNow = added.length ? [...current, ...added] : null
  const updates: DisabledAppsPlan['updates'] = []
  const stillQueued = new Set<string>()
  for (const p of pending) {
    const keep = p.enable.filter((x) => !req.has(x))
    if (keep.length !== p.enable.length) updates.push({ id: p.id, enable: keep.length ? keep : null })
    for (const x of keep) stillQueued.add(x)
  }
  const enqueue = current.filter((x) => !req.has(x) && !stillQueued.has(x))
  return { applyNow, updates, enqueue: [...new Set(enqueue)] }
}

/** Terapkan antrean yang jatuh tempo: hanya app di antrean yang dinyalakan; app lain yang dimatikan setelahnya tetap mati. */
export function applyEnableRequest(current: string[], r: EnableRequest): string[] {
  const en = new Set(r.enable)
  return current.filter((x) => !en.has(x))
}

/**
 * Pengetatan daftar (mis. domain dihapus dari allowlist) juga diterapkan ke perubahan yang masih tertunda,
 * supaya perubahan tertunda itu nanti tidak mengembalikan item yang sudah diketatkan tanpa cooldown.
 * Mengembalikan daftar tertunda yang sudah disesuaikan.
 */
export function propagateTighten<T>(pendingValue: T[], oldV: T[], newV: T[]): T[] {
  const removed = new Set(oldV.map(listKey).filter((k) => !new Set(newV.map(listKey)).has(k)))
  return pendingValue.filter((x) => !removed.has(listKey(x)))
}

/** Bentuk lama (sebelum 16-12-2026): antrean disabledApps menyimpan daftar penuh. Ubah ke daftar app yang dinyalakan. */
export function legacyToEnableRequest(current: string[], legacy: string[]): EnableRequest {
  const keep = new Set(legacy)
  return { enable: current.filter((x) => !keep.has(x)) }
}
