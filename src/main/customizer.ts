import { isLang, t } from '../shared/i18n'
import { app, dialog, type BrowserWindow } from 'electron'
import { existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, parse, resolve } from 'node:path'
import type { CustomState } from '../shared/ipc'
import { checkProfile, pickCustom, type Profile } from '../shared/profileCore'
import { PACKS } from '../shared/packs'
import { writeFileSafe } from './safeFile'
import { ACTIVE_PROFILE, BUILD_PROFILE, CUSTOM_FILE, customError, mergeCustom, readCustom, type CustomFile } from './profileBoot'

/**
 * Layar Kustomisasi: menyimpan perubahan profil di kustom.json (folder data app), terpisah dari profil bawaan.
 * - Tidak bisa dipakai selama sesi (sama seperti Pengaturan).
 * - Aturan kunci, darurat, domain, dan app tidak bisa diubah dari sini (lihat pickCustom): pelonggaran tetap
 *   harus lewat Pengaturan dengan cooldown.
 * - Berlaku setelah app dimuat ulang, karena semua layar dan aturan membaca profil saat mulai.
 */
export class Customizer {
  constructor(
    private readonly busy: () => boolean,
    private readonly win: () => BrowserWindow | null,
    private readonly downloadsDir: string,
    private readonly log: (m: string) => void
  ) {}

  private guard(): void {
    if (this.busy()) throw new Error(t('Kustomisasi terkunci selama sesi berjalan'))
  }

  private file(): CustomFile {
    try {
      return readCustom()
    } catch {
      return {}
    }
  }

  state(): CustomState {
    const f = this.file()
    return {
      // Teks darurat tidak ikut dikirim: tidak bisa diubah dari dalam app.
      profile: { ...ACTIVE_PROFILE, emergency: { ...ACTIVE_PROFILE.emergency, paragraphs: [], prompts: [] } },
      customized: Object.keys(f.profile ?? {}),
      materialsRoot: f.materialsRoot ?? null,
      error: customError,
      warnings: checkProfile(ACTIVE_PROFILE).warnings,
      locked: this.busy()
    }
  }

  private write(f: CustomFile): void {
    mkdirSync(dirname(CUSTOM_FILE), { recursive: true })
    writeFileSafe(CUSTOM_FILE, JSON.stringify({ ...f, savedAt: Date.now() }, null, 2))
  }

  /** Periksa lalu simpan. Hanya bagian yang dikirim yang berubah; bagian lain tetap mengikuti yang tersimpan. */
  save(patch: unknown): { warnings: string[] } {
    this.guard()
    const f = this.file()
    const next = { ...(f.profile ?? {}), ...pickCustom(patch) }
    const p = this.check(next)
    this.write({ ...f, profile: next })
    this.log(`kustomisasi disimpan: ${Object.keys(pickCustom(patch)).join(', ')}`)
    return { warnings: p.warnings }
  }

  private check(raw: unknown): { profile: Profile; warnings: string[] } {
    const profile = mergeCustom(raw)
    const { errors, warnings } = checkProfile(profile)
    if (errors.length) throw new Error(errors.join('. '))
    return { profile, warnings }
  }

  /** Kembalikan satu bagian (mis. 'subjects') atau semuanya ke bawaan. Riwayat, catatan, dan kartu tidak dihapus. */
  reset(section?: string): void {
    this.guard()
    const f = this.file()
    if (!section) {
      const { materialsRoot, lang } = f
      if (materialsRoot || lang) this.write({ materialsRoot, lang })
      else rmSync(CUSTOM_FILE, { force: true })
    } else {
      const profile = { ...(f.profile ?? {}) }
      delete profile[section]
      this.write({ ...f, profile })
    }
    this.log(`kustomisasi dikembalikan: ${section ?? 'semua'}`)
  }

  /** Pasang paket belajar: mengganti subjek, kartu, strategi, timer, dan skala nilai. Kartu buatan sendiri tidak tersentuh. */
  applyPack(id: string): void {
    this.guard()
    const pack = PACKS.find((p) => p.id === id)
    if (!pack) throw new Error(t('Paket tidak ditemukan'))
    const { profile: _old, ...rest } = this.file()
    if (pack.patch) {
      const profile = pickCustom({ ...pack.patch, theme: { accent: pack.accent } })
      this.check(profile)
      this.write({ ...rest, profile })
    } else this.write(rest)
    this.log(`paket belajar: ${id}`)
  }

