import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { describe, expect, it } from 'vitest'
import { FortressDb } from '../src/main/db'
import { openDb } from '../src/main/dbSafe'
import { parseAppPaths } from '../src/main/launcher'
import { Library } from '../src/main/library/scanner'
import { HelperClient } from '../src/main/lock/helperClient'
import { LockManager } from '../src/main/lock/lockManager'
import { POLICY_KEY, RUN_KEY, SnapshotManager } from '../src/main/lock/snapshot'
import { writeFileSafe } from '../src/main/safeFile'
import { SessionService, type LockController } from '../src/main/sessionService'
import { StudyStore } from '../src/main/studyStore'
import { AdBlocker } from '../src/main/web/adblock'
import { youtubeInjectJs, YouTubeGuard } from '../src/main/web/youtubeGuard'
import { buildOf, isWin10 } from '../src/main/winver'
import { APP_CATALOG, allowedProcessNames, WIN10_QUICK_PANEL } from '../src/shared/appCatalog'
import { buildRound } from '../src/shared/feed'
import { buildPlan } from '../src/shared/plan'
import { foregroundVerdict, switchable, type WinInfo } from '../src/shared/windowPolicy'
import { FakeMono, fakePorts, tempDb, tempDir } from './helpers'

// Kejadian buruk yang lebih sering di laptop tua: baterai habis saat menulis, disk penuh, antivirus menahan berkas,
// proses yang mati, dan Windows 10.

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms))
const TARGETS = { runValueName: 'UjiFortress', taskName: 'UjiFortress', autostartCommand: '"x.exe" --autostart' }

describe('berkas dan database', () => {
  it('writeFileSafe mengganti isi tanpa meninggalkan berkas sementara', () => {
    const dir = tempDir()
    const f = join(dir, 'a.json')
    writeFileSafe(f, '{"a":1}')
    writeFileSafe(f, '{"a":2}')
    expect(readFileSync(f, 'utf8')).toBe('{"a":2}')
    expect(readdirSync(dir)).toEqual(['a.json'])
  })

  it('database baik dibuka seperti biasa', () => {
    const f = join(tempDir(), 'x.db')
    new FortressDb(f).close()
    const r = openDb(f)
    expect([r.broken, r.saved]).toEqual([null, 0])
    r.db.close()
  })

  it('berkas yang bukan database disisihkan, app tetap mendapat database baru', () => {
    const dir = tempDir()
    const f = join(dir, 'x.db')
    writeFileSync(f, 'bukan database sama sekali '.repeat(400))
    const r = openDb(f)
    expect(r.saved).toBe(0)
    expect(existsSync(r.broken!)).toBe(true)
    r.db.appendHistory('incident', { kind: 'database' })
    expect(r.db.verifyHistory().valid).toBe(true)
    r.db.close()
  })

  it('database rusak sebagian: baris yang terbaca diselamatkan dan rantai riwayat tetap sah', () => {
    const f = join(tempDir(), 'x.db')
    const db = new FortressDb(f)
    for (let i = 0; i < 3000; i++) db.appendHistory('incident', { kind: 'uji', i, isi: 'x'.repeat(120) })
    db.close()
    // Laptop mati: bagian akhir berkas tidak pernah sampai ke disk, dan berkas -wal tertinggal.
    const size = readFileSync(f).length
    truncateSync(f, Math.floor((size * 0.6) / 4096) * 4096)
    writeFileSync(`${f}-wal`, 'sisa')
    const r = openDb(f)
    expect(r.broken).not.toBeNull()
    expect(r.saved).toBeGreaterThan(100)
    const h = r.db.listHistory()
    expect(h[0].payload).toMatchObject({ i: 0 })
    expect(r.db.verifyHistory().valid).toBe(true)
    r.db.close()
  })
})

