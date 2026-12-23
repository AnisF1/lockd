import { t } from '../../shared/i18n'
import { BrowserWindow, desktopCapturer, session, type Session, type WebContents } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { extname, join, parse } from 'node:path'
import type { DownloadItem } from '../../shared/ipc'
import { evaluateUrl, isStudyEmbedParent, mediaAllowed, screenShareAllowed, type ResourceType, type UrlVerdict } from '../../shared/urlPolicy'
import { PROFILE } from '../../shared/profile'
import { extractVideoId, isYouTubeHost, YOUTUBE_HOME, type ChannelEntry } from '../../shared/youtube'
import type { AdBlocker } from './adblock'
import { YouTubeGuard, youtubeInjectCss, youtubeInjectJs } from './youtubeGuard'

export const WEB_PARTITION = 'persist:fortress-web'

/** Jenis file yang boleh diunduh (dokumen & media belajar). Executable/arsip tidak pernah. */
export const DOWNLOAD_EXTS = ['.pdf', '.doc', '.docx', '.xls', '.xlsx', '.csv', '.ppt', '.pptx', '.txt', '.rtf', '.odt', '.ods', '.odp', '.md', '.mp3', '.m4a', '.wav', '.ogg', '.mp4', '.webm', '.jpg', '.jpeg', '.png', '.gif', '.webp', '.svg', '.epub']

export function downloadAllowed(filename: string): boolean {
  return DOWNLOAD_EXTS.includes(extname(filename).toLowerCase())
}

/** Nama file aman & unik di folder tujuan. */
export function safeDownloadPath(dir: string, filename: string): string {
  const clean = filename.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/^\.+/, '').slice(0, 150) || 'unduhan'
  const p = parse(clean)
  let out = join(dir, clean)
  for (let i = 1; existsSync(out) && i < 1000; i++) out = join(dir, `${p.name} (${i})${p.ext}`)
  return out
}

export interface BlockEvent {
  url: string
  reason: string
  webContentsId: number
  ts: number
}

// Filter domain browser internal. Semua permintaan (termasuk setiap hop redirect) lewat
// onBeforeRequest. Navigasi di dalam halaman (SPA YouTube) dicek lewat did-navigate-in-page.
export class WebFilter {
  readonly yt: YouTubeGuard
  readonly blocks: BlockEvent[] = []
  readonly downloads: DownloadItem[] = []
  private ses: Session | null = null
  private dlSeq = 0
  /** Folder unduhan (diset oleh index.ts). */
  downloadDir = ''
  /** Adblocker bawaan (diset oleh index.ts sebelum install()). */
  adblock: AdBlocker | null = null
  onDownload: (d: DownloadItem) => void = () => {}

  constructor(
    private readonly allowDomains: () => string[],
    private readonly channels: () => ChannelEntry[],
    private readonly onBlocked: (e: BlockEvent) => void,
    private readonly log: (m: string) => void
  ) {
    // Pemeriksaan channel memakai session web (bukan session UI yang memblokir semua http).
    this.yt = new YouTubeGuard(channels, log, (u, i) => {
      // Tanpa batas waktu, koneksi yang menggantung membuat video tertahan tanpa keterangan.
      const o = { ...i, signal: AbortSignal.timeout(15_000) }
      return this.ses ? this.ses.fetch(u, o) : fetch(u, o)
    })
  }

