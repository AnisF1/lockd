// Memeriksa profil app INI (profil.json + konten.json) dan mekanisme profil/kustomisasi.
import { describe, expect, it } from 'vitest'
import base from '../profil.json'
import content from '../konten.json'
import { cardsToText, textToCards } from '../src/shared/cardText'
import { countWords } from '../src/shared/emergency'
import { checkProfile, normalizeProfile, overallMax, pickCustom, type Profile } from '../src/shared/profileCore'
import { parseSubtitles } from '../src/shared/subtitles'
import { chromeUserAgent } from '../src/main/web/webFilter'

const p = normalizeProfile(base, content)

describe('profil app ini', () => {
  it('lolos pemeriksaan lengkap', () => {
    expect(checkProfile(p, { full: true }).errors).toEqual([])
  })
  it('jalan darurat bisa diselesaikan', () => {
    expect(p.emergency.paragraphs.length).toBeGreaterThan(0)
    for (const x of p.emergency.paragraphs) {
      expect(x).toMatch(/^[\x20-\x7e]+$/)
      expect(countWords(x)).toBeGreaterThanOrEqual(20)
    }
    expect(p.emergency.prompts.length).toBeGreaterThan(0)
    expect(p.emergency.waitMinutes).toBeLessThanOrEqual(60)
  })
  it('subjek unik dan semua rujukan menunjuk subjek yang ada', () => {
    const ids = p.subjects.map((s) => s.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const x of [...p.defaults.planSubjects, p.defaults.mistakeSubject, ...p.examDay.blocks.map((b) => b.subject)]) expect(ids).toContain(x)
    const short = new Set([...p.subjects.map((s) => s.short), ...Object.keys(p.strategies.names)])
    for (const s of p.strategies.items) expect(short, `kode "${s.skill}" di strategi "${s.title}"`).toContain(s.skill)
  })
  it('ID kartu tidak kembar', () => {
    for (const d of p.decks) {
      const keys = d.cards.map((c) => (c.key ?? c.front).toLowerCase())
      const dup = keys.filter((k, i) => keys.indexOf(k) !== i)
      expect(dup, `dek ${d.label}`).toEqual([])
    }
  })
  it('target ada di dalam skala', () => {
    expect(p.score.target).toBeGreaterThanOrEqual(p.score.min)
    expect(p.score.target).toBeLessThanOrEqual(overallMax(p))
  })
})

describe('normalisasi', () => {
  it('profil kosong tetap jadi app yang utuh', () => {
    const e = normalizeProfile()
    expect(checkProfile(e, { full: true }).errors).toEqual([])
    expect(e.presets.some((x) => x.id === 'custom')).toBe(true)
    expect(e.presets.some((x) => x.id === 'exam')).toBe(false) // belum ada urutan ujian
    expect(e.text.commitment).toContain('{jam}')
  })
  it('teks diturunkan dari topik bila tidak diisi', () => {
    const e = normalizeProfile({ app: { topic: 'catur' } })
    expect(e.text.greeting).toBe('Siap fokus belajar catur?')
    expect(e.text.commitment).toBe('Saya berkomitmen belajar catur selama {jam} jam')
    expect(e.web.youtubeHome).toBe('catur')
  })
  it('bentuk yang salah tidak merusak app', () => {
    const junk = { subjects: 'bukan daftar', presets: [null, 3, { id: '' }], score: { min: 5, max: 1, step: 0 }, timers: { exams: [{ label: 'x' }] }, decks: [{ label: 'A', cards: [{ front: 'cuma depan' }] }], features: { review: 'ya' }, app: null }
    const e = normalizeProfile(junk)
    expect(e.subjects.length).toBeGreaterThan(0)
    expect(e.score.max).toBeGreaterThan(e.score.min)
    expect(e.timers.exams).toEqual([])
    expect(e.decks[0].cards).toEqual([])
    expect(e.features.review).toBe(true)
  })
})

describe('kustomisasi dari dalam app', () => {
  it('tidak bisa mengubah aturan kunci, darurat, domain, app, atau identitas data', () => {
    const c = pickCustom({ app: { name: 'Baru', dataFolder: 'Lain', slug: 'lain' }, lock: { minMinutes: 1 }, emergency: { word: 'YA' }, apps: { off: [] }, web: { allowDomains: ['tiktok.com'], unblock: ['tiktok.com'], quickLinks: [] }, features: { review: false, browser: true } })
    expect(c).toEqual({ app: { name: 'Baru' }, web: { quickLinks: [] }, features: { review: false } })
    const m = normalizeProfile(base, content, c)
    expect(m.app.dataFolder).toBe(p.app.dataFolder)
    expect(m.lock).toEqual(p.lock)
    expect(m.emergency).toEqual(p.emergency)
    expect(m.web.allowDomains).toEqual(p.web.allowDomains)
  })
  it('mengosongkan daftar benar-benar mengosongkan', () => {
    const m: Profile = normalizeProfile(base, content, pickCustom({ decks: [], web: { quickLinks: [] } }))
    expect(m.decks).toEqual([])
    expect(m.web.quickLinks).toEqual([])
  })
})

describe('kartu sebagai teks', () => {
  it('bolak-balik tanpa kehilangan isi, kunci lama dipertahankan', () => {
    const cards = [
      { topic: 'T', front: 'a | b', back: 'baris 1\nbaris 2', ex: 'c:\\x', key: 'k1' },
      { topic: 'T', front: 'depan', back: 'belakang' }
    ]
    expect(textToCards(cardsToText(cards), cards).cards).toEqual(cards)
  })
  it('menerima tempelan Excel/Anki (tab) dan melaporkan baris yang kurang', () => {
    const r = textToCards('F\tm a\tcontoh\tFisika\n\nhanya depan\nx|y', [], 'Umum')
    expect(r.cards).toEqual([
      { topic: 'Fisika', front: 'F', back: 'm a', ex: 'contoh' },
      { topic: 'Umum', front: 'x', back: 'y' }
    ])
    expect(r.bad).toEqual([3])
  })
})

describe('subtitle', () => {
  it('membaca SRT dan VTT, membuang tag, menggabungkan subtitle bergulir', () => {
    expect(parseSubtitles('1\r\n00:00:01,500 --> 00:00:03,000\r\n<i>Halo</i>\r\ndunia\r\n\r\n2\r\n01:00:04,000 --> 01:00:05,000\r\nA &amp; B\r\n')).toEqual([
      [1.5, 'Halo dunia'],
      [3604, 'A & B']
    ])
    expect(parseSubtitles('WEBVTT\n\n00:02.000 --> 00:03.000 align:start\nsatu\n\n00:03.000 --> 00:04.000\nsatu dua')).toEqual([
      [2, 'satu'],
      [3, 'dua']
    ])
  })
})

describe('User-Agent browser', () => {
  it('terlihat seperti Chrome biasa, apa pun nama app-nya', () => {
    const chrome = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36'
    for (const name of ['IELTSFortress/1.0.0', 'belajar-utbk/1.0.0', 'Belajar C++ (dev)/2.0'])
      expect(chromeUserAgent(`Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) ${name} Chrome/146.0.0.0 Electron/45.7.0 Safari/537.36`)).toBe(chrome)
  })
})
