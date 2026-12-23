import type { ExitMode } from './exitMode'
import { SUBJECT_IDS } from './profile'

/** ID subjek dari profil (mis. "Listening", "Matematika"). Tersimpan di riwayat. */
export type Skill = string
export const SKILLS: Skill[] = SUBJECT_IDS

export type BlockKind = 'study' | 'break'
export interface Block {
  kind: BlockKind
  minutes: number
  skill?: Skill
  /** true untuk blok tambahan dari "Lanjut belajar". */
  extension?: boolean
  /** Istirahat yang pernah ditunda di tengah jalan: panjang aslinya dan menit yang sudah terpakai. */
  full?: number
  used?: number
}

export interface Plan {
  preset: PresetId
  blocks: Block[]
  /** Target sesi (opsional): dicentang selama sesi. */
  goals?: SessionGoal[]
}

export interface SessionGoal {
  text: string
  skill: Skill
}

/** ID preset dari profil; 'exam' (urutan ujian) dan 'custom' punya arti khusus di perencana. */
export type PresetId = string

export type SessionState = 'idle' | 'planned' | 'confirmed' | 'studying' | 'break' | 'ended' | 'emergency'

export interface SessionSnapshot {
  state: SessionState
  sessionId: number | null
  plan: Plan | null
  elapsedMs: number
  totalMs: number
  blockIndex: number
  blockRemainingMs: number
  nextBlock: Block | null
  currentBlock: Block | null
  minuteMs: number
  locked: boolean
  requiredMinMinutes: number
  /** Minimum di atas berasal dari penalti pelanggaran, bukan dari Pengaturan. */
  penalized: boolean
  /** Aturan keluar yang berlaku untuk sesi ini. */
  exitMode: ExitMode
  isDev: boolean
}

export type HistoryType =
  | 'session_started'
  | 'session_completed'
  | 'session_extended'
  | 'break_postponed'
  | 'session_exited'
  | 'violation'
  | 'incident'
  | 'settings_changed'
  | 'tamper_detected'
  | 'dev_exit'

export type ViolationKind = 'emergency' | 'abnormal_exit' | 'reboot' | 'recovery_script'

export interface HistoryEntry {
  id: number
  ts: number
  type: HistoryType
  payload: Record<string, unknown>
  prevHash: string
  hash: string
}

export interface ProcInfo {
  pid: number
  name: string
  path: string
  hasWindow: boolean
  windowClass?: string
}

export type ProcAction = 'allow' | 'kill' | 'hide-window'
