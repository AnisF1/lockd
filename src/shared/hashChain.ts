import { t } from './i18n'
import { createHash } from 'node:crypto'
import type { HistoryEntry, HistoryType } from './types'

export const GENESIS_HASH = '0'.repeat(64)

/** Serialisasi kanonik: kunci objek diurutkan agar hash stabil. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value)
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  const keys = Object.keys(value as Record<string, unknown>).sort()
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(',')}}`
}

export function computeHash(prevHash: string, ts: number, type: HistoryType, payload: Record<string, unknown>): string {
  return createHash('sha256').update(`${prevHash}|${ts}|${type}|${canonical(payload)}`).digest('hex')
}

export interface ChainVerdict {
  valid: boolean
  /** id entri pertama yang rusak (jika ada). */
  brokenAt: number | null
  reason: string | null
}

export function verifyChain(entries: HistoryEntry[]): ChainVerdict {
  let prev = GENESIS_HASH
  let lastId = 0
  for (const e of entries) {
    if (e.id <= lastId) return { valid: false, brokenAt: e.id, reason: t('Urutan id nggak naik') }
    if (e.prevHash !== prev) return { valid: false, brokenAt: e.id, reason: t('prev_hash nggak cocok (entri dihapus/disisipkan)') }
    const h = computeHash(e.prevHash, e.ts, e.type, e.payload)
    if (h !== e.hash) return { valid: false, brokenAt: e.id, reason: t('Isi entri diubah') }
    prev = e.hash
    lastId = e.id
  }
  return { valid: true, brokenAt: null, reason: null }
}
