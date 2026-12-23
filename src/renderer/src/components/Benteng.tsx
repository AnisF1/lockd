import { memo, type ReactNode } from 'react'

// Benteng yang tumbuh dari jam belajar (shared/game.ts, 10 tahap). Seluruhnya SVG kecil tanpa gambar, memakai warna aksen.
const DASAR = 168
const BATU = 'var(--brand-300)'
const BATU2 = 'var(--brand-400)'
const GELAP = 'var(--brand-700)'
const ATAP = 'var(--brand-500)'

function gerigi(x: number, y: number, w: number, n: number, h = 6): string {
  const s = w / (n * 2 - 1)
  let d = `M${x} ${y}`
  for (let i = 0; i < n * 2 - 1; i++) d += i % 2 === 0 ? `v${-h}h${s}v${h}` : `h${s}`
  return d + 'z'
}

function Menara({ x, w, h, atap, bendera, terang }: { x: number; w: number; h: number; atap?: boolean; bendera?: boolean; terang?: boolean }) {
  const y = DASAR - h
  const c = x + w / 2
  const body = terang ? BATU : BATU2
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={body} />
      <rect x={x + w * 0.68} y={y} width={w * 0.32} height={h} fill="#000" opacity=".12" />
      <rect x={x - 3} y={y - 5} width={w + 6} height={7} rx="1.5" fill={body} />
      {atap ? <path d={`M${x - 5} ${y - 4}L${c} ${y - w * 1.25}L${x + w + 5} ${y - 4}z`} fill={ATAP} /> : <path d={gerigi(x - 3, y - 4, w + 6, w > 24 ? 4 : 3)} fill={body} />}
      {bendera && (
        <>
          <path d={`M${c} ${y - (atap ? w * 1.25 : 5)}v-16`} stroke={GELAP} strokeWidth="1.6" />
          <path d={`M${c} ${y - (atap ? w * 1.25 : 5) - 16}l12 4-12 4z`} fill="#fbbf24" />
        </>
      )}
      <path d={`M${c - 3} ${y + 22}v-6a3 3 0 0 1 6 0v6z`} fill={GELAP} />
      {h > 62 && <path d={`M${c - 3} ${y + 46}v-6a3 3 0 0 1 6 0v6z`} fill={GELAP} />}
    </g>
  )
}

