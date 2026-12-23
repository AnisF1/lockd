import { describe, expect, it } from 'vitest'
import { PROFILE } from '../src/shared/profile'
import { checkTyping, countWords, duplicateParagraphs, validateEssay } from '../src/shared/emergency'
import { EmergencyFlow } from '../src/main/emergencyFlow'
import type { ExitMode } from '../src/shared/exitMode'
import { FakeMono } from './helpers'

const PARAGRAPHS = PROFILE.emergency.paragraphs
const TASK2_PROMPTS = PROFILE.emergency.prompts

const words = (n: number, w = 'study') => Array.from({ length: n }, (_, i) => `${w}${i}`).join(' ')
const essay = (tag: string) => [words(90, tag + 'a'), words(90, tag + 'b'), words(90, tag + 'c')].join('\n\n')

describe('bank teks', () => {
  it('minimal 20 paragraf ~300 kata, ASCII saja', () => {
    expect(PARAGRAPHS.length).toBeGreaterThanOrEqual(20)
    for (const p of PARAGRAPHS) {
      expect(countWords(p)).toBeGreaterThanOrEqual(270)
      expect(countWords(p)).toBeLessThanOrEqual(340)
      expect(/^[\x20-\x7e]+$/.test(p)).toBe(true)
    }
  })
  it('minimal 30 prompt Task 2', () => {
    expect(TASK2_PROMPTS.length).toBeGreaterThanOrEqual(30)
    expect(new Set(TASK2_PROMPTS).size).toBe(TASK2_PROMPTS.length)
  })
})

describe('validasi', () => {
  it('ketik ulang: satu karakter salah = gagal', () => {
    expect(checkTyping('Hello world.', 'Hello')).toEqual({ ok: true, complete: false, progress: 5 / 12 })
    expect(checkTyping('Hello world.', 'Hello world.').ok).toBe(true)
    expect(checkTyping('Hello world.', 'Hellp')).toEqual({ ok: false, errorAt: 4 })
    expect(checkTyping('Hello world.', 'hello')).toEqual({ ok: false, errorAt: 0 })
    expect(checkTyping('Hello', 'Hello!')).toEqual({ ok: false, errorAt: 5 })
  })
  it('esai: kata, waktu, paragraf duplikat', () => {
    const prev = [essay('x')]
    expect(validateEssay(essay('y'), prev, 41 * 60_000, 250, 40 * 60_000).ok).toBe(true)
    expect(validateEssay(words(100), prev, 41 * 60_000, 250, 40 * 60_000).ok).toBe(false)
    expect(validateEssay(essay('y'), prev, 10 * 60_000, 250, 40 * 60_000).ok).toBe(false)
    const reused = [words(90, 'xa'), words(90, 'new1'), words(90, 'new2')].join('\n\n')
    expect(duplicateParagraphs(reused, prev).length).toBe(1)
    expect(validateEssay(reused, prev, 41 * 60_000, 250, 40 * 60_000).ok).toBe(false)
    // spasi/kapital berbeda tetap dianggap identik
    const tweaked = [words(90, 'xa').toUpperCase().replace(/ /g, '   '), words(90, 'n1'), words(90, 'n2')].join('\n\n')
    expect(duplicateParagraphs(tweaked, prev).length).toBe(1)
  })
})

