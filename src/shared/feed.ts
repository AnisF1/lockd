import { shuffle } from './game'
import { inDeck, type ReviewCard } from './study'

// ---------- Kilat: belajar dari kartu dalam bentuk feed pendek ----------
// Satu ronde = 12 layar pendek, lalu berhenti dengan rangkuman. Gaya geser seperti media sosial, tetapi ada ujungnya:
// tiap ronde punya akhir yang jelas, dan setelah tiga ronde app menyarankan istirahat.

export const ROUND_SIZE = 12
/** Setelah ronde ke-n berturut-turut, app menyarankan istirahat. */
export const REST_AFTER_ROUNDS = 3

export type FeedKind = 'pilih' | 'benarsalah' | 'ingat' | 'ketik' | 'tips'

export interface FeedItem {
  /** Unik di dalam ronde (satu kartu bisa muncul lagi setelah salah). */
  key: string
  kind: FeedKind
  cardId: string
  deck: string
  topic: string
  /** Jatuh tempo atau baru: jawaban ikut menentukan jadwal ulasan. */
  scheduled: boolean
  prompt: string
  hint: string
  answer: string
  ex: string
  /** pilih: empat jawaban; benarsalah: satu pernyataan yang diuji. */
  options: string[]
  correct: number
  /** tips: strategi dari profil. */
  points?: string[]
}

export interface FeedTip {
  id: string
  title: string
  formula: string
  hacks: string[]
  trap: string
}

const norm = (s: string): string => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Jawaban ketikan: beda huruf besar, tanda baca, dan aksen diabaikan; satu salah ketik ditoleransi untuk kata panjang. */
export function typedOk(input: string, answer: string): boolean {
  const a = norm(input)
  if (!a) return false
  return answer.split(/\s*[/;]\s*/).some((v) => {
    const b = norm(v)
    return !!b && (a === b || (b.length >= 6 && distance(a, b) <= 1))
  })
}

function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 2
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
    prev = cur
  }
  return prev[b.length]
}

