import type { ReactNode } from 'react'

/** Lingkaran progres. Nilai di atas 1 tetap penuh. */
export function Ring({ value, size = 96, width = 9, tone = 'var(--accent)', track = 'var(--surface-2)', children, label }: { value: number; size?: number; width?: number; tone?: string; track?: string; children?: ReactNode; label: string }) {
  const r = (size - width) / 2
  const c = 2 * Math.PI * r
  const v = Math.max(0, Math.min(1, value))
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={label}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={track} strokeWidth={width} />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={tone} strokeWidth={width} strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v)} style={{ transition: 'stroke-dashoffset 700ms cubic-bezier(.2,.8,.2,1)' }} />}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}
