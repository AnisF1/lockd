import { describe, expect, it } from 'vitest'
import { writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { gzipSync } from 'node:zlib'
import { join } from 'node:path'
import { StudyStore } from '../src/main/studyStore'
import { tempDir } from './helpers'
import { TranscriptStore } from '../src/main/library/transcripts'
import { PROFILE } from '../src/shared/profile'
import { buildPlan } from '../src/shared/plan'
import { classifyChange, validateSettingValue } from '../src/shared/settings'
import { addDays, buildQueue, daysBetween, gradeCard, jurusFor, latestBands, mistakePatterns, mistakesCsv, rawToBand, roundBand, type ReviewCard } from '../src/shared/study'

describe('pengulangan berjarak', () => {
  it('ingat naik kotak, lupa kembali ke kotak 1 besok, ragu tetap', () => {
    // kartu baru yang langsung diingat lompat ke kotak 2 (2 hari); lupa/ragu mulai dari kotak 1
    const a = gradeCard(null, 2, '2026-12-16')
    expect(a).toMatchObject({ box: 2, due: '2026-12-18', reviews: 1, lapses: 0 })
    expect(gradeCard(null, 1, '2026-12-16')).toMatchObject({ box: 1, due: '2026-12-17' })
    expect(gradeCard(null, 0, '2026-12-16')).toMatchObject({ box: 1, due: '2026-12-17', lapses: 1 })
    const b = gradeCard({ ...a, box: 3 }, 2, '2026-12-16')
    expect(b).toMatchObject({ box: 4, due: '2026-12-23' })
    expect(gradeCard(b, 0, '2026-12-20')).toMatchObject({ box: 1, due: '2026-12-21', lapses: 1 })
    expect(gradeCard(b, 1, '2026-12-20')).toMatchObject({ box: 4, due: '2026-12-23' })
  })
  it('jadwal dipadatkan menjelang tanggal tes (paling lambat H-1)', () => {
    expect(gradeCard({ box: 5, due: '2026-12-16', reviews: 3, lapses: 0 }, 2, '2026-12-16', '2026-12-28').due).toBe('2026-12-27')
    expect(gradeCard({ box: 1, due: '2026-12-16', reviews: 1, lapses: 0 }, 2, '2026-12-16', '2026-12-28').due).toBe('2026-12-18')
    // tes sudah lewat: aturan normal
    expect(gradeCard({ box: 5, due: '2026-12-30', reviews: 3, lapses: 0 }, 2, '2026-12-30', '2026-12-28').due).toBe('2027-01-29')
  })
  it('antrean: jatuh tempo dulu, aturan baru, lalu maks. 15 kartu baru', () => {
    const mk = (id: string, deck: ReviewCard['deck'], due: string | null, box = 0): ReviewCard => ({ id, deck, topic: '', front: id, hint: '', back: '', ex: '', source: '', box, due, reviews: 0, lapses: 0 })
    const cards = [mk('lama', 'kolokasi', '2026-12-10', 2), mk('besok', 'kolokasi', '2026-12-17', 2), mk('aturan', 'aturan', null), ...Array.from({ length: 30 }, (_, i) => mk('baru' + i, 'kolokasi', null))]
    const q = buildQueue(cards, '2026-12-16')
    expect(q[0].id).toBe('lama')
    expect(q[1].id).toBe('aturan')
    expect(q.some((c) => c.id === 'besok')).toBe(false)
    expect(q.filter((c) => !c.due).length).toBe(15)
  })
  it('tanggal', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(daysBetween('2026-12-16', '2026-12-28')).toBe(12)
  })
})