describe('snapshot rusak', () => {
  for (const [nama, isi] of [['terpotong', '{"version":1,"val'], ['kosong', ''], ['tanpa isi', '{}']] as const)
    it(`${nama}: sistem dikembalikan ke keadaan bawaan Windows, bukan tertinggal terkunci`, async () => {
      const fp = fakePorts({ [POLICY_KEY]: {}, [RUN_KEY]: {} })
      const bersih = fp.dump()
      const dir = tempDir()
      const sm = new SnapshotManager(dir, fp.ports, TARGETS)
      await sm.applyLock({ autostart: true, hideTaskbar: true })
      expect(fp.dump()).not.toBe(bersih)
      writeFileSync(sm.file, isi)
      const r = await new SnapshotManager(dir, fp.ports, TARGETS).restore()
      expect(r).toMatchObject({ ok: true, restored: true, diffs: [] })
      expect(fp.dump()).toBe(bersih)
      expect(existsSync(sm.file)).toBe(false)
    })

  it('satu langkah pemulihan yang gagal tidak menghentikan langkah lain', async () => {
    const fp = fakePorts({ [POLICY_KEY]: {}, [RUN_KEY]: {} })
    const sm = new SnapshotManager(tempDir(), fp.ports, TARGETS)
    await sm.applyLock({ autostart: true, hideTaskbar: true })
    fp.ports.tasks.remove = async () => {
      throw new Error('Access is denied.')
    }
    const r = await sm.restore()
    expect(r.ok).toBe(false)
    expect(fp.shell.taskbar).toBe(true)
    expect(await fp.ports.registry.read(POLICY_KEY, 'DisableTaskMgr')).toBeNull()
    expect(sm.hasSnapshot()).toBe(true) // dicoba lagi saat app dibuka berikutnya
  })
})

describe('kunci', () => {
  const buat = () => {
    const jejak: string[] = []
    const lambat = (nama: string, ms: number) => async () => {
      await sleep(ms)
      jejak.push(nama)
    }
    const helper = { start: () => jejak.push('helper'), rest: () => jejak.push('helper istirahat'), setBlocking: async (on: boolean) => (await sleep(on ? 40 : 5), void jejak.push(on ? 'blokir' : 'bebas')) }
    const shell = { enter: () => jejak.push('shell'), exit: () => jejak.push('shell tutup'), setBreak: (on: boolean) => jejak.push(on ? 'jeda' : 'lanjut') }
    const monitor = { start: () => jejak.push('monitor'), stop: lambat('monitor berhenti', 1) }
    const fp = fakePorts({ [POLICY_KEY]: {}, [RUN_KEY]: {} })
    const bersih = fp.dump()
    const dir = tempDir()
    const lock = new LockManager({
      snapshot: new SnapshotManager(dir, fp.ports, TARGETS),
      helper: helper as never,
      shell,
      monitor: monitor as never,
      helperExe: join(dir, 'tidak-ada.exe'),
      stateFile: join(dir, 'state.json'),
      relaunch: { exe: 'x.exe', args: [], cwd: dir },
      watchdogLog: join(dir, 'w.log'),
      log: () => undefined
    })
    return { lock, jejak, fp, bersih, dir }
  }

  it('kunci lalu lepas berurutan walau dipanggil bersamaan, dan sistem kembali persis', async () => {
    const { lock, jejak, fp, bersih, dir } = buat()
    const [, , , rep] = await Promise.all([lock.engage(), lock.setBreak(true), lock.setBreak(false), lock.release()])
    expect(rep).toEqual({ ok: true, diffs: [] })
    expect(jejak).toEqual(['helper', 'blokir', 'shell', 'monitor', 'monitor berhenti', 'bebas', 'jeda', 'blokir', 'lanjut', 'monitor', 'monitor berhenti', 'bebas', 'shell tutup', 'helper istirahat'])
    expect(fp.dump()).toBe(bersih)
    expect(JSON.parse(readFileSync(join(dir, 'state.json'), 'utf8')).active).toBe(false)
  })

  it('status sesi yang tidak bisa ditulis tidak menggagalkan kunci maupun pelepasannya', async () => {
    const { lock, dir, fp, bersih } = buat()
    mkdirSync(join(dir, 'state.json')) // folder dengan nama yang sama: menulis pasti gagal
    await lock.engage()
    expect(lock.isEngaged).toBe(true)
    await lock.release()
    expect(lock.isEngaged).toBe(false)
    expect(fp.dump()).toBe(bersih)
  })
})

