import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import profil from '../profil.json'
import { defaultMaterialsRoot, fortressDir } from '../src/main/paths'

const ROOT = resolve('.')

describe('folder proyek boleh bernama apa saja', () => {
  it('ditemukan dari isinya, dan folder materinya sesuai letaknya', () => {
    expect(fortressDir()).toBe(ROOT)
    const dokumen = mkdtempSync(join(tmpdir(), 'fortress-dok-'))
    // Diawali "_" = diletakkan di dalam folder materi. Selain itu (hasil git clone) dibuatkan folder di Dokumen.
    expect(defaultMaterialsRoot(dokumen)).toBe(basename(ROOT).startsWith('_') ? dirname(ROOT) : join(dokumen, profil.app.name))
  })

  it('skrip pemulihan mengenali proses dari foldernya sendiri', () => {
    const ps = readFileSync('tools/pemulihan_sistem.ps1', 'utf8')
    expect(ps).toContain("[regex]::Escape((Split-Path -Parent $PSScriptRoot))")
    for (const isi of [`$AppName = '${profil.app.name}'`, `$DataFolder = '${profil.app.dataFolder}'`, `$HelperExe = '${profil.app.slug}-helper.exe'`]) expect(ps).toContain(isi)
  })
})
