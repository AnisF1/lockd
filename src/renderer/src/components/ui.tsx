import { t } from '../../../shared/i18n'
import { MAX_MINUTES } from '../../../shared/limits'
import { cap } from '../../../shared/profile'
import { minutesLabel } from '../lib/format'
import { AlertTriangle, Inbox, Loader2 } from 'lucide-react'
import { useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type Ref } from 'react'

export function cx(...c: Array<string | false | null | undefined>): string {
  return c.filter(Boolean).join(' ')
}

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger'
const VARIANT: Record<Variant, string> = {
  primary: 'bg-accent-strong text-white hover:bg-accent-hover disabled:bg-surface-2 disabled:text-muted',
  secondary: 'bg-surface-2 text-fg hover:bg-line border border-line disabled:text-muted',
  ghost: 'text-muted hover:text-fg hover:bg-surface-2 disabled:opacity-50',
  danger: 'bg-red-600 text-white hover:bg-red-700 disabled:bg-surface-2 disabled:text-muted'
}

export function Button({ variant = 'secondary', size = 'md', className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: 'sm' | 'md' | 'lg'; ref?: Ref<HTMLButtonElement> }) {
  return (
    <button
      className={cx(
        'inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-[background-color,color,transform] duration-150 active:scale-[0.98] disabled:cursor-not-allowed disabled:active:scale-100 select-none',
        size === 'sm' && 'h-8 px-3 text-xs',
        size === 'md' && 'h-10 px-4 text-sm',
        size === 'lg' && 'h-12 px-6 text-base',
        VARIANT[variant],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  )
}

const PAGE = 80
/**
 * Daftar panjang digambar bertahap: ribuan baris sekaligus membuat laptop pelan membeku beberapa detik.
 * `key` = saringan yang sedang dipakai; bila berganti, daftar mulai lagi dari atas.
 */
export function useRows(key: unknown): [rows: number, more: () => void] {
  const [s, set] = useState({ key, n: PAGE })
  const n = s.key === key ? s.n : PAGE
  return [n, () => set({ key, n: n + PAGE })]
}

/** Baris berikutnya muncul sendiri saat ujung daftar terlihat; tombolnya tetap ada untuk keyboard dan pembaca layar. */
export function More({ total, rows, onMore }: { total: number; rows: number; onMore: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!ref.current) return
    const o = new IntersectionObserver((x) => x.some((e) => e.isIntersecting) && onMore())
    o.observe(ref.current)
    return () => o.disconnect()
  }, [rows, total]) // eslint-disable-line react-hooks/exhaustive-deps
  if (total <= rows) return null
  return (
    <Button ref={ref} size="sm" variant="ghost" className="my-3" onClick={onMore}>
      {t('Tampilkan {n} lagi', { n: Math.min(PAGE, total - rows) })}
    </Button>
  )
}

/** Judul yang diawali istilah profil ("subjek", "ujian") tetap berhuruf besar di awal. */
export const judul = (s: ReactNode): ReactNode => (typeof s === 'string' ? cap(s) : s)

export function Card({ className, children, title, action }: { className?: string; children: ReactNode; title?: ReactNode; action?: ReactNode }) {
  return (
    <section className={cx('kartu', className)}>
      {(title || action) && (
        <header className="flex items-center justify-between gap-4 px-5 pt-5 pb-1 max-sm:flex-wrap max-sm:gap-y-2">
          <h2 className="text-sm font-semibold text-fg">{judul(title)}</h2>
          {action}
        </header>
      )}
      <div className={cx(title || action ? 'px-5 pb-5 pt-2' : 'p-5')}>{children}</div>
    </section>
  )
}

export function Badge({ tone = 'neutral', children, className }: { tone?: 'neutral' | 'accent' | 'ok' | 'warn' | 'danger'; children: ReactNode; className?: string }) {
  const tones = {
    neutral: 'bg-surface-2 text-muted',
    accent: 'bg-accent-soft text-accent-text',
    ok: 'bg-ok-soft text-ok',
    warn: 'bg-warn-soft text-warn',
    danger: 'bg-danger-soft text-danger'
  }
  return <span className={cx('inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-0.5 text-xs font-medium whitespace-nowrap', tones[tone], className)}>{children}</span>
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 font-mono text-xs text-muted">{children}</kbd>
}

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex items-center gap-2 text-sm text-muted" role="status">
      <Loader2 className="size-4 animate-spin" /> {label ?? t('Memuat…')}
    </div>
  )
}

export function LoadingState({ label }: { label?: string }) {
  return (
    <div className="flex h-full min-h-40 items-center justify-center">
      <Spinner label={label} />
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-6 py-8 text-center">
      <div className="mb-2 rounded-2xl bg-surface-2 p-4 text-muted">{icon ?? <Inbox className="size-6" />}</div>
      <p className="text-base font-semibold">{title}</p>
      {body && <p className="max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 px-6 py-8 text-center" role="alert">
      <div className="mb-2 rounded-2xl bg-danger-soft p-4 text-danger">
        <AlertTriangle className="size-6" />
      </div>
      <p className="text-base font-semibold">{t('Ada yang error')}</p>
      <p className="max-w-md text-sm text-muted">{error}</p>
      {onRetry && (
        <Button className="mt-4" onClick={onRetry}>{t('Coba lagi')}</Button>
      )}
    </div>
  )
}

export function Progress({ value, className, tone = 'accent' }: { value: number; className?: string; tone?: 'accent' | 'ok' | 'warn' }) {
  const color = tone === 'ok' ? 'bg-emerald-500' : tone === 'warn' ? 'bg-amber-500' : 'bg-accent'
  return (
    <div className={cx('h-2 w-full overflow-hidden rounded-full bg-surface-2', className)} role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className={cx('h-full rounded-full transition-[width] duration-200', color)} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  )
}

export function Modal({ open, onClose, children, labelledBy, wide }: { open: boolean; onClose?: () => void; children: ReactNode; labelledBy?: string; wide?: boolean }) {
  useEffect(() => {
    if (!open || !onClose) return
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, onClose])
  if (!open) return null
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
      <div className={cx('animate-in w-full rounded-2xl border border-line bg-surface p-8 shadow-2xl', wide ? 'max-w-3xl' : 'max-w-lg')}>{children}</div>
    </div>
  )
}

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: Array<{ value: T; label: ReactNode }>; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-surface-2 p-1">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx('h-8 rounded-lg px-3 text-xs font-medium transition-colors duration-150', value === o.value ? 'bg-surface text-fg shadow' : 'text-muted hover:text-fg')}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-2">
      <span className="text-xs font-medium text-muted">{judul(label)}</span>
      {children}
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </label>
  )
}

