import { useCallback, useEffect, useState } from 'react'
import { cx } from './ui'

export interface ToastItem {
  id: number
  text: string
  tone: 'info' | 'warn' | 'danger' | 'ok'
}

/** Pesan singkat dari bagian app mana pun. */
export const toast = (text: string, tone: ToastItem['tone'] = 'warn'): void => void window.dispatchEvent(new CustomEvent('fortress:toast', { detail: [text, tone] }))

export function useToasts() {
  const [items, setItems] = useState<ToastItem[]>([])
  const push = useCallback((text: string, tone: ToastItem['tone'] = 'info') => {
    const id = Date.now() + Math.random()
    setItems((x) => [...x.slice(-3), { id, text, tone }])
    setTimeout(() => setItems((x) => x.filter((t) => t.id !== id)), 3500)
  }, [])
  // Bagian app yang tidak punya tempat menulis pesan memakai toast().
  useEffect(() => {
    const h = (e: Event) => push(...((e as CustomEvent).detail as [string, ToastItem['tone']]))
    window.addEventListener('fortress:toast', h)
    return () => window.removeEventListener('fortress:toast', h)
  }, [push])
  return { items, push }
}

export function Toasts({ items }: { items: ToastItem[] }) {
  return (
    <div className="pointer-events-none fixed right-6 bottom-6 z-50 flex flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            'animate-in rounded-xl border px-4 py-3 text-sm shadow-xl',
            t.tone === 'warn' && 'border-amber-500/30 bg-surface text-warn',
            t.tone === 'danger' && 'border-red-500/30 bg-surface text-danger',
            t.tone === 'ok' && 'border-emerald-500/30 bg-surface text-ok',
            t.tone === 'info' && 'border-line bg-surface text-fg'
          )}
        >
          {t.text}
        </div>
      ))}
    </div>
  )
}
