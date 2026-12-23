// Motivasi belajar: XP, level, streak, misi, lencana, Kilat, widget, selera tampilan, dan paket belajar.
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { GameStore } from '../src/main/gameStore'
import { StudyStore } from '../src/main/studyStore'
import { installRecovery } from '../src/main/recovery'
import { buildRound, distractors, ROUND_SIZE, typedOk } from '../src/shared/feed'
import { BADGES, CHEST_MAX, CHEST_MIN, chestXp, EMPTY_DAY, FORTRESS_HOURS, FORTRESS_NAMES, fortressStage, levelOf, questsFor, seeded, streakState, xpForLevel, xpGain, XP_RULES } from '../src/shared/game'
import { PACKS } from '../src/shared/packs'
import { normalizePrefs } from '../src/shared/prefs'
import { checkProfile, normalizeProfile, pickCustom } from '../src/shared/profileCore'
import { SUBJECT_IDS } from '../src/shared/profile'
import type { ReviewCard } from '../src/shared/study'
import { DEFAULT_LAYOUT, LAYOUT_PRESETS, moveWidget, normalizeLayout, WIDGETS } from '../src/shared/widgets'
import base from '../profil.json'
import content from '../konten.json'
import { tempDb, tempDir } from './helpers'

const hari = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10)

describe('XP dan level', () => {
  it('XP per kegiatan berhenti di batas harian', () => {
    for (const [k, r] of Object.entries(XP_RULES)) {
      expect(xpGain(k as keyof typeof XP_RULES, 1000, 0)).toBeLessThanOrEqual(r.cap)
      expect(xpGain(k as keyof typeof XP_RULES, 1, r.cap)).toBe(0)
    }
  })
  it('level naik tepat di ambangnya dan tidak pernah turun saat XP bertambah', () => {
    for (let l = 1; l < 60; l++) {
      expect(levelOf(xpForLevel(l))).toBe(l)
      if (l > 1) expect(levelOf(xpForLevel(l) - 1)).toBe(l - 1)
    }
  })
  it('benteng punya nama untuk setiap tahap', () => {
    expect(FORTRESS_NAMES).toHaveLength(FORTRESS_HOURS.length)
    FORTRESS_HOURS.forEach((h, i) => expect(fortressStage(h)).toBe(i))
    expect(fortressStage(0.99)).toBe(0)
    expect(fortressStage(9999)).toBe(FORTRESS_HOURS.length - 1)
  })
})

describe('streak dengan pelindung', () => {
  it('beruntun, lalu satu hari kosong ditutup pelindung', () => {
    const tujuh = Array.from({ length: 7 }, (_, i) => hari(i))
    expect(streakState(tujuh, hari(6))).toMatchObject({ current: 7, best: 7, freezes: 1, today: true })
    expect(streakState(tujuh, hari(8))).toMatchObject({ current: 7, freezes: 0, today: false, frozen: [hari(7)] })
    expect(streakState([...tujuh, hari(8)], hari(8))).toMatchObject({ current: 8, today: true })
  })
  it('tanpa pelindung, hari kosong memutus streak; rekor tetap tersimpan', () => {
    expect(streakState([hari(0), hari(1), hari(2)], hari(4))).toMatchObject({ current: 0, best: 3 })
  })
  it('hari ini belum belajar tidak memutus streak kemarin', () => {
    expect(streakState([hari(0), hari(1)], hari(2))).toMatchObject({ current: 2, today: false })
  })
  it('pelanggaran kunci mereset hitungan, dan tanggal masa depan diabaikan', () => {
    expect(streakState([hari(0), hari(1), hari(2)], hari(2), hari(1))).toMatchObject({ current: 1 })
    expect(streakState([hari(0), hari(9)], hari(0)).current).toBe(1)
  })
})

