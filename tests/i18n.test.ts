import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { kumpulkan } from '../scripts/kunci-i18n.mjs'
import { ACCENTS } from '../src/shared/accents'
import { fill, initI18n, num, t } from '../src/shared/i18n'
import daruratEn from '../src/shared/i18n/darurat-en.json'
import { EN } from '../src/shared/i18n/en'
import { ISI, LAMA } from '../src/shared/i18n/isi'
import { kunciKartu, pembalik, penerjemah, terjemahkan } from '../src/shared/i18n/terjemah'
import { PACKS } from '../src/shared/packs'
import { BASE_PROFILE } from '../src/shared/profileCore'

const { kunci, dinamis, mentah } = kumpulkan()
const penanda = (s: string): string => [...new Set(s.match(/\{\w+\}/g) ?? [])].sort().join()
/** Kata yang hanya ada di bahasa Indonesia; dipakai mencari teks yang lupa diterjemahkan. */
const KATA_ID = /(^|[^\p{L}])(yang|tidak|nggak|belum|sudah|dengan|pakai|untuk|buat|biar|cuma|aja|terus|dari|dan|atau|kamu|saya|semua|menit|jam|hari|kartu|sesi|belajar|istirahat|buka|tutup|simpan|hapus|tambah|ubah|materi|catatan|soal|ujian|waktu|berlaku|lagi|pilih|jawaban|benar|salah)(?=[^\p{L}]|$)/iu
/** Nama merek, istilah yang sama di kedua bahasa, dan alamat. */
const SAMA = new Set(JSON.parse(readFileSync(new URL('./fixtures/sama-dua-bahasa.json', import.meta.url), 'utf8')) as string[])
const teks = (v: unknown): string[] => {
  const out = new Set<string>()
  terjemahkan(v, (s) => {
    if (/\p{L}/u.test(s) && !/^https?:|^[a-z0-9]+(\.[a-z]+)*$/.test(s)) out.add(s)
    return s
  })
  return [...out]
}

