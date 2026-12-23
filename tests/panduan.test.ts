import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { EN } from '../src/shared/i18n/en'
import { ISI } from '../src/shared/i18n/isi'
import { PANDUAN, REPO } from '../src/web/utama/isi'
import { PEMULIHAN } from '../src/web/utama/isiPasang'

const baca = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n')
const ID = baca('docs/PANDUAN.md')
const GUIDE = baca('docs/GUIDE.md')
/** Alamat bagian yang dibuat GitHub dari judulnya. */
const bagian = (s: string): string[] => [...s.matchAll(/^## (.+)$/gm)].map((m) => m[1].toLowerCase().replace(/[^\p{L}\p{N} -]/gu, '').replace(/ /g, '-'))

describe('panduan pengguna', () => {
  it('versi Inggris dan Indonesia punya susunan, tombol, dan perintah yang sama', () => {
    const rangka = (s: string): string[] => s.split('\n').map((b) => b.match(/^(#+|\||\s*- |\d+\. |>)/)?.[0] ?? (b.trim() ? 'teks' : ''))
    expect(rangka(GUIDE)).toEqual(rangka(ID))
    // Yang memang beda bahasa: tombol spasi dan panah, rumus, kalimat komitmen, dan nama berkas contoh.
    const kode = (s: string): string[] => [...s.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]).filter((x) => !/^(Spasi|Space|Win\+(panah|arrow))$|menit|minutes|selama|hours|panduan\.|<.+>/.test(x)).sort()
    expect(kode(GUIDE)).toEqual(kode(ID))
    expect(GUIDE + ID).not.toMatch(/\{\{|\bundefined\b/)
  })
  it('tombol dan menu di panduan Inggris sama dengan tulisan di app', () => {
    const app = new Set([...Object.values(EN), ...Object.values(ISI)])
    const label = ['Break', 'DEV: End', 'Leave', 'Leave now', 'Keep studying', 'Plan a session', 'Exit mode while studying', 'Not strict', 'Strict', 'Very strict', 'Arrange widgets', 'My material', 'Saved', 'Open customisation', 'Exam Day', 'Custom', 'Left early', 'Violation', 'Forgot', 'Unsure', 'Got it', 'Tasks', 'Library', 'Evaluation', 'Notes', 'Progress', 'History', 'Settings', 'Best for', 'How to start', 'What you have to do', 'Shown in History as']
    for (const l of label) {
      expect(app, l).toContain(l)
      expect(GUIDE).toContain(l)
    }
  })
  it('README dan web membuka panduan dalam bahasanya sendiri', () => {
    for (const [lang, readme, berkas] of [['en', 'README.md', 'docs/GUIDE.md'], ['id', 'README.id.md', 'docs/PANDUAN.md']] as const) {
      expect(PANDUAN[lang]).toBe(`${REPO}/blob/main/${berkas}`)
      const taut = [...baca(readme).matchAll(/docs\/\w+\.md(?:#([\w-]+))?/g)]
      expect(taut.length).toBeGreaterThan(0)
      for (const [t, judul] of taut) {
        expect(t.split('#')[0], readme).toBe(berkas)
        expect(existsSync(new URL(`../${berkas}`, import.meta.url))).toBe(true)
        if (judul) expect(bagian(baca(berkas)), t).toContain(judul)
      }
    }
    expect(GUIDE).toContain('(PANDUAN.md)')
    expect(ID).toContain('(GUIDE.md)')
  })
  it('letak file pemulihan darurat sama dengan yang ada di halaman cara pasang', () => {
    for (const s of [ID, GUIDE]) expect(s).toContain(`**\`${PEMULIHAN}\`**`)
  })
})