describe('misi harian', () => {
  it('selalu tiga misi berbeda, sama sepanjang hari, berganti antar hari', () => {
    const beda = new Set<string>()
    for (let i = 0; i < 60; i++) {
      const a = questsFor(hari(i), 60, EMPTY_DAY, new Set())
      expect(a).toHaveLength(3)
      expect(new Set(a.map((q) => q.icon)).size).toBe(3)
      expect(a[0].route).toBe('timer')
      expect(questsFor(hari(i), 60, EMPTY_DAY, new Set()).map((q) => q.id)).toEqual(a.map((q) => q.id))
      beda.add(a.map((q) => q.id).join())
    }
    expect(beda.size).toBeGreaterThan(20)
  })
  it('fitur yang dimatikan tidak pernah jadi misi', () => {
    for (let i = 0; i < 60; i++) for (const q of questsFor(hari(i), 60, EMPTY_DAY, new Set(), () => false)) expect(['timer', 'tasks', 'planner']).toContain(q.route)
  })
  it('isi peti selalu di dalam rentang dan kelipatan 5', () => {
    const r = seeded('peti')
    for (let i = 0; i < 500; i++) {
      const x = chestXp(r)
      expect(x).toBeGreaterThanOrEqual(CHEST_MIN)
      expect(x).toBeLessThanOrEqual(CHEST_MAX)
      expect(x % 5).toBe(0)
    }
  })
})

describe('GameStore', () => {
  const buat = () => {
    const db = tempDb()
    const raw = new DatabaseSync(':memory:')
    const jam = { now: new Date(2026, 5, 10, 9).getTime() }
    new StudyStore(raw)
    return { g: new GameStore(raw, db, () => jam.now), jam, db }
  }
  it('waktu fokus tidak pernah melebihi waktu nyata', () => {
    const { g, jam } = buat()
    expect(g.focus(SUBJECT_IDS[0], 60_000)).toBe(0)
    jam.now += 20_000
    expect(g.focus(SUBJECT_IDS[0], 3_600_000)).toBe(20_000)
    jam.now += 10 * 60_000
    expect(g.focus('tidak-ada', 3_600_000)).toBe(120_000)
    for (const x of [NaN, -5, Infinity]) expect(g.focus(SUBJECT_IDS[0], x)).toBe(0)
  })
  it('kegiatan yang sama di hari yang sama hanya dihitung sekali', () => {
    const { g, jam } = buat()
    expect(g.bumpOnce('note', 'a')).toBeGreaterThan(0)
    expect(g.bumpOnce('note', 'a')).toBe(0)
    jam.now += 864e5
    expect(g.bumpOnce('note', 'a')).toBeGreaterThan(0)
  })
  it('hadiah misi dan peti: harus selesai, hanya sekali, lalu XP bertambah', () => {
    const { g, jam } = buat()
    const awal = g.state()
    expect(() => g.claimQuest(awal.quests[0].id)).toThrow()
    expect(() => g.openChest()).toThrow()
    for (let i = 0; i < 45; i++) {
      jam.now += 120_000
      g.focus(SUBJECT_IDS[i % 2], 120_000)
      g.card(true)
      g.bump('task')
      g.bump('note')
      g.bump('material')
      g.bump('mistake')
    }
    for (let i = 0; i < 2; i++) g.round(12, 12, 9)
    const s = g.state()
    const sesi = s.quests.filter((q) => q.id !== 'sesi1')
    for (const q of sesi) {
      expect(q.done, q.id).toBe(true)
      g.claimQuest(q.id)
      expect(() => g.claimQuest(q.id)).toThrow()
    }
    expect(g.state().xp).toBe(s.xp + 30 * sesi.length)
    if (sesi.length === 3) {
      expect(g.openChest().xp).toBeGreaterThanOrEqual(CHEST_MIN)
      expect(() => g.openChest()).toThrow()
    }
  })
  it('lencana dan kenaikan level dikabarkan tepat sekali', () => {
    const { g } = buat()
    const kabar: string[] = []
    g.onEvent = (e) => kabar.push(...e.badges.map((b) => b.id))
    for (let i = 0; i < 12; i++) g.card(true)
    g.state()
    g.state()
    expect(new Set(kabar).size).toBe(kabar.length)
    for (const id of kabar) expect(BADGES.some((b) => b.id === id)).toBe(true)
  })
  it('tugas: judul wajib, tanggal divalidasi, yang selesai turun ke bawah', () => {
    const { g } = buat()
    expect(() => g.addTask({ title: '   ' } as never)).toThrow()
    expect(() => g.addTask({ title: 'x', due: 'besok' } as never)).toThrow()
    g.addTask({ title: ' Baca  bab 2 ', subject: 'tidak-ada', due: '2026-06-12' })
    const [a] = g.addTask({ title: 'Latihan', subject: SUBJECT_IDS[0], due: '2026-06-11' })
    expect(a.title).toBe('Latihan')
    const l = g.doneTask(a.id, true)
    expect(l.map((x) => x.title)).toEqual(['Baca bab 2', 'Latihan'])
    expect(l[0].subject).toBe('')
    expect(g.deleteTask(a.id)).toHaveLength(1)
  })
  it('selera tampilan yang rusak kembali ke nilai aman', () => {
    const { g, db } = buat()
    expect(g.setPrefs({ goalMin: 5, name: 'x'.repeat(99) })).toMatchObject({ goalMin: 10, name: 'x'.repeat(24) })
    db.setMeta('prefs', '{rusak')
    expect(g.prefs()).toEqual(normalizePrefs({}))
    expect(normalizePrefs({})).toMatchObject({ breakPill: 'penuh', breakScreen: true, breakNotif: true })
    expect(normalizePrefs({ breakPill: 'sembunyi', breakScreen: false, breakNotif: false })).toMatchObject({ breakPill: 'sembunyi', breakScreen: false, breakNotif: false })
    expect(normalizePrefs({ breakPill: 'aneh' }).breakPill).toBe('penuh')
  })
})

