import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ACCENTS } from '../src/shared/accents'

const baca = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')

describe('logo', () => {
  it('bentuknya sama di app, layar pembuka, dan ikon exe', () => {
    const [, busur, lubang] = baca('src/renderer/src/components/Logo.tsx').match(/BESAR = \{.*?busur: '(.+?)', lubang: '(.+?)'/)!
    for (const p of ['src/renderer/index.html', 'scripts/make-icon.cjs', 'build/icon.svg']) {
      expect(baca(p), p).toContain(busur)
      expect(baca(p), p).toContain(lubang)
    }
  })
  it('layar pembuka punya dua warna untuk tiap tema; indigo memakai bawaannya', () => {
    const html = baca('src/renderer/index.html')
    const css = baca('src/renderer/src/styles.css')
    for (const v of ['--brand-500', '--brand-700']) {
      expect(html).toContain(css.match(new RegExp(`${v}: (oklch\\(.+?\\));`))![1])
      for (const [nama, { vars }] of Object.entries(ACCENTS)) if (nama !== 'indigo') expect(vars[v], nama).toMatch(/^oklch\(/)
    }
  })
})
