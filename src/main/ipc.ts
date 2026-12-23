import { LANG, t } from '../shared/i18n'
import { app, ipcMain, shell as eShell, type BrowserWindow } from 'electron'
import { readFileSync, statSync } from 'node:fs'
import type { EventChannel, InvokeChannel, OpenResult, PackInfo, ShellState } from '../shared/ipc'
import { resolve as resolvePath, sep } from 'node:path'
import { existsSync, mkdirSync } from 'node:fs'
import { buildPlan, type PlanInput } from '../shared/plan'
import type { Settings } from '../shared/settings'
import type { FortressDb } from './db'
import type { EmergencyFlow } from './emergencyFlow'
import type { AppLauncher } from './launcher'
import type { HelperClient } from './lock/helperClient'
import type { Shell } from './shell/shell'
import { cacheUrl, mediaUrl } from './library/mediaProtocol'
import { ExternalFiles } from './library/externalFiles'
import type { Library, MediaType } from './library/scanner'
import type { Transcoder } from './library/transcode'
import type { SessionService } from './sessionService'
import type { SettingsService } from './settingsService'
import { dashboard } from './stats'
import type { WebFilter } from './web/webFilter'
import type { StudyStore } from './studyStore'
import type { GameStore } from './gameStore'
import { buildRound } from '../shared/feed'
import { PACKS } from '../shared/packs'
import type { TranscriptStore } from './library/transcripts'
import { dayKey } from '../shared/penalty'
import { buildQueue, daysBetween, latestBands, mistakePatterns, mistakesCsv, addDays, type Grade } from '../shared/study'
import type { StudySummary } from '../shared/ipc'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { DEFAULT_ALLOW_DOMAINS } from '../shared/urlPolicy'
import { BREAK_PILL_VIEWS, type BreakPillView } from '../shared/prefs'
import { PROFILE } from '../shared/profile'
import { ACCENTS } from '../shared/accents'
import type { Customizer } from './customizer'
import { BUILD_PROFILE, rendererProfile } from './profileBoot'
import { ISI } from '../shared/i18n/isi'
import { penerjemah } from '../shared/i18n/terjemah'
import { accountStatuses } from './accounts'
import { ACCOUNTS, accountById } from '../shared/accounts'
import { logger } from './logger'

const logBrowser = logger('browser')

export interface IpcContext {
  win: () => BrowserWindow | null
  db: FortressDb
  svc: SessionService
  settings: SettingsService
  library: () => Library
  /** File luar (dibuka dari File Explorer) yang boleh ditampilkan. */
  external: ExternalFiles
  transcoder: Transcoder
  emergency: EmergencyFlow
  web: WebFilter
  launcher: AppLauncher
  shell: Shell
  helper: HelperClient
  openBrowser: (url?: string | null) => unknown
  openBrowserTabs: (urls: string[]) => unknown
  downloadsDir: string
  setTheme: (t: 'dark' | 'light') => void
  info: () => Record<string, unknown>
  log: (m: string) => void
  study: StudyStore
  game: GameStore
  broadcast: (ch: EventChannel, payload: unknown) => void
  transcripts: TranscriptStore
  custom: Customizer
  closeBrowsers: () => void
}

function handle<T>(ch: InvokeChannel, fn: (...args: any[]) => T | Promise<T>): void {
  ipcMain.handle(ch, async (_e, ...args) => fn(...args))
}

/** Daftar paket belajar untuk tampilan (tanpa isi kartunya), sudah dalam bahasa app. */
export function packInfos(): PackInfo[] {
  const tr = penerjemah(ISI, LANG)
  return PACKS.map((p) => {
    const subjects = (p.patch?.subjects as Array<{ label: string }> | undefined) ?? BUILD_PROFILE.subjects
    const decks = (p.patch?.decks as Array<{ cards: unknown[] }> | undefined) ?? BUILD_PROFILE.decks
    return { id: p.id, label: tr(p.label), desc: tr(p.desc), icon: p.icon, accent: p.accent, subjects: subjects.map((s) => tr(s.label)), cards: decks.reduce((n, d) => n + d.cards.length, 0) }
  })
}