  install(): Session {
    const ses = session.fromPartition(WEB_PARTITION)
    this.ses = ses
    // UA Chrome biasa (tanpa token "Electron") agar login Google/claude.ai tidak ditolak.
    ses.setUserAgent(chromeUserAgent(ses.getUserAgent()))
    ses.on('will-download', (e, item) => {
      const name = item.getFilename()
      const id = `dl${++this.dlSeq}`
      if (!this.downloadDir || !downloadAllowed(name)) {
        e.preventDefault()
        this.log(`unduhan diblokir: ${name} (${item.getURL().slice(0, 120)})`)
        this.pushDownload({ id, name, path: '', state: 'blocked', received: 0, total: 0, ts: Date.now(), reason: t('Yang boleh di-download cuma dokumen, gambar, dan audio/video belajar') })
        return
      }
      mkdirSync(this.downloadDir, { recursive: true })
      const path = safeDownloadPath(this.downloadDir, name)
      item.setSavePath(path)
      const d: DownloadItem = { id, name: parse(path).base, path, state: 'progressing', received: 0, total: item.getTotalBytes(), ts: Date.now() }
      this.pushDownload(d)
      item.on('updated', (_ev, state) => {
        d.received = item.getReceivedBytes()
        d.total = item.getTotalBytes()
        d.state = state === 'interrupted' ? 'interrupted' : 'progressing'
        this.onDownload({ ...d })
      })
      item.once('done', (_ev, state) => {
        d.state = state
        d.received = item.getReceivedBytes()
        this.log(`unduhan ${state}: ${path}`)
        this.onDownload({ ...d })
      })
    })
    // Izin: fullscreen, salin, kamera & mikrofon untuk semua situs HTTPS yang bisa dibuka;
    // berbagi layar hanya Meet. Selain itu (lokasi, notifikasi, MIDI, USB, …) ditolak.
    ses.setPermissionRequestHandler((wc, perm, cb, details) => {
      if (perm === 'fullscreen' || perm === 'clipboard-sanitized-write') return cb(true)
      const url = details.requestingUrl || wc.getURL()
      if (perm === 'media') {
        const types = (details as { mediaTypes?: string[] }).mediaTypes ?? []
        const ok = mediaAllowed(url, types)
        if (ok) this.log(`izin ${types.join('+') || 'media'} untuk ${new URL(url).hostname}`)
        return cb(ok)
      }
      if (perm === 'display-capture') return cb(screenShareAllowed(url))
      cb(false)
    })
    ses.setPermissionCheckHandler((_wc, perm, origin, details) => {
      if (perm === 'fullscreen' || perm === 'clipboard-sanitized-write') return true
      if (perm === 'media') return mediaAllowed(origin || details.requestingUrl || '', details.mediaType ? [details.mediaType] : [])
      return false
    })
    // Berbagi layar di Meet: Electron tidak punya pemilih bawaan → bagikan layar utama.
    ses.setDisplayMediaRequestHandler((request, callback) => {
      const url = request.frame?.url ?? ''
      if (!screenShareAllowed(url)) return callback({})
      desktopCapturer
        .getSources({ types: ['screen'] })
        .then((sources) => {
          this.log(`berbagi layar untuk ${new URL(url).hostname}: ${sources[0]?.name ?? '-'}`)
          callback(sources[0] ? { video: sources[0] } : {})
        })
        .catch(() => callback({}))
    })

    // Login Google: Electron tidak mengirim merek "Google Chrome" di Sec-CH-UA, sehingga Google bisa menolak
    // login ("browser ini mungkin tidak aman"). Untuk domain Google saja, merek itu ditambahkan.
    ses.webRequest.onBeforeSendHeaders({ urls: ['https://*.google.com/*', 'https://*.gstatic.com/*', 'https://*.googleapis.com/*'] }, (details, callback) => {
      const h = details.requestHeaders
      for (const k of Object.keys(h)) {
        const lk = k.toLowerCase()
        if ((lk === 'sec-ch-ua' || lk === 'sec-ch-ua-full-version-list') && !/Google Chrome/.test(h[k])) h[k] = withChromeBrand(h[k])
      }
      callback({ requestHeaders: h })
    })
    ses.webRequest.onBeforeRequest({ urls: ['<all_urls>'] }, (details, callback) => {
      const type: ResourceType = details.resourceType === 'mainFrame' ? 'mainFrame' : details.resourceType === 'subFrame' ? 'subFrame' : 'other'
      // Halaman induk frame (untuk video tanaman di situs belajar): frame induk, atau referrer bila belum ada.
      let parent: string | null = null
      if (type === 'subFrame') {
        try {
          // details.frame bisa frame peminta (induk) atau frame baru itu sendiri, tergantung tahap navigasi:
          // pakai kandidat pertama yang merupakan situs belajar (frame, induknya, atau referrer).
          const f = details.frame
          parent = [f?.url, f?.parent?.url, details.referrer].find((u) => isStudyEmbedParent(u)) ?? null
        } catch {
          parent = details.referrer || null
        }
      }
      const v = evaluateUrl(details.url, type, this.allowDomains(), parent)
      // Jalur cepat (hampir semua permintaan): langsung diizinkan → cek adblock tanpa Promise.
      if (v.action === 'allow') {
        if (!this.adblock || type === 'mainFrame') return callback({})
        return callback(this.adblock.check({ url: details.url, resourceType: details.resourceType }).action === 'block' ? { cancel: true } : {})
      }
      this.resolve(v, details.url, type)
        .then((final) => {
          if (final.action === 'allow') {
            // Lolos filter belajar → periksa iklan/pelacak (sub-resource saja; pencarian Set, tanpa mesin filter).
            if (!this.adblock || type === 'mainFrame') return callback({})
            return callback(this.adblock.check({ url: details.url, resourceType: details.resourceType }).action === 'block' ? { cancel: true } : {})
          }
          if (final.action === 'redirect') return callback({ redirectURL: final.to })
          const reason = final.action === 'block' ? final.reason : t('Diblokir')
          // Hanya navigasi utama yang menampilkan layar "diblokir"; frame (iklan, widget) diblokir diam-diam.
          if (type === 'mainFrame') this.blocked(details.url, reason, details.webContentsId ?? -1)
          else if (type === 'subFrame') this.log(`frame diblokir: ${details.url} — ${reason}`)
          callback({ cancel: true })
        })
        .catch(() => callback({ cancel: true }))
    })
    this.log('filter web terpasang')
    return ses
  }

