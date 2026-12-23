import { t } from '../../../shared/i18n'
import { useEffect, useRef, useState } from 'react'
import type { ShellWindowItem } from '../../../shared/ipc'
import { AppIcon } from '../components/AppIcon'
import { cx } from '../components/ui'
import { useEvent } from '../lib/api'

/**
 * Alt+Tab internal: hanya jendela yang diizinkan. Lepas Alt untuk pindah.
 * Jendela pengalih seluas area kerja layar (transparan, klik tembus); panel di tengah menyesuaikan
 * isinya: maks. 6 kolom, baris berikutnya ditambah ke bawah, dan bila sangat banyak, daftarnya di-scroll.
 */
export function Switcher() {
  const [st, setSt] = useState<{ items: ShellWindowItem[]; index: number } | null>(null)
  useEvent<{ items: ShellWindowItem[]; index: number }>('switcher:state', setSt)
  const selected = useRef<HTMLDivElement>(null)
  useEffect(() => void selected.current?.scrollIntoView({ block: 'nearest' }), [st?.index, st?.items.length])
  if (!st) return null
  const cur = st.items[st.index]
  const cols = Math.max(1, Math.min(st.items.length, 6))
  return (
    <div className="flex h-screen items-center justify-center p-6 text-zinc-100">
      <div className="glass animate-pop flex max-h-full min-h-0 flex-col gap-4 rounded-3xl p-5" style={{ width: `min(calc(${cols} * 9rem + ${cols - 1} * 0.5rem + 2.5rem), 100%)` }}>
        <div className="grid min-h-0 gap-2 overflow-y-auto" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {st.items.map((w, i) => (
            <div
              key={w.hwnd}
              ref={i === st.index ? selected : undefined}
              className={cx('flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border px-2 py-3', i === st.index ? 'border-brand-400 bg-brand-500/25' : 'border-transparent')}
            >
              <span className="relative">
                <AppIcon id={w.kind === 'main' ? 'fortress' : w.kind === 'browser' ? 'browser' : w.appId} src={w.icon} size={40} />
                {w.min && <span className="absolute -right-1 -bottom-1 rounded-md bg-zinc-700 px-1 text-[9px] leading-tight text-zinc-200">{t('min')}</span>}
              </span>
              <span className="w-full truncate text-center text-xs font-medium">{w.name}</span>
              <span className="w-full truncate text-center text-[11px] leading-tight text-zinc-400">{w.title && w.title !== w.name ? w.title : ' '}</span>
            </div>
          ))}
        </div>
        <div className="shrink-0 text-center">
          <p className="line-clamp-2 text-sm break-words text-zinc-200">{cur?.title}</p>
          <p className="mt-1 text-[11px] text-zinc-500">{t('Tahan Alt, tekan Tab untuk memilih · lepas Alt untuk pindah · Esc batal')}</p>
        </div>
      </div>
    </div>
  )
}
