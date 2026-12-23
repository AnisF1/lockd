import { t } from '../../../shared/i18n'
import { PROFILE } from '../../../shared/profile'
import { CheckCircle2, ListVideo, NotebookPen, RefreshCw, Star, Zap } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import type { OpenResult } from '../../../shared/ipc'
import { Badge, Button, cx, ErrorState, LoadingState, Progress } from '../components/ui'
import { call, useEvent } from '../lib/api'
import { bytes } from '../lib/format'
import { MediaPlayer } from './MediaPlayer'
import { jurusForRel, queueStamp, StudyPanel, type PanelTab } from './StudyPanel'
// PDF.js (±1 MB) dimuat terpisah: saat app sudah diam beberapa detik, atau saat PDF pertama dibuka.
// Bukan React.lazy: lazy menyimpan kegagalan selamanya, sehingga satu gangguan sesaat membuat
// SEMUA PDF tidak bisa dibuka sampai app ditutup. Di sini gagal → dicoba lagi, dan bisa diulang.
type PdfModule = typeof import('./PdfViewer')
let pdfModule: Promise<PdfModule> | null = null
export function loadPdfViewer(): Promise<PdfModule> {
  pdfModule ??= (async () => {
    for (let attempt = 1; ; attempt++) {
      try {
        return await import('./PdfViewer')
      } catch (e) {
        if (attempt >= 3) throw e
        await new Promise((r) => setTimeout(r, 400 * attempt))
      }
    }
  })().catch((e) => {
    pdfModule = null
    throw e
  })
  return pdfModule
}

function PdfLoader(props: { url: string; initialPage: number; onPage: (page: number, total: number) => void }) {
  const [mod, setMod] = useState<PdfModule | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let off = false
    setError(null)
    loadPdfViewer()
      .then((m) => !off && setMod(m))
      .catch((e: Error) => {
        if (off) return
        setError(e.message)
        void call('app:report-error', 'pdf', `${e.name}: ${e.message}`, '').catch(() => undefined)
      })
    return () => {
      off = true
    }
  }, [attempt])
  if (mod) return <mod.PdfViewer {...props} />
  if (error)
    return (
      <div className="flex h-full flex-col items-center justify-center">
        <ErrorState error={t('Penampil PDF gagal dimuat. Coba lagi, dan kalau masih gagal, muat ulang jendelanya (sesi dan catatanmu aman).')} onRetry={() => setAttempt((a) => a + 1)} />
        <Button variant="ghost" size="sm" onClick={() => location.reload()}>{t('Muat ulang jendela')}</Button>
      </div>
    )
  return <LoadingState label={t('Membuka PDF…')} />
}

type Patch = Partial<{ completed: boolean; favorite: boolean; position: number; duration: number }>

export function Viewer({ item, onOpen, onProgress, active, onReload }: { item: OpenResult; onOpen: (rel: string) => void; onProgress: (p: Patch) => void; active: boolean; onReload: () => void }) {
  const [fav, setFav] = useState(item.progress?.favorite ?? false)
  const [done, setDone] = useState(item.progress?.completed ?? false)
  const isMedia = item.type === 'video' || item.type === 'audio' || item.type === 'video-ts'
  const hasJurus = useMemo(() => !!jurusForRel(item.rel), [item.rel])
  // Panel terbuka otomatis bila video punya transkrip; dibuka/ditutup lewat tombol di header.
  const [panel, setPanel] = useState<PanelTab | null>(item.startAt != null && item.hasTranscript ? 'transcript' : null)
  const toggle = (t: PanelTab) => setPanel((p) => (p === t ? null : t))
  const panelRef = useRef(panel)
  panelRef.current = panel
  useEffect(() => {
    // Tekan N saat panel Catatan tertutup: buka panelnya, tanda waktu disisipkan setelah catatan dimuat.
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ rel: string; t: number }>).detail
      if (d.rel !== item.rel || panelRef.current === 'notes') return
      queueStamp(d.rel, d.t)
      setPanel('notes')
    }
    window.addEventListener('fortress:note-stamp', h)
    return () => window.removeEventListener('fortress:note-stamp', h)
  }, [item.rel])
  const save = (position: number, duration: number) => {
    call('lib:progress', item.rel, position, duration).then((r: { completed: boolean }) => {
      if (r.completed && !done) setDone(true)
      onProgress({ position, duration, completed: r.completed })
    })
  }
  return (
    <div className="flex h-full flex-col">
      <header className="flex items-center gap-3 border-b border-line px-6 py-3">
        <div className="min-w-40 flex-1">
          <p className="truncate text-sm font-semibold" title={item.name}>
            {item.name}
          </p>
          {item.external ? (
            <p className="truncate text-xs text-muted" title={item.external.folder}>
              <Badge tone="warn">{t('Di luar folder materi')}</Badge> <span className="ml-1">{item.external.folder}</span>
            </p>
          ) : (
            <p className="truncate text-xs text-muted">{item.rel.split('/').slice(0, -1).join(' › ')}</p>
          )}
        </div>
        {!item.external && (
          <>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={fav}
          title={fav ? t('Favorit') : t('Jadikan favorit')}
          onClick={async () => {
            await call('lib:favorite', item.rel, !fav)
            setFav(!fav)
            onProgress({ favorite: !fav })
          }}
        >
          <Star className={cx('size-4', fav && 'fill-current text-warn')} /> <span className="hidden 2xl:inline">{fav ? t('Favorit') : t('Jadikan favorit')}</span>
        </Button>
        <Button
          variant="ghost"
          size="sm"
          aria-pressed={done}
          title={done ? t('Selesai') : t('Tandai selesai')}
          onClick={async () => {
            await call('lib:completed', item.rel, !done)
            setDone(!done)
            onProgress({ completed: !done })
          }}
        >
          <CheckCircle2 className={cx('size-4', done && 'text-ok')} /> <span className="hidden 2xl:inline">{done ? t('Selesai') : t('Tandai selesai')}</span>
        </Button>
          </>
        )}
        {item.hasTranscript && (
          <Button variant={panel === 'transcript' ? 'secondary' : 'ghost'} size="sm" aria-pressed={panel === 'transcript'} onClick={() => toggle('transcript')} data-testid="btn-transcript" title={t('Transkrip')} aria-label={t('Transkrip')}>
            <ListVideo className="size-4" />
          </Button>
        )}
        {hasJurus && (
          <Button variant={panel === 'jurus' ? 'secondary' : 'ghost'} size="sm" aria-pressed={panel === 'jurus'} onClick={() => toggle('jurus')} data-testid="btn-jurus" title={t('Jurus')} aria-label={t('Jurus')}>
            <Zap className="size-4" />
          </Button>
        )}
        <Button variant={panel === 'notes' ? 'secondary' : 'ghost'} size="sm" aria-pressed={panel === 'notes'} onClick={() => toggle('notes')} title={t('Catatan')} aria-label={t('Catatan')}>
          <NotebookPen className="size-4" />
        </Button>
      </header>
      <div className="flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          {item.type === 'pdf' && item.url && (
            <PdfLoader key={item.rel} url={item.url} initialPage={item.progress?.position || 1} onPage={(p, n) => save(p, n)} />
          )}
          {(item.type === 'video' || item.type === 'audio' || (item.type === 'video-ts' && item.url)) && item.url && (
            <MediaPlayer item={item} kind={item.type === 'audio' ? 'audio' : 'video'} onSave={save} onOpen={onOpen} active={active} />
          )}
          {item.type === 'video-ts' && !item.url && <TsConvert item={item} onReady={onReload} />}
          {item.type === 'text' && <TextViewer rel={item.rel} />}
          {item.type === 'html' && item.url && (
            <iframe title={item.name} src={item.url} sandbox="" className="h-full w-full bg-white" referrerPolicy="no-referrer" />
          )}
        </div>
        {panel && <StudyPanel rel={item.rel} title={item.name} tab={panel} onTab={setPanel} isMedia={isMedia} hasTranscript={!!item.hasTranscript} />}
      </div>
    </div>
  )
}