describe('skor band', () => {
  it('pembulatan IELTS', () => {
    expect(roundBand(6.125)).toBe(6)
    expect(roundBand(6.25)).toBe(6.5)
    expect(roundBand(6.625)).toBe(6.5)
    expect(roundBand(6.75)).toBe(7)
    expect(roundBand(7)).toBe(7)
  })
  it('skor mentah → band', () => {
    expect(rawToBand('Listening', 30)).toBe(7)
    expect(rawToBand('Listening', 29)).toBe(6.5)
    expect(rawToBand('Reading', 33)).toBe(7.5)
    expect(rawToBand('Reading', 2)).toBe(0)
  })
  it('skor terbaru per skill & overall', () => {
    const s = (skill: 'Listening' | 'Reading' | 'Writing' | 'Speaking', band: number, day: string, createdAt = 1) => ({ id: 1, createdAt, day, skill, band, source: '', note: '' })
    expect(latestBands([s('Listening', 6, '2026-12-01'), s('Listening', 7, '2026-12-10')]).overall).toBeNull()
    const r = latestBands([s('Listening', 7, '2026-12-10'), s('Reading', 7.5, '2026-12-10'), s('Writing', 6, '2026-12-11'), s('Speaking', 6.5, '2026-12-12'), s('Writing', 5.5, '2026-12-01')])
    expect(r.bySkill.Writing?.band).toBe(6)
    expect(r.overall).toBe(7) // 27/4 = 6.75 → 7
  })
})

