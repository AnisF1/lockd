// HARUS menjadi impor pertama di main/index.ts: modul lain membaca profil saat dimuat.
// Hanya mengimpor profileCore (tanpa profile/config/paths) supaya tidak ada yang terlanjur memakai profil dasar.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import base from '../../profil.json'
import content from '../../konten.json'
import { initI18n, isLang, t, type Lang } from '../shared/i18n'
import { EN } from '../shared/i18n/en'
import { ISI, LAMA } from '../shared/i18n/isi'
import '../shared/packs' // mengisi kamus isi dengan terjemahan paket belajar
import daruratEn from '../shared/i18n/darurat-en.json'
import { kunciKartu, penerjemah, terjemahkan } from '../shared/i18n/terjemah'
import { checkProfile, normalizeProfile, pickCustom, setProfileTranslator, type Profile } from '../shared/profileCore'

const KONTEN = kunciKartu(content)

/** Profil bawaan build ini (tanpa kustomisasi pengguna). */
export const BUILD_PROFILE: Profile = normalizeProfile(base, KONTEN)

const APPDATA = process.env.APPDATA || join(process.env.USERPROFILE || 'C:\\Users\\Default', 'AppData', 'Roaming')
/** Kustomisasi dari dalam app (layar Kustomisasi). Terpisah dari profil bawaan, jadi "Kembalikan bawaan" selalu bisa. */
export const CUSTOM_FILE = join(APPDATA, BUILD_PROFILE.app.dataFolder, ...(__DEV_BUILD__ ? ['dev'] : []), 'kustom.json')

export interface CustomFile {
  savedAt?: number
  /** Folder materi pilihan pengguna; kosong = folder induk proyek. */
  materialsRoot?: string | null
  profile?: Record<string, unknown>
  /** Bahasa app; kosong = mengikuti Windows. */
  lang?: Lang
}

export function readCustom(): CustomFile {
  if (!existsSync(CUSTOM_FILE)) return {}
  const raw = JSON.parse(readFileSync(CUSTOM_FILE, 'utf8')) as CustomFile
  return raw && typeof raw === 'object' ? raw : {}
}

/** Gabungkan kustomisasi ke profil bawaan. Kunci yang tidak boleh diubah dari dalam app dibuang (pickCustom). */
export function mergeCustom(custom: unknown): Profile {
  return berbahasa(normalizeProfile(base, KONTEN, kunciKartu(pickCustom(custom))))
}

function windowsLang(): Lang {
  // Khusus uji (build dev): bahasa ditentukan skrip, supaya hasilnya sama di semua laptop.
  if (__DEV_BUILD__ && isLang(process.env.FORTRESS_LANG)) return process.env.FORTRESS_LANG
  return /^(id|ms|jv|su)\b/i.test(Intl.DateTimeFormat().resolvedOptions().locale) ? 'id' : 'en'
}

let ACTIVE_LANG: Lang = 'id'

/** Isi profil dalam bahasa yang dipilih. */
function berbahasa(p: Profile): Profile {
  const out = terjemahkan(p, penerjemah(ISI, ACTIVE_LANG, LAMA))
  if (ACTIVE_LANG === 'en') out.emergency = { ...out.emergency, ...daruratEn, word: out.emergency.word === 'DARURAT' ? 'EMERGENCY' : out.emergency.word }
  return out
}

/** Diisi bila kustom.json rusak: app tetap jalan dengan profil bawaan, dan pesannya ditampilkan. */
export let customError: string | null = null
export let customFile: CustomFile = {}

try {
  customFile = readCustom()
} catch (e) {
  customError = (e as Error).message
}
ACTIVE_LANG = isLang(customFile.lang) ? customFile.lang : windowsLang()
initI18n(ACTIVE_LANG, EN)
setProfileTranslator(t)

let active = mergeCustom({})
try {
  if (customFile.profile) {
    const p = mergeCustom(customFile.profile)
    const { errors } = checkProfile(p)
    if (errors.length) customError = errors.join('; ')
    else active = p
  }
} catch (e) {
  customError = (e as Error).message
}
;(globalThis as Record<string, unknown>).__FORTRESS_PROFILE__ = active

export const ACTIVE_PROFILE: Profile = active

/** Salinan untuk tampilan: isi kartu, teks darurat, dan daftar domain tetap di proses utama. */
export function rendererProfile(): string {
  const p = { ...active, decks: active.decks.map((d) => ({ ...d, cards: [] })), emergency: { ...active.emergency, paragraphs: [], prompts: [] } }
  return JSON.stringify(p)
}
