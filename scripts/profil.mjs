// Baca profil.json + konten.json lewat kode yang sama dengan app (src/shared/profileCore.ts, tanpa langkah kompilasi).
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkProfile, normalizeProfile } from '../src/shared/profileCore.ts'

export const ROOT = resolve(import.meta.dirname, '..')

export function readJson(file) {
  if (!existsSync(file)) return {}
  try {
    return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''))
  } catch (e) {
    throw new Error(`${file} bukan JSON yang valid: ${e.message}`)
  }
}

export function loadProfile(dir = ROOT) {
  return normalizeProfile(readJson(join(dir, 'profil.json')), readJson(join(dir, 'konten.json')))
}

export function checkFull(profile) {
  return checkProfile(profile, { full: true })
}