const short = (s: string, n = 120) => s.length <= n && !s.includes('\n')
/** Jawaban satu atau dua kata bisa diketik. */
const typable = (s: string) => /^[\p{L}\p{N}' -]{2,24}$/u.test(s) && s.trim().split(/\s+/).length <= 2

/** Bentuk teks: 0 angka, 1 satu sampai tiga kata, 2 kalimat. Dihitung sekali per kartu; satu ronde menanyakannya puluhan ribu kali. */
const shapes = new WeakMap<ReviewCard, { front?: number; back?: number }>()
function shapeOf(c: ReviewCard, side: 'back' | 'front'): number {
  let m = shapes.get(c)
  if (!m) shapes.set(c, (m = {}))
  return (m[side] ??= /^[\d.,%\s/:-]+$/.test(c[side]) ? 0 : c[side].split(/\s+/).length <= 3 ? 1 : 2)
}

/** Pengecoh: sisi belakang kartu lain, didahulukan dari topik lalu dek yang sama, tanpa jawaban kembar. */
export function distractors(card: ReviewCard, all: readonly ReviewCard[], side: 'back' | 'front', rnd: () => number, n = 3): string[] {
  const own = norm(card[side])
  const seen = new Set([own])
  const out: string[] = []
  // Bentuk yang sama (angka, kata, kalimat) supaya jawabannya tidak ketahuan dari panjangnya.
  const want = shapeOf(card, side)
  // Dikelompokkan menurut kecocokan (kelipatan 0,5), bukan diurutkan: dengan ribuan kartu jauh lebih ringan, hasilnya sama.
  const groups: ReviewCard[][] = []
  for (const c of shuffle(all, rnd)) {
    const rank = (c.deck === card.deck ? 0 : 4) + (c.source === card.source ? 0 : 2) + (shapeOf(c, side) === want ? 0 : 1.5) + (c.topic === card.topic ? 0 : 1)
    ;(groups[rank * 2] ??= []).push(c)
  }
  for (const c of groups.flat()) {
    if (out.length === n) break
    if (c.id === card.id || c.deck === 'aturan' || (c.deck !== card.deck && out.length + 1 >= n)) continue
    const v = c[side]
    const k = norm(v)
    if (!k || seen.has(k) || !short(v) || !v.trim()) continue
    seen.add(k)
    out.push(v)
  }
  return out
}

function toItem(card: ReviewCard, all: readonly ReviewCard[], today: string, rnd: () => number, i: number): FeedItem {
  const base = { key: `${card.id}#${i}`, cardId: card.id, deck: card.deck, topic: card.topic, scheduled: !card.due || card.due <= today, hint: card.hint, ex: card.ex }
  const recall: FeedItem = { ...base, kind: 'ingat', prompt: card.front, answer: card.back, options: [], correct: 0 }
  // Aturan dari kesalahan sendiri selalu diingat dulu: pilihan ganda akan membocorkan jawabannya.
  if (card.deck === 'aturan' || !short(card.back) || !short(card.front, 160)) return recall
  const roll = rnd()
  if (card.box >= 3 && typable(card.back) && roll < 0.45) return { ...base, kind: 'ketik', prompt: card.front, answer: card.back, options: [], correct: 0 }
  if (roll < 0.2) return recall
  const reverse = roll > 0.8 && short(card.front, 60) && card.deck !== 'milik'
  const side = reverse ? 'front' : 'back'
  const wrong = distractors(card, all, side, rnd)
  if (wrong.length < 3) {
    if (!wrong.length) return recall
    const truth = rnd() < 0.5
    return { ...base, kind: 'benarsalah', prompt: card.front, answer: card.back, options: [truth ? card.back : (distractors(card, all, 'back', rnd, 1)[0] ?? card.back)], correct: truth ? 1 : 0 }
  }
  if (!reverse && roll > 0.62) {
    const truth = rnd() < 0.5
    return { ...base, kind: 'benarsalah', prompt: card.front, answer: card.back, options: [truth ? card.back : wrong[0]], correct: truth ? 1 : 0 }
  }
  const answer = card[side]
  const options = shuffle([answer, ...wrong], rnd)
  return { ...base, kind: 'pilih', prompt: reverse ? card.back : card.front, answer, options, correct: options.indexOf(answer), hint: reverse ? '' : card.hint }
}

/** Satu ronde: yang jatuh tempo dulu, lalu kartu baru, lalu kartu lama sebagai pemanasan. Diselingi satu kartu strategi. */
export function buildRound(all: readonly ReviewCard[], today: string, opts: { deck?: string; tips?: FeedTip[]; size?: number; rnd?: () => number; exclude?: string[] } = {}): FeedItem[] {
  const rnd = opts.rnd ?? Math.random
  const size = opts.size ?? ROUND_SIZE
  const skip = new Set(opts.exclude ?? [])
  const pool = all.filter((c) => inDeck(c, opts.deck || 'all'))
  if (!pool.length) return []
  const due = shuffle(pool.filter((c) => c.due && c.due <= today), rnd).sort((a, b) => a.box - b.box)
  const fresh = shuffle(pool.filter((c) => !c.due), rnd)
  const later = shuffle(pool.filter((c) => c.due && c.due > today), rnd).sort((a, b) => a.box - b.box)
  const ordered = [...due.slice(0, size), ...fresh.slice(0, Math.ceil(size / 2)), ...later, ...fresh.slice(Math.ceil(size / 2))]
  const picked = [...ordered.filter((c) => !skip.has(c.id)), ...ordered.filter((c) => skip.has(c.id))].slice(0, size)
  const items = shuffle(picked, rnd).map((c, i) => toItem(c, all, today, rnd, i))
  const tip = opts.tips?.length ? opts.tips[Math.floor(rnd() * opts.tips.length)] : null
  if (tip && items.length >= 6) {
    items.splice(Math.floor(items.length / 2), 0, { key: `tips:${tip.id}`, kind: 'tips', cardId: '', deck: 'strategi', topic: '', scheduled: false, prompt: tip.title, hint: tip.formula, answer: tip.trap, ex: '', options: [], correct: 0, points: tip.hacks.slice(0, 3) })
  }
  return items
}