function TextViewer({ rel }: { rel: string }) {
  const [text, setText] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    call<string>('lib:text', rel).then(setText).catch((e) => setErr(e.message))
  }, [rel])
  if (err) return <p className="p-8 text-sm text-danger">{err}</p>
  if (text === null) return <p className="p-8 text-sm text-muted">{t('Memuat teks…')}</p>
  return (
    <div className="h-full overflow-auto">
      <pre className="selectable mx-auto max-w-3xl p-8 font-sans text-base leading-7 whitespace-pre-wrap">{text}</pre>
    </div>
  )
}

interface TStatus {
  rel: string
  state: string
  progress: number
  error?: string
  cacheBytes?: number
  mode?: string
}

function TsConvert({ item, onReady }: { item: OpenResult; onReady: () => void }) {
  const [st, setSt] = useState<TStatus>({ rel: item.rel, state: item.transcode?.state ?? 'idle', progress: item.transcode?.progress ?? 0, error: item.transcode?.error })
  useEvent<TStatus>('transcode:status', (s) => {
    if (s.rel !== item.rel) return
    setSt(s)
    if (s.state === 'done') onReady()
  })
  const start = async (confirmed = false) => setSt(await call<TStatus>('lib:transcode', item.rel, confirmed))
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-8 text-center">
      <Badge>.ts / .mts</Badge>
      <p className="text-xl font-semibold">{t('Video ini perlu dikonversi dulu sekali')}</p>
      <p className="max-w-md text-sm text-muted">
        {t('Format MPEG-TS nggak bisa langsung diputar, jadi {short} mengubah file ini ke MP4 dulu (H.264/AAC cuma di-remux tanpa encode ulang, biasanya beberapa detik) dan menyimpannya di folder cache.', { short: PROFILE.app.short })}
      </p>
      {st.state === 'idle' && (
        <Button variant="primary" onClick={() => start(false)} data-testid="transcode">{t('Konversi sekarang')}</Button>
      )}
      {(st.state === 'queued' || st.state === 'running') && (
        <div className="w-80">
          <Progress value={st.progress} />
          <p className="mt-2 text-xs text-muted">
            {st.state === 'queued' ? t('Antre…') : `${st.mode === 'remux' ? t('Remux') : t('Encode')} ${Math.round(st.progress * 100)}%`}
          </p>
        </div>
      )}
      {st.state === 'needs-confirm' && (
        <div className="rounded-xl bg-warn-soft p-4 text-sm text-warn">{t('Cache konversi bakal jadi {cacheBytes} (lebih dari 5 GB).', { cacheBytes: bytes(st.cacheBytes ?? 0) })}<div className="mt-3 flex justify-center gap-2">
            <Button size="sm" onClick={() => start(true)}>{t('Tetap konversi')}</Button>
          </div>
        </div>
      )}
      {st.state === 'error' && (
        <div className="text-sm text-danger">
          {st.error}
          <div className="mt-3">
            <Button size="sm" onClick={() => start(false)}>
              <RefreshCw className="size-4" />{' '}{t('Coba lagi')}</Button>
          </div>
        </div>
      )}
    </div>
  )
}
