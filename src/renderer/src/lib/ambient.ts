import { useSyncExternalStore } from 'react'
import { t } from '../../../shared/i18n'
import { setPrefs } from './prefs'

// Suara fokus dibuat di tempat (WebAudio), tanpa berkas audio: satu putaran 10 detik yang disambung mulus lalu diulang,
// jadi beban CPU-nya nyaris nol.
export const AMBIENTS = [
  { id: 'hujan', label: t('Hujan'), icon: 'hujan' },
  { id: 'ombak', label: t('Ombak'), icon: 'ombak' },
  { id: 'angin', label: t('Angin'), icon: 'angin' },
  { id: 'api', label: t('Api unggun'), icon: 'api' },
  { id: 'coklat', label: t('Derau cokelat'), icon: 'derau' },
  { id: 'putih', label: t('Derau putih'), icon: 'derau' }
] as const
export type AmbientId = (typeof AMBIENTS)[number]['id']

const RATE = 22050
const LEN = 10
const FADE = 1

function samples(id: AmbientId): Float32Array {
  const n = RATE * LEN
  const f = RATE * FADE
  const raw = new Float32Array(n + f)
  let brown = 0
  let low = 0
  let low2 = 0
  let spark = 0
  let drop = 0
  let phase = 0
  let freq = 0
  for (let i = 0; i < raw.length; i++) {
    const w = Math.random() * 2 - 1
    const x = (i / n) * Math.PI * 2
    brown = (brown + 0.02 * w) / 1.02
    let v = 0
    if (id === 'putih') v = w * 0.16
    else if (id === 'coklat') v = brown * 3
    else if (id === 'hujan') {
      low += 0.42 * (w - low)
      if (Math.random() < 0.0016) {
        drop = 0.16 + Math.random() * 0.2
        freq = 0.35 + Math.random() * 0.5
      }
      drop *= 0.992
      phase += freq
      v = (w - low) * 0.1 + low * 0.14 + Math.sin(phase) * drop * 0.22
    } else if (id === 'ombak') {
      const swell = 0.22 + 0.78 * Math.sin(x) ** 4
      low += (0.04 + 0.2 * swell) * (w - low)
      v = low * swell * 0.62 + brown * 0.7
    } else if (id === 'angin') {
      const gust = 0.5 + 0.28 * Math.sin(x) + 0.18 * Math.sin(x * 3 + 1)
      low += (0.02 + 0.05 * gust) * (w - low)
      low2 += 0.004 * (low - low2)
      v = (low - low2) * gust * 1.7
    } else {
      if (Math.random() < 0.00055) spark = 0.4 + Math.random() * 0.6
      spark *= 0.984
      low += 0.08 * (w - low)
      v = brown * 1.5 + low * 0.12 + w * spark * 0.5
    }
    raw[i] = v
  }
  // Ujung putaran dilebur dengan awalnya, jadi sambungannya tidak terdengar.
  const out = raw.slice(0, n)
  for (let i = 0; i < f; i++) {
    const k = i / f
    out[i] = raw[i] * Math.sqrt(k) + raw[n + i] * Math.sqrt(1 - k)
  }
  return out
}

let playing: AmbientId | null = null
let volume = 0.5
let ctx: AudioContext | null = null
let node: { src: AudioBufferSourceNode; gain: GainNode } | null = null
const subs = new Set<() => void>()
let snapshot: { playing: AmbientId | null; volume: number } = { playing, volume }
const notify = () => {
  snapshot = { playing, volume }
  subs.forEach((f) => f())
}

export const ambient = {
  play(id: AmbientId): void {
    ambient.stop(true)
    ctx ??= new AudioContext()
    void ctx.resume()
    const data = samples(id)
    const buf = ctx.createBuffer(1, data.length, RATE)
    buf.getChannelData(0).set(data)
    const src = ctx.createBufferSource()
    src.buffer = buf
    src.loop = true
    const gain = ctx.createGain()
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.linearRampToValueAtTime(volume, ctx.currentTime + 0.8)
    src.connect(gain).connect(ctx.destination)
    src.start()
    node = { src, gain }
    playing = id
    notify()
  },
  stop(switching = false): void {
    if (node && ctx) {
      const { src, gain } = node
      gain.gain.cancelScheduledValues(ctx.currentTime)
      gain.gain.setTargetAtTime(0, ctx.currentTime, 0.12)
      src.stop(ctx.currentTime + 0.7)
      node = null
      if (!switching) setTimeout(() => !node && void ctx?.suspend(), 900)
    }
    playing = null
    notify()
  },
  toggle: (id: AmbientId) => (playing === id ? ambient.stop() : ambient.play(id)),
  volume(v: number, save = false): void {
    volume = Math.max(0, Math.min(1, v))
    if (node && ctx) node.gain.gain.setTargetAtTime(volume, ctx.currentTime, 0.05)
    notify()
    if (save) setPrefs({ ambient: { id: playing ?? '', volume } })
  }
}
export function useAmbient(): typeof snapshot {
  return useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => snapshot
  )
}