export const inputCls =
  'h-10 w-full rounded-xl border border-line bg-surface-2 px-3 text-sm text-fg placeholder:text-muted outline-none focus:border-accent focus:ring-2 focus:ring-accent/30 disabled:opacity-60'

/**
 * Angka dengan tombol −/+ yang juga bisa diketik langsung. Nilai ketikan dibulatkan dan dijaga di rentang min–max
 * saat Enter atau saat kolom ditinggalkan; Esc membatalkan; panah atas/bawah menambah/mengurangi sebesar step.
 */
export function Stepper({ value, onChange, min, max, step = 1, suffix, label, disabled }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string; label: string; disabled?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null)
  const [note, setNote] = useState<string | null>(null)
  const cancelled = useRef(false)
  useEffect(() => {
    if (!note) return
    const t = setTimeout(() => setNote(null), 3000)
    return () => clearTimeout(t)
  }, [note])
  const clamp = (n: number) => Math.min(max, Math.max(min, n))
  const commit = () => {
    if (cancelled.current) {
      cancelled.current = false
      setDraft(null)
      return
    }
    if (draft == null) return
    const n = Math.round(Number(draft.replace(',', '.')))
    setDraft(null)
    if (draft.trim() === '' || !Number.isFinite(n)) {
      setNote(t('Isi angka {min}–{max}', { min, max }))
      return
    }
    const c = clamp(n)
    if (c !== n) setNote(t('Disesuaikan ke batas {min}–{max}', { min, max }))
    if (c !== value) onChange(c)
  }
  const shown = draft ?? String(value)
  const free = max >= MAX_MINUTES
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2" role="group" aria-label={label}>
        <Button size="sm" variant="secondary" className="size-9 shrink-0 px-0 text-base" aria-label={t('Kurangi {label}', { label })} onClick={() => onChange(clamp(value - step))} disabled={disabled || value <= min}>
          −
        </Button>
        <label className="flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-bg px-3 focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/30">
          <input
            type="text"
            inputMode="numeric"
            aria-label={label}
            disabled={disabled}
            value={shown}
            style={{ width: `${Math.max(2, free ? shown.length : String(max).length) + 0.5}ch` }}
            className="isian min-w-0 bg-transparent text-right text-base font-semibold tabular disabled:text-muted"
            onFocus={(e) => e.currentTarget.select()}
            onChange={(e) => setDraft(e.target.value.replace(/[^0-9]/g, '').slice(0, String(max).length + (free ? 0 : 1)))}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur()
              else if (e.key === 'Escape') {
                cancelled.current = true
                setDraft(null)
                e.currentTarget.blur()
              } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
                e.preventDefault()
                setDraft(null)
                onChange(clamp(value + (e.key === 'ArrowUp' ? step : -step)))
              }
            }}
          />
          {suffix && <span className="text-xs text-muted">{suffix}</span>}
        </label>
        <Button size="sm" variant="secondary" className="size-9 shrink-0 px-0 text-base" aria-label={t('Tambah {label}', { label })} onClick={() => onChange(clamp(value + step))} disabled={disabled || value >= max}>
          +
        </Button>
      </div>
      <p className={cx('text-xs', note ? 'text-warn' : 'text-muted')} aria-live="polite">
        {note ?? (free ? (value >= 60 ? t('Sama dengan {lama}', { lama: minutesLabel(value) }) : t('Ketik berapa aja, nggak ada batasnya')) : t('Ketik atau pakai −/+ · {min}–{max}{suffix}', { min, max, suffix: suffix ? ` ${suffix}` : '' }))}
      </p>
    </div>
  )
}

/** Matikan paste/drag/autocorrect pada input (dipakai di emergency exit dan komitmen). */
export const noPasteProps = {
  onPaste: (e: React.ClipboardEvent) => e.preventDefault(),
  onDrop: (e: React.DragEvent) => e.preventDefault(),
  onDragOver: (e: React.DragEvent) => e.preventDefault(),
  onCopy: (e: React.ClipboardEvent) => e.preventDefault(),
  onCut: (e: React.ClipboardEvent) => e.preventDefault(),
  onBeforeInput: (e: React.FormEvent) => {
    const t = (e.nativeEvent as InputEvent).inputType
    if (t && /insertFromPaste|insertFromDrop|insertReplacementText|insertFromYank|insertFromPasteAsQuotation/.test(t)) e.preventDefault()
  },
  spellCheck: false,
  autoComplete: 'off',
  autoCorrect: 'off',
  autoCapitalize: 'off'
} as const
