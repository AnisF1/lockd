import { useCallback, useEffect, useRef, useState } from 'react'
import type { GameEvent } from '../../../shared/ipc'
import { t } from '../../../shared/i18n'
import { useEvent } from '../lib/api'
import { profileIcon } from '../lib/icons'
import { isHemat } from '../lib/prefs'
import { sfx } from '../lib/sound'
import { Logo } from './Logo'
import { cx } from './ui'

export const BADGE_TONE: Record<string, string> = {
  accent: 'bg-accent-soft text-accent-text',
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  danger: 'bg-danger-soft text-danger',
  sky: 'bg-sky-500/15 text-sky-300 light:text-sky-800',
  pink: 'bg-pink-500/15 text-pink-300 light:text-pink-800'
}

/** Konfeti singkat di kanvas: ±1,6 detik lalu berhenti total (tidak ada yang berjalan di latar). Dilewati di mode hemat. */
export function confetti(host: HTMLElement | null = document.body, count = 70): void {
  if (!host || isHemat()) return
  const c = document.createElement('canvas')
  c.className = 'pointer-events-none fixed inset-0 z-[60]'
  c.width = innerWidth
  c.height = innerHeight
  host.appendChild(c)
  const g = c.getContext('2d')
  if (!g) return c.remove()
  const css = getComputedStyle(document.documentElement)
  const colors = [css.getPropertyValue('--brand-300'), css.getPropertyValue('--brand-500'), '#fbbf24', '#34d399', '#f472b6'].map((x) => x.trim())
  const p = Array.from({ length: count }, (_, i) => ({ x: innerWidth / 2 + (Math.random() - 0.5) * 220, y: innerHeight * 0.36, vx: (Math.random() - 0.5) * 11, vy: -Math.random() * 10 - 3, r: Math.random() * 6.28, s: 5 + Math.random() * 5, c: colors[i % colors.length] }))
  const start = performance.now()
  let last = start
  const frame = (now: number) => {
    const dt = Math.min(2.5, (now - last) / 16.7)
    last = now
    const age = (now - start) / 1600
    if (age >= 1) return c.remove()
    g.clearRect(0, 0, c.width, c.height)
    g.globalAlpha = Math.min(1, (1 - age) * 2)
    for (const q of p) {
      q.vy += 0.32 * dt
      q.x += q.vx * dt
      q.y += q.vy * dt
      q.r += 0.12 * dt
      g.save()
      g.translate(q.x, q.y)
      g.rotate(q.r)
      g.fillStyle = q.c
      g.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2)
      g.restore()
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)
}

interface Item {
  id: number
  kind: 'level' | 'badge'
  title: string
  body: string
  icon?: string
  tone: string
}

/** Perayaan kecil di atas layar. Tidak menghentikan pekerjaan: hilang sendiri dan tidak pernah meminta diklik. */
export function Celebrations() {
  const [queue, setQueue] = useState<Item[]>([])
  const n = useRef(0)
  const next = useCallback(() => setQueue((q) => q.slice(1)), [])
  useEvent<GameEvent>('game:changed', (e) => {
    window.dispatchEvent(new CustomEvent('fortress:game', { detail: e }))
    const items: Item[] = [
      ...(e.levelUp ? [{ id: ++n.current, kind: 'level' as const, title: t('Naik ke level {n}!', { n: e.levelUp }), body: e.title, tone: 'accent' }] : []),
      ...(e.badges.length > 2
        ? [{ id: ++n.current, kind: 'badge' as const, title: t('{n} lencana baru', { n: e.badges.length }), body: e.badges.slice(0, 3).map((b) => b.name).join(', '), icon: 'trophy', tone: 'warn' }]
        : e.badges.map((b) => ({ id: ++n.current, kind: 'badge' as const, title: t('Lencana baru: {nama}', { nama: b.name }), body: b.desc, icon: b.icon, tone: b.tone })))
    ]
    if (items.length) setQueue((q) => [...q, ...items].slice(0, 6))
  })
  const cur = queue[0]
  useEffect(() => {
    if (!cur) return
    sfx(cur.kind === 'level' ? 'level' : 'hadiah')
    if (cur.kind === 'level') confetti()
    const x = setTimeout(next, 4200)
    return () => clearTimeout(x)
  }, [cur, next])
  if (!cur) return null
  const Icon = profileIcon(cur.icon)
  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-50 flex justify-center px-4" role="status" aria-live="polite">
      <div key={cur.id} className="naik kartu flex items-center gap-4 py-2.5 pr-6 pl-2.5 shadow-2xl" data-testid="celebrate">
        <span className={cx('flex size-12 items-center justify-center rounded-2xl', BADGE_TONE[cur.tone])}>{cur.kind === 'level' ? <Logo size={34} /> : <Icon className="size-6" />}</span>
        <span>
          <span className="block text-base font-semibold">{cur.title}</span>
          <span className="block text-sm text-muted">{cur.body}</span>
        </span>
      </div>
    </div>
  )
}