  private pushDownload(d: DownloadItem): void {
    this.downloads.push(d)
    if (this.downloads.length > 50) this.downloads.shift()
    this.onDownload({ ...d })
  }

  private async resolve(v: UrlVerdict, url: string, type: ResourceType): Promise<UrlVerdict> {
    if (v.action === 'check-video') {
      const r = await this.yt.checkVideo(v.videoId)
      return r.allowed ? { action: 'allow' } : { action: 'block', reason: r.reason }
    }
    if (v.action === 'check-channel') {
      const r = this.yt.checkChannelRef(v.ref)
      return r.allowed ? { action: 'allow' } : { action: 'block', reason: r.reason }
    }
    void url
    void type
    return v
  }

  private blocked(url: string, reason: string, webContentsId: number): void {
    const e = { url, reason, webContentsId, ts: Date.now() }
    this.blocks.push(e)
    if (this.blocks.length > 200) this.blocks.shift()
    this.log(`BLOKIR ${url} — ${reason}`)
    this.onBlocked(e)
  }

  /** Pasang penjaga pada webContents milik <webview>. */
  attach(wc: WebContents): void {
    // Popup sungguhan (window.open dengan ukuran, mis. "Masuk dengan Google"): dibuka sebagai jendela popup
    // kecil yang tetap terhubung ke halaman pembukanya (window.opener / postMessage), memakai session & filter yang sama.
    // Link "buka di tab baru" biasa → tab baru di jendela browser Lockd yang sama.
    wc.setWindowOpenHandler(({ url, disposition }) => {
      const blank = url === '' || url === 'about:blank'
      const v = blank ? ({ action: 'allow' } as const) : evaluateUrl(url, 'mainFrame', this.allowDomains())
      if (disposition === 'new-window' && v.action !== 'block') {
        this.log(`popup dibuka: ${url || 'about:blank'} (dari ${hostOf(wc.getURL())})`)
        return { action: 'allow', outlivesOpener: false, overrideBrowserWindowOptions: this.popupOptions(wc) }
      }
      if (blank) return { action: 'deny' }
      if (v.action === 'block') this.blocked(url, v.reason, wc.id)
      else if (wc.hostWebContents && !wc.hostWebContents.isDestroyed()) wc.hostWebContents.send('browser:new-tab', v.action === 'redirect' ? v.to : url)
      else void wc.loadURL(url)
      return { action: 'deny' }
    })
    wc.on('did-create-window', (win) => this.attachPopup(win))
    if (__DEV_BUILD__) wc.on('did-finish-load', () => this.adblock && this.log(`adblock: total ${this.adblock.blocked} permintaan iklan/pelacak diblokir (${hostOf(wc.getURL())})`))
    wc.on('will-redirect', (e, url, _inPlace, isMainFrame) => {
      if (!isMainFrame) return
      const v = evaluateUrl(url, 'mainFrame', this.allowDomains())
      if (v.action === 'block') {
        e.preventDefault()
        this.blocked(url, v.reason, wc.id)
      }
    })
    const onNav = (url: string) => void this.checkInPage(wc, url)
    wc.on('did-navigate-in-page', (_e, url, isMainFrame) => {
      if (isMainFrame) onNav(url)
    })
    wc.on('did-navigate', (_e, url) => {
      if (/^https:\/\/mail\.google\.com\//i.test(url)) onNav(url)
    })
    wc.on('dom-ready', () => {
      const url = wc.getURL()
      if (!url.startsWith('http')) return
      if (isYouTubeHost(new URL(url).hostname)) {
        void wc.insertCSS(youtubeInjectCss())
        void wc.executeJavaScript(youtubeInjectJs(this.channels())).then(() => this.checkInPage(wc, url))
      }
    })
    wc.on('before-input-event', (e, input) => {
      // Tidak ada DevTools / zoom aneh di dalam webview (kecuali build dev).
      if (!__DEV_BUILD__ && input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) e.preventDefault()
    })
  }

  private popupOptions(opener: WebContents): Electron.BrowserWindowConstructorOptions {
    const hostWin = opener.hostWebContents && !opener.hostWebContents.isDestroyed() ? BrowserWindow.fromWebContents(opener.hostWebContents) : BrowserWindow.fromWebContents(opener)
    return {
      width: 520,
      height: 680,
      minWidth: 360,
      minHeight: 420,
      parent: hostWin ?? undefined,
      autoHideMenuBar: true,
      backgroundColor: '#ffffff',
      title: t('Login {name}', { name: PROFILE.app.name }),
      webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, devTools: __DEV_BUILD__ }
    }
  }