function Pohon({ x, s = 1 }: { x: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${DASAR}) scale(${s})`}>
      <rect x="-1.5" y="-8" width="3" height="8" fill="#7c5a3a" />
      <path d="M0-30l9 13h-5l7 10h-22l7-10h-5z" fill="#3f9d6c" />
    </g>
  )
}

const LAPIS: Array<(stage: number) => ReactNode> = [
  // 7+: istana di belakang tembok
  (s) =>
    s >= 7 && (
      <g key="istana">
        <Menara x={136} w={48} h={92} bendera terang />
        <Menara x={118} w={18} h={74} atap />
        <Menara x={184} w={18} h={74} atap />
      </g>
    ),
  (s) =>
    s >= 8 && (
      <g key="agung">
        <Menara x={92} w={20} h={86} atap bendera />
        <Menara x={208} w={20} h={86} atap bendera />
      </g>
    ),
  (s) =>
    s >= 9 && (
      <g key="kerajaan">
        <Menara x={40} w={18} h={62} atap bendera />
        <Menara x={262} w={18} h={62} atap bendera />
      </g>
    ),
  // 3: tembok kayu, 4+: tembok batu
  (s) =>
    s === 3 && (
      <g key="kayu" fill="#a9794c">
        {Array.from({ length: 17 }, (_, i) => (
          <path key={i} d={`M${84 + i * 9} ${DASAR}v-24l3.5-6 3.5 6v24z`} opacity={i % 2 ? 1 : 0.86} />
        ))}
      </g>
    ),
  (s) =>
    s >= 4 && (
      <g key="batu">
        <rect x={s >= 9 ? 34 : 70} y={DASAR - 32} width={s >= 9 ? 252 : 180} height={32} fill={BATU2} />
        <path d={gerigi(s >= 9 ? 34 : 70, DASAR - 31, s >= 9 ? 252 : 180, s >= 9 ? 17 : 12)} fill={BATU2} />
        <path d={`M${s >= 9 ? 44 : 80} ${DASAR - 20}h14m20 8h14m${s >= 9 ? 130 : 60}-8h14m18 8h14`} stroke={GELAP} strokeWidth="2" opacity=".35" />
      </g>
    ),
  // 2: menara jaga, 6+: menara kembar
  (s) => s >= 2 && s < 6 && <Menara key="jaga" x={s >= 5 ? 74 : 146} w={26} h={64} bendera={s >= 4} terang />,
  (s) =>
    s >= 6 && (
      <g key="kembar">
        <Menara x={64} w={26} h={64} bendera={s < 8} terang />
        <Menara x={230} w={26} h={64} bendera={s < 8} terang />
      </g>
    ),
  (s) =>
    s >= 5 && (
      <g key="gerbang">
        <rect x={138} y={DASAR - 44} width={44} height={44} fill={BATU} />
        <path d={gerigi(138, DASAR - 43, 44, 4)} fill={BATU} />
        <path d={`M148 ${DASAR}v-18a12 12 0 0 1 24 0v18z`} fill={GELAP} />
        <path d={`M154 ${DASAR}v-28m6 28v-30m6 30v-28`} stroke={BATU2} strokeWidth="1.4" opacity=".7" />
      </g>
    ),
  (s) =>
    s >= 1 && s <= 4 && (
      <g key="tenda" transform={`translate(${s === 1 ? 160 : 214} ${DASAR})`}>
        <path d="M0-34L-26 0h52z" fill={ATAP} />
        <path d="M0-34L-9 0H9z" fill={GELAP} />
        <path d="M0-34v-9" stroke={GELAP} strokeWidth="1.6" />
        <path d="M0-43l9 3-9 3z" fill="#fbbf24" />
      </g>
    ),
  (s) =>
    s === 0 && (
      <g key="kosong" transform={`translate(160 ${DASAR})`}>
        <rect x="-1.5" y="-30" width="3" height="30" fill="#7c5a3a" />
        <rect x="-17" y="-38" width="34" height="14" rx="2.5" fill="#a9794c" />
        <path d="M-10-33h20M-10-29h12" stroke="#7c5a3a" strokeWidth="1.6" />
        <path d="M34 0c0-9 3-13 8-15-1 7-3 11-8 15zm0 0c0-7-3-10-7-11 1 5 3 8 7 11z" fill="#3f9d6c" />
      </g>
    )
]

export const Benteng = memo(function Benteng({ stage, className, label, sky = true }: { stage: number; className?: string; label: string; sky?: boolean }) {
  return (
    <svg viewBox="0 0 320 200" className={className} role="img" aria-label={label} preserveAspectRatio="xMidYMax slice">
      <defs>
        <linearGradient id="langit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--accent-strong)" stopOpacity=".5" />
          <stop offset="1" stopColor="var(--accent)" stopOpacity=".1" />
        </linearGradient>
      </defs>
      {sky && <rect width="320" height="200" fill="url(#langit)" />}
      {sky && <circle cx="262" cy="38" r="13" fill="#fde68a" />}
      <g className="light:hidden" fill="#fff" opacity=".75">
        {[[36, 30], [84, 18], [128, 40], [186, 22], [222, 60], [298, 74], [58, 66], [20, 92]].slice(0, 3 + stage).map(([x, y]) => (
          <circle key={x} cx={x} cy={y} r="1.3" />
        ))}
      </g>
      {sky && (
        <g className="dark:hidden" fill="#fff" opacity=".8">
          <path d="M44 48a9 9 0 0 1 17-4 7 7 0 0 1 11 4 6 6 0 0 1-1 12H46a6 6 0 0 1-2-12z" />
          <path d="M172 30a7 7 0 0 1 13-3 6 6 0 0 1 9 3 5 5 0 0 1-1 10h-20a5 5 0 0 1-1-10z" opacity=".75" />
        </g>
      )}
      <path d="M0 150c40-30 86-30 126-8 44-26 96-30 194 4v54H0z" fill="var(--brand-700)" opacity=".32" />
      {LAPIS.map((f) => f(stage))}
      <path d="M0 168c60-5 120-3 160-3s110-2 160 3v32H0z" fill="#2f7a55" />
      <path d="M0 180c70-6 230-6 320 0v20H0z" fill="#27684a" />
      {stage >= 5 && <path d="M150 167h20l14 33h-48z" fill="#c9a26b" />}
      {stage >= 1 && <Pohon x={28} s={0.9} />}
      {stage >= 2 && <Pohon x={296} />}
      {stage >= 4 && stage < 9 && <Pohon x={46} s={0.7} />}
      {stage >= 6 && <Pohon x={308} s={0.7} />}
    </svg>
  )
})