/** Dua warna logo di layar pembuka, mengikuti aksen yang dipilih. Kosong = pakai bawaan index.html (indigo). */
function warnaLogo(game: GameStore): string[] {
  try {
    const { vars } = ACCENTS[game.prefs().accent ?? PROFILE.theme.accent]
    return [vars['--brand-500'], vars['--brand-700']].filter(Boolean)
  } catch {
    return [] // jendela tetap harus terbuka walau pilihan warnanya tidak terbaca
  }
}

export function registerIpc(c: IpcContext): void {
  // Dibaca preload sebelum layar dimuat, supaya semua modul tampilan memakai profil yang sama.
  const boot = { profile: rendererProfile(), lang: LANG }
  ipcMain.on('profile:get', (e) => {
    e.returnValue = { ...boot, logo: warnaLogo(c.game) }
  })
  const { svc, db } = c

  // ---------------- sesi
  handle('session:get', () => svc.snapshot())
  handle('session:plan', (input: PlanInput) => svc.plan(buildPlan(input)))
  handle('session:edit', () => svc.edit())
  handle('session:confirm', () => svc.confirm())
  handle('session:commitment', () => svc.expectedCommitment())
  handle('session:start', (commitment: string) => svc.start(String(commitment)))
  handle('session:extend', (minutes: number) => svc.extend(Number(minutes)))
  handle('session:exit', () => svc.exit())
  handle('session:postpone', (minutes: number) => svc.postponeBreak(Number(minutes)))

  // ---------------- statistik & riwayat
  handle('stats:dashboard', () => dashboard(db, svc))
  handle('history:list', () => {
    const entries = db.listHistory()
    const v = db.verifyHistory()
    return { entries: entries.slice().reverse(), valid: v.valid, brokenAt: v.brokenAt, reason: v.reason, tampered: !v.valid || db.getMeta('tamper_detected') != null }
  })

  // ---------------- pengaturan
  handle('settings:get', () => ({ settings: c.settings.get(), pending: db.listPendingSettings(), locked: svc.locked, materialsRoot: c.library().root, defaults: DEFAULT_ALLOW_DOMAINS, exitFree: c.settings.exitFree() }))
  handle('settings:update', (key: keyof Settings, value: unknown) => {
    const r = c.settings.update(key, value)
    if (key === 'browserEnabled' && r.applied && value === false) c.closeBrowsers()
    if (key === 'theme' && r.applied) c.setTheme(value === 'light' ? 'light' : 'dark')
    return r
  })
  handle('settings:cancel', (id: number) => c.settings.cancel(Number(id)))

  // ---------------- library
  handle('lib:tree', async (known?: number) => {
    // File yang baru ditambahkan ke folder materi langsung terlihat, tanpa membuka ulang app.
    await c.library().latest()
    const progress: Record<string, { completed: boolean; favorite: boolean; position: number; duration: number }> = {}
    for (const p of db.allProgress()) progress[p.path] = { completed: p.completed, favorite: p.favorite, position: p.position, duration: p.duration }
    const { version } = c.library()
    return { version, tree: version === known ? null : c.library().getTree(), progress }
  })
  handle('lib:search', async (q: string, type: MediaType | 'all') => {
    await c.library().refresh(30_000)
    return c.library().search(String(q ?? ''), type ?? 'all')
  })
  handle('lib:open', async (rel: string): Promise<OpenResult> => {
    rel = String(rel)
    if (ExternalFiles.isExternal(rel)) {
      // File di luar folder materi: ditampilkan saja, progres tidak dicatat.
      const f = c.external.open(rel)
      return { rel, name: f.name, type: f.type, url: f.url, progress: null, siblings: [], external: { folder: f.folder } }
    }
    const lib = c.library()
    await lib.refresh(Infinity)
    if (!lib.find(rel)) await lib.refresh()
    const node = lib.find(rel)
    if (!node) throw new Error(t('Materi nggak ditemukan'))
    const abs = lib.resolveSafe(rel)
    const prog = db.saveProgress(rel, { openedAt: Date.now() })
    c.game.bumpOnce('material', rel)
    const dir = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
    const siblings = lib
      .files()
      .filter((f) => (f.rel.includes('/') ? f.rel.slice(0, f.rel.lastIndexOf('/')) : '') === dir)
      .map((f) => ({ rel: f.rel, name: f.name, type: f.type! }))
    let url: string | null = null
    let transcode: OpenResult['transcode']
    if (node.type === 'video-ts') {
      const st = statSync(abs)
      const t = c.transcoder.get(rel, st.size, st.mtimeMs)
      transcode = { state: t.state, progress: t.progress, error: t.error, mode: t.mode }
      if (t.state === 'done' && t.cacheFile) url = cacheUrl(t.cacheFile)
    } else if (node.type !== 'text') url = mediaUrl(rel)
    return {
      rel,
      name: node.name,
      type: node.type!,
      url,
      progress: { position: prog.position, duration: prog.duration, completed: prog.completed, favorite: prog.favorite },
      transcode,
      siblings,
      hasTranscript: node.type === 'video' || node.type === 'video-ts' || node.type === 'audio' ? PROFILE.features.transcripts && c.transcripts.has(rel) : false
    }
  })
  handle('lib:progress', (rel: string, position: number, duration: number) => {
    if (ExternalFiles.isExternal(String(rel))) return { completed: false }
    c.library().resolveSafe(rel)
    const cur = db.getProgress(rel)
    const completed = cur?.completed || (duration > 0 && position / duration > 0.92)
    return db.saveProgress(rel, { position: Number(position) || 0, duration: Number(duration) || 0, completed })
  })
  handle('lib:favorite', (rel: string, fav: boolean) => (ExternalFiles.isExternal(String(rel)) ? null : db.saveProgress(rel, { favorite: !!fav })))
  handle('lib:completed', (rel: string, done: boolean) => (ExternalFiles.isExternal(String(rel)) ? null : db.saveProgress(rel, { completed: !!done })))
  handle('lib:recent', async () => {
    const list = db
      .allProgress()
      .filter((p) => p.openedAt)
      .sort((a, b) => (b.openedAt ?? 0) - (a.openedAt ?? 0))
      .slice(0, 12)
    if (list.length) await c.library().refresh(Infinity)
    return list.map((p) => ({ ...p, name: p.path.split('/').pop(), type: c.library().find(p.path)?.type ?? null }))
  })
  handle('lib:text', (rel: string) => {
    const abs = ExternalFiles.isExternal(String(rel)) ? c.external.open(String(rel)).abs : c.library().resolveSafe(rel)
    if (statSync(abs).size > 4 * 1024 * 1024) throw new Error(t('File terlalu besar untuk ditampilkan'))
    return readFileSync(abs, 'utf8')
  })
  handle('lib:transcode', (rel: string, confirmed: boolean) => {
    const abs = c.library().resolveSafe(rel)
    const st = statSync(abs)
    return c.transcoder.request(rel, abs, st.size, st.mtimeMs, !!confirmed)
  })

  // ---------------- catatan
  handle('notes:list', () => db.listNotes())
  handle('notes:get', (path: string) => db.getNote(String(path)))
  handle('notes:save', (path: string, title: string, content: string) => {
    db.saveNote(String(path), String(title), String(content))
    if (String(content).trim().length >= 20) c.game.bumpOnce('note', String(path))
  })

  // ---------------- emergency exit
  handle('em:status', () => c.emergency.status())
  handle('em:word', (word: string) => {
    const ok = svc.locked && c.emergency.submitWord(String(word))
    if (ok) c.log('emergency exit dibuka (tahap 1)')
    return { ok, status: c.emergency.status() }
  })
  // Tombol Keluar (hanya mode 'santai')
  handle('em:open', () => {
    const ok = svc.locked && c.emergency.open()
    if (ok) c.log('keluar sesi dibuka lewat tombol')
    return { ok, status: c.emergency.status() }
  })
  handle('em:reason', (t: string) => c.emergency.submitReason(String(t)))
  handle('em:typing-error', () => c.emergency.typingError())
  handle('em:typing', (t: string) => c.emergency.submitTyping(String(t)))
  handle('em:essay', (t: string) => c.emergency.submitEssay(String(t)))
  handle('em:cancel', () => {
    // Menutup/membatalkan dianggap gagal: kali berikutnya mulai lagi dari tahap 1.
    c.emergency.cancel()
    c.log('emergency exit dibatalkan')
    return c.emergency.status()
  })
  handle('em:finish', async () => {
    const data = c.emergency.finish()
    c.log(`emergency exit selesai (mode ${data.mode}) — mencatat dan melepas kunci`)
    return svc.emergencyExit(data)
  })

  // ---------------- web & app native
  handle('web:info', () => ({ quickLinks: PROFILE.web.quickLinks, allowDomains: c.settings.get().allowDomains, channels: c.settings.get().youtubeChannels, blocks: c.web.blocks.slice(-20).reverse() }))
  const running = async () => new Set((await c.helper.procs().catch(() => [])).map((p) => p.name.toLowerCase()))
  handle('apps:catalog', async () => c.launcher.list(await running()))
  handle('shell:get', async (): Promise<ShellState> => ({ mode: c.shell.mode, windows: c.shell.windows, apps: await c.launcher.list(await running()) }))
  handle('shell:launch', async (id: string, arg?: string) => {
    if (id === 'fortress') return c.shell.focusMain()
    if (id === 'browser') return void c.openBrowser(arg ? String(arg) : null)
    await c.launcher.launch(String(id), arg ? String(arg) : undefined)
  })
  handle('shell:activate', (hwnd: string) => c.shell.activate(String(hwnd)))
  handle('shell:winop', (op: 'min' | 'max' | 'restore' | 'close', hwnd: string) => {
    if (!['min', 'max', 'restore', 'close'].includes(op)) throw new Error(t('Operasi nggak dikenal'))
    return c.shell.winop(op, String(hwnd))
  })
  handle('shell:snap', (layout: string, zone: number, hwnd?: string) => c.shell.snapLayout(String(layout), Number(zone), hwnd ? String(hwnd) : null))
  handle('shell:popover', (open: boolean) => c.shell.setPopover(!!open))
  handle('shell:pill-view', (view: BreakPillView) => BREAK_PILL_VIEWS.includes(view) && c.shell.setPillView(view))
  handle('shell:open', (route: string) => {
    c.shell.focusMain()
    c.win()?.webContents.send('main:navigate', String(route))
  })
  handle('browser:open', (url?: string) => void c.openBrowser(url ? String(url) : null))
  handle('browser:log', (msg: string) => void logBrowser(String(msg).slice(0, 300)))
  handle('accounts:status', () => accountStatuses())
  // id tunggal, daftar id, atau kosong (= semua) → buka halaman login sebagai tab di browser Lockd.
  handle('accounts:open', (which?: string | string[]) => {
    const ids = which == null ? ACCOUNTS.map((a) => a.id) : Array.isArray(which) ? which : [which]
    const urls = ids.map((id) => accountById(String(id))?.url).filter((u): u is string => !!u)
    c.openBrowserTabs(urls)
    return urls.length
  })
  handle('downloads:list', () => c.web.downloads.slice().reverse())
  // Hanya file di folder unduhan Lockd yang bisa dibuka dari sini.
  handle('downloads:open', async (p: string) => {
    const abs = resolvePath(String(p))
    if (!abs.toLowerCase().startsWith(resolvePath(c.downloadsDir).toLowerCase() + sep)) throw new Error(t('Bukan file download {short}', { short: PROFILE.app.short }))
    const err = await eShell.openPath(abs)
    if (err) throw new Error(err)
  })
  handle('downloads:folder', async () => {
    if (!existsSync(c.downloadsDir)) mkdirSync(c.downloadsDir, { recursive: true })
    const err = await eShell.openPath(c.downloadsDir)
    if (err) throw new Error(err)
  })
  handle('app:theme', () => c.settings.get().theme)
  // Error render dari renderer (ErrorBoundary): dicatat agar bisa diperbaiki, panjang dibatasi.
  handle('app:report-error', (area: unknown, msg: unknown, where: unknown) => {
    c.log(`renderer error [${String(area).slice(0, 30)}]: ${String(msg).slice(0, 300)} @ ${String(where).slice(0, 300)}`)
  })
  handle('app:recovery', () => eShell.showItemInFolder(String(c.info().recovery)))
  handle('app:info', () => ({ ...c.info(), version: app.getVersion() }))

  // ---------------- transkrip video
  handle('lib:transcript', (rel: string) => c.transcripts.forRel(String(rel ?? '')))
  handle('lib:transcript-search', (q: string) => c.transcripts.search(String(q ?? '').slice(0, 200)))

  // ---------------- kustomisasi (layar Pengaturan → Kustomisasi)
  handle('custom:get', () => c.custom.state())
  handle('custom:save', (patch: unknown) => c.custom.save(patch))
  handle('custom:reset', (section?: string) => c.custom.reset(section ? String(section) : undefined))
  handle('custom:export', () => c.custom.export())
  handle('custom:import', (text: string) => c.custom.import(String(text)))
  handle('custom:folder', (mode: 'choose' | 'default'): Promise<string | null> | null => {
    if (mode !== 'default') return c.custom.chooseFolder()
    c.custom.setFolder(null)
    return null
  })
  handle('custom:lang', (lang: unknown) => c.custom.setLang(lang))
  handle('custom:apply', () => c.custom.relaunch())

  // ---------------- lab belajar: Error Log, skor, kartu ulasan
  const today = () => dayKey(Date.now())
  const testDay = () => db.getSettings().testDate
  handle('study:summary', (): StudySummary => {
    const s = db.getSettings()
    const t = today()
    const cards = c.study.allCards()
    const mistakes = c.study.listMistakes()
    const lb = latestBands(c.study.listScores())
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    return {
      today: t,
      testDate: s.testDate,
      daysLeft: s.testDate ? daysBetween(t, s.testDate) : null,
      targetBand: s.targetBand,
      dueCards: cards.filter((x) => x.due && x.due <= t).length,
      newCards: buildQueue(cards, t).filter((x) => !x.due).length,
      reviewedToday: c.study.reviewedToday(start.getTime()),
      mistakesTotal: mistakes.length,
      mistakesWeek: mistakes.filter((m) => m.day >= addDays(t, -6)).length,
      topPatterns: mistakePatterns(mistakes, addDays(t, -29)).slice(0, 3),
      bands: Object.fromEntries(Object.entries(lb.bySkill).map(([k, v]) => [k, { band: v!.band, day: v!.day }])),
      overall: lb.overall
    }
  })
  handle('study:mistakes', () => c.study.listMistakes())
  handle('study:mistake-add', (x) => {
    const id = c.study.addMistake(x)
    c.game.bump('mistake')
    return id
  })
  handle('study:mistake-update', (id: number, x) => c.study.updateMistake(Number(id), x))
  handle('study:mistake-del', (id: number) => c.study.deleteMistake(Number(id)))
  handle('study:mistakes-export', () => {
    if (!existsSync(c.downloadsDir)) mkdirSync(c.downloadsDir, { recursive: true })
    const file = join(c.downloadsDir, `error-log-${today()}.csv`)
    writeFileSync(file, mistakesCsv(c.study.listMistakes()), 'utf8')
    c.log(`error log diekspor: ${file}`)
    return file
  })
  handle('study:scores', () => c.study.listScores())
  handle('study:score-add', (x) => {
    const id = c.study.addScore(x)
    c.game.bump('score')
    return id
  })
  handle('study:score-del', (id: number) => c.study.deleteScore(Number(id)))
  handle('study:cards', () => {
    const cards = c.study.allCards()
    return { cards, queue: buildQueue(cards, today()), today: today() }
  })
  handle('study:grade', (id: string, g: number) => {
    const r = c.study.grade(String(id), Number(g) as Grade, today(), testDay())
    c.game.card(Number(g) > 0)
    return r
  })

  // ---------------- Kilat: ronde kartu pendek
  handle('feed:round', (deck?: string, exclude?: string[]) =>
    buildRound(c.study.allCards(), today(), { deck: deck ? String(deck) : 'all', exclude: Array.isArray(exclude) ? exclude.map(String) : [], tips: PROFILE.features.strategies ? PROFILE.strategies.items : [] })
  )
  handle('feed:answer', (id: string, g: number) => {
    const grade = (Number(g) === 2 ? 2 : Number(g) === 1 ? 1 : 0) as Grade
    const card = c.study.allCards().find((x) => x.id === String(id))
    if (!card) throw new Error(t('Kartu nggak ditemukan'))
    // Kartu yang belum waktunya hanya latihan: benar tidak memajukan jadwal, salah tetap memundurkannya.
    if (!card.due || card.due <= today() || grade === 0) c.study.grade(card.id, grade, today(), testDay())
    return { xp: c.game.card(grade > 0) }
  })
  handle('feed:finish', (r: { right: number; total: number; combo: number }) => ({ xp: c.game.round(Number(r?.right) || 0, Number(r?.total) || 0, Number(r?.combo) || 0) }))

  // ---------------- motivasi, tugas, selera tampilan
  handle('ui:get', () => ({ prefs: c.game.prefs(), theme: c.settings.get().theme }))
  handle('ui:set', (patch: unknown) => {
    const prefs = c.game.setPrefs(patch)
    c.broadcast('ui:changed', { prefs, theme: c.settings.get().theme })
    return prefs
  })
  handle('game:get', () => c.game.state())
  handle('game:claim', (id: string) => c.game.claimQuest(String(id)))
  handle('game:chest', () => c.game.openChest())
  // Selama sesi terkunci waktunya sudah dihitung oleh sesi, jadi timer biasa tidak menambah lagi.
  handle('focus:log', (subject: string, ms: number) => (svc.snapshot().state === 'studying' ? 0 : c.game.focus(String(subject), Number(ms))))
  handle('task:list', () => c.game.tasks())
  handle('task:add', (x) => c.game.addTask(x))
  handle('task:update', (id: number, x) => c.game.updateTask(Number(id), x))
  handle('task:done', (id: number, done: boolean) => c.game.doneTask(Number(id), !!done))
  handle('task:del', (id: number) => c.game.deleteTask(Number(id)))
  handle('recap:save', (dataUrl: string) => {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl).slice(0, 12_000_000))
    if (!m) throw new Error(t('Gambar nggak bisa disimpan'))
    if (!existsSync(c.downloadsDir)) mkdirSync(c.downloadsDir, { recursive: true })
    const file = join(c.downloadsDir, `${BUILD_PROFILE.app.slug}-${today()}.png`)
    writeFileSync(file, Buffer.from(m[1], 'base64'))
    return file
  })
  handle('packs:list', () => packInfos())
  handle('packs:apply', (id: string) => {
    c.custom.applyPack(String(id))
    c.game.setPrefs({ accent: null })
  })
  handle('study:card-add', (x) => c.study.addOwnCard(x))
  handle('study:card-del', (id: number) => c.study.deleteOwnCard(Number(id)))
  handle('study:card-update', (id: number, x) => c.study.updateOwnCard(Number(id), x))
  handle('study:cards-add', (source: string, list) => c.study.addOwnCards(source, list))
  handle('study:sources', () => c.study.ownSources())
  handle('study:source-del', (name: string) => c.study.deleteOwnSource(name))

  // ---------------- target sesi
  handle('session:goals', () => {
    const snap = svc.snapshot()
    return { goals: snap.plan?.goals ?? [], done: snap.sessionId ? c.study.goalsDone(snap.sessionId) : [] }
  })
  handle('session:goal', (idx: number, done: boolean) => {
    const snap = svc.snapshot()
    if (!snap.sessionId || !snap.plan?.goals?.[Number(idx)]) throw new Error(t('Nggak ada target sesi'))
    const list = c.study.setGoal(snap.sessionId, Number(idx), !!done)
    return list
  })
}
