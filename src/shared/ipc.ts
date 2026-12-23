import type { HistoryEntry, SessionSnapshot, Skill } from './types'
import type { Profile } from './profileCore'
import type { Settings } from './settings'
import type { BadgeState } from './game'

// Nama kanal IPC. Preload hanya meneruskan kanal yang ada di daftar ini.
export const INVOKE_CHANNELS = [
  'session:get',
  'session:plan',
  'session:edit',
  'session:confirm',
  'session:start',
  'session:extend',
  'session:exit',
  'session:commitment',
  'stats:dashboard',
  'history:list',
  'settings:get',
  'settings:update',
  'settings:cancel',
  'lib:tree',
  'lib:search',
  'lib:open',
  'lib:progress',
  'lib:favorite',
  'lib:completed',
  'lib:recent',
  'lib:text',
  'lib:transcode',
  'notes:list',
  'notes:get',
  'notes:save',
  'em:status',
  'em:word',
  'em:open',
  'em:reason',
  'em:typing-error',
  'em:typing',
  'em:essay',
  'em:cancel',
  'em:finish',
  'web:info',
  'apps:catalog',
  'shell:get',
  'shell:launch',
  'shell:activate',
  'shell:winop',
  'shell:snap',
  'shell:popover',
  'shell:pill-view',
  'shell:open',
  'browser:open',
  'browser:log',
  'session:postpone',
  'downloads:list',
  'downloads:open',
  'downloads:folder',
  'app:theme',
  'app:report-error',
  'app:info',
  'app:recovery',
  'lib:transcript',
  'lib:transcript-search',
  'study:summary',
  'study:mistakes',
  'study:mistake-add',
  'study:mistake-update',
  'study:mistake-del',
  'study:mistakes-export',
  'study:scores',
  'study:score-add',
  'study:score-del',
  'study:cards',
  'study:grade',
  'study:card-add',
  'study:card-del',
  'study:card-update',
  'study:cards-add',
  'study:sources',
  'study:source-del',
  'session:goals',
  'session:goal',
  'custom:get',
  'custom:save',
  'custom:reset',
  'custom:export',
  'custom:import',
  'custom:folder',
  'custom:apply',
  'custom:lang',
  'accounts:status',
  'accounts:open',
  'ui:get',
  'ui:set',
  'game:get',
  'game:claim',
  'game:chest',
  'focus:log',
  'feed:round',
  'feed:answer',
  'feed:finish',
  'task:list',
  'task:add',
  'task:update',
  'task:done',
  'task:del',
  'packs:list',
  'packs:apply',
  'recap:save'
] as const

/** Kanal khusus build dev; di build production daftar ini kosong (flag compile-time). */
export const DEV_INVOKE_CHANNELS: readonly string[] = __DEV_BUILD__ ? ['dev:exit'] : []

export const EVENT_CHANNELS = [
  'session:state',
  'session:timeup',
  'session:phase',
  'em:armed',
  'em:opened',
  'web:blocked',
  'web:download',
  'transcode:status',
  'lock:blocked-key',
  'shell:windows',
  'shell:mode',
  'shell:notice',
  'switcher:state',
  'browser:new-tab',
  'browser:key',
  'main:navigate',
  'main:open-material',
  'ui:changed',
  'settings:changed',
  'game:changed'
] as const

export interface AccountInfo {
  id: string
  name: string
  desc: string
  url: string
  color: string
  loggedIn: boolean
}

export type InvokeChannel = (typeof INVOKE_CHANNELS)[number] | 'dev:exit'
export type EventChannel = (typeof EVENT_CHANNELS)[number]

export interface DashboardData {
  todayMinutes: number
  todaySessions: number
  streak: number
  requiredMinMinutes: number
  penaltyMinutes: number
  violations: number
  heatmap: Array<{ day: string; minutes: number }>
  skillMinutes: Record<Skill, number>
  skillMinutesWeek: Record<Skill, number>
  recentSessions: Array<{ id: number; createdAt: number; status: string; plannedMinutes: number; elapsedMinutes: number; preset: string }>
  recentViolations: Array<{ ts: number; kind: string; sessionId: number | null }>
  tampered: { at: number; reason: string | null } | null
  totalMinutes: number
}

