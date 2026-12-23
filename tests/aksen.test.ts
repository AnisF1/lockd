import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ACCENTS } from '../src/shared/accents'

/** Terang relatif (WCAG) dari warna oklch(L% C H); `hitam` = bagian hitam yang dicampurkan di oklab. */
function terang(oklch: string, hitam = 0): number {
  const [l, c, h] = oklch.match(/[\d.]+/g)!.map(Number)
  const k = 1 - hitam
  const [L, a, b] = [(l / 100) * k, c * Math.cos((h * Math.PI) / 180) * k, c * Math.sin((h * Math.PI) / 180) * k]
  const [x, y, z] = [L + 0.3963377774 * a + 0.2158037573 * b, L - 0.1055613458 * a - 0.0638541728 * b, L - 0.0894841775 * a - 1.291485548 * b].map((v) => v ** 3)
  const rgb = [4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z, -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z, -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z].map((v) => Math.min(1, Math.max(0, v)))
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]
}
/** Warna bawaan di styles.css (#4f46e5), yang tidak ditulis ulang di ACCENTS. */
const INDIGO = 'oklch(51.1% 0.262 276.966)'
const putih = (y: number): number => 1.05 / (y + 0.05)

describe('tombol utama', () => {
  it('tulisan putihnya kontras di semua warna, juga saat disorot', () => {
    const css = readFileSync(new URL('../src/renderer/src/styles.css', import.meta.url), 'utf8')
    const hitam = Number(css.match(/--color-accent-hover: color-mix\(in oklab, var\(--accent-strong\), black (\d+)%\)/)![1]) / 100
    const tombol = readFileSync(new URL('../src/renderer/src/components/ui.tsx', import.meta.url), 'utf8').match(/primary: '(.+?)'/)![1]
    expect(tombol).toContain('bg-accent-strong text-white hover:bg-accent-hover ')
    for (const [nama, { vars }] of Object.entries(ACCENTS)) {
      const kuat = vars['--accent-strong'] ?? INDIGO
      expect(putih(terang(kuat)), nama).toBeGreaterThanOrEqual(4.5)
      expect(putih(terang(kuat, hitam)), `${nama} disorot`).toBeGreaterThan(putih(terang(kuat)))
    }
  })
})
