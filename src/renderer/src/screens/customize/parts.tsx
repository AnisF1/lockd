import { t } from '../../../../shared/i18n'
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Button, cx, inputCls } from '../../components/ui'
import { PROFILE_ICONS } from '../../lib/icons'

export function Toggle({ checked, onChange, label, disabled, testId }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean; testId?: string }) {
  return (
    <label className="relative inline-flex shrink-0 cursor-pointer items-center">
      <input type="checkbox" className="peer sr-only" checked={checked} disabled={disabled} aria-label={label} data-testid={testId} onChange={(e) => onChange(e.target.checked)} />
      <span className="h-6 w-11 rounded-full bg-line transition-colors peer-checked:bg-accent-strong peer-focus-visible:ring-2 peer-focus-visible:ring-accent/40 peer-disabled:opacity-50" />
      <span className="absolute left-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
    </label>
  )
}

export function Text({ value, onChange, placeholder, label, className, testId }: { value: string; onChange: (v: string) => void; placeholder?: string; label?: string; className?: string; testId?: string }) {
  return <input className={cx(inputCls, className)} value={value} placeholder={placeholder} aria-label={label} data-testid={testId} onChange={(e) => onChange(e.target.value)} />
}

/** Kolom angka yang boleh dikosongkan sebentar saat mengetik; nilainya baru diteruskan bila berupa angka. */
export function Num({ value, onChange, min, max, step, label, className, allowEmpty }: { value: number | null; onChange: (v: number | null) => void; min?: number; max?: number; step?: number; label?: string; className?: string; allowEmpty?: boolean }) {
  const [t, setT] = useState(value == null ? '' : String(value))
  useEffect(() => {
    setT((cur) => (cur !== '' && Number(cur) === value ? cur : value == null ? '' : String(value)))
  }, [value])
  return (
    <input
      type="number"
      className={cx(inputCls, className)}
      value={t}
      min={min}
      max={max}
      step={step ?? 'any'}
      aria-label={label}
      onChange={(e) => {
        setT(e.target.value)
        if (e.target.value === '') {
          if (allowEmpty) onChange(null)
        } else if (Number.isFinite(Number(e.target.value))) onChange(Number(e.target.value))
      }}
      onBlur={() => {
        if (t === '' && !allowEmpty) setT(value == null ? '' : String(value))
      }}
    />
  )
}

/** Daftar pendek sebagai teks, satu isi per baris. */
export function Lines({ value, onChange, rows = 4, label, placeholder }: { value: string[]; onChange: (v: string[]) => void; rows?: number; label: string; placeholder?: string }) {
  const [t, setT] = useState(value.join('\n'))
  const clean = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean)
  useEffect(() => {
    setT((cur) => (clean(cur).join('\n') === value.join('\n') ? cur : value.join('\n')))
  }, [value])
  return (
    <textarea
      className={cx(inputCls, 'h-auto resize-y py-2 leading-relaxed')}
      rows={rows}
      value={t}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => {
        setT(e.target.value)
        onChange(clean(e.target.value))
      }}
    />
  )
}

export function IconPick({ value, onChange }: { value: string | undefined; onChange: (v: string) => void }) {
  const Icon = PROFILE_ICONS[value as keyof typeof PROFILE_ICONS]
  return (
    <span className="flex items-center gap-2">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-text">{Icon && <Icon className="size-5" />}</span>
      <select className={inputCls} value={value ?? ''} onChange={(e) => onChange(e.target.value)} aria-label={t('Ikon')}>
        {Object.keys(PROFILE_ICONS).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
    </span>
  )
}

/** Daftar yang bisa ditambah, dihapus, dan diurutkan. */
export function Rows<T>({ items, onChange, render, make, addLabel, empty, max = 60 }: { items: T[]; onChange: (v: T[]) => void; render: (item: T, set: (patch: Partial<T>) => void, i: number) => ReactNode; make?: () => T; addLabel?: string; empty?: string; max?: number }) {
  const move = (i: number, d: number) => {
    const n = [...items]
    ;[n[i], n[i + d]] = [n[i + d], n[i]]
    onChange(n)
  }
  return (
    <div className="flex flex-col gap-3">
      {items.length === 0 && empty && <p className="text-sm text-muted">{empty}</p>}
      {items.map((it, i) => (
        <div key={i} className="flex items-start gap-3 rounded-xl border border-line bg-bg p-4">
          <div className="min-w-0 flex-1">{render(it, (patch) => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))), i)}</div>
          <div className="flex shrink-0 flex-col">
            <button type="button" className="rounded p-1 text-muted hover:text-fg disabled:opacity-30" aria-label={t('Naikkan')} disabled={i === 0} onClick={() => move(i, -1)}>
              <ChevronUp className="size-4" />
            </button>
            <button type="button" className="rounded p-1 text-muted hover:text-fg disabled:opacity-30" aria-label={t('Turunkan')} disabled={i === items.length - 1} onClick={() => move(i, 1)}>
              <ChevronDown className="size-4" />
            </button>
            <button type="button" className="rounded p-1 text-muted hover:text-danger" aria-label={t('Hapus')} onClick={() => onChange(items.filter((_, j) => j !== i))}>
              <Trash2 className="size-4" />
            </button>
          </div>
        </div>
      ))}
      {make && (
        <Button type="button" size="sm" className="self-start" disabled={items.length >= max} onClick={() => onChange([...items, make()])}>
          <Plus className="size-4" /> {addLabel}
        </Button>
      )}
    </div>
  )
}

/** Form kecil "ketik nama → tambah" untuk hal yang butuh nama tetap sejak awal (subjek, dek). */
export function AddByName({ placeholder, label, onAdd, taken, testId }: { placeholder: string; label: string; onAdd: (name: string) => void; taken: string[]; testId?: string }) {
  const [v, setV] = useState('')
  const name = v.trim()
  const dup = taken.some((t) => t.toLowerCase() === name.toLowerCase())
  return (
    <form
      className="flex items-start gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!name || dup) return
        onAdd(name)
        setV('')
      }}
    >
      <div className="flex-1">
        <input className={inputCls} value={v} maxLength={60} onChange={(e) => setV(e.target.value)} placeholder={placeholder} aria-label={label} data-testid={testId} />
        {dup && name && <p className="mt-1 text-xs text-warn">{t('Nama itu sudah ada.')}</p>}
      </div>
      <Button type="submit" disabled={!name || dup}>
        <Plus className="size-4" />{' '}{t('Tambah')}</Button>
    </form>
  )
}