export interface HistoryData {
  entries: HistoryEntry[]
  valid: boolean
  brokenAt: number | null
  reason: string | null
  tampered: boolean
}

export interface SettingsData {
  settings: Settings
  pending: Array<{ id: number; key: string; value: unknown; requestedAt: number; effectiveAt: number }>
  locked: boolean
  materialsRoot: string
  /** Mode keluar masih bebas diganti (belum ada sesi terkunci). */
  exitFree: boolean
}

export interface SettingsUpdateResult {
  applied: boolean
  pendingId?: number
  effectiveAt?: number
  kind: 'tighten' | 'loosen' | 'neutral'
}

export interface OpenResult {
  rel: string
  name: string
  type: string
  url: string | null
  progress: { position: number; duration: number; completed: boolean; favorite: boolean } | null
  transcode?: { state: string; progress: number; error?: string; cacheBytes?: number; mode?: string }
  siblings: Array<{ rel: string; name: string; type: string }>
  /** Ada transkrip untuk video ini. */
  hasTranscript?: boolean
  /** Diisi renderer: lompat ke detik ini saat dibuka (dari hasil pencarian transkrip). */
  startAt?: number
  /** File di luar folder materi (dibuka dari File Explorer): tidak ada progres/favorit. */
  external?: { folder: string }
}

export interface StudySummary {
  today: string
  testDate: string | null
  /** Hari menuju tes (0 = hari tes), null bila belum diatur. */
  daysLeft: number | null
  targetBand: number
  dueCards: number
  newCards: number
  reviewedToday: number
  mistakesTotal: number
  mistakesWeek: number
  topPatterns: Array<{ key: string; skill: string; category: string; count: number }>
  bands: Partial<Record<Skill, { band: number; day: string }>>
  overall: number | null
}

/** Keadaan kustomisasi untuk layar Kustomisasi. */
export interface CustomState {
  profile: Profile
  /** Bagian yang sudah diubah dari bawaan. */
  customized: string[]
  materialsRoot: string | null
  /** kustom.json rusak: app memakai profil bawaan. */
  error: string | null
  warnings: string[]
  locked: boolean
}

export interface AppInfo {
  isDev: boolean
  version: string
  materialsRoot: string
  dataDir: string
  helperOk: boolean
  /** PEMULIHAN_SISTEM.bat yang selalu bisa dijalankan di luar app. */
  recovery: string
}

export interface CatalogAppInfo {
  id: string
  name: string
  desc: string
  category: 'office' | 'tools' | 'media' | 'chat'
  color: string
  installed: boolean
  enabled: boolean
  running: boolean
  /** data URL ikon exe (null untuk app paket Store / tidak terbaca). */
  icon: string | null
}

/** Jendela yang tampil di dock & Alt+Tab internal. */
export interface ShellWindowItem {
  hwnd: string
  title: string
  name: string
  appId: string | null
  kind: 'main' | 'browser' | 'app'
  icon: string | null
  min: boolean
  active: boolean
}

/** Mode shell: off = tidak terkunci, lock = sesi terkunci, break = istirahat (komputer bebas). */
export type ShellMode = 'off' | 'lock' | 'break'

export interface ShellState {
  mode: ShellMode
  windows: ShellWindowItem[]
  apps: CatalogAppInfo[]
}

export interface DownloadItem {
  id: string
  name: string
  path: string
  state: 'progressing' | 'completed' | 'cancelled' | 'interrupted' | 'blocked'
  received: number
  total: number
  ts: number
  reason?: string
}

/** Kabar setelah kegiatan belajar: dipakai untuk perayaan kecil di layar. */
export interface GameEvent {
  gained: number
  levelUp: number | null
  title: string
  badges: Array<Pick<BadgeState, 'id' | 'name' | 'desc' | 'icon' | 'tone'>>
}

export interface Task {
  id: number
  createdAt: number
  title: string
  /** ID subjek; kosong = umum. */
  subject: string
  due: string | null
  doneAt: number | null
}
export type TaskInput = Pick<Task, 'title' | 'subject' | 'due'>

/** Paket belajar siap pakai (shared/packs). Isinya tetap di proses utama. */
export interface PackInfo {
  id: string
  label: string
  desc: string
  icon: string
  accent: string
  subjects: string[]
  cards: number
}

export type { SessionSnapshot }
