import { t } from '../../../shared/i18n'
import { Pause, Play, Repeat, SkipBack, SkipForward, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { OpenResult } from '../../../shared/ipc'
import { Button, cx, Kbd } from '../components/ui'
import { clock } from '../lib/format'
import { MEDIA_SEEK, MEDIA_TIME, NOTE_STAMP } from './StudyPanel'

const SPEEDS = [0.75, 0.85, 1, 1.1, 1.25, 1.5]

/** Video mp4 & audio (mp3/m4a): lanjut dari posisi terakhir, kecepatan 0.75–1.5x, loop A–B, playlist folder. */
export function MediaPlayer({ item, kind, onSave, onOpen, active }: { item: OpenResult; kind: 'video' | 'audio'; onSave: (pos: number, dur: number) => void; onOpen: (rel: string) => void; active: boolean }) {
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [dur, setDur] = useState(0)
  const [speed, setSpeed] = useState(1)
  const [a, setA] = useState<number | null>(null)
  const [b, setB] = useState<number | null>(null)
  const lastSave = useRef(0)
  const playlist = item.siblings.filter((s) => (kind === 'audio' ? s.type === 'audio' : s.type === 'video' || s.type === 'video-ts'))
  const idx = playlist.findIndex((s) => s.rel === item.rel)

  useEffect(() => {
    const pause = () => ref.current?.pause()
    window.addEventListener('fortress:pause-media', pause)
    return () => window.removeEventListener('fortress:pause-media', pause)
  }, [])

  useEffect(() => {
    if (!active) ref.current?.pause()
  }, [active])

  // Lompat dari transkrip / catatan bertanda waktu.
  useEffect(() => {
    const h = (e: Event) => {
      const d = (e as CustomEvent<{ rel: string; t: number }>).detail
      const el = ref.current
      if (!el || d.rel !== item.rel) return
      el.currentTime = Math.max(0, d.t - 0.3)
      void el.play().catch(() => undefined)
    }
    window.addEventListener(MEDIA_SEEK, h)
    return () => window.removeEventListener(MEDIA_SEEK, h)
  }, [item.rel])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.playbackRate = speed
  }, [speed])

  useEffect(() => {
    if (!active) return
    const h = (e: KeyboardEvent) => {
      const tag = (document.activeElement?.tagName ?? '').toUpperCase()
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      const el = ref.current
      if (!el) return
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault()
        if (el.paused) void el.play()
        else el.pause()
      } else if (e.key === 'ArrowLeft') el.currentTime = Math.max(0, el.currentTime - 5)
      else if (e.key === 'ArrowRight') el.currentTime = Math.min(el.duration || 0, el.currentTime + 5)
      else if (e.key.toLowerCase() === 'a') setA(el.currentTime)
      else if (e.key.toLowerCase() === 'b') setB(el.currentTime)
      else if (e.key.toLowerCase() === 'n') {
        e.preventDefault()
        window.dispatchEvent(new CustomEvent(NOTE_STAMP, { detail: { rel: item.rel, t: el.currentTime } }))
      } else if (e.key === 'j') el.currentTime = Math.max(0, el.currentTime - 10)
      else if (e.key === 'l') el.currentTime = Math.min(el.duration || 0, el.currentTime + 10)
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [active])

  const onLoaded = () => {
    const el = ref.current!
    setDur(el.duration)
    const pos = item.progress?.position ?? 0
    if (item.startAt != null) {
      el.currentTime = Math.max(0, item.startAt - 0.3)
      void el.play().catch(() => undefined)
    } else if (pos > 3 && pos < el.duration - 5) el.currentTime = pos
    el.playbackRate = speed
  }
  const onTime = () => {
    const el = ref.current!
    setTime(el.currentTime)
    window.dispatchEvent(new CustomEvent(MEDIA_TIME, { detail: { rel: item.rel, t: el.currentTime } }))
    if (a !== null && b !== null && b > a && el.currentTime >= b) el.currentTime = a
    if (performance.now() - lastSave.current > 5000) {
      lastSave.current = performance.now()
      onSave(el.currentTime, el.duration || 0)
    }
  }

  const loopOn = a !== null && b !== null && b > a
  return (
    <div className="flex h-full flex-col">
      <div className={cx('flex min-h-0 flex-1 items-center justify-center', kind === 'video' ? 'bg-black' : 'bg-surface')}>
        {kind === 'video' ? (
          <video
            ref={ref}
            src={item.url!}
            controls
            controlsList="nodownload noremoteplayback"
            disablePictureInPicture
            className="max-h-full max-w-full"
            onLoadedMetadata={onLoaded}
            onTimeUpdate={onTime}
            onPlay={() => setPlaying(true)}
            onPause={() => {
              setPlaying(false)
              onSave(ref.current!.currentTime, ref.current!.duration || 0)
            }}
            onEnded={() => onSave(ref.current!.duration, ref.current!.duration)}
            data-testid="video"
          />
        ) : (
          <div className="flex w-full max-w-2xl flex-col items-center gap-6 p-8">
            <audio ref={ref} src={item.url!} onLoadedMetadata={onLoaded} onTimeUpdate={onTime} onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => onSave(dur, dur)} data-testid="audio" />
            <p className="text-center text-xl font-semibold">{item.name.replace(/\.[^.]+$/, '')}</p>
            <div className="w-full">
              <input
                type="range"
                min={0}
                max={dur || 0}
                step={0.1}
                value={time}
                onChange={(e) => (ref.current!.currentTime = Number(e.target.value))}
                className="w-full accent-brand-500"
                aria-label={t('Posisi audio')}
              />
              <div className="relative h-2">
                {a !== null && dur > 0 && <span className="absolute top-0 h-2 w-0.5 bg-emerald-400" style={{ left: `${(a / dur) * 100}%` }} />}
                {b !== null && dur > 0 && <span className="absolute top-0 h-2 w-0.5 bg-red-400" style={{ left: `${(b / dur) * 100}%` }} />}
              </div>
              <div className="flex justify-between text-xs text-muted tabular">
                <span>{clock(time * 1000)}</span>
                <span>{clock(dur * 1000)}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Button variant="ghost" aria-label={t('Sebelumnya')} disabled={idx <= 0} onClick={() => onOpen(playlist[idx - 1].rel)}>
                <SkipBack className="size-5" />
              </Button>
              <Button variant="primary" size="lg" className="size-14 rounded-full p-0" aria-label={playing ? t('Jeda') : t('Putar')} onClick={() => (ref.current!.paused ? void ref.current!.play() : ref.current!.pause())}>
                {playing ? <Pause className="size-6" /> : <Play className="size-6" />}
              </Button>
              <Button variant="ghost" aria-label={t('Berikutnya')} disabled={idx < 0 || idx >= playlist.length - 1} onClick={() => onOpen(playlist[idx + 1].rel)}>
                <SkipForward className="size-5" />
              </Button>
            </div>
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-line px-6 py-3">
        <label className="flex items-center gap-2 text-xs text-muted">{t('Kecepatan')}<select value={speed} onChange={(e) => setSpeed(Number(e.target.value))} className="h-8 rounded-lg border border-line bg-surface-2 px-2 text-sm text-fg" aria-label={t('Kecepatan putar')}>
            {SPEEDS.map((s) => (
              <option key={s} value={s}>
                {s}x
              </option>
            ))}
          </select>
        </label>
        <div className="flex items-center gap-2 text-xs">
          <Repeat className={cx('size-4', loopOn ? 'text-ok' : 'text-muted')} />
          <span className="text-muted">Loop A–B</span>
          <Button size="sm" onClick={() => setA(ref.current?.currentTime ?? 0)}>
            A {a !== null ? clock(a * 1000) : ''}
          </Button>
          <Button size="sm" onClick={() => setB(ref.current?.currentTime ?? 0)}>
            B {b !== null ? clock(b * 1000) : ''}
          </Button>
          {(a !== null || b !== null) && (
            <Button
              size="sm"
              variant="ghost"
              aria-label={t('Hapus loop')}
              onClick={() => {
                setA(null)
                setB(null)
              }}
            >
              <X className="size-4" />
            </Button>
          )}
          <span className="text-muted">
            <Kbd>A</Kbd> <Kbd>B</Kbd> <Kbd>{t('Spasi')}</Kbd> <Kbd>J</Kbd>/<Kbd>L</Kbd>{' '}{t('±10 dtk')}{' '}<Kbd>N</Kbd>{' '}{t('catat')}</span>
        </div>
        {playlist.length > 1 && (
          <select
            className="ml-auto h-8 max-w-80 rounded-lg border border-line bg-surface-2 px-2 text-sm text-fg"
            value={item.rel}
            onChange={(e) => onOpen(e.target.value)}
            aria-label={t('Playlist folder ini')}
          >
            {playlist.map((p, i) => (
              <option key={p.rel} value={p.rel}>
                {i + 1}. {p.name}
              </option>
            ))}
          </select>
        )}
      </div>
    </div>
  )
}
