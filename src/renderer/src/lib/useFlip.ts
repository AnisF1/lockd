import { useLayoutEffect, useRef, type RefObject } from 'react'
import { isHemat } from './prefs'

/** Kartu yang berpindah tempat meluncur ke posisi barunya (teknik FLIP, hanya transform). Dilewati di mode hemat. */
export function useFlip(host: RefObject<HTMLElement | null>, key: string, attr = 'data-w'): void {
  const prev = useRef(new Map<string, DOMRect>())
  const prevKey = useRef(key)
  useLayoutEffect(() => {
    const el = host.current
    if (!el) return
    const now = new Map<string, DOMRect>()
    for (const c of el.children) now.set(c.getAttribute(attr) ?? '', c.getBoundingClientRect())
    if (prevKey.current !== key && !isHemat())
      for (const c of el.children) {
        const id = c.getAttribute(attr) ?? ''
        const a = prev.current.get(id)
        const b = now.get(id)!
        if (a && (Math.abs(a.left - b.left) > 1 || Math.abs(a.top - b.top) > 1)) c.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' })
      }
    prev.current = now
    prevKey.current = key
  })
}
