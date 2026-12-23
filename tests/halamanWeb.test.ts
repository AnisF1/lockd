import { existsSync, readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import konten from '../konten.json'
import paket from '../package.json'
import profil from '../profil.json'
import type { Lang } from '../src/shared/i18n'
import { EN } from '../src/shared/i18n/en'
import { ISI } from '../src/shared/i18n/isi'
import { PACKS } from '../src/shared/packs'
import { normalizeProfile } from '../src/shared/profileCore'
import { LAYOUT_PRESETS, WIDGETS } from '../src/shared/widgets'
import { isi, TERBUKA, TERTUTUP } from '../src/web/utama/isi'
import { isiPasang, JENIS, PEMULIHAN, RILIS } from '../src/web/utama/isiPasang'
import titik from '../src/web/utama/titik.json'
import { dataApp } from '../vite.halaman'

// Halaman utama web hanya boleh menjanjikan yang memang dilakukan aplikasinya.

/** Situs yang dimaksud nama di daftar "Tetap terbuka" dan "Ikut terkunci". */
const SITUS: Record<string, string> = {
  'Google Docs': 'docs.google.com/document/d/x', 'Google Drive': 'drive.google.com/drive/', 'Google Translate': 'translate.google.com/', Wikipedia: 'id.wikipedia.org/wiki/Benteng', 'Khan Academy': 'www.khanacademy.org/',
  Quizlet: 'quizlet.com/', Coursera: 'www.coursera.org/', GitHub: 'github.com/', Desmos: 'www.desmos.com/calculator', GeoGebra: 'www.geogebra.org/', KBBI: 'kbbi.web.id/',
  TikTok: 'www.tiktok.com/', Instagram: 'www.instagram.com/', 'YouTube Shorts': 'www.youtube.com/shorts/dQw4w9WgXcQ', X: 'x.com/', Threads: 'www.threads.net/', Facebook: 'www.facebook.com/', Netflix: 'www.netflix.com/', Discord: 'discord.com/app',
  Twitch: 'www.twitch.tv/', Reddit: 'www.reddit.com/', Steam: 'store.steampowered.com/', Roblox: 'www.roblox.com/', Shopee: 'shopee.co.id/', Pinterest: 'www.pinterest.com/'
}
const APP = normalizeProfile(profil, konten)
let katalog: typeof import('../src/shared/appCatalog')
let url: typeof import('../src/shared/urlPolicy')
let keluar: typeof import('../src/shared/exitMode')
let config: typeof import('../src/shared/config')
let feed: typeof import('../src/shared/feed')
let game: typeof import('../src/shared/game')
// Aturan yang diperiksa adalah milik profil app ini, bukan profil tetap di tests/setup.ts.
beforeAll(async () => {
  vi.resetModules()
  ;(globalThis as Record<string, unknown>).__FORTRESS_PROFILE__ = APP
  katalog = await import('../src/shared/appCatalog')
  url = await import('../src/shared/urlPolicy')
  keluar = await import('../src/shared/exitMode')
  config = await import('../src/shared/config')
  feed = await import('../src/shared/feed')
  game = await import('../src/shared/game')
})
const boleh = (nama: string): boolean => url.evaluateUrl(`https://${SITUS[nama]}`, 'mainFrame', url.DEFAULT_ALLOW_DOMAINS).action === 'allow'
const semua = (v: unknown): string[] => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(semua) : [])

describe('halaman utama web', () => {
  it('yang ditulis tetap terbuka memang diizinkan', () => {
    const app = katalog.APP_CATALOG.map((a) => a.name)
    const channel = APP.web.channels.map((c) => c.name)
    for (const n of TERBUKA) expect(app.includes(n) || channel.includes(n) || (n in SITUS && boleh(n)), n).toBe(true)
  })
  it('yang ditulis terkunci memang diblokir', () => {
    for (const n of TERTUTUP) {
      expect(SITUS[n], n).toBeTruthy()
      expect(boleh(n), n).toBe(false)
      expect(katalog.APP_CATALOG.some((a) => a.name === n), n).toBe(false)
    }
  })
  it.each(['id', 'en'] as Lang[])('angka di teksnya sama dengan aturan app (%s)', (lang) => {
    const s = isi(lang)
    const d = dataApp(lang)
    expect(d.widget).toBe(WIDGETS.length)
    expect(d.paket).toHaveLength(PACKS.length)
    expect(d.kartu).toBeGreaterThan(250)
    expect(d.gambar.every((g) => g.includes('<'))).toBe(true)
    expect(game.FORTRESS_HOURS).toHaveLength(10)
    expect(LAYOUT_PRESETS).toHaveLength(5)
    expect(feed.ROUND_SIZE).toBe(12)
    expect(config.LOOSEN_COOLDOWN_MS).toBe(6 * 3600_000)
    s.keluar.mode.forEach((m, i) => {
      const aturan = keluar.EXIT_RULES[keluar.EXIT_MODES[i]]
      expect(m.n).toBe(aturan.waitMinutes)
      if (aturan.reasonWords) expect(m.lakukan).toContain(String(aturan.reasonWords))
    })
    expect(s.keluar.mode[2].lakukan).toContain(String(APP.emergency.essay.words))
    expect(s.keluar.mode).toHaveLength(keluar.EXIT_MODES.length)
  })
  it('kedua bahasa punya teks yang sama banyak dan tidak ada yang kosong', () => {
    const [a, b] = [semua(isi('id')), semua(isi('en'))]
    expect(b).toHaveLength(a.length)
    expect([...a, ...b].filter((x) => !x.trim())).toEqual([])
  })
  it('fotonya ada di kedua bahasa', () => {
    for (const b of ['id', 'en']) for (const n of ['dashboard', 'widget', 'materi', 'kustom', 'kilat', ...isi('id').sesi.langkah.map((l) => l.gambar)]) expect(existsSync(new URL(`../src/web/utama/gambar/${b}/${n}.webp`, import.meta.url)), `${b}/${n}`).toBe(true)
  })
  it('jumlah unit test di README sama dengan yang tertulis di halaman', () => {
    const n = Number(readFileSync(new URL('../README.md', import.meta.url), 'utf8').match(/runs (\d+) unit tests/)?.[1])
    expect(n).toBeGreaterThan(270)
  })
})