describe('sesi saat disk penuh', () => {
  const mulai = async () => {
    const mono = new FakeMono()
    const jejak: string[] = []
    const lock: LockController = {
      async engage() { jejak.push('kunci') },
      async release() { jejak.push('lepas'); return { ok: true, diffs: [] } },
      async recoverIfNeeded() { return { ok: true, restored: false, diffs: [] } },
      async setBreak(on) { jejak.push(on ? 'istirahat' : 'belajar') }
    }
    const db = tempDb()
    const svc = new SessionService({ db, lock, monoNow: mono.now, bootTime: () => 0, minuteMs: 1000 })
    await svc.init()
    svc.plan(buildPlan({ preset: 'pomodoro', studyMin: 50, breakMin: 10, cycles: 2, skills: ['Listening'] }))
    svc.confirm()
    await svc.start(svc.expectedCommitment())
    return { mono, jejak, svc, db }
  }

  it('istirahat, waktu habis, dan keluar tetap berjalan', async () => {
    const { mono, jejak, svc, db } = await mulai()
    db.close() // semua penulisan sesudah ini gagal
    mono.advance(51_000)
    svc.tick()
    await sleep(5)
    expect([svc.state, jejak]).toEqual(['break', ['kunci', 'istirahat']])
    mono.advance(70_000)
    svc.tick()
    await sleep(5)
    expect(svc.state).toBe('ended')
    await svc.exit()
    expect(svc.state).toBe('idle')
    expect(jejak.at(-1)).toBe('lepas')
  })

  it('tampilan hanya dikabari bila detik yang terlihat berubah', async () => {
    const { mono, svc } = await mulai()
    let n = 0
    svc.on('state', () => n++)
    for (let i = 0; i < 40; i++) {
      mono.advance(25)
      svc.tick()
    }
    expect(n).toBeGreaterThan(0)
    expect(n).toBeLessThanOrEqual(6)
  })
})

describe('helper', () => {
  const exe = resolve('resources/bin/lockd-helper.exe')
  it('berkas yang tidak bisa dijalankan: permintaan ditolak rapi, tidak dicoba terus-menerus', async () => {
    const log: string[] = []
    const h = new HelperClient(join(tempDir(), 'tidak-ada.exe'), (m) => log.push(m))
    h.start()
    for (let i = 0; i < 6; i++) {
      await expect(h.request('ping')).rejects.toThrow()
      await sleep(40)
    }
    expect(h.ok).toBe(false)
    expect(log.filter((m) => m.includes('gagal dijalankan'))).toHaveLength(1)
    h.stop()
  })

  it.skipIf(!existsSync(exe))('hidup saat dibutuhkan, berhenti sendiri di luar sesi, lalu hidup lagi', async () => {
    const h = new HelperClient(exe, () => undefined, 150)
    expect(h.pid).toBeNull()
    expect((await h.procs()).some((p) => p.pid === process.pid)).toBe(true)
    const first = h.pid
    expect(first).not.toBeNull()
    await sleep(400)
    expect(h.pid).toBeNull()
    h.start() // sesi dimulai: tidak boleh berhenti walau tidak ada permintaan
    await h.fgInfo().catch(() => undefined)
    const second = h.pid
    await sleep(400)
    expect(h.pid).toBe(second)
    h.rest()
    await sleep(400)
    expect(h.pid).toBeNull()
    h.stop()
  })
})

