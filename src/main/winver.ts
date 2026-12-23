import { release } from 'node:os'

/** Nomor build Windows, mis. 19045 (Windows 10 22H2) atau 26100 (Windows 11 24H2). */
export const buildOf = (rel: string): number => Number(rel.split('.')[2]) || 0

/** Windows 11 dimulai dari build 22000. */
export const isWin10 = (rel = release()): boolean => buildOf(rel) < 22000
