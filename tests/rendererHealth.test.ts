import { describe, expect, it, vi } from 'vitest'
vi.mock('electron', () => ({ BrowserWindow: class {} }))
import { shouldHeal } from '../src/main/rendererHealth'

describe('pemulihan proses tab setelah sleep (17-12-2026)', () => {
  it('dua kegagalan membuat proses tab dalam 30 dtk → mulai ulang', () => {
    const now = 1_000_000
    expect(shouldHeal([now], now)).toBe(false)
    expect(shouldHeal([now - 5_000, now], now)).toBe(true)
    expect(shouldHeal([now - 40_000, now], now)).toBe(false)
  })
})
