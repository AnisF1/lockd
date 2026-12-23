import { t } from '../../../shared/i18n'
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, ErrorState, Kbd, LoadingState } from '../components/ui'
import { openPdf, type PdfDoc as Doc } from '../lib/pdf'

export function PdfViewer({ url, initialPage, onPage }: { url: string; initialPage: number; onPage: (page: number, total: number) => void }) {
  const [doc, setDoc] = useState<Doc | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [scale, setScale] = useState(1.25)
  const [page, setPage] = useState(Math.max(1, Math.round(initialPage)))
  const [baseSize, setBaseSize] = useState<{ w: number; h: number } | null>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const pageRefs = useRef<Array<HTMLDivElement | null>>([])
  const restored = useRef(false)
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    let cancelled = false
    const task = openPdf({ url })
    task.promise
      .then(async (d) => {
        if (cancelled) return
        const p1 = await d.getPage(1)
        const vp = p1.getViewport({ scale: 1 })
        setBaseSize({ w: vp.width, h: vp.height })
        setDoc(d)
      })
      .catch((e) => !cancelled && setError(String(e?.message ?? e)))
    return () => {
      cancelled = true
      void task.destroy()
    }
  }, [url])

  const goTo = useCallback((n: number, smooth = true) => {
    const el = pageRefs.current[n - 1]
    if (el && scroller.current) scroller.current.scrollTo({ top: el.offsetTop - 16, behavior: smooth ? 'smooth' : 'auto' })
  }, [])

  // Skala awal: pas lebar panel (maks 150%), agar halaman tidak terpotong ke samping.
  const fitScale = useCallback(() => {
    const w = scroller.current?.clientWidth
    if (!w || !baseSize) return 1
    return Math.max(0.5, Math.min(1.5, Math.floor(((w - 48) / baseSize.w) * 20) / 20))
  }, [baseSize])
  const fitted = useRef(false)
  useEffect(() => {
    if (doc && baseSize && !fitted.current && scroller.current) {
      fitted.current = true
      setScale(fitScale())
    }
  })

  // Kembali ke halaman terakhir yang dibuka.
  useEffect(() => {
    if (doc && baseSize && !restored.current) {
      restored.current = true
      requestAnimationFrame(() => goTo(Math.min(page, doc.numPages), false))
    }
  }, [doc, baseSize, goTo, page])

  const onScroll = () => {
    if (!doc || !scroller.current) return
    const mid = scroller.current.scrollTop + scroller.current.clientHeight / 3
    let cur = 1
    pageRefs.current.forEach((el, i) => {
      if (el && el.offsetTop <= mid) cur = i + 1
    })
    if (cur !== page) {
      setPage(cur)
      if (saveTimer.current) clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => onPage(cur, doc.numPages), 500)
    }
  }

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!e.ctrlKey) return
      if (e.key === '=' || e.key === '+') {
        e.preventDefault()
        setScale((s) => Math.min(3, +(s + 0.25).toFixed(2)))
      } else if (e.key === '-') {
        e.preventDefault()
        setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))
      } else if (e.key === '0') {
        e.preventDefault()
        setScale(fitScale())
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [fitScale])

  if (error) return <ErrorState error={t('PDF tidak bisa dibuka: {error}', { error })} />
  if (!doc || !baseSize) return <LoadingState label={t('Membuka PDF…')} />

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2">
        <Button size="sm" variant="ghost" aria-label={t('Halaman sebelumnya')} onClick={() => goTo(Math.max(1, page - 1))}>
          <ChevronLeft className="size-4" />
        </Button>
        <span className="text-xs tabular">{t('Halaman {page} / {numPages}', { page, numPages: doc.numPages })}</span>
        <Button size="sm" variant="ghost" aria-label={t('Halaman berikutnya')} onClick={() => goTo(Math.min(doc.numPages, page + 1))}>
          <ChevronRight className="size-4" />
        </Button>
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="ghost" aria-label={t('Perkecil')} onClick={() => setScale((s) => Math.max(0.5, +(s - 0.25).toFixed(2)))}>
            <ZoomOut className="size-4" />
          </Button>
          <span className="w-12 text-center text-xs tabular">{Math.round(scale * 100)}%</span>
          <Button size="sm" variant="ghost" aria-label={t('Perbesar')} onClick={() => setScale((s) => Math.min(3, +(s + 0.25).toFixed(2)))}>
            <ZoomIn className="size-4" />
          </Button>
          <span className="hidden text-xs text-muted xl:inline">
            <Kbd>{t('Ctrl +')}</Kbd> <Kbd>{t('Ctrl −')}</Kbd>
          </span>
        </div>
      </div>
      <div ref={scroller} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-auto bg-surface-2/50 py-4" data-testid="pdf-scroller">
        {Array.from({ length: doc.numPages }, (_, i) => (
          <div key={i} ref={(el) => void (pageRefs.current[i] = el)} className="mx-auto mb-4" style={{ width: baseSize.w * scale, minHeight: baseSize.h * scale }}>
            <PdfPage doc={doc} n={i + 1} scale={scale} root={scroller} />
          </div>
        ))}
      </div>
    </div>
  )
}

function PdfPage({ doc, n, scale, root }: { doc: Doc; n: number; scale: number; root: React.RefObject<HTMLDivElement | null> }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const holder = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { root: root.current, rootMargin: '800px 0px' })
    if (holder.current) io.observe(holder.current)
    return () => io.disconnect()
  }, [root])
  useEffect(() => {
    if (!visible) return
    let task: { cancel: () => void; promise: Promise<unknown> } | null = null
    let cancelled = false
    doc.getPage(n).then((page) => {
      if (cancelled || !canvas.current) return
      const dpr = window.devicePixelRatio || 1
      const vp = page.getViewport({ scale: scale * dpr })
      const c = canvas.current
      c.width = vp.width
      c.height = vp.height
      c.style.width = `${vp.width / dpr}px`
      c.style.height = `${vp.height / dpr}px`
      task = page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp } as Parameters<typeof page.render>[0])
      task.promise.catch(() => {})
    })
    return () => {
      cancelled = true
      task?.cancel()
    }
  }, [visible, doc, n, scale])
  return (
    <div ref={holder} className="overflow-hidden rounded-lg bg-white shadow-lg" aria-label={t('Halaman {n}', { n })}>
      <canvas ref={canvas} className="block" />
    </div>
  )
}
