// Mesin yang sama dengan profil yang sangat berbeda: nilai dijumlah, maksimum per subjek, tanpa Error Log.
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { normalizeProfile } from '../src/shared/profileCore'
import { tempDb, tempDir } from './helpers'

const cpns = normalizeProfile({
  app: { name: 'Belajar CPNS', topic: 'CPNS' },
  terms: { subject: 'bidang', score: 'poin', overall: 'total SKD' },
  subjects: [
    { id: 'TWK', label: 'Wawasan Kebangsaan', scoreMax: 150, raw: { total: 30 } },
    { id: 'TIU', label: 'Intelegensia Umum', scoreMax: 175, raw: { total: 35 } },
    { id: 'TKP', label: 'Karakteristik Pribadi', scoreMax: 225 }
  ],
  score: { max: 225, step: 1, aggregate: 'sum', target: 440, targetFrom: 300 },
  features: { errorLog: false },
  srs: { intervals: [0, 1, 3, 7], newPerDay: 5 },
  decks: [{ id: 'Pancasila', label: 'Pancasila', cards: [{ front: 'Sila 1', back: 'Ketuhanan', topic: 'x' }, { front: 'sila 1', back: 'kembar', topic: 'x' }] }],
  web: { unblock: ['chess.com'], block: ['detik.com'], allowDomains: ['chess.com', 'bkn.go.id'] }
})

let study: typeof import('../src/shared/study')
let store: typeof import('../src/main/studyStore')
let prof: typeof import('../src/shared/profile')
let settings: typeof import('../src/shared/settings')
let policy: typeof import('../src/shared/urlPolicy')
let plan: typeof import('../src/shared/plan')
let lib: typeof import('../src/main/library/scanner')
let trans: typeof import('../src/main/library/transcripts')

beforeAll(async () => {
  vi.resetModules()
  ;(globalThis as Record<string, unknown>).__FORTRESS_PROFILE__ = cpns
  prof = await import('../src/shared/profile')
  study = await import('../src/shared/study')
  store = await import('../src/main/studyStore')
  settings = await import('../src/shared/settings')
  policy = await import('../src/shared/urlPolicy')
  plan = await import('../src/shared/plan')
  lib = await import('../src/main/library/scanner')
  trans = await import('../src/main/library/transcripts')
})

describe('profil CPNS (nilai dijumlah)', () => {
  it('konversi proporsional, batas per subjek, total, dan target per subjek', () => {
    expect(study.rawToBand('TWK', 30)).toBe(150)
    expect(study.rawToBand('TWK', 15)).toBe(75)
    expect(study.validBand(170, 'TWK')).toBe(false)
    expect(study.validBand(170, 'TIU')).toBe(true)
    expect(prof.OVERALL_MAX).toBe(550)
    expect(prof.targetFor('TWK', 440)).toBe(120)
    const e = (skill: string, band: number) => ({ id: 1, day: '2026-01-01', skill, band, source: '', note: '', createdAt: 1 })
    expect(study.latestBands([e('TWK', 100), e('TIU', 120)]).overall).toBeNull()
    expect(study.latestBands([e('TWK', 100), e('TIU', 120), e('TKP', 200)]).overall).toBe(420)
  })
  it('target & pesan memakai istilah profil', () => {
    expect(settings.validateSettingValue('targetBand', 500)).toBe(500)
    expect(() => settings.validateSettingValue('targetBand', 600)).toThrow(/poin harus 0–550/)
    expect(settings.classifyChange('browserEnabled', true, false)).toBe('tighten')
    expect(settings.classifyChange('browserEnabled', false, true)).toBe('loosen')
  })
  it('dek kustom: kartu kembar dibuang, dek aturan tidak ada bila Error Log mati', () => {
    const db = tempDb().raw
    const cards = new store.StudyStore(db).allCards()
    expect(cards.map((c) => c.id)).toEqual(['pancasila:sila 1'])
    expect(Object.keys(study.DECK_LABEL)).toEqual(['pancasila', 'milik'])
  })
  it('subjek baru diterima, subjek asing ditolak', () => {
    const st = new store.StudyStore(tempDb().raw)
    expect(() => st.addScore({ skill: 'Reading', band: 7, day: '2026-01-01', source: '', note: '' })).toThrow(/Bidang tidak valid/)
    st.addScore({ skill: 'TKP', band: 200, day: '2026-01-01', source: '', note: '' })
    expect(st.listScores()).toHaveLength(1)
    expect(plan.buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['TWK', 'TIU'] }).blocks.filter((b) => b.kind === 'study').map((b) => b.skill)).toEqual(['TWK', 'TIU'])
  })
  it('blokir umum bisa dibuka/ditambah per profil; Shorts tetap diblokir', () => {
    const A = policy.DEFAULT_ALLOW_DOMAINS
    expect(policy.evaluateUrl('https://www.chess.com/lessons', 'mainFrame', A).action).toBe('allow')
    expect(policy.evaluateUrl('https://www.detik.com/', 'mainFrame', [...A, 'detik.com']).action).toBe('block')
    expect(policy.evaluateUrl('https://www.tiktok.com/', 'mainFrame', [...A, 'tiktok.com']).action).toBe('block')
    expect(policy.evaluateUrl('https://www.youtube.com/shorts/abc', 'mainFrame', [...A, 'youtube.com']).action).toBe('block')
  })
})

describe('subtitle di sebelah video', () => {
  it('jadi transkrip dan bisa dicari tanpa berkas transkrip', () => {
    const root = tempDir()
    mkdirSync(join(root, 'Bab 1'))
    writeFileSync(join(root, 'Bab 1', 'Pancasila.mp4'), 'x')
    writeFileSync(join(root, 'Bab 1', 'Pancasila.id.srt'), '1\n00:00:05,000 --> 00:00:07,000\nLahirnya Pancasila\n\n2\n00:00:07,000 --> 00:00:09,000\n1 Juni 1945\n')
    writeFileSync(join(root, 'Bab 1', 'Pancasila 2.mp4'), 'x')
    const L = new lib.Library(root)
    L.scan()
    const T = new trans.TranscriptStore(join(root, 'tidak-ada.gz'), () => {}, () => L)
    expect(T.forRel('Bab 1/Pancasila.mp4')?.s).toEqual([[5, 'Lahirnya Pancasila'], [7, '1 Juni 1945']])
    expect(T.forRel('Bab 1/Pancasila 2.mp4')).toBeNull()
    expect(T.search('pancasila 1945')[0]?.t).toBe(5)
  })
})