  export(): string {
    if (!existsSync(this.downloadsDir)) mkdirSync(this.downloadsDir, { recursive: true })
    const file = join(this.downloadsDir, `kustomisasi-${BUILD_PROFILE.app.slug}-${new Date().toISOString().slice(0, 10)}.json`)
    writeFileSync(file, JSON.stringify({ jenis: 'kustomisasi-fortress', versi: 1, profile: pickCustom(ACTIVE_PROFILE) }, null, 2), 'utf8')
    return file
  }

  /** Teks JSON hasil ekspor (atau potongan profil.json). Mengganti kustomisasi yang ada. */
  import(text: string): { warnings: string[] } {
    this.guard()
    if (text.length > 8 * 1024 * 1024) throw new Error(t('Berkas terlalu besar'))
    let raw: unknown
    try {
      raw = JSON.parse(text.replace(/^﻿/, ''))
    } catch {
      throw new Error(t('Isi berkas bukan JSON yang valid'))
    }
    const body = raw && typeof raw === 'object' && 'profile' in raw ? (raw as { profile: unknown }).profile : raw
    const picked = pickCustom(body)
    if (!Object.keys(picked).length) throw new Error(t('Berkas ini tidak berisi pengaturan yang bisa dipakai'))
    const { warnings } = this.check(picked)
    this.write({ ...this.file(), profile: picked })
    this.log('kustomisasi diimpor')
    return { warnings }
  }

  async chooseFolder(): Promise<string | null> {
    this.guard()
    const w = this.win()
    const opts: Electron.OpenDialogOptions = { title: t('Pilih folder materi belajar'), properties: ['openDirectory'], defaultPath: this.file().materialsRoot ?? undefined }
    const r = w ? await dialog.showOpenDialog(w, opts) : await dialog.showOpenDialog(opts)
    if (r.canceled || !r.filePaths[0]) return null
    this.setFolder(r.filePaths[0])
    return r.filePaths[0]
  }

  setFolder(dir: string | null): void {
    this.guard()
    if (dir) checkMaterialsFolder(dir)
    this.write({ ...this.file(), materialsRoot: dir })
    this.log(`folder materi: ${dir ?? '(bawaan)'}`)
  }

  /** Bahasa app. Berlaku setelah dimuat ulang, karena semua layar dan pesan dibuat saat mulai. */
  setLang(lang: unknown): void {
    this.guard()
    if (!isLang(lang)) throw new Error(t('Bahasa tidak dikenal'))
    this.write({ ...this.file(), lang })
    this.log(`bahasa: ${lang}`)
  }

  relaunch(): void {
    this.guard()
    this.log('dimuat ulang untuk menerapkan kustomisasi')
    app.relaunch()
    setTimeout(() => app.quit(), 150)
  }
}

/** Seluruh drive atau folder sistem tidak bisa jadi folder materi: pemindaiannya lama dan isinya bukan materi. */
export function checkMaterialsFolder(dir: string): void {
  const abs = resolve(dir)
  if (!existsSync(abs) || !statSync(abs).isDirectory()) throw new Error(t('Folder tidak ditemukan'))
  if (parse(abs).root.toLowerCase() === abs.toLowerCase()) throw new Error(t('Pilih folder materi, bukan seluruh drive'))
  const low = abs.toLowerCase()
  for (const v of [process.env.SystemRoot, process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.ProgramData, process.env.APPDATA, process.env.LOCALAPPDATA]) {
    const b = v?.toLowerCase()
    if (b && (low === b || low.startsWith(b + '\\'))) throw new Error(t('Folder sistem Windows tidak bisa dipakai sebagai folder materi'))
  }
  if (process.env.USERPROFILE && low === process.env.USERPROFILE.toLowerCase()) throw new Error(t('Pilih folder yang lebih khusus, misalnya Dokumen\\Materi'))
}

/** Folder materi pilihan pengguna, bila masih ada. */
export function customMaterialsRoot(): string | null {
  try {
    const d = readCustom().materialsRoot
    if (!d) return null
    checkMaterialsFolder(d)
    return d
  } catch {
    return null
  }
}
