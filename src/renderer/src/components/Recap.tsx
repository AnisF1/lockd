import { ChevronLeft, ChevronRight, Download, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LOCALE, t } from '../../../shared/i18n'
import { PROFILE, subjectLabel } from '../../../shared/profile'
import { call, IS_WEB } from '../lib/api'
import type { DashData } from '../lib/data'
import { minutesLabel } from '../lib/format'
import { isHemat } from '../lib/prefs'
import { Benteng } from './Benteng'
import { Logo } from './Logo'
import { Button, cx } from './ui'

interface Slide {
  kicker: string
  big: string
  text: string
}
const SLIDE_MS = 5000

/** Kilas balik mingguan bergaya "story": empat layar pendek, lalu satu gambar yang bisa disimpan. */
export function Recap({ d, onClose }: { d: DashData; onClose: () => void }) {
  const g = d.game
  const slides = useMemo<Slide[]>(() => {
    const total = g.week.reduce((s, w) => s + w.minutes, 0)
    const days = g.week.filter((w) => w.minutes >= 1).length
    const bestDay = [...g.week].sort((a, b) => b.minutes - a.minutes)[0]
    const subj = Object.entries(d.stats.skillMinutesWeek).sort((a, b) => b[1] - a[1])[0]
    const cards = g.week.reduce((s, w) => s + w.cards, 0)
    const xp = g.week.reduce((s, w) => s + w.xp, 0)
    const film = Math.round(total / 110)
    return [
      { kicker: t('Minggu ini kamu belajar'), big: minutesLabel(total), text: total < 1 ? t('Minggu depan mulai dari 10 menit saja.') : film >= 1 ? t('Setara {n} film panjang, dan yang ini tidak menguap besoknya.', { n: film }) : t('Langkah kecil yang dihitung tetap langkah.') },
      { kicker: t('Hari paling kuat'), big: bestDay.minutes >= 1 ? new Date(bestDay.day + 'T12:00:00').toLocaleDateString(LOCALE, { weekday: 'long' }) : '–', text: bestDay.minutes >= 1 ? t('{a} fokus. Kamu aktif {b} dari 7 hari.', { a: minutesLabel(bestDay.minutes), b: days }) : t('Belum ada hari belajar minggu ini.') },
      { kicker: t('Paling banyak dipelajari'), big: subj && subj[1] >= 1 ? subjectLabel(subj[0]) : '–', text: subj && subj[1] >= 1 ? t('{a}, dan {b} kartu diulang.', { a: minutesLabel(subj[1]), b: cards }) : t('{n} kartu diulang.', { n: cards }) },
      { kicker: t('Level {n}', { n: g.level }), big: g.title, text: t('+{a} XP minggu ini. Streak {b} hari.', { a: xp.toLocaleString(LOCALE), b: g.streak.current }) }
    ]
  }, [d, g])
  const [i, setI] = useState(0)
  const [saved, setSaved] = useState<string | null>(null)
  const [file, setFile] = useState(false)
  const [hold, setHold] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const last = i === slides.length - 1
  const go = useCallback((n: number) => setI((x) => Math.max(0, Math.min(slides.length - 1, x + n))), [slides.length])
  useEffect(() => {
    if (last || hold || isHemat()) return
    const x = setTimeout(() => go(1), SLIDE_MS)
    return () => clearTimeout(x)
  }, [i, last, hold, go])
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight' || e.key === ' ') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', h)
    box.current?.focus()
    return () => window.removeEventListener('keydown', h)
  }, [go, onClose])
  const save = async () => {
    try {
      const url = await draw(slides, box.current?.querySelector('svg.benteng') ?? null)
      if (IS_WEB) {
        const a = document.createElement('a')
        a.href = url
        a.download = 'lockd.png'
        a.click()
        setSaved(t('Tersimpan'))
      } else {
        const path = await call<string>('recap:save', url)
        setSaved(t('Tersimpan di {berkas}', { berkas: path.split(/[\\/]/).at(-1)! }))
        setFile(true)
      }
    } catch (e) {
      setSaved((e as Error).message)
    }
  }
  const s = slides[i]
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-6" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <Button variant="ghost" className="text-white! hover:bg-white/10!" onClick={() => go(-1)} disabled={i === 0} aria-label={t('Sebelumnya')}>
        <ChevronLeft className="size-6" />
      </Button>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={t('Kilas balik minggu ini')} className="relative flex aspect-[9/14] h-full max-h-[680px] flex-col overflow-hidden rounded-[28px]! text-white outline-none!" style={{ background: 'linear-gradient(160deg, var(--brand-600), var(--brand-900) 60%, #0b0b11)' }} onPointerEnter={() => setHold(true)} onPointerLeave={() => setHold(false)} data-testid="recap">
        <div className="flex gap-1.5 px-5 pt-5">
          {slides.map((x, n) => (
            <button key={x.kicker} onClick={() => setI(n)} aria-label={t('Layar {n}', { n: n + 1 })} className={cx('h-1 flex-1 rounded-full', n <= i ? 'bg-white' : 'bg-white/30')} />
          ))}
        </div>
        <div className="flex items-center gap-2 px-6 pt-4 text-sm font-medium">
          <Logo size={22} /> {PROFILE.app.name}
          <button className="ml-auto rounded-full p-1 hover:bg-white/15" onClick={onClose} aria-label={t('Tutup')}>
            <X className="size-5" />
          </button>
        </div>
        <div key={i} className="naik flex flex-1 flex-col justify-center px-8" aria-live="polite">
          <p className="text-base opacity-85">{s.kicker}</p>
          <p className="mt-2 text-[44px] leading-[50px] font-bold text-balance">{s.big}</p>
          <p className="mt-4 text-lg leading-7 opacity-90">{s.text}</p>
        </div>
        <div className="relative h-40 shrink-0">
          <Benteng stage={g.fortress.stage} sky={false} label={g.fortress.name} className="benteng absolute inset-0 size-full" />
        </div>
        <div className="flex items-center gap-3 bg-[#27684a] px-6 pb-5">
          <Button className={cx('bg-white! text-slate-900!', !last && 'invisible')} onClick={() => void save()} data-testid="recap-save">
            <Download className="size-4" /> {t('Simpan gambar')}
          </Button>
          <span className="line-clamp-2 min-w-0 flex-1 text-xs break-all" role="status">
            {saved}
          </span>
          {file && (
            <Button variant="ghost" size="sm" className="text-white! hover:bg-white/10!" onClick={() => void call('downloads:folder')}>
              {t('Buka folder')}
            </Button>
          )}
        </div>
      </div>
      <Button variant="ghost" className="text-white! hover:bg-white/10!" onClick={() => go(1)} disabled={last} aria-label={t('Berikutnya')}>
        <ChevronRight className="size-6" />
      </Button>
    </div>
  )
}