describe('Error Log, kartu, target sesi (StudyStore)', () => {
  const db = new DatabaseSync(':memory:')
  const st = new StudyStore(db)
  it('kesalahan disimpan, divalidasi, dan aturannya jadi kartu', () => {
    expect(() => st.addMistake({ day: '2026-12-16', skill: 'Writing', category: 'Article', source: '', mine: '', right: '', why: '', rule: '' })).toThrow()
    expect(() => st.addMistake({ day: '2026-12-16', skill: 'Hacking' as never, category: 'x', source: '', mine: 'a', right: '', why: '', rule: '' })).toThrow()
    const id = st.addMistake({ day: '2026-12-16', skill: 'Writing', category: 'Article', source: 'Cambridge 19', mine: 'the people is', right: 'people are', why: 'jamak', rule: 'people = jamak → are' })
    st.addMistake({ day: '2026-12-15', skill: 'Writing', category: 'Article', source: '', mine: 'a informations', right: 'information', why: '', rule: '' })
    st.addMistake({ day: '2026-12-15', skill: 'Reading', category: 'TFNG', source: '', mine: 'FALSE', right: 'NOT GIVEN', why: '', rule: 'FALSE hanya bila bertentangan' })
    expect(st.listMistakes()).toHaveLength(3)
    expect(mistakePatterns(st.listMistakes())[0]).toMatchObject({ key: 'Writing · Article', count: 2 })
    const rules = st.allCards().filter((c) => c.deck === 'aturan')
    expect(rules.map((c) => c.id).sort()).toEqual([`m${id}`, `m${id + 2}`].sort())
    expect(rules.find((c) => c.id === `m${id}`)?.back).toContain('people are')
    expect(mistakesCsv(st.listMistakes())).toContain('"the people is"')
    st.deleteMistake(id)
    expect(st.allCards().some((c) => c.id === `m${id}`)).toBe(false)
  })
  it('kartu bawaan dari Studio + kartu sendiri, nilai tersimpan', () => {
    const all = st.allCards()
    expect(all.filter((c) => c.deck === 'kolokasi').length).toBe(PROFILE.decks[0].cards.length)
    expect(all.filter((c) => c.deck === 'parafrase').length).toBe(PROFILE.decks[1].cards.length)
    const oid = st.addOwnCard({ front: 'mitigate the impact', back: 'mengurangi dampak' })
    const card = `o${oid}`
    st.grade(card, 2, '2026-12-16', null)
    expect(st.allCards().find((c) => c.id === card)).toMatchObject({ box: 2, due: '2026-12-18' })
    expect(() => st.grade('tidak-ada', 2, '2026-12-16', null)).toThrow()
    expect(() => st.addOwnCard({ front: '', back: 'x' })).toThrow()
  })
  it('skor divalidasi', () => {
    expect(() => st.addScore({ day: '2026-12-16', skill: 'Reading', band: 6.3, source: '', note: '' })).toThrow()
    expect(() => st.addScore({ day: '2026-12-16', skill: 'Overall' as never, band: 6.5, source: '', note: '' })).toThrow()
    st.addScore({ day: '2026-12-16', skill: 'Reading', band: 6.5, source: 'Cambridge 18 T1', note: '' })
    expect(st.listScores()).toHaveLength(1)
  })
  it('target sesi dicentang & dibatalkan', () => {
    expect(st.setGoal(5, 1, true)).toEqual([1])
    expect(st.setGoal(5, 0, true)).toEqual([0, 1])
    expect(st.setGoal(5, 1, false)).toEqual([0])
    const plan = buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Reading'], goals: [{ text: ' Cambridge 18 Reading T1 ', skill: 'Reading' }, { text: '', skill: 'Reading' }, { text: 'x', skill: 'Hacking' as never }] })
    expect(plan.goals).toEqual([{ text: 'Cambridge 18 Reading T1', skill: 'Reading' }])
    expect(buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Reading'] }).goals).toBeUndefined()
  })
})

describe('transkrip & jurus', () => {
  const file = join(tempDir(), 'transcripts.json.gz')
  const rel = 'Kursus/01. Bab Satu/Mencari Latihan.ts'
  const s: Array<[number, string]> = Array.from({ length: 20 }, (_, i) => [i * 5, i === 7 ? 'where to find reliable practice' : i === 8 ? 'tests online for free' : `kalimat nomor ${i}`])
  writeFileSync(file, gzipSync(Buffer.from(JSON.stringify({ [rel]: { title: 'Mencari Latihan', dur: 100, s } }))))
  const tr = new TranscriptStore(file, () => {})
  it('transkrip dimuat dan dicocokkan juga untuk versi .mp4', () => {
    expect(tr.count).toBe(1)
    expect(tr.forRel(rel)?.s.length).toBeGreaterThan(10)
    expect(tr.forRel(rel.replace(/\.ts$/, '.mp4'))).not.toBeNull()
    expect(tr.forRel('tidak/ada.ts')).toBeNull()
  })
  it('pencarian isi video mengembalikan detik, juga bila frasa terpotong di dua kalimat', () => {
    const hits = tr.search('practice tests')
    expect(hits.length).toBeGreaterThan(0)
    expect(hits[0]).toHaveProperty('t')
    expect(tr.search('a')).toEqual([])
  })
  it('jurus cocok dengan jalur materi', () => {
    const j = jurusFor(PROFILE.strategies.items, 'Kursus/IELTS Listening/01. Persiapan.ts')
    expect(j?.skill).toBe('L')
    expect(jurusFor(PROFILE.strategies.items, 'xyz/acak.pdf')).toBeNull()
  })
})

describe('pengaturan baru', () => {
  it('tanggal tes & target band netral dan divalidasi', () => {
    expect(classifyChange('testDate', null, '2026-12-28')).toBe('neutral')
    expect(classifyChange('targetBand', 7, 6)).toBe('neutral')
    expect(validateSettingValue('testDate', '2026-12-28')).toBe('2026-12-28')
    expect(validateSettingValue('testDate', '')).toBeNull()
    expect(() => validateSettingValue('testDate', '28/12/2026')).toThrow()
    expect(() => validateSettingValue('targetBand', 7.3)).toThrow()
  })
})

import { urlFromCommandLine } from '../src/main/lock/processMonitor'

describe('tautan dari Office ke browser Lockd', () => {
  it('ambil URL dari baris perintah browser utama', () => {
    expect(urlFromCommandLine('"C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe" -- "https://ielts.org/test?a=1"')).toBe('https://ielts.org/test?a=1')
    expect(urlFromCommandLine('"msedge.exe" --single-argument https://www.bbc.co.uk/news')).toBe('https://www.bbc.co.uk/news')
  })
  it('abaikan subproses dan browser tanpa URL', () => {
    expect(urlFromCommandLine('chrome.exe --type=renderer --lang=id https://x.com')).toBeNull()
    expect(urlFromCommandLine('"chrome.exe" --profile-directory=Default')).toBeNull()
    expect(urlFromCommandLine('')).toBeNull()
  })
})

import { ACCOUNTS, accountById } from '../src/shared/accounts'

describe('akun (login sekali)', () => {
  it('berisi Google, YouTube, Engnovate dengan URL https', () => {
    expect(ACCOUNTS.map((a) => a.id)).toEqual(['google', 'youtube', 'engnovate'])
    for (const a of ACCOUNTS) expect(a.url).toMatch(/^https:\/\//)
    expect(accountById('engnovate')?.url).toContain('engnovate.com')
    expect(accountById('tidak-ada')).toBeUndefined()
  })
})
