// Bunyi kecil lewat WebAudio (tanpa berkas audio). Satu AudioContext dipakai bersama dan ditidurkan saat tidak dipakai,
// supaya tidak membebani laptop.
let ctx: AudioContext | null = null
let idle: ReturnType<typeof setTimeout> | undefined
let enabled = true

export function setSoundOn(on: boolean): void {
  enabled = on
}

function audio(seconds: number): AudioContext | null {
  try {
    ctx ??= new AudioContext()
    if (ctx.state === 'suspended') void ctx.resume()
    clearTimeout(idle)
    idle = setTimeout(() => void ctx?.suspend(), seconds * 1000 + 1500)
    return ctx
  } catch {
    return null
  }
}

function tone(c: AudioContext, freq: number, at: number, len: number, vol: number, type: OscillatorType = 'sine', to?: number): void {
  const o = c.createOscillator()
  const g = c.createGain()
  o.type = type
  o.frequency.setValueAtTime(freq, at)
  if (to) o.frequency.exponentialRampToValueAtTime(to, at + len)
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(vol, at + 0.015)
  g.gain.exponentialRampToValueAtTime(0.0001, at + len)
  o.connect(g).connect(c.destination)
  o.start(at)
  o.stop(at + len + 0.05)
}

/** Lonceng waktu habis: tetap berbunyi walau efek suara dimatikan, karena ini pengingat, bukan hiasan. */
export function chime(times = 3): void {
  const c = audio(times * 1.4)
  if (!c) return
  let t = c.currentTime
  for (let r = 0; r < times; r++) {
    for (const f of [523.25, 659.25, 783.99, 1046.5]) {
      tone(c, f, t, 0.35, 0.25)
      t += 0.14
    }
    t += 0.4
  }
}
export const beep = (): void => chime(1)

/** Efek suara kecil untuk jawaban, hadiah, dan naik level. */
export function sfx(kind: 'benar' | 'salah' | 'klik' | 'hadiah' | 'level', step = 0): void {
  if (!enabled) return
  const c = audio(1.5)
  if (!c) return
  const t = c.currentTime
  if (kind === 'benar') {
    // Nada naik mengikuti panjang kombo: makin panjang, makin tinggi.
    const base = 523.25 * 2 ** (Math.min(12, step) / 12)
    tone(c, base, t, 0.14, 0.12, 'triangle')
    tone(c, base * 1.5, t + 0.07, 0.2, 0.1, 'triangle')
  } else if (kind === 'salah') tone(c, 196, t, 0.22, 0.09, 'triangle', 146)
  else if (kind === 'klik') tone(c, 880, t, 0.05, 0.04, 'sine')
  else for (const [i, f] of (kind === 'level' ? [392, 523.25, 659.25, 783.99, 1046.5] : [659.25, 880, 1318.5]).entries()) tone(c, f, t + i * 0.08, 0.32, 0.12, 'triangle')
}
