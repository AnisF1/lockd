import { useId } from 'react'

// Cincin timer fokus dengan lubang kunci di tengah. Bentuknya sama dengan ikon exe (scripts/make-icon.cjs).
const BESAR = { r: 77, tebal: 25, busur: 'M128 51A77 77 0 1 1 54.8 104.2', lubang: 'M114 132.7A25 25 0 1 1 142 132.7L150.2 163.2Q152 170 145 170H111Q104 170 105.8 163.2z' }
/** Untuk ukuran kecil: cincin lebih tebal dan lubang kunci lebih besar, supaya tetap terbaca di 16 piksel. */
const KECIL = { r: 80, tebal: 32, busur: 'M128 48A80 80 0 1 1 48.6 118', lubang: 'M111 139.1A32 32 0 1 1 145 139.1L156.7 172.2Q158 176 154 176H102Q98 176 99.3 172.2z' }

/** Logo app, mengikuti warna aksen yang dipilih. */
export function Logo({ size = 24, className }: { size?: number; className?: string }) {
  const id = useId()
  const b = size > 24 ? BESAR : KECIL
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1=".1" y1="0" x2=".9" y2="1">
          <stop offset="0" stopColor="var(--brand-500)" />
          <stop offset="1" stopColor="var(--brand-700)" />
        </linearGradient>
      </defs>
      <rect x="8" y="8" width="240" height="240" rx="60" fill={`url(#${id})`} />
      <circle cx="128" cy="128" r={b.r} fill="none" stroke="#fff" strokeOpacity=".24" strokeWidth={b.tebal} />
      <path d={b.busur} fill="none" stroke="#fff" strokeWidth={b.tebal} strokeLinecap="round" />
      <path d={b.lubang} fill="#fff" />
    </svg>
  )
}