  /** Jendela popup (login Google dll.): penjaga yang sama dengan tab, tanpa menu, tutup otomatis bila diblokir. */
  private attachPopup(win: BrowserWindow): void {
    const wc = win.webContents
    win.setMenu(null)
    if (wc.session !== this.ses) {
      // Seharusnya tidak terjadi (popup mewarisi session pembuka). Bila terjadi, tutup demi aman.
      this.log('popup memakai session lain — ditutup')
      win.destroy()
      return
    }
    // Popup di dalam popup → tab baru di jendela browser (bila ada) atau ditolak.
    wc.setWindowOpenHandler(({ url, disposition }) => {
      if (disposition === 'new-window' && (url === '' || url === 'about:blank' || evaluateUrl(url, 'mainFrame', this.allowDomains()).action !== 'block')) {
        return { action: 'allow', outlivesOpener: false, overrideBrowserWindowOptions: this.popupOptions(wc) }
      }
      return { action: 'deny' }
    })
    wc.on('did-create-window', (child) => this.attachPopup(child))
    wc.on('will-redirect', (e, url, _inPlace, isMainFrame) => {
      if (!isMainFrame) return
      const v = evaluateUrl(url, 'mainFrame', this.allowDomains())
      if (v.action === 'block') {
        e.preventDefault()
        this.blocked(url, v.reason, wc.id)
      }
    })
    // Navigasi utama yang diblokir filter: popup tidak menampilkan layar blokir, jadi ditutup saja.
    wc.on('did-fail-load', (_e, _code, _desc, url, isMainFrame) => {
      if (isMainFrame && evaluateUrl(url, 'mainFrame', this.allowDomains()).action === 'block' && !win.isDestroyed()) {
        this.log(`popup ditutup (halaman diblokir): ${url.slice(0, 120)}`)
        win.close()
      }
    })
    wc.on('before-input-event', (e, input) => {
      if (!__DEV_BUILD__ && input.type === 'keyDown' && (input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i'))) e.preventDefault()
    })
  }

  /** Navigasi SPA YouTube: periksa ulang, tahan video sampai lolos verifikasi. */
  private async checkInPage(wc: WebContents, url: string): Promise<void> {
    if (wc.isDestroyed()) return
    let host = ''
    try {
      host = new URL(url).hostname
    } catch {
      return
    }
    const v = evaluateUrl(url, 'mainFrame', this.allowDomains())
    if (v.action === 'block') {
      this.blocked(url, v.reason, wc.id)
      this.leave(wc)
      return
    }
    if (v.action === 'redirect') {
      void wc.loadURL(v.to)
      return
    }
    // Gmail: panel Chat/Spaces (navigasi lewat #hash) diarahkan kembali ke kotak masuk. Meet boleh.
    if (host === 'mail.google.com' && /#(chat|spaces|rooms)\b/i.test(url)) {
      this.blocked(url, t('Google Chat di Gmail diblokir'), wc.id)
      void wc.loadURL(url.replace(/#.*$/, '#inbox'))
      return
    }
    if (!isYouTubeHost(host)) return
    const id = extractVideoId(url)
    if (v.action === 'check-video' && id) {
      await wc.executeJavaScript('window.__fortressYT && (window.__fortressYT.hold = true)').catch(() => {})
      const r = await this.yt.checkVideo(id)
      if (wc.isDestroyed()) return
      if (r.allowed) await wc.executeJavaScript('window.__fortressYT && (window.__fortressYT.hold = false)').catch(() => {})
      else {
        this.blocked(url, r.reason, wc.id)
        this.leave(wc)
      }
      return
    }
    if (v.action === 'check-channel') {
      const r = this.yt.checkChannelRef(v.ref)
      if (!r.allowed) {
        this.blocked(url, r.reason, wc.id)
        this.leave(wc)
      }
      return
    }
    await wc.executeJavaScript('window.__fortressYT && (window.__fortressYT.hold = false)').catch(() => {})
  }

  private leave(wc: WebContents): void {
    if (wc.navigationHistory.canGoBack()) wc.navigationHistory.goBack()
    else void wc.loadURL(YOUTUBE_HOME)
  }

  async clearData(): Promise<void> {
    await this.ses?.clearCache()
  }
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return '?'
  }
}

/** '"Chromium";v="146", "Not-A.Brand";v="24"' → tambah '"Google Chrome";v="146"' dengan versi yang sama. */
export function withChromeBrand(header: string): string {
  const m = /"Chromium";v="([^"]+)"/.exec(header)
  return m ? `${header}, "Google Chrome";v="${m[1]}"` : header
}

/** User-Agent Electron → Chrome biasa: buang token nama app (apa pun namanya) dan "Electron/x". */
export function chromeUserAgent(ua: string): string {
  return ua.replace(/(\(KHTML, like Gecko\)).*?(\sChrome\/)/, '$1$2').replace(/\sElectron\/\S+/, '')
}
