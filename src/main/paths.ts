import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, dirname, join, resolve } from 'node:path'
import { IS_DEV } from '../shared/config'
import { PROFILE } from '../shared/profile'
import base from '../../profil.json'

/** Nama folder materi memakai nama bawaan app, bukan nama hasil kustomisasi, supaya tidak berpindah-pindah. */
const BUILD_NAME = base.app.name

// Semua data app di %APPDATA%\<app.dataFolder>. Build dev memakai subfolder "dev" agar
// riwayat (append-only) dari pengujian tidak pernah tercampur dengan riwayat asli.
export const APPDATA = process.env.APPDATA || join(process.env.USERPROFILE || 'C:\\Users\\Default', 'AppData', 'Roaming')
export const DATA_ROOT = join(APPDATA, PROFILE.app.dataFolder)
/** Helper bernama khusus per app, supaya pemulihan satu app tidak menghentikan helper app lain. */
export const HELPER_EXE = `${PROFILE.app.slug}-helper.exe`
export const DATA_DIR = IS_DEV ? join(DATA_ROOT, 'dev') : DATA_ROOT

export const paths = {
  data: DATA_DIR,
  db: join(DATA_DIR, 'fortress.db'),
  chromium: join(DATA_DIR, 'chromium'),
  logs: join(DATA_DIR, 'logs'),
  sessionState: join(DATA_DIR, 'session-state.json'),
  /** Tab browser yang dibuka lagi setelah Lockd memulihkan diri (lihat rendererHealth.ts). */
  restoreTabs: join(DATA_DIR, 'restore-tabs.json'),
  /** Penanda: Lockd sengaja memulai ulang dirinya (pemulihan), bukan mati tidak wajar. */
  selfHeal: join(DATA_DIR, 'self-heal.json'),
  recoveryEvents: join(DATA_DIR, 'recovery-events'),
  tamperFlag: join(DATA_DIR, 'RIWAYAT_DIMANIPULASI.flag'),
  /** Unduhan dari browser Lockd (hanya dokumen/media belajar). */
  downloads: join(DATA_DIR, 'Unduhan')
}

export function ensureDirs(): void {
  for (const d of [paths.data, paths.chromium, paths.logs, paths.recoveryEvents]) mkdirSync(d, { recursive: true })
}

/** Folder resources/ (helper, ffmpeg). Dev: <proyek>/resources. Paket: process.resourcesPath. */
export function resourcesDir(): string {
  const candidates = [
    process.resourcesPath ? join(process.resourcesPath, 'resources') : '',
    process.resourcesPath ?? '',
    resolve(__dirname, '..', '..', 'resources')
  ].filter(Boolean)
  for (const c of candidates) if (existsSync(join(c, 'bin', HELPER_EXE))) return c
  return resolve(__dirname, '..', '..', 'resources')
}

/**
 * ffmpeg untuk transcode .ts: yang ikut paket (resources/bin) bila ada, selain itu ffmpeg yang terpasang di
 * Windows (PATH, atau lokasi umum winget/scoop/choco). Hanya cek file, tanpa menjalankan apa pun.
 */
export function findFfmpeg(resources: string, env: NodeJS.ProcessEnv = process.env, exists: (p: string) => boolean = existsSync): string | null {
  const local = env.LOCALAPPDATA ?? ''
  const home = env.USERPROFILE ?? ''
  const candidates = [
    join(resources, 'bin', 'ffmpeg.exe'),
    ...(env.PATH ?? env.Path ?? '').split(';').filter(Boolean).map((d) => join(d.replace(/^"|"$/g, ''), 'ffmpeg.exe')),
    local && join(local, 'Programs', 'ffmpeg', 'bin', 'ffmpeg.exe'),
    local && join(local, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'),
    home && join(home, 'scoop', 'shims', 'ffmpeg.exe'),
    'C:\\ProgramData\\chocolatey\\bin\\ffmpeg.exe',
    'C:\\ffmpeg\\bin\\ffmpeg.exe'
  ].filter(Boolean)
  return candidates.find((c) => exists(c)) ?? null
}

/** Lokasi folder proyek terakhir yang diketahui (dipakai versi installer yang terpasang di luar folder materi). */
const LOCATION_FILE = join(DATA_ROOT, 'lokasi-fortress.txt')

/** Dikenali dari isinya juga, supaya folder proyek yang diganti nama tetap ditemukan. */
export function isProjectDir(d: string): boolean {
  return existsSync(join(d, 'profil.json')) && existsSync(join(d, 'PEMULIHAN_SISTEM.bat'))
}

/** Folder proyek (profil: app.projectFolder, berisi cache/ dan PEMULIHAN_SISTEM.bat). */
export function fortressDir(): string {
  let d = process.env.PORTABLE_EXECUTABLE_DIR || dirname(process.execPath)
  for (const start of [resolve(__dirname), d]) {
    d = start
    for (let i = 0; i < 8; i++) {
      if (basename(d).toLowerCase() === PROFILE.app.projectFolder.toLowerCase() || isProjectDir(d)) {
        try {
          mkdirSync(DATA_ROOT, { recursive: true })
          writeFileSync(LOCATION_FILE, d, 'utf8')
        } catch {}
        return d
      }
      const up = dirname(d)
      if (up === d) break
      d = up
    }
  }
  try {
    const saved = readFileSync(LOCATION_FILE, 'utf8').trim()
    if (saved && existsSync(saved)) return saved
  } catch {}
  return join(DATA_DIR, 'fortress')
}

/**
 * Root materi bawaan. Proyek yang diletakkan di dalam folder materi (nama foldernya diawali "_"): folder induknya.
 * Selain itu (terpasang dari installer, atau hasil git clone): Dokumen\\<nama app>, dibuat bila belum ada.
 */
export function defaultMaterialsRoot(documents: string): string {
  const d = fortressDir()
  if (basename(d).startsWith('_')) return dirname(d)
  // Folder Dokumen bisa tidak tersedia (mis. dipindah ke OneDrive atau drive yang sedang dilepas): pakai folder data app.
  for (const root of [join(documents, BUILD_NAME), join(DATA_DIR, BUILD_NAME)])
    try {
      mkdirSync(root, { recursive: true })
      return root
    } catch {
      /* coba tempat berikutnya */
    }
  return DATA_DIR
}