describe('Kilat', () => {
  const kartu = (i: number, x: Partial<ReviewCard> = {}): ReviewCard => ({ id: `k${i}`, deck: 'dek' as ReviewCard['deck'], topic: `t${i % 3}`, front: `depan ${i}`, hint: '', back: `belakang ${i}`, ex: '', source: '', box: 0, due: null, reviews: 0, lapses: 0, ...x })
  const banyak = Array.from({ length: 40 }, (_, i) => kartu(i, i % 4 === 0 ? { box: 3 + (i % 3), due: hari(i % 8), back: `kata ${i}` } : {}))
  it('kunci jawaban selalu benar di ratusan ronde acak', () => {
    for (let s = 0; s < 300; s++) {
      const ronde = buildRound(banyak, hari(4), { rnd: seeded(String(s)) })
      expect(ronde).toHaveLength(ROUND_SIZE)
      expect(new Set(ronde.map((x) => x.key)).size).toBe(ronde.length)
      for (const it of ronde) {
        const c = banyak.find((k) => k.id === it.cardId)!
        if (it.kind === 'pilih') {
          expect(it.options).toHaveLength(4)
          expect(new Set(it.options).size).toBe(4)
          expect(it.options[it.correct]).toBe(it.answer)
          expect([c.front, c.back]).toContain(it.answer)
          expect(it.prompt).toBe(it.answer === c.back ? c.front : c.back)
        }
        if (it.kind === 'benarsalah') expect(it.options[0] === c.back).toBe(it.correct === 1)
      }
    }
  })
  it('kartu jatuh tempo didahulukan; dek kosong dan satu kartu tetap aman', () => {
    const due = kartu(99, { due: hari(1), box: 1 })
    expect(buildRound([...banyak.filter((c) => !c.due), due], hari(4), { size: 3, rnd: seeded('a') }).some((x) => x.cardId === 'k99')).toBe(true)
    expect(buildRound([], hari(4))).toEqual([])
    expect(buildRound([kartu(1)], hari(4))[0].kind).toBe('ingat')
  })
  it('aturan dari kesalahan sendiri tidak pernah jadi pilihan ganda atau pengecoh', () => {
    const aturan = kartu(7, { deck: 'aturan' })
    for (let s = 0; s < 50; s++) expect(buildRound([aturan], hari(4), { rnd: seeded(String(s)) })[0].kind).toBe('ingat')
    expect(distractors(banyak[1], [aturan, banyak[2]], 'back', seeded('x'))).toEqual([banyak[2].back])
  })
  it('jawaban ketikan memaafkan huruf besar, tanda baca, dan satu salah ketik', () => {
    expect(typedOk(' Acquire Knowledge! ', 'acquire knowledge')).toBe(true)
    expect(typedOk('aquire knowledge', 'acquire knowledge')).toBe(true)
    expect(typedOk('cafe', 'café')).toBe(true)
    expect(typedOk('go', 'do')).toBe(false)
    expect(typedOk('', 'x')).toBe(false)
    expect(typedOk('assist', 'help / assist')).toBe(true)
  })
})

