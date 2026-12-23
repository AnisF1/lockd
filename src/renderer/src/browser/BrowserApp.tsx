import { t as T } from '../../../shared/i18n'
import { ArrowLeft, ArrowRight, Download, FolderOpen, Globe, Home, Loader2, Minus, Plus, RotateCw, Search, ShieldBan, ShieldCheck, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { PROFILE, rapat, TOPIK } from '../../../shared/profile'
import type { DownloadItem } from '../../../shared/ipc'
import { Badge, Button, cx } from '../components/ui'
import { call, useEvent } from '../lib/api'
import { bytes } from '../lib/format'

// Jendela browser Lockd: banyak tab, bisa ditata berdampingan dengan app lain.
// Semua halaman memakai partition web yang difilter di main (allowlist, YouTube, Google terbatas).

interface QuickLink {
  name: string
  url: string
  desc: string
}
interface Tab {
  id: number
  /** URL awal webview (tetap selama tab hidup, supaya React tidak memuat ulang halaman). */
  start: string | null
  url: string | null
  title: string
  loading: boolean
  blocked: { url: string; reason: string } | null
  /** Proses halaman tab ini berhenti (crash/kehabisan memori): tampilkan tombol muat ulang, bukan layar kosong. */
  crashed?: boolean
  /** Alasan dari Chromium: 'oom' = kehabisan memori, 'crashed', 'killed', dll. */
  crashReason?: string
  /** Zoom halaman (1 = 100%). */
  zoom?: number
  /** Naik bila webview tab dibuat ulang (halaman macet / prosesnya hilang). */
  gen?: number
}
type WebviewEl = HTMLElement & {
  loadURL(u: string): Promise<void>
  goBack(): void
  goForward(): void
  reload(): void
  stop(): void
  canGoBack(): boolean
  canGoForward(): boolean
  getURL(): string
  getWebContentsId(): number
  executeJavaScript(code: string): Promise<unknown>
  focus(): void
  setZoomFactor(f: number): void
}

let nextId = 1
const PARTITION = 'persist:fortress-web'
const blank = (): Tab => ({
  id: nextId++,
  start: null,
  url: null,
  title: T('Tab baru'),
  loading: false,
  blocked: null
})

export function normalizeInput(input: string, googleAllowed: boolean): string {
  const t = input.trim()
  if (/^https?:\/\//i.test(t)) return t
  if (/^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(t)) return 'https://' + t
  return googleAllowed ? `https://www.google.com/search?q=${encodeURIComponent(t)}&safe=active` : `https://www.youtube.com/results?search_query=${encodeURIComponent(t)}`
}

// Zoom seperti Chrome: tingkat yang sama, diingat per situs (juga setelah app ditutup).
export const ZOOM_STEPS = [0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3]
const ZOOM_KEY = 'fortress.browser.zoom'
function savedZooms(): Record<string, number> {
  try {
    const z = JSON.parse(localStorage.getItem(ZOOM_KEY) ?? '{}') as unknown
    return z && typeof z === 'object' ? (z as Record<string, number>) : {}
  } catch {
    return {}
  }
}
function zoomFor(host: string): number {
  const f = savedZooms()[host]
  return typeof f === 'number' && f >= ZOOM_STEPS[0] && f <= ZOOM_STEPS[ZOOM_STEPS.length - 1] ? f : 1
}
function rememberZoom(host: string, f: number): void {
  if (!host) return
  const z = savedZooms()
  if (Math.abs(f - 1) < 0.001) delete z[host]
  else z[host] = f
  localStorage.setItem(ZOOM_KEY, JSON.stringify(z))
}
/** Tingkat zoom berikutnya (dir +1 / -1) dari tingkat sekarang. */
export function nextZoom(f: number, dir: 1 | -1): number {
  if (dir > 0) return ZOOM_STEPS.find((z) => z > f + 0.001) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]
  return [...ZOOM_STEPS].reverse().find((z) => z < f - 0.001) ?? ZOOM_STEPS[0]
}

function hostOf(url: string | null): string {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, '') : ''
  } catch {
    return ''
  }
}