describe('kamus antarmuka', () => {
  it('semua teks di kode punya terjemahan', () => {
    expect([...kunci].filter(([k]) => !(k in EN)).map(([k, at]) => `${at}  ${k}`)).toEqual([])
  })
  it('tidak ada tulisan Indonesia di layar yang lupa lewat t()', () => {
    const kata = (s: string): string[] => s.toLowerCase().match(/\p{L}{4,}/gu) ?? []
    const en = new Set(Object.values(EN).flatMap(kata))
    const id = new Set(Object.keys(EN).flatMap(kata).filter((w) => !en.has(w)))
    const teksnya = mentah.map((x) => [x, x.replace(/^\S+ /, '')]).filter(([, s]) => /\s/.test(s) || !/[-#:/]/.test(s))
    expect(teksnya.filter(([, s]) => kata(s).some((w) => id.has(w))).map(([x]) => x)).toEqual([])
  })
  it('tidak ada terjemahan yang sudah tidak dipakai', () => {
    const warna = new Set(Object.values(ACCENTS).map((a) => a.label))
    expect(Object.keys(EN).filter((k) => !kunci.has(k) && !warna.has(k))).toEqual([])
  })
  it('penanda {nama} sama di kedua bahasa, termasuk bentuk jamaknya', () => {
    const beda = Object.entries(EN).filter(([k, v]) => v.split('||').some((x) => penanda(x) !== penanda(k)))
    expect(beda).toEqual([])
  })
  it('spasi tepi sama, karena beberapa teks disambung', () => {
    const tepi = (s: string): string => `${/^\s/.test(s)}${/\s$/.test(s)}`
    expect(Object.entries(EN).filter(([k, v]) => tepi(k) !== tepi(v))).toEqual([])
  })
  it('tidak ada sisa bahasa Indonesia di terjemahan', () => {
    expect(Object.values(EN).filter((v) => KATA_ID.test(v.replace(/\{\w+\}/g, '')))).toEqual([])
  })
  it('teks dinamis hanya dari daftar yang isinya sudah diperiksa', () => {
    expect(dinamis.map((d) => d.replace(/:\d+/, '')).filter((d) => !/^(main\/ipc\.ts [ps]\.(label|desc)|renderer\/src\/components\/AccentPicker\.tsx a\.label)$/.test(d))).toEqual([])
    expect(Object.values(ACCENTS).filter((a) => !(a.label in EN))).toEqual([])
  })
})

describe('kamus isi', () => {
  it('bisa dibalik: tidak ada dua teks dengan terjemahan yang sama', () => {
    const lihat = new Map<string, string>()
    const kembar: string[] = []
    for (const [id, en] of Object.entries(ISI)) {
      if (lihat.has(en)) kembar.push(`${lihat.get(en)} / ${id} → ${en}`)
      lihat.set(en, id)
    }
    expect(kembar).toEqual([])
    expect(Object.keys(pembalik(ISI))).toHaveLength(Object.keys(ISI).length)
  })
  it('isi bawaan app diterjemahkan semuanya', () => {
    const profil = JSON.parse(readFileSync(new URL('../profil.json', import.meta.url), 'utf8'))
    const konten = JSON.parse(readFileSync(new URL('../konten.json', import.meta.url), 'utf8'))
    delete konten.emergency // versi Inggrisnya di darurat-en.json
    const dasar = { ...BASE_PROFILE, emergency: undefined }
    expect([dasar, profil, konten].flatMap(teks).filter((s) => !(s in ISI) && !SAMA.has(s))).toEqual([])
  })
  it('nama dan keterangan semua paket diterjemahkan', () => {
    expect(PACKS.flatMap((p) => [p.label, p.desc]).filter((s) => !(s in ISI) && !SAMA.has(s))).toEqual([])
  })
  it('ganti bahasa bolak-balik mengembalikan isi yang sama', () => {
    const konten = kunciKartu(JSON.parse(readFileSync(new URL('../konten.json', import.meta.url), 'utf8')))
    const en = terjemahkan(konten, penerjemah(ISI, 'en'))
    expect(en).not.toEqual(konten)
    expect(terjemahkan(en, penerjemah(ISI, 'id'))).toEqual(konten)
    for (const p of PACKS) {
      const id = terjemahkan(p.patch, penerjemah(ISI, 'id'))
      expect(terjemahkan(terjemahkan(id, penerjemah(ISI, 'en')), penerjemah(ISI, 'id'))).toEqual(id)
    }
  })
  it('teks bawaan versi lama yang tersimpan di kustomisasi ikut diperbarui, tanpa menyentuh sisi depan kartu', () => {
    expect(Object.values(LAMA).filter((s) => !(s in ISI))).toEqual([])
    expect(Object.keys(LAMA).filter((s) => s in ISI)).toEqual([])
    const konten = JSON.parse(readFileSync(new URL('../konten.json', import.meta.url), 'utf8')) as { decks: Array<{ cards: Array<{ front: string }> }> }
    const depan = [konten, ...PACKS.map((p) => p.patch as Partial<typeof konten> | undefined)].flatMap((p) => p?.decks ?? []).flatMap((d) => d.cards.map((c) => c.front))
    expect(depan.length).toBeGreaterThan(200)
    expect(depan.filter((s) => s in LAMA)).toEqual([])
    expect(penerjemah(ISI, 'id', LAMA)('Saya berkomitmen belajar catur selama {jam} jam')).toBe('Aku janji belajar catur selama {jam} jam')
    expect(penerjemah(ISI, 'en', LAMA)('Susun sendiri')).toBe(ISI['Atur sendiri'])
  })
  it('progres kartu tetap sama di kedua bahasa', () => {
    const konten = kunciKartu(JSON.parse(readFileSync(new URL('../konten.json', import.meta.url), 'utf8'))) as { decks: Array<{ cards: Array<{ key: string; front: string }> }> }
    const en = terjemahkan(konten, penerjemah(ISI, 'en'))
    expect(en.decks.flatMap((d) => d.cards.map((c) => c.key))).toEqual(konten.decks.flatMap((d) => d.cards.map((c) => c.key)))
    expect(en.decks[0].cards[0].front).not.toBe(konten.decks[0].cards[0].front)
  })
  it('tulisan pengguna sendiri tidak ikut diterjemahkan', () => {
    const tr = penerjemah(ISI, 'en')
    expect(tr('Catatan saya tentang mitokondria')).toBe('Catatan saya tentang mitokondria')
    expect(tr('constructor')).toBe('constructor')
    expect(tr('Siap fokus belajar anatomi?')).toBe('Ready to focus on anatomi?')
  })
  it('paragraf darurat Inggris bisa diketik dengan keyboard biasa', () => {
    expect(daruratEn.paragraphs.length).toBeGreaterThanOrEqual(5)
    expect(daruratEn.prompts.length).toBeGreaterThanOrEqual(5)
    expect(daruratEn.paragraphs.filter((p) => /[^\x20-\x7e]| {2}/.test(p))).toEqual([])
    expect([...daruratEn.paragraphs, ...daruratEn.prompts].filter((p) => KATA_ID.test(p))).toEqual([])
  })
})

describe('t()', () => {
  it('mengisi penanda, memilih bentuk jamak, dan memakai desimal sesuai bahasa', () => {
    expect(fill('{a} dari {b}', { a: 1, b: 3 })).toBe('1 dari 3')
    expect(fill('{n} card||{n} cards', { n: 1 })).toBe('1 card')
    expect(fill('{n} card||{n} cards', { n: 0 })).toBe('0 cards')
    expect(fill('{x} tetap', {})).toBe('{x} tetap')
    expect(num(1.5)).toBe('1,5')
    initI18n('en', EN)
    expect(t('Dashboard')).toBe('Dashboard')
    expect(t('{n} kartu', { n: 1 })).toBe('1 card')
    expect(t('{n} kartu', { n: 12 })).toBe('12 cards')
    expect(num(1.5)).toBe('1.5')
    initI18n('id')
    expect(t('{n} kartu', { n: 1 })).toBe('1 kartu')
  })
})