/** Gambar rangkuman 1080×1350 (rasio feed). Tanpa nama atau data pribadi, jadi aman dibagikan. */
async function draw(slides: Slide[], art: Element | null): Promise<string> {
  const W = 1080
  const H = 1350
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const g = c.getContext('2d')!
  const css = getComputedStyle(document.documentElement)
  const v = (n: string) => css.getPropertyValue(n).trim()
  const bg = g.createLinearGradient(0, 0, W * 0.5, H)
  bg.addColorStop(0, v('--brand-600'))
  bg.addColorStop(0.65, v('--brand-900'))
  bg.addColorStop(1, '#0b0b11')
  g.fillStyle = bg
  g.fillRect(0, 0, W, H)
  if (art) {
    const copy = art.cloneNode(true) as SVGElement
    copy.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    copy.setAttribute('width', String(W))
    copy.setAttribute('height', '420')
    const text = new XMLSerializer().serializeToString(copy).replace(/var\((--[\w-]+)\)/g, (_, n: string) => v(n))
    const img = new Image()
    await new Promise<void>((ok) => {
      img.onload = () => ok()
      img.onerror = () => ok()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(text)
    })
    if (img.width) g.drawImage(img, 0, H - 420, W, 420)
  }
  const font = getComputedStyle(document.body).fontFamily
  g.fillStyle = '#fff'
  g.textBaseline = 'top'
  g.font = `600 34px ${font}`
  g.fillText(PROFILE.app.name, 80, 76)
  g.textAlign = 'right'
  g.globalAlpha = 0.82
  g.font = `400 30px ${font}`
  g.fillText(PROFILE.app.description, W - 80, 79)
  g.globalAlpha = 1
  g.textAlign = 'left'
  const fit = (s: string, size: number) => {
    let z = size
    do g.font = `700 ${z}px ${font}`
    while (g.measureText(s).width > W - 160 && (z -= 4) > 28)
  }
  slides.forEach((s, i) => {
    const y = i === 0 ? 176 : 420 + (i - 1) * 164
    g.globalAlpha = 0.82
    g.font = `400 32px ${font}`
    g.fillText(s.kicker, 80, y)
    g.globalAlpha = 1
    fit(s.big, i === 0 ? 116 : 60)
    g.fillText(s.big, 80, y + 46)
  })
  return c.toDataURL('image/png')
}