describe('alur emergency (monotonic)', () => {
  function flow(prev: string[] = [], mode: ExitMode = 'sangat') {
    const mono = new FakeMono()
    let r = 0
    const f = new EmergencyFlow({ monoNow: mono.now, rnd: () => ((r = (r + 0.37) % 1), r), previousEssays: () => prev, mode: () => mode })
    return { f, mono }
  }

  it('kata DARURAT harus diketik dalam 5 detik setelah kombinasi', () => {
    const { f, mono } = flow()
    expect(f.submitWord('DARURAT')).toBe(false) // belum di-arm
    f.arm()
    mono.advance(6000)
    expect(f.submitWord('DARURAT')).toBe(false)
    f.arm()
    mono.advance(2000)
    expect(f.submitWord('DARURAT')).toBe(true)
    expect(f.status().stage).toBe(1)
  })

  it('tahap 1 → 4 lengkap dan hitung mundur tidak bisa dipercepat', () => {
    const { f, mono } = flow([essay('old')])
    f.arm()
    f.submitWord('darurat')
    expect(f.submitReason(words(50)).stage).toBe(1)
    let s = f.submitReason(words(100))
    expect(s.stage).toBe(2)
    const firstIdx = s.paragraphIndex
    s = f.typingError()
    expect(s.paragraphIndex).not.toBe(firstIdx) // paragraf baru
    s = f.submitTyping(s.paragraph!.slice(0, -1) + 'X') // satu typo
    expect(s.stage).toBe(2)
    s = f.submitTyping(s.paragraph!)
    expect(s.stage).toBe(3)
    expect(f.submitEssay(essay('new')).stage).toBe(3) // belum 40 menit
    mono.advance(40 * 60_000)
    s = f.submitEssay(essay('new'))
    expect(s.stage).toBe(4)
    expect(f.canFinish()).toBe(false)
    expect(() => f.finish()).toThrow()
    mono.advance(15 * 60_000 - 1)
    expect(f.canFinish()).toBe(false)
    mono.advance(1)
    expect(f.canFinish()).toBe(true)
    const out = f.finish()
    expect(countWords(out.reason!)).toBe(100)
    expect(out.prompt!.length).toBeGreaterThan(20)
    expect(out.mode).toBe('sangat')
  })

  it('mode tidak ketat: tombol Keluar langsung ke hitung mundur 1 menit, tanpa alasan', () => {
    const { f, mono } = flow([], 'santai')
    expect(f.open()).toBe(true)
    expect(f.status()).toMatchObject({ stage: 4, stages: [4], mode: 'santai', countdownTotalMs: 60_000 })
    mono.advance(59_999)
    expect(f.canFinish()).toBe(false)
    expect(() => f.submitReason(words(100))).toThrow()
    mono.advance(1)
    expect(f.finish()).toEqual({ mode: 'santai' })
    expect(f.status().stage).toBe(0)
    // pintasan darurat tetap berlaku
    f.arm()
    expect(f.submitWord('EMERGENCY')).toBe(true)
    expect(f.status().stage).toBe(4)
  })

  it('mode ketat: alasan 50 kata lalu 5 menit; tidak ada tombol, ketik ulang, atau esai', () => {
    const { f, mono } = flow([], 'ketat')
    expect(f.open()).toBe(false)
    f.arm(); f.submitWord('DARURAT')
    expect(f.submitReason(words(49)).stage).toBe(1)
    expect(f.submitReason(words(50)).stage).toBe(4)
    mono.advance(5 * 60_000 - 1)
    expect(f.canFinish()).toBe(false)
    mono.advance(1)
    const out = f.finish()
    expect(Object.keys(out).sort()).toEqual(['mode', 'reason'])
  })

  it('membatalkan mengulang dari tahap pertama; mode dikunci sejak alur dibuka', () => {
    let mode: ExitMode = 'ketat'
    const mono = new FakeMono()
    const f = new EmergencyFlow({ monoNow: mono.now, previousEssays: () => [], mode: () => mode })
    f.arm(); f.submitWord('DARURAT'); f.submitReason(words(50))
    mode = 'santai'
    expect(f.status()).toMatchObject({ stage: 4, mode: 'ketat', countdownTotalMs: 5 * 60_000 })
    mono.advance(60_000)
    expect(f.canFinish()).toBe(false)
    f.cancel()
    mono.advance(10 * 60_000)
    expect(f.canFinish()).toBe(false)
    mode = 'ketat'
    f.arm(); f.submitWord('DARURAT')
    expect(f.status().stage).toBe(1)
  })

  it('paragraf esai identik dengan esai darurat sebelumnya → ulang dari tahap 1', () => {
    const old = essay('old')
    const { f, mono } = flow([old])
    f.arm(); f.submitWord('DARURAT'); f.submitReason(words(120))
    const s = f.status(); f.submitTyping(s.paragraph!)
    mono.advance(41 * 60_000)
    const r = f.submitEssay([old.split('\n\n')[0], words(90, 'q'), words(90, 'w')].join('\n\n'))
    expect(r.stage).toBe(1)
    expect(r.message).toMatch(/sama persis/)
  })

  it('app restart = alur hilang (instance baru mulai dari 0)', () => {
    const { f } = flow()
    f.arm(); f.submitWord('DARURAT')
    expect(f.status().stage).toBe(1)
    const { f: f2 } = flow()
    expect(f2.status().stage).toBe(0)
  })
})
