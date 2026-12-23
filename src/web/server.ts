// "Proses utama" versi web. ipc.ts, sessionService.ts, dan semua penyimpanan dipakai apa adanya; yang disimulasikan
// hanya yang butuh Windows: kunci laptop, dock, browser internal, dan app lain.
import type { BrowserWindow } from 'electron'
import { Customizer } from '../main/customizer'
import { FortressDb } from '../main/db'
import { EmergencyFlow } from '../main/emergencyFlow'
import { GameStore } from '../main/gameStore'
import { registerIpc, type IpcContext } from '../main/ipc'
import { ExternalFiles } from '../main/library/externalFiles'
import { Library } from '../main/library/scanner'
import { rendererProfile } from '../main/profileBoot'
import { SessionService } from '../main/sessionService'
import { SettingsService } from '../main/settingsService'
import { StudyStore } from '../main/studyStore'
import { LANG } from '../shared/i18n'
import type { EventChannel } from '../shared/ipc'
import { PROFILE } from '../shared/profile'
import { isiContoh, isiRiwayat } from './contoh'
import { MATERI_ROOT } from './materi'
import { kanal } from './shim/electron'
import { DatabaseSync } from './shim/sqlite'
import { bacaDb, catatan, mulaiUlang, simpanDb } from './simpan'

/** Di demo, satu menit rencana berjalan satu detik, supaya sesi bisa dilihat dari awal sampai selesai. */
const MENIT = 1000

/** Menulis ke "folder" ini berarti mengunduh berkas (shim/fs.ts). */
const UNDUHAN = LANG === 'en' ? 'Downloads' : 'Unduhan'

type Dengar = (payload: unknown) => void
const pendengar = new Map<string, Set<Dengar>>()
const kirim = (ch: EventChannel, payload: unknown): void => pendengar.get(ch)?.forEach((fn) => fn(payload))

const tersimpan = bacaDb()
const db = new FortressDb(tersimpan as unknown as string)
const raw = db.raw as unknown as DatabaseSync

// Halaman ditutup di tengah sesi: di demo tidak ada yang terkunci, jadi sesinya diakhiri tanpa pelanggaran.
const gantung = db.getActiveSession()
if (gantung) db.setSessionStatus(gantung.id, 'exited')

const svc = new SessionService({
  db,
  minuteMs: MENIT,
  bootTime: () => 0,
  lock: {
    engage: async () => undefined,
    release: async () => ({ ok: true, diffs: [] }),
    recoverIfNeeded: async () => ({ ok: true, restored: false, diffs: [] }),
    setBreak: async () => undefined
  }
})
const study = new StudyStore(db.raw)
const game = new GameStore(db.raw, db)
const settings = new SettingsService(db, () => svc.locked, () => null, () => undefined, true)
const emergency = new EmergencyFlow({
  previousEssays: () => db.previousEmergencyEssays(),
  mode: () => db.settingsSnapshot().exitMode,
  times: (r) => ({ waitMs: r.waitMinutes * MENIT, essayMinMs: r.stages.includes(3) ? PROFILE.emergency.essay.minutes * MENIT : 0 })
})
const library = new Library(MATERI_ROOT)

const tidakAda = {
  shell: { mode: 'off', windows: [], focusMain: () => undefined, activate: () => undefined, winop: () => undefined, snapLayout: () => undefined, setPopover: () => undefined, setPillView: () => undefined },
  launcher: { list: async () => [], launch: async () => undefined },
  helper: { procs: async () => [] },
  web: { blocks: [], downloads: [] },
  transcripts: { has: () => false, forRel: () => null, search: () => [] },
  transcoder: { get: () => ({ state: 'none', progress: 0 }), request: () => undefined }
}

registerIpc({
  ...(tidakAda as unknown as Pick<IpcContext, 'shell' | 'launcher' | 'helper' | 'web' | 'transcripts' | 'transcoder'>),
  win: () => null as BrowserWindow | null,
  db,
  svc,
  settings,
  library: () => library,
  external: new ExternalFiles(),
  emergency,
  openBrowser: () => undefined,
  openBrowserTabs: () => undefined,
  downloadsDir: UNDUHAN,
  setTheme: (theme) => kirim('ui:changed', { prefs: game.prefs(), theme }),
  info: () => ({ isDev: false, materialsRoot: MATERI_ROOT, dataDir: 'localStorage', helperOk: false, recovery: '' }),
  log: () => undefined,
  study,
  game,
  broadcast: kirim,
  custom: new Customizer(() => svc.locked || svc.snapshot().state !== 'idle', () => null, UNDUHAN, () => undefined),
  closeBrowsers: () => undefined
})
kanal.set('dev:exit', () => svc.devExit())

/** Kanal yang mengubah isi: sesudah dipakai, data contoh dianggap milik pengunjung dan tidak dibuat ulang. */
const MENGUBAH = /^(study:.*-(add|del|update)|study:grade|task:(add|update|done|del)|notes:save|feed:(answer|finish)|focus:log|session:start|custom:(save|import)|packs:apply|game:(claim|chest))$/

const panggil = async (ch: string, ...a: unknown[]): Promise<unknown> => {
  const fn = kanal.get(ch)
  if (!fn) throw new Error(`Kanal tidak ada di versi web: ${ch}`)
  if (MENGUBAH.test(ch)) catatan.disentuh = true
  // Disalin seperti lewat IPC, jadi tampilan tidak pernah memegang objek milik penyimpanan.
  const hasil = structuredClone(await fn(...structuredClone(a)))
  if (ch === 'dev:exit' || ch === 'session:exit') simpanDb(raw)
  return hasil
}

if (!tersimpan && catatan.contoh) {
  await isiContoh((ch, ...a) => kanal.get(ch)!(...a), PROFILE, LANG)
  isiRiwayat(raw, PROFILE, (type, payload, ts) => db.appendHistory(type as 'session_started', payload, ts))
  game.setPrefs({ onboarded: true })
  game.state() // level dan lencana dari data contoh langsung tercatat, tanpa rentetan perayaan
  catatan.disentuh = false
  simpanDb(raw)
}
game.onEvent = (e) => kirim('game:changed', e)

await svc.init()
svc.on('state', (s) => kirim('session:state', s))
svc.on('phase', (e) => kirim('session:phase', e))
svc.on('time-up', (s) => {
  kirim('session:timeup', s)
  game.state()
})
svc.startTicking()

setInterval(() => simpanDb(raw), 3000)
addEventListener('pagehide', () => simpanDb(raw))
addEventListener('keydown', (e) => {
  if (!svc.locked || e.code !== 'F12' || !e.ctrlKey || !e.altKey || !e.shiftKey) return
  e.preventDefault()
  emergency.arm()
  kirim('em:armed', { windowMs: 5000 })
})

// Browser dengan daftar situs hanya ada di versi Windows, jadi menunya tidak ditampilkan.
const tampil = JSON.parse(rendererProfile()) as { features: Record<string, boolean> }
tampil.features.browser = false

window.fortress = {
  invoke: panggil as typeof window.fortress.invoke,
  on: (ch, cb) => {
    const s = pendengar.get(ch) ?? new Set<Dengar>()
    pendengar.set(ch, s.add(cb))
    return () => void s.delete(cb)
  },
  isDev: false,
  profile: JSON.stringify(tampil),
  lang: LANG,
  web: true,
  demo: { contoh: catatan.contoh, repo: __REPO__, ganti: mulaiUlang }
}