describe('Windows 10', () => {
  const ctx = { selfPids: new Set([1]), allowed: allowedProcessNames([], []), explorerAllowed: true }
  const w = (exe: string, cls = 'Windows.UI.Core.CoreWindow'): WinInfo => ({ hwnd: '9', pid: 50, rpid: 50, exe, cls, title: 'Panel', min: false, max: false }) as unknown as WinInfo

  it('mengenali versi Windows dari nomor build', () => {
    expect(buildOf('10.0.19045')).toBe(19045)
    expect([isWin10('10.0.19045'), isWin10('10.0.22000'), isWin10('10.0.26100')]).toEqual([true, false, false])
  })
  it('panel Wi-Fi & volume boleh di depan di Windows 10, tetapi tidak ikut Alt+Tab; di Windows 11 tetap ditutup', () => {
    const di10 = { ...ctx, panels: [WIN10_QUICK_PANEL] }
    expect(foregroundVerdict(w(WIN10_QUICK_PANEL), di10).allow).toBe(true)
    expect(switchable([w(WIN10_QUICK_PANEL)], { ...di10, selfHwnds: new Set() })).toEqual([])
    expect(foregroundVerdict(w(WIN10_QUICK_PANEL), ctx).allow).toBe(false)
  })
  it('menu Start dan pencarian Windows 10 tetap ditutup', () => {
    for (const x of ['SearchApp.exe', 'SearchUI.exe', 'StartMenuExperienceHost.exe']) expect(foregroundVerdict(w(x), { ...ctx, panels: [WIN10_QUICK_PANEL] })).toMatchObject({ allow: false, shell: true })
  })
  it('Paint, Snipping Tool, dan Kalkulator punya lokasi cadangan bila versi Store tidak ada', () => {
    const cadangan = APP_CATALOG.filter((a) => a.launch.kind === 'aumid' && a.launch.candidates?.length).flatMap((a) => (a.launch as { candidates: string[] }).candidates.map((c) => c.toLowerCase()))
    for (const x of ['mspaint.exe', 'snippingtool.exe', 'win32calc.exe']) expect(cadangan.some((c) => c.endsWith(x))).toBe(true)
  })
  it('daftar App Paths dibaca dalam satu kali, termasuk nama nilai bawaan yang diterjemahkan', () => {
    const m = parseAppPaths(
      ['', 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\WINWORD.EXE', '    (Default)    REG_SZ    C:\\Office\\WINWORD.EXE', '    Path    REG_SZ    C:\\Office\\', '', 'HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\App Paths\\excel.exe', '    (Bawaan)    REG_EXPAND_SZ    "C:\\Office\\EXCEL.EXE"', ''].join('\r\n')
    )
    expect([...m]).toEqual([['winword.exe', 'C:\\Office\\WINWORD.EXE'], ['excel.exe', 'C:\\Office\\EXCEL.EXE']])
  })
})

describe('folder materi', () => {
  it('file baru langsung terlihat, dan versi hanya naik bila isinya berubah', async () => {
    const root = tempDir()
    mkdirSync(join(root, 'Bab 1'))
    writeFileSync(join(root, 'Bab 1', 'a.pdf'), 'x')
    const lib = new Library(root)
    await lib.refresh()
    expect([lib.version, lib.files().map((f) => f.rel)]).toEqual([1, ['Bab 1/a.pdf']])
    await lib.refresh()
    expect(lib.version).toBe(1)
    writeFileSync(join(root, 'b.txt'), 'y')
    await lib.refresh(60_000)
    expect(lib.version).toBe(1) // hasil yang masih baru dipakai lagi
    await lib.refresh()
    expect([lib.version, lib.files().length]).toEqual([2, 2])
    rmSync(join(root, 'Bab 1'), { recursive: true })
    await lib.refresh()
    expect(lib.files().map((f) => f.rel)).toEqual(['b.txt'])
  })
  it('pemindaian bersamaan digabung dan hasilnya sama dengan pemindaian langsung', async () => {
    const root = tempDir()
    for (let i = 0; i < 12; i++) {
      mkdirSync(join(root, `Bab ${i}`))
      for (let j = 0; j < 30; j++) writeFileSync(join(root, `Bab ${i}`, `m${j}.${j % 2 ? 'pdf' : 'mp4'}`), 'x')
    }
    const a = new Library(root)
    const b = new Library(root)
    const p = a.refresh()
    expect(a.refresh()).toBe(p)
    await p
    expect(JSON.stringify(a.getTree())).toBe(JSON.stringify(b.scan()))
    expect(a.files()).toHaveLength(360)
  })
})

describe('web', () => {
  it('daftar iklan dimuat saat dibutuhkan dan dilepas lagi', () => {
    const a = new AdBlocker(() => undefined, resolve('resources'))
    a.unload() // belum dimuat: tidak apa-apa
    a.ready()
    a.unload()
    a.ready()
  })
  it('skrip YouTube sah, dan pemeriksaan yang gagal memblokir video', async () => {
    expect(() => new Function(youtubeInjectJs([{ id: 'UC' + 'a'.repeat(22), handle: 'uji', name: 'Uji' } as never]))).not.toThrow()
    const g = new YouTubeGuard(() => [], () => undefined, async () => { throw new Error('timeout') })
    expect((await g.checkVideo('abcdefghijk')).allowed).toBe(false)
    expect(g.cached('abcdefghijk')).toBeNull() // gagal jaringan boleh dicoba lagi
  })
})

describe('hasil baca yang disimpan', () => {
  it('riwayat dan kartu dibaca ulang setelah ada tulisan apa pun, juga dari program lain', () => {
    const f = join(tempDir(), 'x.db')
    const db = new FortressDb(f)
    const study = new StudyStore(db.raw)
    db.appendHistory('incident', { kind: 'a' })
    const h = db.listHistory()
    expect(db.listHistory()).toBe(h)
    db.appendHistory('incident', { kind: 'b' })
    expect(db.listHistory().map((e) => e.payload.kind)).toEqual(['a', 'b'])
    const n = study.allCards().length
    expect(study.allCards()).toBe(study.allCards())
    study.addOwnCards('Bab 1', [{ topic: '', front: 'depan', back: 'belakang', ex: '' }])
    expect(study.allCards()).toHaveLength(n + 1)
    const id = study.allCards().at(-1)!.id
    study.grade(id, 2, '2026-12-23', null)
    expect(study.allCards().at(-1)!.due).not.toBeNull()
    const lain = new DatabaseSync(f)
    lain.exec('DELETE FROM own_cards')
    lain.close()
    expect(study.allCards()).toHaveLength(n)
    db.close()
  })

  it('tulisan yang dibatalkan tidak tertinggal di simpanan', () => {
    const db = tempDb()
    const study = new StudyStore(db.raw)
    const n = study.allCards().length
    expect(() => study.addOwnCards('Bab', [{ topic: '', front: 'a', back: 'b', ex: '' }, { topic: '', front: 'c', back: '', ex: '' }])).toThrow()
    expect(study.allCards()).toHaveLength(n)
  })

  it('3.000 kartu: satu ronde Blitz tersusun cepat dan isinya tetap sah', () => {
    const db = tempDb()
    const study = new StudyStore(db.raw)
    study.addOwnCards('Buku', Array.from({ length: 3000 }, (_, i) => ({ topic: `Bab ${i % 20}`, front: `pertanyaan ${i}`, back: `jawaban ${i}`, ex: '' })))
    const all = study.allCards()
    buildRound(all, '2026-12-23')
    const t = performance.now()
    const r = buildRound(all, '2026-12-23', { deck: 'milik' })
    expect(performance.now() - t).toBeLessThan(150)
    expect(r.length).toBeGreaterThanOrEqual(12)
    for (const x of r.filter((i) => i.kind === 'pilih')) {
      expect(new Set(x.options).size).toBe(4)
      expect(x.options[x.correct]).toBe(x.answer)
    }
  })
})