export function BrowserApp() {
  const params = new URLSearchParams(location.search)
  const initial = params.get('url')
  // 'urls' = beberapa tab sekaligus (dipakai layar "Masuk akun").
  const initialMany = (() => {
    try {
      const raw = params.get('urls')
      const arr = raw ? (JSON.parse(raw) as unknown) : null
      return Array.isArray(arr) ? arr.filter((u): u is string => typeof u === 'string' && !!u) : []
    } catch {
      return []
    }
  })()
  const [links, setLinks] = useState<QuickLink[]>([])
  const [domains, setDomains] = useState<string[]>([])
  const [tabs, setTabs] = useState<Tab[]>(() => {
    if (initialMany.length)
      return initialMany.map((u) => ({
        ...blank(),
        start: u,
        url: u,
        title: hostOf(u)
      }))
    const t = blank()
    if (initial)
      Object.assign(t, {
        start: initial,
        url: initial,
        title: hostOf(initial)
      })
    return [t]
  })
  const [current, setCurrent] = useState(tabs[0].id)
  const [address, setAddress] = useState(initialMany[0] ?? initial ?? '')
  const [downloads, setDownloads] = useState<DownloadItem[]>([])
  const [showDl, setShowDl] = useState(false)
  const views = useRef(new Map<number, WebviewEl>())
  const addressRef = useRef<HTMLInputElement>(null)
  const crashAt = useRef(new Map<number, number>())
  const currentRef = useRef(current)
  currentRef.current = current
  const googleAllowed = domains.includes('google.com')

  useEffect(() => {
    call<{ quickLinks: QuickLink[]; allowDomains: string[] }>('web:info').then((r) => {
      setLinks(r.quickLinks)
      setDomains(r.allowDomains)
    })
    call<DownloadItem[]>('downloads:list').then(setDownloads)
  }, [])

  const tab = tabs.find((t) => t.id === current) ?? tabs[0]
  const patch = useCallback((id: number, p: Partial<Tab>) => setTabs((ts) => ts.map((t) => (t.id === id ? { ...t, ...p } : t))), [])

  useEffect(() => {
    document.title = `${tab.title || T('Tab baru')} · Browser`
  }, [tab.title])

  // Jeda semua media saat istirahat dimulai / sesi berakhir.
  useEvent('session:phase', () => {
    for (const v of views.current.values()) v.executeJavaScript('document.querySelectorAll("video,audio").forEach(m=>m.pause())').catch(() => {})
  })
  useEvent<{ url: string; reason: string; webContentsId: number }>('web:blocked', (e) => {
    for (const [id, v] of views.current) {
      try {
        if (v.getWebContentsId() === e.webContentsId)
          patch(id, {
            blocked: { url: e.url, reason: e.reason },
            loading: false
          })
      } catch {}
    }
  })
  useEvent<DownloadItem>('web:download', (d) => {
    setDownloads((ds) => [d, ...ds.filter((x) => x.id !== d.id)].slice(0, 30))
    if (d.state === 'progressing' || d.state === 'blocked') setShowDl(true)
  })

  const newTab = useCallback((url: string | null = null) => {
    const t = blank()
    if (url) Object.assign(t, { start: url, url, title: hostOf(url) })
    setTabs((ts) => [...ts, t])
    setCurrent(t.id)
    setAddress(url ?? '')
    if (!url) setTimeout(() => addressRef.current?.focus(), 30)
  }, [])

  const closeTab = useCallback((id: number) => {
    views.current.delete(id)
    setTabs((ts) => {
      const idx = ts.findIndex((t) => t.id === id)
      const rest = ts.filter((t) => t.id !== id)
      if (!rest.length) rest.push(blank())
      if (id === currentRef.current) setCurrent(rest[Math.max(0, Math.min(idx, rest.length - 1))].id)
      return rest
    })
  }, [])

  useEvent<string>('browser:new-tab', (url) => newTab(url))

  const tabsRef = useRef(tabs)
  tabsRef.current = tabs
  // Halaman macet atau prosesnya hilang → tombol kembali/muat ulang/alamat tidak berbuat apa-apa.
  // Setiap aksi navigasi diawasi: kalau gagal dipanggil atau halaman tidak mulai memuat dalam 4 dtk,
  // webview tab dibuat ulang (proses baru) langsung ke tujuan.
  const started = useRef(new Map<number, number>())
  const rebuild = useCallback(
    (id: number, url: string, why: string) => {
      void call('browser:log', `tab dibuat ulang (${why}): ${url.slice(0, 160)}`).catch(() => {})
      views.current.delete(id)
      setTabs((ts) =>
        ts.map((t) =>
          t.id === id
            ? {
                ...t,
                start: url,
                url,
                blocked: null,
                crashed: false,
                loading: true,
                gen: (t.gen ?? 0) + 1
              }
            : t
        )
      )
      if (id === currentRef.current) setAddress(url)
    },
    [] // eslint-disable-line react-hooks/exhaustive-deps
  )
  const act = useCallback(
    (id: number, kind: 'url' | 'back' | 'forward' | 'reload', target: string) => {
      const v = views.current.get(id)
      const t0 = Date.now()
      try {
        if (!v) throw new Error('webview belum ada')
        if (kind === 'url') v.loadURL(target).catch(() => {})
        else if (kind === 'back') v.goBack()
        else if (kind === 'forward') v.goForward()
        else v.reload()
      } catch (e) {
        rebuild(id, target, `aksi ${kind} gagal: ${(e as Error).message.slice(0, 80)}`)
        return
      }
      // Setelah 4 dtk: navigasi harus sudah mulai DAN proses halaman harus menjawab (tab bisa tertinggal
      // tanpa proses setelah halaman macet; semua tombol lalu tidak berbuat apa-apa).
      setTimeout(async () => {
        if (views.current.get(id) !== v || !tabsRef.current.some((t) => t.id === id && t.start)) return
        const alive = await Promise.race([v.executeJavaScript('1').then(() => true, () => false), new Promise<boolean>((r) => setTimeout(() => r(false), 3000))])
        if (views.current.get(id) !== v) return
        if (!alive) rebuild(id, target, `proses halaman tidak menjawab setelah ${kind}`)
        else if ((started.current.get(id) ?? 0) < t0) rebuild(id, target, `halaman tidak merespons ${kind}`)
      }, 4000)
    },
    [rebuild]
  )

  /** Aksi toolbar pada tab aktif; tujuan cadangan = alamat tab sekarang. */
  const navAct = (kind: 'back' | 'forward' | 'reload') => {
    const id = currentRef.current
    const t = tabsRef.current.find((x) => x.id === id)
    if (t?.start) act(id, kind, t.url ?? t.start)
  }
  const stopOrRebuild = () => {
    const id = currentRef.current
    try {
      views.current.get(id)?.stop()
    } catch {
      const t = tabsRef.current.find((x) => x.id === id)
      if (t?.start) rebuild(id, t.url ?? t.start, 'stop gagal')
    }
  }

  const navigate = (raw: string, id = current) => {
    const url = normalizeInput(raw, googleAllowed)
    const t = tabs.find((x) => x.id === id)
    if (!t) return
    patch(id, { blocked: null })
    if (t.start === null) patch(id, { start: url, url, title: hostOf(url), loading: true })
    else act(id, 'url', url)
    setAddress(url)
  }

  // Dibaca main saat Lockd memulihkan diri (tab dibuka lagi setelah dimulai ulang).
  ;(window as unknown as { __fortressTabs?: () => string[] }).__fortressTabs = () => tabsRef.current.map((t) => t.url ?? t.start ?? '').filter((u) => /^https?:/.test(u))
  const cycle = (dir: number) => {
    const ts = tabsRef.current
    const i = ts.findIndex((t) => t.id === currentRef.current)
    setCurrent(ts[(i + dir + ts.length) % ts.length].id)
  }

  // Pindah tab → fokus keyboard ikut pindah ke halaman tab itu. Tanpa ini ketikan, panah, dan
  // spasi masih masuk ke tab sebelumnya yang sudah tersembunyi, jadi tab baru terasa "tidak merespons".
  // Bila pindah tab dipicu dari dalam halaman (Ctrl+Tab, Ctrl+1…), fokus masih dipegang halaman lama:
  // lepaskan dulu ke jendela browser, baru pindahkan ke halaman tab baru pada frame berikutnya.
  useEffect(() => {
    const t = tabsRef.current.find((x) => x.id === current)
    let id2 = 0
    const id = requestAnimationFrame(() => {
      const active = document.activeElement
      if (active instanceof HTMLElement && active.tagName === 'WEBVIEW') {
        active.blur()
        window.focus()
      }
      id2 = requestAnimationFrame(() => {
        const v = views.current.get(current)
        if (t?.start && v) v.focus()
      })
    })
    return () => {
      cancelAnimationFrame(id)
      cancelAnimationFrame(id2)
    }
  }, [current])
  /** Pasang zoom di tab (null = kembali ke tingkat yang diingat untuk situsnya). */
  const setZoom = useCallback(
    (id: number, f: number | null) => {
      const v = views.current.get(id)
      const t = tabsRef.current.find((x) => x.id === id)
      if (!v || !t) return
      const host = hostOf(t.url)
      const z = f ?? zoomFor(host)
      try {
        v.setZoomFactor(z)
      } catch {
        return // halaman belum siap; dipasang lagi saat dom-ready
      }
      if (f !== null) rememberZoom(host, z)
      patch(id, { zoom: z })
    },
    [patch]
  )
  const zoomBy = useCallback(
    (dir: 1 | -1 | 0) => {
      const id = currentRef.current
      const t = tabsRef.current.find((x) => x.id === id)
      if (!t?.start) return
      setZoom(id, dir === 0 ? 1 : nextZoom(t.zoom ?? 1, dir))
    },
    [setZoom]
  )

  // Pintasan keyboard: dari jendela ini sendiri, atau diteruskan main dari dalam halaman web.
  const shortcut = useCallback(
    (k: { key: string; control: boolean; shift: boolean; alt: boolean }) => {
      const key = k.key.toLowerCase()
      const v = views.current.get(currentRef.current)
      if (k.control && (key === '=' || key === '+')) zoomBy(1)
      else if (k.control && (key === '-' || key === '_')) zoomBy(-1)
      else if (k.control && key === '0') zoomBy(0)
      else if (k.control && key === 't') newTab()
      else if (k.control && key === 'w') closeTab(currentRef.current)
      else if (k.control && key === 'n') void call('browser:open')
      else if (k.control && key === 'l') addressRef.current?.select()
      else if ((k.control && key === 'r') || key === 'f5') v && navAct('reload')
      else if (k.control && (key === 'tab' || key === 'pagedown' || key === 'pageup')) cycle(k.shift || key === 'pageup' ? -1 : 1)
      else if (k.control && /^[1-9]$/.test(key)) {
        const ts = tabsRef.current
        const n = Number(key)
        const t = n === 9 ? ts[ts.length - 1] : ts[n - 1]
        if (t) setCurrent(t.id)
      } else if (k.alt && key === 'arrowleft') v && navAct('back')
      else if (k.alt && key === 'arrowright') v && navAct('forward')
      else return false
      return true
    },
    [newTab, closeTab, zoomBy] // eslint-disable-line react-hooks/exhaustive-deps
  )
  useEvent<{ key: string; control: boolean; shift: boolean; alt: boolean }>('browser:key', (k) => shortcut(k))
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (
        shortcut({
          key: e.key,
          control: e.ctrlKey,
          shift: e.shiftKey,
          alt: e.altKey
        })
      )
        e.preventDefault()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [shortcut])

  const attach = (id: number, el: WebviewEl | null) => {
    if (!el || views.current.get(id) === el) return
    views.current.set(id, el)
    el.addEventListener('page-title-updated', (e: Event) => patch(id, { title: (e as unknown as { title: string }).title }))
    const onNav = (e: Event) => {
      const url = (e as unknown as { url: string; isMainFrame?: boolean }).url
      if ((e as unknown as { isMainFrame?: boolean }).isMainFrame === false) return
      const before = hostOf(tabsRef.current.find((t) => t.id === id)?.url ?? null)
      patch(id, { url })
      if (id === currentRef.current) setAddress(url)
      // Situs lain → pakai zoom yang diingat untuk situs itu (seperti Chrome).
      if (hostOf(url) !== before) {
        const z = zoomFor(hostOf(url))
        try {
          el.setZoomFactor(z)
          patch(id, { zoom: z })
        } catch {}
      }
    }
    el.addEventListener('dom-ready', () => {
      const z = zoomFor(hostOf(el.getURL()))
      try {
        el.setZoomFactor(z)
        patch(id, { zoom: z })
      } catch {}
    })
    el.addEventListener('did-navigate', onNav)
    el.addEventListener('did-navigate-in-page', onNav)
    el.addEventListener('did-start-loading', () => {
      started.current.set(id, Date.now())
      patch(id, { loading: true })
    })
    el.addEventListener('did-stop-loading', () => patch(id, { loading: false }))
    el.addEventListener('did-start-navigation', (e: Event) => {
      const d = e as unknown as {
        isMainFrame: boolean
        isSameDocument: boolean
      }
      if (d.isMainFrame) started.current.set(id, Date.now())
      if (d.isMainFrame && !d.isSameDocument) patch(id, { blocked: null, crashed: false })
    })
    el.addEventListener('render-process-gone', (e: Event) => {
      const reason = (e as unknown as { details?: { reason?: string } }).details?.reason ?? 'crashed'
      if (reason === 'clean-exit') return
      // Crash pertama: muat ulang sendiri (seperti Chrome memulihkan tab). Crash lagi dalam 60 dtk: tampilkan layar.
      const last = crashAt.current.get(id) ?? 0
      crashAt.current.set(id, Date.now())
      if (Date.now() - last > 60_000) {
        // Buat ulang webview (proses baru): reload() pada tab yang prosesnya hilang kadang tidak berbuat apa-apa.
        const t = tabsRef.current.find((x) => x.id === id)
        const url = t?.url ?? t?.start
        if (url) setTimeout(() => views.current.get(id) === el && rebuild(id, url, `tab crash (${reason})`), 300)
        else patch(id, { crashed: true, crashReason: reason, loading: false })
        return
      }
      patch(id, { crashed: true, crashReason: reason, loading: false })
    })
  }

  useEffect(() => {
    setAddress(tab.url ?? '')
  }, [current]) // eslint-disable-line react-hooks/exhaustive-deps

  const activeDl = downloads.filter((d) => d.state === 'progressing').length

  return (
    <div className="flex h-screen flex-col bg-bg text-fg">
      {/* Bilah judul: tab + ruang untuk tombol jendela bawaan Windows (snap layout di tombol maximize). */}
      <div className="drag flex h-10 shrink-0 items-end gap-1 bg-surface pr-[150px] pl-2" role="tablist" aria-label={T('Tab browser')}>
        <div className="flex min-w-0 flex-1 items-end gap-1 overflow-hidden">
          {tabs.map((t) => (
            <div
              key={t.id}
              onMouseDown={(e) => e.button === 1 && (e.preventDefault(), closeTab(t.id))}
              className={cx(
                'no-drag group flex h-8 max-w-56 min-w-0 flex-1 basis-56 items-center gap-2 rounded-t-xl px-3 text-xs',
                t.id === current ? 'bg-bg text-fg' : 'text-muted hover:bg-surface-2'
              )}
            >
              <button
                role="tab"
                aria-selected={t.id === current}
                className="flex min-w-0 flex-1 items-center gap-2"
                onClick={() => (t.id === current ? views.current.get(t.id)?.focus() : setCurrent(t.id))}
                title={t.title}
              >
                {t.loading ? <Loader2 className="size-3.5 shrink-0 animate-spin" /> : t.blocked ? <ShieldBan className="size-3.5 shrink-0 text-danger" /> : <Globe className="size-3.5 shrink-0" />}
                <span className="truncate">{t.title || hostOf(t.url) || T('Tab baru')}</span>
              </button>
              <button aria-label={T('Tutup tab')} className="rounded p-0.5 opacity-50 hover:bg-surface-2 hover:opacity-100" onClick={() => closeTab(t.id)}>
                <X className="size-3" />
              </button>
            </div>
          ))}
          <button
            aria-label={T('Tab baru (Ctrl+T)')}
            title={T('Tab baru (Ctrl+T)')}
            onClick={() => newTab()}
            className="no-drag mb-1 flex size-7 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg"
          >
            <Plus className="size-4" />
          </button>
        </div>
      </div>

      <div className="relative flex items-center gap-1 border-b border-line bg-bg px-2 py-1.5">
        <Button size="sm" variant="ghost" aria-label={T('Kembali (Alt+←)')} onClick={() => navAct('back')} disabled={!tab.start}>
          <ArrowLeft className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" aria-label={T('Maju (Alt+→)')} onClick={() => navAct('forward')} disabled={!tab.start}>
          <ArrowRight className="size-4" />
        </Button>
        <Button size="sm" variant="ghost" aria-label={T('Muat ulang (Ctrl+R)')} onClick={() => (tab.loading ? stopOrRebuild() : navAct('reload'))} disabled={!tab.start}>
          {tab.loading ? <X className="size-4" /> : <RotateCw className="size-4" />}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label={T('Halaman awal')}
          onClick={() => {
            views.current.delete(current)
            patch(current, {
              start: null,
              url: null,
              title: T('Tab baru'),
              blocked: null,
              loading: false
            })
            setAddress('')
          }}
        >
          <Home className="size-4" />
        </Button>
        <form
          className="relative flex-1"
          onSubmit={(e) => {
            e.preventDefault()
            if (address.trim()) navigate(address)
          }}
        >
          <ShieldCheck className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ok" />
          <input
            ref={addressRef}
            className="h-9 w-full rounded-full border border-line bg-surface-2 pr-4 pl-9 text-sm text-fg outline-none placeholder:text-muted focus:border-accent focus:ring-2 focus:ring-accent/30"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            onFocus={(e) => e.target.select()}
            placeholder={googleAllowed ? T('Cari di Google (hasil web) atau ketik alamat situs…') : rapat(T('Ketik alamat situs atau cari video {topic}…', { topic: TOPIK }))}
            aria-label={T('Alamat')}
            data-testid="web-address"
            spellCheck={false}
          />
        </form>
        <div className="flex shrink-0 items-center rounded-full border border-line" role="group" aria-label={T('Zoom halaman')}>
          <button
            className="flex size-8 items-center justify-center rounded-l-full text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40"
            aria-label={T('Perkecil (Ctrl −)')}
            title={T('Perkecil (Ctrl −)')}
            disabled={!tab.start || (tab.zoom ?? 1) <= ZOOM_STEPS[0]}
            onClick={() => zoomBy(-1)}
          >
            <Minus className="size-3.5" />
          </button>
          <button
            className={cx('h-8 min-w-13 px-1 text-xs font-medium tabular hover:bg-surface-2 disabled:opacity-40', (tab.zoom ?? 1) !== 1 ? 'text-accent-text' : 'text-muted')}
            title={T('Kembali ke 100% (Ctrl 0)')}
            aria-label={T('Zoom {zoom}%, klik untuk kembali ke 100%', { zoom: Math.round((tab.zoom ?? 1) * 100) })}
            disabled={!tab.start}
            onClick={() => zoomBy(0)}
            data-testid="zoom-level"
          >
            {Math.round((tab.zoom ?? 1) * 100)}%
          </button>
          <button
            className="flex size-8 items-center justify-center rounded-r-full text-muted hover:bg-surface-2 hover:text-fg disabled:opacity-40"
            aria-label={T('Perbesar (Ctrl +)')}
            title={T('Perbesar (Ctrl +)')}
            disabled={!tab.start || (tab.zoom ?? 1) >= ZOOM_STEPS[ZOOM_STEPS.length - 1]}
            onClick={() => zoomBy(1)}
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        <Button size="sm" variant="ghost" aria-label={T('Unduhan')} onClick={() => setShowDl((s) => !s)} className="relative">
          <Download className="size-4" />
          {activeDl > 0 && <span className="absolute top-1 right-1 size-2 rounded-full bg-accent" />}
        </Button>
        {showDl && <DownloadsPanel items={downloads} onClose={() => setShowDl(false)} />}
      </div>

      <div className="relative min-h-0 flex-1">
        {tabs.map((t) => (
          <div key={t.id} className={cx('absolute inset-0', t.id !== current && 'invisible')}>
            {t.start === null ? (
              <StartPage links={links} domains={domains} googleAllowed={googleAllowed} onGo={(u) => navigate(u, t.id)} />
            ) : (
              <webview
                key={t.gen ?? 0}
                ref={(el: HTMLElement | null) => attach(t.id, el as WebviewEl | null)}
                src={t.start}
                partition={PARTITION}
                allowpopups={'true' as unknown as boolean}
                className="h-full w-full"
                data-testid="webview"
              />
            )}
            {t.crashed && !t.blocked && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg/95 p-8 text-center" role="alert">
                <p className="text-xl font-semibold">{T('Halaman berhenti bekerja')}</p>
                <p className="max-w-lg text-sm text-muted">{T('{crashReason} dan sudah dimuat ulang sekali, tapi berhenti lagi. Tab lain tidak terpengaruh. Kalau terus terjadi, tutup tab yang tidak dipakai.', { crashReason: t.crashReason === 'oom' ? T('Halaman ini kehabisan memori') : T('Halaman ini mengalami error') })}</p>
                <Button className="mt-4" onClick={() => (patch(t.id, { crashed: false }), views.current.get(t.id)?.reload())}>
                  <RotateCw className="size-4" />{' '}{T('Muat ulang halaman')}</Button>
              </div>
            )}
            {t.blocked && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-bg/95 p-8 text-center" role="alert">
                <div className="rounded-2xl bg-danger-soft p-4 text-danger">
                  <ShieldBan className="size-8" />
                </div>
                <p className="text-xl font-semibold">{T('Halaman diblokir')}</p>
                <p className="max-w-lg text-sm text-muted">{t.blocked.reason}</p>
                <p className="max-w-lg truncate font-mono text-xs text-muted">{t.blocked.url}</p>
                <Button className="mt-4" onClick={() => patch(t.id, { blocked: null })}>{T('Kembali ke halaman sebelumnya')}</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

function DownloadsPanel({ items, onClose }: { items: DownloadItem[]; onClose: () => void }) {
  return (
    <div className="animate-in absolute top-12 right-2 z-30 w-96 rounded-2xl border border-line bg-surface p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold">{T('Unduhan')}</p>
        <div className="flex gap-1">
          <Button size="sm" variant="ghost" onClick={() => call('downloads:folder')}>
            <FolderOpen className="size-3.5" />{' '}{T('Folder')}</Button>
          <Button size="sm" variant="ghost" aria-label={T('Tutup')} onClick={onClose}>
            <X className="size-3.5" />
          </Button>
        </div>
      </div>
      {items.length === 0 ? (
        <p className="py-6 text-center text-xs text-muted">{T('Belum ada unduhan. Hanya dokumen, gambar, dan audio/video belajar yang bisa diunduh.')}</p>
      ) : (
        <ul className="flex max-h-80 flex-col gap-1 overflow-auto">
          {items.map((d) => (
            <li key={d.id}>
              <button
                disabled={d.state !== 'completed'}
                onClick={() => call('downloads:open', d.path).catch((e: Error) => alert(e.message))}
                className="flex w-full flex-col gap-1 rounded-xl px-3 py-2 text-left hover:bg-surface-2 disabled:cursor-default"
              >
                <span className="truncate text-sm">{d.name}</span>
                <span className={cx('text-xs', d.state === 'blocked' || d.state === 'interrupted' ? 'text-danger' : 'text-muted')}>
                  {d.state === 'progressing'
                    ? d.total ? T('{a} dari {b}', { a: bytes(d.received), b: bytes(d.total) }) : bytes(d.received)
                    : d.state === 'completed'
                      ? T('Selesai · {received} · klik untuk membuka', { received: bytes(d.received) })
                      : d.state === 'blocked'
                        ? (d.reason ?? T('Diblokir'))
                        : d.state === 'cancelled'
                          ? T('Dibatalkan')
                          : T('Gagal')}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function StartPage({ links, domains, googleAllowed, onGo }: { links: QuickLink[]; domains: string[]; googleAllowed: boolean; onGo: (url: string) => void }) {
  const [q, setQ] = useState('')
  return (
    <div className="h-full overflow-auto">
      <div className="mx-auto max-w-5xl px-8 py-12">
        <h1 className="text-center text-title font-semibold">{PROFILE.text.browserHome}</h1>
        <form
          className="relative mx-auto mt-6 max-w-2xl"
          onSubmit={(e) => {
            e.preventDefault()
            if (q.trim()) onGo(q)
          }}
        >
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={googleAllowed ? T('Cari di Google (hasil web saja, SafeSearch)…') : rapat(T('Cari video {topic} di YouTube…', { topic: TOPIK }))}
            className="h-12 w-full rounded-full border border-line bg-surface pr-5 pl-12 text-base outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
            aria-label={T('Cari')}
          />
        </form>
        <div className="mt-10 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
          {links.map((l) => (
            <button key={l.url} onClick={() => onGo(l.url)} className="tile flex items-start gap-3 rounded-2xl border border-line bg-surface p-4 text-left hover:border-accent">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-sm font-semibold text-accent-text">{l.name.slice(0, 1)}</span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{l.name}</span>
                <span className="block truncate text-xs text-muted">{l.desc}</span>
              </span>
            </button>
          ))}
        </div>
        <details className="mt-8 rounded-2xl border border-line bg-surface p-5">
          <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
            <ShieldCheck className="size-4 text-ok" />{' '}{T('Situs yang diizinkan ({length})', { length: domains.length })}</summary>
          <div className="mt-3 flex flex-wrap gap-2">
            {domains.map((d) => (
              <Badge key={d}>{d === 'google.com' ? T('google.com (terbatas)') : d}</Badge>
            ))}
          </div>
          <p className="mt-3 text-xs text-muted">{rapat(T('Google: hanya pencarian web (SafeSearch), Gmail tanpa Chat/Meet, Akun, Docs, Drive, Translate, Classroom, dan Keep. YouTube: hanya channel {topic} di allowlist.', { topic: TOPIK }))}</p>
        </details>
      </div>
    </div>
  )
}