describe('widget', () => {
  it('id unik; semua susunan siap pakai hanya memakai widget dan ukuran yang ada', () => {
    expect(new Set(WIDGETS.map((w) => w.id)).size).toBe(WIDGETS.length)
    for (const p of LAYOUT_PRESETS) expect(normalizeLayout(p.items), p.id).toEqual(p.items)
  })
  it('susunan tersimpan yang rusak dibersihkan, susunan kosong dihormati', () => {
    expect(normalizeLayout('rusak')).toEqual(DEFAULT_LAYOUT)
    expect(normalizeLayout([])).toEqual([])
    expect(normalizeLayout([{ id: 'hari', size: '9x9' }, { id: 'hari' }, null, { id: 'hantu' }])).toEqual([{ id: 'hari', size: WIDGETS.find((w) => w.id === 'hari')!.sizes[0] }])
  })
  it('memindahkan widget tidak menghilangkan atau menggandakan apa pun', () => {
    for (const to of [-5, 0, 3, 99]) expect(moveWidget(DEFAULT_LAYOUT, 'streak', to).map((x) => x.id).sort()).toEqual(DEFAULT_LAYOUT.map((x) => x.id).sort())
    expect(moveWidget(DEFAULT_LAYOUT, 'streak', 0)[0].id).toBe('streak')
    expect(moveWidget(DEFAULT_LAYOUT, 'hantu', 0)).toEqual(DEFAULT_LAYOUT)
  })
})

describe('paket belajar', () => {
  for (const p of PACKS.filter((x) => x.patch))
    it(`${p.id}: lolos pemeriksaan profil dan tidak menyentuh aturan kunci`, () => {
      const c = pickCustom({ ...p.patch, theme: { accent: p.accent } }) as Record<string, any>
      for (const k of ['lock', 'emergency', 'apps']) expect(c).not.toHaveProperty(k)
      expect(c.web?.allowDomains).toBeUndefined()
      expect(c.web?.channels).toBeUndefined()
      const r = checkProfile(normalizeProfile({ ...base, ...c } as never, { ...content, ...c } as never))
      expect(r.errors).toEqual([])
      const fronts = (c.decks ?? []).flatMap((d: any) => d.cards.map((x: any) => `${d.id}|${(x.key ?? x.front).toLowerCase()}`))
      expect(new Set(fronts).size, 'kartu kembar').toBe(fronts.length)
      for (const d of c.decks ?? []) for (const x of d.cards) expect(x.front.trim() && x.back.trim(), JSON.stringify(x)).toBeTruthy()
    })
})

describe('skrip pemulihan', () => {
  it('disalin ke folder data bila dibawa installer', () => {
    const from = mkdtempSync(join(tempDir(), 'exe-'))
    mkdirSync(join(from, 'tools'))
    writeFileSync(join(from, 'PEMULIHAN_SISTEM.bat'), 'bat')
    writeFileSync(join(from, 'tools', 'pemulihan_sistem.ps1'), 'ps1')
    const to = join(tempDir(), 'data')
    const f = installRecovery(from, to)
    expect(f).toBe(join(to, 'PEMULIHAN_SISTEM.bat'))
    expect(readFileSync(f, 'utf8')).toBe('bat')
    expect(readFileSync(join(f, '..', 'tools', 'pemulihan_sistem.ps1'), 'utf8')).toBe('ps1')
  })
})