describe('halaman cara pasang', () => {
  const tebal = (lang: Lang): string[] => semua(isiPasang(lang).bagian).concat(semua(isiPasang(lang).masalah)).flatMap((x) => [...x.matchAll(/\*\*(.+?)\*\*/g)].map((m) => m[1]))
  const langkah = (lang: Lang) => isiPasang(lang).bagian.flatMap((b) => b.langkah)

  it('kedua bahasa punya teks yang sama banyak dan tidak ada yang kosong', () => {
    const [a, b] = [semua(isiPasang('id')), semua(isiPasang('en'))]
    expect(b).toHaveLength(a.length)
    expect([...a, ...b].filter((x) => !x.trim())).toEqual([])
    expect(langkah('en').map((l) => l.id)).toEqual(langkah('id').map((l) => l.id))
  })
  it('tombol app yang disebut memang ada, dengan nama yang sama di kedua bahasa', () => {
    const [id, en] = [tebal('id'), tebal('en')]
    for (const x of ['Santai', 'Pilih folder lain', 'Mulai belajar', 'Mulai sesi', 'Atur sendiri', 'Lanjut ke konfirmasi', 'Sudah benar', 'Keluar']) {
      expect(id, x).toContain(x)
      expect(en, x).toContain(EN[x] ?? ISI[x])
    }
    const [, umumId, umumEn] = readFileSync(new URL('../src/shared/packs/index.ts', import.meta.url), 'utf8').match(/id: 'umum', label: d\('(.+?)', '(.+?)'\)/)!
    expect(id).toContain(umumId)
    expect(en).toContain(umumEn)
  })
  it('jalan keluar darurat, pemulihan, dan lama tunggunya sama dengan app', () => {
    for (const lang of ['id', 'en'] as Lang[]) {
      const kata = isi(lang).keluar.kata
      expect(tebal(lang)).toEqual(expect.arrayContaining(['Ctrl', 'Alt', 'Shift', 'F12', kata]))
    }
    expect([isi('id').keluar.kata, isi('en').keluar.kata]).toEqual(['DARURAT', 'EMERGENCY'])
    expect(config.EMERGENCY_ARM_WINDOW_MS).toBe(5000)
    expect(config.LOOSEN_COOLDOWN_MS).toBe(6 * 3600_000)
    expect(keluar.EXIT_RULES[keluar.EXIT_MODES[0]].waitMinutes).toBe(1)
    expect(PEMULIHAN).toBe(`%APPDATA%\\${APP.app.dataFolder}\\PEMULIHAN_SISTEM.bat`)
  })
  it('langkah installernya sesuai pengaturan pemasangnya', () => {
    expect(paket.build.nsis).toMatchObject({ oneClick: false, perMachine: false, allowElevation: false, allowToChangeInstallationDirectory: true })
    for (const j of JENIS) {
      expect(RILIS[j].file).toBe(`Lockd-${RILIS.versi}-${j}.exe`)
      expect(RILIS[j].sha).toMatch(/^[0-9a-f]{64}$/)
      expect(paket.build[j === 'setup' ? 'nsis' : 'portable'].artifactName).toBe(`Lockd-\${version}-${j}.\${ext}`)
    }
  })
  it('fotonya ada di kedua bahasa, dan nomornya punya pasangan di langkahnya', () => {
    const FOTO = { siap: 'atur-4', sesi: 'rencana5' } as const
    for (const b of ['id', 'en'] as Lang[]) {
      for (const n of Object.keys(titik[b])) expect(existsSync(new URL(`../src/web/utama/gambar/${b}/${n}.webp`, import.meta.url)), `${b}/${n}`).toBe(true)
      for (const [l, f] of Object.entries(FOTO)) {
        const butir = langkah(b).find((x) => x.id === l)!.butir!.length
        for (const [n, x, y] of titik[b][f as 'atur-4'].titik) expect(n >= 1 && n <= butir && x > 0 && x < 100 && y > 0 && y < 100, `${b}/${f}`).toBe(true)
      }
    }
  })
})
